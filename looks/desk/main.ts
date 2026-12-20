import '@fontsource/cormorant-garamond/300.css';
import '@fontsource/cormorant-garamond/300-italic.css';
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/400-italic.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/jost/400.css';
import '@fontsource/jost/500.css';
import '@fontsource/cedarville-cursive/400.css';
import './style.css';
import { content } from '../../src/shared/content';
import { createLetter, disposeOnPageHide, renderSealImage, type LetterHandle } from '../../src/shared/letter';
import { onReducedMotionChange, prefersReducedMotion } from '../../src/shared/motion';
import { mountSwitcher } from '../../src/shared/switcher';
import { createTapDemo } from '../../src/shared/tapdemo';
import { letterStyle } from './letterStyle';
import { initLight } from './light';

mountSwitcher({ current: 'desk' });
(window as unknown as { __letterNoteFont: string }).__letterNoteFont = letterStyle.note.fontFamily;

const $ = <T extends Element>(sel: string): T | null => document.querySelector<T>(sel);

// Wax seals: the drawn seal is already in place. Swap in the engine's render when it is available.
document.querySelectorAll('[data-seal-initial]').forEach((t) => (t.textContent = content.note.sealText));
function swapInRealSeal(): Promise<void> {
  return renderSealImage(letterStyle, 640).then((url) => {
    if (!url) return;
    document.querySelectorAll<SVGImageElement>('.seal-img').forEach((img) => {
      img.setAttribute('href', url);
      img.closest('.seal')?.classList.add('has-img');
    });
  });
}

initLight();

// Tap demo
const demoEl = $<HTMLElement>('[data-testid="tap-demo"]');
const trigger = $<HTMLButtonElement>('[data-testid="tap-demo-trigger"]');
const resetBtn = $<HTMLButtonElement>('[data-testid="tap-demo-reset"]');
const result = $<HTMLElement>('[data-testid="tap-result"]');
const demo = createTapDemo();
demo.subscribe((state) => {
  if (demoEl) demoEl.dataset.state = state;
  if (result) result.hidden = state !== 'opened';
  if (trigger) trigger.disabled = state !== 'idle';
});
trigger?.addEventListener('click', () => demo.start());
resetBtn?.addEventListener('click', () => demo.reset());

// The letter
const letterHost = $<HTMLElement>('[data-testid="letter"]');
const flip = $<HTMLButtonElement>('[data-testid="letter-flip"]');
if (letterHost) {
  const letter: LetterHandle = createLetter({
    container: letterHost,
    style: letterStyle,
    note: content.note,
    ariaLabel: content.opens.ariaLabel,
    flipLabel: content.opens.flipButton,
  });
  (window as unknown as { __letter: LetterHandle }).__letter = letter;
  // The letter first, then the real seal, so the slow GL work never blocks the first paint.
  void letter.ready.then(() => window.setTimeout(() => void swapInRealSeal(), 200));
  flip?.addEventListener('click', () => letter.flip());
  disposeOnPageHide(letter);
}

// Scroll reveals and drawn lines. Reduced motion shows everything as it is.
function reveals(): void {
  const blocks = [...document.querySelectorAll<HTMLElement>('[data-reveal]')];
  const lines = [...document.querySelectorAll<SVGGeometryElement>('[data-draw]')];
  if (prefersReducedMotion()) return;
  const vh = window.innerHeight;
  const below = blocks.filter((b) => b.getBoundingClientRect().top > vh * 0.92);
  below.forEach((b) => b.classList.add('will-reveal'));
  lines.forEach((l) => {
    const len = l.getTotalLength();
    l.style.strokeDasharray = `${len}`;
    l.style.strokeDashoffset = `${len}`;
  });
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target as HTMLElement;
        el.classList.add('is-in');
        io.unobserve(el);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
  );
  below.forEach((b) => io.observe(b));
  const drawIo = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const l = e.target as SVGGeometryElement;
        l.style.transition = 'stroke-dashoffset 2.2s cubic-bezier(.5,.1,.2,1)';
        l.style.strokeDashoffset = '0';
        drawIo.unobserve(l);
      }
    },
    { threshold: 0.5 },
  );
  lines.forEach((l) => drawIo.observe(l));
}
reveals();
onReducedMotionChange(() => {
  document.querySelectorAll('.will-reveal').forEach((b) => b.classList.add('is-in'));
  document.querySelectorAll<SVGGeometryElement>('[data-draw]').forEach((l) => {
    l.style.transition = 'none';
    l.style.strokeDashoffset = '0';
  });
});
