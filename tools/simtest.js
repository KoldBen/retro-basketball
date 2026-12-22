// Headless league/season test: node tools/simtest.js [seasonGames]
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');
const ctx = vm.createContext({ console, Math, JSON, Date, setTimeout, clearTimeout });
const files = ['js/core/util.js', 'js/data/teams.js', 'js/data/names.js', 'js/league/player.js', 'js/league/sim.js', 'js/league/league.js', 'js/league/career.js'];
for (const f of files) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
ctx.SEASON_GAMES = +(process.argv[2] || 20);

function test() {
  const lines = [];
  const L = League.create({ seasonGames: SEASON_GAMES, quarterLen: 3, difficulty: 1, playoffTeams: 8, seriesLen: 3 });
  Career.init(L, { teamId: 20, coach: 'TEST' });
  const t0 = Date.now();
  let games = 0, pts = 0, fgm = 0, fga = 0, tpm = 0, tpa = 0, ftm = 0, fta = 0, tov = 0, reb = 0, ast = 0, stl = 0, blk = 0, ot = 0, nan = 0;
  while (L.phase === 'regular') {
    const day = L.schedule[L.day];
    League.playDay(L, null);
    for (const g of day) { games++; pts += g.hs + g.as; if (g.ot) ot++; if (isNaN(g.hs) || isNaN(g.as)) nan++; }
  }
  for (const pid in L.players) { const s = L.players[pid].stats; fgm += s.fgm; fga += s.fga; tpm += s.tpm; tpa += s.tpa; ftm += s.ftm; fta += s.fta; tov += s.tov; reb += s.oreb + s.dreb; ast += s.ast; stl += s.stl; blk += s.blk; }
  const tg = games * 2;
  lines.push('regular season games: ' + games + ' in ' + (Date.now() - t0) + 'ms, NaN: ' + nan + ', OT games: ' + ot);
  lines.push('per team per game: PTS ' + (pts / tg).toFixed(1) + ' FG% ' + (fgm / fga * 100).toFixed(1) + ' 3P% ' + (tpm / tpa * 100).toFixed(1) + ' 3PA ' + (tpa / tg).toFixed(1) + ' FGA ' + (fga / tg).toFixed(1) + ' FTA ' + (fta / tg).toFixed(1) + ' FT% ' + (ftm / fta * 100).toFixed(1));
  lines.push('  TOV ' + (tov / tg).toFixed(1) + ' REB ' + (reb / tg).toFixed(1) + ' AST ' + (ast / tg).toFixed(1) + ' STL ' + (stl / tg).toFixed(1) + ' BLK ' + (blk / tg).toFixed(1));
  const st = League.standings(L);
  lines.push('top: ' + st.slice(0, 6).map(t => t.abbr + ' ' + t.w + '-' + t.l + ' (t' + t.tier + ', ' + League.teamOvr(L, t) + ')').join(', '));
  lines.push('bottom: ' + st.slice(-4).map(t => t.abbr + ' ' + t.w + '-' + t.l + ' (t' + t.tier + ', ' + League.teamOvr(L, t) + ')').join(', '));
  const ps = Object.values(L.players).filter(p => p.stats.gp > 0);
  const lead = (k, n = 5) => ps.slice().sort((a, b) => b.stats[k] / b.stats.gp - a.stats[k] / a.stats.gp).slice(0, n).map(p => p.last + ' ' + (p.stats[k] / p.stats.gp).toFixed(1) + ' (' + p.pos + ' ' + p.ovr + ')').join(', ');
  lines.push('PPG: ' + lead('pts'));
  lines.push('AST: ' + lead('ast'));
  lines.push('BLK: ' + lead('blk'));
  lines.push('MIN: ' + lead('min'));
  let days = 0;
  while (L.phase === 'playoffs' && days < 200) { League.playoffDay(L, null); days++; }
  const ch = L.history.champions[0];
  lines.push('playoff days: ' + days + ', champion: ' + (ch && ch.team) + ' over ' + (ch && ch.runnerUp) + ' FMVP ' + (ch && ch.fmvp));
  const A = L.history.awards[0];
  lines.push('MVP ' + (A.mvp && (A.mvp.name + ' ' + A.mvp.team + ' ' + A.mvp.line)) + ' | ROY ' + (A.roy && A.roy.name) + ' | DPOY ' + (A.dpoy && A.dpoy.name) + ' | 6MOY ' + (A.smoy && A.smoy.name) + ' | MIP ' + (A.mip && A.mip.name));
  lines.push('user review: ' + JSON.stringify(L.user.lastReview) + ' fired=' + L.user.fired + ' cc=' + L.user.cc);
  const dev = League.offseasonDevelop(L);
  lines.push('retired: ' + dev.retired.length + ', user dev deltas: ' + dev.report.map(r => (r.after - r.before)).join(','));
  const exp = League.processContracts(L);
  lines.push('user expiring: ' + exp.length + ' FA pool: ' + L.freeAgents.length);
  League.finishResign(L);
  League.draftAdvance(L, false);
  const first = L.players[L.draft.picks[0].pid];
  lines.push('draft picks made: ' + L.draft.picks.length + ' #1: ' + first.last + ' ovr ' + first.ovr + ' pot ' + first.pot + ' by ' + L.teams[L.draft.picks[0].team].abbr);
  League.finishDraft(L);
  League.startNewSeason(L);
  const sizes = L.teams.map(t => t.lineup.length);
  lines.push('new season ' + L.year + ' roster sizes ' + Math.min(...sizes) + '-' + Math.max(...sizes) + ' schedule days ' + L.schedule.length + ' FA ' + L.freeAgents.length);
  const pays = L.teams.map(t => League.payroll(L, t));
  lines.push('payroll min ' + Math.min(...pays) + ' max ' + Math.max(...pays));
  while (L.phase === 'regular') League.playDay(L, null);
  while (L.phase === 'playoffs') League.playoffDay(L, null);
  lines.push('season 2 champion: ' + L.history.champions[0].team + '; inbox msgs: ' + L.user.inbox.length + '; json size: ' + (JSON.stringify(L).length / 1024).toFixed(0) + 'KB');
  // run 3 more seasons fast to check stability
  for (let s = 0; s < 3; s++) {
    League.offseasonDevelop(L); League.processContracts(L); League.finishResign(L); League.draftAdvance(L, false); League.finishDraft(L); League.startNewSeason(L);
    while (L.phase === 'regular') League.playDay(L, null);
    while (L.phase === 'playoffs') League.playoffDay(L, null);
  }
  const ovrs = L.teams.map(t => League.teamOvr(L, t)).sort((a, b) => b - a);
  lines.push('after 5 seasons: champs ' + L.history.champions.map(c => c.team).join(',') + ' | team ovr range ' + ovrs[0] + '-' + ovrs[ovrs.length - 1] + ' | players ' + Object.keys(L.players).length + ' | size ' + (JSON.stringify(L).length / 1024).toFixed(0) + 'KB');
  const all = Object.values(L.players).filter(p => p.teamId >= 0);
  const top = all.sort((a, b) => b.ovr - a.ovr).slice(0, 5).map(p => p.last + ' ' + p.ovr + ' age ' + p.age).join(', ');
  lines.push('top players: ' + top);
  return lines.join('\n');
}
ctx.__test = test;
console.log(vm.runInContext('(' + test.toString() + ')()', ctx));
