'use strict';
// =====================================================================
//  Career: the user's coaching job. Coach credits, facilities, staff,
//  fans, owner confidence, chemistry, morale, press, inbox, trades offers
// =====================================================================

const Career = (() => {
  const FAC = {
    arena: { name: 'ARENA', desc: ['HOME COURT EDGE AND FAN GROWTH', 'BIGGER CROWDS RAISE FAN SUPPORT'] },
    training: { name: 'TRAINING CENTER', desc: ['FASTER PLAYER DEVELOPMENT', 'MORE IN-SEASON GROWTH'] },
    medical: { name: 'MEDICAL CENTER', desc: ['SHORTER INJURIES', 'FASTER ENERGY RECOVERY'] },
    scouting: { name: 'SCOUTING DEPT', desc: ['ACCURATE DRAFT RATINGS', 'SEE PROSPECT POTENTIAL'] },
  };
  const FAC_COST = [0, 0, 8, 14, 20, 28];
  const STAFF_ROLES = {
    off: { name: 'OFFENSE COACH', desc: 'IMPROVES SHOOTING, PASSING AND HANDLES' },
    def: { name: 'DEFENSE COACH', desc: 'IMPROVES DEFENSE, BLOCKS AND REBOUNDS' },
    dev: { name: 'PLAYER DEV COACH', desc: 'BOOSTS GROWTH OF YOUNG PLAYERS' },
  };

  function genStaff(stars) {
    const [f, l] = Players.genName();
    return { name: f + ' ' + l, stars: stars || U.randi(1, 3), age: U.randi(34, 68) };
  }
  function staffCost(stars) { return Math.max(2, stars * 6 - 4); }

  function init(L, opts) {
    const t = L.teams[opts.teamId];
    L.user = {
      teamId: opts.teamId, coach: opts.coach || 'COACH',
      cc: 12,
      facilities: { arena: U.clamp(t.market, 1, 3), training: 2, medical: 2, scouting: 2 },
      staff: { off: genStaff(2), def: genStaff(2), dev: genStaff(1) },
      staffPool: null,
      fan: 50 + t.market * 5, owner: 62, chem: 65,
      inbox: [], msgId: 1,
      seasons: 0, totalW: 0, totalL: 0, titles: 0, playoffApps: 0,
      autoLineup: true, lastGame: null, pressQueue: null,
      expectation: null, fired: false, dinnerDay: -99, promoDay: -99,
      gameLog: [],
    };
    refreshStaffPool(L);
    newSeasonSetup(L, true);
  }

  function team(L) { return L.teams[L.user.teamId]; }

  // ------------------------------------------------------------
  //  modifiers used by sim / match
  // ------------------------------------------------------------
  function medicalFactor(L) { return [1.3, 1.0, 0.85, 0.7, 0.55][L.user.facilities.medical - 1] || 1; }
  function teamMod(L) {
    const u = L.user;
    const chem = (u.chem - 60) / 1200;
    const staff = (u.staff.off.stars + u.staff.def.stars - 4) * 0.0025;
    return U.clamp(chem + staff, -0.03, 0.035);
  }
  function homeCourtBonus(L) { const u = L.user; return 0.004 + (u.facilities.arena - 1) * 0.002 + (u.fan - 50) * 0.00008; }
  function faBonus(L) { const u = L.user; return (u.facilities.arena - 2) * 3 + (u.fan - 50) / 5 + u.titles * 3 + (u.facilities.training - 2) * 2; }
  function contractMood(L, p) {
    let m = 1.0;
    if (p.morale < 40) m += 0.15;
    else if (p.morale > 80) m -= 0.08;
    if (p.pers === 'Diva') m += 0.1;
    if (p.pers === 'Team Player') m -= 0.05;
    return m;
  }
  function devContext(L, p) {
    const u = L.user;
    const share = p.stats.gp ? (p.stats.min / p.stats.gp) / (L.settings.quarterLen * 4) : 0;
    return {
      training: u.facilities.training,
      offCoach: u.staff.off.stars, defCoach: u.staff.def.stars,
      devCoach: p.age <= 25 ? u.staff.dev.stars : Math.floor(u.staff.dev.stars / 2),
      minutesShare: share,
    };
  }
  function energyRecovery(L) { return 1 + (L.user.facilities.medical - 2) * 0.06; }

  // ------------------------------------------------------------
  //  inbox
  // ------------------------------------------------------------
  function message(L, type, title, text, extra) {
    const m = Object.assign({ id: L.user.msgId++, type, title, text, read: false, year: L.year, day: L.day }, extra || {});
    L.user.inbox.unshift(m);
    if (L.user.inbox.length > 50) L.user.inbox.pop();
    return m;
  }
  function unread(L) { return L.user.inbox.filter(m => !m.read).length; }
  function pendingActions(L) { return L.user.inbox.filter(m => m.choices && !m.resolved); }

  // ------------------------------------------------------------
  //  expectations / season setup
  // ------------------------------------------------------------
  function newSeasonSetup(L, first) {
    const u = L.user;
    const t = team(L);
    const ovrs = L.teams.map(x => ({ id: x.id, o: League.teamOvr(L, x) })).sort((a, b) => b.o - a.o);
    const rank = ovrs.findIndex(x => x.id === t.id) + 1;
    let level, text;
    if (rank <= 4) { level = 5; text = 'REACH THE LEAGUE FINALS'; }
    else if (rank <= 10) { level = 4; text = 'REACH THE CONFERENCE FINALS'; }
    else if (rank <= 17) { level = 2; text = 'MAKE THE PLAYOFFS'; }
    else if (rank <= 23) { level = 1; text = 'WIN AT LEAST 45% OF GAMES'; }
    else { level = 0; text = 'DEVELOP YOUNG TALENT (WIN 30%)'; }
    if (L.settings.playoffTeams === 4 && level >= 2 && level <= 4) level = Math.max(1, level - 1);
    u.expectation = { level, text, rank };
    u.trainUsed = {};
    const greet = first
      ? `WELCOME TO ${League.teamName(t).toUpperCase()}, ${U.coachName(u.coach)}! OUR ROSTER RANKS ${U.ordinal(rank)} IN THE LEAGUE. THIS SEASON I EXPECT YOU TO ${text}. DON'T LET ME DOWN.`
      : `A NEW SEASON BEGINS. OUR ROSTER RANKS ${U.ordinal(rank)} IN THE LEAGUE. MY EXPECTATION: ${text}.`;
    message(L, 'owner', first ? 'WELCOME, COACH' : 'SEASON GOALS', greet);
    // browsers can clear saved data: a yearly nudge to keep a backup file
    if (!first) message(L, 'league', 'BACK UP YOUR CAREER', 'A NEW SEASON IS A GOOD MOMENT TO SAVE A BACKUP FILE: SETTINGS > BACKUP SAVE. IF YOUR BROWSER DATA IS EVER CLEARED, RESTORE SAVE BRINGS YOUR FRANCHISE BACK.');
  }

  function newSeason(L) {
    const u = L.user;
    u.seasons++;
    u.chem = U.clamp(u.chem * 0.6 + 65 * 0.4, 30, 95);
    for (const p of League.roster(L, team(L))) p.morale = U.clamp(Math.round(p.morale * 0.5 + 70 * 0.5), 20, 95);
    refreshStaffPool(L);
    newSeasonSetup(L, false);
    u.seasonIntro = true;
  }

  // ------------------------------------------------------------
  //  after each user game
  // ------------------------------------------------------------
  function afterGame(L, g, res, playoff) {
    const u = L.user;
    const t = team(L);
    const home = g.h === t.id;
    const us = home ? res.home : res.away, them = home ? res.away : res.home;
    const won = us.score > them.score;
    const margin = us.score - them.score;
    const opp = L.teams[home ? g.a : g.h];
    const oppBetter = League.teamOvr(L, opp) - League.teamOvr(L, t);
    // coach credits
    const rival = isRivalAbbr(t.abbr, opp.abbr);
    let cc = won ? (playoff ? 5 : 3) : 1;
    if (won && oppBetter >= 3) cc += 1;
    if (won && !home) cc += 1;
    if (won && margin >= Math.max(8, us.score * 0.18)) cc += 1;
    if (won && rival) cc += 1;
    u.cc += cc;
    if (rival) u.fan = U.clamp(u.fan + (won ? 1.5 : -0.5), 5, 100);
    if (!playoff) { if (won) u.totalW++; else u.totalL++; }
    // fans
    let fan = won ? 1.2 : -1.0;
    if (home) fan += won ? 0.5 : -0.3;
    if (won && oppBetter > 3) fan += 1;
    fan += (u.facilities.arena - 2) * 0.15;
    if (playoff) fan *= 1.6;
    u.fan = U.clamp(u.fan + fan, 5, 100);
    // owner
    const expLvl = u.expectation ? u.expectation.level : 2;
    let own = won ? 0.7 : -0.7;
    if (!won && expLvl >= 4) own -= 0.4;
    if (won && expLvl <= 1) own += 0.4;
    if (playoff) own *= 1.5;
    u.owner = U.clamp(u.owner + own, 0, 100);
    // morale
    const qLen = L.settings.quarterLen * 4;
    const ros = League.roster(L, t);
    const byOvr = ros.slice().sort((a, b) => b.ovr - a.ovr);
    for (const p of ros) {
      const b = us.box[p.id];
      const min = b ? b.min : 0;
      const rank = byOvr.indexOf(p);
      const expect = rank < 5 ? 0.5 : rank < 8 ? 0.22 : 0;
      let d = won ? 1 : -1;
      if (p.pers === 'Competitor') d *= 2;
      if (!p.injury && min / qLen < expect) d -= (p.pers === 'Diva' ? 4 : 2);
      else if (min / qLen >= expect) d += 0.5;
      if (p.pers === 'Laid Back') d *= 0.5;
      p.morale = U.clamp(Math.round(p.morale + d), 0, 100);
      if (p.morale < 22 && !p.unhappyNotified) {
        p.unhappyNotified = true;
        message(L, 'player', 'UNHAPPY PLAYER', `${Players.fullName(p).toUpperCase()} IS UNHAPPY WITH HIS ROLE AND WANTS MORE MINUTES. LOW MORALE HURTS PERFORMANCE AND CHEMISTRY.`);
      } else if (p.morale > 45) p.unhappyNotified = false;
    }
    // chemistry drifts toward average morale (+ leaders)
    const avgMor = ros.reduce((s, p) => s + p.morale, 0) / Math.max(1, ros.length);
    const leaders = ros.filter(p => p.pers === 'Leader').length;
    const target = avgMor + leaders * 3 + (won ? 3 : -2);
    u.chem = U.clamp(u.chem + (target - u.chem) * 0.12, 10, 99);
    // remember last game
    const best = topPerformer(L, us.box);
    u.lastGame = { won, us: us.score, them: them.score, opp: opp.abbr, home, playoff, cc, best, ot: res.ot, rival };
    u.gameLog.unshift({ won, us: us.score, them: them.score, opp: opp.abbr, home, playoff, year: L.year });
    if (u.gameLog.length > 100) u.gameLog.pop();
    // press conference
    u.pressQueue = null;
    const pc = playoff ? 0.55 : 0.32;
    if (Math.random() < pc || (rival && Math.random() < 0.5)) u.pressQueue = makePress(L, { won, margin, t, opp, best, playoff, rival, us: us.score, them: them.score });
    // AI trade offer (regular season, before deadline)
    if (!playoff && L.day < L.tradeDeadlineDay && Math.random() < 0.12) makeTradeOffer(L);
    // milestone messages
    if (!playoff && t.streak === 5) message(L, 'owner', 'ON FIRE', 'FIVE STRAIGHT WINS! THE CITY IS BUZZING. KEEP IT ROLLING, COACH.');
    if (!playoff && t.streak === -5) message(L, 'owner', 'CONCERNED', 'FIVE STRAIGHT LOSSES. I EXPECT A TURNAROUND, AND FAST.');
    if (!playoff && L.day === L.tradeDeadlineDay - 2) message(L, 'league', 'TRADE DEADLINE', 'THE TRADE DEADLINE IS IN 2 GAMES. MAKE YOUR MOVES NOW.');
    if (typeof Ach !== 'undefined') Ach.career(L, won);
    return cc;
  }

  function topPerformer(L, box) {
    let best = null, bv = -1;
    for (const pid in box) {
      const b = box[pid];
      const v = b.pts + (b.oreb + b.dreb) * 1.1 + b.ast * 1.4 + b.stl * 2 + b.blk * 2;
      if (v > bv) { bv = v; best = { pid: +pid, pts: b.pts, reb: b.oreb + b.dreb, ast: b.ast }; }
    }
    return best;
  }

  // ------------------------------------------------------------
  //  press conferences
  // ------------------------------------------------------------
  function makePress(L, c) {
    const t = c.t;
    const ros = League.roster(L, t);
    const star = ros.slice().sort((a, b) => b.ovr - a.ovr)[0];
    const bp = c.best ? L.players[c.best.pid] : null;
    const special = [];
    if (c.rival) special.push({
      q: c.won ? `YOU BEAT YOUR RIVALS, THE ${c.opp.name.toUpperCase()}. HOW SWEET IS THAT?` : `A LOSS TO YOUR RIVALS, THE ${c.opp.name.toUpperCase()}. HOW DOES THAT FEEL?`,
      a: c.won ? [['THIS ONE IS FOR OUR FANS.', { fan: 4 }], ['JUST ANOTHER GAME TO US.', { chem: 2, fan: -1 }], ['WE OWN THEM NOW.', { fan: 3, chem: 1, owner: -1 }]]
        : [['IT STINGS. WE WILL REMEMBER THIS.', { chem: 3 }], ['THEY WERE BETTER TONIGHT. CREDIT TO THEM.', { owner: 1 }], ['WAIT UNTIL NEXT TIME.', { fan: 2, chem: 1 }]],
    });
    const hurt = ros.slice(0, 5).find(p => p.injury && p.injury.games >= 3);
    if (hurt) special.push({
      q: `HOW DO YOU GET BY WITHOUT ${hurt.last.toUpperCase()}?`,
      a: [['NEXT MAN UP. NO EXCUSES.', { chem: 3 }], ['WE MAY NEED TO MAKE A MOVE.', { owner: 1, chem: -2 }], [`${hurt.last.toUpperCase()} WILL COME BACK STRONGER.`, { player: [hurt.id, 6] }]],
    });
    if (bp && (bp.exp || 0) === 0 && c.best.pts >= Math.max(8, L.settings.quarterLen * 4 * 0.8)) special.push({
      q: `THE ROOKIE ${bp.last.toUpperCase()} PLAYED BEYOND HIS YEARS TONIGHT. YOUR THOUGHTS?`,
      a: [['HE IS A FUTURE STAR.', { player: [bp.id, 8], chem: -1 }], ['CREDIT TO OUR DEVELOPMENT STAFF.', { chem: 2 }], ['HE STILL HAS A LOT TO LEARN.', { player: [bp.id, -3], owner: 1 }]],
    });
    if (c.won && c.them <= Math.max(14, L.settings.quarterLen * 4 * 2.6)) special.push({
      q: `YOUR DEFENSE HELD THEM TO ${c.them} POINTS. WHAT IS THE SECRET?`,
      a: [['EFFORT AND COMMUNICATION.', { chem: 3 }], ['WE STUDIED THEIR TAPE ALL WEEK.', { owner: 2 }], ['HONESTLY? THEY JUST MISSED SHOTS.', { chem: 1, fan: -1 }]],
    });
    const cy = ros.slice(0, 6).find(p => p.contract.years <= 1 && p.ovr >= 74);
    if (cy && !c.playoff && L.phase === 'regular' && Math.random() < 0.5) special.push({
      q: `${cy.last.toUpperCase()} IS IN A CONTRACT YEAR. WILL YOU EXTEND HIM?`,
      a: [['WE WANT HIM HERE LONG TERM.', { player: [cy.id, 8], owner: -1 }], ['WE WILL TALK AFTER THE SEASON.', { player: [cy.id, -3] }], ['BUSINESS IS BUSINESS.', { player: [cy.id, -6], owner: 2 }]],
    });
    if (L.user.fan < 35) special.push({
      q: 'FAN SUPPORT IS SLIPPING. WHAT DO YOU SAY TO THE FANS?',
      a: [['WE OWE THEM BETTER. WE WILL DELIVER.', { fan: 4, chem: 1 }], ['WINNING WILL BRING THEM BACK.', { owner: 1 }], ['TRUE FANS STICK AROUND.', { fan: -3, chem: 2 }]],
    });
    if (L.phase === 'regular' && L.day > L.schedule.length * 0.7) {
      const st = League.standings(L, t.conf);
      const rank = st.indexOf(t) + 1, cut = L.settings.playoffTeams;
      if (Math.abs(rank - cut) <= 2) special.push({
        q: 'THE PLAYOFF RACE IS TIGHT. FEELING THE PRESSURE?',
        a: [['PRESSURE IS A PRIVILEGE.', { chem: 2, fan: 1 }], ['WE CONTROL OUR OWN DESTINY.', { owner: 1, chem: 1 }], ['ASK ME AGAIN IN TWO WEEKS.', { fan: -1 }]],
      });
    }
    if (special.length && Math.random() < 0.75) return U.pick(special);
    const pool = [];
    if (c.playoff) pool.push({
      q: 'PLAYOFF BASKETBALL! HOW IS THE LOCKER ROOM FEELING?',
      a: [['WE ARE HUNGRY. NOBODY OUTWORKS US.', { chem: 3 }], ['THIS IS WHAT WE PLAYED ALL YEAR FOR.', { fan: 3 }], ['WE ARE THE FAVORITES. PERIOD.', { fan: 2, owner: 2, chem: -2 }]],
    });
    if (c.won && c.margin >= 12) pool.push({
      q: `YOU WON BY ${c.margin}. WERE YOU RUNNING UP THE SCORE?`,
      a: [['WE PLAY HARD FOR FOUR QUARTERS.', { chem: 2, fan: 1 }], ['OUR BENCH NEEDED THE REPS.', { bench: 4 }], ['THEY WILL REMEMBER THIS ONE.', { fan: 3, owner: -1 }]],
    });
    if (c.won) pool.push({
      q: 'BIG WIN TONIGHT. WHAT WAS THE KEY?',
      a: [['OUR DEFENSE WON THIS GAME.', { chem: 3 }], [`${star.last.toUpperCase()} WAS UNSTOPPABLE.`, { star: 8, chem: -1 }], ['THE FANS CARRIED US TONIGHT.', { fan: 4 }]],
    });
    if (!c.won) pool.push({
      q: 'TOUGH LOSS. WHAT WENT WRONG OUT THERE?',
      a: [['THAT IS ON ME. I WILL BE BETTER.', { chem: 4, owner: -1 }], ['WE DID NOT PLAY HARD ENOUGH.', { chem: -3, owner: 2, fan: 1 }], ['THE REFS DECIDED THAT GAME.', { fan: 2, owner: -2, cc: -2, note: 'LEAGUE FINE: -2 CC' }]],
    });
    if (t.streak <= -3) pool.push({
      q: `YOU HAVE LOST ${-t.streak} STRAIGHT. IS YOUR JOB IN DANGER?`,
      a: [['I HAVE FULL FAITH IN THIS GROUP.', { chem: 4, owner: -2 }], ['CHANGES ARE COMING. SOON.', { owner: 3, chem: -4 }], ['NO COMMENT.', { fan: -2 }]],
    });
    if (t.streak >= 4) pool.push({
      q: `${t.streak} STRAIGHT WINS! ARE YOU THE TEAM TO BEAT?`,
      a: [['WE ARE CHAMPIONSHIP CONTENDERS.', { fan: 4, owner: 2, chem: -1 }], ['ONE GAME AT A TIME.', { chem: 2 }], ['NOBODY BELIEVED IN US.', { chem: 3, fan: 1 }]],
    });
    if (bp && c.best.pts >= Math.max(12, L.settings.quarterLen * 4 * 1.1)) pool.push({
      q: `${bp.last.toUpperCase()} SCORED ${c.best.pts} TONIGHT. IS HE THE BEST IN THE LEAGUE?`,
      a: [['WITHOUT A DOUBT.', { player: [bp.id, 10], chem: -2 }], ['IT IS A TEAM GAME.', { chem: 3, player: [bp.id, -3] }], ['THERE IS STILL ROOM TO GROW.', { player: [bp.id, -5], owner: 1 }]],
    });
    if (!c.playoff && L.day < L.tradeDeadlineDay) {
      const cand = League.roster(L, t).slice(1, 7);
      const tp = U.pick(cand);
      if (tp) pool.push({
        q: `RUMORS SAY YOU ARE SHOPPING ${tp.last.toUpperCase()}. TRUE?`,
        a: [[`${tp.last.toUpperCase()} IS NOT GOING ANYWHERE.`, { player: [tp.id, 10] }], ['EVERYONE HAS A PRICE.', { player: [tp.id, -10], owner: 2 }], ['I DO NOT COMMENT ON RUMORS.', {}]],
      });
    }
    pool.push({
      q: `ANY MESSAGE FOR ${c.opp.city.toUpperCase()} FANS?`,
      a: [['WE WILL BE BACK. COUNT ON IT.', { fan: 2, chem: 1 }], ['RESPECT TO THEM. GREAT BUILDING.', { owner: 1 }], ['THEY SHOULD BE WORRIED.', { fan: 3, chem: 2, owner: -1 }]],
    });
    const pick = U.pick(pool.slice(0, Math.min(pool.length, 3)));
    return pick;
  }

  function answerPress(L, press, idx) {
    const u = L.user;
    const eff = press.a[idx][1];
    const out = [];
    const t = team(L);
    if (eff.chem) { u.chem = U.clamp(u.chem + eff.chem, 5, 99); out.push(['CHEMISTRY', eff.chem]); }
    if (eff.fan) { u.fan = U.clamp(u.fan + eff.fan, 5, 100); out.push(['FANS', eff.fan]); }
    if (eff.owner) { u.owner = U.clamp(u.owner + eff.owner, 0, 100); out.push(['OWNER', eff.owner]); }
    if (eff.cc) { u.cc = Math.max(0, u.cc + eff.cc); out.push(['CC', eff.cc]); }
    if (eff.star) {
      const star = League.roster(L, t).slice().sort((a, b) => b.ovr - a.ovr)[0];
      if (star) { star.morale = U.clamp(star.morale + eff.star, 0, 100); out.push([star.last.toUpperCase() + ' MORALE', eff.star]); }
    }
    if (eff.player) {
      const p = L.players[eff.player[0]];
      if (p) { p.morale = U.clamp(p.morale + eff.player[1], 0, 100); out.push([p.last.toUpperCase() + ' MORALE', eff.player[1]]); }
    }
    if (eff.bench) {
      for (const p of League.roster(L, t).slice(5)) p.morale = U.clamp(p.morale + eff.bench, 0, 100);
      out.push(['BENCH MORALE', eff.bench]);
    }
    u.pressQueue = null;
    return out;
  }

  // ------------------------------------------------------------
  //  AI trade offers
  // ------------------------------------------------------------
  function makeTradeOffer(L) {
    const t = team(L);
    const mine = League.roster(L, t).filter(p => !p.injury).slice(0, 10);
    if (mine.length < 6) return;
    const target = U.pick(mine.slice(0, 8));
    const others = L.teams.filter(x => x.id !== t.id);
    const ai = U.pick(others);
    const vT = Players.value(target);
    const cands = League.roster(L, ai).filter(p => !p.injury);
    // find 1-2 players with combined value slightly below target (AI wants a small win)
    let best = null, bestDiff = Infinity;
    for (let i = 0; i < cands.length; i++) {
      for (let j = i; j < cands.length; j++) {
        const pkg = i === j ? [cands[i]] : [cands[i], cands[j]];
        const v = pkg.reduce((s, p) => s + Players.value(p), 0);
        const ratio = vT / v;
        if (ratio < 1.0 || ratio > 1.3) continue;
        const sal = pkg.reduce((s, p) => s + p.contract.salary, 0);
        if (Math.abs(sal - target.contract.salary) > Math.max(4, target.contract.salary * 0.3)) continue;
        if (t.lineup.length - 1 + pkg.length > League.ROSTER_MAX) continue;
        const d = Math.abs(ratio - 1.12);
        if (d < bestDiff) { bestDiff = d; best = pkg; }
      }
    }
    if (!best) return;
    const names = best.map(p => `${Players.fullName(p).toUpperCase()} (${p.pos} ${p.ovr})`).join(' AND ');
    message(L, 'trade', 'TRADE OFFER: ' + ai.abbr,
      `THE ${League.teamName(ai).toUpperCase()} OFFER ${names} FOR ${Players.fullName(target).toUpperCase()} (${target.pos} ${target.ovr}).`,
      { choices: ['ACCEPT', 'DECLINE'], trade: { ai: ai.id, give: [target.id], get: best.map(p => p.id) } });
  }

  function resolveTrade(L, msg, accept) {
    // a full roster keeps the offer open: release someone, then accept
    if (accept && msg.trade) {
      const t = team(L), tr = msg.trade;
      if (t.lineup.length - tr.give.length + tr.get.length > League.ROSTER_MAX) return 'full';
    }
    msg.resolved = true; msg.read = true;
    if (!accept) { msg.result = 'DECLINED'; return false; }
    const tr = msg.trade;
    const t = team(L);
    const valid = tr.give.every(id => L.players[id] && L.players[id].teamId === t.id) && tr.get.every(id => L.players[id] && L.players[id].teamId === tr.ai);
    if (!valid || L.phase !== 'regular' || L.day >= L.tradeDeadlineDay) { msg.result = 'OFFER EXPIRED'; return false; }
    League.executeTrade(L, tr.ai, tr.give, tr.get);
    msg.result = 'ACCEPTED';
    return true;
  }

  // ------------------------------------------------------------
  //  staff & facilities & actions
  // ------------------------------------------------------------
  function refreshStaffPool(L) {
    const pool = {};
    for (const role in STAFF_ROLES) pool[role] = [genStaff(U.randi(1, 3)), genStaff(U.randi(2, 4)), genStaff(U.randi(3, 5))];
    L.user.staffPool = pool;
  }
  function hireStaff(L, role, idx) {
    const u = L.user;
    const s = u.staffPool[role][idx];
    const cost = staffCost(s.stars);
    if (u.cc < cost) return false;
    u.cc -= cost;
    const old = u.staff[role];
    u.staff[role] = s;
    u.staffPool[role][idx] = old;
    if (s.stars >= 5 && typeof Ach !== 'undefined') Ach.unlock('staff');
    return true;
  }
  function upgradeFacility(L, key) {
    const u = L.user;
    const lvl = u.facilities[key];
    if (lvl >= 5) return false;
    const cost = FAC_COST[lvl + 1];
    if (u.cc < cost) return false;
    u.cc -= cost;
    u.facilities[key]++;
    if (key === 'arena') u.fan = U.clamp(u.fan + 4, 0, 100);
    if (u.facilities[key] >= 5 && typeof Ach !== 'undefined') Ach.unlock('facility');
    return true;
  }
  function trainPlayer(L, p, key) {
    const u = L.user;
    const used = u.trainUsed[p.id] || 0;
    if (used >= 3) return { ok: false, why: 'MAX 3 SESSIONS PER SEASON' };
    if (p.r[key] >= 99) return { ok: false, why: 'ALREADY MAXED' };
    const cost = Players.trainCost(p, key);
    if (u.cc < cost) return { ok: false, why: 'NOT ENOUGH CC' };
    u.cc -= cost;
    const gain = U.randi(1, 2) + (u.facilities.training >= 4 ? 1 : 0);
    p.r[key] = Math.min(99, p.r[key] + gain);
    p.ovr = Players.calcOvr(p);
    if (p.pot < p.ovr) p.pot = p.ovr;
    u.trainUsed[p.id] = used + 1;
    return { ok: true, gain, cost };
  }
  function teamDinner(L) {
    const u = L.user;
    if (u.cc < 5) return false;
    u.cc -= 5;
    for (const p of League.roster(L, team(L))) p.morale = U.clamp(p.morale + 7, 0, 100);
    u.chem = U.clamp(u.chem + 5, 0, 99);
    u.dinnerDay = L.day + L.year * 1000;
    return true;
  }
  function promoNight(L) {
    const u = L.user;
    if (u.cc < 4) return false;
    u.cc -= 4;
    u.fan = U.clamp(u.fan + 6, 0, 100);
    u.promoDay = L.day + L.year * 1000;
    return true;
  }

  // ------------------------------------------------------------
  //  season review (after finals)
  // ------------------------------------------------------------
  function achievedLevel(L) {
    const t = team(L);
    const P = L.playoffs;
    const wp = League.pct(t);
    let lvl = wp >= 0.45 ? 1 : wp >= 0.3 ? 0.5 : 0;
    if (!P) return lvl;
    const rounds = P.rounds.length;
    for (let r = 0; r < rounds; r++) {
      const s = P.rounds[r].find(x => x.hi === t.id || x.lo === t.id);
      if (!s) continue;
      const fromEnd = rounds - 1 - r;
      if (s.winner === t.id) lvl = fromEnd === 0 ? 6 : Math.max(lvl, 6 - fromEnd);
      else lvl = Math.max(lvl, fromEnd === 0 ? 5 : 5 - fromEnd);
    }
    return lvl;
  }

  function seasonReview(L) {
    const u = L.user;
    const t = team(L);
    const exp = u.expectation ? u.expectation.level : 2;
    const got = achievedLevel(L);
    const champion = L.playoffs && L.playoffs.champion === t.id;
    let delta = (got - exp) * 11;
    if (champion) delta = Math.max(delta, 25);
    u.owner = U.clamp(u.owner + delta, 0, 100);
    let bonus = Math.max(0, Math.round(got * 3));
    if (champion) { bonus += 20; u.titles++; }
    u.cc += bonus;
    if (L.user.madePlayoffs) u.playoffApps++;
    const res = t.history[0] ? t.history[0].result : '';
    L.history.userSeasons.unshift({ year: L.year, team: t.abbr, w: t.w, l: t.l, result: res, champion });
    u.lastReview = { exp, got, delta: Math.round(delta), bonus, champion, result: res };
    let text;
    if (champion) text = `CHAMPIONS!!! YOU HAVE BROUGHT A TITLE TO ${t.city.toUpperCase()}. THE CITY IS YOURS, COACH. BONUS: +${bonus} CC.`;
    else if (got >= exp) text = `A SUCCESSFUL SEASON. YOU MET MY EXPECTATIONS (${u.expectation.text}). BONUS: +${bonus} CC.`;
    else if (u.owner >= 25) text = `A DISAPPOINTING SEASON. I EXPECTED YOU TO ${u.expectation.text}. YOU ARE ON THIN ICE.`;
    else text = `I EXPECTED YOU TO ${u.expectation.text}. THIS IS UNACCEPTABLE.`;
    message(L, 'owner', 'SEASON REVIEW', text);
    u.fired = u.owner < 20 && !champion;
    if (typeof Ach !== 'undefined') Ach.season(L);
  }

  function jobOffers(L) {
    const cur = L.user.teamId;
    const ranked = L.teams.filter(t => t.id !== cur).map(t => ({ t, o: League.teamOvr(L, t) })).sort((a, b) => a.o - b.o);
    return U.shuffle(ranked.slice(0, 10)).slice(0, 3).map(x => x.t.id);
  }
  function takeJob(L, tid) {
    const u = L.user;
    u.teamId = tid;
    const t = team(L);
    u.owner = 55; u.fired = false;
    u.fan = 45 + t.market * 5;
    u.facilities = { arena: U.clamp(t.market, 1, 3), training: U.randi(1, 3), medical: U.randi(1, 3), scouting: U.randi(1, 3) };
    u.chem = 60;
    u.inbox = [];
    message(L, 'owner', 'NEW JOB', `WELCOME TO ${League.teamName(t).toUpperCase()}, ${U.coachName(u.coach)}. EVERYONE DESERVES A SECOND CHANCE. MAKE THE MOST OF IT.`);
  }

  return {
    FAC, FAC_COST, STAFF_ROLES, init, team, medicalFactor, teamMod, homeCourtBonus, faBonus, contractMood, devContext,
    energyRecovery, message, unread, pendingActions, newSeason, afterGame, answerPress, resolveTrade,
    refreshStaffPool, hireStaff, staffCost, upgradeFacility, trainPlayer, teamDinner, promoNight,
    seasonReview, achievedLevel, jobOffers, takeJob, topPerformer,
  };
})();
