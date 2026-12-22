'use strict';
// =====================================================================
//  Basketball AI: offense (sets, cuts, screens, ball handler decisions),
//  man-to-man defense with help, rebounding and loose balls
// =====================================================================

const AI = (() => {
  // formations in attack coords (u = feet from attacked baseline, v = lateral offset)
  // perimeter spots sit just behind the 3pt arc (r ~ 24.5ft from the hoop at u=5.25)
  const FORMS = {
    spread: [[30, 0], [22.8, 17.6], [4, -22.6], [22.8, -17.6], [7, 8]],
    horns: [[30, 2], [4, 22.6], [4, -22.6], [19, -7], [19, 7]],
    post: [[28.5, -9], [22.8, 17.6], [4, -22.6], [18, -13], [8, 6]],
    fiveout: [[30, 0], [23, 17.4], [4, 22.6], [23, -17.4], [4, -22.6]],
    wing: [[26.5, 13], [4, 22.6], [22.8, -17.6], [4, -22.6], [9, 5]],
  };
  const FORM_KEYS = Object.keys(FORMS);

  function newPossession(m, side) {
    const T = m.teams[side];
    const ps = T.active;
    // choose a set: stretch bigs => five-out, post scorers => post
    const c = ps[4] || ps[0];
    let w = { spread: 3, horns: 2, post: 1, fiveout: 1, wing: 2 };
    if (c && c.r.thr > 70) w.fiveout += 3;
    if (c && c.r.ins > 82) w.post += 3;
    T.play = { form: U.wpick(FORM_KEYS, k => w[k]), mirror: Math.random() < 0.5 ? -1 : 1, t: 0 };
    for (const p of ps) { p.ai.mode = 'spot'; p.ai.t = U.rand(0.5, 1.5); }
    assignDefense(m, 1 - side);
  }

  // match defenders to offensive players (by slot, with proximity tiebreak)
  function assignDefense(m, defSide) {
    const D = m.teams[defSide].active, O = m.teams[1 - defSide].active;
    const used = new Set();
    for (const d of D) {
      let best = null, bv = Infinity;
      for (const o of O) {
        if (used.has(o)) continue;
        const v = Math.abs(o.slot - d.slot) * 6 + MH.dist(o, d) * 0.15;
        if (v < bv) { bv = v; best = o; }
      }
      d.man = best;
      if (best) used.add(best);
    }
  }

  function spotFor(m, p) {
    const T = m.teams[p.side];
    const f = FORMS[T.play ? T.play.form : 'spread'][p.slot] || [20, 0];
    return MH.toWorld(m, p.side, f[0], f[1] * (T.play ? T.play.mirror : 1));
  }

  function defenderOf(m, o) {
    const D = m.teams[1 - o.side].active;
    return D.find(d => d.man === o) || null;
  }
  function nearestOpp(m, p, x = p.x, y = p.y) {
    let best = null, bd = Infinity;
    for (const o of m.teams[1 - p.side].active) {
      const d = U.dist(o.x, o.y, x, y);
      if (d < bd) { bd = d; best = o; }
    }
    return { p: best, d: bd };
  }

  // safety of a pass (0..1)
  function passSafety(m, from, to) {
    let risk = 0;
    const len = MH.dist(from, to);
    for (const d of m.teams[1 - from.side].active) {
      const sd = MH.segDist(d.x, d.y, from.x, from.y, to.x, to.y);
      const along = MH.dist(d, from);
      if (along < 1.5) continue;
      risk += Math.max(0, 1 - sd / 3.2) * (0.45 + d.r.stl / 200);
    }
    risk += Math.max(0, len - 30) * 0.02;
    return U.clamp(1 - risk, 0, 1);
  }

  // expected points of a shot by p from (x,y)
  function shotValue(m, p, x = p.x, y = p.y, closeout = 1.5) {
    const hi = MH.hoopIdx(m, p.side);
    const d = U.dist(x, y, Court.HOOP_X[hi], 25);
    let kind = 'jumper';
    if (d < 5.5) kind = canDunk(p, d, m) ? 'dunk' : 'layup';
    const ch = m.shotChance(p, kind, { x, y, estimate: true, closeout });
    const pts = Court.isThree(x, y, hi) ? 3 : 2;
    return ch * pts;
  }

  function canDunk(p, dHoop, m) {
    const ath = p.r.ath;
    const ok = (ath >= 62 && p.d.height >= 78) || ath >= 82 || (p.d.height >= 82 && ath >= 50);
    if (!ok || dHoop > 2.5 + ath / 100 * 4.6) return false;
    if (m) {
      // contested at the rim? big defenders make dunking risky
      const hoop = MH.attackHoop(m, p.side);
      for (const d of m.teams[1 - p.side].active) {
        if (MH.dist(d, p) < 3.5 && MH.between(p, d, hoop, 0.8) && d.d.height >= p.d.height && ath < 88) return false;
      }
    }
    return true;
  }

  // ---------------------------------------------------------------
  //  offense: off-ball movement
  // ---------------------------------------------------------------
  function offBall(m, p, dt) {
    const side = p.side;
    const ball = m.ball;
    const holder = ball.holder;
    const hoop = MH.attackHoop(m, side);
    // receiving a pass: meet the ball
    if (ball.state === 'pass' && ball.pass && ball.pass.to === p) {
      p.tx = ball.pass.tx; p.ty = ball.pass.ty; p.sprint = true;
      if (ball.pass.lob && ball.pass.oop) { p.tx = ball.pass.tx; p.ty = ball.pass.ty; }
      return;
    }
    const spot = spotFor(m, p);
    p.ai.t -= dt;
    let tx = spot.x, ty = spot.y, sprint = false;
    const hA = holder ? MH.toAttack(m, side, holder.x, holder.y) : null;
    const frontcourt = hA && hA.u < 44;
    if (p.ai.mode === 'cut') {
      tx = hoop.x + (side === 0 ? 0 : 0) - m.teams[side].dir * 3; ty = 25 + p.ai.v;
      sprint = true;
      if (p.ai.t <= 0 || MH.dist(p, { x: tx, y: ty }) < 1.5 && p.ai.t < 0.6) { p.ai.mode = 'spot'; p.ai.t = U.rand(1, 2.5); }
    } else if (p.ai.mode === 'screen') {
      const hd = holder ? defenderOf(m, holder) : null;
      if (!holder || holder.side !== side || !hd) { p.ai.mode = 'spot'; }
      else {
        // stand on the hoop-side shoulder of the ball handler's defender
        const toH = { x: holder.x - hd.x, y: holder.y - hd.y };
        const l = Math.hypot(toH.x, toH.y) || 1;
        const perp = { x: -toH.y / l, y: toH.x / l };
        const sgn = (holder.y < 25 ? 1 : -1);
        tx = hd.x + perp.x * 1.8 * sgn + (hoop.x - hd.x) * 0.05;
        ty = hd.y + perp.y * 1.8 * sgn;
        sprint = MH.dist(p, { x: tx, y: ty }) > 5;
        if (p.ai.t <= 0) { p.ai.mode = 'roll'; p.ai.t = 1.6; p.ai.v = U.rand(-3, 3); }
      }
    } else if (p.ai.mode === 'roll') {
      tx = hoop.x - m.teams[side].dir * 4; ty = 25 + p.ai.v; sprint = true;
      if (p.ai.t <= 0) { p.ai.mode = 'spot'; p.ai.t = U.rand(1, 2); }
    } else {
      // at spot: occasionally cut or screen
      if (p.ai.t <= 0 && frontcourt && holder && holder.side === side && holder !== p) {
        p.ai.t = U.rand(0.7, 1.4);
        const myDef = defenderOf(m, p);
        const sag = myDef ? MH.dist(myDef, p) : 10;
        const r = Math.random();
        if (p.slot <= 2 && r < 0.06 + (sag > 7 ? 0.06 : 0)) { p.ai.mode = 'cut'; p.ai.t = 1.5; p.ai.v = U.rand(-4, 4); }
        else if (p.slot >= 3 && r < 0.12 && hA.u > 17 && MH.dist(p, holder) < 28) { p.ai.mode = 'screen'; p.ai.t = 1.4; }
        else if (p.slot >= 3 && r < 0.17 && p.r.ins > 75) { p.ai.mode = 'cut'; p.ai.t = 1.2; p.ai.v = U.rand(-3, 3); }
      }
      // jitter around spot
      const jit = Math.sin(m.time * 0.7 + p.slot * 2) * 1.5;
      tx += jit; ty += Math.cos(m.time * 0.5 + p.slot) * 1.2;
      sprint = MH.dist(p, { x: tx, y: ty }) > 10;
    }
    // spacing from teammates
    for (const o of m.teams[side].active) {
      if (o === p) continue;
      const d = U.dist(o.x, o.y, tx, ty);
      if (d < 7 && o !== holder || (o === holder && d < 9 && p.ai.mode === 'spot')) {
        const k = (o === holder ? 9 : 7) - d;
        const dx = tx - o.x, dy = ty - o.y, l = Math.hypot(dx, dy) || 1;
        tx += dx / l * k * 0.6; ty += dy / l * k * 0.6;
      }
    }
    p.tx = U.clamp(tx, 1.5, Court.LEN - 1.5); p.ty = U.clamp(ty, 1.2, Court.WID - 1.2); p.sprint = sprint;
  }

  // how willing a player is to let a three fly (only real shooters jack them)
  function threeTaste(p) { return U.clamp(0.58 + (p.r.thr - 70) / 76, 0.44, 0.97); }

  // ---------------------------------------------------------------
  //  team strategy
  // ---------------------------------------------------------------
  const STYLES = {
    off: {
      balanced: ['BALANCED', 'TAKE WHAT THE DEFENSE GIVES'],
      gun: ['RUN & GUN', 'PUSH THE PACE, LET THE THREES FLY'],
      inside: ['POUND INSIDE', 'ATTACK THE RIM, FEWER THREES'],
      slow: ['SLOW IT DOWN', 'WORK THE CLOCK FOR A GOOD SHOT'],
    },
    def: {
      balanced: ['BALANCED', 'SOLID MAN-TO-MAN'],
      press: ['PRESSURE', 'CROWD THE BALL, GAMBLE FOR STEALS'],
      paint: ['PACK THE PAINT', 'SAG OFF SHOOTERS, PROTECT THE RIM'],
    },
  };
  const NO_STYLE = { off: 'balanced', def: 'balanced' };
  // an AI team plays to its roster: shooters run & gun, bigs pound it inside
  function teamStyle(T) {
    const ps = T.roster.slice(0, 8);
    if (!ps.length) return Object.assign({}, NO_STYLE);
    const avg = (k) => ps.reduce((sum, p) => sum + p.r[k], 0) / ps.length;
    const shoot = (avg('thr') - 64.8) / 3, inside = (avg('ins') - 74.3) / 3, hands = (avg('stl') - 61.1) / 3;
    const rim = Math.max(...ps.map(p => p.r.blk));
    const off = shoot > 0.6 && shoot >= inside ? 'gun' : inside > 0.6 ? 'inside' : 'balanced';
    const def = hands > 0.6 ? 'press' : rim >= 89 ? 'paint' : 'balanced';
    return { off, def };
  }
  const styleOf = (m, side) => m.teams[side].style || NO_STYLE;

  // ---------------------------------------------------------------
  //  offense: ball handler (AI-controlled)
  // ---------------------------------------------------------------
  function handler(m, p, dt) {
    if (p.busy) return;
    const side = p.side;
    const T = m.teams[side];
    const hi = MH.hoopIdx(m, side);
    const hoop = MH.hoop(hi);
    const a = MH.toAttack(m, side, p.x, p.y);
    const dHoop = MH.dist(p, hoop);
    const defs = m.teams[1 - side].active;
    const near = nearestOpp(m, p);
    const laneBlocked = defs.some(d => MH.between(p, d, hoop, 0.55) && MH.dist(p, d) < 6.5);
    // keep moving toward the current target between decisions
    if (p.cd.think > 0) return;
    p.cd.think = m.diff.react * U.rand(0.8, 1.3) + 0.05;
    // tutorial behaviours
    if (p.pmode === 'dribble') {
      if (p.ai.mode !== 'probe' || p.ai.t <= 0 || MH.dist(p, { x: p.tx, y: p.ty }) < 1.5) {
        p.ai.mode = 'probe'; p.ai.t = U.rand(1, 2);
        if (!p.homeX) { p.homeX = p.x; p.homeY = p.y; }
        p.tx = U.clamp(p.homeX + U.rand(-6, 6), 3, Court.LEN - 3); p.ty = U.clamp(p.homeY + U.rand(-6, 6), 3, Court.WID - 3);
      }
      p.ai.t -= p.cd.think; p.sprint = false;
      return;
    }
    if (p.pmode === 'shooter') {
      p.tx = p.x; p.ty = p.y;
      if (m.possT > 1.4) m.startJumper(p, false);
      return;
    }

    // ---- backcourt ----
    if (a.u > 46) {
      const defBack = defs.filter(d => MH.toAttack(m, side, d.x, d.y).u < a.u - 2).length;
      if (defBack <= (styleOf(m, side).off === 'gun' ? 2 : 1) && m.possT < 7) {
        p.ai.mode = 'drive';
        p.tx = hoop.x; p.ty = 25 + U.clamp(p.y - 25, -4, 4); p.sprint = true;
      } else {
        // look ahead for an open teammate
        if (Math.random() < 0.25) {
          const ahead = T.active.filter(o => o !== p && MH.toAttack(m, side, o.x, o.y).u < 32 && nearestOpp(m, o).d > 6 && passSafety(m, p, o) > 0.75);
          if (ahead.length) { m.doPass(p, U.pick(ahead), false); return; }
        }
        const target = MH.toWorld(m, side, 28, U.clamp((p.y - 25) * 0.6, -10, 10));
        p.tx = target.x; p.ty = U.clamp(target.y, 4, 46); p.sprint = m.possT < 4;
        p.ai.mode = 'bring';
      }
      return;
    }
    // ---- finishing near the rim ----
    if (dHoop < 6.5 && (dHoop < 4.5 || !laneBlocked || Math.random() < 0.55)) {
      const dunkIt = canDunk(p, dHoop, m) && Math.random() < 0.1 + (p.r.ath - 65) / 100;
      m.startDrive(p, dunkIt ? 'dunk' : 'layup');
      return;
    }
    // ---- evaluate options ----
    const sc = m.shotClock;
    const iq = m.diff.aiIQ;
    let hold = 1.24 - Math.min(m.possT, 14) * 0.03 - (sc < 7 ? (7 - sc) * 0.09 : 0);
    if (m.possT < 2.5 && a.u > 12) hold += 0.1;
    if (m.clockSmall && m.trailingBy(side) > 0 && m.clock < 25) hold -= 0.2;
    // protecting a late lead: milk the shot clock
    if (m.period >= 4 && m.clock < 45 && m.trailingBy(side) < 0 && sc > 5) hold += 0.3;
    const st = styleOf(m, side);
    if (st.off === 'gun') hold -= 0.1;
    else if (st.off === 'slow' && sc > 8) hold += 0.14;
    const threeAdj = st.off === 'gun' ? 0.07 : st.off === 'inside' ? -0.1 : 0;
    const opts = [{ t: 'hold', v: hold }];
    if (dHoop < 29) {
      let v = shotValue(m, p, p.x, p.y, 1.2);
      if (Court.isThree(p.x, p.y, hi)) v *= threeTaste(p) + threeAdj;
      else if (dHoop > 8 && near.d > 4) v *= 1.04 + (p.r.mid - 75) / 180;   // open pull-up from mid-range
      v *= U.rand(0.92, 1.08) * (0.9 + iq * 0.12);
      opts.push({ t: 'shoot', v });
    }
    if (!laneBlocked && dHoop < 26 && dHoop > 6) {
      const myDef = defenderOf(m, p);
      const beaten = myDef && MH.dist(myDef, hoop) > dHoop - 0.5;
      const paint = defs.filter(d => MH.dist(d, hoop) < 9).length;
      const v = 0.92 + (p.r.ins - 70) / 150 + (p.r.spd - 70) / 220 + (near.d > 4 ? 0.08 : 0) + (beaten ? 0.15 : 0) - paint * 0.07 + (st.off === 'inside' ? 0.12 : st.off === 'gun' ? -0.03 : 0);
      opts.push({ t: 'drive', v });
    }
    for (const o of T.active) {
      if (o === p || o.busy || o.stun > 0) continue;
      const safe = passSafety(m, p, o);
      if (safe < 0.45) continue;
      let v = shotValue(m, o, o.x, o.y, 3.2) * (0.55 + safe * 0.45) - 0.05;
      if (Court.isThree(o.x, o.y, hi)) v *= threeTaste(o) + 0.03 + threeAdj;
      const od = MH.dist(o, hoop);
      if ((o.ai.mode === 'cut' || o.ai.mode === 'roll') && od < 11 && nearestOpp(m, o).d > 4) v += 0.12;
      v *= U.rand(0.9, 1.1);
      opts.push({ t: 'pass', v, o, lob: (o.ai.mode === 'cut' || o.ai.mode === 'roll') && od < 10 && o.r.ath > 70 && Math.random() < 0.5 });
    }
    let best = opts[0];
    for (const op of opts) if (op.v > best.v) best = op;
    if (sc < 3.2 && best.t === 'hold') best = { t: 'shoot' };
    if (sc < 1.6) best = { t: 'shoot' };

    const clampT = () => { p.tx = U.clamp(p.tx, 2.5, Court.LEN - 2.5); p.ty = U.clamp(p.ty, 2.5, Court.WID - 2.5); };
    switch (best.t) {
      case 'shoot':
        if (dHoop < 6.5) m.startDrive(p, canDunk(p, dHoop, m) && Math.random() < 0.1 + (p.r.ath - 65) / 100 ? 'dunk' : 'layup');
        else m.startJumper(p, false);
        return;
      case 'pass':
        m.doPass(p, best.o, !!best.lob);
        return;
      case 'drive': {
        p.ai.mode = 'drive';
        // attack around the defender, not through him
        let side = p.y >= 25 ? 1 : -1;
        if (near.p) side = near.p.y > p.y ? -1 : 1;
        p.tx = hoop.x - T.dir * 2; p.ty = U.clamp(25 + side * 4 + (p.y - 25) * 0.25, 4, 46); p.sprint = true;
        return;
      }
      default: {
        // probe: move to a new point around the arc or attack a sagging defender
        if (p.ai.mode === 'drive' && laneBlocked) p.ai.mode = 'probe';
        if (p.ai.mode !== 'probe' || p.ai.t <= 0 || MH.dist(p, { x: p.tx, y: p.ty }) < 2) {
          p.ai.mode = 'probe';
          p.ai.t = U.rand(0.8, 1.8);
          // probe either around the arc (shooters) or toward attack points
          const shooter = p.r.thr >= 70;
          const r = shooter && Math.random() < 0.6 ? U.rand(24.2, 26) : U.rand(13, 19);
          const ang = U.rand(-1.15, 1.15);
          const pt = MH.toWorld(m, side, 5.25 + Math.cos(ang) * r, Math.sin(ang) * r);
          p.tx = pt.x; p.ty = pt.y; p.sprint = false;
        }
        clampT();
        p.ai.t -= p.cd.think;
        // crossover when defender is tight (more often when he is walling off the lane)
        const walled = near.p && MH.between(p, near.p, hoop, 0.8);
        if (near.d < 3.2 && p.cd.juke <= 0 && Math.random() < (walled ? 0.4 : 0.22) * (p.r.hnd / 80)) m.doJuke(p, null);
      }
    }
  }

  // ---------------------------------------------------------------
  //  defense
  // ---------------------------------------------------------------
  function defend(m, p, dt) {
    const offSide = 1 - p.side;
    const hi = MH.hoopIdx(m, offSide);
    const hoop = MH.hoop(hi);
    const ball = m.ball;
    const holder = ball.holder && ball.holder.side === offSide ? ball.holder : null;
    let man = p.man;
    if (!man || !m.teams[offSide].active.includes(man)) { assignDefense(m, p.side); man = p.man; }
    if (!man) return;
    let tx, ty, sprint = false;
    const pA = MH.toAttack(m, offSide, p.x, p.y);
    const bA = MH.toAttack(m, offSide, ball.x, ball.y);
    const shooter = m.shooterNow && m.shooterNow.side === offSide ? m.shooterNow : null;
    const ds = styleOf(m, p.side).def;
    p.defStance = false;

    if (pA.u > bA.u + 5 && bA.u < 44 && m.possT < 6) {
      // transition: sprint back between ball and hoop
      tx = hoop.x + (ball.x - hoop.x) * 0.25; ty = 25 + (ball.y - 25) * 0.3;
      sprint = true;
    } else if (shooter && MH.dist(p, shooter) < 8 && (man === shooter || MH.dist(p, shooter) < 4.5)) {
      // close out on the shooter
      const dx = hoop.x - shooter.x, dy = hoop.y - shooter.y, l = Math.hypot(dx, dy) || 1;
      tx = shooter.x + dx / l * 1.6; ty = shooter.y + dy / l * 1.6;
      sprint = true;
      contestShot(m, p, shooter);
    } else if (man === holder) {
      const dh = MH.dist(man, hoop);
      let gap = 3.4;
      if (man.r.thr < 62 && dh > 21) gap += 2.5;
      if (dh < 12) gap = 2.6;
      gap += (man.r.spd - p.r.spd) * 0.025;
      if (ds === 'press') gap -= 0.8; else if (ds === 'paint' && dh > 14) gap += 0.7;
      const dx = hoop.x - man.x, dy = hoop.y - man.y, l = Math.hypot(dx, dy) || 1;
      tx = man.x + dx / l * gap; ty = man.y + dy / l * gap;
      p.defStance = true;
      p.face = man.x > p.x ? 1 : -1;
      // trailing late: get up on the ball handler and foul him to stop the clock
      if (!p.pmode && (p.side !== m.userSide || m.defenseAuto) && m.mustFoul(p.side)) {
        tx = man.x + dx / l * 1.2; ty = man.y + dy / l * 1.2; sprint = true;
        if (MH.dist(p, man) < 3.3 && p.cd.steal <= 0 && !p.busy) m.trySteal(p);
      } else if (!p.pmode && MH.dist(p, man) < 3.3 && p.cd.steal <= 0 && !p.busy) {
        const chance = 0.022 * m.diff.aiSteal * (p.r.stl / 72) * (man.sprint ? 1.25 : 1) * (ds === 'press' ? 1.7 : ds === 'paint' ? 0.8 : 1);
        if (Math.random() < chance) m.trySteal(p);
        else p.cd.steal = 0.3;
      }
      // rim protection vs drivers
      if (man.state === 'drive') contestDrive(m, p, man);
    } else {
      const bx = holder ? holder.x : ball.x, by = holder ? holder.y : ball.y;
      const dBall = U.dist(man.x, man.y, bx, by);
      const f = U.clamp(0.2 + dBall / 75 + (ds === 'paint' ? 0.08 : ds === 'press' ? -0.05 : 0), 0.15, 0.62);
      tx = U.lerp(man.x, hoop.x, f); ty = U.lerp(man.y, hoop.y, f);
      tx += (bx - tx) * 0.12; ty += (by - ty) * 0.12;
      p.defStance = MH.dist(p, man) < 7;
      if (p.defStance) p.face = bx > p.x ? 1 : -1;
      // help defense on drives
      if (holder && m.helper === p) {
        const hd = MH.dist(holder, hoop);
        tx = holder.x + (hoop.x - holder.x) * 0.35; ty = holder.y + (hoop.y - holder.y) * 0.35;
        sprint = true;
        if (hd < 7 && holder.state === 'drive') contestDrive(m, p, holder);
      }
      // cutters: stay attached
      if (man.ai.mode === 'cut' || man.ai.mode === 'roll') {
        tx = U.lerp(man.x, hoop.x, 0.25); ty = U.lerp(man.y, hoop.y, 0.25); sprint = true;
      }
      // driver nearby going up: rim protectors contest
      if (holder && holder.state === 'drive' && MH.dist(p, holder) < 5) contestDrive(m, p, holder);
    }
    // reaction lag
    p.lagT -= dt;
    if (p.lagT <= 0) {
      p.lagX = tx; p.lagY = ty;
      p.lagT = m.diff.react * U.rand(0.6, 1.3) * (1.25 - p.r.pdef / 200);
    }
    p.tx = p.lagX; p.ty = p.lagY;
    p.sprint = sprint || U.dist(p.x, p.y, p.tx, p.ty) > 9;
  }

  function contestShot(m, p, shooter) {
    if (p.airborne || p.cd.jump > 0 || p.busy || p.pmode === 'passive' || p.pmode === 'frozen') return;
    const sh = shooter.shot;
    if (!sh) return;
    const d = MH.dist(p, shooter);
    if (d > 5) return;
    // bite on pump fakes sometimes
    if (sh.phase === 'gather' && sh.t > 0.05 && Math.random() < 0.12 * (1.2 - p.r.pdef / 100)) {
      p.startJump(0.9); p.cd.jump = 1.0; return;
    }
    if (sh.phase === 'rise' && sh.t > (p.contestDelay || (p.contestDelay = U.rand(0.04, 0.22) * (1.3 - m.diff.aiIQ * 0.4)))) {
      p.startJump(1); p.cd.jump = 1.0; p.contestDelay = 0;
    }
  }
  function contestDrive(m, p, driver) {
    if (p.airborne || p.cd.jump > 0 || p.busy || p.pmode === 'passive' || p.pmode === 'frozen') return;
    const dr = driver.drive;
    if (!dr || dr.phase !== 'leap') return;
    if (MH.dist(p, driver) < 6 && dr.t > U.rand(0.02, 0.12)) { p.startJump(1.05); p.cd.jump = 1.1; }
  }

  // ---------------------------------------------------------------
  //  rebounds & loose balls
  // ---------------------------------------------------------------
  function rebound(m, p, dt) {
    const ball = m.ball;
    const hoop = MH.hoop(m.reboundHoop);
    const shootSide = m.lastShotSide;
    let tx, ty, sprint = true;
    if (ball.state === 'shot') {
      if (p.side !== shootSide) {
        const man = p.man || nearestOpp(m, p).p;
        const dm = man ? MH.dist(man, hoop) : 8;
        const k = U.clamp(4.5 / Math.max(4.5, dm), 0.3, 1);
        tx = man ? U.lerp(man.x, hoop.x, 0.45) : hoop.x; ty = man ? U.lerp(man.y, hoop.y, 0.45) : 25;
        const dh = U.dist(tx, ty, hoop.x, hoop.y);
        if (dh < 4) { tx = hoop.x + (tx - hoop.x) / (dh || 1) * 4; ty = hoop.y + (ty - hoop.y) / (dh || 1) * 4; }
        void k;
      } else {
        if (p.slot >= 3 || MH.dist(p, hoop) < 13) {
          const ang = (p.slot * 1.3 + m.time * 0.2);
          tx = hoop.x - m.teams[p.side].dir * (4 + Math.cos(ang) * 1.5); ty = 25 + Math.sin(ang) * 5;
        } else {
          const back = MH.toWorld(m, p.side, 34, (p.y - 25) * 0.5);
          tx = back.x; ty = back.y; sprint = false;
        }
      }
    } else {
      const pr = ball.predict(p.reach + p.jumpH * 0.5);
      tx = pr.x; ty = pr.y;
      jumpForBall(m, p);
    }
    p.tx = U.clamp(tx, 0.5, Court.LEN - 0.5); p.ty = U.clamp(ty, 0.5, Court.WID - 0.5); p.sprint = sprint;
  }

  function jumpForBall(m, p) {
    const ball = m.ball;
    if (p.airborne || p.cd.jump > 0 || p.busy || ball.state !== 'loose') return;
    const dxy = U.dist(p.x, p.y, ball.x, ball.y);
    if (dxy < 2.6 && ball.z > p.reach - 0.3 && ball.z < p.reach + p.jumpH + 0.8 && ball.vz < 6) {
      p.startJump(1); p.cd.jump = 0.9;
    }
  }

  function chaseLoose(m, p, dt) {
    const ball = m.ball;
    const pr = ball.z > 3 ? ball.predict(p.reach) : { x: ball.x, y: ball.y };
    p.tx = U.clamp(pr.x, 0.4, Court.LEN - 0.4); p.ty = U.clamp(pr.y, 0.4, Court.WID - 0.4); p.sprint = true;
    jumpForBall(m, p);
  }

  return { FORMS, STYLES, NO_STYLE, teamStyle, newPossession, assignDefense, spotFor, defenderOf, nearestOpp, passSafety, shotValue, canDunk, offBall, handler, defend, rebound, chaseLoose };
})();
