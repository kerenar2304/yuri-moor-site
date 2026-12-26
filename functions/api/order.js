/* Cloudflare Pages Function: POST /api/order
   Receives the checkout form, checks it, and sends through Resend:
   the order to the seller, and, for a digital copy, a confirmation to the customer.
   Settings (Cloudflare → Pages → Settings → Variables and Secrets):
     RESEND_API_KEY    secret key from resend.com (encrypted)
     ORDER_FROM        sender on the verified domain, e.g. Yura Media <orders@your-domain>
     ORDER_TO          where orders arrive
     TURNSTILE_SECRET  Turnstile secret key (encrypted); when set, every order must pass the bot check
     SITE_ORIGIN       optional, e.g. https://your-domain; when set, orders from other sites are refused
   Once MORNING_ID and MORNING_SECRET are set (see _lib/morning.js) every order is paid up front: card or Bit on Morning's page
   (the answer carries payUrl, and /api/pay-notify sends the digital books), or cash, only when collecting in Beer Yaakov. */

import { hasBookKey, seal } from '../_lib/books.js';
import { hasMorning, paymentForm } from '../_lib/morning.js';
import { israelDate, saveRecord } from '../_lib/records.js';

// paying on the site for everyone: switch to true together with SHOP.ONLINE_PAY in assets/books.js.
// Until then only the hidden test (?paytest=yuri2412 on the site, sent here as paytest) pays through Morning.
const ONLINE_PAY = true;

const PRICE = { print: 55, pdf: 40 };
const SHIPPING = 25;                                                // printed books by post, per order; pickup is free
const PHONE_TXT = '054-741-93-93';
const MAX_BODY = 16 * 1024;

// the catalog lives here too: the browser sends only book ids, so nobody can put their own text into the e-mails
const CATALOG = {
  isr: 'Израиль для начинающих', z1: 'Занимательный иврит', z2: 'Нюансы иврита', z3: 'Прогулки с ивритом',
  z4: 'Сленг, жаргон и прочие краски иврита', z5: 'Иврит на пятёрку', z6: 'Иврит в эфире', z7: 'Как на иврите взять быка за рога',
  z8: 'Новые приключения иврита', prig: 'Приглашение к ограблению', debut: 'Дебют частного детектива', shp: 'Шпионы попадаются на мелочах',
  nhd: 'Нет худа без добра', heb: 'Первое расследование частного детектива (на иврите)', razg: 'Разговорник русский-иврит'
};
// printed copies sold out: only the digital copy can be ordered (matches left:0 in assets/books.js)
const PRINT_OUT = new Set([]);
const DIGITAL = new Set(['isr', 'z1', 'z2', 'z3', 'z4', 'z5', 'z6', 'z7', 'z8', 'prig', 'debut', 'shp', 'nhd', 'heb', 'razg']);

const SELLER_RU = 'Продавец: Керен Арлихман, עוסק פטור, ת.ז. 317066652. Адрес для возвратов: ברקת 2, באר יעקב.';
const CANCEL_RU = 'Отменить покупку цифровой копии можно бесплатно до отправки файла; после отправки файла отмена невозможна (ст. 14ג(ד)(3) Закона о защите прав потребителя). Полные условия: раздел «Условия покупки» на сайте.';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
const noLinks = s => s.replace(/(https?:\/\/|www\.)\S*/gi, '').replace(/\S+\.(com|net|org|ru|info|io|xyz|top|link|site)\b\S*/gi, '');
// order numbers YMBOOK-1000, 1001, ... kept in the KV namespace bound as ORDERS (Cloudflare → Pages → Settings → Bindings).
// Without the binding, or if KV fails, the order gets a time-based code instead, so nothing is ever blocked.
async function nextOrderNo(env) {
  try {
    if (env.ORDERS) {
      const n = (parseInt(await env.ORDERS.get('seq'), 10) || 999) + 1;
      await env.ORDERS.put('seq', String(n));
      return 'YMBOOK-' + n;
    }
  } catch (e) {}
  return 'YMBOOK-' + Date.now().toString(36).toUpperCase();
}

const json = (body, status) => new Response(JSON.stringify(body), {
  status: status || 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
});

