// Bot test: plays full games through the real user-control code paths.
// node tools/bottest.js [games] [quarterLen]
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
ctx.N = +(process.argv[2] || 3); ctx.Q = +(process.argv[3] || 2);

function test() {
  const out = [];
  // ---- scripted input ----
  const bot = { mv: { x: 0, y: 0 }, down: new Set(), pressed: new Set(), released: new Set() };
  Input.move = () => bot.mv;
  Input.isDown = (a) => bot.down.has(a);
  Input.stepPressed = (a) => bot.pressed.has(a);
  Input.stepReleased = (a) => bot.released.has(a);
  Input.pressed = (a) => bot.pressed.has(a);
  const press = (a) => { bot.pressed.add(a); bot.down.add(a); };
  const release = (a) => { if (bot.down.has(a)) { bot.down.delete(a); bot.released.add(a); } };
  const L = League.create({ seasonGames: 12, quarterLen: Q }); L.temp = true;
  const tot = { pts: 0, fga: 0, fgm: 0, tpa: 0, tpm: 0, stl: 0, blk: 0, ast: 0, tov: 0, fta: 0, ftm: 0, dunks: 0, wins: 0, perfect: 0, shots: 0 };
  for (let g = 0; g < N; g++) {
    const ids = U.shuffle(U.range(30));
    const m = new Match({ L, homeId: ids[0], awayId: ids[1], userSide: g % 2, quarterLen: Q, difficulty: 1, settings: Object.assign({}, Save.DEFAULTS) });
    let steps = 0, holdShoot = 0, stuck = 0, lastSig = '';
    tot.tovTypes = tot.tovTypes || {};
    const tt = tot.tovTypes;
    for (const fn of ['turnover', 'shotClockViolation', 'offensiveFoul']) {
      const o = m[fn].bind(m);
      m[fn] = (...a) => { const h = fn === 'turnover' ? a[0] : fn === 'offensiveFoul' ? a[0] : m.ball.holder; if (!h || h.side === m.userSide) { const k = fn + (fn === 'turnover' ? ':' + a[1] : ''); tt[k] = (tt[k] || 0) + 1; } return o(...a); };
    }
    const og = m.gainPossession.bind(m);
    m.gainPossession = (p) => { if (p.side !== m.userSide && m.offense === m.userSide) { const k = m.ball.state === 'pass' ? 'intercepted' : m.ball.stealer ? 'stolen' : m.ball.offRim ? 'def rebound' : 'loose ball'; tt[k] = (tt[k] || 0) + 1; } return og(p); };
    const oj = m.doJuke.bind(m); m.doJuke = (p, d) => { if (p === m.user && p.cd.juke <= 0) tot.jukes = (tot.jukes || 0) + 1; return oj(p, d); };
    const osw = m.switchUser.bind(m); m.switchUser = () => { tot.switches = (tot.switches || 0) + 1; return osw(); };
    const ost = m.trySteal.bind(m); m.trySteal = (d) => { if (d === m.user) tot.swipes = (tot.swipes || 0) + 1; return ost(d); };
    const odp = m.doPass.bind(m); m.doPass = (f, t, lob, inb) => { if (f === m.user && lob) tot.lobs = (tot.lobs || 0) + 1; return odp(f, t, lob, inb); };
    let sprintSteps = 0, userSteps = 0;
    const ou = m.update.bind(m); m.update = (dt) => { const r = ou(dt); if (m.user && m.phase === 'live') { userSteps++; if (m.user.sprint) sprintSteps++; } tot.sprintPct = (tot.sprintPct || 0); tot._s = (tot._s || 0) + (m.user && m.user.sprint && m.phase === 'live' ? 1 : 0); tot._u = (tot._u || 0) + (m.user && m.phase === 'live' ? 1 : 0); return r; };
    const origRelease = m.releaseShot.bind(m);
    m.releaseShot = (p) => { if (p === m.user && p.shot && p.shot.user) { tot.shots++; if (p.shot.quick) tot.quick = (tot.quick || 0) + 1; else { const e = Math.abs(p.shot.meter - (p.shot.ideal || 0.7)); if (e <= p.shot.window) tot.perfect++; } } return origRelease(p); };
    while (m.phase !== 'final' && steps < 60 * 60 * 40) {
      bot.pressed.clear(); bot.released.clear();
      const u = m.user;
      bot.mv = { x: 0, y: 0 };
      if (m.phase === 'break' && m.pt > 0.7) press('confirm');
      if (m.phase === 'tipoff' && m.ball.vz < 2) press('shoot');
      if (m.phase === 'ft' && m.ft && m.ft.st === 'aim' && m.ft.shooter.side === m.userSide && Math.abs(m.ft.meter - 0.5) < 0.03) press('shoot');
      if (u && (m.phase === 'live' || m.phase === 'inbound')) {
        const hoop = MH.attackHoop(m, u.side);
        if (u.hasBall) {
          const d = MH.dist(u, hoop);
          if (u.state === 'shoot' && u.shot && !u.shot.released) {
            // hold until near the ideal release, then let go
            if (u.shot.phase === 'rise' && u.shot.meter >= (u.shot.ideal || 0.7) - 0.03 + (Math.random() - 0.5) * 0.12) release('shoot');
          } else if (u.state === 'move' || u.state === 'catch') {
            const dx = hoop.x - u.x, dy = hoop.y - u.y, l = Math.hypot(dx, dy) || 1;
            bot.mv = { x: dx / l, y: dy / l * 0.6 + (Math.sin(steps / 40) * 0.4) };
            const open = AI.nearestOpp(m, u).d;
            const mate = m.pickPassTarget(u, 0, 0);
            if (m.shotClock < 5 || (d < 23 && open > 5 && Math.random() < 0.05) || d < 6) { press('shoot'); if (Math.random() < 0.3) release('shoot'); }
            else if (open < 3 && mate && AI.passSafety(m, u, mate) > 0.6 && Math.random() < 0.06) { bot.mv = { x: 0, y: 0 }; press('pass'); }
          }
        } else if (m.offense !== m.userSide) {
          // defense: chase the ball handler, swipe and contest
          const h = m.ball.holder;
          if (h) {
            const dx = h.x - u.x, dy = h.y - u.y, l = Math.hypot(dx, dy) || 1;
            if (l > 2.5) bot.mv = { x: dx / l, y: dy / l };
            if (l < 3 && Math.random() < 0.03) press('pass');
            else if (l > 12 && Math.random() < 0.004) press('pass');
            if (h.state === 'shoot' && h.shot && h.shot.phase === 'rise' && l < 5) press('shoot');
          } else {
            const b = m.ball, dx = b.x - u.x, dy = b.y - u.y, l = Math.hypot(dx, dy) || 1;
            bot.mv = { x: dx / l, y: dy / l };
          }
        } else {
          const b = m.ball, dx = b.x - u.x, dy = b.y - u.y, l = Math.hypot(dx, dy) || 1;
          if (l > 1) bot.mv = { x: dx / l, y: dy / l };
        }
      }
      m.update(1 / 60);
      steps++;
      const sig = m.phase + m.clock.toFixed(1) + m.teams[0].score + '-' + m.teams[1].score + m.ball.state;
      if (sig === lastSig && m.phase !== 'break') stuck++; else stuck = 0;
      lastSig = sig;
      if (stuck > 60 * 20) { out.push('STUCK game ' + g + ': phase ' + m.phase + ' ball ' + m.ball.state + ' user ' + (u && u.state)); break; }
    }
    if (!m.result) { out.push('game ' + g + ' did not finish (phase ' + m.phase + ')'); continue; }
    const us = m.teams[m.userSide], them = m.teams[1 - m.userSide];
    if (us.score > them.score) tot.wins++;
    for (const p of us.roster) { const b = m.box[p.id]; for (const k of ['pts', 'fga', 'fgm', 'tpa', 'tpm', 'stl', 'blk', 'ast', 'tov', 'fta', 'ftm', 'dunks']) tot[k] += b[k] || 0; }
    out.push(`game ${g}: BOT(${us.t.abbr}) ${us.score} - ${them.score} ${them.t.abbr}  (${(steps / 3600).toFixed(1)} min)`);
  }
  out.push('possession losses: ' + JSON.stringify(tot.tovTypes));
  out.push(`controls: quick shots ${tot.quick || 0}/${tot.shots}, auto crossovers ${tot.jukes || 0}, alley-oop lobs ${tot.lobs || 0}, steal swipes ${tot.swipes || 0}, switches ${tot.switches || 0}, sprinting ${((tot._s || 0) / Math.max(1, tot._u) * 100).toFixed(0)}% of live time`);
  out.push(`bot totals over ${N}: wins ${tot.wins}, pts/g ${(tot.pts / N).toFixed(1)}, FG ${tot.fgm}/${tot.fga}, 3P ${tot.tpm}/${tot.tpa}, FT ${tot.ftm}/${tot.fta}, AST ${tot.ast}, STL ${tot.stl}, BLK ${tot.blk}, TOV ${tot.tov}, DUNKS ${tot.dunks}, perfect releases ${tot.perfect}/${tot.shots}`);
  return out.join('\n');
}
try { console.log(vm.runInContext('(' + test.toString() + ')()', ctx)); }
catch (e) { console.log('ERROR', e.stack); }
