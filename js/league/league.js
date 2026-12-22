'use strict';
// =====================================================================
//  League: creation, rosters, schedule, standings, day sim, playoffs,
//  awards, offseason (development, contracts, draft, free agency)
// =====================================================================

const League = (() => {
  const CAP = 150;           // salary cap ($M)
  const ROSTER_MAX = 13;
  const ROSTER_MIN = 10;
  const MIN_SAL = 1.1;

  // ------------------------------------------------------------
  //  creation
  // ------------------------------------------------------------
  function create(opts) {
    Players.setNextId(1);
    const L = {
      version: 1,
      year: opts.year || 2026,
      settings: {
        seasonGames: opts.seasonGames || 20,
        quarterLen: opts.quarterLen || 3,
        difficulty: opts.difficulty == null ? 1 : opts.difficulty,
        playoffTeams: opts.playoffTeams || 8,
        seriesLen: opts.seriesLen || 3,
      },
      teams: [], players: {}, freeAgents: [], prospects: [],
      schedule: [], day: 0, phase: 'regular', offStep: null,
      playoffs: null, draft: null,
      history: { champions: [], awards: [], retired: [], userSeasons: [] },
      news: [], userBoxes: [], nextPid: 1, tradeDeadlineDay: 0,
    };
    TEAM_DATA.forEach((td, i) => {
      L.teams.push(Object.assign({}, td, {
        id: i, lineup: [], w: 0, l: 0, cw: 0, cl: 0, hw: 0, hl: 0, streak: 0, pf: 0, pa: 0, last: [],
        history: [], titles: 0, picks: [],
      }));
    });
    for (const t of L.teams) genRoster(L, t);
    for (let i = 0; i < 28; i++) {
      const p = Players.create({ age: U.randi(23, 34), ovr: U.randi(47, 64) });
      p.exp = Math.max(1, p.age - 21);
      p.teamId = -1;
      p.contract = Players.askingContract(p, 0.9);
      L.players[p.id] = p;
      L.freeAgents.push(p.id);
    }
    genProspects(L);
    makeSchedule(L);
    L.nextPid = Players.getNextId();
    return L;
  }

  const STAR_BY_TIER = { 5: 91, 4: 87, 3: 84, 2: 81, 1: 79 };
  function genRoster(L, t) {
    const tier = t.tier;
    const star = STAR_BY_TIER[tier] + U.randi(-2, 2);
    const shift = (tier - 3) * 2.6;
    const starters = [star, 78 + shift, 75 + shift, 73 + shift, 71 + shift].map(v => Math.round(v + U.randi(-2, 2)));
    const bench = [69, 67, 65, 63, 61, 58, 55].map(v => Math.round(v + shift * 0.6 + U.randi(-2, 2)));
    const posOrder = U.shuffle(['PG', 'SG', 'SF', 'PF', 'C']);
    const ids = [];
    const meanAge = tier <= 2 ? 24.5 : tier >= 5 ? 27 : 26.5;
    starters.forEach((ovr, i) => {
      let age = Math.round(U.clamp(U.gauss(meanAge, 3.6), 20, 36));
      if (i === 0 && tier <= 2) age = U.randi(20, 23);
      if (i === 0 && tier >= 3) age = U.randi(23, 31);
      const p = Players.create({ pos: posOrder[i], age, ovr });
      p.exp = Math.max(0, age - U.randi(19, 22));
      if (i === 0 && tier <= 2) p.pot = Math.max(p.pot, U.randi(88, 95));
      addToTeam(L, p, t);
      ids.push(p.id);
    });
    const benchPos = U.shuffle(['PG', 'SG', 'SF', 'PF', 'C', U.pick(['SG', 'SF']), U.pick(['PF', 'C', 'PG'])]);
    bench.forEach((ovr, i) => {
      const age = Math.round(U.clamp(U.gauss(meanAge - 0.5, 4), 19, 37));
      const p = Players.create({ pos: benchPos[i], age, ovr });
      p.exp = Math.max(0, age - U.randi(19, 22));
      addToTeam(L, p, t);
      ids.push(p.id);
    });
    // keep payroll sane: scale down if way over cap
    const pay = payroll(L, t);
    if (pay > CAP * 1.12) {
      const f = CAP * 1.08 / pay;
      roster(L, t).forEach(p => { p.contract.salary = Math.max(MIN_SAL, Math.round(p.contract.salary * f * 10) / 10); });
    }
    autoLineup(L, t);
  }

  function addToTeam(L, p, t) {
    p.teamId = t.id;
    L.players[p.id] = p;
    if (!t.lineup.includes(p.id)) t.lineup.push(p.id);
    assignNumber(L, p, t);
  }
  function removeFromTeam(L, p) {
    const t = L.teams[p.teamId];
    if (t) t.lineup = t.lineup.filter(id => id !== p.id);
    p.teamId = -1;
  }

  const POPULAR = [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 21, 22, 23, 24, 25, 30, 32, 33, 34, 35, 40, 41, 42, 44, 45, 50, 55, 77, 6, 17, 31, 18, 19, 26, 27];
  function assignNumber(L, p, t) {
    const used = new Set(roster(L, t).filter(x => x.id !== p.id).map(x => x.num));
    if (t.retired) for (const r of t.retired) used.add(r.num);
    if (p.num && !used.has(p.num) && p.num > 0) return;
    const opts = POPULAR.filter(n => !used.has(n));
    p.num = opts.length ? U.pick(opts.slice(0, 20)) : U.randi(0, 99);
  }

  function roster(L, t) { return t.lineup.map(id => L.players[id]).filter(Boolean); }
  function payroll(L, t) { return Math.round(roster(L, t).reduce((s, p) => s + p.contract.salary, 0) * 10) / 10; }
  function capSpace(L, t) { return Math.round((CAP - payroll(L, t)) * 10) / 10; }

  // best lineup: fill PG..C with best fits, then bench by overall
  function autoLineup(L, t) {
    const ps = roster(L, t);
    const healthy = ps.filter(p => !p.injury);
    const injured = ps.filter(p => p.injury);
    const starters = [];
    const used = new Set();
    // greedy by position with fallback
    const slots = [0, 1, 2, 3, 4];
    const order = slots.slice().sort(() => 0);
    for (const s of order) {
      let best = null, bv = -1;
      for (const p of healthy) {
        if (used.has(p.id)) continue;
        const v = p.ovr * (0.7 + 0.3 * Players.posFits(p.pos, s));
        if (v > bv) { bv = v; best = p; }
      }
      if (best) { starters[s] = best; used.add(best.id); }
    }
    const benchP = healthy.filter(p => !used.has(p.id)).sort((a, b) => b.ovr - a.ovr);
    t.lineup = starters.filter(Boolean).map(p => p.id).concat(benchP.map(p => p.id), injured.sort((a, b) => b.ovr - a.ovr).map(p => p.id));
  }

  function teamOvr(L, t) {
    const ps = roster(L, t).filter(p => !p.injury);
    const ws = [1, 1, 1, 1, 1, 0.6, 0.5, 0.4, 0.25, 0.15];
    let s = 0, w = 0;
    const sorted = t.lineup.map(id => L.players[id]).filter(p => p && !p.injury);
    for (let i = 0; i < Math.min(sorted.length, ws.length); i++) { s += sorted[i].ovr * ws[i]; w += ws[i]; }
    return w ? Math.round(s / w) : 50;
  }

  function teamName(t) { return t.city + ' ' + t.name; }

  // ------------------------------------------------------------
  //  draft prospects
  // ------------------------------------------------------------
  function syncIds(L) {
    let max = 0;
    for (const id in L.players) if (+id > max) max = +id;
    Players.setNextId(Math.max(L.nextPid || 1, max + 1));
  }

  function genProspects(L) {
    syncIds(L);
    L.prospects = [];
    for (let i = 0; i < 64; i++) {
      const tierRoll = i < 6 ? 0 : i < 16 ? 1 : i < 34 ? 2 : 3;
      const age = U.wpick([19, 20, 21, 22], (a) => [30, 30, 25, 15][a - 19]);
      const ovr = [U.randi(64, 72), U.randi(58, 66), U.randi(52, 61), U.randi(45, 55)][tierRoll];
      const pot = Math.min(97, ovr + [U.randi(12, 22), U.randi(9, 18), U.randi(6, 15), U.randi(3, 12)][tierRoll] + Math.max(0, 21 - age));
      const p = Players.create({ age, ovr, pot });
      p.teamId = -2;
      p.scout = { o: U.gauss(0, 1), p: U.gauss(0, 1) };
      p.contract = { salary: 1.1, years: 2 };
      L.players[p.id] = p;
      L.prospects.push(p.id);
    }
    L.nextPid = Players.getNextId();
  }

  // ------------------------------------------------------------
  //  schedule
  // ------------------------------------------------------------
  function roundRobin(n) {
    const ids = U.shuffle(U.range(n));
    const rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const games = [];
      for (let i = 0; i < n / 2; i++) {
        const a = ids[i], b = ids[n - 1 - i];
        games.push((r + i) % 2 === 0 ? [a, b] : [b, a]);
      }
      rounds.push(games);
      ids.splice(1, 0, ids.pop());
    }
    return rounds;
  }

  function makeSchedule(L) {
    const G = L.settings.seasonGames;
    const n = L.teams.length;
    const days = [];
    let cycle = 0;
    while (days.length < G) {
      const rr = U.shuffle(roundRobin(n));
      for (const round of rr) {
        if (days.length >= G) break;
        days.push(round.map(([a, b]) => cycle % 2 === 0 ? { h: a, a: b } : { h: b, a: a }));
      }
      cycle++;
    }
    L.schedule = days.map(d => d.map(g => ({ h: g.h, a: g.a, hs: 0, as: 0, played: false, ot: 0 })));
    L.day = 0;
    L.tradeDeadlineDay = Math.floor(G * 0.65);
  }

  function userGameToday(L) {
    if (L.phase === 'regular') {
      const day = L.schedule[L.day];
      if (!day) return null;
      return day.find(g => g.h === L.user.teamId || g.a === L.user.teamId) || null;
    }
    if (L.phase === 'playoffs' && L.playoffs) {
      const s = userSeries(L);
      if (s && !s.done) return nextSeriesGame(s);
    }
    return null;
  }

  // ------------------------------------------------------------
  //  standings
  // ------------------------------------------------------------
  function pct(t) { const g = t.w + t.l; return g ? t.w / g : 0; }
  function standings(L, conf) {
    let ts = L.teams.filter(t => !conf || t.conf === conf);
    ts = ts.slice().sort((a, b) => (pct(b) - pct(a)) || (b.w - a.w) || ((b.pf - b.pa) - (a.pf - a.pa)) || (a.id - b.id));
    return ts;
  }
  function confRank(L, t) { return standings(L, t.conf).indexOf(t) + 1; }
  function gamesBehind(leader, t) { return ((leader.w - t.w) + (t.l - leader.l)) / 2; }

  // ------------------------------------------------------------
  //  recording results
  // ------------------------------------------------------------
  function recordGame(L, g, res, playoff) {
    const H = L.teams[g.h], A = L.teams[g.a];
    g.hs = res.home.score; g.as = res.away.score; g.ot = res.ot || 0; g.played = true;
    const homeWon = g.hs > g.as;
    if (!playoff) {
      const W = homeWon ? H : A, Lo = homeWon ? A : H;
      W.w++; Lo.l++;
      if (H.conf === A.conf) { W.cw++; Lo.cl++; }
      if (homeWon) { H.hw++; } else { H.hl++; }
      W.streak = W.streak > 0 ? W.streak + 1 : 1;
      Lo.streak = Lo.streak < 0 ? Lo.streak - 1 : -1;
      W.last.push(1); Lo.last.push(0);
      if (W.last.length > 10) W.last.shift();
      if (Lo.last.length > 10) Lo.last.shift();
      H.pf += g.hs; H.pa += g.as; A.pf += g.as; A.pa += g.hs;
    }
    // player stats
    const apply = (team, box) => {
      const starters = new Set(team.lineup.filter(id => L.players[id] && !L.players[id].injury).slice(0, 5));
      for (const pid in box) {
        const b = box[pid], p = L.players[pid];
        if (!p || b.min <= 0) continue;
        const s = playoff ? p.pstats : p.stats;
        s.gp++;
        if (starters.has(+pid)) s.gs++;
        s.min += b.min; s.pts += b.pts; s.oreb += b.oreb; s.dreb += b.dreb; s.ast += b.ast; s.stl += b.stl; s.blk += b.blk;
        s.tov += b.tov; s.fgm += b.fgm; s.fga += b.fga; s.tpm += b.tpm; s.tpa += b.tpa; s.ftm += b.ftm; s.fta += b.fta; s.pf += b.pf;
        s.dunks = (s.dunks || 0) + (b.dunks || 0);
        checkRecords(L, p, team, b);
        // season highs
        if (!p.highs) p.highs = { pts: 0, reb: 0, ast: 0 };
        if (b.pts > p.highs.pts) p.highs.pts = b.pts;
        if (b.oreb + b.dreb > p.highs.reb) p.highs.reb = b.oreb + b.dreb;
        if (b.ast > p.highs.ast) p.highs.ast = b.ast;
      }
    };
    apply(H, res.home.box);
    apply(A, res.away.box);
    // injuries for both teams
    const rate = 1;
    const userId = L.user ? L.user.teamId : -1;
    for (const side of [res.home, res.away]) {
      const inj = Sim.rollInjuries(side.box, rate);
      for (const it of inj) {
        const p = L.players[it.pid];
        if (!p || p.injury) continue;
        let games = it.games;
        if (p.teamId === userId) games = Math.max(1, Math.round(games * Career.medicalFactor(L)));
        p.injury = { games, name: Sim.injuryName(games) };
        if (p.teamId === userId) Career.message(L, 'medical', 'INJURY REPORT', `${Players.fullName(p).toUpperCase()} SUFFERED A ${p.injury.name} AND WILL MISS ${U.plural(games, 'GAME')}.`);
        else if (p.ovr >= 82 && games >= 5) addNews(L, `${L.teams[p.teamId].abbr}: ${Players.shortName(p).toUpperCase()} OUT ${U.plural(games, 'GAME')} (${p.injury.name})`);
      }
    }
    if (g.h === userId || g.a === userId) {
      L.userBoxes.push({
        year: L.year, day: L.day, playoff: !!playoff, h: g.h, a: g.a, hs: g.hs, as: g.as, ot: g.ot,
        hb: compactBox(res.home.box), ab: compactBox(res.away.box),
      });
      if (L.userBoxes.length > 120) L.userBoxes.shift();
    }
  }

  // ---------- records & milestones ----------
  const REC_CATS = [['pts', 'POINTS'], ['reb', 'REBOUNDS'], ['ast', 'ASSISTS'], ['stl', 'STEALS'], ['blk', 'BLOCKS'], ['tpm', 'THREES']];
  function milestoneSteps(L) {
    const k = (L.settings.quarterLen || 3) / 12;
    return [5000, 10000, 20000, 30000].map(v => Math.max(100, Math.round(v * k / 50) * 50));
  }
  function checkRecords(L, p, team, b) {
    const rec = L.records || (L.records = { game: {}, franchise: {} });
    const uid = L.user ? L.user.teamId : -1;
    const armed = L.day >= 8 || (L.history && L.history.champions.length > 0);
    const vals = { pts: b.pts, reb: b.oreb + b.dreb, ast: b.ast, stl: b.stl, blk: b.blk, tpm: b.tpm };
    for (const [cat, label] of REC_CATS) {
      const v = vals[cat];
      if (!v) continue;
      const g = rec.game[cat];
      if (!g || v > g.v) {
        rec.game[cat] = { v, name: Players.fullName(p), team: team.abbr, year: L.year };
        if (armed && g) {
          addNews(L, `LEAGUE RECORD! ${Players.fullName(p).toUpperCase()} (${team.abbr}) ${v} ${label}`);
          if (team.id === uid) Career.message(L, 'league', 'LEAGUE RECORD!', `${Players.fullName(p).toUpperCase()} SET A NEW LEAGUE SINGLE-GAME RECORD WITH ${v} ${label}!`);
        }
      }
      if (team.id === uid) {
        const fr = rec.franchise[team.abbr] || (rec.franchise[team.abbr] = {});
        const f = fr[cat];
        if (!f || v > f.v) {
          fr[cat] = { v, name: Players.fullName(p), year: L.year };
          if (armed && f && !(rec.game[cat] && rec.game[cat].name === Players.fullName(p) && rec.game[cat].v === v && g && v > g.v)) {
            Career.message(L, 'league', 'FRANCHISE RECORD', `${Players.fullName(p).toUpperCase()} SET A NEW ${team.name.toUpperCase()} RECORD WITH ${v} ${label} IN A GAME.`);
          }
        }
      }
    }
    // career scoring milestones
    if (p.cpts == null) p.cpts = Math.round(careerTotals(p).pts + (p.pstats ? p.pstats.pts : 0) - b.pts);
    const before = p.cpts;
    p.cpts += b.pts;
    for (const st of milestoneSteps(L)) {
      if (before < st && p.cpts >= st) {
        if (team.id === uid) {
          Career.message(L, 'league', 'MILESTONE', `${Players.fullName(p).toUpperCase()} JUST PASSED ${st} CAREER POINTS! THE CROWD GAVE HIM A STANDING OVATION.`);
          p.morale = Math.min(100, p.morale + 5);
        } else if (p.ovr >= 78) addNews(L, `MILESTONE: ${Players.shortName(p).toUpperCase()} (${team.abbr}) PASSES ${st} CAREER POINTS`);
      }
    }
  }

  function compactBox(box) {
    const out = {};
    for (const pid in box) {
      const b = box[pid];
      out[pid] = [Math.round(b.min * 10) / 10, b.pts, b.oreb, b.dreb, b.ast, b.stl, b.blk, b.tov, b.fgm, b.fga, b.tpm, b.tpa, b.ftm, b.fta, b.pf, b.pm || 0];
    }
    return out;
  }
  function expandBox(c) {
    const out = {};
    for (const pid in c) {
      const a = c[pid];
      out[pid] = { min: a[0], pts: a[1], oreb: a[2], dreb: a[3], ast: a[4], stl: a[5], blk: a[6], tov: a[7], fgm: a[8], fga: a[9], tpm: a[10], tpa: a[11], ftm: a[12], fta: a[13], pf: a[14], pm: a[15] };
    }
    return out;
  }

  function simOpts(L, g) {
    const uid = L.user ? L.user.teamId : -1;
    const mod = (t) => (t === uid ? Career.teamMod(L) : 0);
    return { quarterLen: L.settings.quarterLen, userTeam: uid, difficulty: L.settings.difficulty, modHome: mod(g.h) + homeCourt(L, g.h), modAway: mod(g.a) };
  }
  function homeCourt(L, tid) {
    if (L.user && tid === L.user.teamId) return Career.homeCourtBonus(L);
    return 0.004;
  }

  // ------------------------------------------------------------
  //  day advance (regular season)
  // ------------------------------------------------------------
  // userResult: result object for the user's game (or null to sim it)
  function playDay(L, userResult) {
    const day = L.schedule[L.day];
    if (!day) return null;
    const uid = L.user.teamId;
    let userGame = null, userRes = null;
    for (const g of day) {
      if (g.played) continue;
      const isUser = g.h === uid || g.a === uid;
      let res;
      if (isUser && userResult) res = userResult;
      else res = Sim.simGame(L, g.h, g.a, simOpts(L, g));
      recordGame(L, g, res, false);
      if (isUser) { userGame = g; userRes = res; }
    }
    afterDay(L);
    L.day++;
    if (userGame) Career.afterGame(L, userGame, userRes, false);
    if (typeof AllStar !== 'undefined' && L.phase === 'regular' && L.schedule.length >= 12 && L.day === AllStar.day(L) && (!L.allStar || L.allStar.year !== L.year)) AllStar.select(L);
    if (L.day >= L.schedule.length) {
      endRegularSeason(L);
    }
    return { userGame, userRes };
  }

  function afterDay(L) {
    // injuries heal
    for (const t of L.teams) {
      let changed = false;
      for (const p of roster(L, t)) {
        if (p.injury) {
          p.injury.games--;
          if (p.injury.games <= 0) {
            p.injury = null; changed = true;
            if (t.id === L.user.teamId) Career.message(L, 'medical', 'BACK IN ACTION', `${Players.fullName(p).toUpperCase()} HAS BEEN CLEARED TO PLAY.`);
          }
        }
      }
      if (t.id !== L.user.teamId) {
        autoLineup(L, t);
        aiEnsureRoster(L, t);
      } else if (changed && L.user.autoLineup) autoLineup(L, t);
    }
    // in-season growth every 7 days
    if (L.day > 0 && L.day % 7 === 0) {
      for (const pid in L.players) {
        const p = L.players[pid];
        if (p.teamId >= 0) Players.midSeasonGrowth(p, { training: p.teamId === L.user.teamId ? L.user.facilities.training : 2 });
      }
    }
    // occasional AI trades for flavor
    if (L.phase === 'regular' && L.day < L.tradeDeadlineDay && U.chance(0.12)) aiTrade(L);
  }

  function aiEnsureRoster(L, t) {
    const healthy = roster(L, t).filter(p => !p.injury).length;
    if (healthy < 9 && t.lineup.length < ROSTER_MAX + 1) {
      const fa = L.freeAgents.map(id => L.players[id]).filter(Boolean).sort((a, b) => b.ovr - a.ovr)[0];
      if (fa) {
        L.freeAgents = L.freeAgents.filter(id => id !== fa.id);
        fa.contract = { salary: MIN_SAL, years: 1 };
        addToTeam(L, fa, t);
        autoLineup(L, t);
      }
    }
  }

  function aiTrade(L) {
    const uid = L.user.teamId;
    const teams = L.teams.filter(t => t.id !== uid);
    const A = U.pick(teams), B = U.pick(teams.filter(t => t !== A));
    const pa = U.pick(roster(L, A).filter(p => !p.injury).slice(2, 10));
    if (!pa) return;
    const va = Players.value(pa);
    const cands = roster(L, B).filter(p => !p.injury && p.pos !== undefined).slice(2, 11)
      .filter(p => Math.abs(Players.value(p) - va) < va * 0.15 && Math.abs(p.contract.salary - pa.contract.salary) < 6);
    if (!cands.length) return;
    const pb = U.pick(cands);
    removeFromTeam(L, pa); removeFromTeam(L, pb);
    addToTeam(L, pa, B); addToTeam(L, pb, A);
    autoLineup(L, A); autoLineup(L, B);
    addNews(L, `TRADE: ${A.abbr} SEND ${Players.shortName(pa).toUpperCase()} TO ${B.abbr} FOR ${Players.shortName(pb).toUpperCase()}`);
  }

  function addNews(L, text) {
    L.news.unshift({ year: L.year, day: L.day, text });
    if (L.news.length > 60) L.news.pop();
  }

  // ------------------------------------------------------------
  //  playoffs
  // ------------------------------------------------------------
  function endRegularSeason(L) {
    L.phase = 'playoffs';
    startPlayoffs(L);
  }

  function startPlayoffs(L) {
    const N = L.settings.playoffTeams;
    const order = N >= 8 ? [0, 7, 3, 4, 1, 6, 2, 5] : N >= 6 ? null : [0, 3, 1, 2];
    const P = { round: 0, rounds: [], champion: null, seeds: {}, done: false, finalsRound: 0 };
    const first = [];
    for (const conf of ['E', 'W']) {
      const st = standings(L, conf).slice(0, N);
      P.seeds[conf] = st.map(t => t.id);
      for (let i = 0; i < order.length; i += 2) {
        const hi = st[order[i]], lo = st[order[i + 1]];
        first.push(newSeries(L, conf, 0, hi.id, lo.id, order[i] + 1, order[i + 1] + 1));
      }
    }
    P.rounds.push(first);
    P.finalsRound = Math.log2(N) ; // conf rounds = log2(N), finals after
    L.playoffs = P;
    const ut = L.teams[L.user.teamId];
    const seeded = P.seeds[ut.conf].indexOf(ut.id);
    L.user.madePlayoffs = seeded >= 0;
    addNews(L, `PLAYOFFS SET! ${seeded >= 0 ? 'YOU ARE THE ' + U.ordinal(seeded + 1) + ' SEED IN THE ' + (ut.conf === 'E' ? 'EAST' : 'WEST') : 'YOUR SEASON IS OVER.'}`);
  }

  function newSeries(L, conf, round, hi, lo, hiSeed, loSeed) {
    return { conf, round, hi, lo, hiSeed, loSeed, wh: 0, wl: 0, games: [], done: false, winner: null, bestOf: L.settings.seriesLen };
  }

  function homeForGame(s, n) {
    // n = game index (0-based). 2-2-1-1-1 for 7, 2-2-1 for 5, 1-1-1 for 3
    const b = s.bestOf;
    let hiHome;
    if (b === 7) hiHome = [true, true, false, false, true, false, true][n];
    else if (b === 5) hiHome = [true, true, false, false, true][n];
    else if (b === 3) hiHome = [true, false, true][n];
    else hiHome = true;
    return hiHome ? { h: s.hi, a: s.lo } : { h: s.lo, a: s.hi };
  }

  function nextSeriesGame(s) {
    const n = s.games.length;
    const ha = homeForGame(s, n);
    return { h: ha.h, a: ha.a, hs: 0, as: 0, played: false, ot: 0, series: s, n };
  }

  function currentRound(L) { return L.playoffs ? L.playoffs.rounds[L.playoffs.round] : null; }

  function userSeries(L) {
    const r = currentRound(L);
    if (!r) return null;
    return r.find(s => s.hi === L.user.teamId || s.lo === L.user.teamId) || null;
  }

  function userAlive(L) {
    if (!L.playoffs) return false;
    const s = userSeries(L);
    return !!(s && !s.done);
  }

  function playoffDay(L, userResult) {
    const P = L.playoffs;
    if (!P || P.done) return null;
    const round = P.rounds[P.round];
    const uid = L.user.teamId;
    let userGame = null, userRes = null;
    for (const s of round) {
      if (s.done) continue;
      const g = nextSeriesGame(s);
      const isUser = g.h === uid || g.a === uid;
      let res;
      if (isUser && userResult) res = userResult;
      else res = Sim.simGame(L, g.h, g.a, simOpts(L, g));
      recordGame(L, g, res, true);
      delete g.series;
      s.games.push({ h: g.h, a: g.a, hs: g.hs, as: g.as, ot: g.ot });
      const winner = g.hs > g.as ? g.h : g.a;
      if (winner === s.hi) s.wh++; else s.wl++;
      const need = Math.ceil(s.bestOf / 2);
      if (s.wh >= need || s.wl >= need) {
        s.done = true; s.winner = s.wh >= need ? s.hi : s.lo;
        const loser = s.winner === s.hi ? s.lo : s.hi;
        addNews(L, `${L.teams[s.winner].abbr} ELIMINATE ${L.teams[loser].abbr} (${Math.max(s.wh, s.wl)}-${Math.min(s.wh, s.wl)})`);
      }
      if (isUser) { userGame = g; userRes = res; }
    }
    if (userGame) Career.afterGame(L, userGame, userRes, true);
    // round complete?
    if (round.every(s => s.done)) advancePlayoffRound(L);
    return { userGame, userRes };
  }

  function advancePlayoffRound(L) {
    const P = L.playoffs;
    const round = P.rounds[P.round];
    if (round.length === 1) {
      // finals done
      const s = round[0];
      P.champion = s.winner;
      P.runnerUp = s.winner === s.hi ? s.lo : s.hi;
      P.done = true;
      finishSeason(L);
      return;
    }
    const next = [];
    if (round.length === 2 && round[0].conf !== round[1].conf) {
      // shouldn't happen
    }
    // conference rounds pair winners in order within each conference
    const byConf = { E: round.filter(s => s.conf === 'E'), W: round.filter(s => s.conf === 'W') };
    if (byConf.E.length === 1 && byConf.W.length === 1) {
      // league finals
      const e = byConf.E[0].winner, w = byConf.W[0].winner;
      const te = L.teams[e], tw = L.teams[w];
      const hi = pct(te) >= pct(tw) ? e : w;
      const lo = hi === e ? w : e;
      next.push(newSeries(L, 'F', P.round + 1, hi, lo, 0, 0));
      if (L.settings.seriesLen < 7 && L.settings.seriesLen >= 3) next[0].bestOf = L.settings.seriesLen + 2 > 7 ? 7 : L.settings.seriesLen + 2;
    } else {
      for (const conf of ['E', 'W']) {
        const arr = byConf[conf];
        for (let i = 0; i < arr.length; i += 2) {
          const a = arr[i], b = arr[i + 1];
          const sa = a.winner === a.hi ? a.hiSeed : a.loSeed;
          const sb = b.winner === b.hi ? b.hiSeed : b.loSeed;
          const hi = sa <= sb ? a.winner : b.winner, lo = hi === a.winner ? b.winner : a.winner;
          next.push(newSeries(L, conf, P.round + 1, hi, lo, Math.min(sa, sb), Math.max(sa, sb)));
        }
      }
    }
    P.rounds.push(next);
    P.round++;
  }

  function roundName(L, r) {
    const P = L.playoffs;
    const total = Math.log2(L.settings.playoffTeams) + 1;
    const fromEnd = total - 1 - r;
    if (fromEnd === 0) return 'LEAGUE FINALS';
    if (fromEnd === 1) return 'CONF FINALS';
    if (fromEnd === 2) return 'CONF SEMIFINALS';
    return 'FIRST ROUND';
  }

  // ------------------------------------------------------------
  //  season end: awards, history
  // ------------------------------------------------------------
  function perGame(p, k) { return p.stats.gp ? p.stats[k] / p.stats.gp : 0; }
  function mvpScore(L, p) {
    const s = p.stats;
    if (s.gp < L.settings.seasonGames * 0.5) return -1;
    const g = s.gp;
    const prod = (s.pts + 1.1 * (s.oreb + s.dreb) + 1.6 * s.ast + 2 * s.stl + 2 * s.blk - 1.2 * s.tov - 0.4 * (s.fga - s.fgm)) / g;
    const t = L.teams[p.teamId];
    const wp = t ? pct(t) : 0.3;
    return prod * (0.7 + wp * 0.6) + p.ovr * 0.08;
  }

  function computeAwards(L) {
    const ps = Object.values(L.players).filter(p => p.teamId >= 0 && p.stats.gp > 0);
    const A = { year: L.year };
    const by = (fn, filter) => { let best = null, bv = -Infinity; for (const p of ps) { if (filter && !filter(p)) continue; const v = fn(p); if (v > bv) { bv = v; best = p; } } return best; };
    const mvp = by(p => mvpScore(L, p));
    const dpoy = by(p => p.stats.gp < L.settings.seasonGames * 0.5 ? -1 : (p.stats.stl * 2.2 + p.stats.blk * 2.2 + p.stats.dreb * 0.5) / p.stats.gp + (p.r.pdef + p.r.idef) / 30 + pct(L.teams[p.teamId]) * 3);
    const roy = by(p => mvpScore(L, p), p => (p.exp || 0) === 0);
    const smoy = by(p => mvpScore(L, p), p => p.stats.gs < p.stats.gp * 0.35);
    // most improved: veterans only, judged on rating growth and scoring jump over last season
    const lastPpg = (p) => {
      const c = p.career && p.career[p.career.length - 1];
      if (!c) return null;
      const s = Players.unpackStats(c.s);
      return s.gp ? s.pts / s.gp : 0;
    };
    const mip = by(p => {
      const prev = lastPpg(p);
      return (p.ovr - (p.prevOvr || p.ovr)) + (prev == null ? 0 : (perGame(p, 'pts') - prev) * 0.4) + perGame(p, 'pts') * 0.05;
    }, p => (p.exp || 0) > 0 && p.stats.gp >= L.settings.seasonGames * 0.5 && (!roy || p.id !== roy.id));
    const set = (key, label, p) => {
      if (!p) return;
      A[key] = { pid: p.id, name: Players.fullName(p), team: L.teams[p.teamId].abbr, line: statLine(p) };
      p.awards.push(L.year + ' ' + label);
    };
    set('mvp', 'MVP', mvp); set('dpoy', 'DPOY', dpoy); set('roy', 'ROOKIE OF THE YEAR', roy);
    set('smoy', 'SIXTH MAN', smoy); set('mip', 'MOST IMPROVED', mip);
    // coach of the year: best record vs expectation
    let coy = null, cv = -Infinity;
    for (const t of L.teams) {
      const exp = 0.2 + (t.tierStart || t.tier) * 0.12;
      const v = pct(t) - exp;
      if (v > cv) { cv = v; coy = t; }
    }
    A.coy = { team: coy.abbr, user: coy.id === L.user.teamId };
    // all-league first team: 2 guards, 2 forwards, 1 center
    const sorted = ps.filter(p => mvpScore(L, p) > 0).sort((a, b) => mvpScore(L, b) - mvpScore(L, a));
    const need = { G: 2, F: 2, C: 1 };
    const team = [];
    for (const p of sorted) {
      const g = p.pos === 'PG' || p.pos === 'SG' ? 'G' : p.pos === 'C' ? 'C' : 'F';
      if (need[g] > 0) { need[g]--; team.push(p); p.awards.push(L.year + ' ALL-LEAGUE'); }
      if (team.length === 5) break;
    }
    A.allLeague = team.map(p => ({ pid: p.id, name: Players.fullName(p), team: L.teams[p.teamId].abbr, pos: p.pos }));
    return A;
  }

  function statLine(p) {
    const s = p.stats, g = Math.max(1, s.gp);
    return `${(s.pts / g).toFixed(1)} PTS ${((s.oreb + s.dreb) / g).toFixed(1)} REB ${(s.ast / g).toFixed(1)} AST`;
  }

  function finishSeason(L) {
    const P = L.playoffs;
    const champ = L.teams[P.champion];
    champ.titles = (champ.titles || 0) + 1;
    // finals MVP: best production on champion during playoffs
    let fmvp = null, fv = -1;
    for (const p of roster(L, champ)) {
      const s = p.pstats;
      if (!s.gp) continue;
      const v = (s.pts + s.oreb + s.dreb + s.ast * 1.5 + s.stl * 2 + s.blk * 2) / s.gp;
      if (v > fv) { fv = v; fmvp = p; }
    }
    if (fmvp) fmvp.awards.push(L.year + ' FINALS MVP');
    const awards = computeAwards(L);
    awards.fmvp = fmvp ? { pid: fmvp.id, name: Players.fullName(fmvp), team: champ.abbr } : null;
    L.history.awards.unshift(awards);
    L.history.champions.unshift({ year: L.year, team: champ.abbr, teamId: champ.id, runnerUp: L.teams[P.runnerUp].abbr, fmvp: awards.fmvp ? awards.fmvp.name : '' });
    addNews(L, `${teamName(champ).toUpperCase()} ARE ${L.year}-${String(L.year + 1).slice(2)} CHAMPIONS!`);
    for (const p of roster(L, champ)) p.awards.push(L.year + ' CHAMPION');
    // team history
    for (const t of L.teams) {
      let result = 'MISSED PLAYOFFS';
      for (let r = 0; r < P.rounds.length; r++) {
        const s = P.rounds[r].find(x => x.hi === t.id || x.lo === t.id);
        if (s) result = s.winner === t.id && r === P.rounds.length - 1 ? 'CHAMPION' : roundName(L, r);
      }
      if (result !== 'CHAMPION' && result !== 'MISSED PLAYOFFS') {
        const lastR = P.rounds.findIndex(rr => rr.find(x => (x.hi === t.id || x.lo === t.id) && x.winner !== t.id));
        if (lastR >= 0) result = 'LOST ' + roundName(L, lastR);
      }
      t.history.unshift({ year: L.year, w: t.w, l: t.l, result });
    }
    L.phase = 'offseason';
    L.offStep = 'awards';
    Career.seasonReview(L);
  }

  // ------------------------------------------------------------
  //  offseason
  // ------------------------------------------------------------
  // step 1: development & aging & retirements. returns report for user team
  function offseasonDevelop(L) {
    const uid = L.user.teamId;
    const report = [];
    const retired = [];
    for (const pid in L.players) {
      const p = L.players[pid];
      if (p.teamId === -2) continue; // prospects develop after draft
      // archive season stats
      if (p.stats.gp > 0 || p.pstats.gp > 0) {
        p.career.push({ y: L.year, t: p.teamId >= 0 ? L.teams[p.teamId].abbr : 'FA', s: Players.packStats(p.stats), p: p.pstats.gp ? Players.packStats(p.pstats) : null, o: p.ovr });
        p.exp = (p.exp || 0) + 1;
      }
      p.stats = Players.emptyStats();
      p.pstats = Players.emptyStats();
      p.highs = null;
      p.prevOvr = p.ovr;
      p.age++;
      p.trainedThisSeason = 0;
      const isUser = p.teamId === uid;
      const ctx = isUser ? Career.devContext(L, p) : { training: 2, minutesShare: 0.5 };
      const before = p.ovr;
      Players.develop(p, ctx);
      if (isUser) report.push({ pid: p.id, before, after: p.ovr });
      if (Players.retireCheck(p)) retired.push(p);
    }
    for (const p of retired) retirePlayer(L, p, report);
    if (typeof Ach !== 'undefined') Ach.development(L);
    L.offStep = 'resign';
    return { report, retired: retired.map(p => ({ name: Players.fullName(p), team: p.lastTeam || 'FA', age: p.age, ovr: p.ovr, user: p.lastTeamId === uid })) };
  }

  function retirePlayer(L, p, report) {
    p.lastTeamId = p.teamId;
    p.lastTeam = p.teamId >= 0 ? L.teams[p.teamId].abbr : 'FA';
    if (p.teamId >= 0) removeFromTeam(L, p);
    L.freeAgents = L.freeAgents.filter(id => id !== p.id);
    const tot = careerTotals(p);
    // award strings look like "2027 MVP", "2027 ALL-STAR MVP", "2027 CHAMPION", "2027 3PT CHAMPION"
    const count = (re) => p.awards.filter(a => re.test(a)).length;
    const acc = { mvps: count(/^\d+ MVP$/), allLeague: count(/ ALL-LEAGUE$/), rings: count(/^\d+ CHAMPION$/), allStars: count(/^\d+ ALL-STAR$/) };
    const hof = tot.gp > 0 && (acc.mvps >= 1 || acc.allLeague >= 4 || acc.rings >= 3 || acc.allStars >= 6);
    const jersey = retireJersey(L, p, hof, acc);
    L.history.retired.unshift({ name: Players.fullName(p), pos: p.pos, year: L.year, seasons: p.career.length, gp: tot.gp, ppg: tot.gp ? (tot.pts / tot.gp).toFixed(1) : '0.0', awards: p.awards.length, hof, team: p.lastTeam, jersey });
    if (L.history.retired.length > 80) L.history.retired.pop();
    if (hof) addNews(L, `HALL OF FAME: ${Players.fullName(p).toUpperCase()} RETIRES A LEGEND.`);
    delete L.players[p.id];
  }

  // a franchise great's long-time team hangs his number in the rafters
  function retireJersey(L, p, hof, acc) {
    const yrs = {};
    for (const c of p.career) if (c.t && c.t !== 'FA') yrs[c.t] = (yrs[c.t] || 0) + 1;
    const best = Object.entries(yrs).sort((a, b) => b[1] - a[1])[0];
    if (!best || !p.num && p.num !== 0) return null;
    const [abbr, n] = best;
    const peak = p.career.reduce((m, c) => Math.max(m, c.o || 0), 0);
    const worthy = n >= 4 && (hof || (n >= 6 && (peak >= 85 || acc.allStars >= 3 || acc.rings >= 2 || acc.allLeague >= 2)));
    const t = worthy ? L.teams.find(x => x.abbr === abbr) : null;
    if (!t) return null;
    t.retired = t.retired || [];
    if (t.retired.some(r => r.num === p.num)) return null;
    t.retired.push({ num: p.num, name: Players.fullName(p), year: L.year });
    // anyone on the team wearing that number picks a new one
    for (const q of roster(L, t)) if (q.num === p.num && q.id !== p.id) { q.num = 0; assignNumber(L, q, t); }
    addNews(L, `THE ${t.name.toUpperCase()} WILL RETIRE #${p.num} FOR ${Players.fullName(p).toUpperCase()}.`);
    if (L.user && t.id === L.user.teamId) {
      L.user.fan = Math.min(100, L.user.fan + 3);
      Career.message(L, 'owner', 'JERSEY RETIREMENT', `#${p.num} ${Players.fullName(p).toUpperCase()} WILL HANG IN THE RAFTERS FOREVER AFTER ${n} SEASONS IN ${t.city.toUpperCase()}. THE FANS LOVE IT.`);
    }
    return '#' + p.num + ' ' + t.abbr;
  }

  function careerTotals(p) {
    const t = Players.emptyStats();
    const add = (s) => { for (const k in t) t[k] += s[k] || 0; };
    for (const c of p.career) add(Players.unpackStats(c.s));
    add(p.stats);
    return t;
  }

  // step 2: contracts. Decrement years; AI re-signs; returns user's expiring players (years==0)
  function processContracts(L) {
    const uid = L.user.teamId;
    const expiringUser = [];
    for (const t of L.teams) {
      for (const p of roster(L, t)) {
        p.contract.years--;
        if (p.contract.years > 0) continue;
        if (t.id === uid) {
          p.ask = Players.askingContract(p, Career.contractMood(L, p));
          expiringUser.push(p.id);
          continue;
        }
        // AI decision
        const keep = (p.ovr >= 72 || (p.age <= 25 && p.pot >= 75) || p.ovr >= teamOvr(L, t) - 2) && p.age < 35;
        const ask = Players.askingContract(p, 1);
        if (keep && U.chance(0.78) && payroll(L, t) - p.contract.salary + ask.salary < CAP * 1.18) {
          p.contract = ask;
        } else {
          removeFromTeam(L, p);
          p.contract = Players.askingContract(p, 1);
          L.freeAgents.push(p.id);
        }
      }
    }
    L.expiring = expiringUser;
    return expiringUser;
  }

  function resignPlayer(L, pid) {
    const p = L.players[pid];
    if (!p || !p.ask) return false;
    p.contract = { salary: p.ask.salary, years: p.ask.years };
    delete p.ask;
    L.expiring = (L.expiring || []).filter(id => id !== pid);
    return true;
  }
  function releaseExpiring(L, pid) {
    const p = L.players[pid];
    if (!p) return;
    removeFromTeam(L, p);
    p.contract = p.ask || Players.askingContract(p, 1);
    delete p.ask;
    L.freeAgents.push(p.id);
    L.expiring = (L.expiring || []).filter(id => id !== pid);
  }
  function finishResign(L) {
    for (const pid of (L.expiring || []).slice()) releaseExpiring(L, pid);
    L.expiring = [];
    setupDraft(L);
    L.offStep = 'draft';
  }

  // step 3: draft
  function setupDraft(L) {
    const P = L.playoffs;
    const playoffTeams = new Set();
    if (P) for (const r of P.rounds) for (const s of r) { playoffTeams.add(s.hi); playoffTeams.add(s.lo); }
    const all = standings(L).slice().reverse(); // worst first
    const lottery = all.filter(t => !playoffTeams.has(t.id));
    const rest = all.filter(t => playoffTeams.has(t.id));
    // weighted lottery for top 4 picks
    const weights = [140, 140, 140, 125, 105, 90, 75, 60, 45, 30, 20, 15, 10, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5];
    const pool = lottery.slice();
    const top = [];
    for (let i = 0; i < Math.min(4, pool.length); i++) {
      const pick = U.wpick(pool, (t) => weights[lottery.indexOf(t)] || 5);
      top.push(pick);
      pool.splice(pool.indexOf(pick), 1);
    }
    const firstRound = top.concat(pool, rest).map(t => t.id);
    // champion picks last
    if (P && P.champion != null) {
      const ci = firstRound.indexOf(P.champion);
      if (ci >= 0) { firstRound.splice(ci, 1); firstRound.push(P.champion); }
    }
    const order = firstRound.concat(all.map(t => t.id).filter(id => true).slice().sort((a, b) => firstRound.indexOf(a) - firstRound.indexOf(b)));
    L.draft = { order, pick: 0, picks: [], lotteryWinners: top.map(t => t.id) };
    L.prospects.forEach(pid => { const p = L.players[pid]; if (p) p.draftRank = 0; });
    rankProspects(L);
  }

  function rankProspects(L) {
    const ps = L.prospects.map(id => L.players[id]).filter(Boolean);
    ps.sort((a, b) => (b.ovr * 0.45 + b.pot * 0.55) - (a.ovr * 0.45 + a.pot * 0.55));
    ps.forEach((p, i) => { p.draftRank = i + 1; });
    L.prospects = ps.map(p => p.id);
  }

  function rookieContract(pick) {
    if (pick < 30) return { salary: Math.round(Math.max(2.0, 10.5 - pick * 0.3) * 10) / 10, years: 4 };
    return { salary: MIN_SAL, years: 2 };
  }

  function draftOnTheClock(L) { return L.draft && L.draft.pick < L.draft.order.length ? L.draft.order[L.draft.pick] : null; }

  function makePick(L, pid) {
    const D = L.draft;
    const tid = D.order[D.pick];
    const p = L.players[pid];
    const t = L.teams[tid];
    L.prospects = L.prospects.filter(id => id !== pid);
    p.contract = rookieContract(D.pick);
    p.draft = { year: L.year + 1, round: D.pick < 30 ? 1 : 2, pick: (D.pick % 30) + 1, team: t.abbr };
    delete p.scout;
    // roster overflow: AI teams release their worst player
    if (t.lineup.length >= ROSTER_MAX && tid !== L.user.teamId) {
      const worst = roster(L, t).sort((a, b) => Players.value(a) - Players.value(b))[0];
      removeFromTeam(L, worst);
      L.freeAgents.push(worst.id);
    }
    addToTeam(L, p, t);
    if (tid !== L.user.teamId) autoLineup(L, t);
    D.picks.push({ pick: D.pick + 1, team: tid, pid });
    D.pick++;
    if (D.pick < 6) addNews(L, `DRAFT: #${D.pick} ${t.abbr} SELECT ${Players.fullName(p).toUpperCase()} (${p.pos}, ${p.college.toUpperCase()})`);
  }

  function aiPickFor(L, tid) {
    const t = L.teams[tid];
    const ps = L.prospects.map(id => L.players[id]).filter(Boolean);
    const need = positionalNeed(L, t);
    return U.maxBy(ps, p => p.ovr * 0.45 + p.pot * 0.55 + U.gauss(0, 2.5) + (need[p.pos] || 0)).id;
  }

  function positionalNeed(L, t) {
    const cnt = { PG: 0, SG: 0, SF: 0, PF: 0, C: 0 };
    for (const p of roster(L, t)) cnt[p.pos]++;
    const need = {};
    for (const k in cnt) need[k] = cnt[k] <= 1 ? 3 : cnt[k] >= 4 ? -2 : 0;
    return need;
  }

  // advance AI picks until it's the user's pick (or done). returns true if user is on the clock
  function draftAdvance(L, untilUser = true) {
    const D = L.draft;
    while (D.pick < D.order.length && L.prospects.length) {
      const tid = D.order[D.pick];
      if (tid === L.user.teamId && untilUser) return true;
      makePick(L, aiPickFor(L, tid));
    }
    return false;
  }

  function finishDraft(L) {
    // undrafted prospects become free agents
    for (const pid of L.prospects) {
      const p = L.players[pid];
      if (!p) continue;
      p.teamId = -1; delete p.scout;
      p.contract = { salary: MIN_SAL, years: 1 };
      L.freeAgents.push(pid);
    }
    L.prospects = [];
    L.offStep = 'fa';
    // AI teams make their moves when the user advances days / starts the season
  }

  // step 4: free agency
  function faInterest(L, p, tid) {
    const t = L.teams[tid];
    let v = 45 + (pct(t) - 0.5) * 50 + (t.market - 2) * 8;
    if (tid === L.user.teamId) v += Career.faBonus(L);
    if (p.ovr >= 80) v -= 8;
    // personal taste: veterans chase winners, young players want minutes
    v += (U.hash(p.id * 7919 + tid * 31) - 0.5) * 30;
    if (p.age >= 30) v += (pct(t) - 0.5) * 40;
    if (p.age <= 25) { const better = roster(L, t).filter(x => x.pos === p.pos && x.ovr > p.ovr).length; v += (1 - better) * 6; }
    if (p.pers === 'Diva') v += (t.market - 2) * 10;
    return Math.round(U.clamp(v, 5, 98));
  }

  function aiFreeAgency(L, waves = 1) {
    const uid = L.user.teamId;
    for (let w = 0; w < waves; w++) {
      const teams = U.shuffle(L.teams.filter(t => t.id !== uid));
      for (const t of teams) {
        if (t.lineup.length >= 13) continue;
        const space = capSpace(L, t);
        const fas = L.freeAgents.map(id => L.players[id]).filter(Boolean).sort((a, b) => Players.value(b) - Players.value(a));
        let signed = null;
        for (const p of fas) {
          const ask = p.contract.salary;
          if (ask <= space || ask <= 1.6 || (t.lineup.length < 10 && ask <= 4)) {
            if (U.chance(faInterest(L, p, t.id) / 100 + 0.25)) { signed = p; break; }
          }
        }
        if (signed) {
          L.freeAgents = L.freeAgents.filter(id => id !== signed.id);
          addToTeam(L, signed, t);
          autoLineup(L, t);
          if (signed.ovr >= 76) addNews(L, `FREE AGENCY: ${t.abbr} SIGN ${Players.fullName(signed).toUpperCase()} (${U.money(signed.contract.salary)} x ${signed.contract.years})`);
        }
      }
    }
  }

  function signFreeAgent(L, pid, contract) {
    const p = L.players[pid];
    const t = L.teams[L.user.teamId];
    if (!p) return false;
    L.freeAgents = L.freeAgents.filter(id => id !== pid);
    p.contract = contract || p.contract;
    addToTeam(L, p, t);
    return true;
  }

  function releasePlayer(L, pid) {
    const p = L.players[pid];
    if (!p) return;
    removeFromTeam(L, p);
    p.contract = Players.askingContract(p, 0.9);
    p.contract.years = Math.max(1, p.contract.years - 1);
    L.freeAgents.push(pid);
  }

  // step 5: new season
  function startNewSeason(L) {
    syncIds(L);
    const uid = L.user.teamId;
    // AI fills rosters to 12
    for (let i = 0; i < 6; i++) aiFreeAgency(L, 1);
    for (const t of L.teams) {
      while (t.lineup.length < 12 && t.id !== uid) {
        const fa = L.freeAgents.map(id => L.players[id]).filter(Boolean).sort((a, b) => b.ovr - a.ovr)[0];
        let p = fa;
        if (!p) { p = Players.create({ age: U.randi(22, 30), ovr: U.randi(48, 58) }); L.players[p.id] = p; }
        else L.freeAgents = L.freeAgents.filter(id => id !== p.id);
        p.contract = { salary: MIN_SAL, years: 1 };
        addToTeam(L, p, t);
      }
      // trim oversize AI rosters
      while (t.lineup.length > ROSTER_MAX && t.id !== uid) {
        const worst = roster(L, t).sort((a, b) => Players.value(a) - Players.value(b))[0];
        removeFromTeam(L, worst); L.freeAgents.push(worst.id);
      }
      if (t.id !== uid || L.user.autoLineup) autoLineup(L, t);
      t.w = t.l = t.cw = t.cl = t.hw = t.hl = t.streak = t.pf = t.pa = 0;
      t.last = [];
      t.tierStart = estimateTier(L, t);
    }
    // user roster limits: cut the least valuable players beyond 15
    const ut = L.teams[uid];
    while (ut.lineup.length > ROSTER_MAX + 2) {
      const worst = roster(L, ut).slice().sort((a, b) => Players.value(a) - Players.value(b))[0];
      removeFromTeam(L, worst);
      worst.contract = Players.askingContract(worst, 0.9);
      L.freeAgents.push(worst.id);
      Career.message(L, 'owner', 'ROSTER CUTS', `THE ROSTER WAS OVER THE LIMIT, SO ${Players.fullName(worst).toUpperCase()} WAS RELEASED.`);
    }
    // user roster minimum
    while (ut.lineup.length < ROSTER_MIN) {
      const fa = L.freeAgents.map(id => L.players[id]).filter(Boolean).sort((a, b) => b.ovr - a.ovr)[0];
      if (!fa) break;
      L.freeAgents = L.freeAgents.filter(id => id !== fa.id);
      fa.contract = { salary: MIN_SAL, years: 1 };
      addToTeam(L, fa, ut);
      Career.message(L, 'owner', 'ROSTER FILLED', `THE LEAGUE REQUIRES ${ROSTER_MIN} PLAYERS. ${Players.fullName(fa).toUpperCase()} WAS SIGNED TO A MINIMUM DEAL.`);
    }
    // trim free agent pool (old/bad players retire)
    const fas = L.freeAgents.map(id => L.players[id]).filter(Boolean).sort((a, b) => Players.value(b) - Players.value(a));
    const keep = fas.slice(0, 45);
    for (const p of fas.slice(45)) delete L.players[p.id];
    L.freeAgents = keep.map(p => p.id);
    for (const p of keep) p.contract = Players.askingContract(p, 0.9);
    L.year++;
    L.phase = 'regular';
    L.offStep = null;
    L.playoffs = null;
    L.draft = null;
    L.userBoxes = [];
    genProspects(L);
    makeSchedule(L);
    Career.newSeason(L);
    addNews(L, `THE ${L.year}-${String(L.year + 1).slice(2)} SEASON TIPS OFF!`);
  }

  function estimateTier(L, t) {
    const o = teamOvr(L, t);
    const all = L.teams.map(x => teamOvr(L, x)).sort((a, b) => b - a);
    const rank = all.indexOf(o);
    return rank < 6 ? 5 : rank < 13 ? 4 : rank < 21 ? 3 : rank < 26 ? 2 : 1;
  }

  // ------------------------------------------------------------
  //  trades (user)
  // ------------------------------------------------------------
  // evaluate a trade from AI team perspective. give: user player ids, get: AI player ids
  function evaluateTrade(L, aiTid, give, get) {
    const t = L.teams[aiTid];
    const contender = (t.tierStart || t.tier) >= 4;
    let vIn = give.reduce((s, id) => s + Players.value(L.players[id], contender), 0);
    let vOut = get.reduce((s, id) => s + Players.value(L.players[id], contender), 0);
    // quantity can't buy quality: the best player in the deal carries a premium,
    // and every extra body they must take costs them a roster spot
    const bestIn = Math.max(0, ...give.map(id => L.players[id].ovr));
    const bestOut = Math.max(0, ...get.map(id => L.players[id].ovr));
    if (bestOut - bestIn >= 5) vOut *= 1 + (bestOut - bestIn) * 0.05;
    const extra = give.length - get.length;
    if (extra > 0) vIn -= extra * Math.pow(22, 2.15);
    vIn = Math.max(0, vIn);
    const diffMargin = [1.0, 1.08, 1.16, 1.25][L.settings.difficulty] || 1.08;
    // roster size checks
    const uT = L.teams[L.user.teamId];
    const uSize = uT.lineup.length - give.length + get.length;
    const aSize = t.lineup.length - get.length + give.length;
    // salary matching
    const salIn = give.reduce((s, id) => s + L.players[id].contract.salary, 0);
    const salOut = get.reduce((s, id) => s + L.players[id].contract.salary, 0);
    const uPay = payroll(L, uT) - salIn + salOut;
    const aPay = payroll(L, t) - salOut + salIn;
    let reason = null;
    if (!give.length || !get.length) reason = 'SELECT PLAYERS ON BOTH SIDES';
    else if (uSize > ROSTER_MAX) reason = 'YOUR ROSTER WOULD BE TOO BIG';
    else if (uSize < 8) reason = 'YOUR ROSTER WOULD BE TOO SMALL';
    else if (aSize > ROSTER_MAX + 1) reason = 'THEIR ROSTER WOULD BE TOO BIG';
    else if (aSize < 8) reason = 'THEIR ROSTER WOULD BE TOO SMALL';
    else if (uPay > CAP && salOut > salIn * 1.25 + 0.5) reason = 'SALARIES DO NOT MATCH (CAP)';
    else if (aPay > CAP && salIn > salOut * 1.25 + 0.5) reason = 'THEY CANNOT ABSORB THAT SALARY';
    const ratio = vOut > 0 ? vIn / (vOut * diffMargin) : 0;
    return { ratio, ok: !reason && ratio >= 1, reason, vIn, vOut };
  }

  function executeTrade(L, aiTid, give, get) {
    const t = L.teams[aiTid], u = L.teams[L.user.teamId];
    for (const id of give) { const p = L.players[id]; removeFromTeam(L, p); addToTeam(L, p, t); p.morale = Math.max(30, p.morale - 5); }
    for (const id of get) { const p = L.players[id]; removeFromTeam(L, p); addToTeam(L, p, u); p.morale = 65; }
    autoLineup(L, t);
    if (L.user.autoLineup) autoLineup(L, u);
    addNews(L, `TRADE: ${u.abbr} ACQUIRE ${get.map(id => Players.shortName(L.players[id]).toUpperCase()).join(', ')} FROM ${t.abbr}`);
  }

  return {
    CAP, ROSTER_MAX, ROSTER_MIN, MIN_SAL,
    create, genRoster, roster, payroll, capSpace, autoLineup, teamOvr, teamName, addToTeam, removeFromTeam,
    makeSchedule, standings, confRank, gamesBehind, pct, recordGame, playDay, userGameToday, simOpts,
    startPlayoffs, playoffDay, userSeries, userAlive, currentRound, roundName, nextSeriesGame,
    computeAwards, offseasonDevelop, processContracts, resignPlayer, releaseExpiring, finishResign,
    setupDraft, draftOnTheClock, makePick, aiPickFor, draftAdvance, finishDraft, faInterest, aiFreeAgency,
    signFreeAgent, releasePlayer, startNewSeason, evaluateTrade, executeTrade, addNews, expandBox, compactBox,
    careerTotals, statLine, mvpScore, rookieContract, estimateTier, assignNumber, syncIds, milestoneSteps, REC_CATS,
    isRival(L, a, b) { return isRivalAbbr(L.teams[a].abbr, L.teams[b].abbr); },
  };
})();
