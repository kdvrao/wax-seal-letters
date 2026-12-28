import { checkOrder, PRICE_CENTS, type Address, type OwnerOrder, type Progress, type Status, type WaxId } from '../src/shared/order.ts';
import { practicePage } from './practice.ts';
import { createSession, hmac, readSession, refund, same, trusted, type Session } from './stripe.ts';
import { newPassword, plainPassword } from './words.ts';

// ---- what Cloudflare hands us ------------------------------------------------------------------------------

interface Statement {
  bind(...values: unknown[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface Database {
  prepare(sql: string): Statement;
}
export interface Env {
  DB: Database;
  ASSETS: { fetch(r: Request): Promise<Response> };
  /** Set only on this computer: takes pretend payments while there is no Stripe key. */
  PRACTICE?: string;
  STRIPE_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  OWNER_PASSWORD?: string;
  SESSION_SECRET?: string;
  EMAIL?: { send(m: { to: string; from: string; subject: string; text: string }): Promise<unknown> };
  OWNER_EMAIL?: string;
  FROM_EMAIL?: string;
}

interface Row {
  id: string;
  track: string;
  code: string;
  status: Status;
  wax: WaxId;
  initials: string;
  kind: 'note' | 'link';
  note: string;
  link: string;
  password: string;
  address: string;
  price_cents: number;
  buyer_name: string;
  buyer_email: string;
  session: string;
  payment: string;
  created_at: number;
  paid_at: number | null;
  posted_at: number | null;
  erased: number;
}

const MINUTE = 60_000;
const DAY = 1440 * MINUTE;
const SIGNED_IN = 14 * DAY;

class Stop extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

const json = (data: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', ...headers },
  });

/** Letters and digits that cannot be mistaken for each other on a printed card. */
function randomCode(length: number): string {
  const set = 'abcdefghjkmnpqrstuvwxyz234567892';
  return [...crypto.getRandomValues(new Uint8Array(length))].map((n) => set[n % 32]).join('');
}

const practising = (env: Env): boolean => !env.STRIPE_KEY && env.PRACTICE === '1';

async function body(req: Request): Promise<Record<string, unknown>> {
  if (!req.headers.get('content-type')?.includes('application/json')) throw new Stop(415, 'Send JSON.');
  const raw = await req.text();
  if (raw.length > 20_000) throw new Stop(413, 'That is too long.');
  try {
    const v: unknown = JSON.parse(raw);
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch {
    // answered below
  }
  throw new Stop(400, 'That could not be read.');
}

/** Counts a try and stops anyone who has had too many. Addresses are kept only as a one-way code. */
async function limit(env: Env, req: Request, what: string, max: number, span: number, perPerson = true): Promise<void> {
  const now = Date.now();
  const ip = perPerson ? (req.headers.get('cf-connecting-ip') ?? 'local') : 'all';
  const who = await hmac(env.SESSION_SECRET || 'local', `${what}|${ip}`);
  await env.DB.prepare('INSERT INTO tries (who, at) VALUES (?, ?)').bind(who, now).run();
  const seen = await env.DB.prepare('SELECT COUNT(*) AS n FROM tries WHERE who = ? AND at > ?').bind(who, now - span).first<{ n: number }>();
  if ((seen?.n ?? 0) > max) throw new Stop(429, `Too many tries. Wait ${span >= DAY ? 'until tomorrow' : `${Math.round(span / MINUTE)} minutes`} and try again.`);
}

const byTrack = (env: Env, track: string): Promise<Row | null> => env.DB.prepare('SELECT * FROM orders WHERE track = ?').bind(track).first<Row>();
const byCode = (env: Env, code: string): Promise<Row | null> =>
  env.DB.prepare("SELECT * FROM orders WHERE code = ? AND status IN ('making', 'posted') AND erased = 0").bind(code).first<Row>();

// ---- money -------------------------------------------------------------------------------------------------

async function markPaid(env: Env, id: string, origin: string, paid: { payment: string; name: string; email: string }): Promise<void> {
  const done = await env.DB.prepare("UPDATE orders SET status = 'paid', paid_at = ?, payment = ?, buyer_name = ?, buyer_email = ? WHERE id = ? AND status = 'awaiting'")
    .bind(Date.now(), paid.payment, paid.name, paid.email, id)
    .run();
  if (!done.meta.changes) return;
  // the notice says a letter is waiting, never what it says
  const text = `A new letter has been paid for.\n\nOpen your orders: ${origin}/orders/`;
  if (!env.EMAIL || !env.OWNER_EMAIL || !env.FROM_EMAIL) return;
  try {
    await env.EMAIL.send({ to: env.OWNER_EMAIL, from: env.FROM_EMAIL, subject: 'A new letter to make', text });
  } catch (e) {
    console.error('The new order email was not sent', (e as Error).message);
  }
}

async function settle(env: Env, s: Session, origin: string): Promise<void> {
  if (s.payment_status !== 'paid' || !s.client_reference_id) return;
  await markPaid(env, s.client_reference_id, origin, {
    payment: s.payment_intent ?? '',
    name: s.customer_details?.name ?? '',
    email: s.customer_details?.email ?? '',
  });
}

/** Gives the money back and removes the words. The order is claimed first, so it can only be refunded once. */
async function giveBack(env: Env, row: Row, from: readonly Status[]): Promise<void> {
  const claimed = await env.DB.prepare(`UPDATE orders SET status = 'refunded' WHERE id = ? AND status IN (${from.map(() => '?').join(',')})`)
    .bind(row.id, ...from)
    .run();
  if (!claimed.meta.changes) throw new Stop(409, 'This letter can no longer be cancelled here.');
  if (row.payment && env.STRIPE_KEY) {
    try {
      await refund(env.STRIPE_KEY, row.payment, row.id);
    } catch (e) {
      await env.DB.prepare('UPDATE orders SET status = ? WHERE id = ?').bind(row.status, row.id).run();
      console.error((e as Error).message);
      throw new Stop(502, 'The refund did not go through, so nothing has changed. Try again in a minute.');
    }
  }
  await erase(env, row.id);
}

const erase = (env: Env, id: string): Promise<unknown> => env.DB.prepare("UPDATE orders SET note = '', link = '', erased = 1 WHERE id = ?").bind(id).run();

// ---- the sender ---------------------------------------------------------------------------------------------

async function placeOrder(env: Env, req: Request, origin: string): Promise<Response> {
  const sent = await body(req);
  if (!env.STRIPE_KEY && !practising(env)) throw new Stop(503, 'Orders are not open yet.');
  const { order, problems } = checkOrder(sent);
  if (Object.keys(problems).length) throw new Stop(422, 'Something is missing.', { problems });
  await limit(env, req, 'order', 20, 60 * MINUTE);

  // letters nobody paid for do not stay
  const now = Date.now();
  await env.DB.prepare("DELETE FROM orders WHERE status = 'awaiting' AND created_at < ?").bind(now - 3 * DAY).run();
  await env.DB.prepare('DELETE FROM tries WHERE at < ?').bind(now - 2 * DAY).run();

  const id = crypto.randomUUID();
  const track = randomCode(24);
  await env.DB.prepare(
    'INSERT INTO orders (id, track, code, wax, initials, kind, note, link, password, address, price_cents, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(id, track, randomCode(8), order.wax, order.initials, order.kind, order.note, order.link, newPassword(), JSON.stringify(order.to), PRICE_CENTS, now)
    .run();

  if (!env.STRIPE_KEY) return json({ url: `/practice-pay?t=${track}` });
  try {
    const session = await createSession(env.STRIPE_KEY, {
      orderId: id,
      cents: PRICE_CENTS,
      progress: `${origin}/progress/?t=${track}`,
      back: `${origin}/start/?back=1`,
    });
    if (!session.url) throw new Error('Stripe gave no payment page');
    await env.DB.prepare('UPDATE orders SET session = ? WHERE id = ?').bind(session.id, id).run();
    return json({ url: session.url });
  } catch (e) {
    console.error((e as Error).message);
    throw new Stop(502, 'The payment page did not open. Nothing was charged. Try again in a minute.');
  }
}

async function progress(env: Env, track: string, origin: string): Promise<Response> {
  let row = await byTrack(env, track);
  if (!row) throw new Stop(404, 'We could not find that letter.');
  // Stripe tells us about a payment separately; if the sender gets here first, ask
  if (row.status === 'awaiting' && row.session && env.STRIPE_KEY) {
    try {
      await settle(env, await readSession(env.STRIPE_KEY, row.session), origin);
      row = (await byTrack(env, track)) ?? row;
    } catch (e) {
      console.error((e as Error).message);
    }
  }
  const seen: Progress = {
    status: row.status,
    wax: row.wax,
    initials: row.initials,
    kind: row.kind,
    toName: (JSON.parse(row.address) as Address).name,
    password: row.kind === 'note' && !['awaiting', 'refunded'].includes(row.status) ? row.password : '',
    paidAt: row.paid_at,
    postedAt: row.posted_at,
    practice: practising(env) || !!env.STRIPE_KEY?.startsWith('sk_test_'),
  };
  return json(seen);
}

// ---- the person it was sent to --------------------------------------------------------------------------------

async function openLetter(env: Env, req: Request, code: string): Promise<Response> {
  const row = await byCode(env, code);
  if (!row || row.kind !== 'note') throw new Stop(404, 'There is no letter here.');
  if (req.method === 'GET') return json({ wax: row.wax, initials: row.initials });
  const typed = plainPassword(String((await body(req)).password ?? ''));
  await limit(env, req, `open|${row.id}`, 12, 15 * MINUTE);
  await limit(env, req, `open|${row.id}`, 300, DAY, false);
  if (!(await same(typed, row.password))) throw new Stop(401, 'Those words don’t match the card.');
  return json({ note: row.note, toName: (JSON.parse(row.address) as Address).name });
}

/** Where every chip points: straight on to the sender's own page, or to the locked letter. */
async function tapped(env: Env, req: Request, url: URL, code: string): Promise<Response> {
  const row = await byCode(env, code);
  if (row?.kind === 'link') return new Response(null, { status: 302, headers: { Location: row.link, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  const page = await env.ASSETS.fetch(new Request(new URL('/open/', url), { headers: req.headers }));
  const headers = new Headers(page.headers);
  headers.set('Cache-Control', 'no-store');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('X-Robots-Tag', 'noindex');
  headers.delete('ETag');
  return new Response(page.body, { status: page.status, headers });
}

// ---- the owner --------------------------------------------------------------------------------------------------

async function signedIn(env: Env, req: Request): Promise<boolean> {
  const cookie = /(?:^|;\s*)desk=([^;]+)/.exec(req.headers.get('cookie') ?? '')?.[1] ?? '';
  const [until, mark] = cookie.split('.');
  if (!env.SESSION_SECRET || !env.OWNER_PASSWORD || !(Number(until) > Date.now())) return false;
  // changing the password signs every browser out
  return same(mark ?? '', await hmac(env.SESSION_SECRET, `${until}|${env.OWNER_PASSWORD}`));
}

async function signIn(env: Env, req: Request, url: URL): Promise<Response> {
  const typed = String((await body(req)).password ?? '');
  if (!env.OWNER_PASSWORD || !env.SESSION_SECRET) throw new Stop(503, 'The owner password has not been set yet.');
  await limit(env, req, 'owner', 10, 15 * MINUTE);
  if (!(await same(typed, env.OWNER_PASSWORD))) throw new Stop(401, 'That password is not right.');
  const until = Date.now() + SIGNED_IN;
  const mark = await hmac(env.SESSION_SECRET, `${until}|${env.OWNER_PASSWORD}`);
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return json({ ok: true }, 200, { 'Set-Cookie': `desk=${until}.${mark}; Path=/api/owner; HttpOnly; SameSite=Strict; Max-Age=${SIGNED_IN / 1000}${secure}` });
}

const forOwner = (r: Row): OwnerOrder => ({
  id: r.id,
  code: r.code,
  status: r.status,
  wax: r.wax,
  initials: r.initials,
  kind: r.kind,
  note: r.note,
  link: r.link,
  password: r.password,
  to: JSON.parse(r.address) as Address,
  buyerName: r.buyer_name,
  buyerEmail: r.buyer_email,
  priceCents: r.price_cents,
  paidAt: r.paid_at,
  postedAt: r.posted_at,
  erased: r.erased === 1,
});

async function owner(env: Env, req: Request, url: URL, path: string[]): Promise<Response> {
  if (path[0] === 'sign-in' && req.method === 'POST') return signIn(env, req, url);
  if (path[0] === 'sign-out' && req.method === 'POST') return json({ ok: true }, 200, { 'Set-Cookie': 'desk=; Path=/api/owner; HttpOnly; SameSite=Strict; Max-Age=0' });
  if (!(await signedIn(env, req))) throw new Stop(401, 'Sign in first.');

  if (path[0] === 'orders' && !path[1] && req.method === 'GET') {
    const { results } = await env.DB.prepare("SELECT * FROM orders WHERE status != 'awaiting' ORDER BY paid_at DESC LIMIT 500").all<Row>();
    return json({ orders: results.map(forOwner), practice: practising(env) || !!env.STRIPE_KEY?.startsWith('sk_test_') });
  }
  if (path[0] === 'orders' && path[1] && req.method === 'POST') {
    const row = await env.DB.prepare("SELECT * FROM orders WHERE id = ? AND status != 'awaiting'").bind(path[1]).first<Row>();
    if (!row) throw new Stop(404, 'That order is gone.');
    const act = String((await body(req)).act ?? '');
    const move = async (from: Status, to: Status, posted: number | null): Promise<void> => {
      const done = await env.DB.prepare('UPDATE orders SET status = ?, posted_at = ? WHERE id = ? AND status = ?').bind(to, posted, row.id, from).run();
      if (!done.meta.changes) throw new Stop(409, 'This order has changed since you opened it. Reload the page.');
    };
    if (act === 'make') await move('paid', 'making', null);
    else if (act === 'post') await move('making', 'posted', Date.now());
    else if (act === 'back') await (row.status === 'posted' ? move('posted', 'making', null) : move('making', 'paid', null));
    else if (act === 'refund') await giveBack(env, row, ['paid', 'making']);
    else if (act === 'erase') await erase(env, row.id);
    else throw new Stop(400, 'Unknown step.');
    const next = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(row.id).first<Row>();
    return json(forOwner(next as Row));
  }
  throw new Stop(404, 'Nothing here.');
}

// ---- the front door -----------------------------------------------------------------------------------------------

async function route(env: Env, req: Request): Promise<Response> {
  const url = new URL(req.url);
  const parts = url.pathname.split('/').filter(Boolean);
  const is = (method: string, ...want: string[]): boolean => req.method === method && want.every((w, i) => w === '*' || parts[i] === w) && parts.length === want.length;

  if (parts[0] === 'l' && parts.length === 2 && (req.method === 'GET' || req.method === 'HEAD')) return tapped(env, req, url, parts[1].toLowerCase());
  if (is('GET', 'practice-pay') && practising(env)) return practicePage(url.searchParams.get('t') ?? '', PRICE_CENTS);
  if (parts[0] !== 'api') return env.ASSETS.fetch(req);

  if (is('GET', 'api', 'shop')) return json({ open: !!env.STRIPE_KEY || practising(env), practice: practising(env) || !!env.STRIPE_KEY?.startsWith('sk_test_'), priceCents: PRICE_CENTS });
  if (is('POST', 'api', 'orders')) return placeOrder(env, req, url.origin);
  if (is('GET', 'api', 'orders', '*')) return progress(env, parts[2], url.origin);
  if (is('POST', 'api', 'orders', '*', 'cancel')) {
    await body(req);
    const row = await byTrack(env, parts[2]);
    if (!row) throw new Stop(404, 'We could not find that letter.');
    await giveBack(env, row, ['paid']);
    return progress(env, parts[2], url.origin);
  }
  if (is('POST', 'api', 'orders', '*', 'practice-pay') && practising(env)) {
    await body(req);
    const row = await byTrack(env, parts[2]);
    if (!row) throw new Stop(404, 'We could not find that letter.');
    await markPaid(env, row.id, url.origin, { payment: '', name: 'Practice buyer', email: 'buyer@example.com' });
    return json({ url: `/progress/?t=${row.track}` });
  }
  if (is('POST', 'api', 'stripe')) {
    const raw = await req.text();
    if (!env.STRIPE_WEBHOOK_SECRET || !(await trusted(env.STRIPE_WEBHOOK_SECRET, req.headers.get('stripe-signature') ?? '', raw, Date.now()))) throw new Stop(400, 'Not from Stripe.');
    const event = JSON.parse(raw) as { type: string; data: { object: Session } };
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') await settle(env, event.data.object, url.origin);
    return json({ ok: true });
  }
  if (parts[1] === 'letters' && parts.length === 3 && (req.method === 'GET' || req.method === 'POST')) return openLetter(env, req, parts[2].toLowerCase());
  if (parts[1] === 'owner') return owner(env, req, url, parts.slice(2));
  throw new Stop(404, 'Nothing here.');
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    try {
      return await route(env, req);
    } catch (e) {
      if (e instanceof Stop) return json({ error: e.message, ...e.extra }, e.status);
      console.error('Unexpected error', (e as Error).message);
      return json({ error: 'Something went wrong on our side. Try again in a minute.' }, 500);
    }
  },
};
