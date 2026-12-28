import type { Pose, World } from './scene/world';

type Kind = 'hero' | 'street' | 'window' | 'how' | 'letter' | 'end';

interface Stop {
  at: number;
  pose: Pose;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const KEYS = ['x', 'y', 'h', 'sx', 'sy', 'dusk', 'wine', 'moon', 'moonX', 'moonY', 'moonR'] as const;

/** Reads the page from top to bottom and works out where the view should stand at every scroll position. */
export function createJourney(world: World) {
  let stops: Stop[] = [];
  let windows: number[] = [];
  let cards: HTMLElement[] = [];
  let vw = 1;
  let vh = 1;

  function poseFor(kind: Kind, i: number): Pose {
    const narrow = vw < 832;
    const aspect = vw / vh;
    const moon = narrow
      ? { moonX: 0.37 * aspect, moonY: 0.43, moonR: 0.026 }
      : { moonX: 0.3 * aspect, moonY: 0.32, moonR: 0.062 };
    const base: Pose = { x: 0, y: 0, h: 5.8, sx: 0, sy: 0, dusk: 0, wine: 0, moon: 0, ...moon };
    // wide screens see more street; never past where it ends
    const wide = Math.min(narrow ? 7 : 6.9, 14.5 / aspect);
    const street = { h: wide, y: wide * 0.5 - (narrow ? 0.42 : 0.5) };
    switch (kind) {
      case 'hero':
        return { ...base, ...street, x: narrow ? -1.2 : 0 };
      case 'street':
        return { ...base, ...street, x: narrow ? -0.4 : 0, dusk: 0.86 };
      case 'window': {
        const w = world.windowAt(i);
        const side = i % 2 === 0 ? 1 : -1;
        const h = narrow ? Math.max(w.h / 0.4, w.w / 0.66 / aspect) : Math.max(w.h / 0.62, w.w / 0.3 / aspect);
        return { ...base, x: w.x, y: w.y, h, sx: narrow ? 0 : side * 0.2, sy: narrow ? 0.19 : 0, dusk: 0.88 + i * 0.025 };
      }
      case 'how':
        return { ...base, h: wide, y: 8.4, dusk: 1, wine: 0.85 };
      case 'letter':
        return { ...base, h: wide, y: 9.6, dusk: 1, wine: 1 };
      case 'end':
        return { ...base, ...street, h: wide * (narrow ? 1.12 : 1.06), y: street.y + (narrow ? -0.6 : -0.25), x: narrow ? 0.6 : 0, dusk: 1, wine: 1, moon: 1 };
    }
  }

  return {
    measure(width: number, height: number): void {
      vw = width;
      vh = height;
      const max = Math.max(1, document.documentElement.scrollHeight - vh);
      windows = [];
      cards = [];
      stops = [...document.querySelectorAll<HTMLElement>('[data-pose]')].flatMap((el) => {
        const kind = el.dataset.pose as Kind;
        const r = el.getBoundingClientRect();
        const top = r.top + window.scrollY;
        let at = top + r.height / 2 - vh / 2;
        if (kind === 'hero') at = 0;
        if (kind === 'street') at = top + r.height * 0.12;
        if (kind === 'end') at = max;
        const i = Number(el.dataset.note ?? 0);
        if (kind === 'window') {
          windows[i] = at;
          cards[i] = el;
        }
        const pose = poseFor(kind, i);
        // a pinned section keeps its view from the moment it locks until it lets go
        if (kind === 'how') return [{ at: top, pose }, { at: Math.max(top, top + r.height - vh), pose }];
        return [{ at: Math.min(max, Math.max(0, at)), pose }];
      });
    },
    /** Moves the view to match the scroll position, easing out of one stop and into the next. */
    update(scroll: number, ease: number): void {
      if (!stops.length) return;
      let n = 0;
      while (n < stops.length - 2 && scroll > stops[n + 1].at) n++;
      const a = stops[n];
      const b = stops[Math.min(n + 1, stops.length - 1)];
      const t = smooth(0.14, 0.86, (scroll - a.at) / Math.max(1, b.at - a.at));
      for (const k of KEYS) {
        // height is felt as a ratio, so it is eased as one
        const goal = k === 'h' ? a.pose.h * (b.pose.h / a.pose.h) ** t : a.pose[k] + (b.pose[k] - a.pose[k]) * t;
        world.pose[k] += (goal - world.pose[k]) * ease;
      }
      let best = 0;
      windows.forEach((at, i) => {
        const far = Math.abs(scroll - at) / vh;
        world.open(i, 1 - smooth(0.16, 0.62, far));
        // the words arrive once their window has settled, so they never cross the picture
        cards[i].style.setProperty('--here', (1 - smooth(0.2, 0.4, far)).toFixed(3));
        if (far < Math.abs(scroll - windows[best]) / vh) best = i;
      });
      if (windows.length) world.focus(best, 1 - smooth(0.2, 0.66, Math.abs(scroll - windows[best]) / vh));
    },
  };
}
