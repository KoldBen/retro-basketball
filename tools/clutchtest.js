// Clutch challenge test: the game bot plays every challenge.
// node tools/clutchtest.js [attemptsPerChallenge]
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
ctx.N = +(process.argv[2] || 4);

function test() {
  const out = [];
  const bot = { mv: { x: 0, y: 0 }, down: new Set(), pressed: new Set(), released: new Set() };
  Input.move = () => bot.mv;
  Input.isDown = (a) => bot.down.has(a);
  Input.stepPressed = (a) => bot.pressed.has(a);
  Input.stepReleased = (a) => bot.released.has(a);
  Input.pressed = (a) => bot.pressed.has(a);
  const press = (a) => { bot.pressed.add(a); bot.down.add(a); };
  const release = (a) => { if (bot.down.has(a)) { bot.down.delete(a); bot.released.add(a); } };
  Ach.unlock = () => false;
  Game.switchTo('clutch', { back: 'title' });
  const C = Screens.clutch;
  out.push('teams: ' + C.L.teams[C.uid].abbr + ' vs ' + C.L.teams[C.oid].abbr + ' (career ' + C.career + ')');
  let allStars = 0;
  for (let i = 0; i < CLUTCH.length; i++) {
    const c = CLUTCH[i];
    const dist = [0, 0, 0, 0]; let stuck = 0, margins = [];
    for (let a = 0; a < N; a++) {
      C.start(i);
      C.intro = false;
      const m = C.m;
      let steps = 0;
      while (m.phase !== 'final' && steps < 60 * 120) {
        bot.pressed.clear(); bot.released.clear();
        bot.mv = { x: 0, y: 0 };
        const u = m.user;
        if (m.phase === 'ft' && m.ft && m.ft.st === 'aim' && m.ft.shooter.side === m.userSide && Math.abs(m.ft.meter - 0.5) < 0.03) press('shoot');
        if (u && (m.phase === 'live' || m.phase === 'inbound')) {
          const hoop = MH.attackHoop(m, u.side);
          if (u.hasBall) {
            const d = MH.dist(u, hoop);
            if (u.state === 'shoot' && u.shot && !u.shot.released) {
              if (u.shot.phase === 'rise' && u.shot.meter >= (u.shot.ideal || 0.7) - 0.03 + (Math.random() - 0.5) * 0.12) release('shoot');
            } else if (u.state === 'move' || u.state === 'catch') {
              const dx = hoop.x - u.x, dy = hoop.y - u.y, l = Math.hypot(dx, dy) || 1;
              bot.mv = { x: dx / l, y: dy / l * 0.6 + (Math.sin(steps / 40) * 0.4) };
              const open = AI.nearestOpp(m, u).d;
              const lead = m.teams[0].score - m.teams[1].score;
              const needThree = lead === -3 && m.clock < 9;
              // protect a late lead: dribble away from pressure instead of shooting
              if (lead > 0 && m.clock < m.shotClock) {
                // keep the ball near midcourt, away from the lines and the nearest defender
                const nd = AI.nearestOpp(m, u);
                let tx = 47 - m.teams[u.side].dir * 4 - u.x, ty = 25 - u.y;
                if (nd.p && nd.d < 6) { tx += (u.x - nd.p.x) * 0.6; ty += (u.y - nd.p.y) * 0.6; }
                const tl = Math.hypot(tx, ty);
                bot.mv = tl > 2 ? { x: tx / tl * 0.6, y: ty / tl * 0.6 } : { x: 0, y: 0 };
              }
              else if (needThree && Court.isThree(u.x, u.y, MH.hoopIdx(m, u.side)) && (open > 4 || m.clock < 2.5)) press('shoot');
              else if (needThree && d < 24) bot.mv = { x: -dx / l, y: 0 };
              else if (m.clock < 2.5 || m.shotClock < 3 || (d < 23 && open > 5 && Math.random() < 0.05) || d < 6) press('shoot');
            }
          } else if (m.offense !== m.userSide) {
            const h = m.ball.holder;
            if (h) {
              const dx = h.x - u.x, dy = h.y - u.y, l = Math.hypot(dx, dy) || 1;
              if (l > 2.5) bot.mv = { x: dx / l, y: dy / l };
              if (l < 3 && Math.random() < 0.05) press('pass');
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
        C.update(1 / 60);
        steps++;
      }
      if (m.phase !== 'final') { stuck++; continue; }
      const r = C.recorded;
      dist[r.stars]++; margins.push(r.margin);
      allStars = Math.max(allStars, 0);
    }
    out.push(`${(i + 1 + '. ' + c.title).padEnd(20)} stars 0/1/2/3: ${dist.join('/')}  margins ${margins.join(',')}${stuck ? '  STUCK ' + stuck : ''}`);
  }
  return out.join('\n');
}
try { console.log(vm.runInContext('(' + test.toString() + ')()', ctx)); }
catch (e) { console.log('ERROR', e.stack); }
