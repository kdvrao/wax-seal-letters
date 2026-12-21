import './style.css';
import '@fontsource/im-fell-english/400.css';
import '@fontsource/im-fell-english/400-italic.css';
import '@fontsource/libre-caslon-text/400.css';
import '@fontsource/libre-caslon-text/400-italic.css';
import '@fontsource/reenie-beanie/400.css';
import '@fontsource/la-belle-aurore/400.css';
import { content } from '../../src/shared/content';
import { createLetter, disposeOnPageHide } from '../../src/shared/letter';
import { onReducedMotionChange, prefersReducedMotion } from '../../src/shared/motion';
import { mountSwitcher } from '../../src/shared/switcher';
import { createTapDemo } from '../../src/shared/tapdemo';
import * as art from './art';
import * as footers from './footers';
import { raiseCurtain } from './curtain';
import { letterStyle } from './letterStyle';
import { createPen } from './pen';
import type { Art, Item } from './pencraft';

const NS = 'http://www.w3.org/2000/svg';


const initial = content.note.sealText;
const root = document.documentElement;

mountSwitcher({ current: 'ink' });

// ---- drawings -------------------------------------------------------------------------------------------

const makers: Record<string, () => Art> = {
  heroEnvelope: () => art.heroEnvelope(initial),
  heroNib: art.heroNib,
  stepWrite: art.stepWrite,
  stepSeal: () => art.stepSeal(initial),
  stepSend: art.stepSend,
  stepTap: () => art.stepTap(initial),
  tapSeal: () => art.tapSeal(initial),
  tapArcs: art.tapArcs,
  tapPhone: art.tapPhone,
  tapOpened: () => art.tapOpened(initial),
  opensFrame: art.opensFrame,
  useRings: art.useRings,
  useNote: () => art.useNote(initial),
  flourish: art.flourish,
  footerScene: () => footers.footerRide(initial),
  heroStamp: art.heroStamp,
};

const FILLS = new Set(['wax', 'paperfill', 'ink', 'note', 'glow']);

function paint(svg: SVGSVGElement, a: Art): void {
  svg.setAttribute('viewBox', `0 0 ${a.w} ${a.h}`);
  let i = 0;
  const frag = document.createDocumentFragment();
  // Moving parts go in nested groups, created where their first item falls so the layering is kept.
  const groups = new Map<string, SVGGElement>();
  const groupFor = (path: string): SVGGElement => {
    let g = groups.get(path);
    if (g) return g;
    const cut = path.lastIndexOf('/');
    const parent: ParentNode = cut < 0 ? frag : groupFor(path.slice(0, cut));
    g = document.createElementNS(NS, 'g');
    g.setAttribute('class', `mv mv-${path.slice(cut + 1)}`);
    const pivot = a.pivots?.[path];
    if (pivot) g.style.transformOrigin = `${pivot[0]}px ${pivot[1]}px`;
    parent.appendChild(g);
    groups.set(path, g);
    return g;
  };
  const host = (item: Item): ParentNode => (item.g ? groupFor(item.g) : frag);
  for (const item of a.items as Item[]) {
    if (item.text) {
      const t = document.createElementNS(NS, 'text');
      t.setAttribute('class', item.cls);
      t.setAttribute('x', String(item.text.x));
      t.setAttribute('y', String(item.text.y));
      t.setAttribute('font-size', String(item.text.size));
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('data-fill', '');
      t.style.transitionDelay = `${Math.min(i * 40, 2200) + 500}ms`;
      t.textContent = item.text.value;
      host(item).appendChild(t);
      continue;
    }
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('class', item.cls);
    p.setAttribute('d', item.d ?? '');
    if (FILLS.has(item.cls)) {
      p.setAttribute('data-fill', '');
      p.style.transitionDelay = `${item.cls === 'paperfill' ? 0 : Math.min(i * 40, 2200) + 400}ms`;
    } else {
      p.setAttribute('data-draw', '');
      p.setAttribute('pathLength', '100');
      p.style.transitionDelay = `${Math.min(i * 55, 2400)}ms`;
    }
    host(item).appendChild(p);
    i++;
  }
  for (const kind of ['in', 'out'] as const) {
    const at = a.anchors[kind];
    if (!at) continue;
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', String(at[0]));
    c.setAttribute('cy', String(at[1]));
    c.setAttribute('r', '0.5');
    c.setAttribute('fill', 'none');
    c.setAttribute('data-pen', kind);
    frag.appendChild(c);
  }
  svg.appendChild(frag);
}

document.querySelectorAll<SVGSVGElement>('svg[data-art]').forEach((svg) => {
  const make = makers[svg.dataset.art ?? ''];
  if (make) paint(svg, make());
});

