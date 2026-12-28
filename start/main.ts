import './style.css';
import sky from '../looks/street/art/sky.webp';
import { createStage, createTurn, type Moment } from '../looks/street/stage';
import { sampleClosed, sealOutline } from '../src/shared/letter/math';
import { checkOrder, emptyOrder, money, NOTE_MAX, states, tidyInitials, tidyLink, waxes, waxOf, type Field, type LetterOrder, type WaxId } from '../src/shared/order';

type Step = 'seal' | 'words' | 'address' | 'check';
const STEPS: readonly Step[] = ['seal', 'words', 'address', 'check'];
const FIELDS: Record<Step, readonly Field[]> = {
  seal: ['wax', 'initials'],
  words: ['kind', 'note', 'link'],
  address: ['name', 'line1', 'line2', 'city', 'state', 'zip'],
  check: [],
};

const $ = <T extends Element>(q: string): T => document.querySelector(q) as T;
const form = $<HTMLFormElement>('.panel');
const field = (name: string): HTMLInputElement => form.elements.namedItem(name) as HTMLInputElement;

// ---- the letter so far, kept in this tab only -------------------------------------------------------------------

const keep = (name: string, value: string): void => {
  try {
    sessionStorage.setItem(name, value);
  } catch {
    // some private windows keep nothing; the page works the same, it just cannot be reloaded
  }
};
const kept = (name: string): string => {
  try {
    return sessionStorage.getItem(name) ?? '';
  } catch {
    return '';
  }
};

let letter: LetterOrder = emptyOrder();
let reached = 0;
try {
  const saved = JSON.parse(kept('letter') || '{}') as { letter?: LetterOrder; reached?: number };
  if (saved.letter) letter = { ...letter, ...saved.letter, to: { ...letter.to, ...saved.letter.to } };
  reached = Math.min(3, Math.max(0, saved.reached ?? 0));
} catch {
  // a damaged draft starts again
}
letter.initials ||= tidyInitials(kept('seal'));
const save = (): void => keep('letter', JSON.stringify({ letter, reached }));

// ---- the painted letter ---------------------------------------------------------------------------------------------

/** Where each question holds the letter in its making, and how it sits on a wide and a tall screen: x, y, size. */
const HOLD: Record<Step, { p: number; wide: [number, number, number]; tall: [number, number, number] }> = {
  seal: { p: 0.672, wide: [0.21, -0.01, 1.16], tall: [0, 0.2, 0.68] },
  words: { p: 0.02, wide: [0.19, -0.16, 1.5], tall: [0, 0.155, 0.57] },
  address: { p: 0.872, wide: [0.21, 0, 1.16], tall: [0, 0.2, 0.7] },
  check: { p: 0.872, wide: [0.21, 0, 1.16], tall: [0, 0.2, 0.7] },
};
let step: Step = 'seal';
let p = 0.3;
const seat = { x: 0, y: 0, size: 0 };
const stage = createStage({ houses: [], sky }, 'S', draw);
const turn = createTurn((el) => !el.closest('.panel, .top, .skip'), () => stage?.kick());

function draw(m: Moment): void {
  m.go(m.view.sky, 3);
  const hold = HOLD[step];
  // making goes at the pace of a hand; going back is quicker
  const pace = p < hold.p ? (p < 0.33 && step !== 'seal' ? 0.34 : 0.22) : 0.55;
  const far = hold.p - p;
  p = m.still ? hold.p : p + Math.sign(far) * Math.min(Math.abs(far), m.dt * pace);
  const [x, y, size] = m.view.narrow ? hold.tall : hold.wide;
  const fit = Math.min(size, (2.5 * m.view.aspect * (m.view.narrow ? 0.79 : 0.43)) / 1.72 * (step === 'words' ? 1.5 : 1));
  const k = m.still || !seat.size ? 1 : 1 - Math.exp(-m.dt * 3.4);
  seat.x += (x - seat.x) * k;
  seat.y += (y - seat.y) * k;
  seat.size += (fit - seat.size) * k;
  m.world.make({ p, x: seat.x, y: seat.y + (m.view.narrow ? window.scrollY / m.vh : 0), size: seat.size, yaw: turn.step(m.dt, m.still) });
}

