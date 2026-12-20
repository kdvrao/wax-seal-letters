import { prefersReducedMotion } from '../../src/shared/motion';

// One candle. Its pool of light is a CSS variable pair that follows the scroll; the candle in the hero
// holds the light while it is on screen, then the pool carries on down the desk.
export function initLight(): void {
  const root = document.documentElement;
  const candle = document.querySelector<HTMLElement>('.flame');
  const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
  const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
  let queued = false;

  const update = (): void => {
    queued = false;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const doc = Math.max(1, document.documentElement.scrollHeight - vh);
    const progress = clamp(window.scrollY / doc, 0, 1);
    const narrow = vw < 760;
    let x = vw * (narrow ? 0.5 : 0.5);
    let y = vh * ((narrow ? 0.5 : 0.4) + 0.14 * progress);
    if (candle) {
      const r = candle.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const hold = clamp((cy + vh * 0.25) / (vh * 0.25), 0, 1);
      const nearHero = clamp(1 - Math.max(0, r.top - vh * 0.5) / (vh * 0.5), 0, 1);
      const w = hold * nearHero;
      x = lerp(x, cx, w * (narrow ? 0.35 : 0.42));
      y = lerp(y, cy + vh * 0.12, w * 0.75);
    }
    root.style.setProperty('--lx', `${x.toFixed(1)}px`);
    root.style.setProperty('--ly', `${y.toFixed(1)}px`);
  };
  const queue = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };
  update();
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);

  if (prefersReducedMotion()) return;
  const flickering = [...document.querySelectorAll<HTMLElement>('.warm, .flame')];
  // Gentle flicker: a slow wander plus small quick changes, about 14 updates a second.
  let t = 0;
  let last = 0;
  const tick = (now: number): void => {
    if (now - last > 70) {
      last = now;
      t += 0.07;
      const f = Math.sin(t * 2.1) * 0.5 + Math.sin(t * 5.3 + 1.3) * 0.3 + Math.sin(t * 11.7) * 0.2;
      for (const el of flickering) el.style.setProperty('--flick', f.toFixed(3));
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
