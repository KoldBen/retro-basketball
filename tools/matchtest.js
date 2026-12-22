// Headless real-time match engine test: node tools/matchtest.js [games] [quarterLen]
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');
const noop = () => {};
const ctxStub = new Proxy({}, { get: (t, k) => (k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
const sandbox = {
  console, Math, JSON, Date, setTimeout, clearTimeout, performance: { now: () => Date.now() },
  window: {}, document: { createElement: () => ({ getContext: () => ctxStub, width: 0, height: 0 }) },
};
const ctx = vm.createContext(sandbox);
const files = ['js/core/util.js', 'js/core/save.js', 'js/data/teams.js', 'js/data/names.js', 'js/league/player.js', 'js/league/sim.js',
  'js/league/league.js', 'js/league/career.js', 'js/art/sprites.js', 'js/art/court.js', 'js/match/entities.js', 'js/match/ai.js', 'js/match/match.js'];
vm.runInContext(`
  var Gfx = { makeCanvas: () => [{}, new Proxy({}, { get: () => () => {} })], shake(){}, updateShake(){}, W: 480, H: 270, G: { shakeX: 0, shakeY: 0 }, ctx: null, safe: {x:0,y:0,w:480,h:270} };
  var Font = { draw(){ return 0; }, measure(){ return 0; }, fit(t){ return t; } };
  var Snd = new Proxy({}, { get: () => () => {} });
  var Input = { stepPressed: () => false, stepReleased: () => false, isDown: () => false, pressed: () => false, move: () => ({ x: 0, y: 0 }), pointer: { tap: false }, touchMode: false, device: 'keyboard' };
  var UI = {};
  var Game = { settings: null };
`, ctx);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
ctx.N_GAMES = +(process.argv[2] || 6);
ctx.QLEN = +(process.argv[3] || 3);

function run() {
  Game.settings = Object.assign({}, Save.DEFAULTS);
  Court.build = function () { Court.layout(); };
  const L = League.create({ seasonGames: 12, quarterLen: QLEN });
  const agg = { games: 0, pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0, dunks: 0, ot: 0, steps: 0, poss: 0, homeWins: 0, margin: 0 };
  const phaseTime = {};
  const lines = [];
  const t0 = Date.now();
  const shots = {}, ctxs = {};
  const tov = {};
  for (const fn of ['turnover', 'shotClockViolation', 'offensiveFoul', 'callFoul']) {
    const o = Match.prototype[fn];
    Match.prototype[fn] = function (...a) {
      const k = fn + (fn === 'turnover' ? ':' + a[1] : fn === 'callFoul' ? ':' + a[2] : ''); tov[k] = (tov[k] || 0) + 1;
      if (fn === 'turnover') { const h = a[0]; const kk = 'oob[' + h.state + '/' + h.ai.mode + '/' + (h.x < 0 || h.x > 94 ? 'end' : 'side') + '/pt' + (this.possT < 1 ? '<1' : this.possT < 3 ? '<3' : '3+') + ']'; tov[kk] = (tov[kk] || 0) + 1; }
      return o.apply(this, a);
    };
  }
  const origGive = Ball.prototype.give;
  Ball.prototype.give = function (p) { const st = new Error().stack.split(String.fromCharCode(10))[2].trim().split(" ")[1]; p._gotFrom = st; p._gotT = this.m.time; return origGive.call(this, p); };
  let oobSamples = 0;
  const origTurn = Match.prototype.turnover;
  Match.prototype.turnover = function (h, why) {
    if (oobSamples++ < 6) console.log('OOB sample: x=' + h.x.toFixed(1) + ' y=' + h.y.toFixed(1) + ' vx=' + h.vx.toFixed(1) + ' state=' + h.state + ' got=' + h._gotFrom + ' dt=' + (this.time - h._gotT).toFixed(2) + ' slot=' + h.slot + ' dir=' + this.teams[h.side].dir);
    return origTurn.call(this, h, why);
  };
  const origPass = Match.prototype.gainPossession;
  Match.prototype.gainPossession = function (p) { if (this.ball.stealer && p.side === this.ball.stealer.side) tov.steal = (tov.steal || 0) + 1; if (this.ball.state === 'pass') tov.intercept = (tov.intercept || 0) + 1; return origPass.call(this, p); };
  const orig = Match.prototype.launchShot;
  Match.prototype.launchShot = function (p, kind, chance, pts) {
    const hi = MH.hoopIdx(this, p.side);
    const d = U.dist(p.x, p.y, Court.HOOP_X[hi], 25);
    const assisted = p.passFrom && this.time - p.passTime < 4.5;
    const ctxk = kind + (pts === 3 ? '3' : '') + (this.possT < 4 ? '-trans' : '') + (assisted ? '-ast' : '');
    const k = kind === 'jumper' ? (pts === 3 ? (d > 27 ? '3deep' : '3') : d < 10 ? 'j<10' : 'j10-23') : kind;
    shots[k] = shots[k] || { n: 0, chance: 0, made: 0 };
    shots[k].n++; shots[k].chance += chance;
    ctxs[ctxk] = (ctxs[ctxk] || 0) + 1;
    const r = orig.call(this, p, kind, chance, pts);
    if (this.ball.shot && this.ball.shot.made) shots[k].made++;
    return r;
  };
  for (let g = 0; g < N_GAMES; g++) {
    const ids = U.shuffle(U.range(30));
    const m = new Match({ L, homeId: ids[0], awayId: ids[1], userSide: -1, demo: false, quarterLen: QLEN, difficulty: 1, settings: Game.settings });
    let steps = 0, lastOff = -1, poss = 0;
    const maxSteps = 60 * 60 * 60;
    let lastScore = 0, stuck = 0;
    while (m.phase !== 'final' && steps < maxSteps) {
      m.update(1 / 60);
      steps++;
      phaseTime[m.phase] = (phaseTime[m.phase] || 0) + 1 / 60;
      if (m.offense !== lastOff) { poss++; lastOff = m.offense; }
      if (m.phase === 'break' && m.pt > 0.3) m.startPeriod();
      // stuck detector: same phase with no clock movement for 30s
      const sig = m.clock + m.teams[0].score * 1000 + m.teams[1].score * 100000;
      if (sig === lastScore && m.phase !== 'break') stuck++; else stuck = 0;
      lastScore = sig;
      if (stuck > 60 * 30) { lines.push('STUCK in phase ' + m.phase + ' ball=' + m.ball.state + ' holder=' + (m.ball.holder && m.ball.holder.name + ':' + m.ball.holder.state)); break; }
    }
    const res = m.result;
    if (!res) { lines.push('game ' + g + ' did not finish (phase ' + m.phase + ', period ' + m.period + ')'); continue; }
    agg.games++; agg.steps += steps; agg.poss += poss;
    agg.ot += res.ot;
    if (res.home.score > res.away.score) agg.homeWins++;
    agg.margin += Math.abs(res.home.score - res.away.score);
    for (const side of [res.home, res.away]) {
      agg.pts += side.score;
      for (const pid in side.box) { const b = side.box[pid]; for (const k of ['fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'oreb', 'dreb', 'ast', 'stl', 'blk', 'tov', 'pf', 'dunks']) agg[k] += b[k] || 0; }
      let ptsCheck = 0; for (const pid in side.box) ptsCheck += side.box[pid].pts;
      if (ptsCheck !== side.score) lines.push('POINTS MISMATCH team ' + side.id + ': box ' + ptsCheck + ' vs score ' + side.score);
    }
    lines.push(`game ${g}: ${L.teams[res.away.id].abbr} ${res.away.score} @ ${L.teams[res.home.id].abbr} ${res.home.score}${res.ot ? ' (' + res.ot + 'OT)' : ''}  realtime ${(steps / 60 / 60).toFixed(1)} min, poss changes ${poss}`);
  }
  const tg = agg.games * 2;
  lines.push('---');
  lines.push(`avg per team: PTS ${(agg.pts / tg).toFixed(1)}  FG ${(agg.fgm / agg.fga * 100).toFixed(1)}% (${(agg.fga / tg).toFixed(1)} FGA)  3P ${(agg.tpm / agg.tpa * 100).toFixed(1)}% (${(agg.tpa / tg).toFixed(1)} 3PA)  FT ${(agg.ftm / Math.max(1, agg.fta) * 100).toFixed(1)}% (${(agg.fta / tg).toFixed(1)} FTA)`);
  lines.push(`  REB ${((agg.oreb + agg.dreb) / tg).toFixed(1)} (OREB ${(agg.oreb / tg).toFixed(1)})  AST ${(agg.ast / tg).toFixed(1)}  STL ${(agg.stl / tg).toFixed(1)}  BLK ${(agg.blk / tg).toFixed(1)}  TOV ${(agg.tov / tg).toFixed(1)}  PF ${(agg.pf / tg).toFixed(1)}  DUNKS ${(agg.dunks / tg).toFixed(1)}`);
  lines.push(`  possessions/team ${(agg.poss / tg).toFixed(1)}, home wins ${agg.homeWins}/${agg.games}, avg margin ${(agg.margin / Math.max(1, agg.games)).toFixed(1)}, OT ${agg.ot}`);
  const tot = Object.values(shots).reduce((a, v) => a + v.n, 0);
  lines.push('shots: ' + Object.entries(shots).map(([k, v]) => k + ' ' + (v.n / tot * 100).toFixed(0) + '% of FGA (' + (v.made / v.n * 100).toFixed(0) + '% made, exp ' + (v.chance / v.n * 100).toFixed(0) + '%)').join(', '));
  lines.push('contexts: ' + Object.entries(ctxs).map(([k, v]) => k + ' ' + v).join(', '));
  lines.push('events: ' + Object.entries(tov).map(([k, v]) => k + ' ' + v).join(', '));
  lines.push('phase time (s): ' + Object.entries(phaseTime).map(([k, v]) => k + ' ' + Math.round(v)).join(', ') + '  | wall ' + (Date.now() - t0) + 'ms');
  return lines.join('\n');
}
console.log(vm.runInContext('(' + run.toString() + ')()', ctx));
