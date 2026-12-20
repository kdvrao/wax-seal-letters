import './style.css';
import '@fontsource/cormorant-garamond/300.css';
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/400-italic.css';
import '@fontsource/cormorant-sc/400.css';
import '@fontsource/cormorant-sc/500.css';
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/400-italic.css';
import { content } from '../../src/shared/content';
import { createLetter, disposeOnPageHide, renderSealImage } from '../../src/shared/letter';
import { prefersReducedMotion } from '../../src/shared/motion';
import { mountSwitcher } from '../../src/shared/switcher';
import { createTapDemo } from '../../src/shared/tapdemo';
import { letterStyle } from './letterStyle';

mountSwitcher({ current: 'house' });

// Slow fades and a pen-drawn plate. Reveal states are applied here so nothing is hidden without JS,
// and never under reduced motion.
const root = document.documentElement;
const motion = !prefersReducedMotion();
if (motion) {
  root.classList.add('motion');
  const blocks = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
  const show = (el: Element): void => {
    el.classList.add('is-in');
    if (el.matches('.hero__plate')) el.querySelectorAll('[data-draw]').forEach((d) => d.classList.add('is-drawn'));
  };
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        show(e.target);
        io.unobserve(e.target);
      }
    },
    { rootMargin: '0px 0px -12% 0px', threshold: 0.05 },
  );
  blocks.forEach((b) => io.observe(b));
}

const demoEl = document.querySelector<HTMLElement>('[data-testid="tap-demo"]');
const trigger = document.querySelector<HTMLButtonElement>('[data-testid="tap-demo-trigger"]');
const resetBtn = document.querySelector<HTMLButtonElement>('[data-testid="tap-demo-reset"]');
const result = document.querySelector<HTMLElement>('[data-testid="tap-result"]');
const flip = document.querySelector<HTMLButtonElement>('[data-testid="letter-flip"]');

const demo = createTapDemo();
demo.subscribe((state) => {
  if (demoEl) demoEl.dataset.state = state;
  if (result) result.hidden = state !== 'opened';
  if (trigger) trigger.disabled = state !== 'idle';
  if (resetBtn) resetBtn.disabled = state === 'idle';
});
trigger?.addEventListener('click', () => demo.start());
resetBtn?.addEventListener('click', () => demo.reset());

const letterHost = document.querySelector<HTMLElement>('[data-testid="letter"]');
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
  const w = window as unknown as { __letter?: unknown; __letterFont?: string };
  w.__letter = letter;
  w.__letterFont = letterStyle.note.fontFamily;
}

// The wax is the one colour on the page. The real rendered seal replaces the drawn one when WebGL allows.
void renderSealImage(letterStyle, 640).then((url) => {
  if (!url) return;
  const hero = document.querySelector<SVGElement>('[data-testid="hero-seal"]');
  if (hero) {
    const img = new Image();
    img.className = 'seal seal--render';
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    img.setAttribute('data-testid', 'hero-seal');
    img.onload = () => {
      hero.replaceWith(img);
    };
    img.src = url;
  }
  const stage = document.querySelector<HTMLElement>('.tap__seal');
  if (stage) {
    const img = new Image();
    img.className = 'seal seal--render';
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    img.src = url;
    stage.replaceChildren(img);
  }
});
