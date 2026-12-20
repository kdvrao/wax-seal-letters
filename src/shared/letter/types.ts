import type { LetterNote } from '../content';

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };

export interface LetterStyle {
  paper: {
    color: string;
    edgeColor: string;
    width: number;
    height: number;
    thickness: number;
    curl: number;
    cornerLift: number;
    grain: number;
    roughness: number;
  };
  note: {
    fontFamily: string;
    fontWeight: number;
    /**
     * A target size on the 1024 x 1434 note canvas, not a fixed one. The layout scales it between 0.53x and 1.5x
     * so the text fills the sheet (and leaves room for a seal on the front). On ruled paper it is also capped at
     * 0.9 x the rule spacing.
     */
    fontSizePx: number;
    inkColor: string;
    lineHeight: number;
    marginPx: number;
    slantDeg: number;
    ruled: { color: string; spacingPx: number } | null;
    backTextColor: string;
  };
  seal: {
    color: string;
    sheen: number;
    radius: number;
    thickness: number;
    irregularity: number;
    relief: number;
    emblem: { kind: 'initials' | 'heart' | 'laurel'; text?: string };
    /** Position on the back, -0.5..0.5 of the paper size, in the viewer's frame (x right, y up). Ignored when side is front. */
    position: { x: number; y: number };
    /** Which face carries the seal. The front places it beside the sign-off, clear of the note text. Default back. */
    side: 'front' | 'back';
    seed: number;
  };
  render: {
    shading: 'flat-ink' | 'realistic';
    lighting: 'candle' | 'studio' | 'daylight';
    background: string | null;
    /** Width is in world units (the paper is 1 wide), for example 0.012. */
    outline: { color: string; width: number } | null;
    contactShadow: boolean;
    exposure: number;
    flicker: number;
    fov: number;
  };
  motion: { idleSway: boolean; inertia: number; dragSpeed: number };
}

export interface LetterOptions {
  container: HTMLElement;
  style: LetterStyle;
  note: LetterNote;
  ariaLabel: string;
  flipLabel: string;
  reducedMotion?: boolean;
  maxPixelRatio?: number;
  forceFallback?: boolean;
}

export interface LetterStats {
  renders: number;
  loopActive: boolean;
  pixelRatio: number;
  visible: boolean;
}

export interface LetterHandle {
  readonly mode: 'webgl' | 'fallback';
  readonly ready: Promise<void>;
  flip(): void;
  rotateBy(yaw: number, pitch: number): void;
  reset(): void;
  getState(): { yaw: number; pitch: number; side: 'front' | 'back'; running: boolean };
  stats(): LetterStats;
  snapshot(): string;
  dispose(): void;
}
