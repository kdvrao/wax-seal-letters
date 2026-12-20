import './style.css';
import '@fontsource/libre-caslon-text/400.css';
import '@fontsource/libre-caslon-text/400-italic.css';
import '@fontsource/libre-caslon-text/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/la-belle-aurore/400.css';
import { content } from '../../src/shared/content';
import { createLetter, disposeOnPageHide, renderSealImage } from '../../src/shared/letter';
import { onReducedMotionChange, prefersReducedMotion } from '../../src/shared/motion';
import { mountSwitcher } from '../../src/shared/switcher';
import { createTapDemo } from '../../src/shared/tapdemo';
import { letterStyle } from './letterStyle';
import { sealSvg } from './seal';
import { FALLBACK, readSilhouette, seatMarkup, type Silhouette } from './seat';
import { scenes } from './scenes';
import { sealStateAt, trailPath, type Rail, type Stop } from './travel';

mountSwitcher({ current: 'hybrid' });

const root = document.documentElement;
const plate = document.querySelector<HTMLElement>('#plate')!;

/* ---------- the drawings ---------- */
const svgs: SVGSVGElement[] = [];
const anchors: { el: HTMLElement; rot: number; x: number; y: number; size: number; svg: SVGSVGElement }[] = [];

for (const fig of document.querySelectorAll<HTMLElement>('figure[data-scene]')) {
  const scene = scenes[fig.dataset.scene ?? ''];
  if (!scene) continue;
  fig.insertAdjacentHTML(
    'afterbegin',
    `<svg class="scene" viewBox="${scene.x ?? 0} ${scene.y ?? 0} ${scene.w} ${scene.h}" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">${scene.svg}</svg>`,
  );
  fig.style.aspectRatio = `${scene.w} / ${scene.h}`;
  svgs.push(fig.querySelector('svg')!);
  for (const a of scene.anchors) {
    const el = document.createElement('span');
    el.className = 'anchor';
    el.dataset.anchor = a.name;
    el.style.left = `${(a.x / scene.w) * 100}%`;
    el.style.top = `${(a.y / scene.h) * 100}%`;
    el.style.width = `${(a.size / scene.w) * 100}%`;
    el.style.setProperty('--rot', `${a.rot}deg`);
    fig.append(el);
    anchors.push({ el, rot: a.rot, x: a.x, y: a.y, size: a.size, svg: fig.querySelector('svg')! });
  }
}

/** Keeps every drawn line the same weight on screen, whatever size its scene is shown at. */
const scaleObserver = new ResizeObserver((entries) => {
  for (const e of entries) {
    const svg = e.target as SVGSVGElement;
    const w = svg.getBoundingClientRect().width;
    const vb = svg.viewBox.baseVal.width;
    if (w > 0) svg.style.setProperty('--k', String(Math.round((vb / w) * 1000) / 1000));
  }
});
for (const svg of svgs) scaleObserver.observe(svg);

/* ---------- lines draw themselves as their drawing scrolls into view ---------- */
const drawObserver = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const fig = e.target as HTMLElement;
      fig.querySelectorAll<SVGElement>('[data-draw]').forEach((el, i) => {
        el.style.transitionDelay = `${Math.min(i * 70, 1100)}ms`;
      });
      fig.classList.add('in');
      drawObserver.unobserve(fig);
    }
  },
  { threshold: 0.12 },
);
function setDrawing(animated: boolean): void {
  root.classList.toggle('js-draw', animated);
  for (const svg of svgs) {
    const fig = svg.parentElement as HTMLElement;
    if (animated && !fig.classList.contains('in')) drawObserver.observe(fig);
    else if (!animated) drawObserver.unobserve(fig);
  }
}

