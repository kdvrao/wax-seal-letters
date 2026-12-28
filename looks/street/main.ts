import './style.css';
import '@fontsource/gilda-display/400.css';
import '@fontsource/hanken-grotesk/400.css';
import '@fontsource/hanken-grotesk/500.css';
import '@fontsource/la-belle-aurore/400.css';
import { content } from '../../src/shared/content';
import { createLetter, disposeOnPageHide, webglAvailable } from '../../src/shared/letter';
import { onReducedMotionChange, prefersReducedMotion } from '../../src/shared/motion';
import { art } from './art';
import { createJourney } from './journey';
import { letterStyle } from './letterStyle';
import { createWorld, type World } from './scene/world';

const root = document.documentElement;
let still = prefersReducedMotion();

// ---- the street behind the page ---------------------------------------------------------------------------

const canvas = document.querySelector<HTMLCanvasElement>('#street');
const track = document.querySelector<HTMLElement>('.how');
const head = document.querySelector<HTMLElement>('.reasons-head');
const steps = [...document.querySelectorAll<HTMLElement>('.how-step')];

function startStreet(el: HTMLCanvasElement): World {
  const world = createWorld(el, art, 'S');
  const journey = createJourney(world);
  let vw = 0;
  let vh = 0;
  let ratio = Math.min(window.devicePixelRatio || 1, 1.6);
  let frame = 0;
  let slow = 0;
  let before = 0;

  const size = (): void => {
    vw = root.clientWidth;
    vh = el.clientHeight || window.innerHeight;
    world.resize(vw, vh, ratio);
    journey.measure(vw, vh);
  };

  /** The letter follows its section: it scrolls in with it, is made while the section holds, and scrolls out. */
  const showMaking = (): void => {
    if (!track) return;
    const r = track.getBoundingClientRect();
    const run = r.height - vh;
    const pinned = run > vh * 0.5;
    const top = !pinned ? r.top : r.top > 0 ? r.top : Math.min(0, r.bottom - vh);
    if (Math.abs(top) > vh * 1.05) {
      world.make(null);
      return;
    }
    const p = pinned ? Math.min(1, Math.max(0, -r.top / run)) : 0.67;
    const narrow = vw < 832;
    const wide = 2.5 * (vw / vh);
    world.make({ p, x: narrow ? 0 : 0.215, y: -top / vh + (narrow ? 0.05 : 0.01), size: narrow ? Math.min(0.76, (wide * 0.8) / 1.72) : Math.min(1.14, (wide * 0.44) / 1.72) });
    const now = p < 0.33 ? 0 : p < 0.7 ? 1 : 2;
    steps.forEach((s, i) => s.classList.toggle('on', !pinned || i === now));
  };

  const draw = (now: number): void => {
    frame = 0;
    const dt = Math.min(100, now - before);
    before = now;
    journey.update(window.scrollY, still || !dt ? 1 : 1 - Math.exp(-dt / 130));
    // the heading appears once it has cleared the roofs, so it is never read against the houses
    if (head?.firstElementChild) {
      const at = head.firstElementChild.getBoundingClientRect().top / vh;
      head.style.setProperty('--here', Math.min(1, Math.max(0, (0.42 - at) / 0.17)).toFixed(3));
    }
    showMaking();
    world.frame(now / 1000, still);
    // a slow computer gets a slightly softer picture instead of a stuttering one
    if (dt > 30 && ratio > 0.8) {
      if (++slow > 45) {
        ratio = Math.max(0.8, ratio - 0.25);
        slow = 0;
        size();
      }
    } else if (slow > 0) slow--;
    if (!still) next();
  };
  const next = (): void => {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  };

  size();
  journey.update(window.scrollY, 1);
  next();
  void world.ready.then(() => {
    root.classList.add('painted');
    next();
    setTimeout(() => world.prepare(), 1200);
  });
  void document.fonts.ready.then(() => {
    size();
    next();
  });
  new ResizeObserver(() => {
    size();
    next();
  }).observe(document.body);
  window.addEventListener('resize', () => {
    size();
    next();
  });
  window.addEventListener('scroll', next, { passive: true });
  document.addEventListener('visibilitychange', next);

  const toView = (e: PointerEvent | MouseEvent): [number, number] => [(e.clientX / vw) * 2 - 1, 1 - (e.clientY / vh) * 2];
  const overStreet = (e: Event): boolean => !(e.target as Element).closest('a, button, .note, .letter-host');
  const onStreet = (): boolean => world.pose.y < 4 && world.pose.wine < 0.5 && world.pose.dusk > 0.4;
  window.addEventListener('pointermove', (e) => {
    const [x, y] = toView(e);
    world.pointer(x, y);
    const i = overStreet(e) && onStreet() ? world.hit(x, y) : -1;
    world.hover(i);
    document.body.style.cursor = i >= 0 ? 'pointer' : '';
  });
  window.addEventListener('click', (e) => {
    if (!overStreet(e) || !onStreet()) return;
    const i = world.hit(...toView(e));
    if (i < 0) return;
    const stop = document.querySelector<HTMLElement>(`[data-note="${i}"]`);
    if (!stop) return;
    if (Math.abs(stop.getBoundingClientRect().top + stop.offsetHeight / 2 - vh / 2) < vh * 0.4) stop.querySelector<HTMLButtonElement>('.tap')?.click();
    else stop.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
  });
  // an initial typed here goes on the seal, and into the email
  const field = document.querySelector<HTMLInputElement>('#initial');
  field?.addEventListener('input', () => {
    const text = [...field.value.toUpperCase()].filter((c) => /[\p{L}\p{N}]/u.test(c)).slice(0, 2).join('');
    field.value = text;
    world.setInitial(text);
    next();
    const line = encodeURIComponent('like an initial:');
    document.querySelectorAll<HTMLAnchorElement>('a[href^="mailto:"]').forEach((a) => {
      a.dataset.plain ??= a.href;
      a.href = text ? a.dataset.plain.replace(line, line + encodeURIComponent(` ${text}`)) : a.dataset.plain;
    });
  });
  // bring the seal into view for anyone who reaches the field before it has been pressed
  field?.addEventListener('focus', () => {
    if (!track || still) return;
    const run = track.offsetHeight - vh;
    const p = -track.getBoundingClientRect().top / run;
    if (p < 0.6 || p > 0.69) window.scrollBy({ top: (0.66 - p) * run, behavior: 'smooth' });
  });
  el.addEventListener('webglcontextlost', () => root.classList.add('no-street'));
  disposeOnPageHide(world);
  return world;
}

