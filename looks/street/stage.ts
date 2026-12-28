import '@fontsource/gilda-display/400.css';
import '@fontsource/hanken-grotesk/400.css';
import '@fontsource/hanken-grotesk/500.css';
import '@fontsource/la-belle-aurore/400.css';
import { disposeOnPageHide, webglAvailable } from '../../src/shared/letter';
import { onReducedMotionChange, prefersReducedMotion } from '../../src/shared/motion';
import { createWorld, type Art, type Pose, type World } from './scene/world';
import { views } from './views';

/** What a page is told before every picture. */
export interface Moment {
  world: World;
  /** Seconds since the last picture; long gaps are cut short. */
  dt: number;
  /** Seconds on the clock. */
  now: number;
  still: boolean;
  vw: number;
  vh: number;
  view: ReturnType<typeof views>;
  /** Eases the view towards a pose. */
  go(pose: Pose, rate: number): void;
}

export interface Stage {
  world: World;
  /** Draws again; needed only when motion is turned off. */
  kick(): void;
}

/** Puts the painted world behind a page and keeps it moving. Returns null where 3D is not available. */
export function createStage(art: Art, seal: string, each: (m: Moment) => void): Stage | null {
  const root = document.documentElement;
  const canvas = document.querySelector<HTMLCanvasElement>('#street');
  const plain = (): null => {
    root.classList.add('no-street');
    return null;
  };
  if (!canvas || !webglAvailable()) return plain();
  let world: World;
  try {
    world = createWorld(canvas, art, seal);
  } catch (e) {
    console.warn('street: could not start, showing the plain page', e);
    return plain();
  }

  let still = prefersReducedMotion();
  let vw = 1;
  let vh = 1;
  let view = views(1, 1);
  let ratio = Math.min(window.devicePixelRatio || 1, 1.75);
  let frame = 0;
  let before = 0;
  let slow = 0;

  const size = (): void => {
    vw = root.clientWidth;
    vh = canvas.clientHeight || window.innerHeight;
    view = views(vw, vh);
    world.resize(vw, vh, ratio);
  };
  const go = (pose: Pose, rate: number, dt: number): void => {
    const k = still ? 1 : 1 - Math.exp(-dt * rate);
    for (const key of Object.keys(pose) as Array<keyof Pose>) world.pose[key] += (pose[key] - world.pose[key]) * k;
  };
  const draw = (ms: number): void => {
    frame = 0;
    const gap = ms - before;
    before = ms;
    const dt = Math.min(0.1, Math.max(0, gap / 1000));
    each({ world, dt, now: ms / 1000, still, vw, vh, view, go: (pose, rate) => go(pose, rate, dt) });
    world.frame(ms / 1000, still);
    // a slow computer gets a slightly softer picture instead of a stuttering one
    if (gap > 30 && gap < 400 && ratio > 0.8) {
      if (++slow > 45) {
        ratio = Math.max(0.8, ratio - 0.25);
        slow = 0;
        size();
      }
    } else if (slow > 0) slow--;
    if (!still) kick();
  };
  const kick = (): void => {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  };

  size();
  Object.assign(world.pose, view.sky);
  void world.ready.then(() => {
    root.classList.add('painted');
    kick();
  });
  window.addEventListener('resize', () => {
    size();
    kick();
  });
  window.addEventListener('scroll', kick, { passive: true });
  document.addEventListener('visibilitychange', kick);
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') world.pointer((e.clientX / vw) * 2 - 1, 1 - (e.clientY / vh) * 2);
  });
  void document.fonts.ready.then(kick);
  onReducedMotionChange((reduced) => {
    still = reduced;
    kick();
  });
  canvas.addEventListener('webglcontextlost', () => root.classList.add('no-street'));
  disposeOnPageHide(world);
  if (import.meta.env.DEV || location.search.includes('inspect')) (window as unknown as { __street: World }).__street = world;
  return { world, kick };
}

/** Lets a letter be turned with a finger or a mouse. It always comes to rest showing one of its sides. */
export function createTurn(free: (target: Element) => boolean, kick: () => void) {
  let yaw = 0;
  let rest = 0;
  let from: number | null = null;
  let speed = 0;
  window.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !free(e.target as Element)) return;
    from = e.clientX;
    speed = 0;
  });
  window.addEventListener('pointermove', (e) => {
    if (from === null) return;
    speed = (e.clientX - from) * 0.0085;
    yaw += speed;
    from = e.clientX;
    kick();
  });
  const drop = (): void => {
    if (from === null) return;
    from = null;
    rest = Math.round((yaw + speed * 9) / Math.PI) * Math.PI;
    kick();
  };
  window.addEventListener('pointerup', drop);
  window.addEventListener('pointercancel', drop);
  return {
    flip(): void {
      rest += Math.PI;
      kick();
    },
    /** Comes back to the side it started on. */
    home(): void {
      rest = Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI;
    },
    step(dt: number, still: boolean): number {
      if (from === null) yaw += (rest - yaw) * (still ? 1 : 1 - Math.exp(-dt * 5));
      return yaw;
    },
  };
}