const shown = (): string => {
  if (letter.kind === 'note') return letter.note.trim() || 'Your words\nwill appear here\nas you write them.';
  const link = tidyLink(letter.link);
  return `Opens\n${link ? new URL(link).hostname.replace(/^www\./, '') : 'your own page'}`;
};
let queued = false;
/** Repaints the letter once, however many keys were pressed since the last picture. */
const dress = (): void => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const empty = !Object.values(letter.to).some(Boolean);
    stage?.world.dress({ initial: letter.initials, wax: letter.wax, note: shown(), to: empty ? { ...letter.to, name: 'Their name', line1: 'and address' } : letter.to });
    stage?.kick();
  });
};

// ---- the questions -----------------------------------------------------------------------------------------------------

function blob(id: WaxId, seed: number): string {
  const w = waxOf(id);
  const radii = sealOutline(seed, 96, 0.6);
  const ring = (r: number): string =>
    Array.from({ length: 72 }, (_, i) => {
      const a = (i / 72) * Math.PI * 2;
      const d = r * sampleClosed(radii, a);
      return `${i ? 'L' : 'M'}${(50 + Math.cos(a) * d).toFixed(1)} ${(50 + Math.sin(a) * d).toFixed(1)}`;
    }).join('') + 'Z';
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><path class="halo" d="${ring(49)}"/><path d="${ring(42)}" fill="${w.shade}" transform="translate(1.5 2.5)"/><path d="${ring(42)}" fill="${w.base}"/><circle cx="50" cy="50" r="28" fill="none" stroke="${w.shade}" stroke-width="3" opacity=".55"/><path d="M21 38a32 32 0 0 1 21-20" fill="none" stroke="${w.shine}" stroke-width="4" stroke-linecap="round" opacity=".7"/><text x="50" y="51" fill="${w.mark}"></text></svg>`;
}
$('.wax-row').innerHTML = waxes
  .map((w, i) => `<label class="wax"><input type="radio" name="wax" value="${w.id}" />${blob(w.id, 5 + i * 4)}<span>${w.label}</span></label>`)
  .join('');
field('state').append(...states.map(([code, name]) => new Option(name, code)));

/** Puts the saved letter into the form, and what follows from it on the page. */
function fill(): void {
  field('wax').value = letter.wax;
  field('initials').value = letter.initials;
  field('kind').value = letter.kind;
  field('note').value = letter.note;
  field('link').value = letter.link;
  for (const [k, v] of Object.entries(letter.to)) field(k).value = v;
}
function reflect(): void {
  document.querySelectorAll('.wax text').forEach((t) => (t.textContent = letter.initials || 'S'));
  document.querySelectorAll<HTMLElement>('[data-kind]').forEach((el) => (el.hidden = el.dataset.kind !== letter.kind));
  const left = NOTE_MAX - letter.note.trim().length;
  $('#note-left').textContent = left < 0 ? `${-left} characters too long.` : left <= 200 ? `${left} characters left.` : '';
  const sum = (name: string, text: string): void => {
    $(`[data-sum="${name}"]`).textContent = text;
  };
  const { to } = letter;
  sum('seal', `${waxOf(letter.wax).label}, ${letter.initials}`);
  sum('kind', letter.kind === 'note' ? 'Note' : 'Link');
  sum('words', letter.kind === 'note' ? letter.note.trim().replace(/\s+/g, ' ') : tidyLink(letter.link));
  sum('to', [to.name, [to.line1, to.line2].filter(Boolean).join(', '), `${to.city}, ${to.state} ${to.zip}`].join('\n'));
}

function complain(name: Field, message: string | undefined): void {
  const el = form.elements.namedItem(name);
  if (!(el instanceof HTMLElement)) return;
  const box = el.closest('.field');
  const id = `${name}-wrong`;
  box?.querySelector('.wrong')?.remove();
  el.toggleAttribute('aria-invalid', false);
  const hints = (el.getAttribute('aria-describedby') ?? '').split(' ').filter((h) => h && h !== id);
  if (message && box) {
    el.setAttribute('aria-invalid', 'true');
    const p = document.createElement('p');
    p.className = 'wrong';
    p.id = id;
    p.textContent = message;
    el.after(p);
    hints.unshift(id);
  }
  if (hints.length) el.setAttribute('aria-describedby', hints.join(' '));
  else el.removeAttribute('aria-describedby');
}

/** Says what is missing from one question, and goes to the first gap. */
function ready(which: Step): boolean {
  const { problems } = checkOrder(letter);
  const wrong = FIELDS[which].filter((f) => problems[f]);
  FIELDS[which].forEach((f) => complain(f, problems[f]));
  if (wrong.length && which === step) field(wrong[0]).focus();
  return wrong.length === 0;
}

function show(next: Step, focus = true): void {
  if (next === step && !$<HTMLElement>(`[data-step="${next}"]`).hidden) return;
  step = next;
  reached = Math.max(reached, STEPS.indexOf(next));
  save();
  reflect();
  turn.home();
  document.querySelectorAll<HTMLElement>('[data-step]').forEach((s) => (s.hidden = s.dataset.step !== next));
  document.querySelectorAll<HTMLButtonElement>('.steps button').forEach((b, i) => {
    b.disabled = i > reached;
    if (b.dataset.go === next) b.setAttribute('aria-current', 'step');
    else b.removeAttribute('aria-current');
  });
  window.scrollTo({ top: 0 });
  if (focus) $<HTMLElement>(`[data-step="${next}"] h1`).focus({ preventScroll: true });
  stage?.kick();
}

/** The address bar follows the questions, so the browser's own Back button works. */
function open(next: Step): void {
  if (location.hash !== `#${next}`) history.pushState(null, '', `#${next}`);
  show(next);
}
const asked = (): Step => {
  const want = STEPS.find((s) => `#${s}` === location.hash) ?? 'seal';
  return STEPS.indexOf(want) <= reached ? want : STEPS[reached];
};
window.addEventListener('popstate', () => show(asked()));

