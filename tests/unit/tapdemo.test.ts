import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTapDemo } from '../../src/shared/tapdemo';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('tap demo', () => {
  it('goes idle, tapping, opened after durationMs', () => {
    const d = createTapDemo({ durationMs: 1000, reducedMotion: false });
    expect(d.state).toBe('idle');
    d.start();
    expect(d.state).toBe('tapping');
    vi.advanceTimersByTime(999);
    expect(d.state).toBe('tapping');
    vi.advanceTimersByTime(1);
    expect(d.state).toBe('opened');
  });
  it('reset cancels the timer', () => {
    const d = createTapDemo({ durationMs: 1000, reducedMotion: false });
    d.start();
    d.reset();
    vi.advanceTimersByTime(5000);
    expect(d.state).toBe('idle');
  });
  it('reduced motion opens synchronously', () => {
    const d = createTapDemo({ reducedMotion: true });
    d.start();
    expect(d.state).toBe('opened');
  });
  it('unsubscribe stops notifications', () => {
    const d = createTapDemo({ reducedMotion: true });
    const fn = vi.fn();
    const off = d.subscribe(fn);
    d.start();
    expect(fn).toHaveBeenCalledWith('opened');
    off();
    d.reset();
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
