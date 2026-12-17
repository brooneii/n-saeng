/* N-Saeng (N生) — story data and life logic. Written by Claude (Anthropic) from the N-Saeng design document.
   Pure data + functions: runs in the browser (window.NSStory) and in Node (module.exports) for the ending tests. */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------- seeded random
  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  var STATS = ['body', 'mind', 'heart', 'social', 'money'];

  function newLife(seed) {
    return {
      seed: seed, rand: rng(seed),
      gender: 'girl',
      body: 1, mind: 1, heart: 1, social: 1, money: 1, stress: 2,
      chef: 0, side: 0, safe: 0, own: 0,
      rel: { friend: 0, rival: 0, crush: 0, mom: 0, dad: 0 },
      flags: {}, eat: 0, dirs: [],
      mom: 'warm', dad: 'warm', sibling: 'only', home: 'Seoul', house: 'apartment',
      friend: 'Jiho', dream: 'doctor',
      log: []
    };
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // effects: {mind:1, stress:-1, rel:{friend:2}, flag:'note', tag:'safe', chef:1, side:20, eat:1, set:{mom:'strict'}}
  function apply(L, fx) {
    if (!fx) return {};
    var delta = {};
    STATS.concat(['stress']).forEach(function (k) {
      if (fx[k]) { var b = L[k]; L[k] = clamp(L[k] + fx[k], 0, 12); delta[k] = L[k] - b; }
    });
    if (fx.rel) Object.keys(fx.rel).forEach(function (k) { L.rel[k] = clamp(L.rel[k] + fx.rel[k], -3, 6); delta['rel_' + k] = fx.rel[k]; });
    if (fx.chef) L.chef += fx.chef;
    if (fx.side) L.side = clamp(L.side + fx.side, 0, 100);
    if (fx.eat) L.eat += fx.eat;
    if (fx.tag) L[fx.tag] += (fx.tagN || 1);
    if (fx.flag) [].concat(fx.flag).forEach(function (f) { L.flags[f] = true; });
    if (fx.set) Object.keys(fx.set).forEach(function (k) { L[k] = fx.set[k]; });
    // which way this choice leaned (for the "wanderer" reading)
    var best = null, bv = 0;
    STATS.forEach(function (k) { if ((fx[k] || 0) > bv) { bv = fx[k]; best = k; } });
    if (best) L.dirs.push(best);
    return delta;
  }

  // weighted roll among outcomes: [[weight, fx], ...]
  function roll(L, outs) {
    var tot = outs.reduce(function (a, o) { return a + o[0]; }, 0), r = L.rand() * tot;
    for (var i = 0; i < outs.length; i++) { r -= outs[i][0]; if (r <= 0) return outs[i][1]; }
    return outs[outs.length - 1][1];
  }

  // ---------------------------------------------------------------- opening: ten small memories
  var QUESTIONS = [
    { id: 'gender', q: 'In the old photo album, you are…', opts: [
      { t: 'the girl with two crooked pigtails', fx: { set: { gender: 'girl' } } },
      { t: 'the boy with the bowl cut', fx: { set: { gender: 'boy' } } } ] },
    { id: 'smell', q: 'The smell you remember from being small?', opts: [
      { t: 'Doenjang stew bubbling on the stove', roll: [[7, { set: { mom: 'warm' } }], [3, { set: { mom: 'strict' } }]] },
      { t: 'Fabric softener on a school shirt', roll: [[5, { set: { mom: 'strict' }, mind: 1 }], [5, { set: { mom: 'friendly' } }]] },
      { t: 'Rain on hot asphalt', roll: [[6, { set: { mom: 'busy' }, stress: 1 }], [4, { set: { mom: 'friendly' }, heart: 1 }]] } ] },
    { id: 'dad', q: 'What time did Dad get home?', opts: [
      { t: 'Before dinner. Every single day.', roll: [[8, { set: { dad: 'warm' } }], [2, { set: { dad: 'strict' } }]] },
      { t: 'After you were asleep', roll: [[6, { set: { dad: 'busy' }, money: 2 }], [4, { set: { dad: 'busy' }, money: 1 }]] },
      { t: 'It depended on the week', roll: [[5, { set: { dad: 'fun' }, money: 1 }], [5, { set: { dad: 'strict' }, money: 1 }]] } ] },
    { id: 'room', q: 'Your room, back then?', opts: [
      { t: 'All mine, very tidy', fx: { set: { sibling: 'only' } } },
      { t: 'Shared with an older sibling who hogged the desk', fx: { set: { sibling: 'older' }, social: 1 } },
      { t: 'Shared with a little one who kicked in their sleep', fx: { set: { sibling: 'younger' }, social: 1, stress: 1 } } ] },
    { id: 'after', q: 'After school, you usually…', opts: [
      { t: 'went to three hagwons in a row', roll: [[7, { mind: 2, stress: 2 }], [3, { mind: 1, stress: 1 }]] },
      { t: 'ran around the apartment playground until dark', roll: [[7, { body: 2, social: 1 }], [3, { body: 1, social: 1 }]] },
      { t: 'lay on the floor drawing', roll: [[7, { heart: 2 }], [3, { heart: 1, mind: 1 }]] } ] },
    { id: 'weekend', q: 'Weekends were…', opts: [
      { t: 'the whole family on some mountain', fx: { body: 1, rel: { mom: 1, dad: 1 } } },
      { t: 'TV, snacks, everyone asleep on the sofa by three', fx: { stress: -1, eat: 1 } },
      { t: 'mostly at a relative\'s house', fx: { social: 1, rel: { mom: -1 } } } ] },
    { id: 'hood', q: 'The neighborhood?', opts: [
      { t: 'A huge apartment complex in Seoul', fx: { set: { home: 'Seoul' }, mind: 1 } },
      { t: 'A port town that smelled of fish and diesel', fx: { set: { home: 'Busan' }, body: 1 } },
      { t: 'Rice fields and one bus an hour', fx: { set: { home: 'the countryside' }, heart: 1 } } ] },
    { id: 'chuseok', q: 'Chuseok holidays were…', opts: [
      { t: 'a five-hour drive to Grandma\'s and far too much food', fx: { eat: 1, rel: { mom: 1 } } },
      { t: 'loud cousins and louder uncles', fx: { social: 1, stress: 1 } },
      { t: 'quiet. Just us.', fx: { stress: -1 } } ] },
    { id: 'friend', q: 'Your very first friend?', opts: [
      { t: 'The kid who lent you a green crayon', fx: { set: { friend: 'Jiho' } } },
      { t: 'The neighbor with a scraped knee and a soccer ball', fx: { set: { friend: 'Minjun' } } },
      { t: 'The one who talked to you first on the yellow bus', fx: { set: { friend: 'Seoyeon' } } } ] },
    { id: 'house', q: 'The home you grew up in?', opts: [
      { t: 'Fourteenth floor, with a view of other fourteenth floors', fx: { set: { house: 'apartment' } } },
      { t: 'A small villa with a rooftop where Grandma dried red peppers', fx: { set: { house: 'villa' }, heart: 1 } },
      { t: 'Upstairs from Mom and Dad\'s little restaurant', fx: { set: { house: 'restaurant' }, chef: 1, money: 1 } } ] },
    { id: 'dream', q: 'When you were five, you wanted to be…', opts: [
      { t: 'a doctor, mostly for the white coat', fx: { set: { dream: 'doctor' }, mind: 1 } },
      { t: 'a famous athlete', fx: { set: { dream: 'athlete' }, body: 1 } },
      { t: 'someone who draws for a living', fx: { set: { dream: 'artist' }, heart: 1 } },
      { t: 'the boss of something. Anything.', fx: { set: { dream: 'founder' }, money: 1 } } ] }
  ];

  var FRIEND = {
    Jiho: { who: 'Jiho', they: 'Jiho', thing: 'a green crayon', look: { hair: 'bob', hairColor: '#2b211c', shirt: '#7cc08a', gender: 'boy' } },
    Minjun: { who: 'Minjun', they: 'Minjun', thing: 'a deflated soccer ball', look: { hair: 'short', hairColor: '#1e1a18', shirt: '#4f86d9', gender: 'boy' } },
    Seoyeon: { who: 'Seoyeon', they: 'Seoyeon', thing: 'a sticker of a yellow bus', look: { hair: 'ponytail', hairColor: '#241c19', shirt: '#f08aa0', gender: 'girl' } }
  };
  var RIVAL = { name: 'Doyun', look: { hair: 'spiky', hairColor: '#1b1716', shirt: '#e2574c', gender: 'boy' } };
  var CRUSH = { name: 'Haneul', look: { hair: 'long', hairColor: '#2a1f1b', shirt: '#9db7e8', gender: 'girl' } };

  // text helpers: {F} friend name, {R} rival, {C} crush, {HOME} hometown
  function fill(L, s) {
    return s.replace(/\{F\}/g, L.friend).replace(/\{R\}/g, RIVAL.name).replace(/\{C\}/g, CRUSH.name)
      .replace(/\{HOME\}/g, L.home).replace(/\{THING\}/g, FRIEND[L.friend].thing);
  }

  // ---------------------------------------------------------------- the seven rooms
  // scene kinds: 'choice' (opts), 'game' (minigame id, then result()), 'contest' (opts with stat checks)
  var STAGES = [
    { id: 'k5', age: 5, room: 'kindergarten', year: 'Spring 1996', place: 'Sunflower Kindergarten', outfit: 'smock',
      intro: 'Sunflower Class smells of crayons and banana milk. There is one block corner, and eleven children who want it.',
      scenes: [
        { id: 'blocks', spot: 'blocks', cast: ['friend'], text: '{F} is sitting alone with the green blocks, very seriously.',
          opts: [
            { t: 'Build the tallest tower in the world. Alone.', fx: { mind: 1, tag: 'own' },
              r: 'It wobbles at eleven blocks. You don\'t care. It was yours.' },
            { t: 'Sit next to {F} and build a castle together.', fx: { social: 1, rel: { friend: 2 } },
              r: '{F} hands you the best block, the red arch. You will remember this for thirty years.' },
            { t: 'Knock over the big kids\' tower.', fx: { body: 1, social: -1, stress: -1, flag: 'wild' },
              r: 'It falls beautifully. The teacher\'s face does not.' } ] },
        { id: 'tower', kind: 'game', game: 'tower', spot: 'main',
          text: 'Teacher Kim claps twice. Whoever builds the tallest tower gets to pick the nap-time song.' },
        { id: 'drawing', spot: 'table', text: 'The district is holding a drawing contest. The theme is "My Family".',
          opts: [
            { t: 'Draw everyone. Even the goldfish.', fx: { heart: 1, rel: { mom: 1, dad: 1 } },
              r: 'Mom, Dad, the goldfish, and you, holding everybody\'s hand at once.' },
            { t: 'Draw only yourself, enormous, wearing a crown.', fx: { money: 1, social: 1, tag: 'own' },
              r: 'There is no room left on the paper for anyone else. It is a strong composition.' },
            { t: 'Draw the view from your window instead.', fx: { heart: 2, tag: 'own' },
              r: 'Teacher Kim frowns at the theme. The judges will not.' } ],
          after: function (L) {
            if (L.heart >= 4) { apply(L, { flag: 'drawing', heart: 1 }); return 'Two weeks later: a gold sticker. Your drawing hangs in the district office for a whole month.'; }
            return 'Two weeks later: a participation sticker, slightly crooked. Mom puts it on the fridge anyway.';
          } }
      ] },
    { id: 'e9', age: 9, room: 'classroom', year: 'Autumn 2000', place: 'Class 3-2', outfit: 'tee',
      intro: 'Third grade. The new millennium did not end the world, but it did bring {R}, who finishes everything exactly one second before you.',
      scenes: [
        { id: 'cards', kind: 'game', game: 'cards', spot: 'main', cast: ['rival'],
          text: 'Rainy lunch break. Someone brought memory cards. {R} has never lost a round. {R} says so.' },
        { id: 'relay', spot: 'front', cast: ['friend'], text: 'Sports Day. The relay team needs one more runner, and the playground is a sea of white headbands.',
          opts: [
            { t: 'Ask to run the last leg.', fx: { body: 1, tag: 'own' }, r: '' ,
              after: function (L) {
                if (L.body >= 4) { apply(L, { flag: 'relay', social: 1, rel: { rival: 1 } }); return 'You break the tape a hair ahead of {R}. The whole class screams your name, and {R} shakes your hand like an adult.'; }
                apply(L, { rel: { rival: 1 }, stress: 1 }); return 'You come second. {R} pats your back, which is somehow worse.';
              } },
            { t: 'Cheer from the shade with {F}.', fx: { social: 1, rel: { friend: 1 }, tag: 'safe' },
              r: 'You share a frozen Bbangbbare. {F} does a terrible impression of the principal.' },
            { t: 'Sneak out to the dalgona stand by the gate.', fx: { heart: 1, stress: -1, eat: 1, tag: 'own' },
              r: 'Sugar, a needle, a star shape. You crack the last point perfectly. Nobody saw. Worth it.' } ] },
        { id: 'home9', spot: 'door', text: 'After school the apartment smells of sesame oil. It is somebody\'s birthday tomorrow.',
          opts: [
            { t: 'Help Mom roll the gimbap.', fx: { chef: 1, rel: { mom: 2 } },
              r: 'Your rolls come out lumpy. Mom eats the ugliest one first, on purpose.' },
            { t: 'Ask for a math workbook. Secretly hope for a game.', fx: { mind: 2, tag: 'safe' },
              r: 'You get the workbook. You also finish the workbook. Nobody is more surprised than you.' },
            { t: 'Ask Dad to teach you to ride a bike.', fx: { body: 1, rel: { dad: 2 } },
              r: 'He runs behind you holding the seat, then not holding it. You don\'t notice until the end of the block.' } ] }
      ] },
    { id: 't14', age: 14, room: 'teen', year: 'Winter 2005', place: 'Your room, 11 p.m.', outfit: 'uniform',
      intro: 'Middle school. Everyone has a flip phone except you. The radiator ticks. Somewhere a cyworld song is playing.',
      scenes: [
        { id: 'note', spot: 'desk', cast: [], text: '{C} sits by the window in class and laughs like a hiccup. Today a folded note landed on your desk with a tiny moon drawn on it.',
          opts: [
            { t: 'Write back. Draw a sun.', fx: { heart: 1, social: 1, rel: { crush: 2 }, flag: 'wroteback' },
              r: 'Notes go back and forth all winter: moons, suns, once a very bad drawing of the teacher.' },
            { t: 'Keep the note in your pencil case. Say nothing.', fx: { rel: { crush: 2 }, flag: 'note' },
              r: 'You never answer it. You also never throw it away.' },
            { t: 'Show it to your friends and laugh.', fx: { social: 1, rel: { crush: -2 }, stress: 1 },
              r: 'Everyone laughs. {C} stops drawing moons.' } ] },
        { id: 'rhythm', kind: 'game', game: 'rhythm', spot: 'main', cast: ['friend'],
          text: 'The school festival needs one more act. {F} has signed you both up for the dance booth without asking.' },
        { id: 'back', spot: 'bed', text: 'The kids at the back of the class want you to "borrow" someone\'s new padded jacket for them.',
          opts: [
            { t: 'Say no. Loudly.', fx: { stress: 1, tag: 'own', tagN: 2, body: 1 },
              r: 'They leave you alone after that. Mostly.' },
            { t: 'Go along with it, just this once.', fx: { social: 1, stress: 1, flag: 'rebel' },
              r: 'Just this once becomes a few times. You start bleaching the front of your hair in the school bathroom.' },
            { t: 'Tell your homeroom teacher.', fx: { mind: 1, social: -1, tag: 'safe' },
              r: 'It gets fixed. Nobody sits with you at lunch for a week, except {F}.' } ] },
        { id: 'saturday', spot: 'main', text: 'Saturday. No school until Monday, which feels like a year.',
          opts: [
            { t: 'Sell your hand-drawn stickers at school. 500 won each.', fx: { money: 2, heart: 1, flag: 'stickers' },
              r: 'Sold out by second period. You buy a phone strap with the profits and feel like a tycoon.' },
            { t: 'PC bang with {F} until the battery dies.', fx: { social: 1, stress: -2, rel: { friend: 2 }, eat: 1 },
              r: 'Cup ramen, a cheap headset, and the best seven hours of the year.' },
            { t: 'Study ahead at the hagwon.', fx: { mind: 2, stress: 1, tag: 'safe' },
              r: 'Chapter six of next year\'s math book. It makes sense, which is almost fun.' } ] }
      ] },
    { id: 'h17', age: 17, room: 'studyhall', year: 'Autumn 2008', place: 'Night study hall, 10 p.m.', outfit: 'uniform',
      intro: 'Senior year. Three hundred days until the exam. The fluorescent lights hum a single long note.',
      scenes: [
        { id: 'mock', spot: 'main', text: '', textFn: function (L) {
            return L.mind >= 6 ? 'Your mock exam came back: top three percent. Your homeroom teacher says the words "medical school" out loud.'
              : L.mind >= 4 ? 'Your mock exam came back: somewhere comfortably in the middle. Mom says "middle is fine" in a voice that means it isn\'t.'
              : 'Your mock exam came back. You fold it into a very small square.'; },
          opts: [
            { t: 'Study until they turn the lights off. Every night.', fx: { mind: 2, stress: 2, body: -1, tag: 'safe' },
              r: 'You learn the exact sound the janitor\'s keys make at 11:58.' },
            { t: 'Make a plan: bed by one, no matter what.', fx: { mind: 1, stress: -1, tag: 'own' },
              r: 'Some nights it works. On the nights it doesn\'t, you forgive yourself, which is new.' },
            { t: 'Tell your parents what you really want to do.', fx: { stress: 1, tag: 'own', tagN: 2, flag: 'spoke' },
              r: '', after: function (L) {
                var d = { doctor: 'medicine', athlete: 'sport', artist: 'art school', founder: 'starting something' }[L.dream];
                if (L.mom === 'strict' || L.dad === 'strict') { apply(L, { rel: { mom: -1, dad: -1 } }); return 'You say "' + d + '." Dinner gets very quiet. A week later, Dad leaves a brochure on your desk without a word.'; }
                apply(L, { rel: { mom: 1, dad: 1 }, stress: -1 }); return 'You say "' + d + '." Mom puts down her chopsticks and says, "Then do it properly."';
              } } ] },
        { id: 'escape', kind: 'game', game: 'escape', spot: 'seat', cast: ['friend'],
          text: '{F} leans over the divider. "Tteokbokki. The back gate is open. Two minutes." The supervisor\'s eyes are half closed.' },
        { id: 'contest17', spot: 'vend', text: 'Teachers are allowed to recommend one student for one competition. Yours asks which.',
          opts: [
            { t: 'The national math olympiad.', fx: { mind: 1 }, r: '', after: function (L) {
                if (L.mind >= 7) { apply(L, { flag: 'olympiad' }); return 'Silver medal. Your name goes on a banner over the school gate, spelled slightly wrong.'; }
                apply(L, { stress: 1 }); return 'Problem four defeats you. You think about it for the next three years.'; } },
            { t: 'The regional track meet.', fx: { body: 1 }, r: '', after: function (L) {
                if (L.body >= 6) { apply(L, { flag: 'track' }); return 'First in the 800 meters. A scout from a university team writes your name in a little notebook.'; }
                apply(L, { stress: 1 }); return 'Fifth. Your legs are proud of you even if the scoreboard isn\'t.'; } },
            { t: 'The youth cooking contest.', fx: { chef: 1 }, r: '', after: function (L) {
                if (L.chef >= 2) { apply(L, { flag: 'cook', chef: 1 }); return 'Your kimchi jjigae wins. One judge asks for the recipe. You lie and say it\'s a secret, because it\'s just Mom\'s.'; }
                return 'The rice burns. The judges are kind about it. You are not.'; } } ] }
      ] },
    { id: 'a23', age: 23, room: 'studio', year: 'Spring 2014', place: 'A one-room in Sillim-dong', outfit: 'hoodie',
      intro: 'Your first place alone. Four hundred and fifty thousand won a month for a room where the bed touches the kitchen.',
      scenes: [
        { id: 'rent', spot: 'kitchen', text: 'Rent is due on the 25th. It is the 19th.',
          opts: [
            { t: 'Take the night shift at the convenience store.', fx: { money: 2, stress: 1, body: -1, eat: 1 },
              r: 'You learn every brand of triangle kimbap by heart, and which drunk regulars tip in cans of coffee.' },
            { t: 'Tutor middle-schoolers in math.', fx: { money: 1, mind: 1, tag: 'safe' },
              r: 'One of them finally gets fractions. You feel it in your chest, like winning something.' },
            { t: 'Spend nights on your own project. Eat ramen.', fx: { heart: 1, money: -1, side: 25, tag: 'own', flag: 'project', eat: 1 },
              r: 'Ramen, a laptop balanced on a rice cooker, and something that is starting to look real.' } ] },
        { id: 'interview', kind: 'game', game: 'interview', spot: 'desk',
          text: 'A big company called you back for the final round, by phone. You iron your only shirt with a pot of hot water anyway.' },
        { id: 'call', spot: 'main', text: 'Mom calls at 11:40 p.m. She never calls this late.',
          opts: [
            { t: 'Pick up and talk for an hour.', fx: { rel: { mom: 2 }, stress: -1 },
              r: 'Nothing is wrong. She just saw a drama where the kid moved away. You talk about the drama for an hour.' },
            { t: 'Text back: "busy, call tmrw"', fx: { rel: { mom: -1 }, side: 10, mind: 1 },
              r: 'You get a lot done. Tomorrow you forget to call.' },
            { t: 'Take the first train home on Saturday.', fx: { rel: { mom: 2, dad: 1 }, money: -1, eat: 1, stress: -1 },
              r: 'Dad picks you up at the station and pretends he was in the area anyway.' } ] }
      ] },
    { id: 'w29', age: 29, room: 'office', year: 'Winter 2020', place: 'Floor 11, Team 2', outfit: 'shirt',
      intro: 'Six years at a desk by the window. Your lanyard has faded from blue to a kind of tired grey.',
      scenes: [
        { id: 'hoesik', spot: 'aisle', text: 'Team dinner. The team leader pours another round and announces that the night is young. It is 10:30.',
          opts: [
            { t: 'Stay till the last round of karaoke.', fx: { social: 2, stress: 1, body: -1, tag: 'safe' },
              r: 'You sing a ballad from 2005 with your whole chest. The team leader cries a little.' },
            { t: 'Slip out after the first round.', fx: { stress: -1, social: -1, tag: 'own' },
              r: 'The cold air outside the restaurant is the best thing you have tasted all night.' },
            { t: 'Take the tongs and grill for everyone.', fx: { chef: 1, social: 1, eat: 1 },
              r: 'Perfectly crisp samgyeopsal, cut with scissors. Even the quiet intern asks how you did it.' } ] },
        { id: 'sidewin', kind: 'game', game: 'sidewin', spot: 'main',
          text: 'Your side project is open in a tiny window behind the spreadsheet. The boss walks the floor like a shark.' },
        { id: 'offer', spot: 'window', text: '', textFn: function (L) {
            return L.side >= 45 ? 'People have started paying for your side project. Not a lot. Enough to make you dizzy.'
              : 'An old university friend is starting a company in a basement in Seongsu. They want you.'; },
          opts: [
            { t: 'Quit. Go all in.', fx: { side: 30, stress: 1, tag: 'own', tagN: 2, flag: 'quit', money: 1 },
              r: 'You hand in your lanyard. The security guard says "good luck" like he means it.' },
            { t: 'Stay. Ask for the promotion.', fx: { money: 2, stress: 1, tag: 'safe', tagN: 2 },
              r: 'Team leader by spring. Your parents tell the relatives at Chuseok, twice.' },
            { t: 'Take a month off. Somewhere with no Wi-Fi.', fx: { stress: -3, heart: 1, body: 1, tag: 'own' },
              r: 'Jeju, a borrowed bicycle, and a sea that does not care about quarterly targets.' } ] }
      ] },
    { id: 'r35', age: 35, room: 'rooftop', year: 'Summer 2026', place: 'The rooftop, tonight', outfit: 'final', final: true,
      intro: 'It\'s your thirty-fifth birthday. The string lights still work, mostly. Someone is coming up the stairs.' }
  ];

  // ---------------------------------------------------------------- endings
  var ENDINGS = [
    { id: 'doctor', title: 'The White Coat', job: 'Doctor', outfit: 'coat',
      text: 'You wear the white coat now. It is less glamorous up close — coffee stains, long nights — but a kid in the waiting room stares at it the way you once did.' },
    { id: 'athlete', title: 'Personal Best', job: 'Athlete', outfit: 'track',
      text: 'Your knees have opinions now, but you still run at dawn along the river. Your medals live in a shoebox. The good ones are the races nobody watched.' },
    { id: 'artist', title: 'The Window View', job: 'Artist', outfit: 'apron',
      text: 'Your paintings hang in a small gallery in Seochon. You still draw the view from windows. Somewhere, a district office still has your gold sticker.' },
    { id: 'founder', title: 'The Boss of Something', job: 'Founder', outfit: 'hoodie',
      text: 'The company has eleven people and one very loud coffee machine. Some months are terrifying. You are, finally, the boss of something.' },
    { id: 'chef', title: 'Second Helpings', job: 'Chef', outfit: 'chef',
      text: 'Your restaurant has six tables and no sign, and the line goes round the corner. The kimchi jjigae is still just Mom\'s recipe. Still a secret.' },
    { id: 'freelance', title: 'Your Own Hours', job: 'Freelancer', outfit: 'cardigan',
      text: 'You work from cafés, from trains, once from a hospital waiting room. Nobody tells you when to go home. Some days that is the whole point.' },
    { id: 'pace', title: 'At Your Own Pace', job: 'Values', outfit: 'casual',
      text: 'Nothing about your life would make a drama. You sleep well. You call your parents on Sundays. You water a plant you have somehow kept alive for six years.' },
    { id: 'everyone', title: 'Like Everyone Else', job: 'Values', outfit: 'suit',
      text: 'A good company, a mortgage, a car in a parking garage. Exactly the life people hoped you\'d have. On some nights you wonder whose hope it was, and then you sleep fine.' },
    { id: 'wander', title: 'Still Wandering', job: 'Values', outfit: 'backpack',
      text: 'Six jobs, four cities, one very patient best friend. You haven\'t figured it out yet. You\'ve started to suspect nobody has.' },
    { id: 'friends', title: 'A Full Table', job: 'Relationships', outfit: 'party',
      text: 'The rooftop is crowded. Somebody brought too much soju and somebody else brought a guitar. You don\'t remember choosing these people. You did, every day.' },
    { id: 'firstlove', title: 'A Moon and a Sun', job: 'Relationships', outfit: 'casual',
      text: '{C} found you again at a friend\'s wedding. Neither of you mentioned the notes. A week later, a folded paper with a tiny moon on it was tucked into your coat pocket.' },
    { id: 'burnout', title: 'The Long Pause', job: 'Hard ending', outfit: 'blanket',
      text: 'One morning your body simply refused. Now you are learning slow things: walking without headphones, cooking an egg, saying "I\'m tired" out loud. It is the hardest work you have done.' }
  ];

  function maxStat(L) { return Math.max(L.body, L.mind, L.heart, L.social, L.money); }
  function minStat(L) { return Math.min(L.body, L.mind, L.heart, L.social, L.money); }
  function distinctDirs(L) { var s = {}; L.dirs.forEach(function (d) { s[d] = 1; }); return Object.keys(s).length; }
  function switches(L) { var n = 0; for (var i = 1; i < L.dirs.length; i++) if (L.dirs[i] !== L.dirs[i - 1]) n++; return n; }

  // medians and spreads of each value over many random lives (tools/nsaeng/sim.js), so scores compare fairly
  var MED = { body: 3, mind: 8, heart: 8, social: 5, money: 5, stress: 5, side: 40, safe: 4, own: 7, sw: 11, dir: 5 };
  var SPR = { body: 2, mind: 3, heart: 2.5, social: 2.5, money: 2.5, stress: 3.5, side: 25, safe: 2.5, own: 2.5, sw: 2.5, dir: 1 };
  function z(L, k) { var v = k === 'sw' ? switches(L) : k === 'dir' ? distinctDirs(L) : L[k]; return (v - MED[k]) / SPR[k]; }

  function endingScores(L) {
    var f = L.flags, r = L.rel;
    var zs = ['body', 'mind', 'heart', 'social', 'money'].map(function (k) { return z(L, k); });
    var zmax = Math.max.apply(null, zs), zmin = Math.min.apply(null, zs);
    return {
      burnout: z(L, 'stress') * 10 - z(L, 'body') * 4 + (L.stress >= 11 && L.body <= 2 ? 40 : 0) - 9,
      firstlove: (r.crush >= 3 && (f.note || f.wroteback)) ? 1 + r.crush * 3 : -99,
      friends: z(L, 'social') * 10 + r.friend * 2.5 + (r.rival >= 2 ? 3 : 0) - 8,
      doctor: z(L, 'mind') * 10 + (f.olympiad ? 10 : 0) + (L.dream === 'doctor' ? 3 : 0),
      athlete: z(L, 'body') * 10 + (f.relay ? 5 : 0) + (f.track ? 10 : 0) + (L.dream === 'athlete' ? 3 : 0),
      artist: z(L, 'heart') * 10 + (f.drawing ? 5 : 0) + (f.stage ? 4 : 0) + (L.dream === 'artist' ? 3 : 0) - 3,
      founder: z(L, 'side') * 8 + z(L, 'money') * 4 + (f.quit ? 8 : 0) + (f.shipped ? 4 : 0) + (f.stickers ? 3 : 0) + (L.dream === 'founder' ? 3 : 0) - 4,
      chef: (L.chef - 2) * 8 + (f.cook ? 10 : 0) + (L.house === 'restaurant' ? 3 : 0),
      freelance: z(L, 'own') * 9 + (f.project ? 4 : 0) - (f.corp ? 10 : 0) - (f.quit ? 4 : 0) + 4,
      everyone: z(L, 'safe') * 10 + (f.corp ? 6 : 0) - z(L, 'own') * 3 - 2,
      wander: z(L, 'sw') * 6 + z(L, 'dir') * 4 - zmax * 7 + 4,
      pace: 19 - (zmax - zmin) * 6 - z(L, 'stress') * 5
    };
  }

  function chooseEnding(L) {
    var sc = endingScores(L), best = 'pace', bv = -1e9;
    Object.keys(sc).forEach(function (k) { if (sc[k] > bv) { bv = sc[k]; best = k; } });
    return ENDINGS.filter(function (e) { return e.id === best; })[0];
  }

  // who climbs the stairs at 35
  function reunion(L) {
    var out = [];
    if (L.rel.friend >= 3) out.push({ who: 'friend', line: '{F} comes up first, holding {THING} in a little frame. "I found it when I moved. Happy birthday, idiot."' });
    else out.push({ who: null, line: 'You check your phone. A message from {F}: "happy birthday!! we should really catch up." You both mean it. You both know.' });
    if (L.rel.rival >= 2) out.push({ who: 'rival', line: '{R} arrives exactly one second after {F}. "Late, for once," you say. {R} grins. "I let you win that one."' });
    if (L.rel.crush >= 3 && (L.flags.note || L.flags.wroteback)) out.push({ who: 'crush', line: '{C} is the last one up the stairs, a little out of breath, laughing like a hiccup.' });
    if (L.rel.mom >= 3 || L.rel.dad >= 3) out.push({ who: null, line: 'Your phone buzzes: a video call from Mom and Dad, both talking at once, cake candles already lit on their end.' });
    else out.push({ who: null, line: 'A text from Mom arrives at 11:59: "Did you eat?" It means everything it always meant.' });
    return out;
  }

  // the look follows the life (design doc 2-2)
  function look(L, age) {
    var lk = { gender: L.gender, age: age, skin: '#f3c9a8', hair: L.gender === 'girl' ? 'pigtails' : 'bowl', hairColor: '#231b17',
      glasses: false, circles: false, build: 'normal', blush: true };
    if (age >= 9) lk.hair = L.gender === 'girl' ? 'bob' : 'short';
    if (age >= 14) lk.hair = L.gender === 'girl' ? 'long' : 'short';
    if (age >= 9 && L.mind >= 5) lk.glasses = true;
    if (L.body >= 5) { lk.skin = '#dfae86'; lk.build = 'fit'; }
    if (L.eat >= 3 && L.body < 5) lk.build = 'round';
    if (L.stress >= 6) { lk.circles = true; lk.blush = false; }
    if (age >= 14 && L.flags.rebel) lk.hairColor = '#c9a15a';
    else if (age >= 23 && L.heart >= 7) lk.hairColor = '#6b4a8a';
    if (age >= 14 && L.social >= 6) lk.hair = L.gender === 'girl' ? 'wave' : 'trendy';
    if (age >= 14 && L.social <= 1 && L.stress >= 5) lk.hair = 'messy';
    return lk;
  }

  // indirect stat lines (design doc 2-3)
  var FEEL = {
    body: ['Stairs feel shorter these days.', 'Your legs feel springy, like they\'re waiting for something.', 'You sleep the moment your head touches the pillow.'],
    mind: ['The words on the board make more sense than they used to.', 'Numbers have started to look like little puzzles.', 'You notice things other people walk past.'],
    heart: ['The sunset looked unusually pretty today.', 'A song on the bus made your eyes sting, a little.', 'You keep noticing the color of things.'],
    social: ['Saying hi first feels a little less scary.', 'Your phone buzzes more than it used to.', 'People seem to save you a seat.'],
    money: ['Your wallet feels heavier than your schedule.', 'You catch yourself doing math at the price tags.', 'You\'ve started a savings account. It has a name.'],
    stress: ['Your shoulders have been up near your ears all week.', 'You keep waking at 4 a.m. for no reason.', 'Your jaw is tired from something you can\'t name.'],
    calm: ['You breathe all the way out, for once.', 'The knot in your stomach is gone. You didn\'t notice it leave.'],
    down: ['Your legs feel heavy on the stairs.', 'Things that were easy feel slightly far away.']
  };
  function feeling(L, delta) {
    var best = null, bv = 0;
    Object.keys(delta).forEach(function (k) {
      if (k.indexOf('rel_') === 0) return;
      var v = Math.abs(delta[k]); if (v > bv) { bv = v; best = k; }
    });
    if (!best) return '';
    var key = best;
    if (best === 'stress' && delta.stress < 0) key = 'calm';
    else if (best !== 'stress' && delta[best] < 0) key = 'down';
    var arr = FEEL[key];
    return arr[Math.floor(L.rand() * arr.length)];
  }

  // ---------------------------------------------------------------- minigame results -> life
  // r: tower {n}, cards {pairs, rival, won}, rhythm {acc}, escape {went, made}, interview {score, picks:[...]}, sidewin {progress, caught}
  var GAME_FX = {
    tower: function (L, r) {
      if (r.n >= 8) return { fx: { mind: 1, heart: 1, flag: 'tower' }, text: r.n + ' blocks! You pick the nap-time song: the one about the three bears, for the ninth day running.' };
      if (r.n >= 5) return { fx: { mind: 1 }, text: r.n + ' blocks. Second tallest. {F}\'s tower is shorter but has a door.' };
      return { fx: { heart: 1, stress: 1 }, text: r.n + ' blocks, and then a very loud crash. Teacher Kim says the crash was the best part.' };
    },
    cards: function (L, r) {
      if (r.won) return { fx: { mind: 1, rel: { rival: 2 }, flag: 'cards' }, text: 'You find the last pair a second before {R}. {R} stares at the cards like they betrayed him. "Again," he says. "Tomorrow."' };
      return { fx: { stress: 1, rel: { rival: 1 } }, text: '{R} wins, ' + r.rival + ' pairs to ' + r.pairs + '. "Again tomorrow?" he asks. You say yes before you can stop yourself.' };
    },
    rhythm: function (L, r) {
      if (r.acc >= 0.7) return { fx: { social: 1, heart: 1, flag: 'stage', rel: { crush: 1 } }, text: '{C} is in the front row. The gym erupts. For three days, juniors bow to you in the hallway. {F} pretends it was all {F}\'s idea, which it was.' };
      if (r.acc >= 0.4) return { fx: { heart: 1 }, text: 'You miss the big turn but land the ending. {F} high-fives you so hard your palm stings.' };
      return { fx: { stress: 1, social: -1 }, text: 'You trip on the second chorus. Somebody films it. It becomes, briefly, a famous video at your school.' };
    },
    escape: function (L, r) {
      if (!r.went) return { fx: { mind: 1, rel: { friend: -1 }, tag: 'safe' }, text: 'You stay. Through the window you hear {F} laughing at the gate. The clock ticks very loudly.' };
      if (r.made) return { fx: { heart: 1, stress: -2, rel: { friend: 2, crush: (L.flags.note || L.flags.wroteback) ? 1 : 0 }, eat: 1, flag: 'escaped' }, text: ((L.flags.note || L.flags.wroteback) ? '{C} is at the same stall, also escaped, also guilty. ' : '') + 'Twelve minutes, one paper cup of tteokbokki, steam on cold glasses. Nobody notices you were gone. You will remember this more than any exam.' };
      return { fx: { stress: 1, rel: { friend: 1 } }, text: 'Caught at the stairs. Three hundred English words as punishment. {F} copies them with you, one desk over.' };
    },
    interview: function (L, r) {
      var good = r.score >= 3;
      var fx = good ? { money: 1, flag: 'corp', tag: 'safe' } : { stress: 1, tag: 'own' };
      return { fx: fx, text: good ? 'An email at 6:02 p.m. the next day: "We are pleased to inform you…" You read it four times on the bus.'
        : 'An email at 6:02 p.m.: "After careful consideration…" You eat convenience-store ice cream on the curb and feel strangely light.' };
    },
    sidewin: function (L, r) {
      var fx = { side: Math.round(r.progress * 0.45), stress: r.caught };
      if (r.progress >= 60 && !r.caught) fx.flag = 'shipped';
      return { fx: fx, text: r.caught ? 'The boss taps your monitor twice. "Interesting spreadsheet." You get the project done anyway, at home, at 2 a.m.'
        : r.progress >= 60 ? 'You push the update at 5:59 p.m. By 6:30, strangers are using it.' : 'Some progress. Mostly spreadsheet. The boss nods at you approvingly, which feels like losing.' };
    }
  };

  // interview questions (timed choices)
  var INTERVIEW = [
    { q: '"Tell us about yourself, in one sentence."', opts: [
      { t: '"I\'m a hard-working team player."', s: 1, tag: 'safe' },
      { t: '"I\'m still figuring it out, but I learn fast."', s: function (L) { return L.social >= 4 ? 1 : 0; }, tag: 'own' },
      { t: '"When I was five, I built the tallest tower in Sunflower Class."', s: function (L) { return (L.flags.tower || L.flags.drawing || L.flags.relay || L.flags.olympiad || L.flags.track || L.flags.cook || L.flags.stage) ? 2 : 0; } } ] },
    { q: '"Where do you see yourself in ten years?"', opts: [
      { t: '"In this building. A few floors higher."', s: 1, tag: 'safe' },
      { t: '"Running something of my own."', s: 0, tag: 'own', side: 5 },
      { t: '"Wherever I\'m most useful."', s: 1 } ] },
    { q: '"Any questions for us?"', opts: [
      { t: '"What does a normal day look like here?"', s: 1 },
      { t: '"Do people actually go home at six?"', s: 0, tag: 'own' },
      { t: '"No, thank you."', s: 0 } ] }
  ];
  function interviewPoint(L, opt) { return typeof opt.s === 'function' ? opt.s(L) : opt.s; }

  var api = {
    GAME_FX: GAME_FX, INTERVIEW: INTERVIEW, interviewPoint: interviewPoint,
    QUESTIONS: QUESTIONS, STAGES: STAGES, ENDINGS: ENDINGS, FRIEND: FRIEND, RIVAL: RIVAL, CRUSH: CRUSH,
    newLife: newLife, apply: apply, roll: roll, fill: fill, chooseEnding: chooseEnding, endingScores: endingScores,
    reunion: reunion, look: look, feeling: feeling, rng: rng
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NSStory = api;
})(this);
