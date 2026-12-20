import { prefersReducedMotion } from './motion';

export type TapState = 'idle' | 'tapping' | 'opened';
export interface TapDemo {
  readonly state: TapState;
  start(): void;
  reset(): void;
  subscribe(fn: (s: TapState) => void): () => void;
}

export function createTapDemo(opts: { durationMs?: number; reducedMotion?: boolean } = {}): TapDemo {
  const durationMs = opts.durationMs ?? 1400;
  let state: TapState = 'idle';
  let timer: ReturnType<typeof setTimeout> | null = null;
  const subs = new Set<(s: TapState) => void>();

  const set = (s: TapState): void => {
    state = s;
    for (const fn of [...subs]) fn(s);
  };
  const clear = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  return {
    get state() {
      return state;
    },
    start() {
      if (state !== 'idle') return;
      if (opts.reducedMotion ?? prefersReducedMotion()) {
        set('opened');
        return;
      }
      set('tapping');
      timer = setTimeout(() => {
        timer = null;
        set('opened');
      }, durationMs);
    },
    reset() {
      clear();
      set('idle');
    },
    subscribe(fn) {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
  };
}
