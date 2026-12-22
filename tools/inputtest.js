// Input timing test: replays the real main loop (frames drawn at the display's
// refresh rate, game steps at a fixed 60 per second) with real key events, and
// checks that single presses do exactly one thing at 60, 120, 144 and 240 Hz:
// ESC pauses, ESC resumes, SHOOT leaves a quarter break, and the key that
// resumes play doesn't also make your player jump.
//   node tools/inputtest.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"?]+)[^"]*"><\/script>/g)].map(m => m[1]);
function makeCtx() {
  const t = { getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }), putImageData() {}, measureText: () => ({ width: 10 }) };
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

function test(hz) {
  const out = [], bad = [];
  const L = League.create({ seasonGames: 12, quarterLen: 1 }); L.temp = true;
  Ach.unlock = () => false;
  Game.settings = Object.assign({}, Save.DEFAULTS, { hints: false });
  Game.switchTo('match', { L, homeId: 1, awayId: 2, userSide: 0, quarterLen: 1, difficulty: 1, quick: true });
  const S = Screens.match, m = S.m, STEP = 1 / 60, dt = 1 / hz;
  let acc = 0;
  const frame = () => {
    acc += dt; Input.beginFrame(); UI.begin(dt);
    let steps = 0;
    while (acc >= STEP - 1e-9 && steps < 5) { Input.beginStep(); Game.screen.update(STEP); acc -= STEP; steps++; }
    Game.screen.draw(dt); UI.drawModal(dt); UI.end();
  };
  const tap = (code, holdFrames = 2) => { __key('keydown', code); for (let i = 0; i < holdFrames; i++) frame(); __key('keyup', code); };
  const run = (sec) => { for (let i = 0; i < Math.round(sec * hz); i++) frame(); };
  run(4);
  // ESC pauses and ESC resumes, whatever frame the key lands on
  let pauseOk = 0, resumeOk = 0;
  for (let phase = 0; phase < 6; phase++) {
    for (let i = 0; i < phase; i++) frame();
    tap('Escape'); run(0.15);
    if (S.paused) pauseOk++;
    tap('Escape'); run(0.15);
    if (!S.paused) resumeOk++;
    if (S.paused) S.resume();
    run(0.2);
  }
  out.push('pause ' + pauseOk + '/6, resume ' + resumeOk + '/6');
  if (pauseOk < 6 || resumeOk < 6) bad.push(hz + 'Hz: ESC pause ' + pauseOk + '/6, resume ' + resumeOk + '/6');
  // the SPACE that resumes play from the pause menu must not also act in the game
  // (it doubles as SHOOT): no jump or shot starts on the steps right after
  let leaks = 0;
  for (let phase = 0; phase < 6; phase++) {
    for (let i = 0; i < phase; i++) frame();
    S.pause(); run(0.1);
    UI.focusId = 'pm_resume';
    const u0 = m.user;
    __key('keydown', 'Space'); frame(); __key('keyup', 'Space');
    let jumped = false;
    for (let i = 0; i < Math.round(0.25 * hz); i++) { frame(); const u = m.user; if (u && u === u0 && (u.state === 'jump' || u.state === 'shoot' || u.state === 'drive')) jumped = true; }
    if (S.paused) S.resume();
    if (jumped) leaks++;
    run(0.4);
  }
  out.push('resume press leaked into play ' + leaks + '/6');
  if (leaks) bad.push(hz + 'Hz: the key that resumed play also made the player act (' + leaks + '/6)');
  // quarter break: one SHOOT press continues
  let guard = 0;
  while (m.phase !== 'break' && guard++ < 60 * 60 * 5) { Input.beginStep(); m.update(STEP); }
  if (m.phase !== 'break') bad.push(hz + 'Hz: never reached a quarter break');
  else {
    run(0.8);
    let cont = 0;
    for (let phase = 0; phase < 1; phase++) {
      tap('Space'); run(0.3);
      if (m.phase !== 'break') cont++;
    }
    out.push('break continue ' + (cont ? 'ok' : 'MISSED'));
    if (!cont) bad.push(hz + 'Hz: SHOOT did not leave the quarter break');
  }
  // the default keys: E passes, a quick SPACE tap shoots
  {
    Game.switchTo('match', { L, homeId: 3, awayId: 4, userSide: 0, quarterLen: 1, difficulty: 1, quick: true });
    const mm = Screens.match.m;
    const ready = () => mm.phase === 'live' && mm.user && mm.user.hasBall && mm.offense === 0 && mm.user.state === 'move';
    const waitReady = () => { let g = 0; while (!ready() && g++ < hz * 40) frame(); return ready(); };
    let passOk = false, shotOk = false;
    // a short pass can already be caught (and control follows the ball), so compare with who had it
    if (waitReady()) { const had = mm.user; tap('KeyE'); run(0.1); passOk = mm.ball.state === 'pass' || (mm.ball.holder && mm.ball.holder !== had); }
    let released = false;
    const orl = mm.releaseShot.bind(mm); mm.releaseShot = (pl) => { if (pl.side === 0) released = true; return orl(pl); };
    if (waitReady()) { tap('Space', 1); run(1.2); shotOk = released; }
    out.push('E pass ' + (passOk ? 'ok' : 'NO') + ', SPACE shot ' + (shotOk ? 'ok' : 'NO'));
    if (!passOk) bad.push(hz + 'Hz: E did not pass');
    if (!shotOk) bad.push(hz + 'Hz: a SPACE tap did not shoot');
  }
  // SPACE pressed right as the 3-point results appear must not restart the round
  {
    Game.switchTo('contest', { mode: 'solo', back: 'title' });
    const C = Screens.contest; C.pickShooter(C.pool[0]); C.startCount(); run(4);
    C.clock = 0.02; let g = 0; while (C.stage !== 'end' && g++ < hz * 10) frame();
    tap('Space'); run(0.2);
    const kept = C.stage === 'end';
    run(1); tap('Space'); run(0.3);
    const thenWorks = C.stage !== 'end';
    out.push('results ignore a stray SPACE ' + (kept ? 'ok' : 'NO') + ', then SPACE works ' + (thenWorks ? 'ok' : 'NO'));
    if (!kept) bad.push(hz + 'Hz: SPACE right at the 3-point results restarted the round');
    if (!thenWorks) bad.push(hz + 'Hz: SPACE on the 3-point results did nothing after the pause');
  }
  // the other modes with their own pause menus: tutorial, 3-point contest, clutch
  const modes = [
    ['tutorial', () => { Game.switchTo('tutorial', { back: 'title', start: 1 }); UI.closeModal(); Screens.tutorial.paused = false; }, () => Screens.tutorial.paused],
    ['contest', () => { Game.switchTo('contest', { mode: 'solo', back: 'title' }); const C = Screens.contest; C.pickShooter(C.pool[0]); C.startCount(); }, () => Screens.contest.paused],
    ['clutch', () => { Game.switchTo('clutch', { back: 'title' }); Screens.clutch.start(0); Screens.clutch.intro = false; }, () => Screens.clutch.paused],
  ];
  for (const [label, start, isPaused] of modes) {
    start(); run(1.2);
    let p = 0, r = 0;
    for (let phase = 0; phase < 4; phase++) {
      for (let i = 0; i < phase; i++) frame();
      tap('Escape'); run(0.15); if (isPaused()) p++;
      tap('Escape'); run(0.15); if (!isPaused()) r++;
      if (isPaused()) { Game.screen.paused = false; Input.clearAll(); }
      run(0.1);
    }
    out.push(label + ' pause ' + p + '/4 resume ' + r + '/4');
    if (p < 4 || r < 4) bad.push(hz + 'Hz ' + label + ': ESC pause ' + p + '/4, resume ' + r + '/4');
  }
  delete Game.settings.best3pt; delete Game.settings.clutch;
  return { out: out.join(', '), bad };
}

let failures = [];
for (const hz of [60, 120, 144, 240]) {
  ctx.__hz = hz;
  const r = vm.runInContext('(' + test.toString() + ')(__hz)', ctx);
  console.log((hz + 'Hz').padEnd(7) + r.out);
  failures = failures.concat(r.bad);
}
console.log('--- PROBLEMS: ' + failures.length + (failures.length ? '\n' + failures.join('\n') : ''));
