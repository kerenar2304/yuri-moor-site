/* GET /api/panel-orders  (for Keren's local panel only, פאנל/index.html on localhost)
   Returns the site orders that count: paid on the site (card or Bit), and cash at pickup.
   Needs PANEL_KEY (Cloudflare → Pages → Settings → Variables and Secrets, encrypted); the panel sends it in X-Panel-Key.
   Without the key set, or with a wrong key, nothing is returned. Orders carry names, phones and addresses: never open this up. */
import { listRecords } from '../_lib/records.js';

const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const cors = origin => LOCAL.test(origin || '') ? {
  'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'X-Panel-Key', 'Access-Control-Allow-Methods': 'GET', 'Vary': 'Origin'
} : {};
const json = (body, status, origin) => new Response(JSON.stringify(body), {
  status, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, cors(origin))
});

// same length and every character compared, so the answer time says nothing about the key
function same(a, b) {
  a = String(a || ''); b = String(b || '');
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

export async function onRequest({ request, env }) {
  const origin = request.headers.get('origin');
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (request.method !== 'GET') return json({ ok: false }, 405, origin);
  const key = String(env.PANEL_KEY || '').trim();
  if (key.length < 24) return json({ ok: false, error: 'not configured' }, 503, origin);
  if (!same(request.headers.get('x-panel-key'), key)) return json({ ok: false, error: 'key' }, 401, origin);

  const recs = (await listRecords(env)).filter(r => r.state === 'paid' || r.state === 'cash');
  const orders = recs.map(r => {
    const print = r.items.some(([, f]) => f === 'print');
    const failed = Array.isArray(r.pdfFailed) && r.pdfFailed.length;
    const paid = r.state === 'paid';
    // done when nothing is left to do: digital only and every book went out by itself
    const left = print || failed || !paid;
    return {
      no: r.no, date: r.date, who: r.who, phone: r.phone, via: 'אתר', items: r.items, postage: r.postage, pay: r.pay,
      status: paid ? 'done' : 'planned', source: r.source, auto: true,
      ship: left ? 'open' : 'sent', by: r.by, env: r.env,
      shipNote: paid
        ? 'שולם באתר ' + r.paidOn.split('-').reverse().slice(0, 2).map(Number).join('.') + (r.receipt ? ', קבלה ' + r.receipt : '') +
          (r.pdfSent && r.pdfSent.length ? '. PDF נשלח אוטומטית' : '') + (failed ? '. PDF לא נשלח, לשלוח ידנית' : '') +
          (print ? (r.by === 'דואר' ? '. לשלוח בדואר' : '. לתאם איסוף בבאר יעקב') : '')
        : 'מזומן באיסוף בבאר יעקב, עוד לא שולם'
    };
  }).sort((a, b) => a.no < b.no ? -1 : 1);
  return json({ ok: true, orders }, 200, origin);
}
