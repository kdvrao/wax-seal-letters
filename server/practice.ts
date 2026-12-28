import { money } from '../src/shared/order.ts';

/** Stands in for the payment page while there is no Stripe account. It asks for nothing and charges nothing. */
export function practicePage(track: string, cents: number): Response {
  const t = /^[a-z0-9]{10,40}$/.test(track) ? track : '';
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Practice payment</title>
<style>
body{margin:0;min-height:100svh;display:grid;align-content:center;justify-items:center;background:#f4ecdc;color:#35161c;font:1.0625rem/1.55 "Segoe UI",system-ui,sans-serif}
main{width:min(100% - 2.5rem,26rem);display:grid;gap:1rem}
h1{margin:0;font:400 2.25rem/1.1 Georgia,serif}p{margin:0}
button{min-height:3.25rem;border:0;border-radius:2px;background:#7b1020;color:#f8efdf;font-family:inherit;font-size:1.0625rem;font-weight:500;cursor:pointer}
button:focus-visible,a:focus-visible{outline:2px solid #35161c;outline-offset:4px}a{color:inherit;display:inline-flex;min-height:2.75rem;align-items:center}
</style></head><body><main>
<h1>Practice payment</h1>
<p>No card is needed and no money moves. Customers will pay ${money(cents)} on Stripe’s page here.</p>
<button type="button" id="pay">Pretend to pay ${money(cents)}</button>
<p id="said" role="status"></p>
<a href="/start/?back=1">Go back to the letter</a>
</main><script>
document.getElementById('pay').addEventListener('click', async () => {
  const said = document.getElementById('said');
  try {
    const res = await fetch('/api/orders/${t}/practice-pay', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const got = await res.json();
    if (got.url) location.replace(got.url); else said.textContent = got.error;
  } catch { said.textContent = 'The practice server is not running.'; }
});
</script></body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
