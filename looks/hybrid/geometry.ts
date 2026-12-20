/** Small drawing helpers for the hybrid plates: exact hatching, smooth blobs, turned handles. */

export type Pt = [number, number];

const n2 = (n: number): string => String(Math.round(n * 100) / 100);

let clipCounter = 0;
export const nextId = (prefix: string): string => `${prefix}${++clipCounter}`;

/** Deterministic pseudo-random numbers, so every build draws the same plate. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Closed smooth curve through the points (Catmull-Rom converted to cubic Beziers). */
export function smoothClosed(pts: Pt[]): string {
  const n = pts.length;
  let d = `M${n2(pts[0][0])} ${n2(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${n2(c1[0])} ${n2(c1[1])} ${n2(c2[0])} ${n2(c2[1])} ${n2(p2[0])} ${n2(p2[1])}`;
  }
  return d + 'Z';
}

/** A slightly irregular round outline, as a puddle of wax makes. */
export function blob(cx: number, cy: number, r: number, seed: number, wobble = 0.07, n = 14): string {
  const rand = rng(seed);
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (1 + (rand() - 0.5) * 2 * wobble + 0.03 * Math.sin(a * 3 + seed));
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  return smoothClosed(pts);
}

/** Path data for parallel lines at `angle` degrees covering the box. Clip them to the shape. */
export function hatchPath(box: [number, number, number, number], angle: number, gap: number): string {
  const [x0, y0, x1, y1] = box;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const R = Math.hypot(x1 - x0, y1 - y0) / 2 + 2;
  const a = (angle * Math.PI) / 180;
  const dir: Pt = [Math.cos(a), Math.sin(a)];
  const nor: Pt = [-dir[1], dir[0]];
  let d = '';
  for (let k = -Math.floor(R / gap); k <= Math.floor(R / gap); k++) {
    const ox = cx + nor[0] * k * gap;
    const oy = cy + nor[1] * k * gap;
    d += `M${n2(ox - dir[0] * R)} ${n2(oy - dir[1] * R)}L${n2(ox + dir[0] * R)} ${n2(oy + dir[1] * R)}`;
  }
  return d;
}

/**
 * Parallel hatching clipped to a shape. `shape` is SVG markup of the clipping geometry (one path or a few),
 * `box` is its bounding box. Returns markup with its own clipPath.
 */
export function hatch(shape: string, box: [number, number, number, number], angle: number, gap: number, cls = 'h'): string {
  const id = nextId('hc');
  return `<clipPath id="${id}">${shape}</clipPath><path class="${cls}" clip-path="url(#${id})" d="${hatchPath(box, angle, gap)}"/>`;
}

/** Hatching restricted to a half plane, for shading one side of a form. */
export function hatchSide(
  shape: string,
  box: [number, number, number, number],
  side: [number, number, number, number],
  angle: number,
  gap: number,
  cls = 'h',
): string {
  const id = nextId('hs');
  const [sx, sy, sw, sh] = side;
  return `<clipPath id="${id}">${shape}</clipPath><g clip-path="url(#${id})"><clipPath id="${id}b"><rect x="${sx}" y="${sy}" width="${sw}" height="${sh}"/></clipPath><path class="${cls}" clip-path="url(#${id}b)" d="${hatchPath(box, angle, gap)}"/></g>`;
}

/** A line of writing with no words in it: a loose, even wave of small loops. */
export function scribble(x0: number, x1: number, y: number, seed: number): string {
  const rand = rng(seed);
  let d = `M${n2(x0)} ${n2(y)}`;
  let x = x0;
  while (x < x1) {
    const step = 5 + rand() * 6;
    const amp = 2.2 + rand() * 3.2;
    const nx = Math.min(x + step, x1);
    d += `C${n2(x + step * 0.3)} ${n2(y - amp * 1.6)} ${n2(x + step * 0.7)} ${n2(y + amp * 0.5)} ${n2(nx)} ${n2(y - (rand() - 0.5) * 1.6)}`;
    x = nx;
  }
  return d;
}

/**
 * Outline of a turned wooden handle lying along +x from 0 to `len`, centred on y = 0.
 * Plan and side views of a turned part are the same, so both the spoon views and the stamp use it.
 */
export function handleOutline(len: number, g = 1): string {
  const e = len - 22;
  const y = (v: number): string => n2(v * g);
  return (
    `M0 ${y(-9)}L50 ${y(-5)}L68 ${y(-5)}C72 ${y(-12)} 86 ${y(-12)} 90 ${y(-5)}L102 ${y(-5)}L102 ${y(-8)}L${e} ${y(-8)}C${len - 8} ${y(-8)} ${len} ${y(-4)} ${len} 0` +
    `C${len} ${y(4)} ${len - 8} ${y(8)} ${e} ${y(8)}L102 ${y(8)}L102 ${y(5)}L90 ${y(5)}C86 ${y(12)} 72 ${y(12)} 68 ${y(5)}L50 ${y(5)}L0 ${y(9)}Z`
  );
}

/** Lathe grooves and shading lines for `handleOutline`, in the same local frame. */
export function handleDetail(len: number, g = 1): { grooves: string; shade: string } {
  const e = len - 22;
  const y = (v: number): string => n2(v * g);
  const grooves = [112, 116, e - 34, e - 30, e - 12].map((x) => `M${x} ${y(-8)}V${y(8)}`).join('');
  const shade =
    `M104 ${y(3)}H${e - 4}M106 ${y(5.2)}H${e - 6}M110 ${y(7)}H${e - 10}` +
    `M70 ${y(3.4)}H88M72 ${y(5.6)}H86M75 ${y(7.6)}H83`;
  return { grooves, shade };
}

/** A seal-sized heart, centred on 0,0 and about 2*s wide. */
export function heartPath(s: number): string {
  return `M0 ${n2(s * 0.9)}C${n2(-s * 1.1)} ${n2(s * 0.1)} ${n2(-s * 1.15)} ${n2(-s * 0.85)} ${n2(-s * 0.5)} ${n2(-s * 0.85)}C${n2(-s * 0.2)} ${n2(-s * 0.85)} 0 ${n2(-s * 0.6)} 0 ${n2(-s * 0.45)}C0 ${n2(-s * 0.6)} ${n2(s * 0.2)} ${n2(-s * 0.85)} ${n2(s * 0.5)} ${n2(-s * 0.85)}C${n2(s * 1.15)} ${n2(-s * 0.85)} ${n2(s * 1.1)} ${n2(s * 0.1)} 0 ${n2(s * 0.9)}Z`;
}
