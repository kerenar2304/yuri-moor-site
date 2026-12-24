/* POST /api/pay-notify  (called by Morning after a customer pays on its payment page)
   The call itself proves nothing: anyone could POST here. So it only reads our signed order from `custom`,
   then asks Morning whether a receipt for that order really exists, and only then sends the digital books
   and tells the seller. A notice that comes twice sends nothing twice (Resend idempotency keys).
   Needs MORNING_ID, MORNING_SECRET, BOOK_KEY, RESEND_API_KEY, ORDER_FROM, ORDER_TO. */
import { BOOK_FILE, hasBookKey, seal, sendBooks, unseal } from '../_lib/books.js';
import { findPaidReceipt, hasMorning } from '../_lib/morning.js';

const ok = () => new Response('OK', { status: 200, headers: { 'Cache-Control': 'no-store' } });
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Morning's notice format is not documented, so look for our signed token anywhere in the body
function findCustom(raw) {
  const m = String(raw || '').match(/[A-Za-z0-9_-]{40,}\.[A-Za-z0-9_-]{40,}/);
  return m ? m[0] : '';
}

export async function onRequestPost({ request, env }) {
  if (!hasMorning(env) || !hasBookKey(env) || !env.RESEND_API_KEY || !env.ORDER_FROM || !env.ORDER_TO) return new Response('not configured', { status: 503 });
  const raw = (await request.text().catch(() => '')).slice(0, 64 * 1024);
  let decoded = raw; try { decoded = decodeURIComponent(raw.replace(/\+/g, ' ')); } catch (e) {}
  const custom = findCustom(decoded);
  const o = await unseal(env, custom);
  if (!o || !o.k || !(o.s > 0)) return ok();                      // not ours: answer quietly, do nothing

  const description = 'Заказ книг ' + o.k;
  let receipt = null;
  try { receipt = await findPaidReceipt(env, { description, custom, amount: o.s, since: o.t }); }
  catch (e) { return new Response('check failed', { status: 502 }); }   // Morning down: a non-200 lets it try again
  if (!receipt) return new Response('no receipt', { status: 404 });

  const self = new URL(request.url).origin;
  const books = (Array.isArray(o.b) ? o.b : []).filter(id => BOOK_FILE[id]);
  const failed = books.length ? await sendBooks(env, self, o, books, 'pay-' + o.k) : [];

  // to the seller: paid, what went out automatically, and what is left (posting printed books, or a book that failed)
  let manual = '';
  if (failed.length) {
    const link = self + '/api/send-book?t=' + encodeURIComponent(await seal(env, { e: o.e, n: o.n, b: books, t: Date.now() }));
    manual = '<p style="color:#a3261b"><b>לא נשלחו אוטומטית:</b> ' + failed.map(esc).join(', ') + '</p>' +
      '<p><a href="' + esc(link) + '" style="display:inline-block;background:#0d2b52;color:#fff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:24px">שליחה ידנית של הספרים</a></p>';
  }
  const sent = books.filter(id => !failed.includes(BOOK_FILE[id])).map(id => BOOK_FILE[id]);
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': 'paid-' + o.k },
    body: JSON.stringify({
      from: env.ORDER_FROM, to: [env.ORDER_TO],
      subject: 'שולם באתר: ' + o.n + ', ' + o.s + ' ₪ (' + o.k + ')' + (failed.length ? ' - צריך שליחה ידנית' : ''),
      html: '<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#0d2b52;max-width:560px">' +
        '<h2 style="margin:0 0 12px">התשלום התקבל ✓</h2><p><b>לקוח:</b> ' + esc(o.n) + '<br><b>סכום:</b> ' + o.s + ' ₪<br><b>הזמנה:</b> ' + esc(o.k) +
        (receipt.number ? '<br><b>קבלה במורנינג:</b> ' + esc(receipt.number) : '') + '</p>' +
        (sent.length ? '<p><b>נשלחו ללקוח במייל:</b> ' + sent.map(esc).join(', ') + '</p>' : '') + manual +
        (o.p ? '<p><b>יש בהזמנה ספר מודפס:</b> הפרטים והכתובת במייל ההזמנה. לשלוח בדואר או לתאם איסוף.</p>' : '') + '</div>'
    })
  }).catch(() => null);
  return ok();
}
