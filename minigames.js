/* N-Saeng — five minigames from the design document (blocks, memory cards, rhythm, night-study escape, side window).
   Each resolves to a small result object that story.js turns into a life change. Written by Claude.
   Test hooks: window.__ns.force[id] = result  -> the game shows itself briefly and returns that result;
               window.__ns.bot = true         -> the game plays itself (real input path, perfect timing). */
(function (root) {
  'use strict';
  var MG = {}, W = root.NSWorld, A = root.NSAudio, UI = root.UI, T = root.THREE;

  function layer() {
    var mg = UI.$('mg'), r = UI.stageRect();
    mg.style.left = r.x + 'px'; mg.style.top = r.y + 'px'; mg.style.width = r.w + 'px'; mg.style.height = r.h + 'px';
    mg.innerHTML = ''; mg.hidden = false;
    return { mg: mg, r: r };
  }
  function close() { var mg = UI.$('mg'); mg.innerHTML = ''; mg.hidden = true; W.onFrame = null; }
  function hud(mg, tags) {
    var h = UI.el('div', 'mg-hud'); mg.appendChild(h);
    var out = {};
    tags.forEach(function (t) { var s = UI.el('span', 'mg-tag', t[1]); h.appendChild(s); out[t[0]] = s; });
    out.set = function (k, txt) { if (out[k].textContent !== txt) { out[k].textContent = txt; UI.center(out[k]); } };
    UI.centerAll(h);
    return out;
  }
  function hint(mg, txt) { var h = UI.el('div', 'mg-hint', txt); mg.appendChild(h); UI.center(h); return h; }
  function forced(id) { var n = root.__ns; return n && n.force && n.force[id]; }
  function bot() { return !!(root.__ns && root.__ns.bot); }
  // press input: Space/Enter/arrows or pointer on the layer
  function input(mg, down, up) {
    function kd(e) { if (e.repeat) return; if ([' ', 'Enter'].indexOf(e.key) >= 0) { e.preventDefault(); down('key', e.key); } else down('key', e.key); }
    function ku(e) { if (up) up('key', e.key); }
    function pd(e) { e.preventDefault(); down('ptr', e); }
    function pu(e) { if (up) up('ptr', e); }
    root.addEventListener('keydown', kd); root.addEventListener('keyup', ku);
    mg.addEventListener('pointerdown', pd); root.addEventListener('pointerup', pu);
    return function () { root.removeEventListener('keydown', kd); root.removeEventListener('keyup', ku); mg.removeEventListener('pointerdown', pd); root.removeEventListener('pointerup', pu); };
  }

  // ======================================================= 1. block tower (3D, kindergarten)
  MG.tower = function () {
    var L0 = layer(), mg = L0.mg, f = forced('tower');
    var H = hud(mg, [['n', 'Blocks: 0'], ['best', 'Goal: 8']]);
    var hn = hint(mg, 'Tap, click or press Space to drop');
    var COLORS = ['#f28c8c', '#f7c66a', '#8fd0a2', '#86b8e8', '#c7a2e8', '#f5a46b'];
    var origin = new T.Vector3(0.75, 0, -0.15), BH = 0.15;
    var stack = [{ x: origin.x, z: origin.z, w: 0.46, d: 0.46, y: 0 }];
    var base = new T.Mesh(new T.BoxGeometry(0.46, BH, 0.46), W.lam('#e8d9b8')); base.position.set(origin.x, BH / 2, origin.z); W.addProp(base);
    W.focusGoal.set(origin.x, 0, origin.z); W.setFocus(true); W.focusSizeGoal = [1.05, 1.9];
    var cur = null, axis = 'x', speed = 0.85, t0 = W.t, n = 0, done = false, falling = [], resolveFn;
    function spawn() {
      var top = stack[stack.length - 1];
      axis = n % 2 ? 'z' : 'x';
      var m = new T.Mesh(new T.BoxGeometry(top.w, BH, top.d), W.lam(COLORS[n % COLORS.length]));
      m.position.set(top.x, (stack.length) * BH + BH / 2, top.z);
      W.addProp(m);
      cur = { m: m, w: top.w, d: top.d, phase: -Math.PI / 2, last: -1 };   // starts at the far edge
      speed = 0.85 + n * 0.12;
    }
    function drop() {
      if (done || !cur) return;
      var top = stack[stack.length - 1], c = cur.m.position;
      var delta = axis === 'x' ? c.x - top.x : c.z - top.z, size = axis === 'x' ? top.w : top.d;
      if (Math.abs(delta) < 0.025) { delta = 0; c.x = top.x; c.z = top.z; }
      if (Math.abs(delta) >= size) { falling.push({ m: cur.m, v: 0 }); cur = null; A.sfx('crash'); finish(); return; }
      var keep = size - Math.abs(delta);
      var nb = { x: top.x, z: top.z, w: top.w, d: top.d, y: stack.length * BH };
      if (axis === 'x') { nb.x = top.x + delta / 2; nb.w = keep; } else { nb.z = top.z + delta / 2; nb.d = keep; }
      cur.m.geometry.dispose(); cur.m.geometry = new T.BoxGeometry(nb.w, BH, nb.d); cur.m.position.set(nb.x, nb.y + BH / 2, nb.z);
      if (delta) {   // the cut-off piece tumbles
        var cw = axis === 'x' ? Math.abs(delta) : nb.w, cd = axis === 'x' ? nb.d : Math.abs(delta);
        var piece = new T.Mesh(new T.BoxGeometry(cw, BH, cd), cur.m.material);
        var sx = axis === 'x' ? nb.x + Math.sign(delta) * (keep / 2 + Math.abs(delta) / 2) : nb.x, sz = axis === 'z' ? nb.z + Math.sign(delta) * (keep / 2 + Math.abs(delta) / 2) : nb.z;
        piece.position.set(sx, nb.y + BH / 2, sz); W.addProp(piece); falling.push({ m: piece, v: 0, spin: Math.sign(delta) });
      }
      stack.push(nb); n++; H.set('n', 'Blocks: ' + n);
      A.sfx('pop', n); W.hop('me');
      cur = null;
      if (n >= 10) { A.sfx('yes'); finish(); } else spawn();
    }
    function finish() { if (done) return; done = true; setTimeout(function () { stop(); close(); W.setFocus(false); W.focusSizeGoal = [1.9, 2.1]; resolveFn(f || { n: n }); }, 1100); }
    var stop = input(mg, function (kind, k) { if (kind === 'ptr' || k === ' ' || k === 'Enter') drop(); });
    return new Promise(function (res) {
      resolveFn = function (r) { W.clearProps(); res(r); };
      spawn();
      if (f) { setTimeout(function () { done = true; stop(); close(); W.setFocus(false); W.focusSizeGoal = [1.9, 2.1]; resolveFn(f); }, 400); return; }
      W.onFrame = function (dt) {
        if (cur) {
          cur.phase += dt * speed * 2;
          var top = stack[stack.length - 1], off = Math.sin(cur.phase) * 0.8;
          if (axis === 'x') cur.m.position.x = top.x + off; else cur.m.position.z = top.z + off;
          if (bot() && Math.abs(off) < 0.024 && cur.last * off <= 0.0006) drop();   // drop as it crosses the middle
          if (cur) cur.last = off;
        }
        falling.forEach(function (p) { p.v += dt * 9; p.m.position.y -= p.v * dt; p.m.rotation.z += (p.spin || 1) * dt * 3; });
        if (W.t - t0 > 45 && !done) finish();
        hn.style.opacity = n > 1 ? 0 : 1;
      };
    });
  };

  // ======================================================= 2. memory cards vs. the rival (classroom)
  var ICONS = {
    star: '<path d="M50 8l12 27 29 3-22 19 7 29-26-15-26 15 7-29L9 38l29-3z" fill="#f2b84b"/>',
    moon: '<path d="M62 10a40 40 0 1 0 28 62A34 34 0 0 1 62 10z" fill="#7d8fd6"/>',
    sun: '<circle cx="50" cy="50" r="20" fill="#f08a4b"/><g stroke="#f08a4b" stroke-width="7" stroke-linecap="round"><path d="M50 10v12M50 78v12M10 50h12M78 50h12M22 22l8 8M70 70l8 8M22 78l8-8M70 30l8-8"/></g>',
    heart: '<path d="M50 86C20 64 10 48 10 34a20 20 0 0 1 40-6 20 20 0 0 1 40 6c0 14-10 30-40 52z" fill="#e8667a"/>',
    leaf: '<path d="M18 82C18 40 46 14 88 12c-2 42-28 70-70 70z" fill="#5fae6e"/><path d="M22 78L70 30" stroke="#3d8a4f" stroke-width="4"/>',
    fish: '<path d="M14 50c14-20 44-24 62 0-18 24-48 20-62 0z" fill="#4fa3c7"/><path d="M74 50l16-14v28z" fill="#4fa3c7"/><circle cx="32" cy="46" r="4" fill="#1d3a4a"/>'
  };
  MG.cards = function (ctx) {
    var L0 = layer(), mg = L0.mg, r = L0.r, f = forced('cards'), rival = ctx.rival || 'Doyun';
    var H = hud(mg, [['me', 'You 0'], ['rv', rival + ' 0'], ['tm', '0:45']]);
    var keys = Object.keys(ICONS), deck = keys.concat(keys);
    var rnd = ctx.rand || Math.random;
    for (var i = deck.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
    var gap = Math.max(8, Math.min(14, r.w * 0.015)), top = 60, pad = 18;
    var cell = Math.min(124, Math.min((r.w - pad * 2 - gap * 3) / 4, (r.h - top - pad - gap * 2) / 3) * 0.98);   // room stays visible around the cards
    var grid = UI.el('div', 'cards-grid'); mg.appendChild(grid);
    var gw = cell * 4 + gap * 3, gh = cell * 3 + gap * 2;
    grid.style.cssText = 'left:' + ((r.w - gw) / 2) + 'px;top:' + (top + (r.h - top - pad - gh) / 2) + 'px;gap:' + gap + 'px;grid-template-columns:repeat(4,' + cell + 'px);grid-auto-rows:' + cell + 'px';
    var cards = deck.map(function (k, i) {
      var b = UI.el('button', 'mcard'); b.type = 'button'; b.dataset.k = k; b.dataset.i = i; b.setAttribute('aria-label', 'card ' + (i + 1));
      grid.appendChild(b); return b;
    });
    var open = [], mine = 0, theirs = 0, lock = false, done = false, start = W.t, resolveFn;
    var DUR = 45, RIVAL_EVERY = 7.2;
    function show(b, up) { b.classList.toggle('up', up); b.innerHTML = up ? '<svg viewBox="0 0 100 100">' + ICONS[b.dataset.k] + '</svg>' : ''; }
    function flip(b) {
      if (lock || done || b.classList.contains('up')) return;
      show(b, true); A.sfx('flip'); open.push(b);
      if (open.length === 2) {
        lock = true;
        var a = open[0], c = open[1];
        if (a.dataset.k === c.dataset.k) {
          setTimeout(function () { a.classList.add('done'); c.classList.add('done'); a.disabled = c.disabled = true; open = []; lock = false; mine++; A.sfx('match', mine); H.set('me', 'You ' + mine); W.hop('me'); if (mine === 6) finish(); }, 260);
        } else setTimeout(function () { show(a, false); show(c, false); open = []; lock = false; }, 700);
      }
    }
    grid.addEventListener('click', function (e) { var b = e.target.closest('.mcard'); if (b) flip(b); });
    function finish() { if (done) return; done = true; var res = { pairs: mine, rival: theirs, won: mine === 6 && theirs < 6 }; setTimeout(function () { close(); resolveFn(f || res); }, 900); }
    return new Promise(function (res) {
      resolveFn = res;
      if (f) { setTimeout(function () { done = true; close(); res(f); }, 400); return; }
      var seen = {}, botT = 0;
      W.onFrame = function (dt) {
        var el = W.t - start, left = Math.max(0, DUR - el);
        H.set('tm', '0:' + String(Math.ceil(left)).padStart(2, '0'));
        var rv = Math.min(6, Math.floor(el / RIVAL_EVERY));
        if (rv !== theirs) { theirs = rv; H.set('rv', rival + ' ' + theirs); if (W.chars.rival) W.hop('rival'); }
        if (theirs >= 6 || left <= 0) finish();
        if (bot() && !lock && !done) {
          botT += dt; if (botT < 0.45) return; botT = 0;
          var down = cards.filter(function (b) { return !b.classList.contains('up') && !b.disabled; });
          if (open.length === 1) { var mate = down.filter(function (b) { return b.dataset.k === open[0].dataset.k; })[0]; flip(mate || down[0]); }
          else if (down.length) flip(down[0]);
        }
      };
    });
  };

  // ======================================================= 3. rhythm (teen festival)
  MG.rhythm = function (ctx) {
    var L0 = layer(), mg = L0.mg, r = L0.r, f = forced('rhythm');
    var H = hud(mg, [['acc', 'Perfect 0'], ['cb', 'Combo 0']]);
    var hn = hint(mg, 'Keys A S D or ← ↓ →, or tap the lanes');
    var cv = UI.el('canvas'); mg.appendChild(cv);
    var dpr = Math.min(2, root.devicePixelRatio || 1); cv.width = r.w * dpr; cv.height = r.h * dpr;
    var g = cv.getContext('2d'); g.scale(dpr, dpr);
    var BPM = 104, eighth = 60 / BPM / 2, rnd = ctx.rand || Math.random, notes = [], tt = 2.2;
    var bars = [[0, 1, 2, 1], [0, -1, 2, -1], [1, 1, 0, 2], [2, -1, 0, 1], [0, 2, 1, -1], [2, 1, 0, -1]];
    for (var b = 0; b < 9; b++) { var pat = bars[Math.floor(rnd() * bars.length)]; for (var s = 0; s < 4; s++) { if (pat[s] >= 0) notes.push({ t: tt + (b * 4 + s) * eighth * 1.5, lane: pat[s], hit: 0 }); } }
    var END = notes[notes.length - 1].t + 1.6, start = W.t, laneW = Math.min(96, r.w / 5), cx = r.w / 2, hitY = r.h - 86, speed = (hitY - 60) / 1.6;
    var perfect = 0, good = 0, combo = 0, done = false, flash = [0, 0, 0], beatN = -1, resolveFn, msg = '', msgT = 0;
    function laneX(l) { return cx + (l - 1) * laneW; }
    function press(l) {
      var now = W.t - start, best = null, bd = 1;
      notes.forEach(function (n) { if (!n.hit && n.lane === l) { var d = Math.abs(n.t - now); if (d < bd) { bd = d; best = n; } } });
      flash[l] = 1;
      if (best && bd < 0.14) {
        best.hit = bd < 0.06 ? 2 : 1; if (best.hit === 2) perfect++; else good++; combo++;
        A.sfx('hit', l); W.hop('me'); if (W.chars.friend && combo % 4 === 0) W.hop('friend');
        msg = best.hit === 2 ? 'Perfect' : 'Good'; msgT = 0.5;
      } else { combo = 0; A.sfx('miss'); msg = 'Miss'; msgT = 0.4; }
      H.set('acc', 'Perfect ' + perfect); H.set('cb', 'Combo ' + combo);
    }
    var KEYS = { a: 0, s: 1, d: 2, ArrowLeft: 0, ArrowDown: 1, ArrowRight: 2, j: 0, k: 1, l: 2 };
    var stop = input(mg, function (kind, e) {
      if (kind === 'key') { if (KEYS[e] != null) press(KEYS[e]); return; }
      var x = e.clientX - r.x; var l = Math.round((x - cx) / laneW) + 1; if (l >= 0 && l <= 2) press(l);
    });
    function draw() {
      g.clearRect(0, 0, r.w, r.h);
      var now = W.t - start;
      g.fillStyle = 'rgba(30, 24, 52, 0.55)'; roundRect(g, cx - laneW * 1.5 - 8, 52, laneW * 3 + 16, r.h - 52 - 14, 18); g.fill();
      for (var l = 0; l < 3; l++) {
        var x = laneX(l);
        g.fillStyle = 'rgba(255,255,255,' + (0.06 + flash[l] * 0.25) + ')'; g.fillRect(x - laneW / 2 + 4, 60, laneW - 8, r.h - 82);
        g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3; g.beginPath(); g.arc(x, hitY, laneW * 0.3, 0, 7); g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.75)'; g.font = '600 13px "NS Inter", sans-serif'; g.textAlign = 'center'; g.fillText(['A', 'S', 'D'][l], x, hitY + laneW * 0.3 + 18);
      }
      notes.forEach(function (n) {
        if (n.hit) return;
        var y = hitY - (n.t - now) * speed; if (y < 40 || y > r.h + 30) return;
        g.fillStyle = ['#f28c8c', '#f7c66a', '#86b8e8'][n.lane];
        g.beginPath(); g.arc(laneX(n.lane), y, laneW * 0.26, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(laneX(n.lane) - laneW * 0.08, y - laneW * 0.08, laneW * 0.07, 0, 7); g.fill();
      });
      if (msgT > 0) { g.globalAlpha = Math.min(1, msgT * 3); g.fillStyle = '#fff'; g.font = '600 28px "NS Fraunces", serif'; g.textAlign = 'center'; g.fillText(msg, cx, hitY - 120); g.globalAlpha = 1; }
      g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(cx - laneW * 1.5, r.h - 22, laneW * 3 * Math.min(1, now / END), 4);
    }
    return new Promise(function (res) {
      resolveFn = res;
      if (f) { setTimeout(function () { done = true; stop(); close(); res(f); }, 400); return; }
      W.onFrame = function (dt) {
        var now = W.t - start;
        var bt = Math.floor((now - tt) / (eighth * 3)); if (bt > beatN && now > tt - 0.01) { beatN = bt; A.sfx('tock'); }
        for (var l = 0; l < 3; l++) flash[l] = Math.max(0, flash[l] - dt * 4);
        msgT = Math.max(0, msgT - dt);
        notes.forEach(function (n) { if (!n.hit && now - n.t > 0.16) { n.hit = -1; combo = 0; H.set('cb', 'Combo 0'); } });
        if (bot()) notes.forEach(function (n) { if (!n.hit && Math.abs(n.t - now) < 0.02) press(n.lane); });
        hn.style.opacity = now > 4 ? 0 : 1;
        draw();
        if (now > END && !done) { done = true; stop(); var acc = (perfect + good * 0.7) / notes.length; setTimeout(function () { close(); res({ acc: +acc.toFixed(3), perfect: perfect, good: good, total: notes.length }); }, 600); }
      };
    });
  };
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  // ======================================================= 4. night-study escape (study hall)
  MG.escape = function (ctx) {
    var L0 = layer(), mg = L0.mg, r = L0.r, f = forced('escape');
    var H = hud(mg, [['st', 'Supervisor: dozing'], ['pr', 'Gate 0%']]);
    var hn = hint(mg, 'Hold Space or press and hold to sneak. Freeze when he stirs.');
    var cv = UI.el('canvas'); mg.appendChild(cv);
    var dpr = Math.min(2, root.devicePixelRatio || 1); cv.width = r.w * dpr; cv.height = r.h * dpr;
    var g = cv.getContext('2d'); g.scale(dpr, dpr);
    var holding = false, prog = 0, strikes = 0, state = 'closed', stT = 0, stDur = 2.2, start = W.t, done = false, rnd = ctx.rand || Math.random, shake = 0;
    var path = ctx.path || [], me = W.chars.me;
    var stop = input(mg, function (kind, k) { if (kind === 'ptr' || k === ' ' || k === 'Enter') holding = true; }, function (kind, k) { if (kind === 'ptr' || k === ' ' || k === 'Enter') holding = false; });
    function next() {
      if (state === 'closed') { state = 'stir'; stDur = 0.75; }
      else if (state === 'stir') { state = 'open'; stDur = 1.0 + rnd() * 0.9; }
      else { state = 'closed'; stDur = 1.5 + rnd() * 1.8; }
      stT = 0;
      H.set('st', 'Supervisor: ' + { closed: 'dozing', stir: 'stirring…', open: 'LOOKING' }[state]);
      if (state === 'stir') A.sfx('tock');
    }
    function placeMe() {
      if (!me || path.length < 2) return;
      var k = prog / 100 * (path.length - 1), i = Math.min(path.length - 2, Math.floor(k)), u = k - i;
      me.position.lerpVectors(path[i], path[i + 1], u);
      me.rotation.y = Math.atan2(path[i + 1].x - path[i].x, path[i + 1].z - path[i].z);
      me.userData.walk = holding ? 0.6 : 0;
    }
    function drawEye() {
      g.clearRect(0, 0, r.w, r.h);
      var ex = r.w / 2, ey = 110, R = 46;
      g.save(); g.translate(ex + (shake > 0 ? Math.sin(W.t * 60) * 6 * shake : 0), ey);
      g.fillStyle = 'rgba(255,255,255,0.94)'; g.beginPath(); g.ellipse(0, 0, R * 1.5, R, 0, 0, 7); g.fill();
      var open = state === 'closed' ? 0.06 : state === 'stir' ? 0.45 : 1;
      g.fillStyle = '#2b2330'; g.beginPath(); g.ellipse(0, 0, R * 1.2, R * 0.75 * open, 0, 0, 7); g.fill();
      if (open > 0.3) { g.fillStyle = state === 'open' ? '#e0574c' : '#6a5c74'; g.beginPath(); g.arc(0, 0, R * 0.36 * open, 0, 7); g.fill(); }
      g.restore();
      // progress strip
      var px = r.w * 0.15, pw = r.w * 0.7, py = r.h - 70;
      g.fillStyle = 'rgba(255,255,255,0.3)'; roundRect(g, px, py, pw, 10, 5); g.fill();
      g.fillStyle = '#f2b84b'; roundRect(g, px, py, Math.max(10, pw * prog / 100), 10, 5); g.fill();
      for (var s = 0; s < 2; s++) { g.fillStyle = s < strikes ? '#e0574c' : 'rgba(255,255,255,0.4)'; g.beginPath(); g.arc(px + pw + 24 + s * 18, py + 5, 6, 0, 7); g.fill(); }
    }
    return new Promise(function (res) {
      if (f) { setTimeout(function () { done = true; stop(); close(); res(f); }, 400); return; }
      W.onFrame = function (dt) {
        stT += dt; if (stT > stDur) next();
        if (bot()) holding = state === 'closed' && stT < stDur - 0.15;
        if (holding) prog = Math.min(100, prog + dt * 11.5);
        if (holding && state === 'open' && !done) {
          strikes++; holding = false; shake = 1; A.sfx('alarm'); state = 'closed'; stT = 0; stDur = 1.6;
          H.set('st', strikes >= 2 ? 'Caught!' : 'He glares… then dozes off');
          if (strikes >= 2) end(false);
        }
        shake = Math.max(0, shake - dt * 2);
        H.set('pr', 'Gate ' + Math.floor(prog) + '%');
        hn.style.opacity = prog > 8 ? 0 : 1;
        placeMe(); drawEye();
        if (prog >= 100) end(true);
        if (W.t - start > 40 && !done) end(false);
      };
      function end(made) { if (done) return; done = true; stop(); if (me) me.userData.walk = 0; if (made) A.sfx('yes'); setTimeout(function () { close(); res({ went: true, made: made, strikes: strikes }); }, 900); }
    });
  };

  // ======================================================= 5. side window (office)
  MG.sidewin = function (ctx) {
    var L0 = layer(), mg = L0.mg, r = L0.r, f = forced('sidewin');
    var H = hud(mg, [['pr', 'Side project 0%'], ['bs', 'Boss: far']]);
    var hn = hint(mg, 'Hold to work on your project. Let go when the boss comes near.');
    var cv = UI.el('canvas'); mg.appendChild(cv);
    var dpr = Math.min(2, root.devicePixelRatio || 1); cv.width = r.w * dpr; cv.height = r.h * dpr;
    var g = cv.getContext('2d'); g.scale(dpr, dpr);
    var holding = false, prog = 0, caught = 0, start = W.t, done = false, boss = W.chars.boss, rnd = ctx.rand || Math.random;
    var desk = ctx.desk || new T.Vector3(-0.9, 0, -0.82), route = ctx.route || [], ri = 0, pause = 0, danger = 0, DUR = 30;
    var stop = input(mg, function (kind, k) { if (kind === 'ptr' || k === ' ' || k === 'Enter') holding = true; }, function (kind, k) { if (kind === 'ptr' || k === ' ' || k === 'Enter') holding = false; });
    function moveBoss(dt) {
      if (!boss || !route.length) return;
      if (pause > 0) { pause -= dt; boss.userData.walk = 0; return; }
      var tgt = route[ri], p = boss.position, d = tgt.distanceTo(p);
      if (d < 0.05) { ri = (ri + 1) % route.length; pause = 0.4 + rnd() * 1.2; return; }
      var step = Math.min(d, dt * 0.75); p.add(tgt.clone().sub(p).normalize().multiplyScalar(step));
      boss.rotation.y = Math.atan2(tgt.x - p.x, tgt.z - p.z); boss.userData.walk = 1;
    }
    function draw() {
      g.clearRect(0, 0, r.w, r.h);
      var mw = Math.min(r.w * 0.62, 460), mh = mw * 0.58, mx = (r.w - mw) / 2, my = r.h - mh - 40;
      g.fillStyle = '#202228'; roundRect(g, mx - 10, my - 10, mw + 20, mh + 20, 12); g.fill();
      g.fillStyle = '#f4f6f9'; g.fillRect(mx, my, mw, mh);
      // spreadsheet
      g.strokeStyle = '#d5dbe3'; g.lineWidth = 1;
      for (var y = my + 18; y < my + mh; y += 18) { g.beginPath(); g.moveTo(mx, y); g.lineTo(mx + mw, y); g.stroke(); }
      for (var x = mx + 40; x < mx + mw; x += 70) { g.beginPath(); g.moveTo(x, my); g.lineTo(x, my + mh); g.stroke(); }
      g.fillStyle = '#9aa6b5'; for (var i = 0; i < 40; i++) g.fillRect(mx + 46 + (i % 6) * 70, my + 22 + Math.floor(i / 6) * 18, 30 + (i * 13) % 26, 8);
      // the side window
      var k = holding ? 1 : 0.0, sw = mw * (0.3 + 0.62 * k), sh = mh * (0.26 + 0.64 * k), sx = mx + mw - sw - 8, sy = my + mh - sh - 8;
      if (k > 0) {
        g.fillStyle = '#1e2433'; roundRect(g, sx, sy, sw, sh, 8); g.fill();
        g.fillStyle = '#f2b84b'; g.fillRect(sx + 14, sy + 14, (sw - 28) * prog / 100, 8);
        g.fillStyle = '#7fb3a0'; for (var j = 0; j < 8; j++) g.fillRect(sx + 14, sy + 34 + j * 14, 40 + ((j * 37 + Math.floor(prog)) % 120), 6);
      }
      // danger bar
      g.fillStyle = 'rgba(255,255,255,0.35)'; roundRect(g, mx, my - 34, mw, 8, 4); g.fill();
      g.fillStyle = danger > 0.66 ? '#e0574c' : danger > 0.33 ? '#f2b84b' : '#7fb3a0'; roundRect(g, mx, my - 34, Math.max(8, mw * danger), 8, 4); g.fill();
    }
    return new Promise(function (res) {
      if (f) { setTimeout(function () { done = true; stop(); close(); res(f); }, 400); return; }
      W.onFrame = function (dt) {
        moveBoss(dt);
        var d = boss ? boss.position.distanceTo(desk) : 9; danger = Math.max(0, Math.min(1, (2.6 - d) / 1.6));
        if (bot()) holding = danger < 0.45;
        if (holding) { prog = Math.min(100, prog + dt * 6.5); if (Math.random() < dt * 8) A.sfx('type'); }
        if (holding && danger >= 1 && !done) { caught = 1; A.sfx('alarm'); end(); }
        H.set('pr', 'Side project ' + Math.floor(prog) + '%'); H.set('bs', 'Boss: ' + (danger > 0.66 ? 'RIGHT THERE' : danger > 0.33 ? 'close' : 'far'));
        hn.style.opacity = prog > 6 ? 0 : 1;
        draw();
        if ((W.t - start > DUR || prog >= 100) && !done) end();
      };
      function end() { if (done) return; done = true; stop(); if (boss) boss.userData.walk = 0; setTimeout(function () { close(); res({ progress: Math.floor(prog), caught: caught }); }, 900); }
    });
  };

  MG.close = close;
  root.NSMini = MG;
})(this);
