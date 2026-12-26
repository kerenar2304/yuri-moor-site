/* Inner pages: book.html?id=… and articles.html. Data comes from books.js (BOOKS, SHOP, WORDS). */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var byId = {}; BOOKS.forEach(function (b) { byId[b.id] = b; });
  var SERIES = { hebrew: 'Занимательный иврит', detective: 'Детективы', other: 'Израиль' };
  var label = function (b) { return b.vol ? 'Занимательный иврит · часть ' + b.vol : b.rtl ? 'Книга на иврите' : b.wide ? 'Разговорник' : b.isNew ? 'Новая книга' : (SERIES[b.series] || 'Книга'); };
  var cover = function (b, cls) {
    // the file sizes go on the tag, so the page keeps its place while the cover loads; the main cover loads first
    var mini = /mini/.test(cls), wh = mini ? (b.wide ? [480, 308] : [480, 678]) : (b.wide ? [720, 463] : [830, 1174]);
    return b.cover ? '<img class="' + cls + '" src="assets/covers/' + (mini ? 'thumb/' : '') + b.cover + '.webp" width="' + wh[0] + '" height="' + wh[1] + '"' + (mini ? ' loading="lazy"' : ' fetchpriority="high"') + ' alt="Обложка: ' + esc(b.title) + '">'
      : '<span class="' + cls + ' pg-nocover" style="--tone:' + b.tone + '"><b>' + esc(b.title) + '</b><i>Юрий Моор-Мурадов</i></span>';
  };

  /* ---------- book page ---------- */
  var root = $('#book-root');
  if (root) {
    // the static page for each book carries its id; the old book.html?id= links still work, an unknown id goes to 404
    var id = root.dataset.id || new URLSearchParams(location.search).get('id'), b = byId[id];
    if (!b) { location.replace('404'); return; }
    if (!root.dataset.id && b.slug && !/[?&]build=1/.test(location.search)) { location.replace(b.slug); return; }
    if (!root.dataset.id) document.title = b.title + ' | Юрий Моор-Мурадов'; // a built page already has its own title
    var pdfPrice = SHOP.PDF_PRICE ? SHOP.PDF_PRICE + ' ₪' : '[[цена]]';
    var wa = 'https://wa.me/' + SHOP.PHONE + '?text=' + encodeURIComponent('Здравствуйте! Вопрос о книге «' + (b.ru || b.title) + '»: ');
    var same = BOOKS.filter(function (x) { return x.id !== b.id && x.series === b.series; }).slice(0, 6);
    if (same.length < 3) same = same.concat(BOOKS.filter(function (x) { return x.id !== b.id && x.series !== b.series; }).slice(0, 6 - same.length));
    root.innerHTML =
      '<a class="pg-back" href="./#books">← Все книги</a>' +
      // on a phone the page looks like a window, so buyers look for an X
      '<a class="pg-x" href="./#books" aria-label="Закрыть и вернуться к книгам"></a>' +
      '<article class="pg-book">' +
        '<div class="pg-cover' + (b.wide ? ' wide' : '') + '">' + cover(b, 'pg-cv') +
          (b.cover ? '<img class="pg-cv pg-back-cv" loading="lazy" src="assets/covers/' + b.cover + '-back.webp" alt="Оборот: ' + esc(b.title) + '" hidden>' +
            '<div class="tabs pg-flip" role="tablist" aria-label="Сторона обложки"><button type="button" data-side="front" aria-selected="true">Обложка</button><button type="button" data-side="back" aria-selected="false">Оборот</button></div>' : '') +
        '</div>' +
        '<div class="pg-info">' +
          '<p class="pg-label">' + esc(label(b)) + '</p>' +
          '<h1' + (b.rtl ? ' dir="rtl" lang="he"' : '') + '>' + esc(b.title) + '</h1>' +
          ((b.ru || b.or || b.sub) ? '<p class="pg-sub">' + esc(b.ru ? b.ru + (b.sub ? ' · ' + b.sub : '') : b.or ? 'или ' + b.or : b.sub) + '</p>' : '') +
          (b.np ? '<p class="pg-meta">Мягкая обложка · ' + b.np + ' стр.</p>' : '') +
          '<div class="pg-text">' + b.text.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + '</div>' +
          '<div class="pg-fmts">' +
            '<div class="pg-fmt main"><span>Печатная книга</span><b>' + SHOP.PRICE + ' ₪</b><small>+ доставка почтой ' + SHOP.SHIPPING + ' ₪</small>' +
              '<button type="button" class="btn solid" data-add="' + b.id + '|print">В корзину <span aria-hidden="true">→</span></button></div>' +
            (b.pdf ? '<div class="pg-fmt"><span>Цифровая копия</span><b>' + pdfPrice + '</b><small>на e-mail после оплаты</small>' +
              '<button type="button" class="btn ghost" data-add="' + b.id + '|pdf">В корзину <span aria-hidden="true">→</span></button></div>' : '') +
          '</div>' +
          '<p class="pg-actions">' + (b.pages ? '<button type="button" class="pg-link" data-read-page>Читать отрывок</button>' : '') +
            '<a class="pg-link" href="' + wa + '" target="_blank" rel="noopener">Вопрос о книге в WhatsApp</a></p>' +
          '<p class="pg-pay">Оплата на сайте картой или Bit, на защищённой странице Morning. Печатную книгу можно забрать самовывозом в Беэр-Якове и оплатить наличными. Вопросы о книге в WhatsApp.</p>' +
        '</div>' +
      '</article>' +
      // the same cards as the catalog on the home page: cover, title, price, quick buy (book pages have no catalog, so the
      // container takes its id and with it all of the catalog's card styles)
      '<section class="pg-more" aria-labelledby="more-h"><h2 id="more-h">Ещё книги</h2>' + (window.YMcard
        ? '<div class="grid" id="grid">' + same.slice(0, 5).map(YMcard).join('') + '</div>'
        : '<div class="pg-more-grid">' + same.map(function (x) {
          return '<a class="pg-mini" href="' + bookHref(x.id) + '">' + cover(x, 'pg-mini-cv') + '<b' + (x.rtl ? ' dir="rtl" lang="he"' : '') + '>' + esc(x.title) + '</b><span>' + esc(label(x)) + '</span></a>';
        }).join('') + '</div>') + '</section>';
    if (window.YMstock) window.YMstock();          // last copies / sold out (assets/books.js left)
    // phones: the cover fills the first screen and the price sits a screen and a half lower, so the price and the button
    // stay in a bar at the bottom until the buyer reaches the formats block itself (the CSS shows it only under 700px)
    var fmts = root.querySelector('.pg-fmts'), out = b.left === 0;
    if (fmts && (!out || b.pdf)) {
      var pbar = document.createElement('div'); pbar.className = 'pbar'; pbar.setAttribute('role', 'region'); pbar.setAttribute('aria-label', 'Купить книгу');
      pbar.innerHTML = '<p><b>' + (out ? pdfPrice : SHOP.PRICE + ' ₪') + '</b><small>' + (out ? 'Цифровая копия' : 'Печатная книга') + '</small></p>' +
        '<button type="button" data-add="' + b.id + '|' + (out ? 'pdf' : 'print') + '">В корзину <span aria-hidden="true">→</span></button>';
      document.body.appendChild(pbar); document.documentElement.classList.add('has-pbar');
      // after adding, the same button leads on to the cart (the shared click handler in app.js adds the book first)
      pbar.addEventListener('click', function (e) {
        var a = e.target.closest('[data-add]'); if (!a) return;
        setTimeout(function () { a.removeAttribute('data-add'); a.setAttribute('data-go-cart', ''); a.innerHTML = 'Оформить заказ <span aria-hidden="true">→</span>'; }, 0);
      });
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (en) { pbar.classList.toggle('on', !en[0].isIntersecting); }).observe(fmts);
      } else pbar.classList.add('on');
    }
    // the X always ends at the book list: back to the same scroll spot when the buyer came from the home page, otherwise to the catalog
    root.querySelector(".pg-x").addEventListener("click", function (e) {
      var fromSite = false; try { var r = document.referrer && new URL(document.referrer); fromSite = !!r && r.origin === location.origin && /^\/(index(\.html)?)?$/.test(r.pathname); } catch (er) {}
      if (fromSite && history.length > 1) { e.preventDefault(); history.back(); }
    });
    // front / back of the cover
    root.querySelectorAll('.pg-flip [data-side]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var back = btn.dataset.side === 'back';
        root.querySelector('.pg-cover > .pg-cv:not(.pg-back-cv)').hidden = back;
        root.querySelector('.pg-back-cv').hidden = !back;
        root.querySelectorAll('.pg-flip [data-side]').forEach(function (x) { x.setAttribute('aria-selected', x === btn); });
      });
    });
    // enlarge the cover: a full-screen view with the same front / back switch
    var cov = root.querySelector('.pg-cover');
    if (cov && b.cover) {
      cov.insertAdjacentHTML('afterbegin', '<button type="button" class="pg-zoom" aria-label="Увеличить обложку"></button>');
      document.body.insertAdjacentHTML('beforeend',
        '<dialog class="cvz" id="cvz" aria-label="Обложка: ' + esc(b.title) + '">' +
          '<button class="x" type="button" data-cvz-close aria-label="Закрыть">×</button>' +
          '<img class="cvz-img" src="assets/covers/' + b.cover + '.webp" alt="Обложка: ' + esc(b.title) + '">' +
          '<div class="tabs cvz-flip" role="tablist" aria-label="Сторона обложки"><button type="button" data-zside="front" aria-selected="true">Обложка</button><button type="button" data-zside="back" aria-selected="false">Оборот</button></div>' +
        '</dialog>');
      var dz = document.getElementById('cvz'), zimg = dz.querySelector('.cvz-img');
      var showSide = function (side) {
        zimg.src = 'assets/covers/' + b.cover + (side === 'back' ? '-back' : '') + '.webp';
        zimg.alt = (side === 'back' ? 'Оборот: ' : 'Обложка: ') + b.title;
        dz.querySelectorAll('[data-zside]').forEach(function (x) { x.setAttribute('aria-selected', x.dataset.zside === side); });
      };
      var openZoom = function () {
        var side = root.querySelector('.pg-back-cv').hidden ? 'front' : 'back';
        showSide(side); dz.showModal();
      };
      root.querySelector('.pg-zoom').addEventListener('click', openZoom);
      root.querySelectorAll('.pg-cover > .pg-cv').forEach(function (im) { im.addEventListener('click', openZoom); });
      dz.querySelectorAll('[data-zside]').forEach(function (x) { x.addEventListener('click', function () { showSide(x.dataset.zside); }); });
      dz.addEventListener('click', function (e) { if (e.target === dz || e.target.closest('[data-cvz-close]')) dz.close(); });
    }
    var rd = $('[data-read-page]', root);
    if (rd) rd.addEventListener('click', function () { if (window.YM) YM.read(b.id); });
  }

  /* ---------- single column page: article.html?id=… ---------- */
  var txt = $('#text-root');
  if (txt && window.TEXTS) {
    var tid = txt.dataset.id || new URLSearchParams(location.search).get('id'), a = TEXTS[tid];
    if (!a) { location.replace('404'); return; }
    if (!txt.dataset.id && TEXT_SLUG[tid] && !/[?&]build=1/.test(location.search)) { location.replace(TEXT_SLUG[tid]); return; }
    var bk = byId[a.book];
    if (!txt.dataset.id) document.title = a.t + ' | Юрий Моор-Мурадов';
    txt.innerHTML =
      '<article class="tx">' +
        '<header class="tx-head"><p class="tx-kind">' + esc(a.kind || (a.col ? 'Колонка «' + a.col + '»' : 'Статья')) + ' · ' + esc(a.o) + ' · ' + esc(a.d) + '</p>' +
          '<h1>' + esc(a.t) + '</h1><p class="tx-by">Юрий Моор-Мурадов</p></header>' +
        (a.img ? '<figure class="tx-img"><img src="assets/press/' + a.img + '.webp" alt=""></figure>'
          : '<figure class="tx-img tx-word"><b dir="rtl" lang="he">' + esc(a.word) + '</b><i>' + esc(a.wtr) + '</i></figure>') +
        '<div class="tx-body">' + a.paras.map(function (p) {
          // a line written only in Hebrew reads right to left
          return /[֐-׿]/.test(p) && !/[A-Za-zА-Яа-яЁё]/.test(p) ? '<p class="tx-he" dir="rtl" lang="he">' + esc(p) + '</p>' : '<p>' + esc(p) + '</p>';
        }).join('') + '</div>' +
        (a.he ? '<aside class="tx-words" aria-labelledby="tx-w"><h2 id="tx-w">Словарик колонки</h2><ul dir="rtl" lang="he">' +
          a.he.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></aside>' : '') +
        '<p class="tx-src">' + (a.src ? (a.o === 'Facebook' ? 'Пост на странице автора в Facebook, ' + esc(a.d) + '. <a href="' + a.src + '" target="_blank" rel="noopener">Открыть в Facebook ↗</a>'
          : 'Впервые опубликовано: ' + esc(a.o) + ', ' + esc(a.d) + '. <a href="' + a.src + '" target="_blank" rel="noopener">Оригинал публикации ↗</a>') : esc(a.note || '')) + '</p>' +
        (bk ? '<a class="tx-book" href="' + bookHref(bk.id) + '">' + (bk.cover ? '<img src="assets/covers/' + bk.cover + '.webp" alt="">' : '') +
          '<span><small>Колонка вошла в книгу</small><b>' + esc(bk.title) + '</b><em>' + esc(bk.or || '') + '</em><i>О книге →</i></span></a>' : '') +
        // Facebook posts are not in a book, so they point readers to the series instead
        (!bk && a.o === 'Facebook' ? '<aside class="tx-more" aria-labelledby="tx-m"><h2 id="tx-m">Больше историй о словах иврита</h2>' +
          '<p>Юрий Моор-Мурадов собрал их в книгах серии «Занимательный иврит». В каждую можно заглянуть до покупки.</p><div class="tx-more-row">' +
          ['z1', 'z4', 'z8'].map(function (id) { var m = byId[id];
            return '<a href="' + bookHref(id) + '"><img src="assets/covers/' + m.cover + '.webp" alt="" width="480" height="678" loading="lazy"><b>' + esc(m.title) + '</b><small>Часть ' + m.vol + '</small></a>'; }).join('') +
          '</div><a class="tx-more-all" href="index#books">Все книги серии →</a></aside>' : '') +
      '</article>';
  }

  /* ---------- publications: press.html (all, with filters) and a short row on the home page ---------- */
  var pressRoot = $('#press-root'), homePress = $('#home-press');
  if (pressRoot || homePress) {
    var VIDEO = { id: 'HiTXXnRdmpU', t: 'Юрий Моор-Мурадов: писатель, драматург, публицист, переводчик', o: 'RTN · программа «Контакт»', d: 'Апрель 2025' };
    /* img: assets/press/<img>.webp; d only where the source shows a date */
    var PRESS = [
      { k: 'Интервью', o: 'Zahav.ru', img: 'p-kolea', t: 'Своя колея Юрия Моор-Мурадова', d: '25 сентября 2023', u: 'https://mnenia.zahav.ru/Articles/3611742/%D1%81%D0%B2%D0%BE%D1%8F_%D0%BA%D0%BE%D0%BB%D0%B5%D1%8F_%D1%8E%D1%80%D0%B8%D1%8F_%D0%BC%D0%BE%D0%BE%D1%80%D0%BC%D1%83%D1%80%D0%B0%D0%B4%D0%BE%D0%B2%D0%B0' },
      { k: 'Интервью', o: 'Zahav.ru', img: 'p-narod', t: '«Без языка нельзя стать частью народа»', d: '10 сентября 2020', u: 'https://salat.zahav.ru/Articles/3386066/%D0%B1%D0%B5%D0%B7_%D1%8F%D0%B7%D1%8B%D0%BA%D0%B0_%D0%BD%D0%B5%D0%BB%D1%8C%D0%B7%D1%8F_%D1%81%D1%82%D0%B0%D1%82%D1%8C_%D1%87%D0%B0%D1%81%D1%82%D1%8C%D1%8E_%D0%BD%D0%B0%D1%80%D0%BE%D0%B4%D0%B0' },
      { id: 'love', k: 'Эссе', o: 'Заметки по еврейской истории', img: 'p-love', t: 'Язык как первая любовь со школьных лет', u: 'https://club.berkovich-zametki.com/?p=20515' },
      { id: 'glup', k: 'Статья', o: 'Хайфаинфо', img: 'p-glup', t: 'Все оттенки человеческой глупости', u: 'http://haifainfo.com/?p=29499' },
      { id: 'ponaslyshke', k: 'Статья', o: '9 канал', img: 'p-queue', t: 'Иврит понаслышке, или Как пролезть без очереди' },
      { id: 'un', k: 'Статья', o: 'Хайфаинфо', img: 'p-un', t: 'Кража на Ассамблее ООН, или Русский язык министра Фуада', u: 'https://haifainfo.com/?p=18656' },
      { id: 'buratino', k: 'Статья', o: '9 канал', img: 'p-buratino', t: 'Однокоренная организация, или Богатенький Буратино', u: 'https://web.archive.org/web/20200122093821/http://archive.9tv.co.il:80/news/2010/08/01/80381.html', d: '1 августа 2010' },
      { id: 'knesset', k: 'Статья', o: 'Хайфаинфо', img: 'p-knesset', t: 'Виновник Нобелевской премии, или Приватизация Кнессета', u: 'https://haifainfo.com/?p=22428' },
      { id: 'eu', k: 'Статья', o: 'Хайфаинфо', img: 'p-eu', t: 'Наивен ли Европейский Союз, или Иврит депутата Тиби', u: 'https://haifainfo.com/?p=22426' },
      // standout posts from his Facebook page; full text saved in texts.js
      { id: 'fb-kantselyarit', k: 'Пост', o: 'Facebook' },
      { id: 'fb-kolesnitsa', k: 'Пост', o: 'Facebook' },
      { id: 'fb-nit', k: 'Пост', o: 'Facebook' },
      { id: 'fb-likhora', k: 'Пост', o: 'Facebook' },
      { id: 'fb-nenavist', k: 'Пост', o: 'Facebook' },
      { id: 'fb-dyuzhina', k: 'Пост', o: 'Facebook' },
      { id: 'fb-idish', k: 'Пост', o: 'Facebook' }
    ];
    var KINDS = [['all', 'Все'], ['Интервью', 'Интервью'], ['Статья', 'Статьи'], ['Эссе', 'Эссе'], ['Пост', 'Facebook'], ['Эфир', 'ТВ и видео']];
    var pubCard = function (p) {
      return '<a class="pub" data-k="' + p.k + '" href="' + p.u + '"' + (p.local ? '' : ' target="_blank" rel="noopener"') + '>' +
        '<span class="pub-img">' + p.media + '</span>' +
        '<span class="pub-body"><span class="pub-kind">' + esc(p.k) + ' · ' + esc(p.o) + '</span>' +
        '<b class="pub-t">' + esc(p.t) + '</b>' + (p.d ? '<span class="pub-d">' + esc(p.d) + '</span>' : '') + '</span></a>';
    };
    var pubs = [{ k: 'Эфир', o: 'RTN', t: VIDEO.t, d: VIDEO.d, u: 'https://www.youtube.com/watch?v=' + VIDEO.id,
      media: '<img src="https://i.ytimg.com/vi/' + VIDEO.id + '/hqdefault.jpg" alt="" loading="lazy"><i class="pub-play" aria-hidden="true"></i>' }]
      .concat(PRESS.map(function (p) {
        // a saved copy exists: open it on the site; the original stays linked from that page
        var s = p.id && window.TEXTS && TEXTS[p.id];
        if (s) { p.u = textHref(p.id); p.local = true; p.d = s.d; }
        if (s && !p.t) p.t = s.t;
        if (s && !p.img && s.img) p.img = s.img;
        p.media = p.img ? '<img src="assets/press/' + p.img + '.webp" alt="" loading="lazy">'
          : '<span class="pub-word"><b dir="rtl" lang="he">' + esc(s.word) + '</b><i>' + esc(s.wtr) + '</i></span>';
        return p; }));
    if (pressRoot) {
      pressRoot.innerHTML =
        '<section class="pubs" aria-label="Публикации">' +
          '<div class="pubs-head"><div class="tabs pubs-tabs" role="tablist" aria-label="Тип публикации">' +
            KINDS.map(function (k, i) { return '<button type="button" data-pk="' + k[0] + '" aria-selected="' + !i + '">' + k[1] + '</button>'; }).join('') +
          '</div></div>' +
          '<div class="pubs-grid">' + pubs.map(pubCard).join('') + '</div>' +
        '</section>';
      pressRoot.querySelectorAll('[data-pk]').forEach(function (b) {
        b.addEventListener('click', function () {
          pressRoot.querySelectorAll('[data-pk]').forEach(function (x) { x.setAttribute('aria-selected', x === b); });
          pressRoot.querySelectorAll('.pub').forEach(function (c) { c.hidden = b.dataset.pk !== 'all' && c.dataset.k !== b.dataset.pk; });
        });
      });
    }
    // home: the broadcast, one interview, one column, the essay
    if (homePress) homePress.innerHTML = ['Эфир', 'Своя колея Юрия Моор-Мурадова', 'Все оттенки человеческой глупости', 'Язык как первая любовь со школьных лет']
      .map(function (key) { return pubs.filter(function (p) { return p.k === key || p.t === key; })[0]; }).map(pubCard).join('');
  }

  /* ---------- words page: articles.html ---------- */
  var art = $('#art-root');
  if (art) {
    art.innerHTML = '<div class="art-grid">' + WORDS.map(function (w) {
      var bk = byId[w.book];
      return '<article class="art-card">' +
        '<p class="art-he" dir="rtl" lang="he">' + esc(w.he) + '</p>' +
        '<p class="art-tr">' + esc(w.tr) + '</p>' +
        '<h3>' + esc(w.ru) + '</h3>' +
        '<p class="art-story">' + esc(w.story) + '</p>' +
        (bk ? '<a class="art-src" href="' + bookHref(bk.id) + '">' + esc(w.src) + ' →</a>' : '<span class="art-src">' + esc(w.src) + '</span>') +
      '</article>';
    }).join('') + '</div>';
  }
})();
