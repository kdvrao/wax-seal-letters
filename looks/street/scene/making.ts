import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  FrontSide,
  BackSide,
  Group,
  LatheGeometry,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
  type Side,
  type Texture,
} from 'three';
import { defaultLetterStyle, mergeStyle } from '../../../src/shared/letter/defaults';
import { sampleClosed, sealOutline } from '../../../src/shared/letter/math';
import { buildSeal } from '../../../src/shared/letter/seal';
import { waxOf, type Address, type WaxId } from '../../../src/shared/order';
import { plain, strokes } from './paint';
import { line, outline, oval, paint, sheet } from './rooms';

/**
 * One letter being made, in the same paint as the street: the words shrink on to a chip, wax is poured
 * over it and stamped, and the finished letter turns round to be addressed and posted.
 * Everything is a function of one number, so it runs backwards as well as forwards.
 */
export interface Dress {
  initial: string;
  wax: WaxId;
  /** The words, as they are typed. Null keeps the example. */
  note: string | null;
  to: Address | null;
}

export interface Making {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  /** Changes the seal, the words or the address. Whatever is left out stays as it was. */
  dress(d: Partial<Dress>): void;
  resize(aspect: number): void;
  /** progress 0 to 1; x and y are where the letter sits, as fractions of the screen from its middle. */
  /** yaw turns the letter by hand; rise brings the words back out of a finished seal, 0 to 1. */
  frame(o: { p: number; x: number; y: number; size: number; time: number; still: boolean; px: number; py: number; yaw?: number; rise?: number }): void;
  dispose(): void;
}

const EW = 1.72;
const EH = 1.18;
const FOV = 22;
const VIEW = 2.5;
/** Where the tip of the flap, the chip and the seal all meet. */
const SPOT = new Vector3(0, -0.11, 0);
const TOP = 0.034;

const ease = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const HAND = '"La Belle Aurore", cursive';

const vertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vObj;
  varying vec3 vEye;
  void main() {
    vUv = uv;
    vObj = position;
    vN = normalize(normalMatrix * normal);
    vec4 e = modelViewMatrix * vec4(position, 1.0);
    vEye = -e.xyz;
    gl_Position = projectionMatrix * e;
  }
`;

const fragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform sampler2D uMap2;
  uniform sampler2D uBrush;
  uniform float uHasMap, uTime, uGloss, uFade, uMorph, uScale, uGrain, uMarked;
  uniform sampler2D uMark;
  uniform vec2 uSheet;
  uniform vec3 uBase, uShade, uLit, uShine, uMarkCol;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vObj;
  varying vec3 vEye;
  ${strokes}
  void main() {
    vec4 t = vec4(uBase, 1.0);
    if (uHasMap > 0.5) t = texture2D(uMap, vUv);
    if (uMorph >= 0.0) {
      // a sheet of paper that rounds itself into a disc, with the writing giving way to the coil
      vec2 q = (vUv - 0.5) * uSheet;
      float r = mix(0.012, min(uSheet.x, uSheet.y) * 0.5, uMorph);
      vec2 d = abs(q) - uSheet * 0.5 + r;
      float edge = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
      if (edge > 0.0) discard;
      t = vec4(mix(t.rgb, texture2D(uMap2, vUv).rgb, smoothstep(0.45, 0.85, uMorph)), 1.0);
    }
    if (t.a < 0.02) discard;
    float beat = floor(uTime * 4.0);
    vec2 q = vObj.xy * uScale + vObj.z * uScale * 0.8 + fract(beat * vec2(0.37, 0.61)) * 0.014;
    float grain = texture2D(uBrush, q).r - 0.5;
    float mark = clamp(0.5 + grain * 2.6, 0.0, 1.0);
    vec3 n = normalize(gl_FrontFacing ? vN : -vN);
    vec3 l = normalize(vec3(-0.52, 0.62, 0.60));
    // paper takes the light quietly; wax, brass and wood show the brush
    float tone = laid(dot(n, l) * 0.62 + 0.36, 4.0, mix(mark, 0.5, uHasMap * 0.8));
    vec3 c = t.rgb * mix(uShade, uLit, tone);
    if (uMarked > 0.5) {
      // the pressed letter, picked out in lighter paint with a dark edge under it
      vec2 e = vObj.xy / 0.243 + 0.5;
      float on = texture2D(uMark, e).r;
      float under = texture2D(uMark, e + vec2(-0.035, 0.04)).r;
      c = mix(c, uBase * 0.42, smoothstep(0.35, 0.6, under) * (1.0 - smoothstep(0.35, 0.6, on)) * 0.85);
      c = mix(c, uMarkCol, smoothstep(0.35, 0.6, on + grain * 0.3) * 0.78);
    }
    vec3 h = normalize(l + normalize(vEye));
    float s = pow(max(dot(n, h), 0.0), 26.0) + 0.35 * pow(max(dot(n, normalize(vec3(0.7, 0.2, 0.55))), 0.0), 18.0);
    c = mix(c, uShine, smoothstep(0.42, 0.52, s + grain * 0.7) * uGloss);
    c *= 1.0 + grain * uGrain;
    gl_FragColor = vec4(c, t.a * uFade);
  }
`;

