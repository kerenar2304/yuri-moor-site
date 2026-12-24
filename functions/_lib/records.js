/* Order records for Keren's panel (פאנל/index.html), kept in the ORDERS KV namespace under rec:YMBOOK-n.
   order.js writes one for every order that reaches the seller; pay-notify.js marks it paid once Morning's receipt is found.
   /api/panel-orders hands them to the panel (behind PANEL_KEY). Nothing here ever blocks an order: every call swallows errors. */
const KEEP = 400 * 86400;                                           // a little over a year

export const israelDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());

export async function saveRecord(env, rec) {
  if (!env.ORDERS || !rec || !rec.no) return;
  try { await env.ORDERS.put('rec:' + rec.no, JSON.stringify(rec), { expirationTtl: KEEP }); } catch (e) {}
}

export async function updateRecord(env, no, patch) {
  if (!env.ORDERS || !no) return;
  try {
    const raw = await env.ORDERS.get('rec:' + no);
    if (!raw) return;
    await env.ORDERS.put('rec:' + no, JSON.stringify(Object.assign(JSON.parse(raw), patch)), { expirationTtl: KEEP });
  } catch (e) {}
}

export async function listRecords(env) {
  const out = [];
  if (!env.ORDERS) return out;
  let cursor;
  do {
    const page = await env.ORDERS.list({ prefix: 'rec:', cursor });
    for (const k of page.keys) {
      const raw = await env.ORDERS.get(k.name);
      if (raw) try { out.push(JSON.parse(raw)); } catch (e) {}
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return out;
}
