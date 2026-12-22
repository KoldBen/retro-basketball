// 3-point contest test: a bot shoots full rounds through the real controls.
// node tools/contesttest.js [roundsPerSkill]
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
ctx.N = +(process.argv[2] || 6); ctx.ctx_mid = process.argv[3] === 'mid';

function test() {
  const out = [];
  const bot = { down: new Set(), pressed: new Set() };
  Input.isDown = (a) => bot.down.has(a);
  Input.stepPressed = (a) => bot.pressed.has(a);
  Input.pressed = (a) => bot.pressed.has(a);
  Ach.unlock = () => false;
  const skills = { perfect: () => U.rand(-0.02, 0.02), good: () => U.rand(-0.07, 0.07), average: () => U.rand(-0.14, 0.14), sloppy: () => U.rand(-0.28, 0.2) };
  for (const [name, err] of Object.entries(skills)) {
    const tot = { score: 0, att: 0, makes: 0, left: 0, finished: 0, perfect: 0, min: 99, max: 0, stuck: 0 };
    for (let r = 0; r < N; r++) {
      Game.switchTo('contest', { mode: 'solo', back: 'title' });
      const C = Screens.contest;
      C.useLeague(true); if (ctx_mid) C.pool = Object.values(C.srcL.players).filter(p => p.teamId >= 0);
      C.pickShooter(ctx_mid ? C.pool.slice().sort((a, b) => Math.abs(a.r.thr - 80) - Math.abs(b.r.thr - 80))[0] : C.pool[r % 6]);
      C.moneyRack = 4;
      C.startCount();
      let target = null, react = 0, steps = 0;
      while (C.stage !== 'end' && steps < 60 * 90) {
        bot.pressed.clear();
        const u = C.m.user;
        if (C.stage === 'play') {
          if (u.hasBall && (u.state === 'move' || u.state === 'catch') && !u.airborne) {
            react += 1 / 60;
            if (react > 0.18 && !bot.down.has('shoot')) { bot.pressed.add('shoot'); bot.down.add('shoot'); target = null; react = 0; }
          } else if (u.state === 'shoot' && u.shot && !u.shot.released) {
            // keep holding through the gather, let go near the top of the jump
            if (u.shot.phase === 'rise') {
              if (target == null) target = (u.shot.ideal || 0.7) + err();
              if (u.shot.meter + 0.03 >= target) bot.down.delete('shoot');
            }
          } else { bot.down.delete('shoot'); react = 0; }
        }
        C.update(1 / 60);
        steps++;
      }
      if (C.stage !== 'end') { tot.stuck++; continue; }
      const res = C.result;
      tot.score += res.score; tot.att += res.att; tot.makes += res.makes; tot.perfect += res.perfects;
      tot.min = Math.min(tot.min, res.score); tot.max = Math.max(tot.max, res.score);
      if (C.allShot) { tot.finished++; tot.left += C.clock; }
    }
    const n = N - tot.stuck;
    out.push(`${name.padEnd(8)} avg ${(tot.score / n).toFixed(1)} (${tot.min}-${tot.max})  shots ${(tot.att / n).toFixed(1)}/25  FG ${(tot.makes / Math.max(1, tot.att) * 100).toFixed(0)}%  perfect ${(tot.perfect / n).toFixed(1)}  finished ${tot.finished}/${n}${tot.finished ? ' with ' + (tot.left / tot.finished).toFixed(1) + 's left' : ''}${tot.stuck ? '  STUCK ' + tot.stuck : ''}`);
  }
  // computer shooters
  const L = League.create({ seasonGames: 12, quarterLen: 3 });
  const line = [];
  for (const thr of [70, 80, 88, 95, 99]) {
    let s = 0; const n = 400;
    for (let i = 0; i < n; i++) s += Contest.simRound({ r: { thr } });
    line.push(thr + ':' + (s / n).toFixed(1));
  }
  out.push('AI round averages by 3PT rating: ' + line.join('  '));
  const field = Contest.pickField(L).map(id => L.players[id].r.thr);
  out.push('sample field 3PT ratings: ' + field.join(','));
  return out.join('\n');
}
try { console.log(vm.runInContext('(' + test.toString() + ')()', ctx)); }
catch (e) { console.log('ERROR', e.stack); }
