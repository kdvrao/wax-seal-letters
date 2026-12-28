/** The few Stripe calls we need. Customers pay on Stripe's own page, so card numbers never reach this server. */

const API = 'https://api.stripe.com/v1';

async function call<T>(key: string, method: 'GET' | 'POST', path: string, body?: Record<string, string>, once?: string): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      ...(once ? { 'Idempotency-Key': once } : {}),
    },
    body: body ? new URLSearchParams(body).toString() : undefined,
  });
  if (!res.ok) {
    const why = (await res.json().catch(() => null)) as { error?: { type?: string; code?: string } } | null;
    throw new Error(`Stripe ${method} ${path.split('/')[1]} failed: ${res.status} ${why?.error?.type ?? ''} ${why?.error?.code ?? ''}`);
  }
  return (await res.json()) as T;
}

export interface Session {
  id: string;
  url: string | null;
  payment_status: 'paid' | 'unpaid' | 'no_payment_required';
  payment_intent: string | null;
  client_reference_id: string | null;
  customer_details: { email: string | null; name: string | null } | null;
}

export const createSession = (key: string, o: { orderId: string; cents: number; progress: string; back: string }): Promise<Session> =>
  call<Session>(
    key,
    'POST',
    '/checkout/sessions',
    {
      mode: 'payment',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][unit_amount]': String(o.cents),
      'line_items[0][price_data][product_data][name]': 'One wax-sealed letter',
      'line_items[0][price_data][product_data][description]': 'US postage included. Posted within 7 days.',
      'payment_intent_data[description]': `One wax-sealed letter. Follow it here: ${o.progress}`,
      client_reference_id: o.orderId,
      success_url: o.progress,
      cancel_url: o.back,
    },
    `order-${o.orderId}`,
  );

export const readSession = (key: string, id: string): Promise<Session> => call<Session>(key, 'GET', `/checkout/sessions/${encodeURIComponent(id)}`);

export const refund = (key: string, payment: string, orderId: string): Promise<unknown> =>
  call(key, 'POST', '/refunds', { payment_intent: payment }, `refund-${orderId}`);

const hex = (b: ArrayBuffer): string => [...new Uint8Array(b)].map((n) => n.toString(16).padStart(2, '0')).join('');

export async function hmac(secret: string, text: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}

/** Compares without giving away, through timing, how much of a guess was right. */
export async function same(a: string, b: string): Promise<boolean> {
  const salt = crypto.randomUUID();
  const [x, y] = await Promise.all([hmac(salt, a), hmac(salt, b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

/** Proves a payment notice really came from Stripe, and is no more than five minutes old. */
export async function trusted(secret: string, header: string, body: string, now: number): Promise<boolean> {
  const parts = header.split(',').map((p) => p.trim().split('='));
  const time = parts.find(([k]) => k === 't')?.[1] ?? '';
  if (!time || Math.abs(now / 1000 - Number(time)) > 300) return false;
  const good = await hmac(secret, `${time}.${body}`);
  for (const [k, v] of parts) if (k === 'v1' && (await same(v ?? '', good))) return true;
  return false;
}