interface Look {
  map?: Texture;
  map2?: Texture;
  base?: string;
  shade?: string;
  lit?: string;
  shine?: string;
  gloss?: number;
  scale?: number;
  side?: Side;
  morph?: number;
}

const vec = (hex: string): Vector3 => {
  const c = new Color(hex).convertLinearToSRGB();
  return new Vector3(c.r, c.g, c.b);
};

function addHand(b: { g: CanvasRenderingContext2D }, text: string, x: number, y: number, size: number, colour: string): void {
  b.g.fillStyle = colour;
  b.g.font = `${size}px ${HAND}`;
  b.g.fillText(text, x, y);
}

// ---- the paintings ---------------------------------------------------------------------------------------------

const CREAM = '#f3e7cd';
const LIGHT = '#fbf2dd';
const TAN = '#e6d6b6';

function backTexture(): CanvasTexture {
  const w = 1376;
  const h = 944;
  const b = sheet(701, w, h);
  const all = new Path2D();
  all.rect(0, 0, w, h);
  // the lining, seen only while the flap is up
  paint(b, all, '#6d1521', [0, 0, w, h], { light: '#a5313a', dark: '#3d0812', angle: 0.7, load: 0.7 });
  for (let y = 0; y < 9; y++) for (let x = 0; x < 17; x++) {
    const cx = 40 + x * 82 + (y % 2) * 41;
    const cy = 30 + y * 62;
    line(b, [[cx, cy - 11], [cx, cy], [cx, cy + 11]], '#d9a45c', 4, 0.75);
    line(b, [[cx - 11, cy], [cx, cy], [cx + 11, cy]], '#d9a45c', 4, 0.75);
  }
  paint(b, outline([[0, 0], [w * 0.52, h * 0.55], [0, h]], false), '#eadcbf', [0, 0, w * 0.5, h], { light: '#f4e9d0', dark: '#d9c7a3', angle: 0.75, load: 0.8 });
  paint(b, outline([[w, 0], [w, h], [w * 0.48, h * 0.55]], false), '#dfcda9', [w * 0.5, 0, w * 0.5, h], { light: '#ecdfc0', dark: '#cfbb95', angle: -0.75, load: 0.8 });
  paint(b, outline([[0, h], [w * 0.47, h * 0.47], [w * 0.53, h * 0.47], [w, h]], false), CREAM, [0, h * 0.47, w, h * 0.53], { light: LIGHT, dark: TAN, angle: 0.04, load: 0.7 });
  line(b, [[0, h], [w * 0.24, h * 0.73], [w * 0.47, h * 0.475]], '#a98d66', 7, 0.7);
  line(b, [[w, h], [w * 0.76, h * 0.73], [w * 0.53, h * 0.475]], '#a98d66', 7, 0.7);
  line(b, [[w * 0.47, h * 0.472], [w * 0.5, h * 0.462], [w * 0.53, h * 0.472]], '#a98d66', 7, 0.7);
  return plain(new CanvasTexture(b.c), 8);
}

function flapTexture(lining: boolean): CanvasTexture {
  const w = 1376;
  const h = 640;
  const b = sheet(lining ? 703 : 702, w, h);
  const all = new Path2D();
  all.rect(0, 0, w, h);
  if (lining) {
    paint(b, all, '#7b1825', [0, 0, w, h], { light: '#b53a42', dark: '#450a15', angle: 0.7, load: 0.8 });
    for (let y = 0; y < 11; y++) for (let x = 0; x < 17; x++) {
      const cx = 40 + x * 82 + (y % 2) * 41;
      const cy = 30 + y * 62;
      line(b, [[cx, cy - 11], [cx, cy], [cx, cy + 11]], '#e2b06a', 4, 0.85);
      line(b, [[cx - 11, cy], [cx, cy], [cx + 11, cy]], '#e2b06a', 4, 0.85);
    }
    // the cream edge left round the lining
    line(b, [[0, 6], [w * 0.25, h * 0.5], [w * 0.5, h - 12]], CREAM, 54);
    line(b, [[w, 6], [w * 0.75, h * 0.5], [w * 0.5, h - 12]], CREAM, 54);
  } else {
    paint(b, all, '#f4e8cd', [0, 0, w, h], { light: '#fcf4e0', dark: '#e9dabb', angle: 0.06, load: 0.7 });
    line(b, [[0, 6], [w * 0.25, h * 0.5], [w * 0.5, h - 8]], '#b1956c', 12, 0.55);
    line(b, [[w, 6], [w * 0.75, h * 0.5], [w * 0.5, h - 8]], '#b1956c', 12, 0.55);
  }
  return plain(new CanvasTexture(b.c), 8);
}

