'use strict';
// =====================================================================
//  Possession-based statistical game simulation (used for every game
//  the user does not play on the court, and for "sim to end")
// =====================================================================

const Sim = (() => {
  // possessions per game-minute per team (calibrated to the arcade engine's pace)
  let PACE = 4.2;
  const SEG_PER_Q = 4;
  const SHARES = [0.8, 0.78, 0.76, 0.74, 0.72, 0.46, 0.4, 0.34, 0.24, 0.12, 0.04, 0.02, 0.01, 0, 0];

  function healthyRoster(L, team) {
    const ps = team.lineup.map(id => L.players[id]).filter(p => p && !p.injury);
    if (ps.length < 5) {
      // emergency: allow injured players to fill
      const extra = team.lineup.map(id => L.players[id]).filter(p => p && p.injury);
      while (ps.length < 5 && extra.length) ps.push(extra.shift());
    }
    return ps;
  }

  function offRating(p) {
    const r = p.r;
    const best = Math.max(r.ins, r.mid, r.thr);
    return 0.5 * best + 0.3 * (r.ins + r.mid + r.thr) / 3 + 0.2 * p.ovr;
  }

  function newBox() { return { min: 0, pts: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, pf: 0, pm: 0, dunks: 0 }; }

  function makeSide(L, team, home, mod, box) {
    const roster = healthyRoster(L, team);
    const n = roster.length;
    let shares = roster.map((p, i) => (SHARES[i] || 0) * (0.85 + p.r.sta / 650));
    const tot = shares.reduce((a, b) => a + b, 0) || 1;
    shares = shares.map(s => s * 5 / tot);
    shares = shares.map(s => Math.min(s, 0.95));
    const side = {
      team, home, roster, shares, played: new Array(n).fill(0), on: [],
      box: box || {}, score: 0, qscore: [], mod: mod || 0, fouls: 0, fastBreak: false,
    };
    roster.forEach(p => { if (!side.box[p.id]) side.box[p.id] = newBox(); });
    return side;
  }

  function chooseLineup(side, seg, totalSegs) {
    const n = side.roster.length;
    const owed = side.roster.map((p, i) => ({ i, v: side.shares[i] * totalSegs - side.played[i] + (n - i) * 0.001 + (seg % SEG_PER_Q === 0 && i < 5 ? 0.6 : 0) }));
    owed.sort((a, b) => b.v - a.v);
    side.on = owed.slice(0, Math.min(5, n)).map(o => o.i);
    side.on.forEach(i => side.played[i]++);
  }

  function lineupPlayers(side) { return side.on.map(i => side.roster[i]); }

  function wpickP(arr, fn) { return U.wpick(arr, fn); }

  function possession(off, def, ctx) {
    const O = lineupPlayers(off), D = lineupPlayers(def);
    if (!O.length || !D.length) return;
    const ob = off.box, db = def.box;
    const avg = (arr, k) => arr.reduce((s, p) => s + p.r[k], 0) / arr.length;
    // turnover
    const handle = (avg(O, 'hnd') + avg(O, 'pas')) / 2;
    let pTO = 0.12 + (avg(D, 'stl') - 60) * 0.0012 - (handle - 60) * 0.0012 - ctx.diff * 0.01;
    pTO = U.clamp(pTO, 0.06, 0.2);
    const usage = O.map(p => Math.pow(offRating(p) / 60, 3.2));
    if (Math.random() < pTO) {
      const to = U.wpick(O, (p, i) => usage[i] * (115 - p.r.hnd));
      ob[to.id].tov++;
      if (Math.random() < 0.56) {
        const st = U.wpick(D, p => Math.pow(p.r.stl, 2.2));
        db[st.id].stl++;
        def.fastBreak = true;
      }
      return;
    }
    let fast = off.fastBreak; off.fastBreak = false;
    let attempts = 0, putback = false;
    while (attempts < 4) {
      attempts++;
      const shooter = putback ? putback : U.wpick(O, (p, i) => usage[i]);
      const r = shooter.r;
      const slot = O.indexOf(shooter);
      const defender = D[Math.min(slot, D.length - 1)] || D[0];
      const rim = U.maxBy(D, p => p.r.blk + p.r.idef);
      // shot type
      let type;
      if (putback || fast) type = 'in';
      else {
        const posF = { PG: 1.1, SG: 1.15, SF: 1.0, PF: 0.7, C: 0.35 }[shooter.pos];
        const w3 = Math.pow(r.thr / 50, 3.2) * posF * 1.45;
        const wm = Math.pow(r.mid / 50, 2) * 0.55;
        const wi = Math.pow((r.ins + r.ath) / 100, 3) * 1.35 * (shooter.pos === 'C' || shooter.pos === 'PF' ? 1.4 : 1);
        const t = Math.random() * (w3 + wm + wi);
        type = t < w3 ? '3' : t < w3 + wm ? 'mid' : 'in';
      }
      let p;
      if (type === 'in') p = 0.555 + (r.ins - 80) * 0.0045 + (r.ath - 75) * 0.0012 - (defender.r.idef - 70) * 0.0018 - (rim.r.blk - 72) * 0.0018;
      else if (type === 'mid') p = 0.415 + (r.mid - 76) * 0.0042 - (defender.r.pdef - 72) * 0.002;
      else p = 0.352 + (r.thr - 82) * 0.0042 - (defender.r.pdef - 72) * 0.0018;
      if (fast) p += 0.09;
      if (putback) p += 0.04;
      p += off.mod + (off.home ? 0.012 : 0) + ctx.diffFor(off);
      p = U.clamp(p, 0.12, 0.82);
      // shooting foul?
      let foulP = type === 'in' ? 0.13 + (r.ath - 65) * 0.001 : type === 'mid' ? 0.045 : 0.014;
      if (defender.pers === 'Hothead') foulP *= 1.2;
      const fouled = Math.random() < foulP;
      const made = Math.random() < (fouled ? p * 0.55 : p);
      const pts = type === '3' ? 3 : 2;
      const sb = ob[shooter.id];
      if (fouled) {
        const fd = Math.random() < 0.7 ? defender : U.pick(D);
        db[fd.id].pf++;
        def.fouls++;
      }
      if (made || !fouled) {
        sb.fga++;
        if (type === '3') sb.tpa++;
      }
      if (made) {
        sb.fgm++; sb.pts += pts; off.score += pts; ctx.addQ(off, pts);
        if (type === '3') sb.tpm++;
        if (type === 'in' && Math.random() < (r.ath - 40) / 90) sb.dunks++;
        const aP = type === '3' ? 0.82 : type === 'mid' ? 0.6 : putback ? 0.15 : 0.52;
        if (Math.random() < aP && O.length > 1) {
          const others = O.filter(x => x !== shooter);
          const a = U.wpick(others, x => Math.pow(x.r.pas, 2.4));
          ob[a.id].ast++;
        }
        if (fouled) freeThrows(off, shooter, 1, ctx);
        return;
      }
      if (fouled) { freeThrows(off, shooter, pts, ctx); return; }
      // missed: block?
      const bP = type === 'in' ? 0.15 * Math.pow(rim.r.blk / 70, 2) : type === 'mid' ? 0.05 : 0.02;
      if (Math.random() < bP) db[(type === 'in' ? rim : defender).id].blk++;
      // rebound
      const oReb = avg(O, 'reb'), dReb = avg(D, 'reb');
      const pOR = U.clamp(0.23 + (oReb - dReb) * 0.004, 0.12, 0.36);
      if (Math.random() < pOR) {
        const rb = U.wpick(O, x => Math.pow(x.r.reb, 2.5) * (x.pos === 'C' ? 1.5 : x.pos === 'PF' ? 1.25 : 1));
        ob[rb.id].oreb++;
        putback = Math.random() < 0.45 ? rb : false;
        fast = false;
        continue;
      } else {
        const rb = U.wpick(D, x => Math.pow(x.r.reb, 2.5) * (x.pos === 'C' ? 1.5 : x.pos === 'PF' ? 1.25 : 1));
        db[rb.id].dreb++;
        if (Math.random() < 0.1) def.fastBreak = true;
        return;
      }
    }
  }

  function freeThrows(side, shooter, n, ctx) {
    const b = side.box[shooter.id];
    const p = U.clamp(0.30 + shooter.r.ft * 0.0062 + ctx.diffFor(side) * 0.5, 0.35, 0.95);
    for (let i = 0; i < n; i++) {
      b.fta++;
      if (Math.random() < p) { b.ftm++; b.pts++; side.score++; ctx.addQ(side, 1); }
    }
  }

  // ---------------------------------------------------------------
  // simulate a game. opts: { quarterLen, userTeam, difficulty, modHome, modAway,
  //   startScore:[h,a], fromFrac (0..1 fraction already played), boxHome, boxAway }
  function simGame(L, homeId, awayId, opts = {}) {
    const qLen = opts.quarterLen || (L && L.settings ? L.settings.quarterLen : 3);
    const home = makeSide(L, L.teams[homeId], true, opts.modHome || 0, opts.boxHome);
    const away = makeSide(L, L.teams[awayId], false, opts.modAway || 0, opts.boxAway);
    if (opts.startScore) { home.score = opts.startScore[0]; away.score = opts.startScore[1]; }
    const diffLevel = opts.difficulty == null ? 1 : opts.difficulty; // 0 rookie .. 3 hof
    const userTeam = opts.userTeam == null ? -1 : opts.userTeam;
    const diffBonus = [0.035, 0.0, -0.018, -0.035][diffLevel] || 0;
    let curQ = 0;
    const ctx = {
      diff: 0,
      diffFor(side) { return side.team.id === userTeam ? diffBonus : 0; },
      addQ(side, pts) { side.qscore[curQ] = (side.qscore[curQ] || 0) + pts; },
    };
    const pace = PACE * (1 + ((avgSpd(home) + avgSpd(away)) / 2 - 65) / 500);
    const totalSegs = 4 * SEG_PER_Q;
    const startSeg = Math.floor((opts.fromFrac || 0) * totalSegs);
    const segMin = qLen / SEG_PER_Q;
    const possPerSeg = pace * segMin;
    // fast-forward lineup accounting for already-played segments
    for (let s = 0; s < startSeg; s++) { chooseLineup(home, s, totalSegs); chooseLineup(away, s, totalSegs); }
    let offense = Math.random() < 0.5 ? home : away;
    for (let s = startSeg; s < totalSegs; s++) {
      curQ = Math.floor(s / SEG_PER_Q);
      if (s % SEG_PER_Q === 0) { home.fouls = 0; away.fouls = 0; }
      runSegment(home, away, s, totalSegs, possPerSeg, segMin, ctx, () => offense, (o) => { offense = o; });
    }
    let ot = 0;
    while (home.score === away.score && ot < 6) {
      ot++;
      curQ = 3 + ot;
      const otMin = Math.max(1, qLen * 5 / 12);
      // overtime: starters heavy
      home.played = home.played.map(() => 0); away.played = away.played.map(() => 0);
      runSegment(home, away, 0, 1, pace * otMin, otMin, ctx, () => offense, (o) => { offense = o; });
    }
    const result = {
      home: { id: homeId, score: home.score, box: home.box, q: home.qscore },
      away: { id: awayId, score: away.score, box: away.box, q: away.qscore },
      ot,
    };
    return result;
  }

  function avgSpd(side) {
    const top = side.roster.slice(0, 8);
    return top.reduce((s, p) => s + p.r.spd, 0) / Math.max(1, top.length);
  }

  function runSegment(home, away, seg, totalSegs, possPerSeg, segMin, ctx, getOff, setOff) {
    chooseLineup(home, seg, totalSegs);
    chooseLineup(away, seg, totalSegs);
    let n = Math.floor(possPerSeg * 2);
    if (Math.random() < (possPerSeg * 2) % 1) n++;
    const h0 = home.score, a0 = away.score;
    let off = getOff();
    for (let i = 0; i < n; i++) {
      const def = off === home ? away : home;
      possession(off, def, ctx);
      off = def;
    }
    setOff(off);
    const hd = home.score - h0, ad = away.score - a0;
    lineupPlayers(home).forEach(p => { const b = home.box[p.id]; b.min += segMin; b.pm += hd - ad; });
    lineupPlayers(away).forEach(p => { const b = away.box[p.id]; b.min += segMin; b.pm += ad - hd; });
  }

  // roll for injuries after a game; returns [{pid, games}]
  function rollInjuries(box, rate = 1) {
    const out = [];
    for (const pid in box) {
      const b = box[pid];
      if (b.min <= 0) continue;
      if (Math.random() < 0.0045 * rate * Math.min(1.5, b.min / 8)) {
        const r = Math.random();
        const games = r < 0.6 ? U.randi(1, 3) : r < 0.9 ? U.randi(4, 10) : U.randi(11, 28);
        out.push({ pid: +pid, games });
      }
    }
    return out;
  }

  const INJURIES = ['ANKLE SPRAIN', 'KNEE SORENESS', 'HAMSTRING STRAIN', 'BACK SPASMS', 'SPRAINED WRIST', 'BRUISED HIP', 'CALF STRAIN', 'GROIN STRAIN', 'BROKEN FINGER', 'CONCUSSION', 'TORN MENISCUS', 'SHOULDER STRAIN'];
  function injuryName(games) {
    if (games >= 15) return U.pick(['TORN MENISCUS', 'BROKEN FOOT', 'HIGH ANKLE SPRAIN', 'FRACTURED WRIST']);
    return U.pick(INJURIES.slice(0, 10));
  }

  return {
    simGame, rollInjuries, injuryName, newBox,
    get PACE() { return PACE; }, set PACE(v) { PACE = v; },
  };
})();
