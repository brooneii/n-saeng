/* N-Saeng — small UI helpers. Every animation runs on requestAnimationFrame + performance.now (no CSS transitions),
   so a scripted clock can drive the whole game for tests and for the gameplay video. Written by Claude. */
(function (root) {
  'use strict';
  var UI = {};
  UI.$ = function (id) { return document.getElementById(id); };
  UI.el = function (tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  function sp() { return (root.__ns && root.__ns.speed) || 1; }
  UI.wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms / sp()); }); };
  UI.anim = function (ms, fn) {
    ms = ms / sp();
    return new Promise(function (res) {
      var t0 = performance.now();
      (function step() {
        var k = Math.min(1, (performance.now() - t0) / ms);
        fn(k);
        if (k < 1) requestAnimationFrame(step); else res();
      })();
    });
  };
  UI.ease = function (k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; };
  UI.fadeIn = function (el, ms, dy) {
    el.hidden = false; el.style.opacity = 0;
    return UI.anim(ms || 300, function (k) { var e = UI.ease(k); el.style.opacity = e; if (dy) el.style.transform = 'translateY(' + ((1 - e) * dy).toFixed(2) + 'px)'; })
      .then(function () { el.style.opacity = ''; el.style.transform = ''; });
  };
  UI.fadeOut = function (el, ms) {
    return UI.anim(ms || 250, function (k) { el.style.opacity = 1 - UI.ease(k); }).then(function () { el.hidden = true; el.style.opacity = ''; });
  };
  UI.esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  // ---------- background gradient crossfade ----------
  UI.setBg = function (top, bottom, ms) {
    var a = UI.$('bg'), b = UI.$('bg2'), g = 'linear-gradient(' + top + ', ' + bottom + ')';
    if (!ms) { a.style.background = g; b.style.opacity = 0; return Promise.resolve(); }
    b.style.background = g;
    return UI.anim(ms, function (k) { b.style.opacity = UI.ease(k); }).then(function () { a.style.background = g; b.style.opacity = 0; });
  };

  // ---------- ink centring (global rule: ink, not line boxes) ----------
  var cv = document.createElement('canvas').getContext('2d');
  function inkOffset(span, centerX) {
    var cs = getComputedStyle(span), fs = parseFloat(cs.fontSize), fw = cs.fontWeight, text = span.textContent;
    if (!text) return null;
    cv.font = (cs.fontStyle === 'italic' ? 'italic ' : '') + fw + ' ' + fs + 'px ' + cs.fontFamily;
    try { cv.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing; } catch (e) {}
    var m = cv.measureText(text), lh = parseFloat(cs.lineHeight);
    if (isNaN(lh)) lh = (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent);
    var base = (lh - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
    var inkMid = base - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    var dy = lh / 2 - inkMid;
    var dx = 0;
    if (centerX) dx = m.width / 2 - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;
    else { var m1 = cv.measureText(text.charAt(0)); dx = -m1.actualBoundingBoxLeft; }   // left-aligned: ink starts at the box edge
    var fam = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim();
    return { dx: dx, dy: dy, key: fs + '|' + fw + '|' + text, font: fam + '|' + fs + '|' + fw, fs: fs };
  }
  // wrap the label of a button/chip in span.lbl and shift it so its ink sits in the middle
  UI.center = function (el, opts) {
    opts = opts || {};
    var span = el.querySelector(opts.sel || ':scope > .lbl');
    if (!span) {
      if (opts.sel) return;
      span = document.createElement('span'); span.className = 'lbl';
      while (el.firstChild) span.appendChild(el.firstChild);
      el.appendChild(span);
    }
    var o = inkOffset(span, opts.left ? false : true); if (!o) return;
    var lines = opts.left ? Math.max(1, Math.round(span.getBoundingClientRect().height / parseFloat(getComputedStyle(span).lineHeight))) : 1;
    var key = o.key + (lines > 1 ? '|L' + lines : '');
    // measured correction for this exact text; then for the same text with its inner digits masked (live counters use
    // tabular digits, which canvas measuring cannot apply, so only the last character changes the ink); then the font mean
    var tail = (opts.left ? '|left' : '') + (lines > 1 ? '|L' + lines : '');
    var pkey = '#' + o.font + '|' + span.textContent.replace(/\d(?=.)/g, '#') + tail;
    var fkey = '*' + o.font + tail;
    var tab = root.NS_INK || {}, cal = tab[key] || tab[pkey] || tab[fkey] || [0, 0];
    var dx = o.dx + cal[0], dy = o.dy + cal[1];
    span.dataset.key = key; span.dataset.pkey = pkey; span.dataset.fkey = fkey; span.dataset.cal = cal[0] + ',' + cal[1];
    span.dataset.dx = dx.toFixed(3); span.dataset.dy = dy.toFixed(3);
    span.style.transform = 'translate(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) + 'px)';
  };
  UI.centerAll = function (scope) {
    (scope || document).querySelectorAll('.btn, .chip, .mg-tag, .thread li, .mg-hint').forEach(function (b) { if (b.offsetParent !== null || b.closest('[hidden]') == null) UI.center(b); });
    (scope || document).querySelectorAll('.choice').forEach(function (c) { UI.center(c, { sel: '.t', left: true }); UI.center(c.querySelector('.k')); });
  };

  // ---------- where the room sits (stage) ----------
  UI.stageRect = function () {
    var W = innerWidth, H = innerHeight, tall = W / H <= 1;
    var cs = getComputedStyle(document.documentElement), gap = parseFloat(cs.getPropertyValue('--gap')), cw = parseFloat(cs.getPropertyValue('--card-w'));
    if (tall) { var top = 54, bot = H - H * 0.5 - gap; return { x: 0, y: top, w: W, h: Math.max(120, bot - top), tall: true }; }
    return { x: 0, y: 64, w: W - cw - gap * 2, h: H - 64 - gap, tall: false };
  };

  // title screen: the whole width, below the logo block
  UI.titleRect = function () {
    var W = innerWidth, H = innerHeight, tall = W / H <= 1, top = tall ? H * 0.5 : H * 0.44;
    return { x: 0, y: top, w: W, h: H - top - (tall ? 40 : 46), tall: tall };
  };
  root.UI = UI;
})(this);