document.querySelectorAll<HTMLButtonElement>('[data-go]').forEach((b) => b.addEventListener('click', () => open(b.dataset.go as Step)));
$('#flip').addEventListener('click', () => turn.flip());

form.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  const name = el.name as Field;
  if (name === 'initials') {
    if ((e as InputEvent).isComposing) return;
    letter.initials = tidyInitials(el.value);
    el.value = letter.initials;
  } else if (name === 'wax') {
    letter.wax = el.value as WaxId;
    // a new colour is poured and pressed again
    p = 0.345;
  } else if (name === 'kind') letter.kind = el.value as LetterOrder['kind'];
  else if (name === 'note' || name === 'link') letter[name] = el.value;
  else if (name in letter.to) letter.to = { ...letter.to, [name]: el.value };
  if (el.getAttribute('aria-invalid') === 'true' && !checkOrder(letter).problems[name]) complain(name, undefined);
  save();
  reflect();
  dress();
});

form.addEventListener('submit', (e) => {
  e.preventDefault();
  if (step === 'check') {
    void pay();
    return;
  }
  if (ready(step)) open(STEPS[STEPS.indexOf(step) + 1]);
});

// ---- paying -----------------------------------------------------------------------------------------------------------------

const payButton = $<HTMLButtonElement>('#pay');
const trouble = $<HTMLElement>('#trouble');

async function pay(): Promise<void> {
  const gap = STEPS.find((s) => !ready(s));
  if (gap) {
    open(gap);
    ready(gap);
    return;
  }
  if (payButton.getAttribute('aria-busy') === 'true') return;
  payButton.setAttribute('aria-busy', 'true');
  trouble.textContent = '';
  try {
    const res = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(checkOrder(letter).order) });
    const got = (await res.json()) as { url?: string; error?: string };
    if (got.url) {
      location.assign(got.url);
      return;
    }
    trouble.textContent = got.error ?? 'The payment page did not open. Try again in a minute.';
  } catch {
    trouble.textContent = 'We could not reach the payment page. Your letter is still here, so try again in a minute.';
  }
  payButton.removeAttribute('aria-busy');
}
// coming back from the payment page with the browser's Back button finds the button ready again
window.addEventListener('pageshow', () => payButton.removeAttribute('aria-busy'));

void (async () => {
  const note = $<HTMLElement>('#shop-note');
  try {
    const shop = (await (await fetch('/api/shop')).json()) as { open: boolean; practice: boolean; priceCents: number };
    document.querySelectorAll('[data-price]').forEach((el) => (el.textContent = money(shop.priceCents)));
    if (!shop.open) throw new Error('closed');
    note.textContent = shop.practice ? 'Practice mode: no money moves.' : '';
    note.hidden = !shop.practice;
  } catch {
    $<HTMLElement>('#soon').hidden = false;
    note.textContent = 'Ordering isn’t open yet, so nothing can be paid for or sent.';
    note.hidden = false;
    payButton.disabled = true;
  }
})();

fill();
reflect();
dress();
if (new URLSearchParams(location.search).has('back')) {
  history.replaceState(null, '', `${location.pathname}#check`);
}
document.querySelectorAll<HTMLElement>('[data-step]').forEach((s) => (s.hidden = true));
show(asked(), false);
