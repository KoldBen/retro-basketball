// Headless tutorial test: scripts each lesson's action and checks it completes.
// node tools/tuttest.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"?]+)[^"]*"><\/script>/g)].map(m => m[1]);
function makeCtx() {
  const target = { getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }), putImageData() {}, measureText: () => ({ width: 10 }) };
  return new Proxy(target, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
}
function makeCanvas() { return { width: 300, height: 150, getContext: () => makeCtx(), addEventListener() {}, setPointerCapture() {}, style: {} }; }
const store = {};
const sandbox = {
  console, Math, JSON, Date, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  performance: { now: () => Date.now() }, requestAnimationFrame: () => 0, navigator: { getGamepads: () => [] },
  location: { search: '' }, URLSearchParams,
  document: { getElementById: (id) => id === 'screen' ? sandbox.__screen : { remove() {}, value: '', style: {}, focus() {}, blur() {}, setSelectionRange() {} }, createElement: () => makeCanvas(), addEventListener() {}, hidden: false },
};
sandbox.__screen = makeCanvas();
sandbox.window = { devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720, addEventListener() {}, removeEventListener() {}, localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } } };
const ctx = vm.createContext(sandbox);
for (const f of scripts) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });

function test() {
  const out = [];
  const T = Screens.tutorial;
  Game.switchTo('tutorial', { back: 'title', start: 0 });
  UI.closeModal(); T.paused = false;
  const step = (n = 1) => { for (let i = 0; i < n; i++) { Input.beginFrame(); UI.begin(1 / 60); Input.beginStep(); T.update(1 / 60); T.draw(1 / 60); UI.drawModal(1 / 60); UI.end(); } };
  const m = () => T.m;
  const waitFor = (fn, max = 600) => { for (let i = 0; i < max; i++) { if (fn()) return true; step(); } return false; };
  const actions = {
    move() {
      const ls = T.lesson;
      const mk = ls.markers(T)[0];
      if (!mk) return;
      const w = MH.toWorld(m(), m().userSide, mk[0], mk[1]);
      const u = m().user; u.x = w.x; u.y = w.y;
    },
    jumper() {
      const u = m().user;
      if (u && u.hasBall && u.state === 'move' && m().phase === 'live') m().startJumper(u, false);
    },
    rim() {
      const u = m().user;
      if (!u || !u.hasBall || u.state !== 'move' || m().phase !== 'live') return;
      const hoop = MH.attackHoop(m(), u.side), dir = m().teams[u.side].dir;
      u.x = hoop.x - dir * 4; u.y = 25.5; u.vx = dir * 8;
      m().startDrive(u, AI.canDunk(u, 4, m()) ? 'dunk' : 'layup');
    },
    pass() {
      const u = m().user;
      if (!u || !u.hasBall || u.state !== 'move' || m().phase !== 'live' || m().ball.state !== 'held') return;
      const mate = m().teams[u.side].active.find(o => o !== u);
      m().doPass(u, mate, false);
    },
    oop() {
      const u = m().user;
      const mate = m().teams[m().userSide].active[1];
      if (!u || !u.hasBall || u.state !== 'move' || m().ball.state !== 'held' || !mate) return;
      const hoop = MH.attackHoop(m(), mate.side);
      if (MH.dist(mate, hoop) < 9) m().doPass(u, mate, true);
    },
    juke() {
      const u = m().user;
      if (u && u.hasBall && u.cd.juke <= 0) { const d = m().teams[1 - u.side].active[0]; u.x = d.x + m().teams[u.side].dir * -3; u.y = d.y; m().doJuke(u, null); }
    },
    fake() {
      const u = m().user;
      if (u && u.hasBall && u.state === 'move') { m().startJumper(u, true); m().pumpFake(u); }
    },
    ft() {
      const F = m().ft;
      if (F && F.st === 'aim' && F.t > 0.3) { F.meter = 0.5; m().shootFT(true); }
    },
    steal() {
      const u = m().user, h = m().ball.holder;
      if (!u || !h || h.side === u.side || u.cd.steal > 0 || u.state !== 'move') return;
      u.x = h.x + 1.5; u.y = h.y; m().trySteal(u);
    },
    block() {
      const u = m().user;
      const sh = m().teams[1 - m().userSide].active[0];
      if (sh && sh.shot && sh.shot.phase === 'rise' && !u.airborne && u.cd.jump <= 0) { u.x = sh.x - 2; u.y = sh.y; u.startJump(1); u.cd.jump = 0.6; }
    },
    switch() { if (m().phase === 'live' && T.progress < 1) m().switchUser(); },
    scrimmage() { actions.rim(); },
  };
  const map = { move: 'move', shoot: 'jumper', three: 'jumper', rim: 'rim', pass: 'pass', oop: 'oop', juke: 'juke', fake: 'fake', ft: 'ft', steal: 'steal', block: 'block', switch: 'switch', scrimmage: 'scrimmage' };
  for (let li = 0; li < TUTORIAL.length; li++) {
    if (T.li !== li) { out.push('expected lesson ' + li + ' but at ' + T.li); T.startLesson(li); }
    const ls = TUTORIAL[li];
    let frames = 0;
    const startLi = T.li;
    while (T.li === startLi && !T.finished && frames < 60 * 90) {
      if (!T.done) actions[map[ls.id]]();
      step(); frames++;
    }
    out.push(`${(li + 1 + '.').padEnd(4)}${ls.title.padEnd(20)} ${T.li !== startLi || T.finished ? 'OK' : 'TIMEOUT (progress ' + T.progress + '/' + ls.goal + ', phase ' + m().phase + ')'}  ${(frames / 60).toFixed(1)}s`);
    if (T.li === startLi && !T.finished) T.startLesson(li + 1 < TUTORIAL.length ? li + 1 : li);
  }
  out.push('finished: ' + T.finished + ', tutorialDone setting: ' + Game.settings.tutorialDone);
  return out.join('\n');
}
try { console.log(vm.runInContext('(' + test.toString() + ')()', ctx)); }
catch (e) { console.log('ERROR', e.stack); }