if (canvas && webglAvailable()) {
  try {
    const world = startStreet(canvas);
    if (import.meta.env.DEV || location.search.includes('inspect')) (window as unknown as { __street: World }).__street = world;
  } catch (e) {
    console.warn('street: could not start, showing the plain page', e);
    root.classList.add('no-street');
  }
} else root.classList.add('no-street');

// links to a window land with it in the middle of the screen
document.querySelectorAll<HTMLAnchorElement>('.reason-links a').forEach((a) => {
  a.addEventListener('click', (e) => {
    const stop = document.querySelector<HTMLElement>(a.getAttribute('href') ?? '');
    if (!stop) return;
    e.preventDefault();
    stop.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
    stop.querySelector<HTMLButtonElement>('.tap')?.focus({ preventScroll: true });
  });
});

// ---- tapping a seal opens its note --------------------------------------------------------------------------

document.querySelectorAll<HTMLButtonElement>('.tap').forEach((button) => {
  const note = document.getElementById(button.getAttribute('aria-controls') ?? '');
  const label = button.querySelector('span');
  if (!note || !label) return;
  button.addEventListener('click', () => {
    const opening = note.hidden !== false;
    button.classList.remove('pulse');
    void button.offsetWidth;
    button.classList.add('pulse');
    note.hidden = !opening;
    note.classList.toggle('unfold', opening);
    button.setAttribute('aria-expanded', String(opening));
    label.textContent = opening ? 'Close the note' : 'Tap the seal';
  });
});

// ---- the letter you can turn -----------------------------------------------------------------------------------

const host = document.querySelector<HTMLElement>('.letter-host');
if (host) {
  const io = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      const letter = createLetter({
        container: host,
        style: letterStyle,
        note: content.note,
        ariaLabel: content.opens.ariaLabel,
        flipLabel: content.opens.flipButton,
      });
      document.querySelector('[data-letter-flip]')?.addEventListener('click', () => letter.flip());
      disposeOnPageHide(letter);
    },
    { rootMargin: '60% 0px' },
  );
  io.observe(host);
}

onReducedMotionChange((reduced) => {
  still = reduced;
  window.dispatchEvent(new Event('scroll'));
});
