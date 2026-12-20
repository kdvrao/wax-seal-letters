/** Pure helpers for the letter engine. No DOM, no three.js. */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Radii around a seal, 1 = nominal. Poured wax pools: one or two soft lobes plus a few gentle harmonics.
 * Deterministic per seed, always within 1 +/- irregularity*0.25, and exactly 1 at irregularity 0.
 */
export function sealOutline(seed: number, points: number, irregularity: number): number[] {
  const rnd = mulberry32(seed * 7919 + 13);
  const lobes = [
    { at: rnd() * Math.PI * 2, width: 0.45 + rnd() * 0.3, amp: 1 },
    { at: rnd() * Math.PI * 2, width: 0.35 + rnd() * 0.25, amp: 0.35 + rnd() * 0.3 },
  ];
  const harmonics = [2, 3, 5].map((k) => ({ k, amp: (0.12 + rnd() * 0.14) / k ** 0.5, phase: rnd() * Math.PI * 2 }));
  const raw: number[] = [];
  for (let i = 0; i < points; i++) {
    const t = (i / points) * Math.PI * 2;
    let v = -0.15;
    for (const l of lobes) {
      let d = Math.abs(t - l.at) % (Math.PI * 2);
      if (d > Math.PI) d = Math.PI * 2 - d;
      v += l.amp * Math.exp(-(d * d) / (2 * l.width * l.width));
    }
    for (const h of harmonics) v += h.amp * Math.sin(h.k * t + h.phase);
    raw.push(v);
  }
  const mean = raw.reduce((a, b) => a + b, 0) / points;
  const centred = raw.map((v) => v - mean);
  const peak = Math.max(...centred.map(Math.abs)) || 1;
  return centred.map((v) => 1 + (irregularity * 0.25 * v) / peak);
}

/** Periodic Catmull-Rom sample of a closed list of values at angle theta (radians). */
export function sampleClosed(values: readonly number[], theta: number): number {
  const n = values.length;
  const f = (((theta / (Math.PI * 2)) % 1) + 1) % 1 * n;
  const i = Math.floor(f);
  const t = f - i;
  const p0 = values[(i - 1 + n) % n];
  const p1 = values[i % n];
  const p2 = values[(i + 1) % n];
  const p3 = values[(i + 2) % n];
  return (
    0.5 *
    (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t)
  );
}

export function wrapText(measure: (s: string) => number, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (line && measure(candidate) > maxWidth) {
      lines.push(line);
      line = w;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function stepInertia(velocity: number, dtSeconds: number, friction: number): { velocity: number; delta: number } {
  if (friction <= 0) return { velocity, delta: velocity * dtSeconds };
  const k = Math.exp(-friction * dtSeconds);
  return { velocity: velocity * k, delta: (velocity * (1 - k)) / friction };
}

export const PITCH_LIMIT = 1.2;
export function clampPitch(pitch: number): number {
  return Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch));
}

export function effectivePixelRatio(devicePixelRatio: number, cap: number): number {
  return Math.max(1, Math.min(devicePixelRatio || 1, cap));
}

export type KeyAction = { kind: 'yaw' | 'pitch'; amount: number } | { kind: 'flip' } | { kind: 'reset' } | null;

export function keyToAction(key: string): KeyAction {
  switch (key) {
    case 'ArrowLeft':
      return { kind: 'yaw', amount: -0.15 };
    case 'ArrowRight':
      return { kind: 'yaw', amount: 0.15 };
    case 'ArrowUp':
      return { kind: 'pitch', amount: -0.1 };
    case 'ArrowDown':
      return { kind: 'pitch', amount: 0.1 };
    case ' ':
    case 'Spacebar':
    case 'Enter':
      return { kind: 'flip' };
    case 'Home':
      return { kind: 'reset' };
    default:
      return null;
  }
}

/** Distance at which the padded sheet corners, turned by yaw then pitch, just fit the frame. */
function needed(tx: number, ty: number, hx: number, hy: number, depth: number, yaw: number, pitch: number): number {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  let d = 0;
  for (const px of [-hx, hx]) {
    for (const py of [-hy, hy]) {
      for (const pz of [-depth, depth]) {
        const x1 = px * cy + pz * sy;
        const z1 = -px * sy + pz * cy;
        const y2 = py * cp - z1 * sp;
        const z2 = py * sp + z1 * cp;
        d = Math.max(d, z2 + Math.abs(x1) / tx, z2 + Math.abs(y2) / ty);
      }
    }
  }
  return d;
}

/**
 * Camera distance at which a width x height sheet (plus `depth` of seal and thickness) stays fully inside
 * the frame at every yaw and every allowed pitch. The letter sits at the origin, the camera on +z.
 */
export function fitDistance(aspect: number, fovDeg: number, width: number, height: number, depth: number): number {
  const ty = Math.tan((fovDeg * Math.PI) / 360);
  const tx = ty * aspect;
  const hx = (width / 2) * 1.03;
  const hy = (height / 2) * 1.03;
  let d = 0;
  for (let yaw = 0; yaw <= Math.PI + 1e-9; yaw += 0.05) {
    for (let pitch = -PITCH_LIMIT; pitch <= PITCH_LIMIT + 1e-9; pitch += 0.05) {
      d = Math.max(d, needed(tx, ty, hx, hy, depth, yaw, pitch));
    }
  }
  return d;
}

/**
 * Camera distance for one orientation only, with a small margin. The idle sway turns the letter by up to
 * about 0.1 rad in yaw and 0.04 rad in pitch, so the neighbourhood of that size is covered too.
 * It changes continuously with yaw and pitch, so following it draws the camera back smoothly.
 */
export function fitDistanceAt(
  aspect: number,
  fovDeg: number,
  width: number,
  height: number,
  depth: number,
  yaw: number,
  pitch: number,
): number {
  const ty = Math.tan((fovDeg * Math.PI) / 360);
  const tx = ty * aspect;
  const hx = (width / 2) * 1.03;
  const hy = (height / 2) * 1.03;
  let d = 0;
  for (const dy of [-0.1, 0, 0.1]) {
    for (const dp of [-0.04, 0, 0.04]) {
      d = Math.max(d, needed(tx, ty, hx, hy, depth, yaw + dy, clampPitch(pitch + dp)));
    }
  }
  return d;
}
