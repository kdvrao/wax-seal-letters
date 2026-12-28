import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Raycaster,
  MirroredRepeatWrapping,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  TextureLoader,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  type Texture,
} from 'three';
import { mulberry32 } from '../../../src/shared/letter/math';
import type { House } from './houses';
import { createDelivery } from './delivery';
import { createMaking, type Dress, type Making } from './making';
import { brushTile, LAMPS, makeSky, paintMaterial, plain, roomMaterial, skyMaterial, smokeMaterial } from './paint';
import { paintRoom, treeTexture } from './rooms';
import { figureTexture, FRAME_H, FRAME_W, FRAMES, glowTexture, groundTexture, hallTexture, lampTexture, leafTexture, letterTexture, moonTexture } from './sprites';

/** Where the view stands: the point it looks at, how much height it sees, and where that point sits on screen. */
export interface Pose {
  x: number;
  y: number;
  h: number;
  /** Offset of the point from the middle of the screen, as a fraction of it. Right and up are positive. */
  sx: number;
  sy: number;
  dusk: number;
  wine: number;
  /** 1 in the last scene, when the moon is out and the letters are delivered. */
  moon: number;
  /** Where it comes to rest and its radius, as fractions of the screen height from its middle. */
  moonX: number;
  moonY: number;
  moonR: number;
}

export interface Art {
  houses: ReadonlyArray<House & { src: string }>;
  sky: string;
}

/** Where the letter being made sits on screen, and how far along it is. */
export interface Make {
  p: number;
  x: number;
  y: number;
  size: number;
  yaw?: number;
  rise?: number;
}

export interface World {
  ready: Promise<void>;
  /** The centre and height of a story window, in scene units. */
  windowAt(i: number): { x: number; y: number; h: number; w: number };
  pose: Pose;
  open(i: number, amount: number): void;
  /** Lets the wall round a window fall into shadow while it is being looked at. */
  focus(i: number, amount: number): void;
  pointer(x: number, y: number): void;
  /** Which story window is under this point of the screen, or -1. */
  hit(x: number, y: number): number;
  hover(i: number): void;
  /** Shows the letter being made, or hides it. */
  make(at: Make | null): void;
  /** Changes what the letter being made looks like: its wax, initials, words or address. */
  dress(d: Partial<Dress>): void;
  /** Where her letter is on screen, as fractions of it from the middle. */
  hand(): { x: number; y: number };
  /** Paints the letter ahead of time, so nothing stutters when it is first seen. */
  prepare(): void;
  frame(seconds: number, still: boolean): void;
  resize(w: number, h: number, ratio: number): void;
  dispose(): void;
}

const FOV = 24;
const TAN = Math.tan((FOV * Math.PI) / 360);
const FIGURE_H = 0.86;
const LAMP_H = 1.62;
const KERB_Z = 1.05;
const LAP = 0.02;

interface Story {
  /** 0 is a sleeping house, 1 is one with its lights on. */
  home: Array<{ value: number }>;
  doorX: number;
  leafDoor: Group;
  hall: Mesh;
  spill: Mesh;
  smoke: ShaderMaterial;
  group: Group;
  left: Group;
  right: Group;
  glow: Sprite;
  x: number;
  y: number;
  w: number;
  h: number;
  open: number;
  hit: Mesh;
  warm: number;
}

/** When each window comes on: red is the hour, green the panes, blue the light spilling round them. */
function glassMap(h: House, seed: number): Texture {
  const w = 384;
  const k = w / h.size[0];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = Math.round(h.size[1] * k);
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  const draw = (pad: number, paint: (on: number) => string, blur: number): void => {
    const r2 = mulberry32(seed);
    g.filter = blur ? `blur(${blur}px)` : 'none';
    for (const b of h.windows) {
      const on = r2();
      const dark = r2() < 0.22;
      if (dark) continue;
      g.fillStyle = paint(0.3 + on * 0.5);
      g.fillRect((b[0] - pad) * k, (b[1] - pad) * k, (b[2] - b[0] + pad * 2) * k, (b[3] - b[1] + pad * 2) * k);
    }
  };
  draw(26, (on) => `rgb(${Math.round(on * 255)},0,150)`, 7);
  draw(0, (on) => `rgb(${Math.round(on * 255)},255,60)`, 0);
  g.filter = 'none';
  return plain(new CanvasTexture(c));
}

