// Career fuzz: boots the whole game and presses random buttons on every screen
// (plus random keys), season after season, to find crashes in rarely used flows.
//   node tools/careerfuzz.js [frames] [seed]
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"?]+)[^"]*"><\/script>/g)].map(m => m[1]);

// small seeded random so a failing run can be repeated
let seed = +(process.argv[3] || Date.now() % 100000);
const seed0 = seed;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

function makeCtx() {
  const t = { getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }), putImageData() {}, measureText: () => ({ width: 10 }), createPeriodicWave() { return {}; } };
  return new Proxy(t, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
}
function makeEl(tag) {
  return { tagName: tag, width: 300, height: 150, getContext: () => makeCtx(), addEventListener() {}, removeEventListener() {}, setPointerCapture() {}, style: {}, click() {}, remove() {}, setAttribute() {}, files: [] };
}
const store = {};
const listeners = {};
const sandbox = {
  console: { log() {}, warn() {}, error() {} }, Math, JSON, Date, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  performance: { now: () => Date.now() }, requestAnimationFrame: () => 0, navigator: { getGamepads: () => [] },
  location: { search: '' }, URLSearchParams,
  Blob: function () {}, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, FileReader: function () { this.readAsText = () => {}; },
  document: {
    getElementById: (id) => id === 'screen' ? sandbox.__screen : { remove() {}, value: '', style: {}, focus() {}, blur() {}, setSelectionRange() {}, maxLength: 18 },
    createElement: (tag) => makeEl(tag), body: { appendChild() {}, removeChild() {} },
    addEventListener() {}, hidden: false, activeElement: null,
  },
};
sandbox.__screen = makeEl('canvas');
sandbox.window = {
  devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720,
  addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); }, removeEventListener() {},
  localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
};
// make the game's own randomness repeatable too
sandbox.Math = Object.create(Math); sandbox.Math.random = rnd;
const ctx = vm.createContext(sandbox);
for (const f of scripts) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
ctx.__key = (type, code) => (listeners[type] || []).forEach(f => f({ code, key: code, preventDefault() {}, repeat: false }));
ctx.__rnd = rnd;
ctx.FRAMES = +(process.argv[2] || 40000);
ctx.TOUCH = process.argv[4] === 'touch';   // play as if on a phone: touch HUD and touch wording