// a short hand-drawn rule under every heading
document.querySelectorAll<HTMLElement>('main h2').forEach((h2, n) => {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'rule');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('preserveAspectRatio', 'none');
  const a = art.underline(40 + n * 7, 240);
  paint(svg, a);
  h2.appendChild(svg);
});

// ---- draw on scroll, reveal on scroll ---------------------------------------------------------------------

const motion = { reduced: prefersReducedMotion() };
const watched = [...document.querySelectorAll<Element>('svg[data-art]:not([data-manual]), svg.rule, [data-reveal]')];
let pending: Element[] = [];
let frame = 0;

// Anything at or above the lower part of the screen is shown, so a jump straight down the page
// (End key, a link) never leaves a block hidden behind the visitor.
function reveal(): void {
  frame = 0;
  const limit = window.innerHeight * 0.92;
  pending = pending.filter((el) => {
    if (el.getBoundingClientRect().top >= limit) return true;
    el.classList.add('drawn', 'shown');
    return false;
  });
}
const schedule = (): void => {
  if (!frame) frame = requestAnimationFrame(reveal);
};

function armScrollEffects(): void {
  if (motion.reduced) return;
  root.classList.add('anim');
  pending = [...watched];
  void root.offsetHeight;
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  schedule();
}

function disarmScrollEffects(): void {
  window.removeEventListener('scroll', schedule);
  window.removeEventListener('resize', schedule);
  pending = [];
  root.classList.remove('anim');
}

// On a first visit the curtain raiser plays; the page starts drawing itself in as the curtains part.
const curtainPlaying = document.documentElement.classList.contains('curtain-on');
const curtain = raiseCurtain(initial);
if (curtainPlaying) void curtain.parting.then(armScrollEffects);
else armScrollEffects();
// the postman in the footer pedals and whistles while he is on screen
const footSvg = document.querySelector<SVGSVGElement>('svg[data-art="footerScene"]');
const rideMotion = footSvg ? footers.startRide(footSvg, () => motion.reduced) : () => undefined;

onReducedMotionChange((reduced) => {
  motion.reduced = reduced;
  rideMotion();
  if (reduced) disarmScrollEffects();
  else armScrollEffects();
});

// ---- the one pen line --------------------------------------------------------------------------------------

createPen(() => motion.reduced);

// ---- the seal is pressed --------------------------------------------------------------------------------------
// On arrival a stamp comes down on the hero seal and the initial appears; clicking the envelope presses it again.

const heroFig = document.querySelector<HTMLElement>('.hero-envelope');
document.querySelector('svg.stamp')?.classList.add('drawn');
function press(): void {
  if (!heroFig || motion.reduced) return;
  heroFig.classList.remove('press');
  void heroFig.offsetWidth;
  heroFig.classList.add('press');
}
if (curtainPlaying) void curtain.parting.then(() => window.setTimeout(press, 900));
else press();
heroFig?.addEventListener('click', () => {
  heroFig.classList.add('again');
  press();
});

// ---- the tap demonstration -----------------------------------------------------------------------------------

const demoEl = document.querySelector<HTMLElement>('[data-testid="tap-demo"]');
const trigger = document.querySelector<HTMLButtonElement>('[data-testid="tap-demo-trigger"]');
const resetBtn = document.querySelector<HTMLButtonElement>('[data-testid="tap-demo-reset"]');
const result = document.querySelector<HTMLElement>('[data-testid="tap-result"]');

const screenArt = document.querySelector<SVGElement>('svg[data-art="tapOpened"]');
const demo = createTapDemo();
demo.subscribe((state) => {
  if (demoEl) demoEl.dataset.state = state;
  if (result) result.hidden = state !== 'opened';
  screenArt?.classList.toggle('drawn', state === 'opened');
  if (trigger) trigger.disabled = state !== 'idle';
});
trigger?.addEventListener('click', () => demo.start());
resetBtn?.addEventListener('click', () => demo.reset());

// ---- the letter ------------------------------------------------------------------------------------------------

const letterHost = document.querySelector<HTMLElement>('[data-testid="letter"]');
const flip = document.querySelector<HTMLButtonElement>('[data-testid="letter-flip"]');
if (letterHost) {
  const letter = createLetter({
    container: letterHost,
    style: letterStyle,
    note: content.note,
    ariaLabel: content.opens.ariaLabel,
    flipLabel: content.opens.flipButton,
  });
  (window as unknown as { __letter: typeof letter }).__letter = letter;
  flip?.addEventListener('click', () => letter.flip());
  disposeOnPageHide(letter);
}