export async function onRequestPost({ request, env }) {
  // cheap filters first: size, type, and (when configured) the site it came from
  const len = parseInt(request.headers.get('content-length') || '0', 10);
  if (len > MAX_BODY) return json({ ok: false, error: 'too large' }, 413);
  if (!(request.headers.get('content-type') || '').includes('application/json')) return json({ ok: false, error: 'bad type' }, 415);
  const origin = request.headers.get('origin') || '';
  const allowed = env.SITE_ORIGIN ? env.SITE_ORIGIN.split(',').map(s => s.trim()) : [new URL(request.url).origin];
  if (origin && !allowed.includes(origin)) return json({ ok: false, error: 'origin' }, 403);

  let d;
  try { const raw = await request.text(); if (raw.length > MAX_BODY) return json({ ok: false, error: 'too large' }, 413); d = JSON.parse(raw); }
  catch (e) { return json({ ok: false, error: 'bad request' }, 400); }
  if (!d || typeof d !== 'object') return json({ ok: false, error: 'bad request' }, 400);
  if (d.website) return json({ ok: true });                       // honeypot: bots fill the hidden field, people do not

  // no bot check secret (a preview, or the secret deleted by mistake) means no orders, not orders without the check
  if (!env.RESEND_API_KEY || !env.ORDER_FROM || !env.ORDER_TO || !env.TURNSTILE_SECRET) return json({ ok: false, error: 'not configured' }, 503);

  // bot check (Cloudflare Turnstile)
  {
    // trim: a stray space or line break from pasting the secret must not break the check
    const form = new FormData(); form.append('secret', String(env.TURNSTILE_SECRET).trim()); form.append('response', String(d.turnstile || ''));
    const ip = request.headers.get('cf-connecting-ip'); if (ip) form.append('remoteip', ip);
    const v = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form }).then(r => r.json()).catch(() => ({}));
    // Cloudflare's own reason codes (e.g. invalid-input-secret, timeout-or-duplicate) say what went wrong without exposing anything
    if (!v.success) {
      // a person whose bot check failed (seen in the Facebook in-app browser) leaves no order behind: tell the seller once,
      // with the phone and the cart, so they can call back. Only with a real phone number, and once an hour per number.
      await botCheckAlert(env, d, v['error-codes'] || [], request.headers.get('user-agent') || '').catch(() => {});
      return json({ ok: false, error: 'missing', fields: ['turnstile'], codes: v['error-codes'] || [] }, 422);
    }
  }

  // only known books, in a format that exists, with a sane quantity
  const items = (Array.isArray(d.items) ? d.items : []).slice(0, 30)
    .map(i => ({ id: String(i && i.id), fmt: i && i.fmt === 'pdf' ? 'pdf' : 'print', q: Math.max(1, Math.min(50, parseInt(i && i.q, 10) || 1)) }))
    .filter(i => CATALOG[i.id] && (i.fmt === 'print' ? !PRINT_OUT.has(i.id) : DIGITAL.has(i.id)));
  const f = {
    name: noLinks(clean(d.name, 60)), phone: clean(d.phone, 30), email: clean(d.email, 120),
    src: noLinks(clean(d.src, 80)), street: clean(d.street, 80), house: clean(d.house, 12), apt: clean(d.apt, 12), city: clean(d.city, 60), zip: clean(d.zip, 10)
  };
  const hasPrint = items.some(i => i.fmt === 'print'), hasPdf = items.some(i => i.fmt === 'pdf');
  const pickup = hasPrint && d.delivery === 'pickup';              // printed books collected in Beer Yaakov: no address

  // the same rules as the form: nothing is sent unless every required field is filled
  const missing = [];
  if (!items.length) missing.push('items');
  if (f.name.length < 3) missing.push('name');
  if (!/^[0-9+()\- ]{9,}$/.test(f.phone) || (f.phone.match(/[0-9]/g) || []).length < 9) missing.push('phone');
  if (hasPrint && !pickup) {
    ['street', 'house', 'city'].forEach(k => { if (!f[k]) missing.push(k); });   // the apartment is optional: private houses have none
    if (f.zip && !/^([0-9]{5}|[0-9]{7})$/.test(f.zip)) missing.push('zip');
  }
  // with Morning set up there is no "pay later": card or Bit now, or cash at pickup. Card and Bit need an e-mail for the receipt
  const prepaid = hasMorning(env) && (ONLINE_PAY || d.paytest === '1');
  if (prepaid && d.agree !== '1') missing.push('agree');            // the terms checkbox, shown with paying on the site
  const cash = prepaid && d.pay === 'cash' && hasPrint && pickup;
  const pay = prepaid && (d.pay === 'card' || d.pay === 'bit') ? d.pay : '';
  if (prepaid && !pay && !cash) missing.push('pay');
  if ((hasPdf || pay) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) missing.push('email');
  if (missing.length) return json({ ok: false, error: 'missing', fields: missing }, 422);
  if (!hasPdf && !pay) f.email = '';                                // the e-mail is used only for a digital copy or a receipt

  let total = 0;
  const rows = items.map(i => {
    const sum = PRICE[i.fmt] * i.q, title = CATALOG[i.id]; total += sum;
    return { title, fmt: i.fmt, q: i.q, sum, text: title + ' (' + (i.fmt === 'pdf' ? 'цифровая копия' : 'печатная') + ') × ' + i.q + ' = ' + sum + ' ₪' };
  });
  // postage is its own line in the table and part of the total
  if (hasPrint && !pickup) {
    total += SHIPPING;
    rows.push({ title: 'Доставка почтой', ship: true, sum: SHIPPING, text: 'Доставка почтой = ' + SHIPPING + ' ₪' });
  }
  const totalTxt = total + ' ₪';
  const addr = pickup ? 'самовывоз в Беэр-Якове' : hasPrint ? f.street + ' ' + f.house + (f.apt ? ', кв. ' + f.apt : '') + ', ' + f.city + (f.zip ? ', ' + f.zip : '') : '';

  const table = rows.map(r => '<tr><td style="padding:6px 0">' + esc(r.title) + (r.ship ? '' : ' <span style="color:#667">(' + (r.fmt === 'pdf' ? 'цифровая копия' : 'печатная') + ') × ' + r.q + '</span>') +
    '</td><td style="padding:6px 0;text-align:right;white-space:nowrap">' + r.sum + ' ₪</td></tr>').join('');
  const wrap = inner => '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.55;color:#0d2b52;max-width:560px">' + inner + '</div>';
  const orderTable = '<table style="width:100%;border-collapse:collapse;border-top:1px solid #dde;border-bottom:1px solid #dde">' + table +
    '<tr><td style="padding:8px 0;font-weight:bold">Итого</td><td style="padding:8px 0;text-align:right;font-weight:bold;white-space:nowrap">' + esc(totalTxt) + '</td></tr></table>';

  // for a digital copy: a signed one-click link that lets the seller send the book once the payment is in.
  // It travels in an e-mail of its own, so answering the customer from the order e-mail never quotes it to them.
  const base = env.SITE_ORIGIN ? env.SITE_ORIGIN.split(',')[0].trim() : new URL(request.url).origin;
  const pdfIds = [...new Set(items.filter(i => i.fmt === 'pdf').map(i => i.id))];
  let sendLink = '';
  if (hasPdf && hasBookKey(env)) {
    sendLink = base + '/api/send-book?t=' + encodeURIComponent(await seal(env, { e: f.email, n: f.name, b: pdfIds, t: Date.now() }));
  }

  // paying now: Morning's payment page first, so a failure there still lets the order go through to be paid later
  const orderNo = await nextOrderNo(env);
  let payUrl = '', payNo = orderNo, payErr = '';
  if (pay) {
    try {
      const description = 'Заказ книг ' + payNo;
      // the custom value comes back with the payment: signed, so nobody can make up an order that was never paid
      const custom = await seal(env, { k: payNo, e: f.email, n: f.name, b: pdfIds, s: total, t: Date.now(), p: hasPrint ? 1 : 0 });
      // kept for 30 days by order number too, in case Morning's notice does not carry the custom value back
      if (env.ORDERS) await env.ORDERS.put('o:' + payNo, custom, { expirationTtl: 30 * 86400 }).catch(() => {});
      payUrl = await paymentForm(env, {
        description, amount: total, group: pay === 'bit' ? 120 : 100,
        client: { name: f.name, emails: [f.email], phone: f.phone, address: hasPrint && !pickup ? f.street + ' ' + f.house + (f.apt ? ', ' + f.apt : '') : undefined,
          city: hasPrint && !pickup ? f.city : undefined, zip: f.zip || undefined, add: true },
        income: rows.map(r => ({ description: r.ship ? r.title : r.title + (r.fmt === 'pdf' ? ' (PDF)' : ''), quantity: r.ship ? 1 : r.q, price: r.ship ? r.sum : r.sum / r.q, currency: 'ILS', vatType: 0 })),
        remarks: 'yurimoor.co.il',
        successUrl: base + '/korzina?paid=1', failureUrl: base + '/korzina?paid=0', notifyUrl: base + '/api/pay-notify', custom
      });
    } catch (e) { payUrl = ''; payErr = String(e && e.message || e).slice(0, 300); }
    // no payment page means no order: the buyer is offered WhatsApp instead, so nothing arrives unpaid.
    // In the hidden test the answer also says why (Morning's own error text; never a key)
    if (!payUrl) return json(d.paytest === '1' ? { ok: false, error: 'payment unavailable', detail: payErr } : { ok: false, error: 'payment unavailable' }, 409);   // 409, not 502: Cloudflare swaps a 502 for its own error page
  }

  const send = body => fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });

  // 1. the order, to the seller
  const toSeller = await send({
    from: env.ORDER_FROM, to: [env.ORDER_TO], reply_to: f.email || undefined,
    subject: 'Заказ книг: ' + orderNo + ', ' + f.name + ', ' + total + ' ₪' + (payUrl ? ' (оплата на сайте)' : ''),
    text: (cash ? 'Оплата наличными при самовывозе в Беэр-Якове.\n\n' : '') + (payUrl ? 'Покупатель переходит к оплате на сайте (' + (pay === 'bit' ? 'Bit' : 'карта') + '). Письмо об оплате придёт отдельно.\n\n' : '') + 'Новый заказ с сайта:\n' + rows.map(r => '• ' + r.text).join('\n') + '\nИтого: ' + totalTxt +
      '\n\nИмя: ' + f.name + '\nТелефон: ' + f.phone + (addr ? (pickup ? '\nПолучение: ' : '\nАдрес: ') + addr : '') + (f.email ? '\nE-mail: ' + f.email : '') + '\nИсточник: ' + (f.src || 'неизвестно'),
    html: wrap('<h2 style="margin:0 0 12px">Новый заказ с сайта: ' + esc(orderNo) + '</h2>' + (cash ? '<p style="background:#fff6e0;padding:10px 14px;border-radius:8px">Оплата наличными при самовывозе в Беэр-Якове.</p>' : '') + (payUrl ? '<p style="background:#eef6ee;padding:10px 14px;border-radius:8px">Покупатель переходит к оплате на сайте (' + (pay === 'bit' ? 'Bit' : 'карта') + '). Письмо об оплате придёт отдельно.</p>' : '') + orderTable +
      '<p style="margin:16px 0 0"><b>Имя:</b> ' + esc(f.name) + '<br><b>Телефон:</b> <a href="tel:' + esc(f.phone.replace(/[^0-9+]/g, '')) + '">' + esc(f.phone) + '</a>' +
      (addr ? (pickup ? '<br><b>Получение:</b> ' : '<br><b>Адрес:</b> ') + esc(addr) : '') + (f.email ? '<br><b>E-mail:</b> ' + esc(f.email) : '') +
      '<br><span style="color:#667">Источник: ' + esc(f.src || 'неизвестно') + '</span></p>')
  });
  if (!toSeller.ok) return json({ ok: false, error: 'send failed' }, 502);

  // the order, for Keren's panel: counted once paid (card or Bit) or as cash at pickup; printed books by post wait there to be posted
  await saveRecord(env, {
    no: orderNo, date: israelDate(), who: f.name, phone: f.phone, email: f.email || undefined, via: 'אתר',
    items: items.flatMap(i => Array.from({ length: i.q }, () => [i.id, i.fmt])),
    postage: hasPrint && !pickup ? SHIPPING : 0, total,
    pay: pay === 'bit' ? 'ביט' : pay === 'card' ? 'כרטיס' : cash ? 'מזומן' : '',
    state: payUrl ? 'awaiting' : cash ? 'cash' : 'unpaid',
    by: hasPrint ? (pickup ? 'איסוף' : 'דואר') : 'PDF במייל',
    env: hasPrint && !pickup ? [f.name, f.street + ' ' + f.house + (f.apt ? ', דירה ' + f.apt : ''), f.city + (f.zip ? ' ' + f.zip : ''), 'טל׳ ' + f.phone] : undefined,
    source: f.src || 'לא ידוע'
  });

  // 1b. the send-book button, to the seller only, with no customer address to reply to
  if (sendLink && !payUrl) {
    try {
      await send({
        from: env.ORDER_FROM, to: [env.ORDER_TO],
        subject: 'שליחת ספר דיגיטלי: ' + f.name + ', ' + orderNo + ' (לא להעביר ללקוח)',
        text: 'כשהתשלום של ' + f.name + ' יתקבל, לשליחת הספר: ' + sendLink + '\n\nאת המייל הזה לא מעבירים ולא עונים עליו ללקוח.',
        html: wrap('<div dir="rtl"><p style="margin:0 0 12px">הזמנה של <b>' + esc(f.name) + '</b> כוללת ספר דיגיטלי. כשהתשלום יתקבל, לחצי:</p>' +
          '<p style="margin:0 0 16px"><a href="' + esc(sendLink) + '" style="display:inline-block;background:#0d2b52;color:#fff;text-decoration:none;font-weight:bold;padding:14px 26px;border-radius:26px">התשלום התקבל? שלחי את הספר ללקוח</a></p>' +
          '<p style="color:#667;font-size:13px;margin:0">את המייל הזה לא מעבירים ולא עונים עליו ללקוח: מי שמחזיק את הקישור יכול לשלוח את הספר.</p></div>')
      });
    } catch (e) {}
  }

  // 2. for a digital copy only: a confirmation to the customer, with the seller's details and the cancellation terms.
  //    The order is already in, so a failure here does not fail the request.
  if (hasPdf && f.email && !payUrl) {
    try {
      await send({
        from: env.ORDER_FROM, to: [f.email], reply_to: env.ORDER_TO,
        subject: 'Ваш заказ ' + orderNo + ' принят: книги Юрия Моор-Мурадова',
        text: 'Здравствуйте!\n\nСпасибо, ваш заказ принят:\n' + rows.map(r => '• ' + r.text).join('\n') + '\nИтого: ' + totalTxt +
          '\n\nМы свяжемся с вами по телефону или в WhatsApp, подтвердим заказ и пришлём реквизиты для оплаты (Bit или банковский перевод). ' +
          'Цифровая копия придёт на этот адрес после оплаты.\n\n' + SELLER_RU + '\n' + CANCEL_RU + '\n\nВопросы: WhatsApp ' + PHONE_TXT + ' или ответ на это письмо.',
        html: wrap('<h2 style="margin:0 0 12px">Спасибо, ваш заказ принят!</h2>' + orderTable +
          '<p>Мы свяжемся с вами по телефону или в WhatsApp, подтвердим заказ и пришлём реквизиты для оплаты (Bit или банковский перевод). Цифровая копия придёт на этот адрес после оплаты.</p>' +
          '<p style="color:#667;font-size:13px">' + esc(SELLER_RU) + '<br>' + esc(CANCEL_RU) + '</p>' +
          '<p style="color:#667">Вопросы: WhatsApp <a href="https://wa.me/972547419393">' + PHONE_TXT + '</a> или ответ на это письмо.</p>')
      });
    } catch (e) {}
  }
  return json(payUrl ? { ok: true, payUrl, orderNo } : { ok: true, orderNo });
}

