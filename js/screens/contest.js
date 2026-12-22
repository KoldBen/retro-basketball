'use strict';
// =====================================================================
//  3-Point Contest: five racks around the arc, 25 balls, beat the clock.
//  A solo score attack from the title screen and an All-Star Weekend event.
// =====================================================================

const Contest = (() => {
  // shooter spots in the attack frame (u = feet from the baseline, v = side offset)
  const SPOTS = [[4, 22.6], [22.9, 17.7], [30.25, 0], [22.9, -17.7], [4, -22.6]];
  const NAMES = ['CORNER', 'WING', 'TOP OF THE KEY', 'WING', 'CORNER'];
  const TIME = 40;
  const MAX = 34;
  // the last ball of every rack is a money ball; the money rack is all money balls
  const isMoney = (moneyRack, r, i) => r === moneyRack || i === 4;

  // chance a computer shooter hits a contest three
  function prob(thr) { return U.clamp(0.33 + (thr - 70) * 0.0125, 0.2, 0.76); }
  function simRound(p) {
    const base = prob(p.r.thr) + U.rand(-0.06, 0.06);
    const money = U.randi(0, 4);
    let score = 0;
    for (let r = 0; r < 5; r++) {
      for (let i = 0; i < 5; i++) {
        if (Math.random() < U.clamp(base - r * 0.008, 0.08, 0.86)) score += isMoney(money, r, i) ? 2 : 1;
      }
    }
    return score;
  }
  // shooting reputation: ratings plus this season's accuracy
  function rating(p) {
    const s = p.stats || {};
    let v = p.r.thr;
    if (s.tpa >= 12) v += (s.tpm / s.tpa - 0.36) * 70;
    return v;
  }
  function pickField(L) {
    return Object.values(L.players).filter(p => p.teamId >= 0 && !p.injury)
      .sort((a, b) => rating(b) - rating(a)).slice(0, 6).map(p => p.id);
  }

  // money ball sprite (red / white / blue panels)
  let moneyCv = null;
  function moneySprite() {
    if (moneyCv) return moneyCv;
    const [c, x] = Gfx.makeCanvas(6, 6);
    x.fillStyle = '#10121e'; x.fillRect(1, 0, 4, 6); x.fillRect(0, 1, 6, 4);
    x.fillStyle = '#f4f4f4'; x.fillRect(1, 1, 4, 4);
    x.fillStyle = '#e23a3a'; x.fillRect(1, 1, 2, 2);
    x.fillStyle = '#2f5fe0'; x.fillRect(3, 3, 2, 2);
    moneyCv = c;
    return c;
  }
  function drawBall(b, money) {
    const ctx = Gfx.ctx;
    if (b.trail && b.trail.length) {
      for (let i = 0; i < b.trail.length; i++) {
        const t = b.trail[i];
        ctx.globalAlpha = (i + 1) / b.trail.length * 0.35;
        Gfx.rect(Court.sx(t.x) - 1, Court.sy(t.y, t.z) - 1, 3, 3, t.fire ? '#ff7a1a' : money ? '#ffffff' : '#f0a050');
      }
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(money ? moneySprite() : Sprites.ball(), Court.sx(b.x) - 3, Court.sy(b.y, b.z) - 3);
  }

  // ---------- All-Star Weekend contest (state in L.allStar.three) ----------
  function ensure(L) {
    const AS = L.allStar;
    if (!AS) return null;
    if (!AS.three && !AS.done) AS.three = { field: pickField(L), r1: {}, r2: {}, finalists: null, stage: 'r1', champ: null, done: false };
    return AS.three || null;
  }
  function stageIds(T) { return T.stage === 'r1' ? T.field : T.finalists; }
  function stageScores(T) { return T.stage === 'r1' ? T.r1 : T.r2; }
  function mine(L, id) { return L.players[id] && L.players[id].teamId === L.user.teamId; }
  // the user's shooters still to shoot in the current round
  function pending(L) {
    const T = L.allStar && L.allStar.three;
    if (!T || T.done) return [];
    const sc = stageScores(T);
    return stageIds(T).filter(id => sc[id] == null && mine(L, id));
  }
  // simulate computer rounds and move the contest along; simUser also sims the user's shooters
  function advance(L, simUser) {
    const T = L.allStar && L.allStar.three;
    if (!T) return;
    for (let guard = 0; guard < 3 && !T.done; guard++) {
      const ids = stageIds(T), sc = stageScores(T);
      for (const id of ids) if (sc[id] == null && (simUser || !mine(L, id))) sc[id] = simRound(L.players[id]);
      if (ids.some(id => sc[id] == null)) return;
      const thr = (id) => L.players[id].r.thr;
      const rank = ids.slice().sort((a, b) => (sc[b] - sc[a]) || ((T.r1[b] || 0) - (T.r1[a] || 0)) || (thr(b) - thr(a)));
      if (T.stage === 'r1') { T.finalists = rank.slice(0, 3); T.stage = 'r2'; }
      else { T.champ = rank[0]; T.done = true; T.stage = 'done'; crown(L); }
    }
  }
  function userScore(L, id, score) {
    const T = L.allStar && L.allStar.three;
    if (!T || T.done) return;
    const sc = stageScores(T);
    if (sc[id] == null) sc[id] = score;
    advance(L, false);
  }
  function crown(L) {
    const T = L.allStar.three;
    const p = L.players[T.champ];
    if (!p) return;
    p.awards.push(L.year + ' 3PT CHAMPION');
    League.addNews(L, `${Players.fullName(p).toUpperCase()} (${allStarAbbr(L, p)}) WINS THE 3-POINT CONTEST WITH ${T.r2[T.champ]} IN THE FINAL ROUND!`);
    if (p.teamId === L.user.teamId) {
      p.morale = Math.min(100, p.morale + 6);
      L.user.cc += 2;
      L.user.fan = Math.min(100, L.user.fan + 1);
      Career.message(L, 'league', '3-POINT CHAMPION!', `${Players.fullName(p).toUpperCase()} WON THE ALL-STAR 3-POINT CONTEST! (+2 CC)`);
      if (!L.temp && typeof Ach !== 'undefined') Ach.unlock('threeking');
    }
  }

  return { SPOTS, NAMES, TIME, MAX, isMoney, prob, simRound, rating, pickField, moneySprite, drawBall, ensure, pending, advance, userScore, stageIds, stageScores };
})();

// ---------------------------------------------------------------
//  Contest screen
// ---------------------------------------------------------------
Screens.contest = {
  enter(p) {
    this.p = p || {};
    this.mode = this.p.mode === 'allstar' ? 'allstar' : 'solo';
    this.m = null;
    this.paused = false;
    this.showRules = false;
    Input.clearAll();
    Input.setTouchRoles((x, y, mouse) => {
      if (!this.m || this.stage !== 'play' || this.paused || UI.modalOpen) return null;
      const r = HUD.touchRole(x, y, mouse);
      return r === 'btn:SHOOT' || r === 'btn:PAUSE' ? r : 'btn:SHOOT';
    });
    if (this.mode === 'allstar') {
      const L = Game.league;
      const sh = L && L.players[this.p.pid];
      if (!sh) { Game.go('allstar'); return; }
      this.buildAllStar(L, sh);
      this.toMoney();
    } else {
      this.loadPool();
      this.stage = 'select';
      Snd.playMusic('theme');
    }
  },
  // screen-manager leave hook
  exit() { Snd.stopCrowd(); },

  // ---------- shooters ----------
  loadPool() {
    this.careerL = null;
    let L = null;
    try { L = Save.loadCareer(); } catch (e) { L = null; }
    if (L && L.teams && L.user && L.teams[L.user.teamId] && L.players) this.careerL = L;
    this.useLeague(!this.careerL);
  },
  useLeague(on) {
    this.leagueStars = on;
    let L = this.careerL;
    if (on && !L) {
      if (!this.tmpL) { this.tmpL = League.create({ seasonGames: 12, quarterLen: 3 }); this.tmpL.temp = true; }
      L = this.tmpL;
    }
    this.srcL = L;
    if (on) {
      this.pool = Object.values(L.players).filter(p => p.teamId >= 0).sort((a, b) => b.r.thr - a.r.thr).slice(0, 12);
      this.poolTitle = 'LEAGUE SHARPSHOOTERS';
    } else {
      const t = L.teams[L.user.teamId];
      this.pool = t.lineup.map(id => L.players[id]).filter(Boolean).sort((a, b) => b.r.thr - a.r.thr);
      this.poolTitle = 'YOUR ' + t.name.toUpperCase();
    }
    UI.resetScroll('ct_pool');
  },
  pickShooter(p) {
    const L = this.srcL;
    const team = L.teams[p.teamId];
    const mates = team.lineup.map(id => L.players[id]).filter(q => q && q.id !== p.id).slice(0, 8);
    const rv = L.teams.find(t => t.id !== team.id && typeof isRivalAbbr === 'function' && isRivalAbbr(team.abbr, t.abbr)) || L.teams[(team.id + 1) % L.teams.length];
    const opp = rv.lineup.map(id => L.players[id]).filter(Boolean).slice(0, 8);
    this.shooterName = Players.fullName(p).toUpperCase();
    this.shooterTeam = team;
    this.build([{ t: team, players: [p].concat(mates) }, { t: rv, players: opp }], 1);
    this.toMoney();
  },
  buildAllStar(L, sh) {
    const T = Contest.ensure(L) || { field: [sh.id], r1: {}, r2: {}, stage: 'r1' };
    // released shooters (no team) join the East side so the contest still runs
    const confOf = (q) => { const t = L.teams[q.teamId]; return t && t.conf !== 'E' ? 1 : 0; };
    const conf = confOf(sh);
    const others = (T ? T.field : []).filter(id => id !== sh.id).map(id => L.players[id]).filter(Boolean);
    const homeT = Object.assign({}, AllStar.TEAMS[conf]);
    const awayT = Object.assign({}, AllStar.TEAMS[1 - conf]);
    this.shooterName = Players.fullName(sh).toUpperCase();
    this.shooterTeam = L.teams[sh.teamId];
    this.build([{ t: homeT, players: [sh].concat(others.filter(q => confOf(q) === conf)) },
      { t: awayT, players: others.filter(q => confOf(q) !== conf) }], L.settings.difficulty);
    // the score to beat in this round
    const sc = Contest.stageScores(T);
    const ids = Contest.stageIds(T).filter(id => id !== sh.id && sc[id] != null);
    ids.sort((a, b) => sc[b] - sc[a]);
    const need = T.stage === 'r1' ? ids[2] : ids[0];
    this.toBeat = need != null ? { score: sc[need], name: L.players[need].last.toUpperCase(), final: T.stage !== 'r1' } : null;
    this.roundName = T.stage === 'r1' ? 'FIRST ROUND' : 'FINAL ROUND';
  },

  // a throwaway two-team league and a practice-mode match for the contest court
  build(defs, difficulty) {
    const players = {};
    const teams = defs.map((d, i) => {
      for (const p of d.players) { const c = JSON.parse(JSON.stringify(p)); c.injury = null; players[c.id] = c; }
      return Object.assign({}, d.t, { id: d.t.id != null ? d.t.id : 40 + i, lineup: d.players.map(p => p.id), w: 0, l: 0, history: [], titles: 0, market: 3, tier: 5 });
    });
    const ML = { temp: true, teams, players, history: { champions: [] }, settings: { difficulty, quarterLen: 12 }, year: 2026 };
    const m = new Match({
      L: ML, homeId: 0, awayId: 1, userSide: 0, quarterLen: 12, difficulty, settings: Game.settings, allStar: this.mode === 'allstar',
      practice: { lite: true, shotBonus: 0, userMove: (u, dt) => this.userMove(u, dt), event: (t) => { if (t === 'perfect') this.perfects++; } },
    });
    this.m = m;
    m.hideRefs = true;
    m.practiceSetup({ off: [Contest.SPOTS[0]], def: [] });
    m.ball.state = 'dead'; m.ball.holder = null;
    m.camTarget = MH.attackHoop(m, 0).x;
    m.ball.draw = () => Contest.drawBall(m.ball, this.holdMoney);
    m.underlay = () => this.drawSpots();
    // every shot leaves on its own ball so the shooter can grab the next one right away
    const launch = m.launchShot.bind(m);
    m.launchShot = (p, kind, chance, pts) => { launch(p, kind, chance, pts); this.onLaunch(p, pts); };
    const hoop = MH.attackHoop(m, 0);
    this.hoop = hoop;
    this.spotW = Contest.SPOTS.map(s => MH.toWorld(m, 0, s[0], s[1]));
    this.rackW = this.spotW.map(w => ({ x: w.x + (w.x > hoop.x ? 1 : -1) * 3.4, y: w.y }));
    this.rackProps = this.rackW.map((w, i) => ({ y: w.y, draw: () => this.drawRack(i) }));
    this.moneyRack = 4;
    this.resetRound();
    Snd.stopMusic();
    Snd.startCrowd();
    Snd.setCrowd(0.3);
  },
  resetRound() {
    const m = this.m;
    this.res = [0, 1, 2, 3, 4].map(() => [null, null, null, null, null]);
    this.rack = 0; this.slot = 0; this.curSlot = null;
    this.score = 0; this.makes = 0; this.att = 0; this.perfects = 0; this.streak = 0; this.bestStreak = 0;
    this.clock = Contest.TIME; this.balls = []; this.run = false; this.grabT = 0; this.holdMoney = false;
    this.over = false; this.allShot = false; this.endT = 0; this.countT = 0; this.result = null;
    m.teams[0].score = 0;
    m.msgs = []; m.meterFlash = null; m.fx.parts.length = 0;
    const u = m.user;
    const w = this.spotW[0];
    u.x = w.x; u.y = w.y; u.z = 0; u.vx = u.vy = u.vz = 0;
    u.setState('move'); u.shot = null; u.drive = null; u.onFire = false; u.hot = 0;
    u.face = this.hoop.x > u.x ? 1 : -1;
    m.energy[u.d.id] = 1;
    m.ball.state = 'dead'; m.ball.holder = null; m.ball.trail = [];
    m.props = this.rackProps.slice();
  },
  toMoney() {
    this.stage = 'money';
    this.paused = false;
    UI.focusId = 'ct_money_' + this.moneyRack;
  },
  startCount() {
    this.resetRound();
    this.stage = 'count';
    this.countT = 0;
    Input.clearAll();
  },

  // ---------- control: one button, the shooter runs between racks on his own ----------
  userMove(u, dt) {
    const m = this.m;
    u.sprint = false; u.defStance = false;
    if (this.stage !== 'play') return { x: 0, y: 0 };
    if (this.run) {
      const w = this.spotW[this.rack];
      const dx = w.x - u.x, dy = w.y - u.y, d = Math.hypot(dx, dy);
      if (d < 0.45) {
        this.run = false;
        u.x = w.x; u.y = w.y; u.vx = u.vy = 0;
        u.face = this.hoop.x > u.x ? 1 : -1;
        return { x: 0, y: 0 };
      }
      u.sprint = true;
      const sp = Math.min(u.maxSpeed(), 4 + d * 5);
      return { x: dx / d * sp, y: dy / d * sp };
    }
    if (!this.over && u.hasBall && (u.state === 'move' || u.state === 'catch') && !u.airborne && Input.stepPressed('shoot')) {
      u.face = this.hoop.x > u.x ? 1 : -1;
      m.startJumper(u, true);
      if (u.shot && !Input.isDown('shoot')) u.shot.quick = true;
    }
    // let go on the way up to shoot; a quick tap shoots on its own near the top
    const s = u.shot;
    if (u.state === 'shoot' && s && s.user && !s.released && !Input.isDown('shoot')) {
      if (s.phase === 'gather') s.quick = true;
      else if (!s.quick) m.releaseShot(u);
    }
    return { x: 0, y: 0 };
  },
  onLaunch(p, pts) {
    const m = this.m, b = m.ball, s = b.shot;
    if (!s) return;
    const cs = this.curSlot;
    const cb = new Ball(m);
    cb.state = 'shot'; cb.shot = s;
    cb.x = b.x; cb.y = b.y; cb.z = b.z; cb.trail = [];
    cb.money = cs ? cs.money : false;
    cb.r = cs ? cs.r : 0; cb.i = cs ? cs.i : 0;
    cb.valid = pts === 3 && !this.over;
    cb.fire = p.onFire;
    // only the first bounces make noise
    cb.m = { get sounds() { return cb.looseT < 0.9; } };
    this.balls.push(cb);
    if (cs) this.res[cs.r][cs.i] = 'air';
    this.curSlot = null; this.holdMoney = false;
    this.att++;
    b.state = 'dead'; b.holder = null; b.shot = null; b.trail = [];
    if (m.meterFlash) m.meterFlash.sub = null;
  },
  // grab the next ball, or jog to the next rack when this one is empty
  updateRacks(dt) {
    const m = this.m, u = m.user, b = m.ball;
    if (this.over || this.run) return;
    if (b.holder || u.state !== 'move' || u.airborne) { this.grabT = 0; return; }
    if (this.slot >= 5) {
      if (this.rack < 4) { this.rack++; this.slot = 0; this.run = true; }
      else { this.over = true; this.allShot = true; }
      return;
    }
    this.grabT += dt;
    if (this.grabT < 0.14) return;
    this.grabT = 0;
    b.give(u);
    u.setState('catch');
    u.face = this.hoop.x > u.x ? 1 : -1;
    b.updateHeld(0);
    const money = Contest.isMoney(this.moneyRack, this.rack, this.slot);
    this.holdMoney = money;
    this.curSlot = { r: this.rack, i: this.slot, money };
    this.res[this.rack][this.slot] = 'held';
    this.slot++;
    Snd.catchBall();
  },

  // ---------- contest balls ----------
  updateBall(cb, dt) {
    const m = this.m;
    if (cb.state === 'shot') {
      const s = cb.shot;
      s.t += dt;
      const k = Math.min(1, s.t / s.T);
      cb.x = U.lerp(s.sx, s.tx, k); cb.y = U.lerp(s.sy, s.ty, k);
      cb.z = s.sz + s.vz0 * s.t - 0.5 * G_BALL * s.t * s.t;
      cb.trail.push({ x: cb.x, y: cb.y, z: cb.z, fire: cb.fire });
      if (cb.trail.length > (cb.fire ? 8 : 4)) cb.trail.shift();
      if (k >= 1) this.resolve(cb);
    } else if (cb.state === 'net') {
      cb.trail.length = 0;
      cb.netT += dt;
      cb.z -= dt * 9;
      cb.x = U.lerp(cb.x, Court.HOOP_X[cb.hi], 0.3); cb.y = U.lerp(cb.y, 25, 0.3);
      if (cb.z < Court.RIM_Z - 1.6) { cb.loose(U.rand(-2, 2) - m.teams[0].dir * 1.5, U.rand(-1.5, 1.5), -6); cb.looseT = 0; }
    } else if (cb.state === 'loose') {
      cb.trail.length = 0;
      cb.updateLoose(dt);
      if (cb.looseT > 2.4) cb.gone = true;
    }
  },
  resolve(cb) {
    const m = this.m, s = cb.shot, hi = s.hi, dir = m.teams[0].dir;
    const hx = Court.HOOP_X[hi];
    const bounce = (T) => { s.sx = cb.x; s.sy = cb.y; s.sz = cb.z; s.tx = hx; s.ty = 25; s.tz = Court.RIM_Z; s.T = T; s.t = 0; s.vz0 = (s.tz - s.sz + 0.5 * G_BALL * T * T) / T; s.style = 'swish'; };
    switch (s.style) {
      case 'swish': this.through(cb); break;
      case 'rim': case 'roll':
        Snd.rim(0.6); m.fx.rimShake[hi] = 0.08; bounce(0.3); break;
      case 'bank':
        Snd.board(); bounce(0.2); break;
      case 'boardout':
        Snd.board(); cb.loose(dir * -U.rand(3, 7), U.rand(-4, 4), U.rand(2, 7)); this.miss(cb); break;
      case 'rimout': {
        Snd.rim(1);
        let dx = cb.x - hx, dy = cb.y - 25; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
        const sp = U.rand(4, 10);
        cb.loose(dx * sp - dir * U.rand(0, 3), dy * sp + U.rand(-2, 2), U.rand(5, 12));
        m.fx.rimShake[hi] = 0.15;
        this.miss(cb);
        break;
      }
      default: // airball
        cb.loose((s.tx - s.sx) / s.T, (s.ty - s.sy) / s.T, s.vz0 - G_BALL * s.T);
        m.say('AIRBALL!', '#ff4d5e', false, 1.2);
        this.miss(cb);
    }
    cb.looseT = 0;
  },
  through(cb) {
    const m = this.m, s = cb.shot, hi = s.hi, hx = Court.HOOP_X[hi];
    cb.state = 'net'; cb.netT = 0; cb.hi = hi;
    cb.x = hx; cb.y = 25; cb.z = Court.RIM_Z;
    m.fx.net[hi] = 1;
    Snd.swish();
    this.res[cb.r][cb.i] = 'make';
    if (!cb.valid) return;
    const pts = cb.money ? 2 : 1;
    this.score += pts; this.makes++;
    m.teams[0].score = this.score;
    this.streak++; this.bestStreak = Math.max(this.bestStreak, this.streak);
    m.fx.text(hx, 25, 12, '+' + pts, cb.money ? '#ffd23f' : '#ffffff');
    if (cb.money) { m.fx.confetti(hx, 25, 11, ['#e23a3a', '#ffffff', '#2f5fe0']); Snd.cheer(0.9, 1.6); m.excite = Math.min(1, m.excite + 0.3); }
    else { Snd.cheer(0.35, 1); m.excite = Math.min(1, m.excite + 0.12); }
    // hot hand: three straight makes set the shooter on fire until he misses
    const u = m.user;
    u.hot = (u.hot || 0) + 1;
    if (u.hot === 3 && !u.onFire) { u.onFire = true; m.say(u.name + ' IS ON FIRE!', '#ff7a1a', true, 1.4); Snd.cheer(1, 2); }
    if (this.res[cb.r].every(x => x === 'make')) { m.say('PERFECT RACK!', '#ffd23f', true, 1.5); Snd.organCharge(); }
  },
  miss(cb) {
    const m = this.m;
    this.res[cb.r][cb.i] = 'miss';
    this.streak = 0;
    const u = m.user;
    u.hot = 0;
    if (u.onFire) u.onFire = false;
    if (cb.money) Snd.ooh();
  },
  buzzer() {
    const m = this.m, u = m.user;
    this.over = true;
    Snd.buzzer();
    m.say('TIME!', '#ff4d5e', true, 1.4);
    // a ball still in the shooter's hands at the horn doesn't count
    if (m.ball.holder) { m.ball.state = 'dead'; m.ball.holder = null; this.holdMoney = false; }
    if (u.shot && !u.shot.released) u.shot.released = true;
    if (this.curSlot) { this.res[this.curSlot.r][this.curSlot.i] = null; this.curSlot = null; }
  },

  // ---------- main loop ----------
  update(dt) {
    if (UI.modalOpen) return;
    if (this.stage === 'select') return;
    const m = this.m;
    if (!m) return;
    if ((this.stage === 'play' || this.stage === 'count') && !this.paused && Input.stepPressed('pause')) { this.paused = true; UI.focusId = null; Input.clearAll(); return; }
    if (this.paused) return;
    if (this.stage === 'count') {
      const before = Math.ceil(2.4 - this.countT);
      this.countT += dt;
      const now = Math.ceil(2.4 - this.countT);
      if (now !== before && now > 0) Snd.tick();
      if (this.countT >= 2.4) { this.stage = 'play'; Snd.whistle(); m.say('GO!', '#3ddc84', true, 0.9); }
    }
    // game time: the GAME SPEED setting slows the shooter, so the clock and the racks slow
    // with him and the round stays fair against the computer's shooters
    const gdt = dt * m.speedK;
    if (this.stage === 'play' && !this.over) {
      const before = Math.ceil(this.clock);
      this.clock -= gdt;
      if (this.clock <= 5 && Math.ceil(this.clock) !== before && this.clock > 0) Snd.tick();
      if (this.clock <= 0) { this.clock = 0; this.buzzer(); }
    }
    m.update(dt);
    if (this.stage === 'play') this.updateRacks(gdt);
    for (const cb of this.balls) this.updateBall(cb, gdt);
    this.balls = this.balls.filter(cb => !cb.gone);
    m.props = this.rackProps.concat(this.balls.map(cb => ({
      depth: () => {
        const hx = Court.HOOP_X[cb.shot ? cb.shot.hi : (cb.hi || 0)];
        return Math.abs(cb.x - hx) < 1.6 && Math.abs(cb.y - 25) < 1.6 && cb.z > 6 && cb.z < 11.5 ? 25 : cb.y + 0.05;
      },
      draw: () => this.drawBall(cb),
    })));
    if (this.stage === 'play' && this.over) {
      const u = m.user;
      const busy = this.balls.some(cb => cb.state === 'shot') || (u.state === 'shoot' && u.shot && !u.shot.released);
      if (!busy) { this.endT += dt; if (this.endT > 1.3) this.finish(); }
    }
  },
  finish() {
    this.stage = 'end';
    this.endT = 0;
    const res = { score: this.score, makes: this.makes, att: this.att, perfects: this.perfects, streak: this.bestStreak, time: this.allShot ? this.clock : 0 };
    this.result = res;
    if (res.score >= 20 && typeof Ach !== 'undefined') Ach.unlock('sniper');
    if (this.mode === 'allstar') {
      const L = Game.league;
      Contest.userScore(L, this.p.pid, res.score);
      Game.save();
      Snd.fanfare();
    } else {
      const best = Game.settings.best3pt;
      // a scoreless round never becomes the record to beat
      res.newBest = res.score > 0 && (!best || res.score > best.score);
      if (res.newBest) {
        Game.settings.best3pt = { score: res.score, name: this.shooterName, team: this.shooterTeam ? this.shooterTeam.abbr : '' };
        Game.applySettings();
        Snd.fanfare();
      } else if (res.score === 0) Snd.sad();
      else Snd.coin();
    }
    UI.focusId = null;
  },

  // ---------- drawing ----------
  draw() {
    if (this.stage === 'select') { this.drawSelect(); return; }
    const m = this.m;
    if (!m) { Gfx.rect(0, 0, Gfx.W, Gfx.H, '#05060d'); return; }
    m.draw();
    HUD.draw(m);
    this.drawPanel();
    if (this.stage === 'money') this.drawMoney();
    else if (this.stage === 'count') this.drawCount();
    else if (this.stage === 'end') this.drawEnd();
    if (this.paused && !UI.modalOpen) this.drawPause();
  },
  drawBall(cb) {
    const ctx = Gfx.ctx;
    const fade = cb.state === 'loose' && cb.looseT > 1.9 ? U.clamp((2.4 - cb.looseT) / 0.5, 0, 1) : 1;
    ctx.globalAlpha = U.clamp(0.4 - cb.z * 0.02, 0.12, 0.4) * fade;
    Gfx.ellipse(Court.sx(cb.x), Court.sy(cb.y) + 0.5, Math.max(1.2, 2.2 - cb.z * 0.05), 1, '#000');
    ctx.globalAlpha = fade;
    Contest.drawBall(cb, cb.money);
    ctx.globalAlpha = 1;
  },
  // floor markers at the five shooting spots
  drawSpots() {
    const m = this.m;
    for (let i = 0; i < 5; i++) {
      const w = this.spotW[i];
      const sx = Court.sx(w.x), sy = Court.sy(w.y);
      const money = i === this.moneyRack;
      const next = this.run && i === this.rack;
      const col = money ? '#ffd23f' : '#ffffff';
      Gfx.ctx.globalAlpha = next ? 0.5 + Math.sin(m.time * 10) * 0.3 : 0.22;
      Gfx.ellipseLine(sx, sy, 6, 2.5, col);
      Gfx.ctx.globalAlpha = 1;
    }
  },
  drawRack(i) {
    const w = this.rackW[i];
    const sx = Court.sx(w.x), sy = Court.sy(w.y);
    const barY = Court.sy(w.y, 2.4);
    const money = i === this.moneyRack;
    const ctx = Gfx.ctx;
    ctx.globalAlpha = 0.3; Gfx.ellipse(sx, sy + 1, 12, 2, '#000'); ctx.globalAlpha = 1;
    Gfx.rect(sx - 10, barY, 1, sy - barY + 1, '#5a6075');
    Gfx.rect(sx + 9, barY, 1, sy - barY + 1, '#5a6075');
    Gfx.rect(sx - 12, barY, 24, 2, money ? '#ffd23f' : '#9aa3b5');
    Gfx.rect(sx - 12, barY + 2, 24, 1, '#2a2e3e');
    // the shooter takes balls from the end nearest to him
    const away = w.x > this.spotW[i].x ? 1 : -1;
    for (let k = 4; k >= 0; k--) {
      if (this.res[i][k] !== null) continue;
      const bx = sx - away * 10 + away * k * 5;
      ctx.drawImage(Contest.isMoney(this.moneyRack, i, k) ? Contest.moneySprite() : Sprites.ball(), bx - 3, barY - 6);
    }
  },
  drawPanel() {
    const W = Gfx.W;
    const pw = 330, ph = 40;
    const x = Math.floor((W - pw) / 2), y = 3;
    Gfx.rect(x, y, pw, ph, '#05060d');
    Gfx.rect(x + 1, y + 1, pw - 2, ph - 2, '#111733');
    Gfx.rect(x + 1, y + 1, pw - 2, 1, '#2e3a72');
    const team = this.shooterTeam;
    Gfx.rect(x + 1, y + 1, 3, ph - 2, team ? team.pri : '#ffd23f');
    Font.draw(Font.fit(this.shooterName || '', 150), x + 9, y + 5, '#ffffff');
    Font.draw(this.mode === 'allstar' ? '3-POINT CONTEST · ' + this.roundName : '3-POINT CONTEST', x + 9, y + 14, '#8a92b8');
    // racks
    for (let r = 0; r < 5; r++) {
      const gx = x + 9 + r * 31;
      for (let i = 0; i < 5; i++) {
        const st = this.res[r][i];
        const money = Contest.isMoney(this.moneyRack, r, i);
        const bx = gx + i * 5, by = y + 27;
        if (st === 'make') Gfx.rect(bx, by, 4, 6, money ? '#ffd23f' : '#3ddc84');
        else if (st === 'miss') { Gfx.rect(bx, by, 4, 6, '#3a1a26'); Gfx.rect(bx + 1, by + 2, 2, 2, '#ff4d5e'); }
        else if (st === 'air' || st === 'held') Gfx.frame(bx, by, 4, 6, '#ffffff');
        else Gfx.frame(bx, by, 4, 6, money ? '#d9b23a' : '#6a74a6');
      }
      if (this.stage === 'play' && r === this.rack && !this.over) Gfx.hline(gx, y + 35, 24, '#ffd23f');
    }
    // score
    Font.draw(String(this.score), x + 214, y + 6, '#ffd23f', { align: 'center', scale: 3, outline: '#05060d' });
    Font.draw('PTS', x + 214, y + 30, '#8a92b8', { align: 'center' });
    // clock
    const c = Math.max(0, this.clock);
    const low = c <= 10 && this.stage === 'play' && !this.over;
    const ct = c >= 10 ? String(Math.ceil(c - 0.001)) : c.toFixed(1);
    Font.draw(ct, x + pw - 40, y + 6, low ? (Math.floor(c * 4) % 2 ? '#ff4d5e' : '#ffffff') : '#ffffff', { align: 'center', scale: 3, outline: '#05060d' });
    Font.draw('TIME', x + pw - 40, y + 30, '#8a92b8', { align: 'center' });
    // target
    if (this.mode === 'allstar' && this.toBeat) {
      Font.draw((this.toBeat.final ? 'TO WIN ' : 'TO ADVANCE ') + (this.toBeat.score + 1), x + pw / 2, y + ph + 3, '#c8cce0', { align: 'center', outline: '#05060d' });
    } else if (this.mode === 'solo' && Game.settings.best3pt) {
      Font.draw('BEST ' + Game.settings.best3pt.score, x + pw / 2, y + ph + 3, '#c8cce0', { align: 'center', outline: '#05060d' });
    }
  },
  drawMoney() {
    const W = Gfx.W, H = Gfx.H;
    Gfx.ctx.globalAlpha = 0.55; Gfx.rect(0, 0, W, H, '#03040a'); Gfx.ctx.globalAlpha = 1;
    const pw = 300, ph = 150, x = Math.floor((W - pw) / 2), y = Math.floor(H / 2) - 58;
    Gfx.panel(x, y, pw, ph, { title: 'PICK YOUR MONEY RACK', titleColor: '#ffd23f' });
    const lines = U.wrapText(`25 BALLS ON 5 RACKS, ${Contest.TIME} SECONDS. THE LAST BALL ON EACH RACK IS A MONEY BALL WORTH 2. EVERY BALL ON YOUR MONEY RACK IS WORTH 2.`, 54);
    lines.forEach((l, i) => Font.draw(l, x + pw / 2, y + 18 + i * 9, '#c8cce0', { align: 'center' }));
    const by = y + 22 + lines.length * 9 + 4;
    const bw = 52;
    for (let i = 0; i < 5; i++) {
      const id = 'ct_money_' + i;
      const bx = x + 10 + i * (bw + 4);
      const label = ['CORNER', 'WING', 'TOP', 'WING', 'CORNER'][i];
      if (UI.button(id, bx, by, bw, 26, null, {
        autofocus: i === 4,
        draw: (bx2, by2, w2, h2, st) => {
          UI.drawButton(bx2, by2, w2, h2, null, st, { selected: this.moneyRack === i });
          Font.draw(String(i + 1), bx2 + w2 / 2, by2 + 4, '#ffd23f', { align: 'center' });
          Font.draw(label, bx2 + w2 / 2, by2 + 14, '#ffffff', { align: 'center' });
        },
      })) { this.moneyRack = i; this.startCount(); return; }
      if (UI.focusId === id) this.moneyRack = i;
    }
    Font.draw('THE GOLD RACK ON THE COURT IS YOUR MONEY RACK', x + pw / 2, by + 32, '#8a92b8', { align: 'center' });
    const hint = Input.touchMode ? 'TAP SHOOT TO RISE, LET GO AT THE TOP' : `HOLD ${this.m.btn('SHOOT')} TO RISE, RELEASE AT THE TOP (GREEN)`;
    Font.draw(hint, x + pw / 2, by + 43, '#ffffff', { align: 'center' });
    if (UI.back()) this.leave();
  },
  drawCount() {
    const n = Math.ceil(2.4 - this.countT);
    if (n <= 0) return;
    const k = (2.4 - this.countT) % 1;
    Font.draw(String(Math.min(3, n)), Gfx.W / 2, Math.round(Gfx.H * 0.4) - Math.round(k * 4), '#ffffff', { align: 'center', scale: 4, outline: '#05060d' });
  },
  drawEnd() {
    const W = Gfx.W, H = Gfx.H, r = this.result;
    if (!r) return;
    this.endT += U.fdt();
    Gfx.ctx.globalAlpha = Math.min(0.6, this.endT * 2); Gfx.rect(0, 0, W, H, '#03040a'); Gfx.ctx.globalAlpha = 1;
    const pw = 260, ph = 128, x = Math.floor((W - pw) / 2), y = Math.floor(H / 2) - 50;
    Gfx.panel(x, y, pw, ph, { title: this.allShot ? 'ALL 25 SHOTS UP!' : "TIME'S UP!", titleColor: '#ffd23f' });
    const k = U.easeOutBack(Math.min(1, this.endT * 3));
    Font.draw(String(r.score), W / 2 - 4, y + 18 + Math.round((1 - k) * 8), '#ffd23f', { align: 'right', scale: 4, outline: '#05060d' });
    Font.draw('POINTS', W / 2 + 4, y + 30, '#ffffff', { scale: 2 });
    Font.draw(`MAKES ${r.makes}/${r.att}   PERFECT ${r.perfects}   BEST STREAK ${r.streak}`, W / 2, y + 54, '#c8cce0', { align: 'center' });
    if (this.mode === 'solo') {
      const best = Game.settings.best3pt;
      if (r.newBest && r.score > 0) Font.draw(Math.floor(this.endT * 4) % 2 ? '★ NEW PERSONAL BEST ★' : '', W / 2, y + 66, '#3ddc84', { align: 'center' });
      else if (best) Font.draw('BEST: ' + best.score + ' (' + best.name + ')', W / 2, y + 66, '#8a92b8', { align: 'center' });
      const bw = 76, by = y + ph - 24;
      const fresh = this.endT < 0.8;   // ignore keys for a moment: SPACE was just shooting
      if (UI.button('ct_again', x + 10, by, bw, 16, 'TRY AGAIN', { style: 'primary', autofocus: true, noKey: fresh })) this.toMoney();
      if (UI.button('ct_new', x + 10 + bw + 6, by, bw, 16, 'NEW SHOOTER', { noKey: fresh })) { this.m = null; Snd.stopCrowd(); Snd.playMusic('theme'); this.stage = 'select'; }
      if (UI.button('ct_exit', x + 10 + (bw + 6) * 2, by, bw, 16, 'EXIT', { noKey: fresh })) this.leave();
    } else {
      const L = Game.league, T = L.allStar && L.allStar.three;
      let msg = '';
      if (T && T.done) msg = T.champ === this.p.pid ? 'YOU WON THE 3-POINT CONTEST!' : 'CHAMPION: ' + L.players[T.champ].last.toUpperCase() + ' (' + T.r2[T.champ] + ')';
      else if (T && T.stage === 'r2') msg = T.finalists.includes(this.p.pid) ? 'ON TO THE FINAL ROUND!' : 'ELIMINATED IN THE FIRST ROUND';
      Font.draw(msg, W / 2, y + 66, T && T.done && T.champ === this.p.pid ? '#3ddc84' : '#ffffff', { align: 'center' });
      if (UI.button('ct_cont', x + pw / 2 - 50, y + ph - 24, 100, 16, 'CONTINUE', { style: 'primary', autofocus: true })) this.leave();
    }
  },
  drawPause() {
    const W = Gfx.W, H = Gfx.H;
    Gfx.ctx.globalAlpha = 0.7; Gfx.rect(0, 0, W, H, '#03040a'); Gfx.ctx.globalAlpha = 1;
    const pw = 170, ph = 90, x = Math.floor((W - pw) / 2), y = Math.floor((H - ph) / 2);
    Gfx.panel(x, y, pw, ph, { title: 'PAUSED' });
    const items = [['resume', 'RESUME', 'primary'], ['restart', 'RESTART ROUND'], ['exit', this.mode === 'allstar' ? 'BACK TO ALL-STAR' : 'EXIT', 'danger']];
    items.forEach(([id, label, style], i) => {
      if (UI.button('ct_p_' + id, x + 12, y + 18 + i * 22, pw - 24, 16, label, { style: style || 'normal', autofocus: i === 0 })) {
        this.paused = false; Input.clearAll();
        if (id === 'restart') this.toMoney();
        else if (id === 'exit') this.leave();
      }
    });
    if (UI.back()) { this.paused = false; Input.clearAll(); }
  },
  leave() {
    if (this.mode === 'allstar') Game.go('allstar');
    else Game.go(this.p.back || 'title', this.p.backParams);
  },

  // ---------- shooter select (solo) ----------
  drawSelect() {
    const S = Gfx.safe;
    Scr.bg(null);
    Scr.header('3-POINT CONTEST', { noTeam: true, noCC: true, sub: 'PICK YOUR SHOOTER' });
    const L = this.srcL;
    const lx = S.x + 6, ly = S.y + 26, lw = 292, lh = 218;
    Gfx.panel(lx, ly, lw, lh, { title: this.poolTitle });
    Font.draw('3PT', lx + 226, ly + 4, '#8a92b8', { align: 'right' });
    Font.draw('OVR', lx + lw - 16, ly + 4, '#8a92b8', { align: 'center' });
    const rowH = 16, top = ly + 15, viewH = lh - 19;
    UI.beginScroll('ct_pool', lx + 4, top, lw - 8, viewH, this.pool.length * rowH);
    this.pool.forEach((p, i) => {
      const t = L.teams[p.teamId];
      const ry = top + i * rowH;
      if (UI.button('ct_p' + p.id, lx + 6, ry, lw - 14, rowH - 2, null, {
        autofocus: i === 0,
        draw: (x, y, w, h, st) => {
          UI.drawButton(x, y, w, h, null, st, {});
          Font.draw(Font.fit(Players.fullName(p).toUpperCase(), 116), x + 6, y + 4, '#ffffff');
          Font.draw(p.pos, x + 128, y + 4, '#8a92b8');
          if (this.leagueStars && t) Font.draw(t.abbr, x + 146, y + 4, Scr.teamColorText(t));
          UI.bar(x + 172, y + 5, 30, 4, (p.r.thr - 40) / 59, UI.ratingColor(p.r.thr));
          Font.draw(String(p.r.thr), x + 220, y + 4, UI.ratingColor(p.r.thr), { align: 'right' });
          Scr.ovrBox(x + w - 21, y + 2, p.ovr);
        },
      })) this.pickShooter(p);
    });
    UI.endScroll();
    // rules + best
    const rx = S.x + 304, rw = 170;
    Gfx.panel(rx, ly, rw, 142, { title: 'HOW IT WORKS' });
    const rules = U.wrapText(`SHOOT 25 BALLS FROM 5 RACKS AROUND THE ARC IN ${Contest.TIME} SECONDS. REGULAR BALLS ARE WORTH 1, MONEY BALLS 2. PICK ONE MONEY RACK WHERE EVERY BALL IS WORTH 2. HIT 3 IN A ROW TO CATCH FIRE. MAX SCORE ${Contest.MAX}.`, 29);
    rules.forEach((l, i) => Font.draw(l, rx + 8, ly + 16 + i * 9, '#c8cce0'));
    Gfx.panel(rx, ly + 146, rw, 44, { title: 'PERSONAL BEST' });
    const best = Game.settings.best3pt;
    if (best) {
      Font.draw(String(best.score), rx + 10, ly + 162, '#ffd23f', { scale: 2 });
      Font.draw(Font.fit(best.name, 120), rx + 40, ly + 160, '#ffffff');
      Font.draw(best.team || '', rx + 40, ly + 170, '#8a92b8');
    } else Font.draw('NO SCORE YET', rx + rw / 2, ly + 164, '#4a5280', { align: 'center' });
    if (this.careerL) {
      if (UI.button('ct_toggle', rx, ly + 196, rw, 16, this.leagueStars ? 'SHOW MY TEAM' : 'SHOW LEAGUE SHARPSHOOTERS', {})) this.useLeague(!this.leagueStars);
    }
    if (Scr.backButton()) this.leave();
  },
};
