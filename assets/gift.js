// New Year gift section (#gift, Dec 2026): the gift ad's night sky on a canvas (fir branches with glass baubles
// in the top corners, drifting festive lights, falling snow), the postal-deadline countdown, and "all three to the cart".
// Gone from data-until (28.12; the section is deleted Sunday 27.12). Drawing code ported from _tools/ad-gift-motion.html.
(function () {
  var sec = document.getElementById('gift'); if (!sec) return;
  var day = function (v) { return new Date(v + 'T00:00:00'); }, now = new Date();
  if (now >= day(sec.dataset.until)) { sec.hidden = true; return; }

  // postal deadline: count the days, and after it say the print copy may be late
  var post = day(sec.dataset.postBy), left = Math.ceil((post - now) / 864e5) + 1, cnt = sec.querySelector('[data-count]');
  if (now >= new Date(post.getTime() + 864e5)) {
    sec.querySelector('.gi-post').hidden = true; sec.querySelector('.gi-late').hidden = false;
    if (cnt) cnt.textContent = 'Цифровая копия успеет к празднику';
  } else if (cnt) {
    var w = left % 10 === 1 && left % 100 !== 11 ? 'день' : left % 10 >= 2 && left % 10 <= 4 && (left % 100 < 12 || left % 100 > 14) ? 'дня' : 'дней';
    cnt.textContent = left <= 1 ? 'Сегодня последний день, чтобы печатная книга успела к празднику'
      : 'Осталось ' + left + ' ' + w + ', чтобы печатная книга успела к празднику';
  }

  // the three print books at once (each goes through the site's own add button, so the cart and the pixel see it)
  sec.addEventListener('click', function (e) {
    var b = e.target.closest('[data-gift-set]'); if (!b) return;
    sec.querySelectorAll('[data-add$="|print"]').forEach(function (p) { p.click(); });
    var t = b.textContent; b.classList.add('done'); b.textContent = 'Добавлено ✓';
    setTimeout(function () { b.classList.remove('done'); b.textContent = t; }, 2500);
    setTimeout(function () { var g = sec.querySelector('[data-go-cart]'); if (g) g.click(); }, 500);
  });

  // ---------- canvas ----------
  var cv = sec.querySelector('.gift-fx'); if (!cv || !cv.getContext) return;
  var x = cv.getContext('2d'), W = 0, H = 0, K = 1, dpr = 1, seed = 7;
  var rnd = function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  var out = function (v) { return 1 - Math.pow(1 - v, 3); };
  var seg = function (t, a, b) { return Math.max(0, Math.min(1, (t - a) / (b - a))); };
  var settle = function (v) { var c = 1.4, d = v - 1; return 1 + (c + 1) * d * d * d + c * d * d; };
  var FIR = ['#16391f', '#1f4a2a', '#2a5e36', '#35703f', '#122f1a'], COLS = ['255,205,120', '255,170,90', '250,230,180', '200,220,255'];
  var BR, BAUB, LIGHTS, SNOW;

  function mkBranch(root, c, tip, n, len) {
    var nd = [], P = function (u) { return [(1 - u) * (1 - u) * root[0] + 2 * u * (1 - u) * c[0] + u * u * tip[0], (1 - u) * (1 - u) * root[1] + 2 * u * (1 - u) * c[1] + u * u * tip[1]]; };
    for (var i = 0; i <= n; i++) {
      var u = i / n, p = P(u), q = P(Math.min(1, u + .01)), a = Math.atan2(q[1] - p[1], q[0] - p[0]), l = len * (1 - .45 * u);
      [-1, 1, -1, 1].forEach(function (sd) { var an = a + sd * (.75 + rnd() * .5), ll = l * (.7 + rnd() * .5); nd.push([p[0], p[1], p[0] + Math.cos(an) * ll, p[1] + Math.sin(an) * ll, FIR[Math.floor(rnd() * 5)]]); });
      if (rnd() < .5) { var an = a + (rnd() - .5) * .4, ll = l * .6; nd.push([p[0], p[1], p[0] + Math.cos(an) * ll, p[1] + Math.sin(an) * ll, FIR[Math.floor(rnd() * 5)]]); }
    }
    return { nd: nd, P: P, root: root };
  }
  function setup() {
    var r = sec.querySelector('.gift').getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    K = Math.max(W < 500 ? .4 : .5, Math.min(1.05, W / 1100)); seed = 7;
    var s = function (p) { return [p[0] * K, p[1] * K]; }, m = function (p) { return [W - p[0], p[1]]; };
    BR = []; BAUB = [];
    [[[-60, -50], [40, 90], [175, 250], 40], [[60, -40], [160, 20], [300, 40], 30]].forEach(function (d) {
      var a = s(d[0]), c = s(d[1]), tp = s(d[2]), len = d[3] * K;
      BR.push(mkBranch(a, c, tp, 70, len)); BR.push(mkBranch(m(a), m(c), m(tp), 70, len));
    });
    var sl = 120 * K, R = 40 * K;
    BAUB.push([BR[0], .55, sl, R, ['#ff7a6a', '#c8261a', '#5e0c06'], 0], [BR[1], .5, sl * 1.25, R * .82, ['#ffe7a8', '#d9a13a', '#6b4710'], 1.7],
      [BR[1], .85, sl * .55, R * .6, ['#e9f1ff', '#9fb4cf', '#3c4d66'], 3.1], [BR[0], .88, sl * .5, R * .58, ['#ffe7a8', '#d9a13a', '#6b4710'], 2.4]);
    LIGHTS = [];
    for (var i = 0; LIGHTS.length < 18 && i < 400; i++) {
      var dd = (14 + rnd() * 44) * K, lx = rnd() * W, ly = rnd() * (H + 200);
      if (lx > W * .2 && lx < W * .8 && ly > H * .08 && ly < H * .9) continue;
      LIGHTS.push({ d: dd, lx: lx, ly: ly, a: .2 + rnd() * .4, sp: 8 + rnd() * 20, ph: rnd() * 6.3, c: COLS[i % 4] });
    }
    SNOW = []; var n = Math.round(Math.min(160, W * H / 9000));
    for (var j = 0; j < n; j++) SNOW.push([rnd() * W, rnd() * (H + 40), (1 + rnd() * rnd() * 4) * Math.max(.7, K), 25 + rnd() * 45, rnd() * 6.3, .35 + rnd() * .5]);
  }
  function frame(t) {
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    // festive lights, soft and drifting up
    x.save(); x.filter = 'blur(6px)';
    LIGHTS.forEach(function (o) {
      var y = ((o.ly - o.sp * t) % (H + 200) + H + 200) % (H + 200) - 100, tw = .65 + .35 * Math.sin(o.ph + t * 2.2);
      x.globalAlpha = tw; x.fillStyle = 'rgba(' + o.c + ',' + o.a + ')'; x.beginPath(); x.arc(o.lx, y, o.d / 2, 0, 7); x.fill();
    }); x.restore();
    snow(t, false);
    // fir branches with a soft shadow, swaying a little
    x.save(); x.lineCap = 'round';
    BR.forEach(function (b, i) {
      var sway = .012 * Math.sin(t * 1.3 + i); x.save(); x.translate(b.root[0], b.root[1]); x.rotate(sway); x.translate(-b.root[0], -b.root[1]);
      x.save(); x.filter = 'blur(5px)'; x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 6 * K; x.beginPath();
      b.nd.forEach(function (n) { x.moveTo(n[0] + 6 * K, n[1] + 10 * K); x.lineTo(n[2] + 6 * K, n[3] + 10 * K); }); x.stroke(); x.restore();
      x.lineWidth = 3.5 * K; b.nd.forEach(function (n) { x.strokeStyle = n[4]; x.beginPath(); x.moveTo(n[0], n[1]); x.lineTo(n[2], n[3]); x.stroke(); });
      x.restore();
    });
    // glass baubles drop in on their strings, then keep swinging gently
    BAUB.forEach(function (q) {
      var b = q[0], u = q[1], sl = q[2], R = q[3], c = q[4], ph = q[5], v = seg(t, .3 + ph * .08, 1.2 + ph * .08); if (v <= 0) return;
      var p = b.P(u), len = sl * Math.max(.2, settle(v)), sw = .16 * Math.sin(t * 1.9 + ph) * Math.exp(-t * .08) + .05 * Math.sin(t * 1.1 + ph);
      x.save(); x.translate(p[0], p[1]); x.rotate(sw); x.strokeStyle = 'rgba(230,200,140,.8)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, len); x.stroke();
      x.fillStyle = '#caa04a'; x.fillRect(-R * .22, len, R * .44, R * .26);
      var cy = len + R * .22 + R; x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 20 * K; x.shadowOffsetY = 10 * K;
      var g = x.createRadialGradient(-R * .35, cy - R * .4, R * .1, 0, cy, R * 1.05); g.addColorStop(0, c[0]); g.addColorStop(.45, c[1]); g.addColorStop(1, c[2]);
      x.fillStyle = g; x.beginPath(); x.arc(0, cy, R, 0, 7); x.fill(); x.shadowColor = 'transparent';
      x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.ellipse(-R * .38, cy - R * .42, R * .2, R * .11, -.7, 0, 7); x.fill();
      x.fillStyle = 'rgba(255,230,180,' + (.25 + .2 * Math.sin(t * 3 + ph)) + ')'; x.beginPath(); x.arc(R * .35, cy + R * .45, R * .08, 0, 7); x.fill(); x.restore();
    });
    x.restore();
    snow(t, true);
  }
  function snow(t, front) {
    x.save(); x.fillStyle = '#fff';
    SNOW.forEach(function (f) {
      if ((f[2] > 3.4 * Math.max(.7, K)) !== front) return;
      var y = ((f[1] + f[3] * t) % (H + 40)) - 20, xx = f[0] + 16 * Math.sin(t * .9 + f[4]);
      x.globalAlpha = f[5] * (front ? .55 : 1); x.beginPath(); x.arc(xx, y, f[2], 0, 7); x.fill();
    }); x.restore();
  }

  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, t0 = 0, raf = 0, on = false;
  function loop(ts) { if (!t0) t0 = ts; frame((ts - t0) / 1000); raf = on ? requestAnimationFrame(loop) : 0; }
  function start() { if (still) { frame(8); return; } if (!raf) raf = requestAnimationFrame(loop); }
  setup();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { on = es[0].isIntersecting; if (on) start(); }, { rootMargin: '100px' }).observe(sec);
  } else { on = true; start(); }
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { setup(); if (still || !on) frame(still ? 8 : 0); }, 150); });
})();