async function botCheckAlert(env, d, codes, ua) {
  const phone = clean(d.phone, 30), digits = (phone.match(/[0-9]/g) || []).length;
  if (digits < 9 || !env.RESEND_API_KEY) return;
  const key = 'tsf:' + phone.replace(/[^0-9]/g, '');
  if (env.ORDERS) { if (await env.ORDERS.get(key)) return; await env.ORDERS.put(key, '1', { expirationTtl: 3600 }); }
  const items = (Array.isArray(d.items) ? d.items : []).slice(0, 30)
    .map(i => CATALOG[String(i && i.id)] ? CATALOG[String(i.id)] + ' (' + (i.fmt === 'pdf' ? 'цифровая' : 'печатная') + ') × ' + (parseInt(i.q, 10) || 1) : '')
    .filter(Boolean);
  const text = 'Покупатель заполнил форму, но проверка «я не робот» не прошла, и заказ не был отправлен.\n' +
    'Ему показана кнопка WhatsApp с заказом. Если он не написал, стоит позвонить.\n\n' +
    'Имя: ' + noLinks(clean(d.name, 60)) + '\nТелефон: ' + phone + '\nКорзина:\n' + (items.length ? items.map(t => '• ' + t).join('\n') : '(пусто)') +
    '\n\nКод Cloudflare: ' + (codes.join(', ') || 'нет') + '\nБраузер: ' + String(ua).slice(0, 200);
  await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.ORDER_FROM, to: [env.ORDER_TO], subject: 'Заказ не прошёл проверку: ' + phone, text })
  });
}
