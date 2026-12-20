/**
 * The one seal that travels the page. It rests on measured anchors in the drawings. Between two anchors it
 * leaves its drawing sideways, rides the narrow rail down the left edge of the plate (where there is never any text),
 * and enters the next drawing sideways. Its position is a pure function of where the reference line sits on the page.
 */

export interface Stop {
  /** centre of the anchor, in plate coordinates */
  x: number;
  y: number;
  /** the rendered size of the seal at rest */
  size: number;
  /** resting angle in degrees */
  rot: number;
  /** the vertical extent of the drawing that holds the anchor */
  top: number;
  bottom: number;
}

export interface SealState {
  x: number;
  y: number;
  size: number;
  rot: number;
  /** 0 when resting, 1 when fully in the air */
  lift: number;
}

export interface Rail {
  x: number;
  size: number;
}

const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
const smooth = (t: number): number => {
  const k = clamp(t);
  return k * k * (3 - 2 * k);
};

interface Leg {
  from: Stop;
  to: Stop;
  dwell: number;
  exit: number;
  enter: number;
}

export function legs(stops: Stop[]): Leg[] {
  const out: Leg[] = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const from = stops[i];
    const to = stops[i + 1];
    const span = Math.max(1, to.y - from.y);
    const exit = clamp(from.bottom - from.y - from.size / 2 - 4, 24, span * 0.42);
    const enter = clamp(to.y - to.top - to.size / 2 - 4, 24, span * 0.42);
    out.push({ from, to, dwell: Math.min(170, span * 0.2), exit, enter });
  }
  return out;
}

/** Weights of the two drawings at height y of a leg: 1 at the anchor, 0 on the rail. */
function weights(leg: Leg, y: number): { fl: number; fe: number } {
  return {
    fl: 1 - smooth((y - leg.from.y) / leg.exit),
    fe: 1 - smooth((leg.to.y - y) / leg.enter),
  };
}

export function xAt(leg: Leg, rail: Rail, y: number): number {
  const { fl, fe } = weights(leg, y);
  return rail.x + (leg.from.x - rail.x) * fl + (leg.to.x - rail.x) * fe;
}

/** Where the seal is, given the reference line's height `c` on the plate. */
export function sealStateAt(stops: Stop[], rail: Rail, c: number): SealState {
  const first = stops[0];
  const last = stops[stops.length - 1];
  const rest = (s: Stop): SealState => ({ x: s.x, y: s.y, size: s.size, rot: s.rot, lift: 0 });
  if (stops.length === 1 || c <= first.y) return rest(first);
  if (c >= last.y) return rest(last);
  const all = legs(stops);
  const leg = all.find((l) => c < l.to.y) ?? all[all.length - 1];
  const span = leg.to.y - leg.from.y;
  const t = clamp((c - leg.from.y - leg.dwell) / Math.max(1, span - 2 * leg.dwell));
  const s = smooth(t);
  const y = leg.from.y + span * s;
  const { fl, fe } = weights(leg, y);
  const lift = (1 - fl) * (1 - fe);
  const size = rail.size + (leg.from.size - rail.size) * fl + (leg.to.size - rail.size) * fe;
  const rot = leg.from.rot * fl + leg.to.rot * fe + 9 * Math.sin(s * Math.PI * 2) * lift;
  return { x: xAt(leg, rail, y), y, size, rot, lift };
}

/** Path of the line of travel, drawn like an assembly line on a patent sheet. */
export function trailPath(stops: Stop[], rail: Rail): string {
  let d = '';
  for (const leg of legs(stops)) {
    for (let y = leg.from.y; y <= leg.to.y; y += 6) {
      d += `${d ? 'L' : 'M'}${xAt(leg, rail, y).toFixed(1)} ${y.toFixed(1)}`;
    }
    d += `L${leg.to.x.toFixed(1)} ${leg.to.y.toFixed(1)}`;
  }
  return d;
}
