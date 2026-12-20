// Dev-only: renders the desk wood to looks/desk/wood-wide.webp and wood-narrow.webp (not part of the page bundle).
// Rerun with: node looks/desk/make-wood.ts   (needs the installed Playwright Chromium to encode the WebP)
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const TILE = 3200; // css px of desk height before the pattern repeats; every noise wraps at this height

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Value noise whose y axis wraps after `ym` lattice cells, so the finished image tiles vertically.
function makeNoise(seed: number): (x: number, y: number, ym: number) => number {
  const rnd = mulberry(seed);
  const lattice = new Float32Array(256 * 256);
  for (let i = 0; i < lattice.length; i++) lattice[i] = rnd();
  const at = (ix: number, iy: number, ym: number): number => lattice[((((iy % ym) + ym) % ym) << 8) | (ix & 255)];
  return (x, y, ym) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = at(ix, iy, ym) + (at(ix + 1, iy, ym) - at(ix, iy, ym)) * sx;
    const b = at(ix, iy + 1, ym) + (at(ix + 1, iy + 1, ym) - at(ix, iy + 1, ym)) * sx;
    return a + (b - a) * sy;
  };
}

interface Segment { y0: number; y1: number; seed: number; tone: number; centre: number; freq: number; warp: number }
interface Plank { x0: number; x1: number; segments: Segment[] }
interface Knot { x: number; y: number; r: number }

function layout(width: number, rnd: () => number): { planks: Plank[]; knots: Knot[] } {
  const planks: Plank[] = [];
  let x = -40 - rnd() * 80;
  while (x < width + 40) {
    const w = 190 + rnd() * 120;
    const lens: number[] = [];
    let total = 0;
    while (total < TILE) {
      const len = 1000 + rnd() * 1300;
      lens.push(len);
      total += len;
    }
    const segments: Segment[] = [];
    let y = 0;
    for (const len of lens) {
      const l = (len / total) * TILE;
      segments.push({
        y0: y,
        y1: y + l,
        seed: rnd() * 1000,
        tone: (rnd() - 0.5) * 0.05,
        centre: (0.2 + rnd() * 0.6) * w,
        freq: 0.03 + rnd() * 0.02,
        warp: rnd() < 0.2 ? 8 : 2 + rnd() * 1.5,
      });
      y += l;
    }
    planks.push({ x0: x, x1: x + w, segments });
    x += w;
  }
  const knots: Knot[] = [];
  for (let i = 0; i < 2; i++) {
    const p = planks[Math.floor(rnd() * planks.length)];
    knots.push({ x: p.x0 + (0.25 + rnd() * 0.5) * (p.x1 - p.x0), y: (i + 0.25 + rnd() * 0.5) * (TILE / 2), r: 6 + rnd() * 4 });
  }
  return { planks, knots };
}

