import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { type Database, type Env } from '../../server/worker';
import { hmac } from '../../server/stripe';
import { newPassword, plainPassword, words } from '../../server/words';
import { checkOrder, NOTE_MAX, tidyInitials, tidyLink } from '../../src/shared/order';

const good = {
  wax: 'navy',
  initials: 'kr',
  kind: 'note',
  note: 'Dear Rosa,\n\nThank you.\n\nEllis',
  link: '',
  to: { name: 'Rosa Alvarez', line1: '12 Elm Street', line2: '', city: 'Portland', state: 'OR', zip: '97201' },
};

function database(): Database & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  raw.exec(readFileSync('server/schema.sql', 'utf8'));
  const statement = (sql: string, args: SQLInputValue[] = []): ReturnType<Database['prepare']> => ({
    bind: (...v) => statement(sql, v as SQLInputValue[]),
    first: async <T>() => (raw.prepare(sql).get(...args) as T | undefined) ?? null,
    all: async <T>() => ({ results: raw.prepare(sql).all(...args) as T[] }),
    run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...args).changes) } }),
  });
  return { raw, prepare: (sql) => statement(sql) };
}

let db: ReturnType<typeof database>;
let env: Env;
const at = 'http://localhost:8787';

async function ask(path: string, data?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: Record<string, never> & { [k: string]: unknown }; res: Response }> {
  const res = await worker.fetch(
    new Request(at + path, data === undefined ? { headers } : { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(data) }),
    env,
  );
  const type = res.headers.get('content-type') ?? '';
  return { status: res.status, body: type.includes('json') ? await res.clone().json() : {}, res };
}

const row = (): Record<string, string | number> => db.raw.prepare('SELECT * FROM orders').get() as Record<string, string | number>;

async function paidOrder(over: object = {}): Promise<string> {
  const placed = await ask('/api/orders', { ...good, ...over });
  const track = String(placed.body.url).split('t=')[1];
  await ask(`/api/orders/${track}/practice-pay`, {});
  return track;
}

async function signIn(): Promise<Record<string, string>> {
  const { res } = await ask('/api/owner/sign-in', { password: 'desk-for-tests' });
  return { cookie: (res.headers.get('set-cookie') ?? '').split(';')[0] };
}