/* ---------- the tap demo ---------- */
const demoEl = document.querySelector<HTMLElement>('[data-testid="tap-demo"]');
const trigger = document.querySelector<HTMLButtonElement>('[data-testid="tap-demo-trigger"]');
const resetBtn = document.querySelector<HTMLButtonElement>('[data-testid="tap-demo-reset"]');
const result = document.querySelector<HTMLElement>('[data-testid="tap-result"]');
let tapState: 'idle' | 'tapping' | 'opened' = 'idle';
let tapInView = false;
let setDockTarget: () => void = () => {};
const demo = createTapDemo();
demo.subscribe((state) => {
  if (demoEl) demoEl.dataset.state = state;
  if (result) result.hidden = state !== 'opened';
  tapState = state;
  setDockTarget();
});
trigger?.addEventListener('click', () => demo.start());
resetBtn?.addEventListener('click', () => demo.reset());

/* ---------- the letter ---------- */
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
  flip?.addEventListener('click', () => letter.flip());
  disposeOnPageHide(letter);
  Object.assign(window, { __letter: letter, __letterStyle: letterStyle });
}

/* ---------- the seal ---------- */
const travelSeal = document.createElement('img');
travelSeal.className = 'travel-seal';
travelSeal.dataset.testid = 'travel-seal';
travelSeal.alt = '';
travelSeal.setAttribute('aria-hidden', 'true');
travelSeal.hidden = true;
travelSeal.draggable = false;

const stills = anchors.map(({ el }) => {
  const still = document.createElement('span');
  still.className = 'still';
  still.innerHTML = sealSvg();
  el.append(still);
  return still;
});

const trail = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
trail.setAttribute('class', 'trail');
trail.setAttribute('aria-hidden', 'true');
plate.prepend(trail);
plate.append(travelSeal);

let sealUrl: string | null = null;
let mode: 'pending' | 'travel' | 'still' = 'pending';
let stops: Stop[] = [];
let rail: Rail = { x: 40, size: 40 };
const BASE = 192;

function measure(): void {
  const pr = plate.getBoundingClientRect();
  const ox = pr.left + plate.clientLeft;
  const oy = pr.top + plate.clientTop;
  stops = anchors.map(({ el, rot }) => {
    const r = el.getBoundingClientRect();
    const f = (el.parentElement as HTMLElement).getBoundingClientRect();
    return { x: r.left + r.width / 2 - ox, y: r.top + r.height / 2 - oy, size: r.width, rot, top: f.top - oy, bottom: f.bottom - oy };
  });
  const railWidth = parseFloat(getComputedStyle(plate).paddingLeft) || 48;
  const size = Math.round(railWidth * 0.58);
  rail = { x: railWidth - size / 2 - 8, size };
  const w = plate.clientWidth;
  const h = plate.clientHeight;
  trail.setAttribute('viewBox', `0 0 ${w} ${h}`);
  trail.setAttribute('width', String(w));
  trail.setAttribute('height', String(h));
  const ticks = rulerPath(h);
  trail.innerHTML =
    `<path class="ruler" d="${ticks}"/>` + (stops.length > 1 ? `<path class="line" d="${trailPath(stops, rail)}"/>` : '');
}

function rulerPath(h: number): string {
  let d = `M14 14V${Math.max(14, h - 14)}`;
  for (let y = 14, i = 0; y <= h - 14; y += 12, i++) d += `M14 ${y}h${i % 5 === 0 ? 11 : 6}`;
  return d;
}

function update(): void {
  if (mode !== 'travel' || stops.length === 0) return;
  const c = window.innerHeight * 0.45 - (plate.getBoundingClientRect().top + plate.clientTop);
  let s = sealStateAt(stops, rail, c);
  if (dock > 0) {
    const d = stops[stops.length - 1];
    const mix = (a: number, b: number): number => a + (b - a) * dock;
    s = { x: mix(s.x, d.x), y: mix(s.y, d.y), size: mix(s.size, d.size), rot: mix(s.rot, d.rot), lift: mix(s.lift, 0) };
  }
  const k = s.lift;
  travelSeal.style.transform = `translate3d(${(s.x - BASE / 2).toFixed(2)}px, ${(s.y - BASE / 2).toFixed(2)}px, 0) rotate(${s.rot.toFixed(2)}deg) scale(${(s.size / BASE).toFixed(4)})`;
  travelSeal.style.filter = `drop-shadow(${(1 + 7 * k).toFixed(1)}px ${(2 + 13 * k).toFixed(1)}px ${(1.5 + 9 * k).toFixed(1)}px rgba(18, 28, 56, ${(0.62 - 0.32 * k).toFixed(2)}))`;
}

