/* Morning (Green Invoice) API: a hosted payment page through its Grow clearing, and a check that a payment really happened.
   Settings (Cloudflare → Pages → Settings → Variables and Secrets):
     MORNING_ID      API key ID     (Morning → Settings → Developers → API)
     MORNING_SECRET  API key secret (encrypted)
     MORNING_PLUGIN_ID the clearing plugin id Morning gives (plain text); without it Morning answers "no active clearing terminal"
     MORNING_SANDBOX optional; set to 1 to use Morning's sandbox (with the sandbox keys) for testing.
   The receipt (type 400, קבלה, for an exempt dealer) is made by Morning itself once the customer pays. */

export const hasMorning = env => !!(env.MORNING_ID && env.MORNING_SECRET);
const sandbox = env => String(env.MORNING_SANDBOX || '').trim() === '1';
const base = env => sandbox(env) ? 'https://sandbox.d.greeninvoice.co.il/api/v1' : 'https://api.greeninvoice.co.il/api/v1';
const idp = env => sandbox(env) ? 'https://api.sandbox.morning.dev' : 'https://api.morning.co';

async function token(env) {
  const r = await fetch(idp(env) + '/idp/v1/oauth/token', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant_type: 'client_credentials', client_id: String(env.MORNING_ID).trim(), client_secret: String(env.MORNING_SECRET).trim() })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.accessToken) throw new Error('morning token ' + r.status + ' ' + (j.error || ''));
  return j.accessToken;
}

async function call(env, path, body, tok) {
  const r = await fetch(base(env) + path, {
    method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (tok || await token(env)) },
    body: body ? JSON.stringify(body) : undefined
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('morning ' + path + ' ' + r.status + ' ' + (j.errorMessage || j.errorDescription || ''));
  return j;
}

// GROUP: which way to pay is shown on the page. 100 = credit card, 120 = Bit (Grow needs one per page)
export async function paymentForm(env, o) {
  const j = await call(env, '/payments/form', {
    description: o.description, type: 400, amount: o.amount, currency: 'ILS', vatType: 0, lang: 'he', maxPayments: 1,
    group: o.group, pluginId: String(env.MORNING_PLUGIN_ID || '').trim() || undefined, client: o.client, income: o.income, remarks: o.remarks,
    successUrl: o.successUrl, failureUrl: o.failureUrl, notifyUrl: o.notifyUrl, custom: o.custom
  });
  if (!j.url) throw new Error('morning form ' + (j.errorCode || '') + ' ' + (j.errorDescription || ''));
  return j.url;
}

// a receipt with this description and this custom value, for at least this amount: proof that the money came in.
// The notify call itself is never trusted: anyone can POST to it. Search results carry no custom field, so each candidate is opened.
export async function findPaidReceipt(env, { description, custom, amount, since }) {
  const tok = await token(env);
  const from = new Date(since - 2 * 86400000).toISOString().slice(0, 10);
  const j = await call(env, '/documents/search', { type: [400], description, fromDate: from, page: 1, pageSize: 10 }, tok);
  for (const d of (Array.isArray(j.items) ? j.items : []).slice(0, 5)) {
    if (d.description !== description || [3, 4].includes(d.status)) continue;     // cancelled receipts do not count
    const full = await call(env, '/documents/' + encodeURIComponent(d.id), null, tok);
    const c = typeof full.custom === 'string' ? full.custom : '';
    // the custom value proves it is ours; when Morning does not keep it on the receipt, its own receipt with our unique order number and the full amount is proof enough
    if ((c ? c === custom : full.description === description) && Number(full.amount || 0) + 0.001 >= amount) return full;
  }
  return null;
}
