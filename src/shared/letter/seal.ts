import {
  BackSide,
  BufferGeometry,
  Color,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshToonMaterial,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { mulberry32, sampleClosed, sealOutline } from './math';
import { emblemField, sampleField, shadowCanvas, type EmblemField } from './textures';
import type { LetterStyle } from './types';

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Height above the surface the seal sits on, at local (x, y), relative to the seal centre. */
export type Conform = (lx: number, ly: number) => number;

interface PolarOpts {
  rings: number;
  segments: number;
  /** Maps 0..1 ring fraction to a 0..1 radial position. */
  spacing: (t: number) => number;
  radiusAt: (theta: number) => number;
  height: (rho: number, theta: number, lx: number, ly: number) => number;
  uv?: boolean;
  /** Optional vertex colour, linear RGB. */
  color?: (rho: number, theta: number, lx: number, ly: number) => [number, number, number];
}

function polarGeometry(o: PolarOpts): BufferGeometry {
  const { rings, segments: nA } = o;
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const push = (rho: number, theta: number): void => {
    const R = o.radiusAt(theta) * rho;
    const x = Math.cos(theta) * R;
    const y = Math.sin(theta) * R;
    pos.push(x, y, o.height(rho, theta, x, y));
    uv.push(0.5 + 0.5 * rho * Math.cos(theta), 0.5 + 0.5 * rho * Math.sin(theta));
    if (o.color) col.push(...o.color(rho, theta, x, y));
  };
  push(0, 0);
  for (let i = 1; i <= rings; i++) {
    const rho = o.spacing(i / rings);
    for (let j = 0; j < nA; j++) push(rho, (j / nA) * Math.PI * 2);
  }
  const idx: number[] = [];
  const v = (i: number, j: number): number => 1 + (i - 1) * nA + (((j % nA) + nA) % nA);
  for (let j = 0; j < nA; j++) idx.push(0, v(1, j), v(1, j + 1));
  for (let i = 1; i < rings; i++) {
    for (let j = 0; j < nA; j++) {
      const a = v(i, j);
      const b = v(i, j + 1);
      const c = v(i + 1, j);
      const d = v(i + 1, j + 1);
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  if (o.uv) g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  if (o.color) g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const OUTLINE_POINTS = 128;
const SINK = 0.0018;

function outlineFn(style: LetterStyle): { radiusAt: (t: number) => number; lobeAt: (t: number) => number } {
  const radii = sealOutline(style.seal.seed, OUTLINE_POINTS, style.seal.irregularity);
  const k = 0.25 * style.seal.irregularity;
  return {
    radiusAt: (t) => style.seal.radius * sampleClosed(radii, t),
    lobeAt: (t) => (k > 0 ? Math.max(-1, Math.min(1, (sampleClosed(radii, t) - 1) / k)) : 0),
  };
}

/**
 * The seal body: a dense displaced mesh. Poured wax gives an irregular outer edge, a thick rolled rim that
 * rises where the wax was pushed out, a pressed disc, a fine ring and the emblem in soft relief.
 */
export function sealGeometry(style: LetterStyle, field: EmblemField | null, conform: Conform, inked = false): BufferGeometry {
  const s = style.seal;
  const T = s.thickness;
  const { radiusAt, lobeAt } = outlineFn(style);
  const rnd = mulberry32(s.seed * 31 + 5);
  const p1 = rnd() * 6.28;
  const p2 = rnd() * 6.28;
  const p3 = rnd() * 6.28;
  const p4 = rnd() * 6.28;
  const RC = 0.82; // rim crest
  const RI = 0.64; // foot of the inner shoulder
  const EMB = 0.54; // emblem half-extent in units of the radius
  const base = new Color(s.color);
  const dark = base.clone().multiplyScalar(0.4);
  const light = base.clone().lerp(new Color(1, 1, 1), 0.55);
  const inkColor = (rho: number, theta: number, lx: number, ly: number): [number, number, number] => {
    let k = 0;
    if (field && rho < 0.6) {
      const f = sampleField(field, lx / s.radius / (2 * EMB) + 0.5, 0.5 - ly / s.radius / (2 * EMB));
      k = smooth(0.38, 0.55, f);
    }
    k = Math.max(k, 1 - smooth(0.006, 0.015, Math.abs(rho - 0.585)));
    // One clean crescent of light on the upper left of the rim.
    const a = 1 - Math.abs(theta - 2.45) / 0.55;
    const hl = a > 0 ? 1 - smooth(0, 0.012, Math.abs(rho - 0.83) - 0.034 * a) : 0;
    const c = base.clone().lerp(dark, k).lerp(light, hl * (1 - k));
    return [c.r, c.g, c.b];
  };
  return polarGeometry({
    color: inked ? inkColor : undefined,
    rings: 190,
    segments: 288,
    spacing: (t) => Math.sin((t * Math.PI) / 2),
    radiusAt,
    height: (rho, theta, lx, ly) => {
      const rimH = T * (1 + 0.4 * lobeAt(theta)) * (1 + 0.07 * Math.sin(5 * theta + p1) + 0.04 * Math.sin(11 * theta + p2));
      const discH = T * 0.36;
      let h: number;
      if (rho >= RC) {
        const e = (rho - RC) / (1 - RC);
        h = rimH * (1 - e ** 2.3);
      } else if (rho >= RI) {
        const t = (rho - RI) / (RC - RI);
        h = discH + (rimH - discH) * (0.5 - 0.5 * Math.cos(Math.PI * t));
      } else {
        h = discH * (0.94 + 0.06 * (rho / RI) ** 2);
      }
      const ux = lx / s.radius;
      const uy = ly / s.radius;
      if (rho < RI) h += T * 0.03 * Math.sin(6.5 * ux + p3) * Math.sin(5.5 * uy + p4);
      h += T * 0.15 * Math.exp(-(((rho - 0.585) / 0.016) ** 2));
      if (field && rho < 0.58) {
        const f = sampleField(field, ux / (2 * EMB) + 0.5, 0.5 - uy / (2 * EMB));
        h += f * s.relief * T * 0.55 * smooth(0.58, 0.5, rho);
      }
      return h - SINK + conform(lx, ly);
    },
  });
}

/** Flat disc that follows the surface: the soft contact shadow, or the ink ring in flat-ink mode. */
function footprintGeometry(style: LetterStyle, scale: number, grow: number, lift: number, conform: Conform, uv: boolean): BufferGeometry {
  const { radiusAt } = outlineFn(style);
  return polarGeometry({
    rings: 10,
    segments: 96,
    spacing: (t) => t,
    radiusAt: (t) => radiusAt(t) * scale + grow,
    height: (_r, _t, lx, ly) => lift + conform(lx, ly),
    uv,
  });
}

export function sealMaterial(style: LetterStyle, gradient: Texture | null): Material {
  const s = style.seal;
  if (style.render.shading === 'flat-ink') {
    return new MeshToonMaterial({ color: '#ffffff', vertexColors: true, gradientMap: gradient });
  }
  return new MeshPhysicalMaterial({
    color: s.color,
    emissive: s.color,
    emissiveIntensity: style.render.lighting === 'candle' ? 0.16 : 0.05,
    roughness: 0.5 - 0.3 * s.sheen,
    metalness: 0,
    clearcoat: 0.4 + 0.6 * s.sheen,
    clearcoatRoughness: 0.34 - 0.26 * s.sheen,
    ior: 1.5,
    specularIntensity: 0.9,
    envMapIntensity: 1,
  });
}

export interface SealParts {
  group: Group;
  mesh: Mesh;
  dispose(): void;
}

export interface SealOptions {
  text: string;
  conform: Conform;
  gradient: Texture | null;
  /** Mirrors the shadow offset on the back, where the local x axis points the other way. */
  mirror: boolean;
}

export function buildSeal(style: LetterStyle, o: SealOptions): SealParts {
  const disposables: Array<{ dispose(): void }> = [];
  const group = new Group();
  const field = emblemField(style.seal.emblem.kind, o.text);
  const geo = sealGeometry(style, field, o.conform, style.render.shading === 'flat-ink');
  const mat = sealMaterial(style, o.gradient);
  disposables.push(geo, mat);
  const mesh = new Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  const flat = style.render.shading === 'flat-ink';
  if (flat && style.render.outline) {
    const w = style.render.outline.width;
    const g = footprintGeometry(style, 1, w * 0.9, 0.0004, o.conform, false);
    // The normal-extruded hull carries the outline round the side that turns away when the letter is turned.
    const hull = geo.clone();
    const hp = hull.getAttribute('position');
    const hn = hull.getAttribute('normal');
    for (let i = 0; i < hp.count; i++) hp.setXYZ(i, hp.getX(i) + hn.getX(i) * w, hp.getY(i) + hn.getY(i) * w, hp.getZ(i) + hn.getZ(i) * w);
    const hm = new MeshBasicMaterial({ color: style.render.outline.color, side: BackSide, toneMapped: false });
    disposables.push(hull, hm);
    group.add(new Mesh(hull, hm));
    const m = new MeshBasicMaterial({ color: style.render.outline.color, side: DoubleSide, toneMapped: false });
    m.polygonOffset = true;
    m.polygonOffsetFactor = -1;
    disposables.push(g, m);
    group.add(new Mesh(g, m));
  } else if (!flat && style.render.contactShadow) {
    const g = footprintGeometry(style, 1.32, 0, 0.0005, o.conform, true);
    const tex = new CanvasTexture(shadowCanvas());
    tex.colorSpace = SRGBColorSpace;
    const m = new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
    m.polygonOffset = true;
    m.polygonOffsetFactor = -1;
    disposables.push(g, m, tex);
    const blob = new Mesh(g, m);
    blob.position.set((o.mirror ? -1 : 1) * 0.005, -0.009, 0);
    blob.renderOrder = 1;
    group.add(blob);
  }
  return { group, mesh, dispose: () => disposables.forEach((d) => d.dispose()) };
}