/* While the tap demo runs, the seal stays docked at the phone, then rejoins the route. */
let dock = 0;
let dockTarget = 0;
let dockFrom = 0;
let dockStart = 0;
let dockFrame = 0;
const DOCK_MS = 650;
function dockTick(now: number): void {
  const k = Math.min(1, Math.max(0, (now - dockStart) / DOCK_MS));
  dock = dockFrom + (dockTarget - dockFrom) * (k * k * (3 - 2 * k));
  update();
  dockFrame = k < 1 ? requestAnimationFrame(dockTick) : 0;
}
setDockTarget = (): void => {
  const target = tapState !== 'idle' && tapInView && mode === 'travel' ? 1 : 0;
  if (target === dockTarget) return;
  dockTarget = target;
  dockFrom = dock;
  dockStart = performance.now();
  if (!dockFrame) dockFrame = requestAnimationFrame(dockTick);
};
if (demoEl) {
  new IntersectionObserver((entries) => {
    tapInView = entries.some((e) => e.isIntersecting);
    setDockTarget();
  }).observe(demoEl);
}

let frame = 0;
function schedule(): void {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    update();
  });
}
function remeasure(): void {
  measure();
  schedule();
}

function applyMode(): void {
  const reduced = prefersReducedMotion();
  mode = sealUrl && !reduced ? 'travel' : 'still';
  root.dataset.seal = mode;
  travelSeal.hidden = mode !== 'travel';
  setDrawing(!reduced);
  if (mode === 'travel') remeasure();
}

window.addEventListener('scroll', schedule, { passive: true });
window.addEventListener('resize', remeasure);
window.addEventListener('load', remeasure);
new ResizeObserver(remeasure).observe(plate);
void document.fonts.ready.then(remeasure);
onReducedMotionChange(applyMode);
measure();

setDrawing(!prefersReducedMotion());

void (async () => {
  sealUrl = await renderSealImage(letterStyle, 512);
  if (sealUrl) {
    travelSeal.src = sealUrl;
    try {
      await travelSeal.decode();
    } catch {
      /* the image still paints when it has loaded */
    }
    stills.forEach((s) => {
      const img = document.createElement('img');
      img.src = sealUrl as string;
      img.alt = '';
      img.draggable = false;
      s.replaceChildren(img);
    });
  }
  const sil: Silhouette = sealUrl ? await readSilhouette(sealUrl).catch(() => FALLBACK) : FALLBACK;
  anchors.forEach((a, i) => {
    a.svg.insertAdjacentHTML('beforeend', seatMarkup(String(i), a.x, a.y, a.size, a.rot, sil));
  });
  fitHeroWax(sil);
  applyMode();
})();

/** The wax in the edge-on hero view, and its projection lines, take the seal's real displayed width. */
function fitHeroWax(sil: Silhouette): void {
  const hero = anchors.find((a) => a.el.dataset.anchor === 'hero');
  if (!hero) return;
  const w = sil.width * hero.size;
  const half = w / 2;
  const wax = hero.svg.querySelector<SVGGElement>('[data-wax]');
  wax?.setAttribute('transform', `translate(${hero.x} 0) scale(${(w / 150).toFixed(4)} 1) translate(${-hero.x} 0)`);
  hero.svg.querySelector('[data-proj]')?.setAttribute('d', `M${(hero.x - half).toFixed(1)} 300V376M${(hero.x + half).toFixed(1)} 300V376`);
  hero.svg.querySelector('[data-ext]')?.setAttribute('d', `M${(hero.x + half + 7).toFixed(1)} 378H352M${(hero.x + half + 7).toFixed(1)} 404H352`);
}
