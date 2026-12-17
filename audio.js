/* N-Saeng — procedural audio (Web Audio API). No samples: every sound is synthesised.
 * Adapted from Yeondeung's audio.js (same author): Karplus–Strong plucks, an FM bell, a convolver reverb,
 * plus a small generative score that changes key and tempo with each age, and a noise bed for each room.
 * Every call is logged with its time, so the same sounds can be rendered offline for the gameplay video.
 * Written by Claude. */
(function (root) {
  'use strict';
  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  // ---------- engine ----------
  function makeEngine(ctx) {
    var E = { ctx: ctx, cache: {}, amb: null };
    E.master = ctx.createGain(); E.master.gain.value = 0.8; E.master.connect(ctx.destination);
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.3;
    E.bus = ctx.createGain(); E.bus.connect(comp); comp.connect(E.master);
    E.music = ctx.createGain(); E.music.gain.value = 0.55; E.music.connect(E.bus);
    var len = Math.floor(ctx.sampleRate * 2.6), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (var ch = 0; ch < 2; ch++) { var d = buf.getChannelData(ch); for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    var conv = ctx.createConvolver(); conv.buffer = buf;
    var wet = ctx.createGain(); wet.gain.value = 0.3;
    E.verb = ctx.createGain(); E.verb.connect(conv); conv.connect(wet); wet.connect(E.master);
    return E;
  }

  function pluckBuffer(E, freq, bright) {
    var key = freq.toFixed(2) + '|' + bright;
    if (E.cache[key]) return E.cache[key];
    var ctx = E.ctx, sr = ctx.sampleRate, n = Math.floor(sr * 2.4), p = Math.max(2, Math.round(sr / freq));
    var buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0), ring = new Float32Array(p);
    for (var i = 0; i < p; i++) ring[i] = Math.random() * 2 - 1;
    var idx = 0, last = 0, decay = 0.4982 + bright * 0.0013;
    for (var j = 0; j < n; j++) {
      var cur = ring[idx], next = ring[(idx + 1) % p];
      ring[idx] = decay * (cur + next); d[j] = cur * 0.6 + last * 0.4; last = cur; idx = (idx + 1) % p;
    }
    E.cache[key] = buf; return buf;
  }
  function pluckAt(E, freq, vol, t, pan, bright, dest) {
    var ctx = E.ctx, src = ctx.createBufferSource(); src.buffer = pluckBuffer(E, freq, bright || 0);
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200 + (bright || 0) * 1600;
    var g = ctx.createGain(); g.gain.value = vol; var out = g;
    if (ctx.createStereoPanner) { var pn = ctx.createStereoPanner(); pn.pan.value = pan || 0; g.connect(pn); out = pn; }
    src.connect(lp); lp.connect(g); out.connect(dest || E.bus); out.connect(E.verb);
    src.start(t);
  }
  // soft electric-piano: sine with a little FM, for chords under the plucks
  function epAt(E, freq, vol, t, dur, dest) {
    var ctx = E.ctx, car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    car.frequency.value = freq; mod.frequency.value = freq * 2;
    mg.gain.setValueAtTime(freq * 0.9, t); mg.gain.exponentialRampToValueAtTime(freq * 0.05, t + dur);
    mod.connect(mg); mg.connect(car.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    car.connect(g); g.connect(dest || E.bus); g.connect(E.verb);
    car.start(t); mod.start(t); car.stop(t + dur + 0.05); mod.stop(t + dur + 0.05);
  }
  function bellAt(E, freq, vol, t) {
    var ctx = E.ctx;
    [[1, 1, 3.5, 3.6], [2.76, 0.35, 1.4, 1.4]].forEach(function (pp) {
      var car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
      car.frequency.value = freq * pp[0]; mod.frequency.value = freq * pp[0] * 1.41;
      mg.gain.setValueAtTime(freq * pp[2], t); mg.gain.exponentialRampToValueAtTime(1, t + pp[3]);
      mod.connect(mg); mg.connect(car.frequency);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * pp[1], t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + pp[3]);
      car.connect(g); g.connect(E.bus); g.connect(E.verb);
      car.start(t); mod.start(t); car.stop(t + pp[3] + 0.1); mod.stop(t + pp[3] + 0.1);
    });
  }
  function noiseBuf(E, sec, color) {
    var key = 'n' + sec + color; if (E.cache[key]) return E.cache[key];
    var ctx = E.ctx, len = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0), b = 0;
    for (var i = 0; i < len; i++) { var w = Math.random() * 2 - 1; b = color * b + (1 - color) * w; d[i] = color ? b * (1 / (1 - color)) * 0.18 : w; }
    E.cache[key] = buf; return buf;
  }
  function burstAt(E, t, f, q, vol, dur) {
    var ctx = E.ctx, src = ctx.createBufferSource(); src.buffer = noiseBuf(E, 0.3, 0);
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
    var g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp); bp.connect(g); g.connect(E.bus); src.start(t); src.stop(t + dur + 0.02);
  }
  function thumpAt(E, t, f0, vol) {
    var ctx = E.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.4, t + 0.3);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g); g.connect(E.bus); o.start(t); o.stop(t + 0.5);
  }

  // ---------- room beds ----------
  var BEDS = {
    rooftop: { color: 0.985, lp: 520, vol: 0.09, lfo: 0.07, drone: [48, 55] },
    kindergarten: { color: 0.9, lp: 2600, vol: 0.018, lfo: 0.2, chirp: true },
    classroom: { color: 0.96, lp: 900, vol: 0.035, lfo: 0.5, murmur: true },
    teen: { color: 0.7, lp: 4200, vol: 0.03, lfo: 0.1, rain: true },
    studyhall: { color: 0.9, lp: 3000, vol: 0.008, hum: [60, 120, 7600], clock: true },
    studio: { color: 0.985, lp: 300, vol: 0.07, lfo: 0.03, hum: [50, 100] },
    office: { color: 0.97, lp: 700, vol: 0.045, lfo: 0.04, keys: true },
    title: { color: 0.985, lp: 480, vol: 0.07, lfo: 0.06, drone: [48, 55] }
  };
  function bedOn(E, t, name) {
    bedOff(E, t);
    var B = BEDS[name] || BEDS.title, ctx = E.ctx, nodes = [];
    var src = ctx.createBufferSource(); src.buffer = noiseBuf(E, 4, B.color); src.loop = true;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = B.lp;
    var g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(B.vol, t + 1.5);
    src.connect(lp); lp.connect(g); g.connect(E.master); src.start(t); nodes.push(src);
    if (B.lfo) { var l = ctx.createOscillator(); l.frequency.value = B.lfo; var lg = ctx.createGain(); lg.gain.value = B.lp * 0.35; l.connect(lg); lg.connect(lp.frequency); l.start(t); nodes.push(l); }
    if (B.drone) B.drone.forEach(function (n) { var o = ctx.createOscillator(); o.frequency.value = midi(n); var og = ctx.createGain(); og.gain.value = 0.012; o.connect(og); og.connect(g); o.start(t); nodes.push(o); });
    if (B.hum) B.hum.forEach(function (f, i) { var o = ctx.createOscillator(); o.type = i === 2 ? 'sine' : 'triangle'; o.frequency.value = f; var og = ctx.createGain(); og.gain.value = i === 2 ? 0.0025 : 0.012; o.connect(og); og.connect(E.master); o.start(t); nodes.push(o); });
    E.amb = { name: name, nodes: nodes, gain: g, vol: B.vol };
  }
  function bedOff(E, t) {
    if (!E.amb) return;
    var a = E.amb; E.amb = null;
    // hold whatever the fade-in reached at t (gain.value is not the automated value in an offline render), then fade out
    var gg = a.gain.gain;
    if (gg.cancelAndHoldAtTime) gg.cancelAndHoldAtTime(t); else { gg.cancelScheduledValues(t); gg.setValueAtTime(a.vol, t); }
    gg.setTargetAtTime(0.0001, t, 0.25);
    a.nodes.forEach(function (n) { try { n.stop(t + 1.1); } catch (e) {} });
  }
  // the little things that happen in a room now and then
  function detailAt(E, t, name, r) {
    if (name === 'kindergarten') { var o = E.ctx.createOscillator(), g = E.ctx.createGain(), f = 2600 + r * 1600;
      o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.4, t + 0.06); o.frequency.exponentialRampToValueAtTime(f * 0.9, t + 0.12);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.035, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.connect(g); g.connect(E.bus); g.connect(E.verb); o.start(t); o.stop(t + 0.16);
      if (r > 0.5) detailAt(E, t + 0.17, name, r * 0.7); }
    else if (name === 'teen') burstAt(E, t, 3000 + r * 3000, 6, 0.05, 0.05);
    else if (name === 'studyhall') burstAt(E, t, 1800, 12, 0.06, 0.04);
    else if (name === 'office') { for (var i = 0; i < 3 + Math.floor(r * 5); i++) burstAt(E, t + i * 0.09, 2400 + r * 800, 5, 0.03, 0.03); }
    else if (name === 'classroom') burstAt(E, t, 500 + r * 500, 2, 0.02, 0.3);
    else if (name === 'studio') thumpAt(E, t, 70, 0.04);
  }

  // ---------- score: chords per age ----------
  // key (midi root), tempo (beats/s), progression (scale degrees), pattern
  var SCORES = {
    title: { root: 60, bpm: 66, prog: [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]] },
    k5: { root: 65, bpm: 92, prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]] },
    e9: { root: 62, bpm: 96, prog: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]] },
    t14: { root: 57, bpm: 80, prog: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]] },
    h17: { root: 64, bpm: 70, prog: [[0, 3, 7, 10], [5, 8, 12], [8, 12, 15], [7, 10, 14]] },
    a23: { root: 65, bpm: 76, prog: [[0, 4, 7, 11], [2, 5, 9, 12], [4, 7, 11, 14], [5, 9, 12, 16]] },
    w29: { root: 67, bpm: 84, prog: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]] },
    r35: { root: 60, bpm: 72, prog: [[0, 4, 7, 11], [5, 9, 12, 16], [9, 12, 16, 19], [7, 11, 14, 17]] }
  };

  var SOUNDS = {
    ui: function (E, t) { burstAt(E, t, 1800, 4, 0.18, 0.05); },
    choose: function (E, t, k) { var r = 72 + (k || 0) * 2; pluckAt(E, midi(r), 0.32, t, -0.2, 1); pluckAt(E, midi(r + 7), 0.26, t + 0.09, 0.2, 1); },
    feel: function (E, t) { [84, 88, 91, 96].forEach(function (n, i) { pluckAt(E, midi(n), 0.09, t + i * 0.07, (i - 1.5) * 0.3, 1); }); },
    page: function (E, t) { burstAt(E, t, 4200, 1.2, 0.05, 0.18); },
    stage: function (E, t, k) { bellAt(E, midi(60 + (k || 0)), 0.2, t); [0, 4, 7, 12, 16].forEach(function (n, i) { pluckAt(E, midi(60 + (k || 0) + n), 0.2, t + 0.25 + i * 0.12, (i - 2) * 0.2, 1); }); },
    pop: function (E, t, h) { pluckAt(E, midi(60 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24][Math.min(10, h || 0)]), 0.42, t, 0, 1); thumpAt(E, t, 180, 0.25); },
    crash: function (E, t) { thumpAt(E, t, 120, 0.5); [0, 0.07, 0.15, 0.26].forEach(function (d, i) { burstAt(E, t + d, 600 + i * 300, 3, 0.18, 0.12); }); },
    flip: function (E, t) { burstAt(E, t, 3000, 3, 0.12, 0.04); },
    match: function (E, t, k) { pluckAt(E, midi(76 + (k || 0) % 5 * 2), 0.3, t, 0, 1); pluckAt(E, midi(83 + (k || 0) % 5 * 2), 0.22, t + 0.08, 0, 1); },
    hit: function (E, t, lane) { pluckAt(E, midi([69, 72, 76][lane || 0]), 0.32, t, (lane - 1) * 0.4, 1); },
    miss: function (E, t) { thumpAt(E, t, 90, 0.25); },
    alarm: function (E, t) { epAt(E, midi(55), 0.25, t, 0.4); epAt(E, midi(54), 0.25, t + 0.3, 0.6); },
    tock: function (E, t) { burstAt(E, t, 900, 8, 0.12, 0.06); },
    type: function (E, t) { burstAt(E, t, 2600, 5, 0.06, 0.025); },
    yes: function (E, t) { [0, 4, 7, 12].forEach(function (n, i) { pluckAt(E, midi(67 + n), 0.26, t + i * 0.09, (i - 1.5) * 0.25, 1); }); },
    ending: function (E, t, seed) {
      var m = [[0, 4, 7, 9, 7, 12], [7, 4, 2, 0, 4, 7], [0, 2, 4, 7, 9, 12], [12, 9, 7, 4, 2, 0]][(seed || 0) % 4];
      thumpAt(E, t, 90, 0.4);
      m.forEach(function (n, i) { pluckAt(E, midi(64 + n), 0.34, t + 0.3 + i * 0.22, (i % 2 ? 0.25 : -0.25), 1); epAt(E, midi(52 + n), 0.05, t + 0.3 + i * 0.22, 0.8, E.music); });
      bellAt(E, midi(76), 0.22, t + 0.3 + m.length * 0.22 + 0.1);
    },
    // music + beds, scheduled by the live score and replayed offline
    mnote: function (E, t, f, vol, pan, kind) { if (kind === 1) epAt(E, f, vol, t, 1.6, E.music); else pluckAt(E, f, vol, t, pan, 0, E.music); },
    bed: function (E, t, name) { bedOn(E, t, name); },
    bedoff: function (E, t) { bedOff(E, t); },
    detail: function (E, t, name, r) { detailAt(E, t, name, r); }
  };

  // ---------- live ----------
  var live = null, muted = false, api = { log: null }, score = null, scoreName = null, beat = 0, nextT = 0, timer = null, bedName = null, detailTimer = null;
  function ensure() {
    if (live) return live;
    var AC = root.AudioContext || root.webkitAudioContext; if (!AC) return null;
    live = makeEngine(new AC()); live.master.gain.value = muted ? 0 : 0.8; return live;
  }
  function now() { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); }
  function play(name, args, when) {
    if (api.log) api.log.push({ n: name, a: args || [], t: now() + (when || 0) * 1000 });
    if (muted || !ensure() || live.ctx.state !== 'running') return;
    SOUNDS[name].apply(null, [live, live.ctx.currentTime + 0.005 + (when || 0)].concat(args || []));
  }
  // score scheduler: one beat at a time, slightly ahead, on a timer (logged per note, so offline matches)
  function tickScore() {
    if (!score) return;
    var spb = 60 / score.bpm, chord = score.prog[Math.floor(beat / 8) % score.prog.length], step = beat % 8;
    var rnd = ((beat * 9301 + 49297) % 233280) / 233280;
    if (step === 0) chord.forEach(function (n, i) { play('mnote', [midi(score.root - 12 + n), 0.07, 0, 1], i * 0.02); });
    var arp = [0, 1, 2, 1, 3, 2, 1, 2][step] % chord.length;
    if (step !== 7 || rnd > 0.5) play('mnote', [midi(score.root + chord[arp] + (step === 4 && rnd > 0.6 ? 12 : 0)), 0.11 + rnd * 0.05, (arp - 1) * 0.3, 0]);
    beat++;
    timer = setTimeout(tickScore, spb * 500);
  }
  function scheduleDetail() {
    clearTimeout(detailTimer);
    detailTimer = setTimeout(function () { if (bedName) play('detail', [bedName, +Math.random().toFixed(3)]); scheduleDetail(); }, 2500 + Math.random() * 5000);
  }

  api.sfx = function (name) { play(name, [].slice.call(arguments, 1)); };
  api.music = function (name) {
    if (scoreName === name) return;
    scoreName = name; score = SCORES[name] || null; beat = 0;
    clearTimeout(timer); if (score) tickScore();
  };
  api.room = function (name) {
    if (bedName === name) return;
    bedName = name; play('bed', [name]); scheduleDetail();
  };
  api.stopAll = function () { api.music(null); bedName = null; play('bedoff', []); clearTimeout(detailTimer); };
  api.setMuted = function (m) { muted = m; if (live) live.master.gain.value = m ? 0 : 0.8; };
  api.resume = function () {
    if (ensure() && live.ctx.state === 'suspended') live.ctx.resume().then(function () { if (bedName && !live.amb) bedOn(live, live.ctx.currentTime, bedName); });
  };
  api.isMuted = function () { return muted; };

  // ---------- offline render for the gameplay video ----------
  api.renderOffline = function (events, t0, seconds, sampleRate) {
    var sr = sampleRate || 48000, octx = new OfflineAudioContext(2, Math.ceil(seconds * sr), sr), E = makeEngine(octx);
    events.forEach(function (ev) {
      var t = (ev.t - t0) / 1000; if (t < 0 || t > seconds) return;
      SOUNDS[ev.n].apply(null, [E, t].concat(ev.a));
    });
    return octx.startRendering().then(toWavBase64);
  };
  function toWavBase64(buf) {
    var ch = buf.numberOfChannels, n = buf.length, sr = buf.sampleRate, bytes = new Uint8Array(44 + n * ch * 2), v = new DataView(bytes.buffer);
    function str(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
    str(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, sr, true);
    v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * ch * 2, true);
    var data = [], c, i, o = 44; for (c = 0; c < ch; c++) data.push(buf.getChannelData(c));
    for (i = 0; i < n; i++) for (c = 0; c < ch; c++) { var s = Math.max(-1, Math.min(1, data[c][i])); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
    var bin = '', CH = 0x8000; for (i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return btoa(bin);
  }
  // a short sketch for tools/test_audio.py
  api.demoEvents = function () {
    var ev = [{ n: 'bed', a: ['classroom'], t: 0 }], t = 200;
    ['ui', 'choose', 'feel', 'pop', 'flip', 'match', 'hit', 'miss', 'alarm', 'yes'].forEach(function (n, i) { ev.push({ n: n, a: n === 'hit' ? [1] : n === 'pop' ? [4] : [], t: t + i * 450 }); });
    ev.push({ n: 'stage', a: [2], t: 5000 }); ev.push({ n: 'ending', a: [1], t: 6500 });
    for (var b = 0; b < 16; b++) ev.push({ n: 'mnote', a: [midi(65 + [0, 4, 7, 4][b % 4]), 0.12, 0, 0], t: 300 + b * 330 });
    return ev;
  };

  root.NSAudio = api;
})(typeof self !== 'undefined' ? self : this);