/** A painted sheet with nothing on it, kept so that typing only has to redraw the words. */
function blankOf(b: ReturnType<typeof sheet>, base: string, light: string, dark: string, load: number): HTMLCanvasElement {
  const { c } = b;
  const all = new Path2D();
  all.rect(0, 0, c.width, c.height);
  paint(b, all, base, [0, 0, c.width, c.height], { light, dark, angle: 0.05, load });
  const copy = document.createElement('canvas');
  copy.width = c.width;
  copy.height = c.height;
  (copy.getContext('2d') as CanvasRenderingContext2D).drawImage(c, 0, 0);
  return copy;
}

const INK = '#2f2a4d';
const EXAMPLE = 'Dear Rosa,\nYou drove through the snow and never mentioned it again. I still think of it. Thank you.\nEllis';

/** Writes the words as large as the sheet allows. */
function drawNote(b: ReturnType<typeof sheet>, blank: HTMLCanvasElement, text: string): void {
  const { g, c } = b;
  g.drawImage(blank, 0, 0);
  const wide = c.width - 124;
  const tall = c.height - 130;
  const paragraphs = text.replace(/\n{3,}/g, '\n\n').split('\n');
  let lines: string[] = [];
  let size = 74;
  for (; size > 15; size -= 2) {
    g.font = `${size}px ${HAND}`;
    lines = paragraphs.flatMap((t) => {
      const got: string[] = [];
      let now = '';
      for (const word of t.split(/\s+/).filter(Boolean)) {
        const next = now ? `${now} ${word}` : word;
        if (now && g.measureText(next).width > wide) {
          got.push(now);
          now = word;
        } else now = next;
      }
      return [...got, now];
    });
    if (lines.length * size * 1.5 <= tall && lines.every((l) => g.measureText(l).width <= wide)) break;
  }
  lines.forEach((l, i) => addHand(b, l, 62, 70 + size * 1.02 + i * size * 1.5, size, INK));
}

function chipTexture(): CanvasTexture {
  const b = sheet(710, 512, 512);
  const all = new Path2D();
  all.rect(0, 0, 512, 512);
  paint(b, all, '#efe2c6', [0, 0, 512, 512], { light: '#fffaf0', dark: '#c8ab80', angle: 0.5, load: 1.2 });
  const { g } = b;
  g.lineCap = 'round';
  for (let r = 104; r <= 224; r += 24) {
    for (const [colour, width, off] of [['#8d451d', 12, 2], ['#c9743a', 9, 0], ['#f0b078', 3, -3]] as const) {
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.beginPath();
      g.arc(256, 256, r + off, 0.16, Math.PI * 2 - 0.1);
      g.stroke();
    }
  }
  line(b, [[256 + 104, 272], [320, 262], [282, 258]], '#c9743a', 9);
  paint(b, outline([[222, 224], [290, 222], [292, 290], [220, 288]], false), '#2f2530', [220, 222, 72, 68], { light: '#6d5b69', dark: '#140c14', load: 3 });
  return plain(new CanvasTexture(b.c), 8);
}

