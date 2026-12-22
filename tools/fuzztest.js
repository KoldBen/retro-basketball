// Fuzz test: mashes random inputs through whole games (and the tutorial,
// contest and clutch modes) and checks the engine never crashes, never
// gets stuck in one phase, and keeps every position a real number.
//   node tools/fuzztest.js [games] [quarterLen]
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
ctx.N = +(process.argv[2] || 6); ctx.Q = +(process.argv[3] || 1);

function test() {
  const out = [], problems = [];
  const bot = { mv: { x: 0, y: 0 }, down: new Set(), pressed: new Set(), released: new Set(), tap: null };
  Input.move = () => bot.mv;
  Input.isDown = (a) => bot.down.has(a);
  Input.stepPressed = (a) => bot.pressed.has(a);
  Input.stepReleased = (a) => bot.released.has(a);
  Input.pressed = (a) => bot.pressed.has(a);
  Ach.unlock = () => false;
  const ACTIONS = ['shoot', 'pass'];
  // one random input step: hold/release buttons, wander the stick, sometimes mash
  const mash = (mode) => {
    bot.pressed.clear(); bot.released.clear();
    if (Math.random() < 0.08) { const a = Math.random() * Math.PI * 2, k = Math.random() < 0.15 ? 0 : 1; bot.mv = { x: Math.cos(a) * k, y: Math.sin(a) * k }; }
    for (const a of ACTIONS) {
      const p = mode === 'mash' ? 0.25 : 0.04;
      if (!bot.down.has(a) && Math.random() < p) { bot.pressed.add(a); bot.down.add(a); }
      else if (bot.down.has(a) && Math.random() < (mode === 'mash' ? 0.4 : 0.12)) { bot.down.delete(a); bot.released.add(a); }
    }
  };
  const finite = (v) => typeof v === 'number' && isFinite(v);
  const check = (m, label, step) => {
    const b = m.ball;
    if (!finite(b.x) || !finite(b.y) || !finite(b.z)) { problems.push(label + ' ball NaN at step ' + step + ' phase ' + m.phase + ' state ' + b.state); return false; }
    for (const p of m.all) {
      if (!finite(p.x) || !finite(p.y) || !finite(p.z)) { problems.push(label + ' player NaN ' + p.name + ' step ' + step); return false; }
      if (p.x < -14 || p.x > 108 || p.y < -10 || p.y > 60) { problems.push(label + ' player far off court ' + p.name + ' ' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + ' phase ' + m.phase); return false; }
    }
    if (b.holder && !m.all.includes(b.holder)) { problems.push(label + ' ball held by player not on court, phase ' + m.phase); return false; }
    return true;
  };
  const L = League.create({ seasonGames: 12, quarterLen: Q }); L.temp = true;
  // ---- full games ----
  for (let g = 0; g < N; g++) {
    const ids = U.shuffle(U.range(30));
    const settings = Object.assign({}, Save.DEFAULTS, { defense: g % 3 === 2 ? 'auto' : 'manual', meter: g % 2 === 0 });
    const m = new Match({ L, homeId: ids[0], awayId: ids[1], userSide: g % 2, quarterLen: Q, difficulty: g % 4, settings });
    let steps = 0, phaseT = 0, lastPhase = '', worst = 0, worstPhase = '';
    const mode = g % 3 === 0 ? 'mash' : 'normal';
    let ok = true;
    while (m.phase !== 'final' && steps < 60 * 60 * 30) {
      mash(mode);
      try { m.update(1 / 60); if (steps % 7 === 0) m.draw(); }
      catch (e) { problems.push('game ' + g + ' crashed at step ' + steps + ' phase ' + m.phase + ': ' + e.stack.split('\n').slice(0, 3).join(' | ')); ok = false; break; }
      steps++;
      if (m.phase === lastPhase && m.phase !== 'live') phaseT += 1 / 60; else { phaseT = 0; lastPhase = m.phase; }
      if (phaseT > worst) { worst = phaseT; worstPhase = m.phase; }
      if (phaseT > 30) { problems.push('game ' + g + ' stuck in ' + m.phase + ' for 30s (ball ' + m.ball.state + ')'); ok = false; break; }
      if (steps % 30 === 0 && !check(m, 'game ' + g, steps)) { ok = false; break; }
    }
    if (ok && m.phase !== 'final') problems.push('game ' + g + ' never finished (' + m.phase + ', clock ' + m.clock.toFixed(1) + ', period ' + m.period + ')');
    out.push('game ' + g + ' (' + mode + ', diff ' + g % 4 + ', ' + settings.defense + '): ' + m.teams[1].t.abbr + ' ' + m.teams[1].score + ' - ' + m.teams[0].score + ' ' + m.teams[0].t.abbr + '  ' + (steps / 3600).toFixed(1) + ' min, longest non-live phase ' + worst.toFixed(1) + 's (' + worstPhase + ')');
  }
  // ---- alley-oop lob while the receiver jumps on his own (used to crash) ----
  try {
    let oops = 0, ends = 0;
    for (let k = 0; k < 20; k++) {
      const ids = U.shuffle(U.range(30));
      const m = new Match({ L, homeId: ids[0], awayId: ids[1], userSide: 0, quarterLen: Q, difficulty: 1, settings: Object.assign({}, Save.DEFAULTS) });
      let n = 0;
      while (!(m.phase === 'live' && m.ball.holder && m.offense === 0) && n++ < 60 * 30) { mash('normal'); m.update(1 / 60); }
      const A = m.ball.holder; if (!A) continue;
      const hoop = MH.attackHoop(m, 0);
      const B = m.teams[0].active.find(p => p !== A);
      B.x = hoop.x - m.teams[0].dir * (2 + (k % 3)); B.y = 25 + (k % 2 ? 1 : -1); B.r.ath = 90; B.vx = B.vy = 0;
      bot.down.clear(); bot.mv = { x: 0, y: 0 };
      m.doPass(A, B, true);
      if (!m.ball.pass || !m.ball.pass.oop) continue;
      oops++;
      let jumped = false;
      for (let i = 0; i < 60 * 3 && m.phase !== 'final'; i++) {
        // already in the air when the auto alley-oop leap would start, still up at the catch
        if (!jumped && m.ball.pass && m.ball.pass.T - m.ball.pass.t < 0.46 + 0.04 * (k % 5) && !B.airborne) { B.startJump(1); jumped = true; }
        m.update(1 / 60);
      }
      ends++;
    }
    out.push('alley-oops with a self-jumping receiver: ' + ends + '/' + oops + ' played out');
  } catch (e) { problems.push('alley-oop self-jump: ' + e.stack.split(String.fromCharCode(10)).slice(0, 3).join(' | ')); }
  // ---- tutorial, contest, clutch screens with random input ----
  const frames = (n, scr) => {
    for (let i = 0; i < n; i++) {
      mash('mash');
      Input.beginFrame(); UI.begin(1 / 60); Input.beginStep();
      Game.screen.update(1 / 60); Game.screen.draw(1 / 60); UI.drawModal(1 / 60); UI.end();
      if (Game.screenName !== scr) return i;
    }
    return n;
  };
  try {
    for (let k = 0; k < 4; k++) { Game.switchTo('tutorial', { back: 'title', start: k }); UI.closeModal(); Screens.tutorial.paused = false; frames(60 * 20, 'tutorial'); }
    out.push('tutorial lessons mashed: ok');
  } catch (e) { problems.push('tutorial: ' + e.stack.split('\n').slice(0, 3).join(' | ')); }
  try {
    Game.switchTo('contest', { mode: 'solo', back: 'title' }); frames(3, 'contest');
    const C = Screens.contest; C.pickShooter(C.pool[0]); frames(3, 'contest'); C.startCount(); frames(60 * 50, 'contest');
    out.push('contest mashed: stage ' + C.stage + ', score ' + C.score);
    if (C.stage !== 'end') problems.push('contest did not reach the end (stage ' + C.stage + ')');
    delete Game.settings.best3pt;
  } catch (e) { problems.push('contest: ' + e.stack.split('\n').slice(0, 3).join(' | ')); }
  try {
    Game.switchTo('clutch', { back: 'title' }); frames(2, 'clutch');
    const K = Screens.clutch;
    for (let i = 0; i < CLUTCH.length; i++) {
      K.start(i); K.intro = false;
      let n = 0;
      // GAME SPEED NORMAL runs at 0.8 and mashing adds fouls and free throws:
      // the 40 s comeback can take ~95 s of frames, so allow 150 s
      while (n++ < 60 * 150 && !K.recorded) frames(1, 'clutch');
      if (!K.recorded) problems.push('clutch ' + CLUTCH[i].id + ' never finished (phase ' + K.m.phase + ')');
    }
    out.push('clutch mashed: ' + CLUTCH.length + ' challenges finished');
    delete Game.settings.clutch;
  } catch (e) { problems.push('clutch: ' + e.stack.split('\n').slice(0, 3).join(' | ')); }
  return out.join('\n') + '\n--- PROBLEMS: ' + problems.length + '\n' + problems.join('\n');
}
console.log(vm.runInContext('(' + test.toString() + ')()', ctx));
