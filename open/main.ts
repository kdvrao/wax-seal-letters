import './style.css';
import sky from '../looks/street/art/sky.webp';
import { letterStyle } from '../looks/street/letterStyle';
import { createStage, type Moment } from '../looks/street/stage';
import { createLetter, disposeOnPageHide, mergeStyle } from '../src/shared/letter';
import { asLetter } from '../src/shared/letter/asLetter';
import { prefersReducedMotion } from '../src/shared/motion';
import { waxOf, type WaxId } from '../src/shared/order';

const $ = <T extends Element>(q: string): T => document.querySelector(q) as T;
const root = document.documentElement;
const code = location.pathname.split('/').filter(Boolean).at(-1) ?? '';
const api = `/api/letters/${encodeURIComponent(code)}`;

// ---- the sealed letter, waiting -----------------------------------------------------------------------------------

let there = false;
let opening = false;
let rise = 0;
let gone = false;
let arrive: () => void = () => undefined;
const stage = createStage({ houses: [], sky }, 'S', (m: Moment) => {
  m.go(m.view.sky, 3);
  if (!there || gone) {
    m.world.make(null);
    return;
  }
  if (opening) rise = m.still ? 1 : Math.min(1, rise + m.dt / 2.7);
  const size = Math.min(0.92, (2.5 * m.view.aspect * 0.8) / 1.72);
  m.world.make({ p: 0.672, x: 0, y: m.view.narrow ? 0.04 : -0.02, size, rise });
  if (rise >= 1) arrive();
});

// ---- opening it --------------------------------------------------------------------------------------------------------

const gate = $<HTMLElement>('#gate');
const said = $<HTMLElement>('#said');
const input = $<HTMLInputElement>('#password');
const button = $<HTMLButtonElement>('#gate .btn');
let look: { wax: WaxId; initials: string } = { wax: 'red', initials: 'S' };

async function unfold(got: { note: string; toName: string }): Promise<void> {
  const letter = asLetter(got.note, got.toName, look.initials);
  stage?.world.dress({ note: got.note });
  gate.classList.add('gone');
  if (stage && !root.classList.contains('no-street')) {
    const risen = new Promise<void>((done) => (arrive = done));
    opening = true;
    stage.kick();
    await Promise.race([risen, new Promise((done) => setTimeout(done, prefersReducedMotion() ? 300 : 4500))]);
  }
  gate.hidden = true;
  root.classList.remove('sealed');
  $('.paper').textContent = got.note;
  $<HTMLElement>('#read').hidden = false;
  const handle = createLetter({
    container: $<HTMLElement>('.host'),
    style: mergeStyle(letterStyle, { seal: { color: waxOf(look.wax).base, emblem: { kind: 'initials', text: look.initials } } }),
    note: letter,
    ariaLabel: 'Your letter. Use the arrow keys to turn it. The words are also written out below.',
    flipLabel: 'Turn it over',
  });
  disposeOnPageHide(handle);
  $('#flip').addEventListener('click', () => handle.flip());
  await handle.ready;
  gone = true;
  stage?.kick();
  $<HTMLElement>('#read h1').focus({ preventScroll: true });
}

$('#gate form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (button.getAttribute('aria-busy') === 'true') return;
  if (!input.value.trim()) {
    said.textContent = 'Type the three words printed on the card.';
    input.focus();
    return;
  }
  button.setAttribute('aria-busy', 'true');
  said.textContent = '';
  try {
    const res = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: input.value }) });
    const got = (await res.json()) as { note?: string; toName?: string; error?: string };
    if (got.note !== undefined) {
      input.blur();
      await unfold({ note: got.note, toName: got.toName ?? '' });
      return;
    }
    said.textContent = got.error ?? 'That did not work. Try again.';
    input.select();
  } catch {
    said.textContent = 'Your phone seems to be offline. Check the connection and try again.';
  }
  button.removeAttribute('aria-busy');
});

const plain = $<HTMLButtonElement>('#plain');
plain.addEventListener('click', () => {
  const on = $('.paper').classList.toggle('plain');
  plain.setAttribute('aria-pressed', String(on));
  plain.textContent = on ? 'Show the handwriting' : 'Show it in plain type';
});

root.classList.add('sealed');
void (async () => {
  try {
    const res = await fetch(api);
    if (!res.ok) throw new Error(String(res.status));
    look = (await res.json()) as typeof look;
    stage?.world.dress({ initial: look.initials, wax: look.wax });
    there = true;
    gate.hidden = false;
  } catch {
    $<HTMLElement>('#none').hidden = false;
  }
  stage?.kick();
})();