export function createWorld(canvas: HTMLCanvasElement, art: Art, sealText: string): World {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  renderer.toneMapping = NeutralToneMapping;
  const sky = makeSky();
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 80);
  const trash: Array<{ dispose(): void }> = [renderer];
  const keep = <T extends { dispose(): void }>(d: T): T => {
    trash.push(d);
    return d;
  };

  const loader = new TextureLoader();
  const waits: Array<Promise<unknown>> = [];
  const load = (src: string): Texture => {
    let done: () => void = () => undefined;
    waits.push(new Promise<void>((r) => (done = r)));
    const t = plain(loader.load(src, () => done(), undefined, () => done()), 8);
    return keep(t);
  };

  const brush = keep(brushTile());
  const glow = keep(glowTexture());
  const plane = keep(new PlaneGeometry(1, 1));

  // ---- sky -----------------------------------------------------------------------------------------------
  const skyTex = load(art.sky);
  skyTex.wrapS = skyTex.wrapT = RepeatWrapping;
  const skyMat = keep(skyMaterial(sky, skyTex, brush));
  const skyMesh = new Mesh(plane, skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  // ---- ground --------------------------------------------------------------------------------------------
  const groundTex = keep(groundTexture());
  groundTex.wrapS = MirroredRepeatWrapping;
  const groundGeo = keep(new PlaneGeometry(48, 9));
  const uv = groundGeo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 6);
  const groundMat = keep(paintMaterial(sky, { map: groundTex, brush, boil: 0.001, detail: 0.1 }));
  const ground = new Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, 1.6);
  ground.renderOrder = -6;
  scene.add(ground);

  // ---- houses --------------------------------------------------------------------------------------------
  const leafTex = keep(leafTexture());
  const stories: Story[] = [];
  const neighbours: Array<{ value: number }> = [];
  const maps = art.houses.map((h) => load(h.src));
  const widthOf = (h: House): number => (h.height * h.size[0]) / h.size[1];
  const total = art.houses.reduce((s, h) => s + widthOf(h) + h.gap, 0) - LAP * (art.houses.length - 1);

  const addHouse = (i: number, x: number, z: number, o: { story: boolean; haze: number; scale: number; flip: boolean; order: number }): void => {
    const h = art.houses[i];
    const w = widthOf(h) * o.scale;
    const hh = h.height * o.scale;
    const [iw, ih] = h.size;
    const hole: [number, number, number, number] = [h.story[0] / iw, 1 - h.story[3] / ih, h.story[2] / iw, 1 - h.story[1] / ih];
    const doorway: [number, number, number, number] = [h.door[0] / iw, 1 - h.door[3] / ih, h.door[2] / iw, 1 - h.door[1] / ih];
    const mat = keep(
      paintMaterial(sky, {
        map: maps[i],
        brush,
        glass: keep(glassMap(o.story ? h : { ...h, windows: [...h.windows, h.story] }, 31 + i * 17 + (o.flip ? 5 : 0))),
        haze: o.haze,
        hole: o.story ? hole : undefined,
        door: o.story ? doorway : undefined,
      }),
    );
    const mesh = new Mesh(plane, mat);
    mesh.scale.set(o.flip ? -w : w, hh, 1);
    if (o.flip) mat.side = 2;
    mesh.position.set(x, hh / 2 - 0.02, z);
    mesh.renderOrder = o.order;
    scene.add(mesh);
    if (!o.story) {
      neighbours.push(mat.uniforms.uHome);
      return;
    }
    const home = [mat.uniforms.uHome];

    // the window that opens: a room set back behind the wall, a frame, and two leaves on hinges
    const sw = (hole[2] - hole[0]) * w;
    const sh = (hole[3] - hole[1]) * hh;
    const cx = x + ((hole[0] + hole[2]) / 2 - 0.5) * w;
    const cy = mesh.position.y + ((hole[1] + hole[3]) / 2 - 0.5) * hh;
    const group = new Group();
    group.position.set(cx, cy, z);
    const painted = paintRoom(i);
    // wall, table and curtains hang at different depths, so leaning changes what you can see
    for (const [tex, depth, kx, ky, order] of [
      [painted.back, 0.42, 1.36, 1.24, -4],
      [painted.front, 0.13, 1.1, 1.07, -3],
      [painted.drapes, 0.05, 1.26, 1.1, -2],
    ] as const) {
      const m = new Mesh(plane, keep(roomMaterial(sky, keep(tex))));
      home.push((m.material as ShaderMaterial).uniforms.uHome);
      m.scale.set(sw * kx, sh * ky, 1);
      m.position.z = -depth;
      m.renderOrder = order;
      group.add(m);
    }

    const trim = Math.min(sw, sh) * 0.085;
    const wood = keep(paintMaterial(sky, { map: leafTex, brush, boil: 0.001, detail: 0.2, keep: 0.8 }));
    wood.uniforms.uFrame.value = new Vector4(0.01, 0.02, 0.06, 0.96);
    const bar = (bw: number, bh: number, bx: number, by: number, bz: number): void => {
      const m = new Mesh(plane, wood);
      m.scale.set(bw, bh, 1);
      m.position.set(bx, by, bz);
      group.add(m);
    };
    bar(sw + trim * 2, trim, 0, sh / 2 + trim / 2, 0.012);
    bar(trim, sh, -sw / 2 - trim / 2, 0, 0.012);
    bar(trim, sh, sw / 2 + trim / 2, 0, 0.012);
    bar(sw + trim * 4, trim * 1.5, 0, -sh / 2 - trim * 0.7, 0.03);

    const leaf = (side: -1 | 1): Group => {
      const hinge = new Group();
      hinge.position.set((side * sw) / 2, 0, 0.02);
      const m = new Mesh(plane, keep(paintMaterial(sky, { map: leafTex, brush, boil: 0.001, detail: 0.2, keep: 0.72 })));
      (m.material as ShaderMaterial).side = 2;
      m.scale.set(sw / 2, sh, 1);
      m.position.x = (-side * sw) / 4;
      hinge.add(m);
      group.add(hinge);
      return hinge;
    };
    const g = new Sprite(keep(new SpriteMaterial({ map: glow, color: '#ff9a48', blending: AdditiveBlending, transparent: true, opacity: 0, depthWrite: false })));
    g.scale.set(sw * 4.4, sh * 2.6, 1);
    g.position.z = 0.05;
    g.renderOrder = 4;
    group.add(g);
    const target = new Mesh(plane, keep(new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })));
    target.scale.set(sw * 1.5, sh * 1.25, 1);
    target.position.z = 0.04;
    target.userData.story = i;
    group.add(target);
    scene.add(group);

    // the front door, the hall behind it, and the light it lets out on to the snow
    const dw = (doorway[2] - doorway[0]) * w;
    const dh = (doorway[3] - doorway[1]) * hh;
    const doorX = x + ((doorway[0] + doorway[2]) / 2 - 0.5) * w;
    const doorY = mesh.position.y + ((doorway[1] + doorway[3]) / 2 - 0.5) * hh;
    const hall = new Mesh(plane, keep(roomMaterial(sky, keep(hallTexture(i)))));
    hall.scale.set(dw * 1.16, dh * 1.04, 1);
    hall.position.set(doorX, doorY, z - 0.14);
    hall.renderOrder = -4;
    const leafDoor = new Group();
    leafDoor.position.set(doorX + dw / 2, doorY, z - 0.004);
    const face = new Mesh(plane, keep(paintMaterial(sky, { map: maps[i], brush, boil: 0 })));
    (face.material as ShaderMaterial).uniforms.uFrame.value = new Vector4(doorway[0], doorway[1], doorway[2] - doorway[0], doorway[3] - doorway[1]);
    (face.material as ShaderMaterial).side = 2;
    face.scale.set(dw * 1.02, dh * 1.01, 1);
    face.position.x = -dw / 2;
    face.renderOrder = -3;
    leafDoor.add(face);
    const spill = new Mesh(plane, keep(new MeshBasicMaterial({ map: glow, color: '#ff9d4a', blending: AdditiveBlending, transparent: true, opacity: 0, depthWrite: false })));
    spill.rotation.x = -Math.PI / 2;
    spill.scale.set(1.5, 2.1, 1);
    spill.position.set(doorX - 0.05, 0.02, 0.75);
    spill.renderOrder = -5.5;
    const smoke = keep(smokeMaterial(sky, i));
    const plume = new Mesh(plane, smoke);
    plume.scale.set(0.7, 1.15, 1);
    plume.position.set(x + (h.chimney[0] / iw - 0.5) * w, hh * (1 - h.chimney[1] / ih) + 0.55, z - 0.02);
    plume.renderOrder = -6.5;
    scene.add(hall, leafDoor, spill, plume);
    stories[i] = { home, doorX, leafDoor, hall, spill, smoke, group, left: leaf(-1), right: leaf(1), glow: g, x: cx, y: cy, w: sw, h: sh, open: 0, hit: target, warm: 0 };
  };

  let x = -total / 2;
  // a page with no houses is only sky and snow, and loads in a moment
  const bare = art.houses.length === 0;
  art.houses.forEach((h, i) => {
    const w = widthOf(h);
    x += h.gap / 2;
    addHouse(i, x + w / 2, h.z + i * 0.002, { story: true, haze: 0, scale: 1, flip: false, order: -1 + i * 0.1 });
    x += w + h.gap / 2 - LAP;
  });
  // Neighbours overlap a little, each at its own depth, and are always painted from the back to the front.
  // Without that their soft edges show whatever happens to be behind, and the seam blinks.
  // the street carries on past the five houses, and a second row shows over the roofs in the mist
  let edgeR = x;
  let edgeL = -total / 2;
  for (const [n, i] of (bare ? [] : [1, 3, 0, 2]).entries()) {
    const w = widthOf(art.houses[i]);
    addHouse(i, edgeR + w / 2 - 0.05, -0.05 - n * 0.02, { story: false, haze: 0.06, scale: 1, flip: true, order: -7.1 - n * 0.1 });
    edgeR += w - 0.05;
  }
  for (const [n, i] of (bare ? [] : [3, 1, 2, 0]).entries()) {
    const w = widthOf(art.houses[i]);
    addHouse(i, edgeL - w / 2 + 0.05, -0.05 - n * 0.02, { story: false, haze: 0.06, scale: 1, flip: true, order: -7.1 - n * 0.1 });
    edgeL -= w - 0.05;
  }
  let bx = -13;
  for (let n = 0; !bare && bx < 13; n++) {
    const i = [2, 0, 3, 1][n % 4];
    const w = widthOf(art.houses[i]) * 1.22;
    addHouse(i, bx + w / 2, -4.2 + n * 0.01, { story: false, haze: 0.62, scale: 1.08 + 0.07 * Math.sin(n * 2.1), flip: n % 2 === 0, order: -9 + n * 0.01 });
    bx += w * 0.94;
  }

  // ---- trees and lamps ----------------------------------------------------------------------------------
  const treeTex = keep(treeTexture());
  const treeMat = keep(paintMaterial(sky, { map: treeTex, brush, boil: 0.004 }));
  const treeW = (th: number): number => th * 0.75;
  for (const [tx, th, tz, flip] of [
    [-total / 2 - 0.85, 2.5, 0.75, 1],
    [total / 2 + 0.95, 2.7, 0.7, 1],
    [-total / 2 - 4.1, 2.6, 0.8, -1],
  ] as const) {
    const m = new Mesh(plane, treeMat);
    m.scale.set(treeW(th) * flip, th, 1);
    treeMat.side = 2;
    m.position.set(tx, th / 2 - 0.02, tz);
    scene.add(m);
  }

  const lampMat = keep(paintMaterial(sky, { map: keep(lampTexture()), brush, boil: 0.0015 }));
  const lampGlows: Sprite[] = [];
  // between one front door and the next window, so neither is ever hidden; the kerb is nearer than the wall
  const lampXs = stories.map((st, i) => (st.doorX + 0.17 + (stories[i + 1] ? stories[i + 1].x - stories[i + 1].w / 2 : total / 2 + 0.1)) / 2 * 0.94);
  for (let i = 0; !bare && i < LAMPS; i++) {
    const m = new Mesh(plane, lampMat);
    m.scale.set(LAMP_H / 4, LAMP_H, 1);
    m.position.set(lampXs[i], LAMP_H / 2, KERB_Z);
    scene.add(m);
    sky.uLamps.value[i].set(lampXs[i], LAMP_H * 0.85, KERB_Z - 0.35);
    const s = new Sprite(keep(new SpriteMaterial({ map: glow, color: '#ffb35c', blending: AdditiveBlending, transparent: true, opacity: 0, depthWrite: false })));
    s.position.set(lampXs[i], LAMP_H * 0.85, KERB_Z + 0.02);
    s.scale.setScalar(1.5);
    s.renderOrder = 6;
    scene.add(s);
    lampGlows.push(s);
  }

  // ---- the figure in the red coat -----------------------------------------------------------------------
  const figTex = keep(figureTexture());
  const figMat = keep(paintMaterial(sky, { map: figTex, brush, boil: 0.0004, detail: 0.08 }));
  const figure = new Mesh(plane, figMat);
  figure.scale.set((FIGURE_H * FRAME_W) / FRAME_H, FIGURE_H, 1);
  scene.add(figure);
  const shade = new Mesh(plane, keep(new MeshBasicMaterial({ map: glow, color: '#24101c', transparent: true, opacity: 0.4, depthWrite: false })));
  shade.rotation.x = -Math.PI / 2;
  shade.scale.set(0.52, 0.16, 1);
  shade.renderOrder = -5;
  scene.add(shade);
  const parcel = new Mesh(plane, keep(paintMaterial(sky, { map: keep(letterTexture()), brush, boil: 0, detail: 0.05, keep: 0.8 })));
  const LETTER_W = (56 / FRAME_H) * FIGURE_H;
  parcel.scale.set(LETTER_W, LETTER_W / 1.4, 1);
  parcel.renderOrder = 3;
  scene.add(parcel);
  const delivery = createDelivery(stories.map((s) => s.doorX));
  let walkX = Number.NaN;

  // ---- snow ---------------------------------------------------------------------------------------------
  const rnd = mulberry32(88);
  const N = 620;
  const seeds: number[] = [];
  for (let i = 0; i < N; i++) seeds.push(rnd(), rnd(), rnd());
  const snowGeo = keep(new BufferGeometry());
  snowGeo.setAttribute('position', new Float32BufferAttribute(seeds, 3));
  const snowMat = keep(
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { ...sky, uAmount: { value: 0 }, uView: { value: new Vector4() }, uPx: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform float uTime, uAmount, uPx;
        uniform vec4 uView;
        varying float vA;
        void main() {
          // flakes fill whatever the view sees, and stay in the world as it moves
          float depth = 0.35 + position.z * 0.9;
          vec2 size = uView.zw * 1.25;
          float speed = 0.10 + position.x * 0.09;
          vec2 p = vec2(position.x, position.y) * size;
          p.y -= uTime * speed * size.y * 0.35;
          p.x += sin(uTime * (0.4 + position.y) + position.z * 40.0) * 0.03 * size.x;
          p -= uView.xy * depth;
          p = mod(p, size) - size * 0.5;
          vA = step(position.z, uAmount) * smoothstep(0.0, 0.25, uAmount);
          gl_Position = projectionMatrix * vec4(p, -uView.w / (2.0 * ${TAN.toFixed(5)}), 1.0);
          gl_PointSize = uPx * (1.6 + position.z * position.z * 7.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(1.0, 0.96, 0.93, smoothstep(0.5, 0.18, d) * vA * 0.8);
        }
      `,
    }),
  );
  snowMat.depthTest = false;
  const snow = new Points(snowGeo, snowMat);
  snow.frustumCulled = false;
  snow.renderOrder = 9;
  scene.add(snow);

  // ---- the moon, small and far off -----------------------------------------------------------------------
  const moonMat = keep(new SpriteMaterial({ map: keep(moonTexture()), transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false }));
  const moon = new Sprite(moonMat);
  moon.renderOrder = -9.5;
  scene.add(moon);

  // ---- the letter being made --------------------------------------------------------------------------------
  let making: Making | null = null;
  let make: Make | null = null;
  let makeP = 0;
  let dressed: Partial<Dress> = { initial: sealText };

  // ---- state ----------------------------------------------------------------------------------------------
  const pose: Pose = { x: 0, y: 2, h: 5, sx: 0, sy: 0, dusk: 0, wine: 0, moon: 0, moonX: 0, moonY: 0.18, moonR: 0.2 };
  const ptr = new Vector2();
  const ptrNow = new Vector2();
  const ray = new Raycaster();
  let aspect = 1.6;
  let hovered = -1;
  let last = 0;
  let px = 1;
  const look = new Vector3();

  const place = (): { cx: number; cy: number; w: number } => {
    const w = pose.h * aspect;
    return { cx: pose.x - pose.sx * w, cy: pose.y - pose.sy * pose.h, w };
  };

  function prepare(): void {
    if (making) return;
    making = createMaking(brush, glow, dressed.initial || sealText);
    making.dress(dressed);
    making.resize(aspect);
    making.frame({ p: 0.6, x: 0, y: 0, size: 1, time: 0, still: true, px: 0, py: 0 });
    renderer.compile(making.scene, making.camera);
  }

  return {
    ready: Promise.all(waits).then(() => undefined),
    pose,
    windowAt: (i) => ({ x: stories[i].x, y: stories[i].y, h: stories[i].h, w: stories[i].w }),
    open(i, amount) {
      stories[i].open = amount;
    },
    focus(i, amount) {
      const s = stories[i];
      sky.uFocus.value.set(s.x, s.y, s.h, amount);
    },
    pointer(nx, ny) {
      ptr.set(nx, ny);
    },
    hit(nx, ny) {
      ray.setFromCamera(new Vector2(nx, ny), camera);
      const got = ray.intersectObjects(stories.map((s) => s.hit));
      return got.length ? (got[0].object.userData.story as number) : -1;
    },
    hover(i) {
      hovered = i;
    },
    make(at) {
      if (at && !make) makeP = at.p;
      make = at;
    },
    dress(d) {
      const next = d.initial === '' ? { ...d, initial: sealText } : d;
      dressed = { ...dressed, ...next };
      making?.dress(next);
    },
    hand() {
      const at = new Vector3(figure.position.x + 0.12, 0.42, figure.position.z).project(camera);
      return { x: at.x / 2, y: at.y / 2 };
    },
    prepare,
    resize(w, h, ratio) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      aspect = w / h;
      px = ratio * (h / 800);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      making?.resize(aspect);
      skyMat.uniforms.uAspect.value = aspect;
    },
    frame(seconds, still) {
      const dt = Math.min(0.05, Math.max(0, seconds - last));
      last = seconds;
      const t = still ? 0 : seconds;
      sky.uTime.value = t;
      sky.uDusk.value = pose.dusk;
      sky.uWine.value = pose.wine;
      ptrNow.lerp(still ? new Vector2() : ptr, still ? 1 : 1 - Math.exp(-dt * 3.2));

      const { cx, cy, w } = place();
      const d = pose.h / (2 * TAN);
      const lean = pose.h * 0.035;
      camera.position.set(cx + ptrNow.x * lean, Math.max(0.22, cy + ptrNow.y * lean * 0.5), d);
      look.set(cx + ptrNow.x * lean * 0.25, cy + ptrNow.y * lean * 0.1, 0);
      camera.lookAt(look);
      camera.updateMatrixWorld();
      skyMat.uniforms.uLift.value = (cy - 2.4) * 0.12;
      skyMat.uniforms.uShift.value = cx * 0.006 + ptrNow.x * 0.002;

      // things at the kerb step out of the way when the view comes close to the wall
      const near = Math.min(1, Math.max(0, (pose.h - 2.6) / 1.6));
      for (const m of [lampMat, treeMat, figMat]) m.uniforms.uFade.value = near;
      const night = Math.min(1, Math.max(0, (pose.dusk - 0.35) / 0.4));
      stories.forEach((s, i) => {
        s.warm += ((i === hovered ? 1 : 0) - s.warm) * (still ? 1 : 1 - Math.exp(-dt * 7));
        const a = s.open * 2.2;
        const draught = still ? 0 : Math.sin(seconds * 0.9 + i) * 0.03 * s.open;
        s.left.rotation.y = -(a + draught + s.warm * 0.2 * (1 - s.open));
        s.right.rotation.y = a - draught + s.warm * 0.2 * (1 - s.open);
        s.glow.material.opacity = night * (0.2 + 0.16 * s.warm) * (1 - s.open * 0.55) * s.home[0].value;
      });
      lampGlows.forEach((g, i) => {
        g.material.opacity = near * night * (0.62 + (still ? 0 : 0.05 * Math.sin(seconds * 9 + i * 2) * Math.sin(seconds * 3.1 + i)));
      });

      const end = Math.min(1, Math.max(0, (pose.moon - 0.35) / 0.5));
      const round = delivery.update({ dt, on: pose.moon > 0.6, still, left: cx - w / 2, right: cx + w / 2 });
      neighbours.forEach((u) => (u.value = 1 - 0.8 * end));
      stories.forEach((s, i) => {
        const lights = 1 + (round.homes[i] - 1) * end;
        for (const u of s.home) u.value = lights;
        const ajar = round.doors[i] * end;
        s.leafDoor.rotation.y = -ajar * 1.32;
        s.hall.visible = ajar > 0.001;
        (s.hall.material as ShaderMaterial).uniforms.uHome.value = 1;
        s.spill.visible = ajar > 0.001;
        (s.spill.material as MeshBasicMaterial).opacity = ajar * 0.62;
        s.smoke.uniforms.uAmount.value = round.homes[i] * end;
      });

      // She keeps walking. If the view has left her behind, she comes in again from its left edge.
      // In the last scene the round decides where she is.
      let row = 0;
      let depth = KERB_Z + 0.22;
      let moving = true;
      parcel.visible = false;
      if (pose.moon > 0.6) {
        walkX = round.x;
        row = round.carrying ? 0 : 1;
        depth = KERB_Z + 0.22 - round.near * 0.82;
        moving = round.moving;
        if (round.parcel) {
          parcel.visible = true;
          const at = round.parcel;
          parcel.position.set(at.x, at.y, depth + 0.03 + (0.02 - depth) * at.in);
          parcel.rotation.z = 0.16 * (1 - at.in);
          (parcel.material as ShaderMaterial).uniforms.uFade.value = at.fade;
        }
      } else {
        if (Number.isNaN(walkX)) walkX = cx - w * 0.3;
        walkX += dt * 0.34;
        if (walkX > cx + w * 0.62 || walkX < cx - w * 0.75) walkX = cx - w * 0.6;
      }
      const step = still || !moving ? 0 : Math.floor((walkX / 0.52) * FRAMES);
      figMat.uniforms.uFrame.value.set((((step % FRAMES) + FRAMES) % FRAMES) / FRAMES, row ? 0 : 0.5, 1 / FRAMES, 0.5);
      const fx = still && pose.moon <= 0.6 ? cx - w * 0.18 : walkX;
      shade.material.opacity = 0.4 * near;
      figure.position.set(fx, FIGURE_H / 2 + 0.005, depth);
      shade.position.set(fx, 0.012, depth - 0.02);

      snowMat.uniforms.uAmount.value = still ? 0.35 : Math.min(1, 0.2 + pose.dusk * 0.6) * (pose.y > 5 ? 0.3 : 1 - 0.45 * sky.uFocus.value.w);
      snowMat.uniforms.uView.value.set(cx, cy, w, pose.h);
      snowMat.uniforms.uPx.value = px;

      moonMat.opacity = Math.min(1, pose.moon * 1.4);
      const back = (d + 6) / d;
      moon.position.set(cx + pose.moonX * pose.h * back, cy + (pose.moonY - (1 - pose.moon) * 0.25) * pose.h * back, -6);
      moon.scale.setScalar(pose.h * pose.moonR * 2 * back);

      renderer.clear();
      renderer.render(scene, camera);
      if (make) {
        if (!making) prepare();
        makeP += (make.p - makeP) * (still ? 1 : 1 - Math.exp(-dt * 9));
        making?.frame({ p: makeP, x: make.x, y: make.y, size: make.size, time: seconds, still, px: ptrNow.x, py: ptrNow.y, yaw: make.yaw, rise: make.rise });
        renderer.clearDepth();
        if (making) renderer.render(making.scene, making.camera);
      }
    },
    dispose() {
      making?.dispose();
      trash.forEach((d) => d.dispose());
    },
  };
}
