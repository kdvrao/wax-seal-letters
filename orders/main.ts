import './style.css';
import '@fontsource/gilda-display/400.css';
import '@fontsource/hanken-grotesk/400.css';
import '@fontsource/hanken-grotesk/500.css';
import { money, POST_WITHIN_DAYS, waxOf, type OwnerOrder, type Status } from '../src/shared/order';

const $ = <T extends HTMLElement>(q: string): T => document.querySelector(q) as T;
const DAY = 86_400_000;
let orders: OwnerOrder[] = [];
let tab: Status = 'paid';

async function ask<T>(path: string, data?: unknown): Promise<T> {
  const res = await fetch(`/api/owner/${path}`, data === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const got = (await res.json()) as T & { error?: string };
  if (res.status === 401 && path !== 'sign-in') door();
  if (!res.ok) throw new Error(got.error ?? 'That did not work.');
  return got;
}

/** Builds elements with text only, so nothing a customer types can ever run as code here. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: Array<Node | string>): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids);
  return e;
}
const day = (ms: number): string => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const chipOf = (o: OwnerOrder): string => `${location.origin}/l/${o.code}`;
const addressOf = (o: OwnerOrder): string => [o.to.name, o.to.line1, o.to.line2, `${o.to.city}, ${o.to.state} ${o.to.zip}`].filter(Boolean).join('\n');

function press(label: string, act: () => void, cls = 'quiet'): HTMLButtonElement {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', act);
  return b;
}
const copy = (label: string, text: string): HTMLButtonElement => {
  const b = press(label, () => {
    navigator.clipboard.writeText(text).then(
      () => {
        b.textContent = 'Copied';
        setTimeout(() => (b.textContent = label), 1500);
      },
      () => ($('#said').textContent = 'Copying was blocked. Select the text instead.'),
    );
  });
  return b;
};

async function act(o: OwnerOrder, name: string): Promise<void> {
  $('#said').textContent = '';
  try {
    const next = await ask<OwnerOrder>(`orders/${o.id}`, { act: name });
    orders = orders.map((x) => (x.id === o.id ? next : x));
    if (name !== 'erase') $('#said').textContent = `${o.to.name}: ${{ make: 'moved to Making.', post: 'marked as posted.', back: 'moved back.', refund: 'refunded, and the words are deleted.' }[name] ?? ''}`;
    draw();
  } catch (e) {
    $('#said').textContent = (e as Error).message;
  }
}

const sure = $<HTMLDialogElement>('#sure');
let go: () => void = () => undefined;
function confirmFirst(title: string, text: string, button: string, then: () => void): void {
  $('#sure-title').textContent = title;
  $('#sure-text').textContent = text;
  $('#yes').textContent = button;
  go = then;
  sure.showModal();
}
$('#yes').addEventListener('click', () => {
  sure.close();
  go();
});
$('#no').addEventListener('click', () => sure.close());

function printCard(o: OwnerOrder): void {
  const short = chipOf(o).replace(/^https?:\/\//, '');
  $('#card').replaceChildren(
    el('h2', '', 'Tap the seal'),
    el('p', '', 'Hold your phone to the wax. Your letter is inside.'),
    ...(o.kind === 'note' ? [el('p', 'small', 'The three words that open it'), el('p', 'pass', o.password)] : []),
    el('p', 'small', `No luck? Go to ${short}`),
  );
  void document.fonts.ready.then(() => window.print());
}

function sheet(o: OwnerOrder): HTMLElement {
  const w = waxOf(o.wax);
  const blob = el('div', 'blob', o.initials);
  blob.style.background = w.base;
  blob.style.color = w.mark;
  const due = (o.paidAt ?? 0) + POST_WITHIN_DAYS * DAY;
  const when = el('p', '', o.status === 'posted' && o.postedAt ? `Posted ${day(o.postedAt)}` : o.status === 'refunded' ? 'Refunded' : `Post by ${day(due)}`);
  if (['paid', 'making'].includes(o.status) && due - Date.now() < 2 * DAY) when.className = 'late';

  const words = o.erased ? el('p', '', 'The words have been deleted.') : el('p', 'words', o.kind === 'note' ? o.note : o.link);
  const address = el('address', '', addressOf(o));
  const live = o.status !== 'refunded' && !o.erased;
  const acts = el('div', 'acts');
  if (o.status === 'paid') acts.append(press('Start making', () => void act(o, 'make'), 'btn'));
  if (o.status === 'making') acts.append(press('Mark as posted', () => void act(o, 'post'), 'btn'));
  if (live) acts.append(press('Print the card', () => printCard(o)));
  if (o.status === 'making' && live) {
    const test = el('a', 'quiet', 'Open the letter');
    test.href = chipOf(o);
    test.target = '_blank';
    test.rel = 'noopener';
    acts.append(test);
  }
  if (o.status === 'making' || o.status === 'posted') acts.append(press('Move back a step', () => void act(o, 'back')));
  if (o.status === 'paid' || o.status === 'making')
    acts.append(press('Refuse and refund', () => confirmFirst(`Refund ${money(o.priceCents)}?`, `${o.buyerName || 'The buyer'} gets all of it back, and the words are deleted. This can’t be undone.`, 'Refund it', () => void act(o, 'refund'))));
  if (o.status === 'posted' && !o.erased)
    acts.append(press('Delete the words', () => confirmFirst('Delete these words?', `The seal on ${o.to.name}’s letter will stop working. Only do this if the sender asked. This can’t be undone.`, 'Delete them', () => void act(o, 'erase'))));

  return el(
    'article',
    'order',
    el('section', '', blob, el('p', '', w.label), when),
    el('section', '', el('h3', '', o.kind === 'note' ? 'The note' : 'The link'), words, el('h3', '', 'From'), el('p', '', [o.buyerName, o.buyerEmail].filter(Boolean).join(', '))),
    el(
      'section',
      '',
      el('h3', '', 'Envelope'),
      address,
      el('p', '', copy('Copy the address', addressOf(o))),
      ...(live
        ? [
            el('h3', '', 'Put this on the chip'),
            el('p', 'chip', chipOf(o)),
            el('p', '', copy('Copy for the chip', chipOf(o))),
            ...(o.kind === 'note' ? [el('h3', '', 'Password for the card'), el('p', 'chip', o.password)] : []),
          ]
        : []),
    ),
    acts,
  );
}

function draw(): void {
  const labels: Record<string, string> = { paid: 'To make', making: 'Making', posted: 'Posted', refunded: 'Refunded' };
  document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => {
    const key = b.dataset.tab as Status;
    const n = orders.filter((o) => o.status === key).length;
    b.textContent = n ? `${labels[key]} (${n})` : labels[key];
    b.setAttribute('aria-pressed', String(key === tab));
  });
  const some = orders.filter((o) => o.status === tab);
  // the letter that is due first comes first
  if (tab === 'paid' || tab === 'making') some.sort((a, b) => (a.paidAt ?? 0) - (b.paidAt ?? 0));
  const empty: Record<string, string> = { paid: 'Nothing to make right now. New orders appear here once they are paid.', making: 'Nothing on the desk.', posted: 'Nothing posted yet.', refunded: 'No refunds.' };
  $('#list').replaceChildren(...(some.length ? some.map(sheet) : [el('p', 'none', empty[tab])]));
}
document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) =>
  b.addEventListener('click', () => {
    tab = b.dataset.tab as Status;
    $('#said').textContent = '';
    draw();
  }),
);

function door(): void {
  $('#desk').hidden = true;
  $('#out').hidden = true;
  $('#in').hidden = false;
}
async function load(): Promise<void> {
  const got = await ask<{ orders: OwnerOrder[]; practice: boolean }>('orders');
  orders = got.orders;
  $('#practice').hidden = !got.practice;
  $('#in').hidden = true;
  $('#desk').hidden = false;
  $('#out').hidden = false;
  draw();
}
$('#in').addEventListener('submit', async (e) => {
  e.preventDefault();
  const field = $<HTMLInputElement>('#password');
  $('#in-said').textContent = '';
  try {
    await ask('sign-in', { password: field.value });
    field.value = '';
    await load();
  } catch (err) {
    $('#in-said').textContent = (err as Error).message;
  }
});
$('#out').addEventListener('click', async () => {
  await ask('sign-out', {}).catch(() => undefined);
  orders = [];
  $('#list').replaceChildren();
  door();
});
// new orders show up when the owner comes back to the page
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !$('#desk').hidden && !sure.open) void load().catch(() => undefined);
});
load().catch(() => door());
