/* N-Saeng (N生) — the flow of one life: title, ten memories, seven rooms, the rooftop, an ending.
   Written by Claude (Anthropic) from the N-Saeng design document. */
(function () {
  'use strict';
  var S = window.NSStory, W = window.NSWorld, A = window.NSAudio, UI = window.UI, MG = window.NSMini, $ = UI.$, T = window.THREE;
  var NS = window.__ns = window.__ns || {};
  var G = { L: null, st: null, found: loadFound(), life: 0, look: null, busy: false };
  NS.G = G;

  var AGES = [5, 9, 14, 17, 23, 29, 35];
  var ROOM_BG = {
    rooftop: ['#d79a85', '#59406e'], kindergarten: ['#bfe4ff', '#f6d7e8'], classroom: ['#d7ecff', '#f3e9d0'], teen: ['#2f2c55', '#120f26'],
    studyhall: ['#141a40', '#05071a'], studio: ['#1d2150', '#090b22'], office: ['#f0d9c4', '#c9b2c9']
  };
  var ACCENT = { rooftop: '#c8644a', kindergarten: '#e0785a', classroom: '#3f7d5c', teen: '#5b5fb8', studyhall: '#3d5a99', studio: '#b0683f', office: '#8a5a86' };

  function loadFound() { try { return JSON.parse(localStorage.getItem('nsaeng.endings') || '[]'); } catch (e) { return []; } }
  function saveFound() { try { localStorage.setItem('nsaeng.endings', JSON.stringify(G.found)); } catch (e) {} }

  // ---------------------------------------------------------------- layout
  function layout() {
    var r = G.titleMode ? UI.titleRect() : UI.stageRect();
    W.setLayout(r.x, r.y, r.w, r.h);
    var mg = $('mg'); if (!mg.hidden) { mg.style.left = r.x + 'px'; mg.style.top = r.y + 'px'; mg.style.width = r.w + 'px'; mg.style.height = r.h + 'px'; }
    UI.centerAll();
  }

  // ---------------------------------------------------------------- the story card
  var card = {
    show: function () { var c = $('card'); if (c.hidden) return UI.fadeIn(c, 320, 14); return Promise.resolve(); },
    hide: function () { var c = $('card'); if (!c.hidden) return UI.fadeOut(c, 240); return Promise.resolve(); },
    head: function (chip, place, year, accent) {
      $('c-age').textContent = chip; $('c-place').textContent = place; $('c-year').textContent = year;
      document.documentElement.style.setProperty('--accent', accent || '#d9774f');
      UI.center($('c-age'));
    },
    clear: function () { $('c-body').innerHTML = ''; $('c-choices').innerHTML = ''; $('c-feel').hidden = true; $('c-next').hidden = true; },
    say: function (text, cls) {
      if (!text) return Promise.resolve();
      var p = UI.el('p', cls || '', UI.esc(text)); $('c-body').appendChild(p);
      var sc = $('c-scroll'); sc.scrollTop = sc.scrollHeight;
      return UI.fadeIn(p, 300, 8).then(function () { return UI.wait(NS.fast ? 0 : 140); });
    },
    feel: function (text) {
      if (!text) return Promise.resolve();
      var f = $('c-feel'); f.textContent = text; A.sfx('feel');
      return UI.fadeIn(f, 380, 6);
    },
    choose: function (opts, timeoutMs) {
      var box = $('c-choices'); box.innerHTML = '';
      var btns = opts.map(function (t, i) {
        var b = UI.el('button', 'choice', '<span class="k">' + (i + 1) + '</span><span class="t">' + UI.esc(t) + '</span>');
        b.type = 'button'; b.dataset.i = i; box.appendChild(b); return b;
      });
      UI.centerAll(box);
      var sc = $('c-scroll'); sc.scrollTop = sc.scrollHeight;
      var bar = null;
      if (timeoutMs) { bar = UI.el('div', 'timer', '<i></i>'); $('c-body').appendChild(bar); }
      return new Promise(function (res) {
        var done = false, t0 = performance.now();
        function pick(i) {
          if (done) return; done = true;
          removeEventListener('keydown', key);
          btns.forEach(function (b, j) { b.disabled = true; if (j === i) b.classList.add('picked'); });
          A.sfx('choose', i);
          setTimeout(function () { box.innerHTML = ''; if (bar) bar.remove(); res(i); }, NS.fast ? 0 : 380);
        }
        function key(e) { var n = parseInt(e.key, 10); if (n >= 1 && n <= btns.length) pick(n - 1); }
        addEventListener('keydown', key);
        btns.forEach(function (b, i) { b.addEventListener('click', function () { pick(i); }); });
        btns.forEach(function (b, i) { UI.fadeIn(b, 260 + i * 70, 6); });
        if (timeoutMs) (function tick() {
          if (done) return;
          var k = (performance.now() - t0) / timeoutMs;
          bar.firstChild.style.transform = 'scaleX(' + Math.max(0, 1 - k).toFixed(4) + ')';
          if (k >= 1) pick(-1); else requestAnimationFrame(tick);
        })();
      });
    },
    next: function (label, ghost) {
      var b = $('c-next'); b.innerHTML = UI.esc(label || 'Continue'); b.className = 'btn ' + (ghost ? 'ghost' : 'primary');
      b.hidden = false; UI.center(b); UI.fadeIn(b, 220);
      var sc = $('c-scroll'); sc.scrollTop = sc.scrollHeight;
      return new Promise(function (res) {
        function go() { b.removeEventListener('click', go); removeEventListener('keydown', key); b.hidden = true; A.sfx('page'); res(); }
        function key(e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }
        b.addEventListener('click', go);
        setTimeout(function () { if (!b.hidden) addEventListener('keydown', key); }, NS.fast ? 0 : 250);
      });
    },
    // two buttons side by side (e.g. Play / Skip)
    pair: function (a, b) {
      var box = $('c-choices'); box.innerHTML = '';
      var row = UI.el('div', 'pairrow'); row.style.cssText = 'display:flex;gap:10px;justify-content:flex-end';
      var b1 = UI.el('button', 'btn ghost', UI.esc(b)), b2 = UI.el('button', 'btn primary', UI.esc(a)); b1.type = b2.type = 'button';
      row.appendChild(b1); row.appendChild(b2); box.appendChild(row); UI.centerAll(row);
      return new Promise(function (res) {
        function done(v) { removeEventListener('keydown', key); box.innerHTML = ''; A.sfx('page'); res(v); }
        function key(e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); done(true); } }
        b2.addEventListener('click', function () { done(true); }); b1.addEventListener('click', function () { done(false); });
        setTimeout(function () { addEventListener('keydown', key); }, NS.fast ? 0 : 250);
      });
    }
  };
  G.card = card;

  // ---------------------------------------------------------------- HUD
  function thread(age) {
    var ol = $('thread'); ol.innerHTML = '';
    AGES.forEach(function (a) { var li = UI.el('li', a === age ? 'now' : a < age ? 'done' : '', String(a)); ol.appendChild(li); });
    UI.centerAll(ol);
  }
  function endingsPill() { ['btn-memories'].forEach(function (id) { var b = $(id); b.innerHTML = 'Endings ' + G.found.length + '/12'; UI.center(b); }); }

  // ---------------------------------------------------------------- characters
  function myLook(age, outfit) {
    var lk = S.look(G.L, age); lk.outfit = outfit; return lk;
  }
  function npcLook(who, age, outfit) {
    var base = who === 'friend' ? S.FRIEND[G.L.friend].look : who === 'rival' ? S.RIVAL.look : who === 'crush' ? S.CRUSH.look
      : who === 'boss' ? { hair: 'short', hairColor: '#3a3330', gender: 'boy' } : who === 'teacher' ? { hair: 'bob', hairColor: '#2a2220', gender: 'girl' } : { hair: 'short', gender: 'boy' };
    var lk = Object.assign({ skin: '#f1c6a4', blush: true }, base, { age: age, outfit: outfit });
    if (age <= 5 && base.hair === 'long') lk.hair = 'bob';
    if (outfit === 'tee' || outfit === 'casual' || outfit === 'final') lk.shirt = base.shirt;
    return lk;
  }
  var OFFS = { friend: [0.62, 0.35], rival: [-0.6, 0.42], crush: [0.66, -0.3], teacher: [-0.8, -0.2] };
  function cast(list, st, spot) {
    (list || []).forEach(function (who) {
      W.setChar(who, npcLook(who, st.age, st.outfit === 'smock' ? 'smock' : st.age >= 23 ? 'casual' : st.outfit), spot, OFFS[who]);
      W.lookAtCam(who);
    });
  }
  function describeChange(a, b) {
    if (!a) return '';
    var bits = [];
    if (b.glasses && !a.glasses) bits.push('glasses now');
    if (b.circles && !a.circles) bits.push('grey shadows under your eyes');
    if (!b.circles && a.circles) bits.push('the shadows under your eyes are gone');
    if (b.build === 'fit' && a.build !== 'fit') bits.push('shoulders like someone who runs');
    if (b.build === 'round' && a.build !== 'round') bits.push('rounder cheeks');
    if (b.hairColor !== a.hairColor) bits.push(b.hairColor === '#c9a15a' ? 'hair the color of instant noodles' : 'purple hair, on purpose');
    if (b.hair === 'trendy' || b.hair === 'wave') { if (a.hair !== b.hair) bits.push('a haircut straight out of a magazine'); }
    if (b.hair === 'messy' && a.hair !== 'messy') bits.push('hair that has not met a comb this week');
    if (!bits.length) return '';
    var s = bits.length === 1 ? bits[0] : bits.slice(0, -1).join(', ') + ' and ' + bits[bits.length - 1];
    return 'You catch your reflection in the window: ' + s + '. When did that happen?';
  }

  // ---------------------------------------------------------------- transitions
  function ageCard(st) {
    var ac = $('agecard');
    $('ag-num').textContent = st.age; $('ag-year').textContent = st.year; $('ag-place').textContent = st.place;
    A.sfx('stage', AGES.indexOf(st.age));
    return UI.fadeIn(ac, 500).then(function () { return UI.wait(NS.fast ? 50 : 1300); }).then(function () { return UI.fadeOut(ac, 500); });
  }
  function enterRoom(st) {
    var bg = ROOM_BG[st.room];
    W.clearChars();
    return Promise.all([W.showRoom(st.room), UI.setBg(bg[0], bg[1], 900), ageCard(st)]).then(function () {
      A.music(st.id); A.room(st.room);
    });
  }

  // ---------------------------------------------------------------- title
  function title() {
    G.busy = false; G.titleMode = true; layout();
    $('hud').hidden = true; card.hide(); $('ending').hidden = true;
    W.clearChars(); W.setFocus(false);
    UI.setBg(ROOM_BG.rooftop[0], ROOM_BG.rooftop[1], 0);
    return W.showRoom('rooftop', true).then(function () {
      W.setChar('me', { gender: 'girl', age: 35, hair: 'bob', hairColor: '#231b17', outfit: 'casual', blush: true }, 'edge');
      W.setChar('friend', { gender: 'boy', age: 35, hair: 'short', hairColor: '#1e1a18', outfit: 'casual', shirt: '#4f86d9', blush: true }, 'edge', [0.62, 0.25]);
      W.chars.me.rotation.y = W.chars.friend.rotation.y = Math.PI * 0.82;
      UI.fadeIn($('title'), 500);
      UI.centerAll($('title'));
    });
  }

  // ---------------------------------------------------------------- one life
  function begin() {
    if (G.busy) return; G.busy = true;
    A.resume(); A.music('title'); A.room('rooftop');
    G.life++;
    var seed = NS.seed || ((Date.now() ^ (G.life * 2654435761)) >>> 0);
    G.L = S.newLife(seed); G.look = null;
    UI.fadeOut($('title'), 300); G.titleMode = false; layout();
    $('hud').hidden = false; thread(35); endingsPill(); UI.centerAll($('hud'));
    return opening().then(function () {
      var chain = Promise.resolve();
      S.STAGES.forEach(function (st) { chain = chain.then(function () { return st.final ? finale(st) : stage(st); }); });
      return chain;
    }).catch(function (e) { console.error(e); });
  }
  NS.begin = begin;

  function opening() {
    card.clear(); card.head('Tonight', 'The rooftop', 'Summer 2026', ACCENT.rooftop);
    W.clearChars();
    W.setChar('me', { gender: 'girl', age: 35, hair: 'bob', hairColor: '#231b17', outfit: 'casual', blush: true }, 'edge');
    W.chars.me.rotation.y = Math.PI * 0.82;
    W.setFocus(true, 'edge');
    return card.show()
      .then(function () { return card.say('It\'s your thirty-fifth birthday. The string lights on the roof are on. Before anyone comes up the stairs, you try to remember how you got here.', 'sys'); })
      .then(function () { return card.next('Remember'); })
      .then(function () {
        var chain = Promise.resolve();
        S.QUESTIONS.forEach(function (Q, qi) {
          chain = chain.then(function () {
            card.clear();
            $('c-age').textContent = qi ? qi + ' / ' + (S.QUESTIONS.length - 1) : 'First'; UI.center($('c-age'));
            return card.say(Q.q, 'q').then(function () { NS.prompt = { kind: 'q', id: Q.id, n: qi }; return card.choose(Q.opts.map(function (o) { return o.t; })); }).then(function (i) {
              var o = Q.opts[i];
              S.apply(G.L, o.roll ? S.roll(G.L, o.roll) : o.fx);
              G.L.log.push(['q', Q.id, i]);
              if (Q.id === 'gender') { W.setChar('me', { gender: G.L.gender, age: 35, hair: G.L.gender === 'girl' ? 'bob' : 'short', hairColor: '#231b17', outfit: 'casual', blush: true }); W.hop('me'); }
            });
          });
        });
        return chain;
      })
      .then(function () { card.clear(); $('c-age').textContent = 'Tonight'; UI.center($('c-age')); return card.say('Memory is a funny thing. You can\'t be sure it happened exactly like that. Let\'s start at the beginning.', 'sys'); })
      .then(function () { return card.next('Go back to 1996'); });
  }

  function stage(st) {
    G.st = st;
    return card.hide().then(function () { W.setFocus(false); return enterRoom(st); }).then(function () {
      thread(st.age);
      var lk = myLook(st.age, st.outfit), change = describeChange(G.look, lk);
      G.look = lk;
      W.setChar('me', lk, 'door'); W.walkTo('me', 'main');
      card.clear(); card.head('Age ' + st.age, st.place, st.year, ACCENT[st.room]);
      return card.show().then(function () { return card.say(S.fill(G.L, st.intro), 'sys'); })
        .then(function () { return change ? card.say(change) : null; })
        .then(function () { return card.next('Continue'); });
    }).then(function () {
      var chain = Promise.resolve();
      st.scenes.forEach(function (sc) { chain = chain.then(function () { return scene(st, sc); }); });
      return chain;
    });
  }

  function snapshot(L) { return { body: L.body, mind: L.mind, heart: L.heart, social: L.social, money: L.money, stress: L.stress }; }
  function diff(a, b) { var d = {}; Object.keys(a).forEach(function (k) { if (b[k] !== a[k]) d[k] = b[k] - a[k]; }); return d; }

  function scene(st, sc) {
    var L = G.L, before = snapshot(L);
    card.clear();
    W.clearChars(['me']);
    cast(sc.cast, st, sc.spot);
    W.setFocus(true, sc.spot);
    var walk = W.walkTo('me', sc.spot);
    var text = S.fill(L, sc.textFn ? sc.textFn(L) : sc.text);
    var p = Promise.all([walk, card.say(text)]);
    if (sc.kind === 'game') p = p.then(function () { return game(st, sc); });
    else p = p.then(function () { NS.prompt = { kind: 'scene', id: sc.id }; return card.choose(sc.opts.map(function (o) { return S.fill(L, o.t); })); }).then(function (i) {
      var o = sc.opts[i], out = [];
      L.log.push([sc.id, i]);
      S.apply(L, o.fx); W.hop('me');
      if (o.r) out.push(S.fill(L, o.r));
      if (o.after) out.push(S.fill(L, o.after(L)));
      if (sc.after) out.push(S.fill(L, sc.after(L)));
      var c = Promise.resolve();
      out.forEach(function (t) { c = c.then(function () { return card.say(t, 'result'); }); });
      return c;
    });
    return p.then(function () { return card.feel(S.feeling(L, diff(before, snapshot(L)))); })
      .then(function () { return card.next('Continue'); });
  }

  var SKIP = { tower: { n: 5 }, cards: { pairs: 4, rival: 6, won: false }, rhythm: { acc: 0.5 }, sidewin: { progress: 40, caught: 0 }, escape: { went: true, made: false, strikes: 2 } };
  function game(st, sc) {
    var L = G.L, id = sc.game, ctx = { rand: S.rng(L.seed + 101 * (AGES.indexOf(st.age) + 1)), rival: S.RIVAL.name };
    var run;
    if (id === 'interview') run = interview();
    else if (id === 'escape') {
      NS.prompt = { kind: 'escape', id: sc.id };
      run = card.choose(['Go.', 'Stay at your desk.']).then(function (i) {
        if (i === 1) return { went: false };
        W.setChar('teacher', npcLook('teacher', 40, 'cardigan'), 'vend', [-0.6, 2.4]); W.chars.teacher.rotation.y = Math.PI / 2;
        if (W.chars.friend) W.walkTo('friend', 'door');
        var path = [W.spot('seat').pos, new T.Vector3(1.6, 0, 1.5), W.spot('door').pos];
        ctx.path = path;
        return play(id, ctx);
      });
    } else {
      if (id === 'sidewin') {
        W.setChar('boss', npcLook('boss', 50, 'suit'), 'door');
        var B = function (x, y) { return new T.Vector3(x, 0, -y); };
        ctx.route = [B(0.1, -0.3), B(-0.4, -0.05), B(0.1, -0.3), B(2.0, 0.4), B(1.9, 1.6), B(0.6, -1.3), B(2.3, -2.2)];
        ctx.desk = W.spot('main').pos.clone();
      }
      NS.prompt = { kind: 'play', id: sc.id, game: id };
      run = card.pair('Play', 'Skip').then(function (go) { return go ? play(id, ctx) : SKIP[id]; });
    }
    return run.then(function (res) {
      L.log.push([sc.id, res]);
      var out = S.GAME_FX[id](L, res);
      S.apply(L, out.fx); W.hop('me');
      W.setFocus(true, sc.spot);
      if (id === 'escape' || id === 'sidewin') { W.place('me', sc.spot); W.removeChar('teacher'); W.removeChar('boss'); }
      return card.say(S.fill(L, out.text), 'result');
    });
  }
  function play(id, ctx) {
    $('c-choices').innerHTML = '';
    var hint = { tower: 'Stack the blocks.', cards: 'Find all six pairs before ' + S.RIVAL.name + ' does.', rhythm: 'Hit the notes as they reach the circles.', escape: 'Sneak to the back gate.', sidewin: 'Work on your project. Don\'t get caught.' }[id];
    return card.say(hint, 'who').then(function () { return MG[id](ctx); });
  }

  function interview() {
    var L = G.L, score = 0, chain = Promise.resolve();
    S.INTERVIEW.forEach(function (Q, qi) {
      chain = chain.then(function () {
        card.clear();
        return card.say('Question ' + (qi + 1) + ' of 3', 'who').then(function () { return card.say(Q.q, 'q'); })
          .then(function () { NS.prompt = { kind: 'iv', id: 'iv', n: qi }; return card.choose(Q.opts.map(function (o) { return o.t; }), NS.fast ? 60000 : 9000); })
          .then(function (i) {
            if (i < 0) { L.stress++; return card.say('…You freeze. The silence on the line is very loud.', 'result'); }
            var o = Q.opts[i]; score += S.interviewPoint(L, o);
            if (o.tag) L[o.tag]++; if (o.side) L.side += o.side;
            return card.say(['"Mm-hm," says the voice. You hear typing.', 'A short pause. "Interesting."', 'Somebody on their end laughs, kindly.'][qi], 'result');
          }).then(function () { return UI.wait(NS.fast ? 0 : 500); });
      });
    });
    return chain.then(function () { card.clear(); return card.say('"Thank you. We\'ll be in touch."', 'q'); }).then(function () { return { score: score }; });
  }

  // ---------------------------------------------------------------- 35
  function finale(st) {
    G.st = st;
    var L = G.L;
    return card.hide().then(function () { W.setFocus(false); return enterRoom(st); }).then(function () {
      thread(35);
      var lk = myLook(35, 'final'), change = describeChange(G.look, lk); G.look = lk;
      W.setChar('me', lk, 'table');
      card.clear(); card.head('Age 35', st.place, st.year, ACCENT.rooftop);
      return card.show().then(function () { return card.say(st.intro, 'sys'); })
        .then(function () { return change ? card.say(change) : null; })
        .then(function () { return card.next('Continue'); });
    }).then(function () {
      var lines = S.reunion(L), chain = Promise.resolve(), seats = { friend: 'seatR', rival: 'seatL', crush: 'edge' };
      lines.forEach(function (ln) {
        chain = chain.then(function () {
          card.clear();
          if (ln.who) {
            W.setChar(ln.who, npcLook(ln.who, 35, 'casual'), 'stairs');
            W.walkTo(ln.who, seats[ln.who]).then(function () { W.lookAtCam(ln.who); W.hop(ln.who); });
          }
          return card.say(S.fill(L, ln.line)).then(function () { return card.next('Continue'); });
        });
      });
      return chain;
    }).then(function () {
      card.clear(); W.setFocus(true, 'table');
      return card.say('Someone raises a paper cup of soju. "So. Are you happy?"', 'q')
        .then(function () { NS.prompt = { kind: 'happy', id: 'happy' }; return card.choose(['"Yes."', '"Getting there."', '"Ask me again next year."']); })
        .then(function (i) { L.log.push(['happy', i]); W.hop('me'); return ending(i); });
    });
  }

  function ending(happy) {
    var L = G.L, E = S.chooseEnding(L), idx = S.ENDINGS.indexOf(E);
    G.ending = E.id;
    if (G.found.indexOf(E.id) < 0) G.found.push(E.id);
    saveFound(); endingsPill();
    return card.hide().then(function () {
      var lk = myLook(35, E.outfit); W.setChar('me', lk); W.lookAtCam('me'); W.hop('me');
      W.setFocus(true, 'table');
      A.music('r35'); A.sfx('ending', idx);
      $('e-kicker').textContent = 'Ending ' + (idx + 1) + ' of 12';
      $('e-title').textContent = E.title;
      $('e-job').textContent = E.job;
      $('e-text').textContent = S.fill(L, E.text) + ' ' + ['You said yes, and you meant it.', 'Getting there, you said. It was true.', 'Ask me next year, you said. They will.'][happy];
      $('e-found').textContent = 'You have found ' + G.found.length + ' of 12 endings. Every life starts from the same ten memories, but no two go the same way.';
      var e = $('ending'); UI.fadeIn(e, 500);
      UI.centerAll(e);
      G.busy = false;
      NS.ended = E.id;
    });
  }

  // ---------------------------------------------------------------- memories
  var HINTS = { doctor: 'Numbers, olympiads, a white coat.', athlete: 'Run. Win a race or two.', artist: 'Notice the color of things.', founder: 'Build something on the side. Then jump.',
    chef: 'Help in the kitchen. Enter the right contest.', freelance: 'Say no to the safe road, more than once.', pace: 'Keep everything in balance. Sleep.',
    everyone: 'Take the safe road every time.', wander: 'Change your mind about everything.', friends: 'Keep your friends close, for thirty years.',
    firstlove: 'Keep a note with a moon on it.', burnout: 'Never rest. (Please don\'t.)' };
  function memories() {
    var g = $('mem-grid'); g.innerHTML = '';
    S.ENDINGS.forEach(function (e) {
      var got = G.found.indexOf(e.id) >= 0, d = UI.el('div', 'mem' + (got ? '' : ' lock'));
      d.innerHTML = '<small>' + UI.esc(e.job) + '</small><b>' + (got ? UI.esc(e.title) : '? ? ?') + '</b><span>' + UI.esc(got ? S.fill(G.L || S.newLife(1), e.text).split('. ')[0] + '.' : HINTS[e.id]) + '</span>';
      g.appendChild(d);
    });
    UI.fadeIn($('memories'), 250); UI.centerAll($('memories'));
  }

  // ---------------------------------------------------------------- wiring
  function wire() {
    $('btn-start').addEventListener('click', begin);
    $('btn-again').addEventListener('click', function () { UI.fadeOut($('ending'), 250).then(function () { begin(); }); });
    ['btn-memories', 'btn-memories2', 'btn-memories3'].forEach(function (id) { $(id).addEventListener('click', memories); });
    $('btn-closemem').addEventListener('click', function () { UI.fadeOut($('memories'), 200); });
    $('btn-credits').addEventListener('click', function () { UI.fadeIn($('credits'), 250); UI.centerAll($('credits')); });
    $('btn-closecred').addEventListener('click', function () { UI.fadeOut($('credits'), 200); });
    var snd = $('btn-sound');
    snd.addEventListener('click', function () { var m = !A.isMuted(); A.setMuted(m); snd.classList.toggle('off', m); snd.setAttribute('aria-label', m ? 'Sound off' : 'Sound on'); A.resume(); });
    addEventListener('pointerdown', function () { A.resume(); }, { once: true });
    addEventListener('keydown', function () { A.resume(); }, { once: true });
    addEventListener('resize', layout);
  }

  W.init($('view'));
  wire();
  layout();
  var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  fontsReady.then(function () { layout(); return title(); }).then(function () { NS.ready = true; });
})();