function drawFront(b: ReturnType<typeof sheet>, blank: HTMLCanvasElement, to: Address | null): void {
  const { g } = b;
  g.drawImage(blank, 0, 0);
  if (!to) {
    addHand(b, 'Rosa', 430, 470, 190, INK);
    // the rest of an address, in handwriting nobody can read
    for (const [y, len, seed] of [[600, 560, 0], [708, 470, 2], [816, 330, 5]] as const) {
      const pts: Array<[number, number]> = [];
      for (let x = 0; x < len; x += 15) pts.push([436 + x, y + Math.sin(x * 0.19 + seed) * 17 * (0.55 + 0.45 * Math.sin(x * 0.043 + seed * 2)) + (x % 150 < 20 ? -26 : 0)]);
      line(b, pts, INK, 7, 0.92);
    }
    return;
  }
  const place = [to.city, [to.state, to.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const rows = [to.line1, to.line2, place].filter(Boolean);
  const fit = (t: string, most: number): number => {
    g.font = `${most}px ${HAND}`;
    return Math.min(most, (most * 900) / Math.max(1, g.measureText(t).width));
  };
  let y = rows.length > 2 ? 440 : 480;
  if (to.name) addHand(b, to.name, 400, y, fit(to.name, 138), INK);
  // one size for every line under the name, set by the longest
  const small = Math.min(88, ...rows.map((t) => fit(t, 88)));
  y += 130;
  for (const t of rows) {
    addHand(b, t, 404, y, small, INK);
    y += 112;
  }
}

function stampTexture(): CanvasTexture {
  const w = 420;
  const h = 520;
  const b = sheet(720, w, h);
  const { g } = b;
  const edge = new Path2D();
  edge.rect(12, 12, w - 24, h - 24);
  paint(b, edge, '#fbf2df', [0, 0, w, h], { light: '#ffffff', dark: '#dcc7a0', load: 0.8 });
  // perforations bite into the edge
  g.globalCompositeOperation = 'destination-out';
  for (let x = 12; x <= w - 12; x += 33) for (const y of [12, h - 12]) g.fill(oval(x, y, 9.5, 9.5));
  for (let y = 12; y <= h - 12; y += 33) for (const x of [12, w - 12]) g.fill(oval(x, y, 9.5, 9.5));
  g.globalCompositeOperation = 'source-over';
  paint(b, outline([[46, 46], [374, 46], [374, 474], [46, 474]], false), '#4b3a5c', [46, 46, 328, 428], { light: '#8a6a86', dark: '#281d38', load: 1.2 });
  paint(b, oval(306, 112, 27, 27), '#f5dfae', [279, 85, 54, 54], { light: '#fff8df', dark: '#d9b274', load: 3 });
  paint(b, outline([[112, 222], [148, 158], [282, 158], [312, 222]], false), '#46505f', [112, 158, 200, 64], { light: '#8793a0', dark: '#222a36', load: 2 });
  paint(b, outline([[122, 222], [302, 222], [302, 440], [122, 440]], false), '#8f2130', [122, 222, 180, 218], { light: '#c9514f', dark: '#4d0c18', angle: 1.5, load: 1.6 });
  for (const [x, y] of [[146, 250], [238, 250], [146, 344]] as const) {
    paint(b, outline([[x, y], [x + 42, y], [x + 42, y + 66], [x, y + 66]], false), '#f3bf63', [x, y, 42, 66], { light: '#ffe9ae', dark: '#d98f3a', load: 3 });
    line(b, [[x + 21, y], [x + 21, y + 33], [x + 21, y + 66]], '#fbf2df', 4);
    line(b, [[x, y + 33], [x + 21, y + 33], [x + 42, y + 33]], '#fbf2df', 4);
  }
  paint(b, outline([[236, 350], [282, 350], [282, 440], [236, 440]], false), '#24364f', [236, 350, 46, 90], { light: '#56728f', dark: '#101b2c', load: 3 });
  paint(b, outline([[46, 440], [374, 436], [374, 474], [46, 474]], false), '#e7e2df', [46, 436, 328, 38], { light: '#ffffff', dark: '#a9a3b0', load: 2 });
  return plain(new CanvasTexture(b.c), 8);
}

function postmarkTexture(): CanvasTexture {
  const b = sheet(730, 1000, 420);
  const { g } = b;
  g.strokeStyle = '#3a2340';
  g.globalAlpha = 0.82;
  for (const [r, w] of [[176, 9], [122, 6]] as const) {
    g.lineWidth = w;
    g.beginPath();
    g.arc(210, 210, r, 0, 6.3);
    g.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const pts: Array<[number, number]> = [];
    for (let x = 400; x <= 980; x += 29) pts.push([x, 110 + i * 50 + Math.sin(x * 0.027) * 17]);
    line(b, pts, '#3a2340', 9, 0.8);
  }
  // letters bent round the ring
  g.fillStyle = '#3a2340';
  g.font = '40px "Gilda Display", serif';
  g.textAlign = 'center';
  [...'SEAL & TELL'].forEach((ch, i) => {
    const a = -Math.PI / 2 + (i - 5) * 0.29;
    g.save();
    g.translate(210 + Math.cos(a) * 149, 210 + Math.sin(a) * 149);
    g.rotate(a + Math.PI / 2);
    g.fillText(ch, 0, 13);
    g.restore();
  });
  g.font = '64px "Gilda Display", serif';
  g.fillText('US', 210, 232);
  // dry patches, where the rubber did not quite touch
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 260; i++) {
    g.globalAlpha = 0.5;
    g.fill(oval(b.rnd() * 1000, b.rnd() * 420, 2 + b.rnd() * 9, 1 + b.rnd() * 2.5));
  }
  return plain(new CanvasTexture(b.c), 8);
}

// ---- shapes --------------------------------------------------------------------------------------------------------

function domeGeometry(): BufferGeometry {
  const radii = sealOutline(5, 128, 0.6);
  const rings = 40;
  const seg = 110;
  const pos: number[] = [0, 0, 1];
  const idx: number[] = [];
  for (let i = 1; i <= rings; i++) {
    const rho = Math.sin(((i / rings) * Math.PI) / 2);
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const r = 0.95 * sampleClosed(radii, a) * rho;
      pos.push(Math.cos(a) * r, Math.sin(a) * r, (1 - rho ** 5) ** 0.55 * (0.94 + 0.06 * (1 - rho)));
    }
  }
  for (let j = 0; j < seg; j++) idx.push(0, 1 + j, 1 + ((j + 1) % seg));
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < seg; j++) {
    const a = 1 + i * seg + j;
    const b = 1 + i * seg + ((j + 1) % seg);
    idx.push(a, a + seg, b, b, a + seg, b + seg);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const lathe = (pts: ReadonlyArray<readonly [number, number]>): LatheGeometry => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), 56);

