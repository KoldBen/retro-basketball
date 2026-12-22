// Pass test: a scripted player passes the way a person does - aims the stick at a
// teammate, presses PASS - and counts what happens to every pass: caught by the
// teammate, picked off, knocked loose, or missed (nobody catches it).
// Three styles: keep holding the stick toward the teammate while the ball flies
// ("hold"), let go right after pressing ("release"), or never aim ("none").
// Also reports how often the computer's own passes are caught.
//   node tools/passtest.js [games per style] [difficulty 0-3]
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"?]+)[^"]*"><\/script>/g)].map(m => m[1]);
function makeCtx() {
  const t = { getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }), putImageData() {}, measureText: () => ({ width: 10 }), createPeriodicWave() { return {}; } };
  return new Proxy(t, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
}
function makeCanvas() { return { width: 300, height: 150, getContext: () => makeCtx(), addEventListener() {}, setPointerCapture() {}, style: {} }; }
const listeners = {};
const sandbox = {
  console, Math, JSON, Date, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  performance: { now: () => Date.now() }, requestAnimationFrame: () => 0, navigator: { getGamepads: () => [] },
  location: { search: '' }, URLSearchParams,
  document: { getElementById: (id) => id === 'screen' ? sandbox.__screen : { remove() {}, value: '', style: {}, focus() {}, blur() {}, setSelectionRange() {} }, createElement: () => makeCanvas(), addEventListener() {}, hidden: false, activeElement: null },
};
sandbox.__screen = makeCanvas();
sandbox.window = { devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720, addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); }, removeEventListener() {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
const ctx = vm.createContext(sandbox);
for (const f of scripts) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
ctx.__key = (type, code) => (listeners[type] || []).forEach(f => f({ code, key: code, preventDefault() {}, repeat: false }));
ctx.GAMES = +(process.argv[2] || 3);
ctx.DIFF_I = +(process.argv[3] || 0);

function test(style) {
  const L = League.create({ seasonGames: 12, quarterLen: 2 }); L.temp = true;
  Ach.unlock = () => false;
  Game.settings = Object.assign({}, Save.DEFAULTS, { hints: false, defense: 'auto' });
  Game.applySettings = () => {};
  const res = { caught: 0, picked: 0, loose: 0, missed: 0, total: 0, aiTotal: 0, aiCaught: 0, missDist: [], scores: [], poss: [0, 0] };
  let stick = { x: 0, y: 0 };
  Input.move = () => stick;
  const STEP = 1 / 60;
  const keyups = [];
  const press = (code) => { __key('keydown', code); keyups.push({ code, n: 2 }); };
  for (let g = 0; g < GAMES; g++) {
    Game.switchTo('match', { L, homeId: (g * 7) % 30, awayId: (g * 7 + 3) % 30, userSide: 0, quarterLen: 2, difficulty: DIFF_I, quick: true });
    const m = Screens.match.m;
    let wait = 1, cur = null, aim = null, lastOff = -1;
    for (let i = 0; i < 60 * 60 * 30 && m.phase !== 'final'; i++) {
      Input.beginFrame(); UI.begin(STEP); Input.beginStep();
      Game.screen.update(STEP);
      UI.end();
      if (m.phase === 'live' && m.offense !== lastOff) { lastOff = m.offense; res.poss[lastOff]++; }
      for (let k = keyups.length - 1; k >= 0; k--) if (--keyups[k].n <= 0) { __key('keyup', keyups[k].code); keyups.splice(k, 1); }
      const b = m.ball, u = m.user;
      // a pass in the air ended: how?
      if (cur && b.pass !== cur.pass) {
        const s = cur.pass;
        let out;
        if (b.state === 'held' && b.holder === s.to) out = 'caught';
        else if (b.state === 'shot' && b.shot && b.shot.shooter === s.to) out = 'caught';   // alley-oop
        else if (b.state === 'held' && b.holder && b.holder.side !== s.from.side) out = 'picked';
        else if (b.state === 'loose' && b.stealer && b.stealVictim === s.from) out = 'loose';
        else out = 'missed';
        if (cur.user) {
          res.total++; res[out]++;
          if (out === 'missed') res.missDist.push(U.dist(s.to.x, s.to.y, s.tx, s.ty));
          aim = null; stick = { x: 0, y: 0 }; wait = U.rand(0.5, 1.4);
        } else { res.aiTotal++; if (out === 'caught') res.aiCaught++; }
        cur = null;
      }
      if (!cur && b.state === 'pass' && b.pass && !b.pass.inbound && m.phase === 'live') {
        b.stealer = null;
        cur = { pass: b.pass, user: b.pass.from.side === 0 };
      }
      // the scripted player: while his pass flies he keeps aiming ("hold") or lets go
      if (cur && cur.user) { stick = style === 'hold' && aim ? aim : { x: 0, y: 0 }; continue; }
      // free throws wait for SHOOT
      if (m.phase === 'ft' && m.ft && m.ft.shooter.side === 0 && m.ft.st === 'aim' && !keyups.length && Math.random() < 0.03) { press('Space'); continue; }
      if (!(m.phase === 'live' && m.offense === 0 && u && u.hasBall)) { stick = { x: 0, y: 0 }; continue; }
      if (u.state !== 'move' || cur) continue;
      wait -= STEP;
      const hoop = MH.attackHoop(m, 0);
      const dh = MH.dist(u, hoop);
      if (wait > 0) {
        // walk the ball up toward the top of the key
        const tx = hoop.x - m.teams[0].dir * 20, ty = 25;
        const dx = tx - u.x, dy = ty - u.y, l = Math.hypot(dx, dy);
        stick = l > 3 ? { x: dx / l, y: dy / l } : { x: 0, y: 0 };
        continue;
      }
      if (dh < 8 || m.shotClock < 5) { press('Space'); wait = 2; continue; }
      const mates = m.teams[0].active.filter(o => o !== u);
      const o = mates[Math.floor(Math.random() * mates.length)];
      const dx = o.x - u.x, dy = o.y - u.y, l = Math.hypot(dx, dy) || 1;
      aim = style === 'none' ? null : { x: dx / l, y: dy / l };
      stick = aim || { x: 0, y: 0 };
      press('KeyE');
      wait = 9;
    }
    res.scores.push(m.teams[0].score + '-' + m.teams[1].score + (m.phase === 'final' ? '' : ' (unfinished: Q' + m.period + ' ' + m.clock.toFixed(1) + 's ' + m.phase + '/' + m.ball.state + ')'));
  }
  return res;
}

const pct = (a, b) => (b ? Math.round(a / b * 100) : 0) + '%';
for (const style of ['hold', 'release', 'none']) {
  ctx.__style = style;
  const r = vm.runInContext('(' + test.toString() + ')(__style)', ctx);
  const md = r.missDist.length ? (r.missDist.reduce((a, c) => a + c, 0) / r.missDist.length).toFixed(1) : '-';
  console.log(style.padEnd(8) + 'passes ' + String(r.total).padStart(3) + '  caught ' + pct(r.caught, r.total).padStart(4) +
    '  picked off ' + pct(r.picked, r.total).padStart(3) + '  knocked loose ' + pct(r.loose, r.total).padStart(3) +
    '  missed ' + pct(r.missed, r.total).padStart(4) + ' (receiver ' + md + 'ft from the target)' +
    '   | computer passes caught ' + pct(r.aiCaught, r.aiTotal) + ' of ' + r.aiTotal);
  console.log('        scores ' + r.scores.join(', ') + '; possessions you ' + r.poss[0] + ', computer ' + r.poss[1]);
}
