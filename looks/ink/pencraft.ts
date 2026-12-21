// Pen-and-ink primitives. Every line is generated with a seeded hand: a little bow, an overshoot at
// both ends, and hatching with uneven spacing. Nothing here is a perfect vector shape on purpose.

export type P = [number, number];

export interface Item {
  d?: string;
  cls: string;
  text?: { x: number; y: number; value: string; size: number; rot?: number };
  /** Moving part this item belongs to, as a path of group names ("ride/wheel"); the page animates groups. */
  g?: string;
}

export interface Art {
  w: number;
  h: number;
  items: Item[];
  anchors: { in?: P; out?: P };
  /** Pivot points for moving parts, by full group path, in drawing units. */
  pivots?: Record<string, P>;
}

const f = (n: number): string => (Math.round(n * 10) / 10).toString();

export class Hand {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 1;
  }

  r(): number {
    this.s = (this.s + 0x6d2b79f5) | 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(a: number, b: number): number {
    return a + (b - a) * this.r();
  }

  /** Smooth path through the points (Catmull-Rom as cubic segments). */
  curve(pts: P[], closed = false): string {
    const n = pts.length;
    if (n < 2) return '';
    const at = (i: number): P => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const p0 = at(i - 1);
      const p1 = at(i);
      const p2 = at(i + 1);
      const p3 = at(i + 2);
      d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(
        p2[1] - (p3[1] - p1[1]) / 6,
      )} ${f(p2[0])} ${f(p2[1])}`;
    }
    return closed ? d + 'Z' : d;
  }

  /** Dense polyline of the same curve, for clipping hatches and for measuring. */
  dense(pts: P[], closed = false, per = 8): P[] {
    const n = pts.length;
    const at = (i: number): P => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
    const out: P[] = [];
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const p0 = at(i - 1);
      const p1 = at(i);
      const p2 = at(i + 1);
      const p3 = at(i + 2);
      for (let k = 0; k < per; k++) {
        const t = k / per;
        const t2 = t * t;
        const t3 = t2 * t;
        out.push([
          0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
        ]);
      }
    }
    if (!closed) out.push(pts[n - 1]);
    return out;
  }

  /** One pen stroke from a to b with a bow and small overshoots. `exact` keeps the start on the point. */
  line(a: P, b: P, opts: { bow?: number; over?: number; exact?: boolean; exactEnd?: boolean } = {}): string {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const over = opts.over ?? 1;
    const o1 = opts.exact ? 0 : this.range(0.5, 3.2) * over + len * 0.006;
    const o2 = opts.exactEnd ? 0 : this.range(0.8, 4.5) * over + len * 0.01;
    const s: P = [a[0] - ux * o1, a[1] - uy * o1];
    const e: P = [b[0] + ux * o2, b[1] + uy * o2];
    const bow = (opts.bow ?? 0.012) * len * (this.r() < 0.5 ? -1 : 1) * this.range(0.4, 1);
    const nx = -uy;
    const ny = ux;
    if (len < 44) {
      const mx = (s[0] + e[0]) / 2 + nx * bow;
      const my = (s[1] + e[1]) / 2 + ny * bow;
      return `M${f(s[0])} ${f(s[1])}Q${f(mx)} ${f(my)} ${f(e[0])} ${f(e[1])}`;
    }
    const n = Math.max(3, Math.round(len / 55));
    const pts: P[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const off = bow * Math.sin(Math.PI * t) + (i > 0 && i < n ? this.range(-0.7, 0.7) : 0);
      pts.push([s[0] + (e[0] - s[0]) * t + nx * off, s[1] + (e[1] - s[1]) * t + ny * off]);
    }
    return this.curve(pts);
  }

  /** Separate strokes for each edge, so the corners overshoot like a drawn box. */
  poly(pts: P[], closed = true, opts: { over?: number; bow?: number; exactStart?: boolean } = {}): string {
    let d = '';
    const n = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      d += this.line(pts[i], pts[(i + 1) % pts.length], {
        over: opts.over,
        bow: opts.bow,
        exact: opts.exactStart && i === 0,
      });
    }
    return d;
  }

  /** An ellipse drawn in one go: it starts at `start` (0 = top, clockwise) and overshoots its own start. */
  ellipse(cx: number, cy: number, rx: number, ry: number, opts: { start?: number; sweep?: number; rot?: number; wobble?: number } = {}): string {
    const start = ((opts.start ?? this.range(0, 6.28)) as number);
    const sweep = opts.sweep ?? 6.28 * this.range(1.03, 1.09);
    const wob = opts.wobble ?? 0.014;
    const rot = opts.rot ?? 0;
    const cr = Math.cos(rot);
    const sr = Math.sin(rot);
    const p1 = this.range(0, 6.28);
    const p2 = this.range(0, 6.28);
    const n = Math.max(14, Math.round(((rx + ry) * 6.28) / 18));
    const pts: P[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = start + sweep * t;
      const k = 1 + wob * Math.sin(2 * a + p1) * t * 2 + wob * 0.7 * Math.sin(3 * a + p2) * t - 0.012 * Math.max(0, t - 0.9) * 10;
      const x = rx * k * Math.sin(a);
      const y = -ry * k * Math.cos(a);
      pts.push([cx + x * cr - y * sr, cy + x * sr + y * cr]);
    }
    return this.curve(pts);
  }

  /** Irregular closed blob, such as molten wax. Returns control points (use curve(..., true)). */
  blob(cx: number, cy: number, r: number, irr = 0.08, n = 11, squash = 1): P[] {
    const pts: P[] = [];
    const ph = this.range(0, 6.28);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832;
      const k = 1 + irr * Math.sin(3 * a + ph) + irr * 0.6 * (this.r() - 0.5) * 2 + irr * 0.4 * Math.sin(5 * a + ph * 2);
      pts.push([cx + r * k * Math.sin(a), cy - r * squash * k * Math.cos(a)]);
    }
    return pts;
  }

  /** Parallel hatching clipped to a polygon. Spacing is uneven and the ends stop short or poke out. */
  hatch(poly: P[], angleDeg: number, gap: number, opts: { trim?: number; jitter?: number } = {}): string {
    const a = (angleDeg * Math.PI) / 180;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const rot = (p: P): P => [p[0] * c + p[1] * s, -p[0] * s + p[1] * c];
    const back = (p: P): P => [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
    const q = poly.map(rot);
    const ys = q.map((p) => p[1]);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const trim = opts.trim ?? 2.5;
    const jit = opts.jitter ?? 0.22;
    let d = '';
    for (let y = minY + gap * this.range(0.3, 0.8); y < maxY; y += gap * (1 + this.range(-jit, jit))) {
      const xs: number[] = [];
      for (let i = 0; i < q.length; i++) {
        const p = q[i];
        const n = q[(i + 1) % q.length];
        if ((p[1] <= y && n[1] > y) || (n[1] <= y && p[1] > y)) xs.push(p[0] + ((y - p[1]) / (n[1] - p[1])) * (n[0] - p[0]));
      }
      xs.sort((u, v) => u - v);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const x1 = xs[i] + this.range(-1.2, trim);
        const x2 = xs[i + 1] - this.range(-1.2, trim);
        if (x2 - x1 < 2.5) continue;
        const bow = this.range(-0.8, 0.8);
        const p1 = back([x1, y + this.range(-0.5, 0.5)]);
        const p2 = back([x2, y + this.range(-0.5, 0.5)]);
        const m = back([(x1 + x2) / 2, y + bow]);
        d += `M${f(p1[0])} ${f(p1[1])}Q${f(m[0])} ${f(m[1])} ${f(p2[0])} ${f(p2[1])}`;
      }
    }
    return d;
  }
}

export function fillPoly(pts: P[]): string {
  return pts.map((q, i) => `${i ? "L" : "M"}${f(q[0])} ${f(q[1])}`).join("") + "Z";
}

export function xf(pts: P[], opts: { rot?: number; about?: P; scale?: number; move?: P }): P[] {
  const rot = ((opts.rot ?? 0) * Math.PI) / 180;
  const [ox, oy] = opts.about ?? [0, 0];
  const sc = opts.scale ?? 1;
  const [mx, my] = opts.move ?? [0, 0];
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return pts.map(([x, y]) => {
    const dx = (x - ox) * sc;
    const dy = (y - oy) * sc;
    return [ox + dx * c - dy * s + mx, oy + dx * s + dy * c + my] as P;
  });
}

export function roundRect(x: number, y: number, w: number, h: number, r: number, per = 4): P[] {
  const pts: P[] = [];
  const corner = (cx: number, cy: number, a0: number): void => {
    for (let i = 0; i <= per; i++) {
      const a = a0 + (i / per) * (Math.PI / 2);
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  };
  corner(x + w - r, y + r, -Math.PI / 2);
  corner(x + w - r, y + h - r, 0);
  corner(x + r, y + h - r, Math.PI / 2);
  corner(x + r, y + r, Math.PI);
  return pts;
}

/** A wax seal, drawn: red blob, ink edge, pressed disc, hatch shade, paper highlight and the initials. */
export function seal(h: Hand, cx: number, cy: number, r: number, initial: string, opts: { start?: number; squash?: number } = {}): Item[] {
  const sq = opts.squash ?? 1;
  const items: Item[] = [];
  const outer = h.blob(cx, cy, r, 0.07, 12, sq);
  const dense = h.dense(outer, true, 6);
  items.push({ cls: 'wax', d: h.curve(outer, true) });
  items.push({ cls: 'k', d: h.ellipse(cx, cy, r * 1.01, r * sq * 1.01, { start: opts.start ?? 0, wobble: 0.03 }) });
  items.push({ cls: 'm', d: h.ellipse(cx + 1, cy + 1, r * 0.66, r * sq * 0.66, { wobble: 0.025 }) });
  const shade = dense.filter((p) => p[0] + p[1] > cx + cy + r * 0.2);
  if (shade.length > 4) {
    const inner = xf([[cx, cy]], {})[0];
    items.push({ cls: 'h', d: h.hatch([...shade, inner], 50, 5.2) });
  }
  items.push({ cls: 'hl', d: h.curve(xf(h.dense([[cx - r * 0.55, cy - r * 0.3], [cx - r * 0.38, cy - r * 0.55], [cx - r * 0.1, cy - r * 0.7]], false, 4), {})) });
  items.push({ cls: 'sealtext', text: { x: cx, y: cy + r * sq * 0.3, value: initial, size: r * 0.95 } });
  return items;
}
