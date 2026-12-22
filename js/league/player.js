'use strict';
// =====================================================================
//  Players: generation, ratings, overall, contracts, development
// =====================================================================

const Players = (() => {
  const POS = ['PG', 'SG', 'SF', 'PF', 'C'];
  const KEYS = ['ins', 'mid', 'thr', 'ft', 'pas', 'hnd', 'spd', 'ath', 'pdef', 'idef', 'stl', 'blk', 'reb', 'sta'];
  const LABEL = {
    ins: 'INSIDE', mid: 'MID-RANGE', thr: '3-POINT', ft: 'FREE THROW', pas: 'PASSING', hnd: 'HANDLES',
    spd: 'SPEED', ath: 'ATHLETICISM', pdef: 'PERIMETER D', idef: 'INTERIOR D', stl: 'STEALING', blk: 'BLOCKING',
    reb: 'REBOUNDING', sta: 'STAMINA',
  };
  const SHORT = { ins: 'INS', mid: 'MID', thr: '3PT', ft: 'FT', pas: 'PAS', hnd: 'HND', spd: 'SPD', ath: 'ATH', pdef: 'PDF', idef: 'IDF', stl: 'STL', blk: 'BLK', reb: 'REB', sta: 'STA' };

  const OVR_W = {
    PG: { thr: .14, mid: .09, ins: .08, ft: .02, pas: .19, hnd: .16, spd: .11, ath: .04, pdef: .10, stl: .05, reb: .02 },
    SG: { thr: .20, mid: .13, ins: .10, ft: .03, pas: .07, hnd: .10, spd: .09, ath: .07, pdef: .12, stl: .05, reb: .04 },
    SF: { thr: .13, mid: .11, ins: .14, ft: .02, pas: .06, hnd: .06, spd: .07, ath: .11, pdef: .12, idef: .05, stl: .04, reb: .09 },
    PF: { thr: .06, mid: .09, ins: .17, ft: .02, pas: .05, hnd: .03, spd: .04, ath: .11, pdef: .06, idef: .13, blk: .07, reb: .17 },
    C: { thr: .02, mid: .04, ins: .20, ft: .01, pas: .05, ath: .09, spd: .02, idef: .20, blk: .14, reb: .23 },
  };

  // archetype profiles: [ins, mid, thr, ft, pas, hnd, spd, ath, pdef, idef, stl, blk, reb, sta]
  const ARCH = {
    PG: [
      ['Floor General', [.80, .90, .92, .95, 1.12, 1.08, 1.0, .80, .88, .45, .95, .30, .50, 1.0]],
      ['Scoring Guard', [.88, 1.0, 1.06, 1.02, .95, 1.05, 1.02, .88, .82, .45, .88, .30, .50, .98]],
      ['Defensive Guard', [.82, .85, .88, .88, .98, .95, 1.05, .92, 1.10, .55, 1.10, .38, .55, 1.02]],
    ],
    SG: [
      ['Sharpshooter', [.78, 1.02, 1.12, 1.05, .85, .90, .95, .82, .85, .45, .85, .35, .55, .98]],
      ['Slasher', [1.08, .90, .85, .90, .85, .98, 1.05, 1.08, .90, .52, .90, .45, .62, 1.0]],
      ['3-and-D', [.82, .88, 1.04, .92, .80, .85, .98, .92, 1.08, .60, 1.0, .45, .60, 1.0]],
    ],
    SF: [
      ['Two-Way Wing', [.95, .95, .95, .92, .85, .85, .95, .98, 1.02, .78, .92, .60, .80, 1.0]],
      ['Point Forward', [.95, .95, .90, .90, 1.05, .98, .92, .95, .88, .70, .88, .55, .85, 1.0]],
      ['High Flyer', [1.08, .88, .85, .85, .80, .88, 1.02, 1.15, .92, .72, .90, .72, .85, 1.0]],
    ],
    PF: [
      ['Stretch Four', [.90, 1.0, 1.0, .95, .80, .72, .85, .88, .82, .88, .75, .72, .95, .98]],
      ['Power Forward', [1.08, .85, .65, .80, .78, .65, .82, 1.0, .78, 1.0, .70, .85, 1.08, 1.0]],
      ['Athletic Four', [1.05, .80, .72, .78, .75, .70, .92, 1.12, .88, .98, .82, .92, 1.02, 1.0]],
    ],
    C: [
      ['Rim Protector', [1.0, .65, .40, .70, .72, .50, .75, 1.0, .65, 1.12, .65, 1.15, 1.10, .98]],
      ['Post Scorer', [1.12, .85, .50, .78, .82, .55, .72, .90, .62, 1.0, .62, .95, 1.08, .98]],
      ['Stretch Big', [.95, .95, .92, .85, .85, .55, .72, .85, .65, .98, .62, .95, 1.0, .98]],
    ],
  };

  const PERSONALITIES = ['Leader', 'Team Player', 'Competitor', 'Worker', 'Laid Back', 'Diva', 'Hothead'];
  const PERS_W = [10, 30, 22, 14, 10, 8, 6];
  const PERS_DESC = {
    'Leader': 'BOOSTS TEAM CHEMISTRY',
    'Team Player': 'HAPPY IN ANY ROLE',
    'Competitor': 'PLAYS BIG WHEN IT MATTERS',
    'Worker': 'DEVELOPS FASTER',
    'Laid Back': 'MORALE RARELY CHANGES',
    'Diva': 'WANTS STAR MINUTES AND SHOTS',
    'Hothead': 'EMOTIONAL, FOUL PRONE',
  };

  let nextId = 1;
  function setNextId(n) { nextId = n; }
  function getNextId() { return nextId; }

  function emptyStats() {
    return { gp: 0, gs: 0, min: 0, pts: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, pf: 0, dunks: 0 };
  }

  const PACK = ['gp', 'gs', 'min', 'pts', 'oreb', 'dreb', 'ast', 'stl', 'blk', 'tov', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'pf', 'dunks'];
  function packStats(s) { return PACK.map(k => Math.round((s[k] || 0) * 10) / 10); }
  function unpackStats(a) { const s = emptyStats(); if (!a) return s; PACK.forEach((k, i) => { s[k] = a[i] || 0; }); return s; }

  function calcOvr(p) {
    const w = OVR_W[p.pos];
    let s = 0;
    for (const k in w) s += w[k] * p.r[k];
    return Math.round(U.clamp(s, 25, 99));
  }

  function stars(ovr) {
    // 0.5 .. 5 stars
    return U.clamp(Math.round((ovr - 47) / 9 * 2) / 2, 0.5, 5);
  }

  function heightFor(pos) {
    const base = { PG: 74, SG: 77, SF: 79.5, PF: 81.5, C: 83.5 }[pos];
    return Math.round(U.clamp(U.gauss(base, 1.4), base - 3, base + 3.5));
  }

  function randomLooks() {
    return {
      skin: U.wpick([0, 1, 2, 3, 4, 5], (i) => [8, 10, 12, 22, 26, 22][i]),
      hair: U.randi(0, 9),
      hairColor: U.wpick([0, 1, 2, 3, 4], (i) => [70, 14, 6, 6, 4][i]),
      beard: U.wpick([0, 1, 2, 3, 4], (i) => [40, 18, 18, 16, 8][i]),
      headband: U.chance(0.12),
      sleeve: U.chance(0.14),
      shoe: U.randi(0, 4),
    };
  }

  function genName() {
    for (let i = 0; i < 20; i++) {
      const f = U.pick(FIRST_NAMES), l = U.pick(LAST_NAMES);
      if (!NAME_BLOCKLIST.has((f + ' ' + l).toUpperCase())) return [f, l];
    }
    return [U.pick(FIRST_NAMES), U.pick(LAST_NAMES)];
  }

  function fitRatings(p, target, profile) {
    const w = OVR_W[p.pos];
    // amplify archetype strengths and weaknesses
    const prof = profile.map(v => Math.pow(v, 1.6));
    let wp = 0;
    KEYS.forEach((k, i) => { if (w[k]) wp += w[k] * prof[i]; });
    const base = target / wp;
    KEYS.forEach((k, i) => {
      p.r[k] = Math.round(U.clamp(base * prof[i] + U.gauss(0, 3.5), 25, 99));
    });
    for (let it = 0; it < 10; it++) {
      const diff = target - calcOvr(p);
      if (Math.abs(diff) < 0.6) break;
      let room = 0;
      KEYS.forEach((k, i) => { if (w[k] && p.r[k] > 25 && p.r[k] < 99) room += w[k] * prof[i]; });
      if (room <= 0.01) break;
      KEYS.forEach((k, i) => {
        if (!w[k] || p.r[k] <= 25 || p.r[k] >= 99) return;
        p.r[k] = Math.round(U.clamp(p.r[k] + diff * prof[i] / room * w[k] / w[k], 25, 99));
      });
    }
    // stamina and free throws are independent-ish traits
    p.r.sta = Math.round(U.clamp(U.gauss(74, 9) + (target - 70) * 0.25, 45, 97));
    p.r.ft = Math.round(U.clamp((p.r.mid + p.r.thr) / 2 + U.gauss(4, 7), 35, 95));
  }

  // create a player. opts: { pos, age, ovr, pot }
  function create(opts = {}) {
    const pos = opts.pos || U.pick(POS);
    const age = opts.age || U.randi(20, 33);
    const [first, last] = genName();
    const arch = U.pick(ARCH[pos]);
    const p = {
      id: nextId++,
      first, last, pos, age,
      height: heightFor(pos),
      arch: arch[0],
      r: {},
      ovr: 0, pot: 0,
      contract: { salary: 1, years: 1 },
      teamId: -1,
      num: 0,
      morale: 70,
      injury: null,
      pers: U.wpick(PERSONALITIES, (x, i) => PERS_W[i]),
      clutch: U.chance(0.1),
      looks: randomLooks(),
      stats: emptyStats(),
      pstats: emptyStats(),
      career: [],
      awards: [],
      trainedThisSeason: 0,
      exp: 0,
      draft: null,
      college: U.pick(COLLEGES),
      prevOvr: 0,
    };
    // height affects archetype a bit
    const target = opts.ovr != null ? opts.ovr : U.randi(55, 80);
    fitRatings(p, target, arch[1]);
    if (p.height >= 84) { p.r.blk = Math.min(99, p.r.blk + 4); p.r.reb = Math.min(99, p.r.reb + 3); p.r.spd = Math.max(25, p.r.spd - 4); }
    if (p.height <= 73) { p.r.spd = Math.min(99, p.r.spd + 4); p.r.hnd = Math.min(99, p.r.hnd + 3); }
    p.ovr = calcOvr(p);
    p.prevOvr = p.ovr;
    p.pot = opts.pot != null ? Math.max(p.ovr, opts.pot) : genPot(p.ovr, age);
    p.contract = { salary: marketSalary(p), years: U.randi(1, age < 26 ? 5 : age < 31 ? 4 : 2) };
    return p;
  }

  function genPot(ovr, age) {
    const g = { 19: [8, 26], 20: [6, 22], 21: [5, 18], 22: [3, 14], 23: [2, 10], 24: [1, 7], 25: [0, 4] }[age] || [0, 2];
    return Math.min(99, ovr + U.randi(g[0], g[1]));
  }

  // ---------- money ----------
  function marketSalary(p) {
    const ovr = p.ovr;
    let s = 1.2 + 46 * Math.pow(U.clamp((ovr - 52) / 44, 0, 1), 2.4);
    if (p.age <= 23 && p.pot > ovr + 6) s *= 1.12;
    if (p.age >= 32) s *= 0.85;
    if (p.age >= 35) s *= 0.75;
    return Math.round(U.clamp(s, 1.1, 52) * 10) / 10;
  }

  function askingContract(p, mood = 1) {
    // mood > 1 => wants more
    let sal = marketSalary(p) * mood * U.rand(0.95, 1.12);
    sal = Math.round(U.clamp(sal, 1.1, 55) * 10) / 10;
    let years = p.age <= 24 ? U.randi(3, 5) : p.age <= 29 ? U.randi(2, 5) : p.age <= 32 ? U.randi(1, 3) : U.randi(1, 2);
    return { salary: sal, years };
  }

  // trade/roster value (higher = better)
  function value(p, forContender = false) {
    let v = Math.pow(Math.max(0, p.ovr - 40), 2.15);
    let ageF = 1;
    if (p.age <= 22) ageF = 1.25 + (p.pot - p.ovr) * 0.02;
    else if (p.age <= 25) ageF = 1.12 + (p.pot - p.ovr) * 0.012;
    else if (p.age <= 29) ageF = 1;
    else if (p.age <= 31) ageF = forContender ? 0.95 : 0.82;
    else if (p.age <= 33) ageF = forContender ? 0.8 : 0.6;
    else ageF = forContender ? 0.6 : 0.4;
    v *= ageF;
    // contract efficiency: overpaid players are less valuable
    const fair = marketSalary(p);
    const over = p.contract.salary - fair;
    v -= over * 6 * Math.max(1, p.contract.years * 0.6);
    if (p.injury && p.injury.games > 10) v *= 0.85;
    return Math.max(1, v);
  }

  // ---------- traits (computed from ratings) ----------
  function traits(p) {
    const r = p.r, t = [];
    if (r.thr >= 86) t.push('SHARPSHOOTER');
    if (r.ins >= 86 && r.ath >= 80) t.push('SLASHER');
    if (r.ath >= 88) t.push('HIGH FLYER');
    if (r.pas >= 86) t.push('FLOOR GENERAL');
    if (r.hnd >= 88) t.push('ANKLE BREAKER');
    if (r.pdef >= 86) t.push('LOCKDOWN');
    if (r.blk >= 86) t.push('RIM PROTECTOR');
    if (r.reb >= 88) t.push('GLASS CLEANER');
    if (r.stl >= 86) t.push('PICKPOCKET');
    if (r.sta >= 92) t.push('IRON MAN');
    if (r.ft >= 90) t.push('AUTOMATIC');
    if (p.clutch) t.push('CLUTCH');
    return t;
  }

  // ---------- development ----------
  // ctx: { training: 1..5, offCoach: 0..5, defCoach: 0..5, devCoach: 0..5, minutesShare: 0..1 }
  function develop(p, ctx = {}) {
    const age = p.age;
    let base;
    if (age <= 20) base = U.rand(2, 7);
    else if (age <= 22) base = U.rand(1, 6);
    else if (age <= 24) base = U.rand(0, 4.5);
    else if (age <= 26) base = U.rand(-0.5, 3);
    else if (age <= 28) base = U.rand(-1, 1.8);
    else if (age <= 30) base = U.rand(-2, 0.8);
    else if (age <= 32) base = U.rand(-3.5, 0.2);
    else if (age <= 34) base = U.rand(-5, -0.5);
    else base = U.rand(-7, -1.5);
    const gap = p.pot - p.ovr;
    if (base > 0) base *= U.clamp(0.35 + gap / 14, 0.25, 1.25);
    if (gap <= 0 && base > 0) base *= 0.3;
    if (p.pers === 'Worker') base += 0.8;
    if (p.pers === 'Laid Back') base -= 0.4;
    const tr = (ctx.training || 1) - 1;          // 0..4
    const dev = (ctx.devCoach || 0);
    if (base > -3) base += tr * 0.35 + dev * 0.2;
    if (ctx.minutesShare != null) base += (ctx.minutesShare - 0.4) * 1.5;
    const before = p.ovr;
    for (const k of KEYS) {
      let d = base * U.rand(0.4, 1.5) + U.gauss(0, 1.2);
      if ((k === 'spd' || k === 'ath') && age >= 29) d -= U.rand(0.5, 2.5);
      if ((k === 'thr' || k === 'mid' || k === 'ft' || k === 'pas') && age >= 27 && age <= 32) d += U.rand(0, 1.2);
      if ((k === 'thr' || k === 'mid' || k === 'ft' || k === 'ins' || k === 'pas' || k === 'hnd') && ctx.offCoach) d += ctx.offCoach * 0.18;
      if ((k === 'pdef' || k === 'idef' || k === 'stl' || k === 'blk' || k === 'reb') && ctx.defCoach) d += ctx.defCoach * 0.18;
      if (k === 'sta' && age >= 31) d -= U.rand(0, 2);
      p.r[k] = Math.round(U.clamp(p.r[k] + d, 25, 99));
    }
    p.ovr = calcOvr(p);
    // potential drifts
    if (p.age <= 25) p.pot = Math.max(p.ovr, Math.min(99, p.pot + U.randi(-3, 2)));
    else p.pot = Math.max(p.ovr, Math.min(p.pot, p.ovr + 2));
    return p.ovr - before;
  }

  // small mid-season growth for young players
  function midSeasonGrowth(p, ctx = {}) {
    if (p.age > 25 || p.ovr >= p.pot) return 0;
    if (!U.chance(0.35 + ((ctx.training || 1) - 1) * 0.05)) return 0;
    const before = p.ovr;
    const keys = U.shuffle(KEYS.slice()).slice(0, 3);
    for (const k of keys) p.r[k] = Math.min(99, p.r[k] + U.randi(1, 2));
    p.ovr = calcOvr(p);
    return p.ovr - before;
  }

  function trainCost(p, key) {
    const r = p.r[key];
    return r >= 90 ? 6 : r >= 80 ? 4 : r >= 70 ? 3 : 2;
  }

  function fullName(p) { return p.first + ' ' + p.last; }
  function shortName(p) { return p.first[0] + '. ' + p.last; }

  function posFits(pos, slot) {
    // how well a position fits a lineup slot (0..1)
    const idx = POS.indexOf(pos);
    return 1 - Math.min(1, Math.abs(idx - slot) * 0.25);
  }

  function retireCheck(p) {
    if (p.age >= 39) return true;
    if (p.age >= 37) return U.chance(0.7);
    if (p.age >= 35) return U.chance(p.ovr < 72 ? 0.55 : 0.2);
    if (p.age >= 33) return p.teamId < 0 && p.ovr < 64 && U.chance(0.5);
    if (p.teamId < 0 && p.ovr < 50 && p.age >= 28) return U.chance(0.4);
    return false;
  }

  return {
    POS, KEYS, LABEL, SHORT, OVR_W, PERS_DESC,
    create, calcOvr, stars, emptyStats, marketSalary, askingContract, value, traits, develop, midSeasonGrowth,
    trainCost, fullName, shortName, posFits, retireCheck, genPot, setNextId, getNextId, randomLooks, packStats, unpackStats, genName,
  };
})();
