/* N-Saeng — 3D world: baked Blender rooms, isometric camera, characters built from primitives.
   Written by Claude (Anthropic). Uses three.js (MIT), bundled in vendor/three.bundle.min.js. */
(function (root) {
  'use strict';
  var T = root.THREE;

  // spots in Blender coordinates (x, y, face-degrees); converted to three (x, -y)
  var SPOTS = {
    rooftop: { main: [0.4, -0.7, 20], table: [-0.15, -0.35, -70], edge: [0.2, 1.75, 165], seatL: [-0.15, 0.2, -90], seatR: [1.35, 0.2, 90], stairs: [2.3, -2.2, 135] },
    kindergarten: { main: [0.2, -0.6, 20], table: [1.3, -0.75, 0], blocks: [-0.4, -0.8, 20], nap: [-2.4, 0.6, 20], door: [2.2, -2.0, 45] },
    classroom: { main: [-1.2, 0.0, 20], front: [0.3, 1.5, 200], door: [2.2, -2.0, 45], desk2: [1.3, -0.95, 20] },
    teen: { main: [0.4, -0.5, 20], desk: [1.3, 1.85, 200], bed: [-1.55, 1.2, -60], door: [2.2, -2.0, 45] },
    studyhall: { main: [-0.2, -0.85, 20], seat: [0.75, -0.85, 20], vend: [-1.6, -2.1, -60], door: [2.4, -2.3, 45] },
    studio: { main: [0.1, 0.2, 20], desk: [1.5, 1.95, 200], kitchen: [-1.95, -1.0, -90], door: [2.3, -2.2, 45] },
    office: { main: [-0.9, 0.82, 20], aisle: [0.1, -0.3, 20], window: [1.9, 2.35, 200], door: [2.4, -2.4, 45] }
  };
  // per room: character light (sky, ground, key colour, key intensity), particles
  var MOOD = {
    rooftop: { sky: '#ffd2b0', ground: '#5a4a6a', key: '#ffc79a', ki: 1.6, hemi: 1.5, motes: '#ffd79a' },
    kindergarten: { sky: '#ffffff', ground: '#f0d9a8', key: '#fff3dc', ki: 1.5, hemi: 1.7, motes: '#ffffff' },
    classroom: { sky: '#ffffff', ground: '#d8b07c', key: '#fff1d6', ki: 1.5, hemi: 1.7, motes: '#fff3c8' },
    teen: { sky: '#9fb0ff', ground: '#4a4060', key: '#ffd0a0', ki: 1.3, hemi: 1.25, motes: '#c8d2ff' },
    studyhall: { sky: '#eef6ff', ground: '#6a7080', key: '#f4fbff', ki: 1.3, hemi: 1.5, motes: '#ffffff' },
    studio: { sky: '#b8c0ff', ground: '#6a5040', key: '#ffcf8a', ki: 1.4, hemi: 1.3, motes: '#ffe0b0' },
    office: { sky: '#fff2e6', ground: '#9aa2ad', key: '#ffc79a', ki: 1.5, hemi: 1.6, motes: '#fff0e0' }
  };

  var W = {
    ready: false, rooms: {}, room: null, roomName: null, chars: {}, props: [],
    focus: 0, focusTarget: 0, focusPos: new T.Vector3(), focusGoal: new T.Vector3(),
    focusSize: [1.9, 2.1], focusSizeGoal: [1.9, 2.1],   // half width and height of the box the camera closes in on
    layout: { x: 0, y: 0, w: 1, h: 1 }, t: 0, onFrame: null
  };

  // ---------------------------------------------------------------- renderer + camera
  W.init = function (canvas) {
    var r = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
    r.outputColorSpace = T.SRGBColorSpace;
    r.setClearColor(0x000000, 0);
    W.renderer = r;
    W.scene = new T.Scene();
    W.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    var dir = new T.Vector3(1, 0.82, 1).normalize();
    W.camDir = dir;
    W.cam.position.copy(dir.clone().multiplyScalar(30));
    W.cam.lookAt(0, 0, 0);
    W.cam.updateMatrixWorld();
    W.hemi = new T.HemisphereLight(0xffffff, 0x888888, 1.5);
    W.key = new T.DirectionalLight(0xffffff, 1.4);
    W.key.position.set(4, 8, 6);
    W.scene.add(W.hemi, W.key);
    W.roomGroup = new T.Group(); W.scene.add(W.roomGroup);
    W.charGroup = new T.Group(); W.scene.add(W.charGroup);
    W.motes = makeMotes(); W.scene.add(W.motes);
    W.last = performance.now();
    W.ready = true;
    loop();
  };

  // stage rect in css px (where the room should sit)
  W.setLayout = function (x, y, w, h) {
    W.layout = { x: x, y: y, w: w, h: h };
    var c = W.renderer.domElement;
    W.renderer.setSize(c.clientWidth, c.clientHeight, false);
  };

  function viewBox(center, half, ylo, yhi) {
    // project a box around center into camera view space, return [minx,maxx,miny,maxy]
    var m = W.cam.matrixWorldInverse, v = new T.Vector3(), b = [1e9, -1e9, 1e9, -1e9];
    for (var i = 0; i < 8; i++) {
      v.set(center.x + (i & 1 ? half : -half), i & 2 ? yhi : ylo, center.z + (i & 4 ? half : -half)).applyMatrix4(m);
      b[0] = Math.min(b[0], v.x); b[1] = Math.max(b[1], v.x); b[2] = Math.min(b[2], v.y); b[3] = Math.max(b[3], v.y);
    }
    return b;
  }

  function frameCamera() {
    var c = W.renderer.domElement, CW = c.clientWidth || 1, CH = c.clientHeight || 1, L = W.layout;
    var rb = viewBox(new T.Vector3(0, 0, 0), 3.15, -0.6, 3.05);
    var fb = viewBox(W.focusPos, W.focusSize[0], 0, W.focusSize[1]);
    var f = W.focus, b = [0, 1, 2, 3].map(function (i) { return rb[i] + (fb[i] - rb[i]) * f; });
    var m = 0.05;
    var scale = Math.min(L.w * (1 - 2 * m) / (b[1] - b[0]), L.h * (1 - 2 * m) / (b[3] - b[2]));
    var cx = (b[0] + b[1]) / 2, cy = (b[2] + b[3]) / 2;
    var scx = L.x + L.w / 2, scy = L.y + L.h / 2;
    var cam = W.cam;
    cam.left = cx - scx / scale; cam.right = cam.left + CW / scale;
    cam.top = cy + scy / scale; cam.bottom = cam.top - CH / scale;
    cam.updateProjectionMatrix();
    W.pxPerUnit = scale;
  }

  // world point -> css px on the canvas
  W.toScreen = function (p) {
    var v = p.clone().project(W.cam), c = W.renderer.domElement;
    return { x: (v.x + 1) / 2 * c.clientWidth, y: (1 - v.y) / 2 * c.clientHeight };
  };

  W.setFocus = function (on, spotName) {
    W.focusTarget = on ? 1 : 0;
    if (spotName) { var s = W.spot(spotName); if (s) W.focusGoal.copy(s.pos); }
  };

  // ---------------------------------------------------------------- rooms
  function b64ToBuf(b64) {
    var bin = atob(b64), n = bin.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { rej(new Error('load ' + src)); };
      document.head.appendChild(s);
    });
  }
  W.preload = function (name) {
    if (W.rooms[name]) return Promise.resolve(W.rooms[name]);
    var have = root.NS_ROOMS && root.NS_ROOMS[name];
    return (have ? Promise.resolve() : loadScript((W.base || '') + 'rooms/' + name + '.js')).then(function () {
      return new Promise(function (res, rej) {
        new T.GLTFLoader().parse(b64ToBuf(root.NS_ROOMS[name]), '', function (g) {
          var info = {};
          g.scene.traverse(function (o) {
            if (o.isMesh) {
              var map = o.material.map; if (map) { map.anisotropy = 4; map.colorSpace = T.SRGBColorSpace; }
              o.material = new T.MeshBasicMaterial({ map: map, transparent: true, opacity: 1 });
              if (o.userData && o.userData.bg_top) { info.bgTop = o.userData.bg_top; info.bgBottom = o.userData.bg_bottom; }
            }
          });
          // drop blender spot empties; spots live in SPOTS
          var drop = []; g.scene.traverse(function (o) { if (/^spot_/.test(o.name)) drop.push(o); });
          drop.forEach(function (o) { o.parent.remove(o); });
          W.rooms[name] = { obj: g.scene, info: info };
          delete root.NS_ROOMS[name];          // free the base64 string
          res(W.rooms[name]);
        }, rej);
      });
    });
  };

  function setOpacity(obj, a) { obj.traverse(function (o) { if (o.isMesh) o.material.opacity = a; }); }

  W.showRoom = function (name, instant) {
    return W.preload(name).then(function (R) {
      var old = W.room;
      W.room = R; W.roomName = name;
      var mood = MOOD[name];
      W.hemi.color.set(mood.sky); W.hemi.groundColor.set(mood.ground); W.hemi.intensity = mood.hemi;
      W.key.color.set(mood.key); W.key.intensity = mood.ki;
      W.motes.material.color.set(mood.motes);
      W.roomGroup.add(R.obj);
      if (instant || !old) { if (old && old !== R) W.roomGroup.remove(old.obj); R.obj.position.y = 0; setOpacity(R.obj, 1); return R; }
      // old room sinks, new rises
      return tween(900, function (k) {
        var e = easeInOut(k);
        if (old !== R) { old.obj.position.y = -2.2 * e; setOpacity(old.obj, 1 - e); }
        R.obj.position.y = 2.2 * (1 - e); setOpacity(R.obj, e);
      }).then(function () { if (old !== R) { W.roomGroup.remove(old.obj); old.obj.position.y = 0; setOpacity(old.obj, 1); } return R; });
    });
  };

  W.spot = function (name, room) {
    var s = (SPOTS[room || W.roomName] || {})[name];
    if (!s) return null;
    return { pos: new T.Vector3(s[0], 0, -s[1]), face: s[2] * Math.PI / 180 };
  };

  // ---------------------------------------------------------------- tweens
  var tweens = [];
  function tween(ms, fn) {
    var sp = (root.__ns && root.__ns.speed) || 1;
    return new Promise(function (res) { tweens.push({ t0: W.t, ms: ms / 1000 / sp, fn: fn, res: res }); });
  }
  W.tween = tween;
  function easeInOut(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }
  W.easeInOut = easeInOut;

  // ---------------------------------------------------------------- motes
  function makeMotes() {
    var n = 70, g = new T.BufferGeometry(), p = new Float32Array(n * 3), ph = new Float32Array(n);
    for (var i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 5.6; p[i * 3 + 1] = Math.random() * 2.8; p[i * 3 + 2] = (Math.random() - 0.5) * 5.6; ph[i] = Math.random() * 6.28; }
    g.setAttribute('position', new T.BufferAttribute(p, 3));
    g.userData.ph = ph; g.userData.base = p.slice();
    var c = document.createElement('canvas'); c.width = c.height = 32;
    var x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    var m = new T.PointsMaterial({ size: 0.07, map: new T.CanvasTexture(c), transparent: true, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending });
    return new T.Points(g, m);
  }
  function updateMotes(t) {
    var g = W.motes.geometry, p = g.attributes.position.array, b = g.userData.base, ph = g.userData.ph;
    for (var i = 0; i < ph.length; i++) {
      p[i * 3] = b[i * 3] + Math.sin(t * 0.21 + ph[i]) * 0.25;
      p[i * 3 + 1] = (b[i * 3 + 1] + t * 0.05 * (0.5 + (i % 5) / 5)) % 2.9;
      p[i * 3 + 2] = b[i * 3 + 2] + Math.cos(t * 0.17 + ph[i]) * 0.25;
    }
    g.attributes.position.needsUpdate = true;
  }

  // ---------------------------------------------------------------- characters
  var MATS = {};
  function lam(color) {
    if (!MATS[color]) MATS[color] = new T.MeshLambertMaterial({ color: color });
    return MATS[color];
  }
  var SHADOW_TEX = (function () {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(20,14,30,0.55)'); g.addColorStop(0.6, 'rgba(20,14,30,0.25)'); g.addColorStop(1, 'rgba(20,14,30,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(c);
  })();

  var OUTFITS = {
    smock: { top: '#ffd34d', bottom: '#4a78c2', hat: '#ffd34d', collar: '#ffffff' },
    tee: { top: '#ef7d5a', bottom: '#3d4f7a', bag: '#3f8fd1' },
    uniform: { top: '#25335a', bottom: '#3a3f55', collar: '#ffffff', tie: '#b8323a' },
    hoodie: { top: '#8a9bb0', bottom: '#2f3640', hood: true },
    shirt: { top: '#e9eef5', bottom: '#2f3640', lanyard: '#5f7fae', tie: '#4a5f87' },
    coat: { top: '#ffffff', bottom: '#3a4a6a', long: true, collar: '#cfe3f0' },
    track: { top: '#2f6fd6', bottom: '#2f6fd6', stripe: '#ffffff', medal: '#e8c14a' },
    apron: { top: '#e8d9c4', bottom: '#4a4a52', apron: '#6b5b4a', paint: true },
    chef: { top: '#ffffff', bottom: '#2f3640', chefhat: true, apron: '#ffffff' },
    cardigan: { top: '#c98a6a', bottom: '#4a5560', collar: '#f2ede4', phones: true },
    casual: { top: '#7fb3a0', bottom: '#3d4f7a' },
    suit: { top: '#2e3440', bottom: '#2e3440', collar: '#ffffff', tie: '#7a2f3a' },
    backpack: { top: '#d1a45a', bottom: '#556070', bag: '#4f7a5a' },
    party: { top: '#f08aa0', bottom: '#3d4f7a', partyhat: true },
    blanket: { top: '#9aa6c8', bottom: '#6a7090', blanket: '#c8b8e8' },
    final: { top: '#7fb3a0', bottom: '#3d4f7a' }
  };

  function heightFor(age, gender) {
    var h = { 5: 1.05, 9: 1.3, 14: 1.56, 17: 1.66, 23: 1.72, 29: 1.72, 35: 1.72 }[age] || 1.7;
    if (gender === 'girl' && age >= 14) h -= 0.08;
    return h;
  }

  // look: {gender, age, skin, hair, hairColor, glasses, circles, build, blush, outfit, shirt}
  function buildChar(look) {
    var g = new T.Group(), H = heightFor(look.age, look.gender);
    var headR = { 5: 0.2, 9: 0.19, 14: 0.18, 17: 0.175 }[look.age] || 0.17;
    var o = Object.assign({}, OUTFITS[look.outfit] || OUTFITS.casual);
    if (look.shirt) o.top = look.shirt;
    var bw = look.build === 'round' ? 1.28 : look.build === 'fit' ? 1.05 : 1;
    var skin = lam(look.skin || '#f3c9a8');
    var legLen = H * 0.36, torsoLen = H * 0.24, torsoR = 0.12 * (H / 1.7) * bw + 0.03;
    var hipY = legLen + 0.04;

    var body = new T.Group(); g.add(body);
    // legs
    var legs = [];
    [-1, 1].forEach(function (sd) {
      var leg = new T.Group(); leg.position.set(sd * 0.075 * (H / 1.7 + 0.25), hipY, 0);
      var m = new T.Mesh(new T.CapsuleGeometry(0.05 * (H / 1.7) + 0.012, legLen - 0.1, 4, 10), lam(o.bottom));
      m.position.y = -legLen / 2 + 0.02; leg.add(m);
      var shoe = new T.Mesh(new T.BoxGeometry(0.1, 0.07, 0.17), lam('#2b2b33'));
      shoe.position.set(0, -legLen + 0.035, 0.03); leg.add(shoe);
      body.add(leg); legs.push(leg);
    });
    // torso
    var torso = new T.Mesh(new T.CapsuleGeometry(torsoR, torsoLen, 6, 14), lam(o.top));
    torso.scale.z = 0.78; torso.position.y = hipY + torsoLen / 2 + 0.02; body.add(torso);
    if (o.long) { var coat = new T.Mesh(new T.CylinderGeometry(torsoR * 1.02, torsoR * 1.25, legLen * 0.7, 14, 1, true), lam(o.top)); coat.scale.z = 0.8; coat.position.y = hipY - legLen * 0.3; body.add(coat); }
    if (o.collar) { var col = new T.Mesh(new T.TorusGeometry(torsoR * 0.55, 0.025, 6, 14), lam(o.collar)); col.rotation.x = Math.PI / 2; col.position.y = hipY + torsoLen + 0.1; body.add(col); }
    if (o.tie) { var tie = new T.Mesh(new T.BoxGeometry(0.04, torsoLen * 0.6, 0.02), lam(o.tie)); tie.position.set(0, hipY + torsoLen * 0.62, torsoR * 0.8); body.add(tie); }
    if (o.lanyard) { var ly = new T.Mesh(new T.BoxGeometry(0.06, 0.08, 0.01), lam(o.lanyard)); ly.position.set(0.02, hipY + torsoLen * 0.35, torsoR * 0.82); body.add(ly); }
    if (o.apron) { var ap = new T.Mesh(new T.BoxGeometry(torsoR * 1.5, torsoLen * 0.9 + legLen * 0.4, 0.02), lam(o.apron)); ap.position.set(0, hipY + torsoLen * 0.25, torsoR * 0.8); body.add(ap);
      if (o.paint) ['#e74c3c', '#3498db', '#f1c40f'].forEach(function (pc, i) { var d = new T.Mesh(new T.CircleGeometry(0.025, 8), lam(pc)); d.position.set(-0.05 + i * 0.05, hipY + 0.1 + i * 0.07, torsoR * 0.8 + 0.012); body.add(d); }); }
    if (o.stripe) [-1, 1].forEach(function (sd) { var st = new T.Mesh(new T.BoxGeometry(0.015, torsoLen, 0.01), lam(o.stripe)); st.position.set(sd * torsoR * 0.55, hipY + torsoLen / 2 + 0.02, torsoR * 0.75); body.add(st); });
    if (o.medal) { var md = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 0.012, 14), lam(o.medal)); md.rotation.x = Math.PI / 2; md.position.set(0, hipY + torsoLen * 0.55, torsoR * 0.85); body.add(md); }
    if (o.bag) { var bag = new T.Mesh(new T.BoxGeometry(torsoR * 1.6, torsoLen * 1.0, 0.14), lam(o.bag)); bag.position.set(0, hipY + torsoLen * 0.55, -torsoR * 0.85); body.add(bag); }
    if (o.hood) { var hd = new T.Mesh(new T.TorusGeometry(torsoR * 0.62, 0.05, 6, 14), lam(o.top)); hd.rotation.x = Math.PI / 2.3; hd.position.set(0, hipY + torsoLen + 0.08, -0.04); body.add(hd); }
    if (o.blanket) { var bl = new T.Mesh(new T.CapsuleGeometry(torsoR * 1.45, torsoLen + legLen * 0.5, 6, 14), lam(o.blanket)); bl.scale.z = 0.85; bl.position.y = hipY + torsoLen * 0.3; body.add(bl); }

    // arms
    var arms = [];
    [-1, 1].forEach(function (sd) {
      var arm = new T.Group(); arm.position.set(sd * (torsoR + 0.035), hipY + torsoLen + 0.03, 0);
      var a = new T.Mesh(new T.CapsuleGeometry(0.038 * (H / 1.7) + 0.012, torsoLen * 0.95, 4, 8), lam(o.top));
      a.position.y = -torsoLen * 0.5; arm.add(a);
      var hand = new T.Mesh(new T.SphereGeometry(0.045 * (H / 1.7) + 0.012, 10, 8), skin);
      hand.position.y = -torsoLen * 1.02; arm.add(hand);
      arm.rotation.z = sd * 0.12;
      body.add(arm); arms.push(arm);
    });

    // head
    var head = new T.Group(); head.position.y = hipY + torsoLen + 0.06 + headR * 0.95; body.add(head);
    var neck = new T.Mesh(new T.CylinderGeometry(0.045, 0.05, 0.08, 8), skin); neck.position.y = -headR * 0.95; head.add(neck);
    var skull = new T.Mesh(new T.SphereGeometry(headR, 22, 18), skin); skull.scale.set(1, 1.02, 0.96); head.add(skull);
    var ink = lam('#2a2230');
    [-1, 1].forEach(function (sd) {
      var eye = new T.Mesh(new T.SphereGeometry(headR * 0.11, 10, 8), ink); eye.scale.set(1, 1.25, 0.6);
      eye.position.set(sd * headR * 0.36, -headR * 0.05, headR * 0.9); head.add(eye);
      var shine = new T.Mesh(new T.SphereGeometry(headR * 0.035, 6, 6), lam('#ffffff'));
      shine.position.set(sd * headR * 0.36 + headR * 0.03, headR * 0.0, headR * 0.96); head.add(shine);
      if (look.blush) { var bl = new T.Mesh(new T.CircleGeometry(headR * 0.12, 12), new T.MeshBasicMaterial({ color: '#f3a0a0', transparent: true, opacity: 0.55 }));
        bl.position.set(sd * headR * 0.55, -headR * 0.28, headR * 0.81); bl.rotation.y = sd * 0.55; head.add(bl); }
      if (look.circles) { var dc = new T.Mesh(new T.CircleGeometry(headR * 0.11, 12), new T.MeshBasicMaterial({ color: '#7a5a8a', transparent: true, opacity: 0.55 }));
        dc.scale.y = 0.45; dc.position.set(sd * headR * 0.36, -headR * 0.22, headR * 0.89); dc.rotation.y = sd * 0.3; head.add(dc); }
    });
    var mouth = new T.Mesh(new T.CapsuleGeometry(headR * 0.03, headR * 0.12, 3, 6), lam('#9a4a4a'));
    mouth.rotation.z = Math.PI / 2; mouth.position.set(0, -headR * 0.38, headR * 0.89); head.add(mouth);
    if (look.glasses) {
      var gm = lam('#2a2a30');
      [-1, 1].forEach(function (sd) { var ring = new T.Mesh(new T.TorusGeometry(headR * 0.2, headR * 0.03, 6, 16), gm); ring.position.set(sd * headR * 0.36, -headR * 0.05, headR * 0.97); head.add(ring); });
      var br = new T.Mesh(new T.BoxGeometry(headR * 0.3, headR * 0.035, headR * 0.03), gm); br.position.set(0, -headR * 0.02, headR * 1.0); head.add(br);
    }
    buildHair(head, look, headR);
    if (o.hat) { var hat = new T.Mesh(new T.SphereGeometry(headR * 1.12, 18, 10, 0, Math.PI * 2, 0, 1.25), lam(o.hat)); hat.position.y = headR * 0.12; head.add(hat);
      var brim = new T.Mesh(new T.CylinderGeometry(headR * 1.25, headR * 1.25, 0.02, 20), lam(o.hat)); brim.position.y = headR * 0.42; brim.scale.z = 1.1; head.add(brim); }
    if (o.chefhat) { var ch = new T.Mesh(new T.CylinderGeometry(headR * 0.85, headR * 0.75, headR * 1.1, 16), lam('#ffffff')); ch.position.y = headR * 1.2; head.add(ch);
      var pf = new T.Mesh(new T.SphereGeometry(headR * 0.95, 14, 10), lam('#ffffff')); pf.position.y = headR * 1.8; pf.scale.y = 0.6; head.add(pf); }
    if (o.partyhat) { var ph = new T.Mesh(new T.ConeGeometry(headR * 0.5, headR * 1.3, 14), lam('#ffd34d')); ph.position.set(headR * 0.2, headR * 1.35, 0); ph.rotation.z = -0.25; head.add(ph); }
    if (o.phones) { var band = new T.Mesh(new T.TorusGeometry(headR * 1.05, headR * 0.07, 6, 18, Math.PI), lam('#3a3a44')); band.position.y = headR * 0.1; head.add(band);
      [-1, 1].forEach(function (sd) { var cup = new T.Mesh(new T.CylinderGeometry(headR * 0.25, headR * 0.25, headR * 0.2, 12), lam('#3a3a44')); cup.rotation.z = Math.PI / 2; cup.position.set(sd * headR * 1.02, headR * 0.05, 0); head.add(cup); }); }

    var sh = new T.Mesh(new T.PlaneGeometry(0.75 * (H / 1.7) + 0.2, 0.75 * (H / 1.7) + 0.2), new T.MeshBasicMaterial({ map: SHADOW_TEX, transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; g.add(sh);

    g.userData = { body: body, legs: legs, arms: arms, head: head, torso: torso, H: H, phase: Math.random() * 6.28, walk: 0, hop: 0, look: look };
    return g;
  }

  function buildHair(head, look, r) {
    var m = lam(look.hairColor || '#231b17'), style = look.hair, R = r * 1.07;
    var FRONT = Math.PI / 2, OPEN = 0.95;           // three's sphere: phi = pi/2 is +z (the face)
    function top(theta) { var c = new T.Mesh(new T.SphereGeometry(R, 24, 12, 0, Math.PI * 2, 0, theta || 1.25), m); c.rotation.x = -0.12; head.add(c); return c; }
    function shell(thetaEnd, sx) {                    // sides and back, open at the face
      var c = new T.Mesh(new T.SphereGeometry(R, 24, 14, FRONT + OPEN, Math.PI * 2 - OPEN * 2, 0.9, thetaEnd - 0.9), m);
      c.scale.set(sx || 1, 1, sx || 1); head.add(c); return c;
    }
    function fringe(h, w) { var f = new T.Mesh(new T.SphereGeometry(R * 1.005, 20, 8, FRONT - (w || OPEN), (w || OPEN) * 2, 0.25, h), m); head.add(f); return f; }
    function blob(x, y, z, s, sx, sy, sz) { var b = new T.Mesh(new T.SphereGeometry(r * s, 12, 10), m); b.position.set(x * r, y * r, z * r); b.scale.set(sx || 1, sy || 1, sz || 1); head.add(b); return b; }
    function tail(len, rad, z, y, rx) { var t = new T.Mesh(new T.CapsuleGeometry(r * rad, r * len, 4, 12), m); t.position.set(0, y * r, z * r); t.rotation.x = rx || 0; head.add(t); return t; }
    switch (style) {
      case 'bowl': top(1.3); shell(1.85); fringe(0.95, 1.1); break;
      case 'pigtails': top(1.3); shell(1.7); fringe(0.7); blob(-1.08, -0.1, -0.2, 0.3, 0.85, 1.25, 0.85); blob(1.08, -0.1, -0.2, 0.3, 0.85, 1.25, 0.85); break;
      case 'bob': top(1.3); shell(2.35, 1.04); fringe(0.72); break;
      case 'short': top(1.3); shell(1.6); fringe(0.5); break;
      case 'long': top(1.3); shell(2.3); fringe(0.65); var bk = tail(1.5, 0.8, -0.5, -0.75); bk.scale.z = 0.5; break;
      case 'wave': top(1.3); shell(2.35, 1.07); fringe(0.55, 0.8); var wv = tail(1.35, 0.92, -0.45, -0.7); wv.scale.set(1.08, 1, 0.55);
        blob(-0.95, -0.95, -0.1, 0.3); blob(0.95, -0.95, -0.1, 0.3); break;
      case 'ponytail': top(1.3); shell(1.75); fringe(0.5); tail(0.95, 0.22, -1.15, 0.1, 0.5); blob(0, 0.35, -1.0, 0.16); break;
      case 'spiky': top(1.25); shell(1.55); for (var i = 0; i < 8; i++) { var a = i / 8 * Math.PI * 2; var sp = new T.Mesh(new T.ConeGeometry(r * 0.22, r * 0.6, 6), m);
          sp.position.set(Math.cos(a) * r * 0.6, r * 0.92, Math.sin(a) * r * 0.6 - r * 0.08); sp.rotation.set(Math.sin(a) * 0.65, 0, -Math.cos(a) * 0.65); head.add(sp); } break;
      case 'trendy': top(1.25); shell(1.5); blob(0.18, 0.8, 0.42, 0.62, 1.35, 0.55, 0.95); break;
      case 'messy': top(1.3); shell(1.8); fringe(0.6);
        for (var j = 0; j < 10; j++) { var aa = j * 2.4; blob(Math.cos(aa) * 0.82, 0.45 + (j % 3) * 0.2, Math.sin(aa) * 0.82 - 0.1, 0.24 + (j % 2) * 0.06); } break;
      default: top(1.3); shell(1.6); fringe(0.5);
    }
  }

  // public: place or update a character
  W.setChar = function (id, look, spotName, offset) {
    var old = W.chars[id];
    var keepPos = old ? old.position.clone() : null, keepRot = old ? old.rotation.y : 0;
    if (old) W.charGroup.remove(old);
    var c = buildChar(look);
    W.chars[id] = c;
    W.charGroup.add(c);
    if (spotName) W.place(id, spotName, offset);
    else if (keepPos) { c.position.copy(keepPos); c.rotation.y = keepRot; }
    return c;
  };
  W.place = function (id, spotName, offset) {
    var c = W.chars[id], s = W.spot(spotName); if (!c || !s) return;
    c.position.copy(s.pos);
    if (offset) { c.position.x += offset[0]; c.position.z += offset[1]; }
    c.rotation.y = s.face;
  };
  W.removeChar = function (id) { if (W.chars[id]) { W.charGroup.remove(W.chars[id]); delete W.chars[id]; } };
  W.clearChars = function (keep) { Object.keys(W.chars).forEach(function (k) { if (!keep || keep.indexOf(k) < 0) W.removeChar(k); }); };

  W.walkTo = function (id, spotName, offset) {
    var c = W.chars[id], s = W.spot(spotName); if (!c || !s) return Promise.resolve();
    var from = c.position.clone(), to = s.pos.clone();
    if (offset) { to.x += offset[0]; to.z += offset[1]; }
    var d = from.distanceTo(to); if (d < 0.05) { c.rotation.y = s.face; return Promise.resolve(); }
    var yaw0 = c.rotation.y, yaw1 = Math.atan2(to.x - from.x, to.z - from.z);
    var ms = Math.min(2600, 350 + d * 520);
    c.userData.walk = 1;
    return tween(ms, function (k) {
      c.position.lerpVectors(from, to, easeInOut(k));
      c.rotation.y = lerpAngle(yaw0, yaw1, Math.min(1, k * 4));
    }).then(function () {
      c.userData.walk = 0;
      var y0 = c.rotation.y; return tween(260, function (k) { c.rotation.y = lerpAngle(y0, s.face, k); });
    });
  };
  function lerpAngle(a, b, k) { var d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI; return a + d * k; }
  W.hop = function (id) { var c = W.chars[id]; if (c) c.userData.hop = 1; };
  W.lookAtCam = function (id) {
    var c = W.chars[id]; if (!c) return Promise.resolve();
    var y0 = c.rotation.y, y1 = Math.atan2(W.camDir.x, W.camDir.z);
    return tween(300, function (k) { c.rotation.y = lerpAngle(y0, y1, k); });
  };

  function animChars(dt, t) {
    Object.keys(W.chars).forEach(function (id) {
      var c = W.chars[id], u = c.userData, ph = u.phase + t;
      var w = u.walk, swing = Math.sin(t * 9) * 0.55 * w;
      u.legs[0].rotation.x = swing; u.legs[1].rotation.x = -swing;
      u.arms[0].rotation.x = -swing * 0.8; u.arms[1].rotation.x = swing * 0.8;
      var breathe = Math.sin(ph * 1.6) * 0.012;
      u.torso.scale.y = 1 + breathe;
      u.head.rotation.z = Math.sin(ph * 0.7) * 0.05;
      u.head.rotation.x = Math.sin(ph * 0.5) * 0.03;
      var bob = w ? Math.abs(Math.sin(t * 9)) * 0.03 : 0;
      if (u.hop > 0) { u.hop = Math.max(0, u.hop - dt * 2.2); }
      u.body.position.y = bob + Math.sin((1 - u.hop) * Math.PI) * 0.18 * (u.hop > 0 ? 1 : 0);
    });
  }

  // ---------------------------------------------------------------- props (minigames)
  W.addProp = function (obj) { W.scene.add(obj); W.props.push(obj); return obj; };
  W.clearProps = function () { W.props.forEach(function (p) { W.scene.remove(p); }); W.props = []; };
  W.lam = lam;

  // ---------------------------------------------------------------- loop
  var paused = false;
  W.pause = function (p) { paused = p; };
  function loop() {
    requestAnimationFrame(loop);
    if (paused) return;
    var now = performance.now(), dt = Math.min(0.05, (now - W.last) / 1000); W.last = now;
    W.t += dt;
    for (var i = tweens.length - 1; i >= 0; i--) {
      var tw = tweens[i], k = Math.min(1, (W.t - tw.t0) / tw.ms);
      tw.fn(k);
      if (k >= 1) { tweens.splice(i, 1); tw.res(); }
    }
    W.focus += (W.focusTarget - W.focus) * Math.min(1, dt * 2.5);
    W.focusPos.lerp(W.focusGoal, Math.min(1, dt * 2.5));
    for (var j = 0; j < 2; j++) W.focusSize[j] += (W.focusSizeGoal[j] - W.focusSize[j]) * Math.min(1, dt * 2.5);
    animChars(dt, W.t);
    updateMotes(W.t);
    if (W.onFrame) W.onFrame(dt, W.t);
    frameCamera();
    W.renderer.render(W.scene, W.cam);
  }

  W.OUTFITS = OUTFITS; W.MOOD = MOOD; W.SPOTS = SPOTS;
  root.NSWorld = W;
})(this);