export function renderWood(cssWidth: number, scaleX: number, scaleY: number, seed: number): { w: number; h: number; px: Uint8ClampedArray } {
  const W = Math.round(cssWidth * scaleX);
  const H = Math.round(TILE * scaleY);
  const px = new Uint8ClampedArray(W * H * 4);
  const rnd = mulberry(seed);
  const { planks, knots } = layout(cssWidth, rnd);
  const nWarp = makeNoise(11);
  const nFibre = makeNoise(23);
  const nPore = makeNoise(37);
  const nTone = makeNoise(41);
  const nWear = makeNoise(53);
  const edge = cssWidth < 800 ? 18 : 46;
  const tn = (n: (x: number, y: number, ym: number) => number, x: number, y: number, f: number): number => {
    const ym = Math.max(1, Math.round(TILE * f));
    return n(x, (y * ym) / TILE, ym);
  };
  for (let iy = 0; iy < H; iy++) {
    const y = iy / scaleY;
    for (let ix = 0; ix < W; ix++) {
      const x = ix / scaleX;
      let p = planks[planks.length - 1];
      for (const pl of planks) if (x < pl.x1) { p = pl; break; }
      let seg = p.segments[p.segments.length - 1];
      for (const s of p.segments) if (y < s.y1) { seg = s; break; }
      const u = x - p.x0;
      const w = p.x1 - p.x0;
      let ring =
        u * seg.freq +
        (tn(nWarp, u * 0.0065 + seg.seed, y, 0.0007) - 0.5) * seg.warp +
        (tn(nWarp, u * 0.022 + 9 + seg.seed, y, 0.0034) - 0.5) * 0.9 +
        (tn(nWarp, u * 0.09 + 3, y, 0.012) - 0.5) * 0.2;
      let knot = 0;
      let knotRing = 0;
      for (const k of knots) {
        const dx = x - k.x;
        if (dx > k.r * 7 || dx < -k.r * 7) continue;
        const dyw = ((((y - k.y + TILE / 2) % TILE) + TILE) % TILE) - TILE / 2;
        const dy = dyw * 0.5;
        const d = Math.sqrt(dx * dx + dy * dy);
        const reach = k.r * 7;
        if (d < reach) ring += (1 - d / reach) ** 2 * 3.2 * (dx >= 0 ? 1 : -1);
        if (d < k.r * 2.4) knotRing = Math.max(knotRing, (1 - d / (k.r * 2.4)) * Math.abs(Math.sin(d * 0.55)));
        if (d < k.r) knot = Math.max(knot, 1 - d / k.r);
      }
      const sIn = Math.abs(Math.sin(ring * 3.1416));
      const late = Math.pow(sIn, 6) * 0.72 + Math.pow(Math.abs(Math.sin(ring * 1.16 + 1.3)), 5) * 0.28;
      const fibre = tn(nFibre, x * 0.9, y, 0.05) - 0.5;
      const pore = tn(nPore, x * 0.55 + seg.seed, y, 0.16);
      const pores = pore > 0.8 ? (pore - 0.8) * 3 : 0;
      const tone = (tn(nTone, x * 0.0035 + seg.seed, y, 0.0007) - 0.5) * 0.2 + seg.tone;
      let v = 0.5 + tone * 0.9 - late * 0.13 + fibre * 0.14 - pores * 0.16;
      v = v - knot * 0.3 - knotRing * 0.1 - (knot > 0.8 ? 0.15 : 0);
      let seam = 0;
      if (u < 2.2) seam = 1;
      else if (u < 3.6) seam = 0.35;
      if (w - u < 1.6) seam = -0.28;
      let joint = 0;
      for (const s of p.segments) {
        const dj = Math.abs(y - s.y0);
        if (dj < 2.2) joint = Math.max(joint, 1 - dj / 2.2);
      }
      v -= Math.max(seam, joint * 0.7) * 0.4;
      const dEdge = Math.min(x, cssWidth - x);
      if (dEdge < edge) {
        const t = dEdge / edge;
        const wear = 1 - t;
        v += (t < 0.5 ? 0.12 * Math.sin(t * 6.283) : -0.08 * (1 - t)) + (tn(nWear, x * 0.08, y, 0.06) - 0.5) * 0.35 * wear;
        v -= Math.pow(wear, 3) * 0.9;
      }
      v = Math.max(0, Math.min(1, v));
      const i = (iy * W + ix) * 4;
      px[i] = 24 + v * 118;
      px[i + 1] = 14 + v * 72;
      px[i + 2] = 8 + v * 40;
      px[i + 3] = 255;
    }
  }
  return { w: W, h: H, px };
}

async function main(): Promise<void> {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const jobs = [
    { name: 'wood-wide', cssWidth: 1280, sx: 1, sy: 0.5, seed: 7, q: 0.86 },
    { name: 'wood-narrow', cssWidth: 390, sx: 2, sy: 0.5, seed: 19, q: 0.86 },
  ];
  for (const j of jobs) {
    const { w, h, px } = renderWood(j.cssWidth, j.sx, j.sy, j.seed);
    const b64 = await page.evaluate(
      async ({ data, w, h, q }) => {
        const bin = Uint8ClampedArray.from(atob(data), (c) => c.charCodeAt(0));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d')!.putImageData(new ImageData(bin, w, h), 0, 0);
        const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/webp', q));
        const buf = new Uint8Array(await blob.arrayBuffer());
        let s = '';
        for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192));
        return btoa(s);
      },
      { data: Buffer.from(px.buffer).toString('base64'), w, h, q: j.q },
    );
    const out = new URL(`./${j.name}.webp`, import.meta.url);
    writeFileSync(out, Buffer.from(b64, 'base64'));
    console.log(j.name, w, 'x', h, Math.round(Buffer.from(b64, 'base64').length / 1024), 'KB');
  }
  await browser.close();
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').slice(-1)[0])) void main();
