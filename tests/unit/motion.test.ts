// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { onReducedMotionChange, prefersReducedMotion } from '../../src/shared/motion';

function mockMatchMedia(initial: boolean) {
  const listeners = new Set<(e: { matches: boolean }) => void>();
  const mq = {
    matches: initial,
    addEventListener: (_t: string, fn: (e: { matches: boolean }) => void) => listeners.add(fn),
    removeEventListener: (_t: string, fn: (e: { matches: boolean }) => void) => listeners.delete(fn),
  };
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: () => mq });
  return {
    fire(matches: boolean) {
      mq.matches = matches;
      listeners.forEach((l) => l({ matches }));
    },
    count: () => listeners.size,
  };
}

describe('motion', () => {
  it('prefersReducedMotion follows matchMedia', () => {
    mockMatchMedia(true);
    expect(prefersReducedMotion()).toBe(true);
    mockMatchMedia(false);
    expect(prefersReducedMotion()).toBe(false);
  });
  it('onReducedMotionChange fires and unsubscribes', () => {
    const m = mockMatchMedia(false);
    const cb = vi.fn();
    const off = onReducedMotionChange(cb);
    m.fire(true);
    expect(cb).toHaveBeenCalledWith(true);
    off();
    expect(m.count()).toBe(0);
    m.fire(false);
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