beforeEach(() => {
  db = database();
  env = { DB: db, ASSETS: { fetch: async () => new Response('<page>', { headers: { 'Content-Type': 'text/html' } }) }, PRACTICE: '1', OWNER_PASSWORD: 'desk-for-tests', SESSION_SECRET: 'tests-only' };
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('what makes a good order', () => {
  it('accepts a full order and tidies it', () => {
    const { order, problems } = checkOrder(good);
    expect(problems).toEqual({});
    expect(order.initials).toBe('KR');
  });
  it('names every missing part', () => {
    expect(Object.keys(checkOrder({}).problems).sort()).toEqual(['city', 'initials', 'line1', 'name', 'note', 'state', 'wax', 'zip']);
  });
  it('refuses a note that is too long instead of cutting it', () => {
    expect(checkOrder({ ...good, note: 'a'.repeat(NOTE_MAX + 3) }).problems.note).toContain('3 characters');
    expect(checkOrder({ ...good, note: 'a'.repeat(NOTE_MAX) }).problems.note).toBeUndefined();
  });
  it('only lets real web addresses through', () => {
    expect(tidyLink('ana-and-theo.com')).toBe('https://ana-and-theo.com/');
    expect(tidyLink('http://site.com/a?b=1')).toBe('https://site.com/a?b=1');
    for (const bad of ['', 'hello', 'javascript:alert(1)', 'data:text/html,x', 'https://me:secret@site.com', 'http://127.0.0.1', 'two words.com']) expect(tidyLink(bad), bad).toBe('');
  });
  it('keeps two letters or digits', () => expect(tidyInitials(' é.s?j')).toBe('ÉS'));
});

describe('card passwords', () => {
  it('has 256 different words', () => expect(new Set(words).size).toBe(256));
  it('makes three words, and forgives how they are typed', () => {
    expect(newPassword().split(' ')).toHaveLength(3);
    expect(plainPassword('  Maple-LANTERN,  snow ')).toBe('maple lantern snow');
  });
});

describe('from order to doorstep', () => {
  it('stays locked until the letter is being made, then opens only with the card', async () => {
    const track = await paidOrder();
    const { code, password, id } = row() as Record<string, string>;
    expect((await ask(`/api/orders/${track}`)).body).toMatchObject({ status: 'paid', toName: 'Rosa Alvarez', password });
    expect((await ask(`/api/letters/${code}`)).status).toBe(404);

    const desk = await signIn();
    expect((await ask(`/api/owner/orders/${id}`, { act: 'make' }, desk)).body.status).toBe('making');
    const cover = await ask(`/api/letters/${code}`);
    expect(cover.body).toEqual({ wax: 'navy', initials: 'KR' });
    const wrong = await ask(`/api/letters/${code}`, { password: 'one two three' });
    expect(wrong.status).toBe(401);
    expect(JSON.stringify(wrong.body)).not.toContain('Thank you');
    expect((await ask(`/api/letters/${code}`, { password: password.toUpperCase() })).body.note).toContain('Thank you');
    expect((await ask(`/api/orders/${track}/cancel`, {})).status).toBe(409);
  });

  it('stops someone guessing', async () => {
    await paidOrder();
    const { code, password, id } = row() as Record<string, string>;
    await ask(`/api/owner/orders/${id}`, { act: 'make' }, await signIn());
    for (let i = 0; i < 12; i++) await ask(`/api/letters/${code}`, { password: 'no no no' });
    expect((await ask(`/api/letters/${code}`, { password })).status).toBe(429);
  });

  it('sends a link straight to the sender’s own page', async () => {
    await paidOrder({ kind: 'link', link: 'ana-and-theo.com' });
    const { code, id } = row() as Record<string, string>;
    expect((await ask(`/l/${code}`)).status).toBe(200);
    await ask(`/api/owner/orders/${id}`, { act: 'make' }, await signIn());
    const { res } = await ask(`/l/${code}`);
    expect([res.status, res.headers.get('location')]).toEqual([302, 'https://ana-and-theo.com/']);
  });

  it('cancels once, and removes the words', async () => {
    const track = await paidOrder();
    expect((await ask(`/api/orders/${track}/cancel`, {})).body.status).toBe('refunded');
    expect((await ask(`/api/orders/${track}/cancel`, {})).status).toBe(409);
    expect(row()).toMatchObject({ note: '', erased: 1 });
  });

  it('shows orders to nobody but the owner', async () => {
    await paidOrder();
    expect((await ask('/api/owner/orders')).status).toBe(401);
    expect((await ask('/api/owner/orders', undefined, { cookie: `desk=${Date.now() + 9e6}.made-up` })).status).toBe(401);
    expect((await ask('/api/owner/sign-in', { password: 'nope' })).status).toBe(401);
    expect(((await ask('/api/owner/orders', undefined, await signIn())).body.orders as unknown[]).length).toBe(1);
  });
});

describe('real payments', () => {
  const event = (id: string, status = 'paid'): string =>
    JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: 'cs_1', payment_status: status, payment_intent: 'pi_1', client_reference_id: id, customer_details: { email: 'ellis@example.com', name: 'Ellis' } } } });
  const notice = async (raw: string, secret = 'whsec_tests', age = 0): Promise<number> => {
    const t = Math.floor(Date.now() / 1000) - age;
    const res = await worker.fetch(new Request(`${at}/api/stripe`, { method: 'POST', headers: { 'stripe-signature': `t=${t},v1=${await hmac(secret, `${t}.${raw}`)}` }, body: raw }), env);
    return res.status;
  };
  let calls: Array<{ path: string; form: URLSearchParams }>;
  let refundWorks: boolean;

  beforeEach(() => {
    env = { ...env, PRACTICE: undefined, STRIPE_KEY: 'sk_test_unit', STRIPE_WEBHOOK_SECRET: 'whsec_tests' };
    calls = [];
    refundWorks = true;
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      const path = url.replace('https://api.stripe.com/v1', '');
      calls.push({ path, form: new URLSearchParams(String(init.body ?? '')) });
      if (path === '/refunds' && !refundWorks) return new Response('{}', { status: 500 });
      return Response.json({ id: 'cs_1', url: 'https://checkout.stripe.com/pay/cs_1', payment_status: 'unpaid', payment_intent: null, client_reference_id: null, customer_details: null });
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sets the price itself and sends no private words to Stripe', async () => {
    const placed = await ask('/api/orders', { ...good, priceCents: 1 });
    expect(placed.body.url).toBe('https://checkout.stripe.com/pay/cs_1');
    expect(calls[0].form.get('line_items[0][price_data][unit_amount]')).toBe('2800');
    const sent = [...calls[0].form.values()].join(' ');
    for (const secret of ['Thank you', 'Elm Street', String(row().password)]) expect(sent).not.toContain(secret);
  });

  it('believes only signed, recent notices of a finished payment', async () => {
    await ask('/api/orders', good);
    const id = String(row().id);
    expect(await notice(event(id), 'whsec_wrong')).toBe(400);
    expect(await notice(event(id), 'whsec_tests', 900)).toBe(400);
    expect(await notice(event(id, 'unpaid'))).toBe(200);
    expect(row().status).toBe('awaiting');
    expect(await notice(event(id))).toBe(200);
    expect(row()).toMatchObject({ status: 'paid', payment: 'pi_1', buyer_email: 'ellis@example.com' });
  });

  it('has no practice payments, and keeps the order when a refund fails', async () => {
    const placed = await ask('/api/orders', good);
    expect(placed.status).toBe(200);
    const { id, track } = row() as Record<string, string>;
    expect((await ask(`/api/orders/${track}/practice-pay`, {})).status).toBe(404);
    await notice(event(id));
    refundWorks = false;
    expect((await ask(`/api/orders/${track}/cancel`, {})).status).toBe(502);
    expect(row()).toMatchObject({ status: 'paid', erased: 0 });
    refundWorks = true;
    expect((await ask(`/api/orders/${track}/cancel`, {})).body.status).toBe('refunded');
    expect(calls.at(-1)?.form.get('payment_intent')).toBe('pi_1');
  });
});