function test() {
  const errors = new Map(), screens = {}, clicked = new Set();
  let lastClick = '-', seasons = 0, games = 0, matchFrames = 0;
  const startYear = 2026;
  const frame = () => {
    Input.beginFrame(); UI.begin(1 / 60); Input.beginStep();
    if (Game.screen.update) Game.screen.update(1 / 60);
    Game.screen.draw(1 / 60); UI.drawModal(1 / 60); UI.drawToasts(1 / 60); UI.end();
    // finish screen fades like the real loop does
    const f = Game.fade;
    if (f.dir === 1) { Game.switchTo(f.next, f.params); f.dir = 0; f.a = 0; }
  };
  const keys = ['Escape', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  const gameKeys = ['Space', 'KeyE', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];
  const held = new Set();
  Game.go('title');
  frame();
  let sameFor = 0, lastName = '', sinceHome = 0;
  for (let i = 0; i < FRAMES; i++) {
    const name = Game.screenName;
    screens[name] = (screens[name] || 0) + 1;
    // don't spend the whole run inside one mode: after ~70s on one screen, head home
    if (name === lastName) sameFor++; else { sameFor = 0; lastName = name; }
    // ...or bouncing between a couple of screens without ever getting back to the hub
    if (name === 'hub' || name === 'title' || name === 'awards' || name === 'progress' || name === 'resign' || name === 'draft') sinceHome = 0; else sinceHome++;
    if (sameFor > 4200 || sinceHome > 9000) {
      sameFor = 0; sinceHome = 0;
      for (const k of held) __key('keyup', k);
      held.clear();
      UI.closeModal();
      Game.switchTo(Game.league && !Game.league.temp ? Game.home() : 'title', {});
    }
    try {
      if (name === 'match' || name === 'tutorial' || (name === 'contest' && Screens.contest.stage === 'play') || (name === 'clutch' && Screens.clutch.stage === 'play')) {
        matchFrames++;
        // play: random held game keys; now and then open the pause menu to click around
        if (__rnd() < 0.08) { const k = gameKeys[Math.floor(__rnd() * gameKeys.length)]; if (held.has(k)) { __key('keyup', k); held.delete(k); } else { __key('keydown', k); held.add(k); } }
        const paused = Game.screen.paused || UI.modalOpen;
        if (!paused && __rnd() < 0.002) { __key('keydown', 'Escape'); frame(); __key('keyup', 'Escape'); }
        if (paused && __rnd() < 0.1) clickRandom();
        // result cards (final score, contest results, clutch stars) have buttons while play is over
        else if (!paused && __rnd() < 0.03 && UI.widgets.some(w => w.interactive)) clickRandom();
      } else if (__rnd() < 0.12) {
        if (__rnd() < 0.12) { const k = keys[Math.floor(__rnd() * keys.length)]; __key('keydown', k); frame(); __key('keyup', k); }
        else clickRandom();
      }
      frame();
      if (TOUCH) Input.device = 'touch';
    } catch (e) {
      const msg = (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : String(e));
      const k = name + ': ' + msg;
      if (!errors.has(k)) errors.set(k, { n: 0, last: lastClick });
      errors.get(k).n++;
      // recover: back to a sane screen
      try { UI.closeModal(); Game.fade.dir = 0; Game.fade.a = 0; Game.switchTo(Game.league ? Game.home() : 'title', {}); } catch (e2) { Game.switchTo('title', {}); }
    }
    if (Game.league && !Game.league.temp && i % 600 === 0) {
      const bad = integrity(Game.league);
      for (const b of bad) {
        const k = 'DATA ' + b;
        if (!errors.has(k)) errors.set(k, { n: 0, last: lastClick });
        errors.get(k).n++;
      }
    }
    if (Game.league && !Game.league.temp) {
      seasons = Math.max(seasons, Game.league.year - startYear);
      games = Math.max(games, Game.league.day || 0);
      // keep matches short so careers move along
      Game.league.settings.quarterLen = 1;
    }
  }
  // league data that must always hold, whatever buttons were pressed
  function integrity(L) {
    const out = [];
    const num = (v) => typeof v === 'number' && isFinite(v);
    const where = new Map();
    for (const t of L.teams) {
      if (!num(t.w) || !num(t.l)) out.push(t.abbr + ' record not a number');
      if (t.lineup.length > League.ROSTER_MAX + 2) out.push(t.abbr + ' roster too big (' + t.lineup.length + ')');
      // rosters refill in free agency, so the minimum only holds during the season
      if (L.phase !== 'offseason' && t.lineup.length < 8) out.push(t.abbr + ' roster too small (' + t.lineup.length + ') in ' + L.phase);
      for (const id of t.lineup) {
        const p = L.players[id];
        if (!p) { out.push(t.abbr + ' lineup has a missing player'); continue; }
        if (p.teamId !== t.id) out.push(t.abbr + ' lineup player ' + p.last + ' thinks he plays for ' + p.teamId);
        if (where.has(id)) out.push(p.last + ' on two rosters'); where.set(id, t.abbr);
      }
      if (!num(League.payroll(L, t))) out.push(t.abbr + ' payroll not a number');
    }
    for (const id of L.freeAgents) {
      const p = L.players[id];
      if (!p) { out.push('free agent list has a missing player'); continue; }
      if (where.has(id)) out.push(p.last + ' is a free agent and on ' + where.get(id));
      if (p.teamId !== -1) out.push('free agent ' + p.last + ' has team ' + p.teamId);
    }
    if (new Set(L.freeAgents).size !== L.freeAgents.length) out.push('free agent listed twice');
    for (const id in L.players) {
      const p = L.players[id];
      if (!num(p.ovr) || !num(p.contract.salary) || !num(p.contract.years)) out.push('player ' + p.last + ' has a broken number');
      for (const k in p.r) if (!num(p.r[k])) { out.push('player ' + p.last + ' rating ' + k + ' broken'); break; }
      if (p.teamId >= 0 && !where.has(+id)) out.push(p.last + ' has team ' + p.teamId + ' but is on no roster');
    }
    if (!num(L.user.cc) || L.user.cc < 0) out.push('coach credits ' + L.user.cc);
    return out;
  }
  function clickRandom() {
    const ws = UI.widgets.filter(w => w.interactive);
    if (!ws.length) return;
    // half the time pick a button that moves the career forward, so seasons roll over
    const fwd = ws.filter(w => /sim|cont|next|start|done|play|tip|final|draft|accept|resign|keep|ok|modal|season|fa_|aw_|pr_|dr_|go/i.test(w.id));
    const pool = fwd.length && __rnd() < 0.5 ? fwd : ws;
    const w = pool[Math.floor(__rnd() * pool.length)];
    UI.focusId = w.id;
    Input.device = 'keyboard';
    lastClick = Game.screenName + ':' + w.id;
    clicked.add(lastClick);
    __key('keydown', 'Enter'); frame(); __key('keyup', 'Enter');
  }
  const out = [];
  out.push((TOUCH ? '[touch] ' : '') + 'frames ' + FRAMES + ', match frames ' + matchFrames + ', seasons advanced ' + seasons + ', distinct buttons pressed ' + clicked.size);
  out.push('screens: ' + Object.entries(screens).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', '));
  out.push('--- ERRORS: ' + errors.size);
  for (const [k, v] of errors) out.push(k + '  [x' + v.n + ', after ' + v.last + ']');
  return out.join('\n');
}
console.log('seed ' + seed0);
console.log(vm.runInContext('(' + test.toString() + ')()', ctx));
