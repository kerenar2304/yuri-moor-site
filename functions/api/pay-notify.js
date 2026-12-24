/* POST /api/pay-notify  (called by Morning after a customer pays on its payment page)
   The call itself proves nothing: anyone could POST here. So it only reads our signed order from `custom`,
   then asks Morning whether a receipt for that order really exists, and only then sends the digital books
   and tells the seller. A notice that comes twice sends nothing twice (Resend idempotency keys).
   Needs MORNING_ID, MORNING_SECRET, BOOK_KEY, RESEND_API_KEY, ORDER_FROM, ORDER_TO. */
import { BOOK_FILE, hasBookKey, seal, sendBooks, unseal } from '../_lib/books.js';
import { findPaidReceipt, hasMorning } from '../_lib/morning.js';
import { israelDate, updateRecord } from '../_lib/records.js';

const ok = () => new Response('OK', { status: 200, headers: { 'Cache-Control': 'no-store' } });
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Morning's notice format is not documented, so look for our signed token anywhere in the body
function findCustom(raw) {
  const m = String(raw || '').match(/[A-Za-z0-9_-]{40,}\.[A-Za-z0-9_-]{40,}/);
  return m ? m[0] : '';
}

// any method: Morning's notice format is not documented, so a GET is read too (its query string)
export async function onRequest({ request, env }) {
  if (!hasMorning(env) || !hasBookKey(env) || !env.RESEND_API_KEY || !env.ORDER_FROM || !env.ORDER_TO) return new Response('not configured', { status: 503 });
  const url = new URL(request.url);
  const raw = ((request.method === 'POST' ? await request.text().catch(() => '') : '') + ' ' + url.search).slice(0, 64 * 1024);
  let decoded = raw; try { decoded = decodeURIComponent(raw.replace(/\+/g, ' ')); } catch (e) {}
  let custom = findCustom(decoded);
  let o = await unseal(env, custom);
  // no signed token in the notice: find our order number in it and take the token we stored with the order
  const no = (decoded.match(/YMBOOK-[A-Z0-9]+/) || [])[0];
  if ((!o || !o.k) && no && env.ORDERS) {
    const kept = await env.ORDERS.get('o:' + no).catch(() => null);
    const ko = kept && await unseal(env, kept);
    if (ko && ko.k === no) { custom = kept; o = ko; }
  }
  if (!o || !o.k || !(o.s > 0)) {
    // a notice that names one of our orders but could not be read: show the seller what arrived, once per order, to fix it
    if (no) await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': 'unread-' + no },
      body: JSON.stringify({ from: env.ORDER_FROM, to: [env.ORDER_TO], subject: 'הודעת תשלום שלא זוהתה: ' + no,
        text: 'Morning שלח הודעה על ההזמנה ' + no + ' והאתר לא הצליח לקרוא אותה. מה שהגיע (' + request.method + '):\n\n' + decoded.slice(0, 3000) }) }).catch(() => null);
    return ok();                                                   // not ours: answer quietly, do nothing
  }

  const description = 'Заказ книг ' + o.k;
  const self = new URL(request.url).origin;
  // the notice can arrive a moment before Morning has written the receipt: look a few times before giving up
  let receipt = null, why = '';
  for (let n = 0; n < 4 && !receipt; n++) {
    if (n) await new Promise(r => setTimeout(r, 4000));
    try { receipt = await findPaidReceipt(env, { description, custom, amount: o.s, since: o.t }); why = receipt ? '' : 'no matching receipt'; }
    catch (e) { why = String(e && e.message || e).slice(0, 200); }
  }
  if (!receipt) {
    // a signed order of ours whose payment could not be confirmed: tell the seller once, with a manual send button, instead of staying silent
    const books0 = (Array.isArray(o.b) ? o.b : []).filter(id => BOOK_FILE[id]);
    const link0 = books0.length ? self + '/api/send-book?t=' + encodeURIComponent(await seal(env, { e: o.e, n: o.n, b: books0, t: Date.now() })) : '';
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': 'unverified-' + o.k },
      body: JSON.stringify({
        from: env.ORDER_FROM, to: [env.ORDER_TO],
        subject: 'הודעת תשלום שלא אומתה: ' + o.n + ', ' + o.s + ' ₪ (' + o.k + ')',
        html: '<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#0d2b52;max-width:560px">' +
          '<p>Morning דיווח על תשלום להזמנה <b>' + esc(o.k) + '</b> (' + esc(o.n) + ', ' + o.s + ' ₪), אבל לא מצאתי קבלה תואמת, ולכן הספרים לא נשלחו אוטומטית.</p>' +
          '<p>אם הגיעה קבלה מ-Morning על הסכום הזה, התשלום אמיתי' + (link0 ? ' ואפשר לשלוח את הספרים בכפתור:' : '.') + '</p>' +
          (link0 ? '<p><a href="' + esc(link0) + '" style="display:inline-block;background:#0d2b52;color:#fff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:24px">שליחת הספרים ללקוח</a></p>' : '') +
          '<p style="color:#667;font-size:13px">סיבה טכנית: ' + esc(why) + '</p></div>'
      })
    }).catch(() => null);
    return new Response('no receipt', { status: 409 });
  }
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
  // the panel: paid now. Nothing left to do unless there is a printed book to post or hand over, or a book that failed to send
  await updateRecord(env, o.k, { state: 'paid', paidOn: israelDate(), receipt: receipt.number || undefined, pdfSent: sent, pdfFailed: failed.length ? failed : undefined });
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