export function createMaking(brush: Texture, shadow: Texture, first: string): Making {
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 40);
  camera.position.z = VIEW / (2 * Math.tan((FOV * Math.PI) / 360));
  const trash: Array<{ dispose(): void }> = [];
  const keep = <T extends { dispose(): void }>(d: T): T => {
    trash.push(d);
    return d;
  };
  const time = { value: 0 };
  const material = (o: Look): ShaderMaterial =>
    keep(
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        side: o.side ?? FrontSide,
        uniforms: {
          uTime: time,
          uBrush: { value: brush },
          uMap: { value: o.map ?? null },
          uMap2: { value: o.map2 ?? null },
          uHasMap: { value: o.map ? 1 : 0 },
          uMorph: { value: o.morph ?? -1 },
          uSheet: { value: new Vector2(1, 1) },
          uBase: { value: vec(o.base ?? '#ffffff') },
          uShade: { value: vec(o.shade ?? '#a87f80') },
          uLit: { value: vec(o.lit ?? '#ffffff') },
          uShine: { value: vec(o.shine ?? '#fff4dc') },
          uGloss: { value: o.gloss ?? 0 },
          uScale: { value: o.scale ?? 0.8 },
          uFade: { value: 1 },
          uGrain: { value: o.map ? 0.09 : 0.2 },
          uMark: { value: null },
          uMarked: { value: 0 },
          uMarkCol: { value: vec('#db5c57') },
        },
      }),
    );
  const plane = keep(new PlaneGeometry(1, 1));

  const letter = new Group();
  scene.add(letter);

  // envelope: a slab, its two painted faces, and the flap on its hinge
  const side = material({ base: '#d9c49e' });
  const front = sheet(705, 1376, 944);
  const frontBlank = blankOf(front, CREAM, LIGHT, TAN, 0.7);
  drawFront(front, frontBlank, null);
  const frontTex = keep(plain(new CanvasTexture(front.c), 8));
  const slab = new Mesh(keep(new BoxGeometry(EW, EH, 0.03)), [side, side, side, side, material({ map: keep(backTexture()) }), material({ map: frontTex })]);
  letter.add(slab);

  const flapH = EH * 0.63;
  const tri = new Shape();
  tri.moveTo(-EW / 2, 0);
  tri.lineTo(-0.05, -flapH + 0.04);
  tri.quadraticCurveTo(0, -flapH - 0.012, 0.05, -flapH + 0.04);
  tri.lineTo(EW / 2, 0);
  tri.closePath();
  const flapGeo = keep(new ShapeGeometry(tri, 10));
  const fp = flapGeo.getAttribute('position');
  const fu = flapGeo.getAttribute('uv');
  for (let i = 0; i < fp.count; i++) fu.setXY(i, fp.getX(i) / EW + 0.5, 1 + fp.getY(i) / flapH);
  const flap = new Group();
  flap.position.set(0, EH / 2, 0.018);
  flap.add(new Mesh(flapGeo, material({ map: keep(flapTexture(false)), side: FrontSide })), new Mesh(flapGeo, material({ map: keep(flapTexture(true)), side: BackSide })));
  letter.add(flap);

  // soft marks where one thing darkens another
  const shade = (order: number): Mesh => {
    const m = new Mesh(plane, keep(new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uMap: { value: shadow }, uFade: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D uMap; uniform float uFade; varying vec2 vUv; void main(){ gl_FragColor = vec4(0.22, 0.07, 0.10, smoothstep(0.05, 0.6, texture2D(uMap, vUv).a) * uFade); }',
    })));
    m.renderOrder = order;
    letter.add(m);
    return m;
  };
  const waxShade = shade(2);

  // the words, which become the chip
  const note = sheet(708, 720, 960);
  const noteBlank = blankOf(note, '#f7ecd4', '#fdf6e6', '#eee0c4', 0.5);
  drawNote(note, noteBlank, EXAMPLE);
  const noteTex = keep(plain(new CanvasTexture(note.c), 8));
  const chipMat = material({ map: noteTex, map2: keep(chipTexture()), morph: 0, side: 2 });
  const chip = new Mesh(plane, chipMat);
  chip.renderOrder = 3;
  letter.add(chip);

  // wax
  const waxLook: Look = { ...waxOf('red'), gloss: 0.92, scale: 2.1 };
  const wax = material(waxLook);
  const dome = new Mesh(keep(domeGeometry()), wax);
  dome.renderOrder = 4;
  const drop = new Mesh(keep(lathe([[0, -0.075], [0.035, -0.066], [0.06, -0.035], [0.064, 0], [0.05, 0.04], [0.026, 0.09], [0.01, 0.15], [0, 0.2]])), wax);
  drop.renderOrder = 4;
  letter.add(dome, drop);
  const sealWax = material(waxLook);
  const markCanvas = document.createElement('canvas');
  markCanvas.width = markCanvas.height = 256;
  const mark = keep(plain(new CanvasTexture(markCanvas)));
  sealWax.uniforms.uMark.value = mark;
  sealWax.uniforms.uMarked.value = 1;
  const seal = new Mesh(new BufferGeometry(), sealWax);
  seal.renderOrder = 4;
  letter.add(seal);
  let initial = '';
  const setInitial = (text: string): void => {
    const next = text || 'S';
    if (next === initial) return;
    initial = next;
    // the same letter, in the same place, as the relief in the wax
    const g = markCanvas.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = '#000';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#fff';
    g.font = `700 ${256 * (next.length > 1 ? 0.5 : 0.68)}px Georgia, "Times New Roman", serif`;
    g.textAlign = 'center';
    const m = g.measureText(next);
    g.fillText(next, 128, 128 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    mark.needsUpdate = true;
    const style = mergeStyle(defaultLetterStyle, {
      seal: { color: '#8e0f1c', sheen: 0.8, irregularity: 0.6, relief: 0.6, thickness: 0.045, radius: 0.225, seed: 5, emblem: { kind: 'initials', text: next } },
      render: { contactShadow: false },
    });
    const built = buildSeal(style, { text: next, conform: () => 0, gradient: null, mirror: false });
    seal.geometry.dispose();
    seal.geometry = built.mesh.geometry.clone();
    if (!seal.geometry.getAttribute('uv')) seal.geometry.setAttribute('uv', new Float32BufferAttribute(new Array(seal.geometry.getAttribute('position').count * 2).fill(0), 2));
    built.dispose();
  };
  setInitial(first);
  const words: Pick<Dress, 'note' | 'to'> = { note: null, to: null };
  const setWax = (id: WaxId): void => {
    const w = waxOf(id);
    for (const m of [wax, sealWax]) {
      m.uniforms.uBase.value.copy(vec(w.base));
      m.uniforms.uShade.value.copy(vec(w.shade));
      m.uniforms.uLit.value.copy(vec(w.lit));
      m.uniforms.uShine.value.copy(vec(w.shine));
      m.uniforms.uMarkCol.value.copy(vec(w.mark));
    }
  };
  const writeNote = (): void => {
    drawNote(note, noteBlank, words.note ?? EXAMPLE);
    noteTex.needsUpdate = true;
  };
  const writeFront = (): void => {
    drawFront(front, frontBlank, words.to);
    frontTex.needsUpdate = true;
  };

  // the stamp: a brass head and a turned handle
  const press = new Group();
  const brass = material({ base: '#d09a45', shade: '#5b3328', lit: '#fff0c0', shine: '#fff8dc', gloss: 0.95, scale: 1.8 });
  const wood = material({ base: '#7c3f2c', shade: '#4a2a35', lit: '#ffd9b0', shine: '#ffd9ac', gloss: 0.6, scale: 1.6 });
  const head = new Mesh(keep(lathe([[0, 0], [0.15, 0], [0.156, 0.008], [0.156, 0.062], [0.142, 0.076], [0.088, 0.09], [0.07, 0.12], [0.066, 0.18], [0.08, 0.2], [0.08, 0.222], [0, 0.222]])), brass);
  const grip = new Mesh(keep(lathe([[0, 0.222], [0.07, 0.222], [0.08, 0.262], [0.066, 0.32], [0.07, 0.42], [0.102, 0.56], [0.116, 0.68], [0.104, 0.79], [0.066, 0.86], [0, 0.88]])), wood);
  const band = new Mesh(keep(new CylinderGeometry(0.0805, 0.0805, 0.012, 48)), brass);
  band.position.y = 0.245;
  for (const m of [head, grip, band]) m.renderOrder = 6;
  const upright = new Group();
  upright.rotation.x = Math.PI / 2;
  upright.add(head, grip, band);
  press.add(upright);
  letter.add(press);

  // the other side: postage and postmark
  const postage = new Mesh(plane, material({ map: keep(stampTexture()) }));
  const postmark = new Mesh(plane, material({ map: keep(postmarkTexture()), lit: '#ffffff', shade: '#e8dfe6' }));
  for (const m of [postage, postmark]) {
    m.rotation.y = Math.PI;
    letter.add(m);
  }
  const postShade = shade(1);
  postShade.rotation.y = Math.PI;
  postage.renderOrder = 2;
  postmark.renderOrder = 3;

  void document.fonts.load(`60px ${HAND}`).then(() => {
    writeNote();
    writeFront();
  });

  return {
    scene,
    camera,
    dress(d) {
      if (d.initial !== undefined) setInitial(d.initial);
      if (d.wax) setWax(d.wax);
      if (d.note !== undefined && d.note !== words.note) {
        words.note = d.note;
        writeNote();
      }
      if (d.to !== undefined) {
        words.to = d.to;
        writeFront();
      }
    },
    resize(aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
    frame({ p, x, y, size, time: t, still, px, py, yaw = 0, rise = 0 }) {
      time.value = still ? 0 : t;
      const turn = ease(0.69, 0.82, p);
      const close = ease(0.44, 0.52, p) * (1 - ease(0.67, 0.74, p));
      const open = 1 - ease(0.12, 0.26, p);
      const float = still ? 0 : Math.sin(t * 0.9);

      const s = size * (1 - 0.14 * open + 0.12 * close);
      letter.scale.setScalar(s);
      letter.position.set(x * VIEW * camera.aspect, y * VIEW - open * 0.2 * s + float * 0.012 + close * 0.06, 0);
      letter.rotation.set(
        mix(-0.42, -0.2, turn) - close * 0.12 - py * 0.16 + float * 0.01,
        turn * Math.PI + yaw + mix(0.24, 0.2, turn) + px * 0.3 + (still ? 0 : Math.sin(t * 0.55) * 0.03),
        mix(0.07, 0.05, turn) * (1 - 2 * turn),
      );
      flap.rotation.x = -open * Math.PI * 0.86;

      // the sheet rounds down into the chip, and the chip lies down on the flap
      const curl = ease(0.07, 0.23, p);
      const land = ease(0.2, 0.31, p);
      const d = 0.27;
      chipMat.uniforms.uMorph.value = curl;
      chipMat.uniforms.uSheet.value.set(mix(0.75, 1, curl), 1);
      chip.scale.set(mix(0.78, d, curl), mix(1.04, d, curl), 1);
      const lift = 1 - land;
      chip.position.set(SPOT.x + lift * mix(0.12, 0.05, curl), mix(0.42, SPOT.y, land), TOP + 0.004 + lift * mix(0.46, 0.42, curl));
      chip.rotation.set(lift * 0.24 * (1 - curl), -0.12 * lift, (1 - curl) * -0.1 + Math.sin(curl * Math.PI) * 0.5 + land * 0.3);
      chip.visible = p < 0.58;
      chipMat.uniforms.uFade.value = 1;
      if (rise > 0) {
        // the chip comes up out of the wax and unrolls into the words, while the envelope falls away behind them
        const up = ease(0, 0.45, rise);
        const un = ease(0.25, 0.85, rise);
        const drift = ease(0.4, 1, rise) * 2.6;
        letter.rotation.x *= 1 - un;
        letter.rotation.y *= 1 - un;
        letter.rotation.z *= 1 - un;
        letter.position.y -= drift;
        const z = TOP + 0.05 + up * 0.3 + un * 0.4;
        const nearer = 1 - (z * s) / camera.position.z;
        // it comes to rest where the letter that can be turned will take its place
        const tall = (Math.min(0.765, 0.86 * camera.aspect * 1.4) * VIEW * nearer) / s;
        chip.visible = true;
        chipMat.uniforms.uFade.value = ease(0, 0.12, rise);
        chipMat.uniforms.uMorph.value = 1 - un;
        chipMat.uniforms.uSheet.value.set(mix(1, 0.72, un), 1);
        chip.scale.set(mix(d, tall / 1.4, un), mix(d, tall, un), 1);
        const rest = (0.08 * VIEW * nearer - letter.position.y) / s;
        const seat = SPOT.y + (up * 0.12 + drift) / s;
        chip.position.set(0, mix(seat, rest, un), z);
        chip.rotation.set(0, 0, (1 - un) * 0.3 - Math.sin(un * Math.PI) * 0.35);
      }

      // one drop falls, spreads and is pressed
      const fall = ease(0.35, 0.41, p);
      drop.visible = p > 0.345 && fall < 1;
      drop.rotation.x = Math.PI / 2;
      drop.position.set(SPOT.x, SPOT.y, TOP + 0.06 + (1 - fall ** 2) * 1.1);
      drop.scale.setScalar(ease(0.34, 0.37, p) * 1.25);
      const spread = ease(0.405, 0.48, p);
      const pressed = ease(0.545, 0.565, p);
      const made = p > 0.57;
      dome.visible = spread > 0 && !made;
      const r = mix(0.07, 0.205, spread) * mix(1, 1.09, pressed);
      dome.scale.set(r, r, mix(0.1, 0.075, spread) * mix(1, 0.6, pressed));
      dome.position.set(SPOT.x, SPOT.y, TOP);
      seal.visible = made;
      seal.position.set(SPOT.x, SPOT.y, TOP);

      const down = ease(0.475, 0.565, p);
      const up = ease(0.585, 0.66, p);
      press.visible = p > 0.45 && p < 0.67;
      press.position.set(SPOT.x + (1 - down) * 0.5 + up * 0.62, SPOT.y + (1 - down) * 0.35 + up * 0.5, TOP + 0.03 + (1 - down) * 0.75 + up * 0.8);
      press.rotation.set((1 - down) * -0.2 - up * 0.25, (1 - down) * 0.3 + up * 0.35, 0);
      const fadeIn = Math.min(ease(0.45, 0.48, p), 1 - ease(0.64, 0.67, p));
      for (const m of [brass, wood]) m.uniforms.uFade.value = fadeIn;

      waxShade.position.set(SPOT.x + 0.035, SPOT.y - 0.045, TOP + 0.001);
      const ring = made ? 0.235 : p > 0.41 ? r : 0.14;
      waxShade.scale.set(ring * 3.1, ring * 3.1, 1);
      (waxShade.material as ShaderMaterial).uniforms.uFade.value = (p > 0.41 ? 0.62 : 0.42 * land) * (Math.cos(letter.rotation.y) > 0 ? 1 : 0);

      // postage goes down with a tap, then the postmark
      const stick = ease(0.82, 0.86, p);
      postage.visible = postShade.visible = stick > 0;
      const back = -0.0155;
      postage.scale.set(0.3 * mix(1.5, 1, stick), 0.371 * mix(1.5, 1, stick), 1);
      postage.position.set(-0.655, 0.35, back - 0.002 - (1 - stick) * 0.35);
      postage.rotation.z = -0.05 - (1 - stick) * 0.3;
      (postage.material as ShaderMaterial).uniforms.uFade.value = ease(0.82, 0.835, p);
      postShade.position.set(-0.645, 0.335, back - 0.001);
      postShade.scale.set(0.5, 0.58, 1);
      (postShade.material as ShaderMaterial).uniforms.uFade.value = stick * 0.35;
      const inked = ease(0.88, 0.9, p);
      postmark.visible = inked > 0;
      postmark.scale.set(0.8 * mix(1.12, 1, inked), 0.336 * mix(1.12, 1, inked), 1);
      postmark.position.set(-0.36, 0.38, back - 0.006);
      postmark.rotation.z = 0.07;
      (postmark.material as ShaderMaterial).uniforms.uFade.value = inked * 0.9;
    },
    dispose() {
      seal.geometry.dispose();
      trash.forEach((d) => d.dispose());
    },
  };
}
