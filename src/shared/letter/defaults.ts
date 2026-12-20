import type { DeepPartial, LetterStyle } from './types';

export const defaultLetterStyle: LetterStyle = {
  paper: {
    color: '#f2e8d4',
    edgeColor: '#e4d6b8',
    width: 1,
    height: 1.4,
    thickness: 0.012,
    curl: 0.85,
    cornerLift: 0.65,
    grain: 0.6,
    roughness: 0.82,
  },
  note: {
    fontFamily: '"Caveat"',
    fontWeight: 400,
    fontSizePx: 58,
    inkColor: '#2b2320',
    lineHeight: 1.3,
    marginPx: 120,
    slantDeg: 2,
    ruled: null,
    backTextColor: '#3a2f29',
  },
  seal: {
    color: '#6a1018',
    sheen: 0.7,
    radius: 0.14,
    thickness: 0.03,
    irregularity: 0.6,
    relief: 0.7,
    emblem: { kind: 'initials' },
    position: { x: 0, y: 0 },
    side: 'back',
    seed: 11,
  },
  render: {
    shading: 'realistic',
    lighting: 'studio',
    background: null,
    outline: null,
    contactShadow: true,
    exposure: 1,
    flicker: 0,
    fov: 28,
  },
  motion: { idleSway: true, inertia: 3.5, dragSpeed: 0.008 },
};

function isPlain(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function clone<T>(v: T): T {
  return v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T);
}

function merge(base: unknown, patch: unknown): unknown {
  if (patch === undefined) return clone(base);
  if (!isPlain(base) || !isPlain(patch)) return clone(patch);
  const out: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(base), ...Object.keys(patch)])) out[k] = merge(base[k], patch[k]);
  return out;
}

/** Deep merge. Returns a new object; neither argument is changed. */
export function mergeStyle(base: LetterStyle, patch: DeepPartial<LetterStyle>): LetterStyle {
  return merge(base, patch) as LetterStyle;
}
