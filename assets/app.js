/* Юрий Моор-Мурадов: shelf, catalog, book dialog, excerpt reader, cart */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var BOOKS = window.BOOKS || [], SHOP = window.SHOP || {};
  // hidden test of paying on the site: ?paytest=yuri2412 turns it on in this browser, ?paytest=off turns it off.
  // Everyone else keeps ordering as before until SHOP.ONLINE_PAY (assets/books.js) and ONLINE_PAY (functions/api/order.js) are switched on.
  var PAYTEST = false;
  try {
    var ptm = /[?&]paytest=([a-z0-9]+)/.exec(location.search);
    if (ptm) localStorage.setItem('ym_paytest', ptm[1] === 'yuri2412' ? '1' : '0');
    PAYTEST = localStorage.getItem('ym_paytest') === '1';
  } catch (e) {}
  if (PAYTEST) SHOP.ONLINE_PAY = true;
  var byId = {}; BOOKS.forEach(function (b) { byId[b.id] = b; });
  // the hidden test also gets a 1 ₪ digital item, in the cart only (never in the catalog), to try a real payment cheaply
  var TEST = { id: 'test', title: 'Тестовый товар', sub: 'Проверка оплаты', tone: '#6b6f80', pdf: true };
  if (PAYTEST) byId.test = TEST;
  // printed stock: left 0 = sold out (digital only), 1-5 = last copies
  function printOut(b) { return !!b && b.left === 0; }
  function printLow(b) { return !!b && b.left > 0 && b.left <= 5; }
  var LOW_TXT = 'Последние экземпляры', OUT_TXT = 'Печатная закончилась';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  /* where this visit came from (ad campaign or referring site), kept for this tab only and sent with the order
     so the seller sees which ad sold the book. No personal data: just the utm tag or the referring host. */
  var SRC_KEY = 'yurimoor:src';
  (function () {
    try {
      if (sessionStorage.getItem(SRC_KEY)) return;
      var q = new URLSearchParams(location.search), h = location.hash.indexOf('?') > -1 ? new URLSearchParams(location.hash.split('?')[1]) : null;
      var get = function (k) { return q.get(k) || (h && h.get(k)) || ''; };
      var camp = get('utm_campaign'), via = get('utm_source'), ref = '';
      try { ref = document.referrer ? new URL(document.referrer).hostname.replace(/^www./, '') : ''; } catch (e) {}
      if (ref === location.hostname.replace(/^www./, '')) ref = '';
      var src = camp ? (via ? via + ' / ' : '') + camp : (get('fbclid') ? 'facebook (без метки)' : ref);
      sessionStorage.setItem(SRC_KEY, (src || 'прямой заход').slice(0, 80));
    } catch (e) {}
  })();
  var SERIES = { hebrew: 'Занимательный иврит', detective: 'Детективы', other: 'Израиль и разговорник' };

  /* ---------- cookie consent and the Meta pixel ----------
     Nothing from Meta loads until the visitor presses «Принять»; «Отказаться» is remembered too.
     track() is a no-op without consent, so the shop code can call it freely. */
  var PIXEL = '29419263917660061', CKEY = 'yurimoor:consent';
  var getConsent = function () { try { return localStorage.getItem(CKEY); } catch (e) { return null; } };
  var setConsent = function (v) { try { if (v) localStorage.setItem(CKEY, v); else localStorage.removeItem(CKEY); } catch (e) {} };
  function loadPixel() {
    if (window.fbq) return;
    var f = window.fbq = function () { f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments); };
    if (!window._fbq) window._fbq = f; f.push = f; f.loaded = true; f.version = '2.0'; f.queue = [];
    var s = document.createElement('script'); s.async = true; s.src = 'https://connect.facebook.net/en_US/fbevents.js'; document.head.appendChild(s);
    fbq('init', PIXEL); fbq('track', 'PageView');
  }
  function track(ev, p) { if (window.fbq) fbq('track', ev, p || {}); }
  function consentBar() {
    var bar = document.createElement('div'); bar.className = 'ck'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Файлы cookie');
    bar.innerHTML = '<p>Можно мы будем использовать cookie Meta (Facebook)? Это нужно, чтобы показывать рекламу книг тем, кто уже был на сайте. <a href="privacy#cookies">Подробнее</a></p>' +
      '<div class="ck-btns"><button type="button" class="ck-b" data-ck="no">Отказаться</button><button type="button" class="ck-b" data-ck="yes">Принять</button></div>';
    document.body.appendChild(bar); document.documentElement.classList.add('ck-open');
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ck]'); if (!b) return;
      setConsent(b.dataset.ck); bar.remove(); document.documentElement.classList.remove('ck-open');
      if (b.dataset.ck === 'yes') { loadPixel(); trackPage(); }
    });
  }
  // the book page counts as viewing that book
  function trackPage() {
    var br = $('#book-root'), id = br && (br.dataset.id || new URLSearchParams(location.search).get('id')), b = id && byId[id];
    if (b) track('ViewContent', { content_ids: [b.id], content_type: 'product', content_name: b.title, value: SHOP.PRICE, currency: 'ILS' });
  }
  if (getConsent() === 'yes') { loadPixel(); trackPage(); } else if (getConsent() !== 'no') consentBar();
  // «Изменить выбор про cookie» on the privacy page: forget the choice, drop Meta's cookie and ask again
  document.addEventListener('click', function (e) {
    if (!e.target.closest('[data-consent-reset]')) return;
    setConsent(null);
    ['', '; domain=.' + location.hostname.replace(/^www\./, '')].forEach(function (d) { document.cookie = '_fbp=; Max-Age=0; path=/' + d; });
    location.reload();
  });

  /* ---------- WhatsApp: which ad brought this visitor ----------
     Every WhatsApp button gets a short code on the first line of its message (код: TL), so the seller sees in the chat
     which ad the buyer came from, and the click counts as Contact in the pixel (consented visitors only). */
  var AD_CODES = { 'sales-totah-long': 'TL', 'sales-totah': 'T', 'retarget': 'R', 'sales-gift': 'G', 'sales-detective': 'D', 'sales': 'S', 'ad1': 'A1', 'ad2': 'A2', 'ad3': 'A3' };
  function adCode() {
    var s = ''; try { s = sessionStorage.getItem(SRC_KEY) || ''; } catch (e) {}
    if (!s || s === 'прямой заход') return '';
    var camp = s.split(' / ').pop();
    if (AD_CODES[camp]) return AD_CODES[camp];
    if (/^facebook \(/.test(s)) return 'F';
    return camp.replace(/^(www\.|m\.|l\.|lm\.)/, '').slice(0, 24);
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href*="wa.me/"]'); if (!a) return;
    var code = adCode();
    if (code) {
      try {
        var u = new URL(a.href), t = u.searchParams.get('text') || '', tag = '(код: ' + code + ')';
        if (t.indexOf('(код: ') === -1) { u.searchParams.set('text', tag + '\n' + (t || 'Здравствуйте! ')); a.href = u.toString(); }
      } catch (err) {}
    }
    if (!a.hasAttribute('data-cart-wa')) track('Contact', { content_name: 'whatsapp', content_category: code || 'direct' });
  }, true);

  /* ---------- covers ---------- */
  function coverHTML(b, lazy) {
    if (b.cover) return '<img src="assets/covers/thumb/' + b.cover + '.webp" srcset="assets/covers/thumb/' + b.cover + '.webp 480w, assets/covers/' + b.cover + '.webp 830w" sizes="(max-width:700px) 45vw, 320px" width="480" height="679" alt="Обложка: ' + esc(b.ru || b.title) + '"' + (lazy ? ' loading="lazy"' : '') + ' decoding="async">';
    var isHeb = b.series === 'hebrew';
    return '<div class="cv" role="img" aria-label="' + esc(b.title) + '"><small>Юрий Моор-Мурадов</small><b>' + esc(b.title) + '</b>' +
      (isHeb ? '<i>Занимательный</i><strong>ИВРИТ ' + b.vol + '</strong>' : '<i>' + esc(b.sub || '') + '</i>') +
      '<span class="cv-ph">[[обложка]]</span></div>';
  }
  // one spine design for every book: author, a clear title, the volume number for the series
  // one spine design for every book: the title, and its place on the shelf under a thin rule
  // the real spine, cut from the print cover (1800px tall); the drawn spine is only a fallback
  var SPINE_W = { debut: 166, heb: 179, isr: 165, nhd: 166, prig: 221, razg: 252, shp: 166, z1: 166, z2: 179, z3: 166, z4: 166, z5: 166, z6: 165, z7: 165, z8: 166 };
  function spineHTML(b, num) {
    if (b.spine && SPINE_W[b.spine]) return '<img src="assets/covers/' + b.spine + '-spine.webp" alt="" decoding="async">';
    return '<span class="sp"' + (b.rtl ? ' lang="he"' : '') + '><b>' + esc(b.title) + '</b><i>' + (num || b.vol || '') + '</i></span>';
  }
  function boxHTML(b, num) {
    return '<span class="box"><span class="f front">' + coverHTML(b) + '</span><span class="f back"></span>' +
      '<span class="f spine">' + spineHTML(b, num) + '</span><span class="f pages"></span><span class="f top"></span></span>';
  }
  function kicker(b) { return b.vol ? 'Занимательный иврит · часть ' + b.vol : (b.isNew ? 'Новая книга' : SERIES[b.series]); }

  /* ---------- the shelf ---------- */
  var ORDER = ['z1', 'z2', 'z3', 'z4', 'z5', 'z6', 'z7', 'z8', 'isr', 'razg', 'prig', 'debut', 'shp', 'nhd', 'heb'];
  var shelf = $('#shelf');
  if (shelf) {
    shelf.innerHTML = ORDER.map(function (id, i) {
      var b = byId[id]; if (!b) return '';
      return '<div class="bk' + (b.wide ? ' wide' : '') + '" role="listitem" style="--tone:' + b.tone + ';--i:' + i + '">' +
        '<a class="bk-btn" href="#books" data-book="' + b.id + '" aria-label="' + esc((b.ru || b.title) + ', открыть книгу') + '">' + boxHTML(b, i + 1) + '</a></div>';
    }).join('');

    /* The shelf is a slow conveyor (after Keren's reference): one book faces you in the middle,
       the row slides sideways, the cover turns back into a spine as the next book turns to face you.
       Books are a little untidy, like a real shelf: heights and thicknesses vary, a few lean. */
    var bks = $$('.bk', shelf), n = bks.length, sel = 0, G = 7, timer = 0, paused = false;
    // per-book character (stable, hand-picked so it looks natural, not random each load)
    var HF = [1, .97, 1, .95, .99, .96, 1, .98, .93, 1, .98, 1, .95, .97, .99];   // height factor
    var DF = [1.05, .9, 1, 1.1, .95, 1, 1.15, .9, 1, 1, 1.1, .95, 1.05, .85, 1];   // thickness factor
    var LEAN = { 3: -5, 7: 4, 12: -6 };                                               // degrees, books that lean
    function dims() {
      var w = shelf.clientWidth, phone = innerWidth <= 700;
      var H = phone ? Math.min(300, innerHeight * .48) : Math.min((w - 14 * G) / 2.6, innerHeight * .5);
      return bks.map(function (bk, j) {
        var wide = bk.classList.contains('wide');
        var h = wide ? H * .49 : H * HF[j % HF.length];
        var sw = SPINE_W[(byId[ORDER[j]] || {}).spine];
        var d = sw ? h * sw / 1800 : wide ? H * .055 : h * .11 * DF[j % DF.length]; // a real spine sets the real thickness
        return { h: h, d: d, w: wide ? h * 1.55 : h * .705, lean: LEAN[j] || 0 };
      });
    }
    function layout(instant) {
      // the order never changes: books stand 1 → 15 from left to right, the open one takes its cover width
      var D = dims(), W = shelf.clientWidth, pos = new Array(n);
      var rel = function (j) { return j - sel; };
      var slotW = function (j) { var s = D[j]; return j === sel ? s.w : s.d + (s.lean ? Math.abs(Math.sin(s.lean * Math.PI / 180)) * s.h * .9 : 0); };
      var x = 0;
      for (var j = 0; j < n; j++) { pos[j] = x + slotW(j) / 2; x += slotW(j) + G; }
      var total = x - G;
      // the row is centred; if it is wider than the shelf (phones) it slides to keep the open book in view
      var off = total <= W ? (W - total) / 2 : sel < 0 ? 12 : Math.min(0, Math.max(W - total, W / 2 - pos[sel]));
      for (j = 0; j < n; j++) pos[j] += off;
      // how far a finger may slide the row: until its first or last spine reaches the shelf edge
      var rowL = pos[0] - slotW(0) / 2, rowR = pos[n - 1] + slotW(n - 1) / 2;
      panMin = Math.min(0, W - 12 - rowR); panMax = Math.max(0, 12 - rowL);
      shelf.style.setProperty('--shelf-h', Math.max.apply(null, D.map(function (s) { return s.h; })) + 'px');
      bks.forEach(function (bk, j) {
        var s = D[j], r = rel(j), prev = parseFloat(bk.dataset.x || 'NaN'), nx = pos[j] - (r === 0 ? s.w : s.d) / 2;
                var wrap = false; // order is fixed, nothing wraps around
        bk.classList.toggle('jump', !!(instant || wrap));
        // each book is placed by its centre only (zero-width anchor), so the motion is one clean path;
        // the hit zone (--slot) updates instantly and never affects what you see
        var st = bk.style;
        st.setProperty('--h', s.h + 'px'); st.setProperty('--d', s.d + 'px'); st.setProperty('--w', s.w + 'px');
        st.setProperty('--lean', (r === 0 ? 0 : s.lean) + 'deg');
        st.setProperty('--slot', (r === 0 ? s.w : s.d) + 'px');
        st.width = '0px'; bk.dataset.px = pos[j]; st.transform = 'translateX(' + (pos[j] + pan).toFixed(1) + 'px)';
        bk.dataset.x = nx; bk.classList.toggle('open', r === 0);
        var a = $('.bk-btn', bk); a.tabIndex = r === 0 ? 0 : -1;
        if (wrap) { void bk.offsetWidth; bk.classList.remove('jump'); }
      });
    }
    var cap = $('#shelf-cap');
    function caption() {
      if (!cap) return; var b = byId[ORDER[sel]];
      cap.classList.add('swap');
      setTimeout(function () {
        // phones start with every book closed: the caption invites a tap instead of naming a book
        if (!b) { $('.sc-title', cap).textContent = 'Все книги на одной полке'; $('.sc-meta', cap).textContent = 'Нажмите на корешок, чтобы открыть книгу'; $('.sc-count', cap).textContent = n + ' книг'; $$('.sc-dots button', cap).forEach(function (d) { d.classList.remove('on'); }); cap.classList.remove('swap'); return; }
        $('.sc-title', cap).textContent = b.ru || b.title;
        $('.sc-meta', cap).textContent = b.vol ? 'Занимательный иврит · часть ' + b.vol : (b.isNew ? 'Новая книга' : SERIES[b.series]);
        $('.sc-count', cap).textContent = (sel + 1) + ' из ' + n;
        cap.style.setProperty('--tone', b.tone);
        $$('.sc-dots button', cap).forEach(function (d, k) { d.classList.toggle('on', k === sel); d.setAttribute('aria-current', k === sel ? 'true' : 'false'); });
        cap.classList.remove('swap');
      }, 260);
    }
    var stopped = false, browsing = false, pan = 0, panMin = 0, panMax = 0;
    // the books slide inside the shelf (the shelf itself clips, so it must stay put)
    function setPan(v) {
      pan = Math.min(panMax, Math.max(panMin, v));
      bks.forEach(function (bk) { if (bk.dataset.px) bk.style.transform = 'translateX(' + (+bk.dataset.px + pan).toFixed(1) + 'px)'; });
    }
    function go(j, user) { sel = (j + n) % n; browsing = false; setPan(0); layout(false); caption(); if (user && !stopped) play(); }
    function tick() { if (!paused && !browsing && !document.hidden) go(sel + 1); }
    function play() { clearInterval(timer); if (!reduce && !stopped && !isPhone()) timer = setInterval(tick, 5500); }
    var dots = cap && $('.sc-dots', cap);
    if (dots) {
      dots.innerHTML = ORDER.map(function (id, k) { return '<button type="button" aria-label="' + esc((byId[id].ru || byId[id].title)) + '"></button>'; }).join('');
      $$('button', dots).forEach(function (d, k) { d.addEventListener('click', function () { go(k, true); }); });
    }
    // on a phone the shelf is for browsing: no book is open and nothing moves until you tap a spine
    function isPhone() { return innerWidth <= 700; }
    if (isPhone()) sel = -1;
    layout(true); caption(); requestAnimationFrame(function () { bks.forEach(function (bk) { bk.classList.remove('jump'); }); });
    addEventListener('resize', function () { if (sel < 0 && !isPhone()) { sel = 0; caption(); } layout(true); });
    // a spine brings its book to the middle; the book in the middle opens
    shelf.addEventListener('click', function (e) {
      if (Math.abs(dx) > 8) { e.preventDefault(); e.stopPropagation(); dx = 0; return; } // that was a drag, not a tap
      var bk = e.target.closest('.bk'); if (!bk) return;
      var j = bks.indexOf(bk); if (j !== sel) { e.preventDefault(); e.stopPropagation(); go(j, true); }
    }, true);
    shelf.addEventListener('pointerenter', function () { paused = true; });
    shelf.addEventListener('pointerleave', function () { paused = false; play(); }); // a full pause after you leave
    shelf.addEventListener('focusin', function () { paused = true; });
    shelf.addEventListener('focusout', function () { paused = false; play(); });
    // drag on touch: the row slides under the finger and stays where it is left, so you can read the spines;
    // nothing opens and the conveyor waits; a tap on a spine turns that book to face you
    // (the shelf has touch-action: pan-y, so a sideways drag is ours and a vertical one still scrolls the page)
    var sx = null, sy = 0, dx = 0, dragging = false, pan0 = 0;
    shelf.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse') return;
      sx = e.clientX; sy = e.clientY; dx = 0; dragging = false; paused = true; pan0 = pan;
    });
    shelf.addEventListener('pointermove', function (e) {
      if (sx == null) return;
      dx = e.clientX - sx;
      if (!dragging && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - sy)) {
        dragging = true; browsing = true; clearInterval(timer); shelf.classList.add('dragging'); try { shelf.setPointerCapture(e.pointerId); } catch (er) {}
        // an open book turns back into its spine, and the row stays where it is under the finger
        if (sel >= 0 && isPhone()) {
          var was = bks[sel], x0 = +was.dataset.px;
          sel = -1; shelf.classList.remove('dragging'); layout(false); caption(); shelf.classList.add('dragging');
          pan0 += x0 - +was.dataset.px;
        }
      }
      if (dragging) setPan(pan0 + dx);
    });
    function endDrag() {
      if (sx == null) return;
      sx = null; paused = false;
      if (!dragging) return;
      dragging = false; shelf.classList.remove('dragging');
    }
    shelf.addEventListener('pointerup', endDrag);
    shelf.addEventListener('pointercancel', endDrag);
    // controls (also the WCAG pause for moving content)
    var ctr = $('#shelf-ctrl');
    if (ctr) {
      $('[data-prev]', ctr).addEventListener('click', function () { go(sel - 1, true); });
      $('[data-next]', ctr).addEventListener('click', function () { go(sel + 1, true); });
      var pp = $('[data-pause]');
      pp.addEventListener('click', function () {
        var stop = pp.getAttribute('aria-pressed') !== 'true'; pp.setAttribute('aria-pressed', String(stop));
        pp.setAttribute('aria-label', stop ? 'Продолжить' : 'Пауза'); pp.firstChild.textContent = stop ? '▶' : '❚❚';
        stopped = stop; if (stop) clearInterval(timer); else play();
      });
      if (reduce) { stopped = true; pp.setAttribute('aria-pressed', 'true'); pp.setAttribute('aria-label', 'Продолжить'); pp.firstChild.textContent = '▶'; }
    }
    // run only while the shelf is on screen
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) {
      if (en[0].isIntersecting && !stopped) play(); else clearInterval(timer);
    }).observe(shelf);
    else play();
  }

  /* ---------- catalog ---------- */
  var grid = $('#grid');
  var ICON_BOOK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zm0 0v13"/></svg>';
  var ICON_PDF = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="2"/><path d="M10.5 18.5h3"/></svg>';
  var ICON_CART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2.2l2.3 11h10.2l2-8H6.4"/><circle cx="9.5" cy="19.5" r="1.3"/><circle cx="16.5" cy="19.5" r="1.3"/></svg>';
  var ICON_WA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8.2 19z"/><path d="M9.2 8.6c.2 2.7 2.2 4.9 5 5.6l1-1.1-1.6-1-1 .6c-.9-.4-1.6-1.1-2-2l.6-1-1-1.6z"/></svg>';
  var ICON_HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/></svg>';
  var ICON_GLASSES = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6.5" cy="14" r="3.5"/><circle cx="17.5" cy="14" r="3.5"/><path d="M10 14c1.2-1 2.8-1 4 0M3 14 4.5 7.5M21 14l-1.5-6.5"/></svg>';
  var SERIES_TAG = { hebrew: 'Иврит', detective: 'Детективы', other: 'Израиль' };
  var fav = []; try { fav = JSON.parse(localStorage.getItem('ymm-fav') || '[]'); } catch (e) {}
  if (grid) {
    var list = BOOKS.slice().sort(function (a, b) {
      var o = { other: 0, hebrew: 1, detective: 2 };
      if (a.isNew) return -1; if (b.isNew) return 1;
      return (o[a.series] - o[b.series]) || ((a.vol || 0) - (b.vol || 0));
    });
    grid.innerHTML = list.map(function (b) { return cardHTML(b, true); }).join('');
  }
  // one catalog card; the book pages reuse it for «Ещё книги» (without the scroll reveal, which is set up before they render)
  function cardHTML(b, reveal) {
      // cover and title open the book; the two price buttons put it straight into the cart
      var meta = b.vol ? 'Часть ' + b.vol : (b.isNew ? 'Новинка' : b.series === 'detective' ? 'Детектив' : b.rtl ? 'На иврите' : b.wide ? 'Разговорник' : 'Книга');
      return '<article class="card r' + (reveal ? '' : ' in') + (b.wide ? ' wide' : '') + (fav.indexOf(b.id) > -1 ? ' faved' : '') + '" data-id="' + b.id + '" data-series="' + b.series + '" style="--tone:' + b.tone + ';--r:' + (b.wide ? '1.5584' : '.7069') + '">' +
        '<div class="card-stage">' +
        '<a class="card-cv" href="' + bookHref(b.id) + '" aria-label="' + esc((b.ru || b.title) + ', подробнее') + '">' +
          '<span class="cvi">' + coverHTML(b, true) +
            '<span class="cvb" aria-hidden="true"><b>' + esc(b.title) + '</b><span>' + esc(b.text[0]) + '</span><i>Юрий Моор-Мурадов</i></span>' +
          '</span></a>' +
        '<div class="card-acts">' +
          '<button type="button" data-fav="' + b.id + '" aria-pressed="' + (fav.indexOf(b.id) > -1) + '" aria-label="В избранное: ' + esc(b.title) + '">' + ICON_HEART + '<em>В избранное</em></button>' +
          '<button type="button" data-flip aria-pressed="false" aria-label="Обратная сторона обложки">' + ICON_GLASSES + '<em>Оборот книги</em></button>' +
        '</div></div>' +
        '<h3 class="card-t"' + (b.rtl ? ' dir="rtl" lang="he"' : '') + '><a href="' + bookHref(b.id) + '">' + esc(b.title) + '</a></h3>' +
        '<p class="card-tags"><span class="tag">' + esc(b.rtl ? 'На иврите' : b.wide ? 'Разговорник' : (SERIES_TAG[b.series] || 'Книга')) + '</span>' + (b.vol || b.isNew ? '<span class="tag soft">' + esc(meta) + '</span>' : '') + '</p>' +
        (printLow(b) ? '<p class="stock-tag">' + LOW_TXT + '</p>' : printOut(b) ? '<p class="stock-tag out">Только цифровая копия</p>' : '') +
        '<div class="card-foot"><span class="card-pr">' + (printOut(b) ? '<b>' + SHOP.PDF_PRICE + ' ₪</b><small>Цифровая копия</small>' : '<b>' + SHOP.PRICE + ' ₪</b>' + (b.pdf ? '<small>Цифровая копия ' + SHOP.PDF_PRICE + ' ₪</small>' : '')) + '</span><button type="button" class="card-buy-btn" data-qb="' + b.id + '" aria-label="Купить: ' + esc(b.title) + '">' + ICON_CART + '</button></div>' +
        '</article>';
  }
  window.YMcard = function (b) { return cardHTML(b, false); };
  // pre-built pages (book pages, the static catalog) get the stock state too
  function applyStock() {
    BOOKS.forEach(function (b) {
      if (!printLow(b) && !printOut(b)) return;
      $$('.card[data-id="' + b.id + '"]').forEach(function (c) {
        if ($('.stock-tag', c)) return;
        var tags = $('.card-tags', c); if (!tags) return;
        var t = document.createElement('p'); t.className = 'stock-tag' + (printOut(b) ? ' out' : ''); t.textContent = printOut(b) ? 'Только цифровая копия' : LOW_TXT;
        tags.parentNode.insertBefore(t, tags.nextSibling);
        if (printOut(b)) { var pr = $('.card-pr', c); if (pr) pr.innerHTML = '<b>' + SHOP.PDF_PRICE + ' ₪</b><small>Цифровая копия</small>'; }
      });
      $$('.pg-fmt [data-add="' + b.id + '|print"]').forEach(function (btn) {
        var box = btn.closest('.pg-fmt'); if (box.dataset.stock) return; box.dataset.stock = '1';
        if (printOut(b)) { box.classList.add('pg-out'); $('b', box).textContent = OUT_TXT; $('small', box).textContent = 'Можно заказать цифровую копию'; btn.remove(); }
        else { var n = document.createElement('em'); n.className = 'stock-note'; n.textContent = LOW_TXT; box.insertBefore(n, $('b', box)); }
      });
    });
  }
  applyStock(); window.YMstock = applyStock;
  function filter(f) {
    $$('.tabs [role=tab]').forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.f === f)); });
    $$('.card', grid).forEach(function (c) { c.hidden = !(f === 'all' || c.dataset.series === f || (f === 'fav' && fav.indexOf(c.dataset.id) > -1)); });
  }

  /* ---------- card actions: quick buy, favourites, back of the book ---------- */
  var favTab = $('.tabs [data-f=fav]');
  function favUI() {
    if (favTab) { favTab.hidden = !fav.length; favTab.querySelector('b').textContent = fav.length; }
    $$('[data-fav-count]').forEach(function (b) { b.textContent = fav.length; b.hidden = !fav.length; });
    $$('[data-fav-open]').forEach(function (b) { b.classList.toggle('on', fav.length > 0); });
  }
  $$('[data-fav-open]').forEach(function (b) { b.addEventListener('click', function () {
    if (!fav.length) { toast('Нажмите ♥ на обложке, чтобы отложить книгу'); return; }
    // inner pages have no catalog: go to the home page catalog with the favourites shown
    if (!grid) { location.href = './?fav=1#books'; return; }
    filter('fav'); var s = $('#books'); if (s) s.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  }); });
  favUI();
  if (grid && fav.length && /[?&]fav=1/.test(location.search)) filter('fav');
  var qb = null, qbCard = null, qbDim = document.createElement('div'); qbDim.className = 'qb-dim'; document.body.appendChild(qbDim);
  function qbClose() {
    if (!qb) return; var card = qbCard, el = qb; qb = null;
    card.classList.remove('qb-on'); el.classList.remove('on'); qbDim.classList.remove('on');
    setTimeout(function () { el.remove(); }, 260); var t = $('[data-qb]', card); if (t) t.focus({ preventScroll: true });
  }
  function qbOpen(card, b) {
    qbClose();
    var pdfPrice = SHOP.PDF_PRICE ? SHOP.PDF_PRICE + ' ₪' : '<i class="ph">[[цена]]</i>';
    var el = document.createElement('div'); el.className = 'qb'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Купить: ' + b.title);
    el.innerHTML = '<button type="button" class="qb-x" data-qb-close aria-label="Закрыть">×</button>' +
      '<h4' + (b.rtl ? ' dir="rtl" lang="he"' : '') + '>' + esc(b.title) + '</h4>' +
      '<p class="qb-by">Юрий Моор-Мурадов</p>' +
      (b.pages ? '<button type="button" class="qb-link" data-read="' + b.id + '">Читать отрывок</button>' : '') +
      '<div class="qb-fmts' + (b.pdf ? '' : ' one') + '">' +
        (printOut(b) ? '<div class="qb-f qb-out"><span>' + ICON_BOOK + 'Печатная книга</span><b>' + OUT_TXT + '</b><small>Можно заказать цифровую копию</small></div>' :
        '<div class="qb-f main"><span>' + ICON_BOOK + 'Печатная книга</span><b>' + SHOP.PRICE + ' ₪</b><small>' + (printLow(b) ? '<em class="stock-note">' + LOW_TXT + '</em> · ' : '') + '+ доставка ' + SHOP.SHIPPING + ' ₪</small>' +
          '<button type="button" class="qb-add" data-add="' + b.id + '|print">' + ICON_CART + 'В корзину</button></div>') +
        (b.pdf ? '<div class="qb-f"><span>' + ICON_PDF + 'Цифровая копия</span><b>' + pdfPrice + '</b><small>на e-mail</small>' +
          '<button type="button" class="qb-add" data-add="' + b.id + '|pdf">' + ICON_CART + 'В корзину</button></div>' : '') +
      '</div>' +
      '<a class="qb-more" href="' + bookHref(b.id) + '">Подробнее о книге</a>';
    // one centred window (a bottom sheet on phones)
    var sheet = true; if (sheet) el.classList.add('sheet');
    (sheet ? document.body : $('.card-stage', card)).appendChild(el); qb = el; qbCard = card; card.classList.add('qb-on'); qbDim.classList.add('on');
    requestAnimationFrame(function () { el.classList.add('on'); $('.qb-add', el).focus({ preventScroll: true }); });
  }
  document.addEventListener('click', function (e) {
    var q = e.target.closest('[data-qb]'), f = e.target.closest('[data-fav]'), fl = e.target.closest('[data-flip]'), card = e.target.closest('.card');
    if (q) { qbOpen(card, byId[q.dataset.qb]); return; }
    if (e.target.closest('[data-qb-close]')) { qbClose(); return; }
    if (f) {
      var id = f.dataset.fav, k = fav.indexOf(id), on = k < 0;
      if (on) fav.push(id); else fav.splice(k, 1);
      try { localStorage.setItem('ymm-fav', JSON.stringify(fav)); } catch (e2) {}
      f.setAttribute('aria-pressed', String(on)); card.classList.toggle('faved', on); favUI();
      toast(on ? 'Добавлено в избранное ♥' : 'Убрано из избранного');
      if (!on && favTab && favTab.getAttribute('aria-selected') === 'true') filter(fav.length ? 'fav' : 'all');
      return;
    }
    if (fl) { var flipped = card.classList.toggle('flip'); fl.setAttribute('aria-pressed', String(flipped)); return; }
    var rd = e.target.closest('[data-read]');
    if (rd && reader) { cur = byId[rd.dataset.read]; qbClose(); rp = 0; drawSpread(); reader.showModal(); }
  });
  grid && grid.addEventListener('mouseleave', function (e) { $$('.card.flip', grid).forEach(function (c) { c.classList.remove('flip'); $('[data-flip]', c).setAttribute('aria-pressed', 'false'); }); });
  qbDim.addEventListener('click', qbClose);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && qb) qbClose(); });
  document.addEventListener('click', function (e) { if (qb && e.target.closest('[data-book]') && qb.contains(e.target)) qbClose(); });
  $$('.tabs [role=tab]').forEach(function (t) { t.addEventListener('click', function () { filter(t.dataset.f); }); });
  $$('[data-filter]').forEach(function (a) { a.addEventListener('click', function () { filter(a.dataset.filter); }); });

  /* detective stack */
  var det = $('#det-books');
  if (det) det.innerHTML = ['debut', 'prig', 'shp', 'heb'].map(function (id) {
    var b = byId[id]; return '<a class="dbk" href="#books" data-book="' + id + '" style="--tone:' + b.tone + '" aria-label="' + esc(b.ru || b.title) + '">' + coverHTML(b, true) + '</a>';
  }).join('');

  /* ---------- book dialog ---------- */
  var dlg = $('#bookdlg'), cur = null;
  function openBook(id) {
    var b = byId[id]; if (!b || !dlg || !dlg.showModal) return;
    cur = b;
    var box = $('#bd-3d'); box.className = 'bd-3d' + (b.wide ? ' wide' : ''); box.style.setProperty('--tone', b.tone); box.innerHTML = boxHTML(b);
    $('#bd-series').textContent = kicker(b);
    var t = $('#bd-title'); t.textContent = b.title;
    if (b.rtl) { t.setAttribute('dir', 'rtl'); t.setAttribute('lang', 'he'); } else { t.removeAttribute('dir'); t.removeAttribute('lang'); }
    $('#bd-sub').textContent = b.ru ? b.ru + (b.sub ? ' · ' + b.sub : '') : (b.or ? 'или ' + b.or : (b.sub || ''));
    $('#bd-text').innerHTML = b.text.map(function (p) { return '<p>' + esc(p).replace(/\[\[(.+?)\]\]/g, '<span class="ph">[[$1]]</span>') + '</p>'; }).join('');
    var pdf = $('input[name=fmt][value=pdf]', dlg); pdf.disabled = !b.pdf;
    var pr = $('input[name=fmt][value=print]', dlg); pr.disabled = printOut(b);
    if (printOut(b) && b.pdf) pdf.checked = true; else pr.checked = true;
    var prs = pr.parentNode.querySelector('small'); if (prs) { if (!prs.dataset.orig) prs.dataset.orig = prs.textContent; prs.textContent = printOut(b) ? OUT_TXT : printLow(b) ? LOW_TXT + ' · ' + prs.dataset.orig : prs.dataset.orig; }
    $('#bd-pdfprice').innerHTML = b.pdf ? (SHOP.PDF_PRICE ? SHOP.PDF_PRICE + ' ₪, на e-mail' : '<span class="ph">[[цена]]</span>') : 'скоро';
    var rd = $('#bd-read'); rd.hidden = !b.pages;
    $('#bd-wa').href = 'https://wa.me/' + SHOP.PHONE + '?text=' + encodeURIComponent('Здравствуйте! Вопрос о книге «' + (b.ru || b.title) + '»: ');
    dlg.showModal();
    document.documentElement.classList.add('lock');
  }
  if (dlg) {
    dlg.addEventListener('close', function () { document.documentElement.classList.remove('lock'); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  }
  $$('[data-close]').forEach(function (x) { x.addEventListener('click', function () { x.closest('dialog').close(); }); });
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-book]');
    if (a) { e.preventDefault(); openBook(a.dataset.book); }
  });

  /* ---------- excerpt reader ---------- */
  var reader = $('#reader'), rp = 0;
  function spreadSize() { return innerWidth > 700 ? 2 : 1; }
  function drawSpread() {
    var n = cur.pages, s = spreadSize(), html = '';
    for (var k = rp; k < Math.min(rp + s, n); k++) html += '<img src="assets/pages/' + cur.id + '-' + (k + 1) + '.webp" alt="Страница ' + (k + 1) + ' отрывка">';
    $('#spread').innerHTML = html;
    $('#rd-pos').textContent = (rp + 1) + (s > 1 && rp + 1 < n ? '-' + Math.min(rp + s, n) : '') + ' из ' + n;
    $('#rd-prev').disabled = rp === 0; $('#rd-next').disabled = rp + s >= n;
  }
  // inner pages (book.html) open the excerpt reader through this
  window.YM = { read: function (id) { cur = byId[id]; if (!cur || !cur.pages) return; rp = 0; drawSpread(); reader.showModal(); } };
  var rdBtn = $('#bd-read');
  if (rdBtn) rdBtn.addEventListener('click', function () { if (!cur || !cur.pages) return; rp = 0; drawSpread(); reader.showModal(); });
  if (reader) {
    $('#rd-prev').addEventListener('click', function () { rp = Math.max(0, rp - spreadSize()); drawSpread(); });
    $('#rd-next').addEventListener('click', function () { rp += spreadSize(); drawSpread(); });
    reader.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') $('#rd-next').click(); if (e.key === 'ArrowLeft') $('#rd-prev').click(); });
    reader.addEventListener('click', function (e) { if (e.target === reader) reader.close(); });
  }

  /* ---------- cart ---------- */
  var KEY = 'ymm-cart', cart = [];
  try { cart = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { cart = []; }
  // whatever was stored, keep only known books, a known format and a sane quantity
  cart = (Array.isArray(cart) ? cart : []).filter(function (c) { return c && byId[c.id]; })
    .map(function (c) { return { id: c.id, fmt: c.fmt === 'pdf' ? 'pdf' : 'print', q: Math.max(1, Math.min(50, parseInt(c.q, 10) || 1)) }; })
    .filter(function (c) { return !(c.fmt === 'print' && printOut(byId[c.id])); });
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {} }
  function priceOf(c) { return c.id === 'test' ? 1 : c.fmt === 'pdf' ? SHOP.PDF_PRICE : SHOP.PRICE; }
  function toast(t) { var el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove('on'); }, 1800); }
  function renderCart() {
    var n = cart.reduce(function (s, c) { return s + c.q; }, 0);
    $$('[data-cart-count]').forEach(function (b) { b.textContent = n; b.hidden = !n; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); });
    var ul = $('#cart-list'); if (!ul) return;
    ul.innerHTML = cart.map(function (c, k) {
      var b = byId[c.id], p = priceOf(c);
      return '<li class="ci" style="--tone:' + b.tone + '"><div class="th">' + coverHTML(b, true) + '</div><div><b>' + esc(b.ru || b.title) + '</b><small>' +
        (c.fmt === 'pdf' ? 'Цифровая копия' : 'Печатная') + ' · ' + (p ? p * c.q + ' ₪' : '[[цена]]') + '</small></div>' +
        '<div class="qty"><button type="button" data-q="-1" data-k="' + k + '" aria-label="Меньше">−</button><span>' + c.q + '</span><button type="button" data-q="1" data-k="' + k + '" aria-label="Больше">+</button></div></li>';
    }).join('');
    $('#cart-empty').hidden = !!cart.length; $('#cart-foot').hidden = !cart.length;
    var sum = 0, unknown = false, hasPrint = false, hasPdf = false;
    cart.forEach(function (c) { var p = priceOf(c); if (p) sum += p * c.q; else unknown = true; if (c.fmt === 'pdf') hasPdf = true; else hasPrint = true; });
    // the address is asked only for printed books sent by post, the e-mail only for a digital copy
    var pickup = !!document.querySelector('#checkout [name=delivery][value=pickup]:checked');
    // cash is offered only for printed books collected in Beer Yaakov
    var cashBox = document.querySelector('#checkout [data-cash]');
    if (cashBox) { var cashOk = hasPrint && pickup; cashBox.hidden = !cashOk;
      if (!cashOk && $('input', cashBox).checked) $('#checkout [name=pay][value=card]').checked = true; }
    var payNow = !!document.querySelector('#checkout [name=pay]:checked:not([value=cash])');
    var payCash = !!document.querySelector('#checkout [name=pay][value=cash]:checked');
    // printed books by post: one flat postage per order, shown as its own line above the total; pickup is free
    var ship = hasPrint && !pickup ? (SHOP.SHIPPING || 0) : 0, shipEl = $('#cart-ship');
    if (!shipEl) { shipEl = document.createElement('p'); shipEl.className = 'cart-ship'; shipEl.id = 'cart-ship'; $('.cart-sum').insertAdjacentElement('beforebegin', shipEl); }
    shipEl.hidden = !hasPrint;
    shipEl.innerHTML = '<span>' + (pickup ? 'Самовывоз в Беэр-Якове' : 'Доставка почтой') + '</span><b>' + (pickup ? 'бесплатно' : ship + ' ₪') + '</b>';
    $('#cart-sum').textContent = (sum + ship) + ' ₪' + (unknown ? ' + цифровая копия' : '');
    $('#cart-note').textContent = payNow ? 'После кнопки «Оформить» откроется защищённая страница оплаты (Morning). Чек придёт на e-mail. ' +
      (hasPdf ? 'Цифровая копия придёт на e-mail сразу после оплаты; после отправки файла отменить покупку цифровой копии нельзя.' : 'Печатные книги отправим в ближайшие дни.') :
      payCash ? 'Оплата наличными при получении в Беэр-Якове. Мы свяжемся с вами, чтобы договориться о времени.' + (hasPdf ? ' Цифровая копия придёт на e-mail после оплаты.' : '') :
      'Сейчас платить не нужно: мы свяжемся с вами, подтвердим заказ, и вы оплатите через Bit или банковским переводом. ' +
      (hasPdf ? 'Цифровая копия придёт на e-mail после оплаты. После отправки файла отменить покупку цифровой копии нельзя, до отправки можно бесплатно.' : '');
    // order in WhatsApp instead of the form: the cart goes into the message, the buyer only presses send
    var waBox = $('#cart-wa');
    if (!waBox && $('#checkout')) {
      waBox = document.createElement('div'); waBox.className = 'cart-wa'; waBox.id = 'cart-wa';
      waBox.innerHTML = '<a class="btn solid sm" target="_blank" rel="noopener" data-cart-wa>' + ICON_WA + 'Заказать в WhatsApp</a>' +
        '<p>Без формы: откроется WhatsApp с вашим заказом, останется только отправить. Или заполните форму ниже.</p>';
      $('#checkout').insertAdjacentElement('beforebegin', waBox);
      $('[data-cart-wa]', waBox).addEventListener('click', function () {
        track('Contact', { content_ids: cart.map(function (c) { return c.id; }), content_type: 'product', currency: 'ILS', content_name: 'whatsapp-cart', content_category: adCode() || 'direct' });
      });
    }
    if (waBox && cart.length) {
      var waLines = cart.map(function (c) { var b = byId[c.id]; return '• ' + (b.ru || b.title) + ' (' + (c.fmt === 'pdf' ? 'цифровая копия' : 'печатная') + ') × ' + c.q + ' - ' + priceOf(c) * c.q + ' ₪'; });
      if (ship) waLines.push('• Доставка почтой - ' + ship + ' ₪');
      if (hasPrint && pickup) waLines.push('• Самовывоз в Беэр-Якове');
      $('[data-cart-wa]', waBox).href = 'https://wa.me/' + SHOP.PHONE + '?text=' + encodeURIComponent('Здравствуйте! Хочу заказать книги Юрия Моор-Мурадова:\n' + waLines.join('\n') + '\nИтого: ' + (sum + ship) + ' ₪');
    }
    $$('#checkout [data-need]').forEach(function (l) {
      var on = l.dataset.need === 'email' ? hasPdf || payNow : l.dataset.need === 'post' ? hasPrint && !pickup : hasPrint;
      l.hidden = !on; $$('input', l).forEach(function (i) { i.required = on && !i.hasAttribute('data-opt'); });
    });
    var emLbl = $('#checkout [data-need=email] span');
    var legal = $('#checkout .cart-legal');
    if (legal) { if (!legal.dataset.later) legal.dataset.later = legal.innerHTML;
      legal.innerHTML = payCash ? 'Оплата наличными при самовывозе. Оформляя заказ, вы соглашаетесь с <a href="terms">условиями покупки</a> и <a href="privacy">политикой конфиденциальности</a>.' : payNow ? 'Оплата на защищённой странице Morning (платёжный сервис Grow); данные карты мы не видим и не храним. Оформляя заказ, вы соглашаетесь с <a href="terms">условиями покупки</a> и <a href="privacy">политикой конфиденциальности</a>.' : legal.dataset.later; }
    if (emLbl) emLbl.textContent = payNow ? (hasPdf ? 'E-mail для чека и цифровой копии' : 'E-mail для чека') : 'E-mail для цифровой копии';
    coCheck();
  }
  function add(id, fmt) {
    if (fmt === 'print' && printOut(byId[id])) { toast(OUT_TXT + '. Можно заказать цифровую копию'); return; }
    var c = cart.filter(function (x) { return x.id === id && x.fmt === fmt; })[0];
    if (c) c.q++; else cart.push({ id: id, fmt: fmt, q: 1 });
    var th = $('#cart-thanks'); if (th) th.hidden = true;
    save(); renderCart(); toast('Добавлено в корзину ✓');
    track('AddToCart', { content_ids: [id], content_type: 'product', value: fmt === 'pdf' ? SHOP.PDF_PRICE : SHOP.PRICE, currency: 'ILS' });
  }
  // the hidden test: a small fixed button that puts the 1 ₪ item into the cart
  if (PAYTEST) {
    var tb = document.createElement('button'); tb.type = 'button'; tb.className = 'paytest-btn'; tb.textContent = 'Тест: товар за 1 ₪ в корзину';
    tb.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9999;padding:10px 14px;border-radius:20px;border:0;background:#6b6f80;color:#fff;font:600 14px Arial,sans-serif;cursor:pointer';
    tb.addEventListener('click', function () { if (!cart.some(function (c) { return c.id === 'test'; })) add('test', 'pdf'); else toast('Уже в корзине'); });
    document.body.appendChild(tb);
  }
  // price buttons on the catalog cards
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-add]'); if (!btn) return;
    var p = btn.dataset.add.split('|'); add(p[0], p[1]);
    btn.classList.add('done'); setTimeout(function () { btn.classList.remove('done'); }, 1400);
    // show the next step right away (quick-buy sheet or book page) instead of leaving the buyer to find the cart
    var fm = btn.closest('.qb-fmts, .pg-fmts'); if (fm) goCart(fm);
  });
  function goCart(after) {
    var box = after.parentNode; if ($('.qb-go', box)) return;
    var go = document.createElement('button'); go.type = 'button'; go.className = 'qb-go'; go.setAttribute('data-go-cart', '');
    go.innerHTML = 'Оформить заказ <span aria-hidden="true">→</span>';
    after.insertAdjacentElement('afterend', go); go.focus({ preventScroll: true });
    // on a short phone the button lands below the fold: bring it into view
    setTimeout(function () { var r = go.getBoundingClientRect(); if (r.bottom > innerHeight - 70) go.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }); }, 60);
  }
  document.addEventListener('click', function (e) { if (e.target.closest('[data-go-cart]')) { qbClose(); if (dlg && dlg.open) dlg.close(); openCart(); } });
  var addBtn = $('#bd-add');
  if (addBtn) addBtn.addEventListener('click', function () {
    var fmt = $('input[name=fmt]:checked', dlg).value; add(cur.id, fmt); goCart(addBtn);
    addBtn.textContent = 'В корзине ✓'; setTimeout(function () { addBtn.textContent = 'В корзину'; }, 1500);
  });
  var cartEl = $('#cart'), scrim = $('#scrim'), lastFocus = null;
  function openCart() {
    lastFocus = document.activeElement; cartEl.hidden = false; scrim.hidden = false;
    requestAnimationFrame(function () { cartEl.classList.add('open'); $('.x', cartEl).focus(); });
    document.documentElement.classList.add('lock');
  }
  function closeCart() {
    cartEl.classList.remove('open'); scrim.hidden = true; document.documentElement.classList.remove('lock');
    setTimeout(function () { cartEl.hidden = true; }, reduce ? 0 : 450); if (lastFocus) lastFocus.focus();
  }
  $$('[data-cart-open]').forEach(function (b) { b.addEventListener('click', function () { if (dlg && dlg.open) dlg.close(); openCart(); }); });
  // the hidden test link ?paytest=yuri2412&add=test: only the 1 ₪ item in the cart, and the cart open
  if (PAYTEST && /[?&]add=test\b/.test(location.search)) { cart = [{ id: 'test', fmt: 'pdf', q: 1 }]; save(); renderCart(); openCart(); }
  document.addEventListener('click', function (e) { if (e.target.closest('[data-cart-close]')) closeCart(); });
  if (scrim) scrim.addEventListener('click', closeCart);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && cartEl && !cartEl.hidden) closeCart(); });
  if (cartEl) cartEl.addEventListener('click', function (e) {
    var q = e.target.closest('[data-q]'); if (!q) return;
    var c = cart[+q.dataset.k]; c.q += +q.dataset.q; if (c.q < 1) cart.splice(+q.dataset.k, 1); save(); renderCart();
  });
  var co = $('#checkout');
  // printed books: by post (address needed) or picked up in Beer Yaakov (no address)
  if (co && !$('[name=delivery]', co)) {
    var dv = document.createElement('fieldset'); dv.className = 'co-deliv'; dv.dataset.need = 'print';
    dv.innerHTML = '<legend>Как получить печатную книгу</legend>' +
      '<label><input type="radio" name="delivery" value="post" checked> Почтой, ' + SHOP.SHIPPING + ' ₪</label>' +
      '<label><input type="radio" name="delivery" value="pickup"> Самовывоз в Беэр-Якове, бесплатно</label>';
    var addrBox = $('.co-addr', co); addrBox.dataset.need = 'post'; co.insertBefore(dv, addrBox);
    dv.addEventListener('change', renderCart);
  }
  // paying on the site (card or Bit on Morning's page) appears only once SHOP.ONLINE_PAY is switched on
  if (co && SHOP.ONLINE_PAY && !$('[name=pay]', co)) {
    var pf = document.createElement('fieldset'); pf.className = 'co-deliv co-pay';
    pf.innerHTML = '<legend>Оплата</legend>' +
      '<label><input type="radio" name="pay" value="card" checked> Картой сейчас</label>' +
      '<label><input type="radio" name="pay" value="bit"> Через Bit сейчас</label>' +
      '<label data-cash hidden><input type="radio" name="pay" value="cash"> Наличными при самовывозе</label>';
    co.insertBefore(pf, $('[data-need=email]', co) || $('button[type=submit]', co));
    pf.addEventListener('change', renderCart);
  }
  // consent to the terms: a checkbox with links, required before ordering (also a condition of the card clearing)
  if (co && !$('[name=agree]', co)) {
    var ag = document.createElement('label'); ag.className = 'co-agree';
    ag.innerHTML = '<input type="checkbox" name="agree" value="1" required> <span>Мне есть 18 лет, я прочитал(а) и принимаю <a href="terms" target="_blank">условия покупки</a> и <a href="privacy" target="_blank">политику конфиденциальности</a></span>';
    co.insertBefore(ag, $('button[type=submit]', co));
  }
  // the button stays dimmed until every required field is filled in
  var coBtn = co && $('button[type=submit]', co), coErr = $('#cart-err');
  function coCheck() {
    var ph = co && $('[name=phone]', co);
    if (ph) ph.setCustomValidity((ph.value.match(/\d/g) || []).length >= 9 ? '' : 'phone');
    if (coBtn) coBtn.classList.toggle('off', !co.checkValidity());
  }
  // a fixed field loses its mark; once no field is marked, the "please check" note goes too
  // the first field touched in the order form counts as starting the checkout
  if (co) co.addEventListener('focusin', function () { track('InitiateCheckout', { num_items: cart.reduce(function (n, c) { return n + c.q; }, 0), currency: 'ILS' }); }, { once: true });
  if (co) { co.addEventListener('input', function (e) { if (e.target.removeAttribute) e.target.removeAttribute('aria-invalid'); if (coErr && !co.querySelector('[aria-invalid]') && /^Проверьте/.test(coErr.textContent)) coErr.hidden = true; coCheck(); }); new MutationObserver(coCheck).observe(co, { attributes: true, subtree: true, attributeFilter: ['hidden'] }); coCheck(); }
  // Cloudflare Turnstile (bot check) runs only once its site key is set in SHOP
  if (co && SHOP.TURNSTILE_SITEKEY) {
    var ts = document.createElement('div'); ts.className = 'cf-turnstile'; ts.dataset.sitekey = SHOP.TURNSTILE_SITEKEY; ts.dataset.language = 'ru'; ts.dataset.theme = 'light';
    ts.dataset.appearance = 'interaction-only'; // shown only when Cloudflare really needs the buyer to click
    coBtn.parentNode.insertBefore(ts, coBtn);
    var tsj = document.createElement('script'); tsj.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js'; tsj.async = true; tsj.defer = true; document.head.appendChild(tsj);
  }
  var FIELD_RU = { name: 'имя и фамилия', phone: 'телефон (не меньше 9 цифр)', delivery: 'способ получения', pay: 'способ оплаты', agree: 'согласие с условиями покупки', email: 'e-mail', street: 'улица', house: 'дом', apt: 'квартира', city: 'город', zip: 'индекс', items: 'корзина', turnstile: 'проверка «я не робот»' };
  if (co) co.addEventListener('submit', function (e) {
    e.preventDefault();
    if (coBtn.classList.contains('busy')) return; // one order per click, even with a double Enter
    coErr.hidden = true; $$('[aria-invalid]', co).forEach(function (i) { i.removeAttribute('aria-invalid'); });
    // a phone needs at least 9 digits, not just 9 signs
    var ph = $('[name=phone]', co); ph.setCustomValidity((ph.value.match(/\d/g) || []).length >= 9 ? '' : 'phone');
    // say what is missing in Russian, next to the button, and mark those fields (no browser popup in another language)
    var bad = $$('input', co).filter(function (i) { return i.name && i.name !== 'website' && !i.closest('[hidden]') && !i.checkValidity(); });
    if (bad.length) {
      var names = []; bad.forEach(function (i) { i.setAttribute('aria-invalid', 'true'); var n = FIELD_RU[i.name] || i.name; if (names.indexOf(n) < 0) names.push(n); });
      coErr.textContent = 'Проверьте, пожалуйста: ' + names.join(', ') + '.'; coErr.hidden = false; bad[0].focus(); return;
    }
    var d = new FormData(co);
    // the order as text lines with the total: used by the WhatsApp buttons on the thanks screen and on a failed send
    var ship = cart.some(function (c) { return c.fmt !== 'pdf'; }) && d.get('delivery') !== 'pickup' ? (SHOP.SHIPPING || 0) : 0, sum = ship;
    var lines = cart.map(function (c) { var b = byId[c.id], s = priceOf(c) * c.q; sum += s;
      return '• ' + (b.ru || b.title) + ' (' + (c.fmt === 'pdf' ? 'цифровая копия' : 'печатная') + ') × ' + c.q + ' - ' + s + ' ₪'; });
    if (ship) lines.push('• Доставка почтой - ' + ship + ' ₪');
    var fail = function (fields) {
      coBtn.classList.remove('busy');
      if (!fields || !fields.length || fields.indexOf('turnstile') > -1) {
        // the bot check failed (often inside the Facebook or Instagram browser) or the server is down:
        // nothing for the buyer to fix, so the whole order goes to WhatsApp in one tap and is not lost
        var hasPdf = cart.some(function (c) { return c.fmt === 'pdf'; }), hasPrint = cart.some(function (c) { return c.fmt !== 'pdf'; });
        var who = ['Имя: ' + (d.get('name') || ''), 'Телефон: ' + (d.get('phone') || '')];
        if (hasPrint) who.push(d.get('delivery') === 'pickup' ? 'Самовывоз в Беэр-Якове' :
          'Адрес: ' + [d.get('city'), d.get('street'), d.get('house'), !/^\s*(нет|-|—)?\s*$/i.test(d.get('apt') || '') && 'кв. ' + d.get('apt'), d.get('zip')].filter(Boolean).join(', '));
        if (hasPdf && d.get('email')) who.push('E-mail: ' + d.get('email'));
        var wa = 'https://wa.me/' + SHOP.PHONE + '?text=' + encodeURIComponent('Здравствуйте! Хочу заказать на сайте yurimoor.co.il:\n' + lines.join('\n') +
          '\nИтого: ' + sum + ' ₪\n' + who.join('\n'));
        coErr.innerHTML = 'Сайт не смог отправить заказ, извините. Нажмите кнопку: откроется WhatsApp с вашим заказом, его останется только отправить.' +
          '<a class="btn solid sm cart-err-wa" target="_blank" rel="noopener" href="' + esc(wa) + '">' + ICON_WA + 'Отправить заказ в WhatsApp</a>';
        coErr.hidden = false; $('.cart-err-wa', coErr).focus();
        if (window.turnstile) try { turnstile.reset(); } catch (er) {}
        return;
      }
      { // the server named what is wrong: say it and mark those fields
        fields.forEach(function (k) { var i = co.querySelector('[name="' + k + '"]'); if (i) i.setAttribute('aria-invalid', 'true'); });
        coErr.textContent = 'Проверьте, пожалуйста: ' + fields.map(function (k) { return FIELD_RU[k] || k; }).join(', ') + '.';
        var first = co.querySelector('[aria-invalid="true"]'); if (first) first.focus();
      }
      coErr.hidden = false;
      if (window.turnstile) try { turnstile.reset(); } catch (er) {}
    };
    var done = function (no) {
      no = /^YMBOOK-[A-Z0-9]+$/.test(no || '') ? no : '';
      // the order is already in the seller's mail; the thanks screen offers one tap to WhatsApp with the order and the chosen payment
      var waMsg = function (pay) {
        return 'https://wa.me/' + SHOP.PHONE + '?text=' + encodeURIComponent('Здравствуйте! Я оформил(а) заказ на сайте yurimoor.co.il' + (no ? ' (' + no + ')' : '') + ':\n' + lines.join('\n') +
          '\nИтого: ' + sum + ' ₪\nИмя: ' + (d.get('name') || '') + '\n\nХочу оплатить ' + pay + '.');
      };
      coBtn.classList.remove('busy'); co.reset();
      cart = []; save(); renderCart();
      var th = $('#cart-thanks'); th.hidden = false; $('#cart-empty').hidden = true;
      var thTitle = '<b>Спасибо, заказ' + (no ? ' ' + esc(no) : '') + ' принят!</b>';
      if (d.get('pay') === 'cash') th.innerHTML = thTitle + '<p>Оплата наличными при получении в Беэр-Якове. Мы свяжемся с вами по телефону или в WhatsApp, чтобы договориться о времени.</p>';
      else th.innerHTML = thTitle + '<p>Как вам удобнее оплатить? Нажмите, и откроется WhatsApp с готовым сообщением, его останется только отправить.</p>' +
        '<div class="th-pay"><a class="btn solid sm" target="_blank" rel="noopener" href="' + esc(waMsg('через Bit')) + '">' + ICON_WA + 'Через Bit</a>' +
        '<a class="btn ghost sm" target="_blank" rel="noopener" href="' + esc(waMsg('банковским переводом')) + '">' + ICON_WA + 'Банковским переводом</a></div>' +
        '<p class="th-or">Или просто дождитесь: мы сами свяжемся с вами по телефону или в WhatsApp.</p>';
      th.tabIndex = -1; th.focus(); // the form is gone: move focus to the thanks so screen readers announce it
    };
    if (d.get('website')) return done(); // spam trap
    // the order goes to /api/order (Cloudflare + Resend): to the seller, plus a confirmation for a digital copy.
    // Only book ids travel; the server takes titles and prices from its own catalog.
    coBtn.classList.add('busy');
    var order = { items: cart.map(function (c) { return { id: c.id, fmt: c.fmt, q: c.q }; }), turnstile: d.get('cf-turnstile-response') || '' };
    try { order.src = sessionStorage.getItem(SRC_KEY) || ''; } catch (e) { order.src = ''; }
    // book prices only (without postage); sent to Meta just as ids and a sum, never the buyer's details
    var bought = { content_ids: order.items.map(function (i) { return i.id; }), content_type: 'product', currency: 'ILS',
      value: order.items.reduce(function (s, i) { return s + i.q * (i.fmt === 'pdf' ? SHOP.PDF_PRICE : SHOP.PRICE); }, 0) };
    ['name', 'phone', 'email', 'street', 'house', 'apt', 'city', 'zip', 'website', 'delivery', 'pay', 'agree'].forEach(function (k) { order[k] = d.get(k) || ''; });
    if (PAYTEST) order.paytest = '1';
    fetch('api/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(order) })
      .then(function (r) {
        if (r.ok) return r.json().then(function (j) {
          if (!PAYTEST) track('Purchase', bought);
          // paying now: the order is already in the seller's mail; the cart stays until the payment page sends the buyer back
          if (j && j.payUrl && /^https:\/\//.test(j.payUrl)) { location.href = j.payUrl; return; }
          done(j && j.orderNo);
        }, function () { if (!PAYTEST) track('Purchase', bought); done(); });
        if (r.status === 422) return r.json().then(function (j) { fail(j.fields); }, function () { fail(); });
        fail(); // too many tries (429), a failed bot check (403), or mail down (502/503)
      }, function () { fail(); });
  });
  renderCart();
  // back from Morning's payment page: ?paid=1 (paid) or ?paid=0 (not paid), then the address is cleaned
  (function () {
    var m = /[?&]paid=([01])/.exec(location.search); if (!m) return;
    history.replaceState(null, '', location.pathname + location.hash);
    var th = $('#cart-thanks'); if (!th) return;
    if (m[1] === '1') {
      cart = []; save(); renderCart();
      th.innerHTML = '<b>Спасибо, оплата прошла!</b><p>Чек придёт на e-mail. Цифровые книги придут туда же в течение нескольких минут, печатные отправим в ближайшие дни.</p>';
    } else {
      th.innerHTML = '<b>Оплата не прошла</b><p>Деньги не списаны. Можно попробовать ещё раз в корзине или написать нам в WhatsApp: ' + esc(SHOP.PHONE_TXT || '') + '.</p>';
    }
    th.hidden = false; $('#cart-empty').hidden = true; openCart(); th.tabIndex = -1; th.focus();
  })();
  $$('[data-cart-count]').forEach(function (b) { b.classList.remove('pop'); });



  /* ---------- ticker pause ---------- */
  var tp = $('.ticker-pause');
  if (tp) tp.addEventListener('click', function () {
    var t = tp.closest('.ticker'), p = t.classList.toggle('paused'); tp.setAttribute('aria-pressed', String(p));
    tp.textContent = p ? '▶' : 'II'; tp.setAttribute('aria-label', p ? 'Запустить бегущую строку' : 'Остановить бегущую строку');
  });
  if (reduce && tp) tp.click();
  // the accessibility widget's "stop motion" switch (a class on <html>) also stops the JS shelf conveyor and the ticker,
  // and switching it off restarts only what it stopped
  var calmed = [];
  function syncCalm() {
    if (document.documentElement.classList.contains('a11y-motion')) {
      [$('[data-pause]'), tp].forEach(function (b) { if (b && b.getAttribute('aria-pressed') !== 'true') { b.click(); calmed.push(b); } });
    } else {
      calmed.forEach(function (b) { if (b.getAttribute('aria-pressed') === 'true') b.click(); }); calmed = [];
    }
  }
  new MutationObserver(syncCalm).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  syncCalm();

  /* ---------- header, drawer, mobile bar ---------- */
  var hdr = $('#hdr'), mbar = $('.mbar'), hero = $('.hero');
  function onScroll() {
    var y = scrollY; hdr.classList.toggle('solid', y > 40);
    if (mbar && hero) mbar.classList.toggle('on', y > hero.offsetHeight * .6);
  }
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  var burger = $('.burger'), drawer = $('#drawer');
  function menu(open) {
    burger.setAttribute('aria-expanded', String(open)); drawer.hidden = !open; document.documentElement.classList.toggle('lock', open);
    hdr.classList.toggle('solid', open || scrollY > 40);
    if (open) { var first = $('a', drawer); if (first) first.focus(); } else if (document.activeElement && drawer.contains(document.activeElement)) burger.focus();
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && drawer && !drawer.hidden) menu(false); });
  if (burger) burger.addEventListener('click', function () { menu(burger.getAttribute('aria-expanded') !== 'true'); });
  if (drawer) drawer.addEventListener('click', function (e) { if (e.target.closest('a')) menu(false); });

  /* ---------- reveals ---------- */
  var rv = $$('.r, .shelf, .hero');
  if ('IntersectionObserver' in window && !document.documentElement.classList.contains('static')) {
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (x) {
        if (!x.isIntersecting) return;
        var sib = x.target.parentElement ? $$(':scope > .r', x.target.parentElement) : [];
        var d = Math.max(0, sib.indexOf(x.target)) * 80;
        setTimeout(function () { x.target.classList.add('in'); }, Math.min(d, 400));
        io.unobserve(x.target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    rv.forEach(function (el) { io.observe(el); });
  } else rv.forEach(function (el) { el.classList.add('in'); });
  /* ---------- about: «Подробнее об авторе» ---------- */
  var abBtn = $('.about-toggle'), abMore = $('#about-more');
  if (abBtn && abMore) abBtn.addEventListener('click', function () {
    var open = abMore.classList.toggle('open'); abBtn.setAttribute('aria-expanded', String(open));
    abBtn.firstChild.textContent = open ? 'Свернуть ' : 'Подробнее об авторе ';
  });
  /* the author stays put while «Подробнее» opens: books slide in under his stack, one per free row, down to the bottom */
  var abFig = $('#about .about-ph');
  if (abFig && abMore && window.ResizeObserver) {
    var STACK = ['razg', 'shp', 'debut', 'prig', 'z7', 'z6', 'z3', 'z5', 'isr', 'z1', 'z2', 'z4', 'z8', 'nhd', 'heb'];
    var stack = document.createElement('div'); stack.className = 'about-stack'; stack.setAttribute('aria-hidden', 'true'); abFig.appendChild(stack);
    var h0 = 0, wide = matchMedia('(min-width:901px)');
    var fitStack = function () {
      if (!wide.matches) { stack.textContent = ''; abFig.style.removeProperty('--ph-h'); h0 = 0; return; }
      // closed and empty: the photo fills the column as before; that height is the photo's from now on
      if (!abMore.classList.contains('open') && !stack.children.length) { abFig.style.removeProperty('--ph-h'); h0 = abFig.clientHeight; return; }
      if (h0 < 100) return;                                    // not laid out yet
      abFig.style.setProperty('--ph-h', h0 + 'px');
      // the photo's own stack sits at 21.3%..60.8% of the picture width (yuri-books.webp is 1000x1433)
      // (object-fit: contain, bottom-centred, so the drawn picture may be narrower than the img box)
      var img = abFig.querySelector('img'), ir = img.getBoundingClientRect(), fr = abFig.getBoundingClientRect();
      var iw = Math.min(ir.width, h0 * 1000 / 1433), w = iw * .395, t = Math.max(8, w * .14);
      stack.style.cssText = 'left:' + (ir.left - fr.left + (ir.width - iw) / 2 + iw * .213) + 'px;top:' + h0 + 'px;width:' + w + 'px';
      var n = Math.max(0, Math.floor((abFig.clientHeight - h0) / t));
      while (stack.children.length > n) stack.lastChild.remove();
      while (stack.children.length < n) {
        var i = stack.children.length, b = document.createElement('div');
        b.className = 'ab-book';
        b.style.cssText = 'width:' + w + 'px;height:' + t + 'px;--dx:' + ((i % 3 - 1) * 4) + 'px;--rot:' + (i % 2 ? .5 : -.4) + 'deg';
        b.innerHTML = '<img src="assets/covers/' + STACK[i % STACK.length] + '-spine.webp" alt="" decoding="async" style="width:' + t + 'px;height:' + w + 'px">';
        stack.appendChild(b);
        requestAnimationFrame(function (el) { return function () { el.classList.add('in'); }; }(b));
      }
    };
    new ResizeObserver(fitStack).observe(abFig);
    if (wide.addEventListener) wide.addEventListener('change', fitStack);
  }
  /* ---------- contact stickers ---------- */
  var field = $('#c2-field');
  if (field) {
    // still stickers: a click simply follows the link (no dragging, kinder for older readers)
    $$('.stk[data-todo]', field).forEach(function (s) {
      s.addEventListener('click', function (e) { e.preventDefault(); toast('Ссылка на Facebook скоро появится'); });
    });
  }
})();

/* catalog covers keep their real proportions: pass each image's ratio to its card */
(function () {
  var grid = document.getElementById('grid');
  if (!grid) return;
  var fit = function (img) {
    var card = img.closest('.card');
    if (card && img.naturalWidth) card.style.setProperty('--r', (img.naturalWidth / img.naturalHeight).toFixed(4));
  };
  grid.addEventListener('load', function (e) { if (e.target.matches && e.target.matches('.cvi img')) fit(e.target); }, true);
  grid.querySelectorAll('.cvi img').forEach(function (img) { if (img.complete) fit(img); });
})();
