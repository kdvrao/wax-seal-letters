import './style.css';
import { art } from '../looks/street/art';
import { createStage, type Moment } from '../looks/street/stage';
import { prefersReducedMotion } from '../src/shared/motion';
import { POST_WITHIN_DAYS, type Progress, type Status } from '../src/shared/order';

const $ = <T extends HTMLElement>(q: string): T => document.querySelector(q) as T;
const root = document.documentElement;
const track = new URLSearchParams(location.search).get('t') ?? '';
const api = `/api/orders/${encodeURIComponent(track)}`;

// ---- she carries it off -------------------------------------------------------------------------------------------------

/** Seconds since the letter was handed over, or -1 when there is nothing to hand over. */
let leaving = -1;
const HANG = 1.5;
const FALL = 3.4;
const ease = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
/** The street sits lower here than at home, to leave the sky to the words. */
const low = (m: Moment): Moment['view']['end'] => ({ ...m.view.end, y: m.view.end.y + (m.view.narrow ? 0.8 : 0.52) });
const stage = createStage(art, 'S', (m: Moment) => {
  if (leaving < 0) {
    m.go(low(m), m.world.pose.moon > 0.5 ? 6 : 40);
    m.world.make(null);
    return;
  }
  leaving += m.dt;
  const t = ease((leaving - HANG) / FALL);
  const { sky, narrow, aspect } = m.view;
  const end = low(m);
  for (const k of Object.keys(sky) as Array<keyof typeof sky>) m.world.pose[k] = sky[k] + (end[k] - sky[k]) * t;
  // the letter shrinks towards her hand as the street comes up to meet it
  const near = ease((leaving - HANG - 0.5) / (FALL - 0.7));
  const hand = m.world.hand();
  const size = Math.min(1.05, (2.5 * aspect * (narrow ? 0.8 : 0.42)) / 1.72);
  const small = size * (1 - near) + 0.03 * near;
  m.world.make(near >= 1 ? null : { p: 0.872, x: hand.x * near, y: (narrow ? 0.02 : 0) * (1 - near) + hand.y * near, size: small });
  if (leaving > HANG + FALL * 0.62) root.classList.remove('leaving');
  if (leaving > HANG + FALL) leaving = -1;
});

// ---- where the letter is -----------------------------------------------------------------------------------------------------

const day = (ms: number): string => new Date(ms).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const show = (id: string, on: boolean): void => {
  $(`#${id}`).hidden = !on;
};
let now: Progress | null = null;

function tell(p: Progress): void {
  const first = p.toName.split(' ')[0];
  const by = p.paidAt ? day(p.paidAt + POST_WITHIN_DAYS * 86_400_000) : '';
  const say: Record<Status, [string, string]> = {
    awaiting: ['Waiting for the payment', 'This page updates by itself. If you left the payment page, you can go back and pay.'],
    paid: ['We have your letter', `Next we seal it by hand. We’ll post it to ${first} by ${by}.`],
    making: ['We’re making your letter', `The wax is on. We’ll post it to ${first} by ${by}.`],
    posted: ['Your letter is on its way', `We posted it to ${first} on ${p.postedAt ? day(p.postedAt) : 'its way'}.`],
    refunded: ['This letter was cancelled', p.practice ? 'This was a practice order, so there is no money to return.' : 'Your money is on its way back to your card. Your bank may take a few days to show it.'],
  };
  [$('#title').textContent, $('#line').textContent] = say[p.status];
  const live = ['paid', 'making', 'posted'].includes(p.status);
  show('way', live);
  document.querySelectorAll<HTMLElement>('.way li').forEach((li) => {
    if (li.dataset.at === p.status) li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
  });
  show('copy', live);
  show('show', live && !!p.password);
  show('cancel', p.status === 'paid');
  show('again', p.status === 'awaiting' || p.status === 'refunded');
  $('#again').textContent = p.status === 'refunded' ? 'Make another letter' : 'Go back to your letter';
  $('#note').textContent = live ? `Keep this link. It’s the only way back to this page.${p.practice ? ' This is a practice order, so no money moved.' : ''}` : '';
  show('note', live);
}

function lost(title: string, line: string): void {
  $('#title').textContent = title;
  $('#line').textContent = line;
  root.classList.remove('leaving');
}

async function look(): Promise<void> {
  const res = await fetch(api);
  const got = (await res.json()) as Progress & { error?: string };
  if (!res.ok) throw new Error(got.error ?? 'missing');
  const was = now?.status;
  now = got;
  tell(got);
  // the first time a paid letter is seen, it is carried off; its draft has done its job
  let seen = true;
  try {
    seen = !!sessionStorage.getItem(`sent-${track}`);
    if (got.status === 'paid' && !seen) {
      sessionStorage.setItem(`sent-${track}`, '1');
      sessionStorage.removeItem('letter');
      sessionStorage.removeItem('seal');
    }
  } catch {
    // a private window may keep nothing; then the short scene is left out
  }
  if (got.status === 'paid' && !seen && stage && !prefersReducedMotion() && !root.classList.contains('no-street')) {
    stage.world.dress({ initial: got.initials, wax: got.wax, to: { name: got.toName, line1: '', line2: '', city: '', state: '', zip: '' } });
    root.classList.add('leaving');
    await stage.world.ready;
    leaving = 0;
    // words must never depend on the picture finishing
    setTimeout(() => root.classList.remove('leaving'), 7000);
  }
  if (got.status === 'awaiting') setTimeout(() => void look().catch(() => undefined), was === 'awaiting' ? 4000 : 1500);
  stage?.kick();
}

// ---- what the sender can do ------------------------------------------------------------------------------------------------------

const said = $('#said');
$('#copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    said.textContent = 'Link copied.';
  } catch {
    said.textContent = 'Copy the address from the top of your browser.';
  }
});
$('#show').addEventListener('click', () => {
  if (now) said.textContent = `The card says: ${now.password}`;
});
const sure = $<HTMLDialogElement>('#sure');
$('#cancel').addEventListener('click', () => sure.showModal());
$('#no').addEventListener('click', () => sure.close());
$('#yes').addEventListener('click', async () => {
  sure.close();
  said.textContent = 'Cancelling…';
  try {
    const res = await fetch(`${api}/cancel`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const got = (await res.json()) as Progress & { error?: string };
    if (!res.ok) said.textContent = got.error ?? 'That did not work. Try again in a minute.';
    else {
      said.textContent = '';
      now = got;
      tell(got);
    }
  } catch {
    said.textContent = 'We could not be reached, so nothing has changed. Try again in a minute.';
  }
});

look().catch((e: Error) => {
  if (/find/.test(e.message)) lost('We couldn’t find that letter', 'Check that the whole link was copied.');
  else lost('This page didn’t load', 'Your letter is safe. Try again in a minute.');
});
