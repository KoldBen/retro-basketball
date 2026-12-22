'use strict';
// =====================================================================
//  Match: real-time 5-on-5 game engine (rules, physics, control, stats)
// =====================================================================

const DIFF = [
  { name: 'ROOKIE', aiShoot: -0.07, userShoot: 0.05, window: 1.6, react: 0.30, aiSteal: 0.45, userSteal: 0.12, aiIQ: 0.6, protect: 0.5 },
  { name: 'PRO', aiShoot: -0.025, userShoot: 0.02, window: 1.15, react: 0.22, aiSteal: 0.85, userSteal: 0.05, aiIQ: 0.8, protect: 0.7 },
  { name: 'ALL-STAR', aiShoot: 0.015, userShoot: 0, window: 0.9, react: 0.16, aiSteal: 1.15, userSteal: 0, aiIQ: 0.92, protect: 0.88 },
  { name: 'HALL OF FAME', aiShoot: 0.045, userShoot: -0.02, window: 0.7, react: 0.11, aiSteal: 1.45, userSteal: -0.04, aiIQ: 1.0, protect: 1.0 },
];

// GAME SPEED (Settings and the pause menu): the whole game runs slower or faster, clocks
// included, so scores and stats come out the same at every speed. FAST is the original pace.
const GAME_SPEEDS = [{ name: 'SLOW', k: 0.65 }, { name: 'NORMAL', k: 0.8 }, { name: 'FAST', k: 1 }];

// ---------------------------------------------------------------
//  particles & floating text
// ---------------------------------------------------------------
class FX {
  constructor(m) { this.m = m; this.parts = []; this.texts = []; this.rimShake = [0, 0]; this.net = [0, 0]; }
  burst(x, y, z, n, colors, speed = 8, life = 0.6, grav = 20, size = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * U.rand(0.3, 1);
      this.parts.push({ x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: U.rand(0.2, 1) * speed, life: life * U.rand(0.6, 1.2), max: life, c: U.pick(colors), size, grav });
    }
    if (this.parts.length > 500) this.parts.splice(0, this.parts.length - 500);
  }
  spark(x, y, z) { this.burst(x, y, z, 14, ['#ffffff', '#ffe066', '#ffb000'], 9, 0.5, 25); }
  confetti(x, y, z, cols) { this.burst(x, y, z, 40, cols || ['#ff4d5e', '#4da3ff', '#ffd23f', '#3ddc84', '#ffffff'], 12, 1.4, 9, 1); }
  dust(x, y) { this.burst(x, y, 0.2, 6, ['#c8b89a', '#a89878'], 4, 0.4, 5); }
  flame(x, y, z) { this.parts.push({ x, y, z, vx: U.rand(-1, 1), vy: 0, vz: U.rand(2, 5), life: 0.35, max: 0.35, c: U.pick(['#ff7a1a', '#ffb000', '#ff4d1a', '#ffe066']), size: 1, grav: -4 }); }
  text(x, y, z, str, color = '#ffffff', big = false) { this.texts.push({ x, y, z, str, color, t: 0, big }); }
  update(dt) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) { this.parts.splice(i, 1); continue; }
      p.vz -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.z < 0) { p.z = 0; p.vz *= -0.3; p.vx *= 0.6; p.vy *= 0.6; }
    }
    for (let i = this.texts.length - 1; i >= 0; i--) { const t = this.texts[i]; t.t += dt; if (t.t > 1.1) this.texts.splice(i, 1); }
    for (let i = 0; i < 2; i++) { if (this.rimShake[i] > 0) this.rimShake[i] -= dt; if (this.net[i] > 0) this.net[i] -= dt * 2; }
  }
  draw() {
    const ctx = Gfx.ctx;
    for (const p of this.parts) {
      ctx.globalAlpha = U.clamp(p.life / p.max * 1.5, 0, 1);
      Gfx.rect(Court.sx(p.x), Court.sy(p.y, p.z), p.size, p.size, p.c);
    }
    ctx.globalAlpha = 1;
    for (const t of this.texts) {
      const k = t.t / 1.1;
      const px = Court.sx(t.x), py = Court.sy(t.y, t.z) - Math.round(k * 14);
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      Font.draw(t.str, px, py, t.color, { align: 'center', outline: '#05060d', scale: t.big ? 2 : 1 });
      ctx.globalAlpha = 1;
    }
  }
}

// ---------------------------------------------------------------
//  Match
// ---------------------------------------------------------------
class Match {
  // o: { L, homeId, awayId, userSide (0 home, 1 away, -1 none), quarterLen, difficulty, settings, demo, playoff, label }
  constructor(o) {
    this.o = o;
    this.L = o.L;
    this.demo = !!o.demo;
    this.practice = o.practice || null;   // tutorial / practice court (hooks object)
    this.userSide = o.userSide == null ? 0 : o.userSide;
    this.settings = o.settings || Save.DEFAULTS;
    this.diff = DIFF[o.difficulty == null ? 1 : o.difficulty];
    this.qLen = Math.max(1, o.quarterLen || 3) * 60;
    this.otLen = Math.max(45, Math.round(this.qLen * 5 / 12));
    this.sounds = !this.demo;
    this.time = 0;
    this.box = {}; this.energy = {};
    this.fx = new FX(this);
    this.ball = new Ball(this);
    const home = this.L.teams[o.homeId], away = this.L.teams[o.awayId];
    this.teams = [this.makeTeam(home, 0), this.makeTeam(away, 1)];
    this.setKits(home, away);
    // user team attacks right in the first half
    const firstRight = this.userSide >= 0 ? this.userSide : 0;
    this.teams[firstRight].dir = 1; this.teams[1 - firstRight].dir = -1;
    this.period = 1; this.clock = this.qLen; this.shotClock = 24; this.clockRunning = false;
    this.phase = 'intro'; this.pt = 0;
    this.offense = 0; this.possT = 0;
    this.tipWinner = -1;
    this.msgs = [];
    this.excite = 0.3;
    this.timeScale = 1; this.slowT = 0;
    this.user = null;
    this.helper = null;
    this.shooterNow = null;
    this.lastShotSide = 0; this.reboundHoop = 1; this.rimTouched = false;
    this.deadT = 0; this.deadFn = null;
    this.ft = null; this.inb = null;
    this.result = null;
    this.buzzerPending = false;
    this.meterFlash = null;
    this.stats = { lead: 0, maxLead: [0, 0], runs: [] };
    this.refs = this.makeRefs();
    this.banners = (this.L.history && this.L.history.champions ? this.L.history.champions.filter(c => c.teamId === home.id).map(c => c.year) : []).slice(0, 8);
    this.jerseys = (home.retired || []).slice(-6);
    this.rivalry = !this.demo && typeof isRivalAbbr === 'function' && isRivalAbbr(home.abbr, away.abbr);
    if (this.rivalry) this.excite = 0.5;
    this.passHint = null;
    this.quarterSummary = null;
    this.events = [];
    this.highlights = { dunks: 0, threes: 0, blocks: 0 };
    this.timeouts = [3, 3];
    this.run = { side: -1, pts: 0, said: 0 };
    this.tip = null; this.holdT = 0;
    // attendance: the user's home crowd reflects fan support (and arena level)
    let occupancy = 0.9;
    if (this.L.user && !this.L.temp && home.id === this.L.user.teamId) occupancy = U.clamp(0.42 + this.L.user.fan / 100 * 0.5 + (this.L.user.facilities.arena - 1) * 0.02, 0.4, 0.98);
    if (o.playoff || o.allStar) occupancy = 0.98;
    this.occupancy = occupancy;
    Court.build(home, { occupancy });
    Court.S.camX = 47;
    this.placeTipoff();
    this.pt = 0;
  }

  makeTeam(t, side) {
    const L = this.L;
    const roster = t.lineup.map(id => L.players[id]).filter(p => p && !p.injury);
    const extra = t.lineup.map(id => L.players[id]).filter(p => p && p.injury);
    while (roster.length < 5 && extra.length) roster.push(extra.shift());
    for (const p of t.lineup.map(id => L.players[id]).filter(Boolean)) { this.box[p.id] = Sim.newBox(); this.energy[p.id] = 1; }
    const T = { t, side, roster, active: [], bench: [], score: 0, q: [0, 0, 0, 0], fouls: 0, kit: null, dir: 1, play: null, mod: 0, fouledOut: new Set() };
    T.active = roster.slice(0, 5).map((p, i) => new CourtPlayer(this, p, side, i));
    T.bench = roster.slice(5);
    T.starters = roster.slice(0, 5).map(p => p.id);
    T.style = this.styleFor(T, side);
    // shooting modifiers
    if (this.L.user && t.id === this.L.user.teamId && !this.demo) T.mod = Career.teamMod(L) + (side === 0 ? Career.homeCourtBonus(L) : 0);
    else T.mod = side === 0 ? 0.008 : 0;
    return T;
  }

  // game plan: yours from the settings, AI teams play to their roster
  styleFor(T, side) {
    if (this.practice) return Object.assign({}, AI.NO_STYLE);
    if (side === this.userSide && !this.demo) {
      const s = this.settings.style || {};
      return { off: AI.STYLES.off[s.off] ? s.off : 'balanced', def: AI.STYLES.def[s.def] ? s.def : 'balanced' };
    }
    return AI.teamStyle(T);
  }

  setKits(home, away) {
    const hk = { jersey: home.home[0], trim: home.home[1] };
    let ak = { jersey: away.away[0], trim: away.away[1] };
    if (U.colorDist(hk.jersey, ak.jersey) < 0.22) ak = { jersey: away.home[0] === '#FFFFFF' ? U.shade(away.sec, -0.1) : away.home[0], trim: away.pri };
    if (U.colorDist(hk.jersey, ak.jersey) < 0.22) ak = { jersey: '#1a1a1a', trim: away.pri };
    this.teams[0].kit = hk; this.teams[1].kit = ak;
  }

  makeRefs() {
    const mk = (id) => ({ id: 9000 + id, looks: { skin: U.randi(0, 5), hair: U.pick([0, 1, 4]), hairColor: U.randi(0, 2), beard: 0, headband: false, sleeve: false, shoe: 1 }, height: 74 });
    return [
      { d: mk(1), x: 47, y: -1.2, face: 1, whistle: 0, anim: 0 },
      { d: mk(2), x: 47, y: 51.2, face: -1, whistle: 0, anim: 0 },
    ];
  }

  get all() { return this.teams[0].active.concat(this.teams[1].active); }
  // the GAME SPEED setting, read live so a change in the pause menu applies at once
  // (the title-screen demo always runs at full speed)
  get speedK() { return this.demo ? 1 : (GAME_SPEEDS[this.settings.speed] || GAME_SPEEDS[1]).k; }
  // trailing late and the leader can run out the clock: foul to get the ball back
  mustFoul(side) {
    if (this.practice || this.phase !== 'live' || this.period < 4) return false;
    const tr = this.trailingBy(side);
    if (tr <= 0 || tr > 8) return false;
    return this.clock < 40 && (this.clock < this.shotClock + 2 || (tr >= 4 && this.clock < 25));
  }
  get periodName() { return this.period <= 4 ? U.ordinal(this.period) : (this.period === 5 ? 'OT' : (this.period - 4) + 'OT'); }
  trailingBy(side) { return this.teams[1 - side].score - this.teams[side].score; }
  get clockSmall() { return this.period >= 4 && this.clock < 120; }
  isUserTeam(side) { return side === this.userSide; }
  get defenseAuto() { return this.settings.defense === 'auto' && !this.practice; }

  say(text, color = '#ffffff', big = true, dur = 1.5) {
    this.msgs.push({ text, color, big, t: 0, dur });
    if (this.msgs.length > 3) this.msgs.shift();
  }
  slowmo(t, scale = 0.35) { this.slowT = t; this.slowScale = scale; }
  emit(type, data) {
    data = data || {};
    if (this.practice) { if (this.practice.event) this.practice.event(type, data); }
    else if (!this.demo && this.userSide >= 0 && typeof Ach !== 'undefined') Ach.event(this, type, data);
  }
  // halt play after a practice rep (no inbounds, no clock)
  practiceHalt() { this.phase = 'dead'; this.pt = 0; this.deadT = 99; this.deadFn = null; this.clockRunning = false; }
  whistle(double) {
    if (this.sounds) Snd.whistle(double);
    for (const r of this.refs) r.whistle = 0.9;
  }

  // ---------------------------------------------------------------
  //  positioning
  // ---------------------------------------------------------------
  placeTipoff() {
    for (const T of this.teams) {
      const d = T.dir;
      const spots = [[-10, 0], [-6, 14], [-5, -12], [-3, 9], [-1.3, 0]];
      T.active.forEach((p, i) => {
        const s = spots[i] || [-8, 0];
        p.x = 47 + s[0] * d; p.y = 25 + s[1];
        if (i === 4) { p.x = 47 - 1.3 * d; p.y = 25; }
        p.vx = p.vy = p.z = p.vz = 0; p.state = 'idle'; p.face = d;
        p.tx = p.x; p.ty = p.y;
      });
    }
    this.ball.state = 'dead'; this.ball.holder = null;
    this.ball.x = 47; this.ball.y = 25.2; this.ball.z = 5;
  }

  // ---------------------------------------------------------------
  //  main update
  // ---------------------------------------------------------------
  update(rdt) {
    let scale = this.speedK;
    if (this.slowT > 0) { this.slowT -= rdt; scale *= this.slowScale; }
    if (this.fastForward()) scale *= 2.4;
    const dt = rdt * scale;
    this.timeScale = scale;
    this.time += dt;
    if (this.switchT > 0) this.switchT -= dt;
    this.pt += dt;
    switch (this.phase) {
      case 'intro': this.updateIntro(dt); break;
      case 'tipoff': this.updateTipoff(dt); break;
      case 'live': this.updateLive(dt); break;
      case 'dead': this.updateDead(dt); break;
      case 'inbound': this.updateInbound(dt); break;
      case 'ft': this.updateFT(dt); break;
      case 'break': this.updateBreak(dt); break;
      case 'final': this.updateFinal(dt); break;
    }
    this.fx.update(dt);
    for (const m of this.msgs) m.t += rdt;
    this.msgs = this.msgs.filter(m => m.t < m.dur);
    if (this.meterFlash) { this.meterFlash.t += rdt; if (this.meterFlash.t > 1) this.meterFlash = null; }
    this.updateRefs(dt);
    this.updateCamera(rdt);
    this.updateTips(rdt);
    if (this.userSide >= 0) {
      const deficit = this.teams[1 - this.userSide].score - this.teams[this.userSide].score;
      if (deficit > (this.maxDeficit || 0)) this.maxDeficit = deficit;
    }
    // crowd
    let base = this.rivalry ? 0.34 : 0.22;
    if (this.o.playoff) base += 0.12;
    if (this.clockSmall && Math.abs(this.teams[0].score - this.teams[1].score) <= 6) base = 0.6;
    this.excite = U.approach(this.excite, base, rdt * 0.12);
    if (this.sounds && this.phase === 'live' && base > 0.5 && this.offense === 1 && this.time - (this.lastChant || 0) > 9 && Math.random() < 0.01) {
      this.lastChant = this.time; Snd.defenseChant();
    }
    if (this.sounds && Math.floor(this.time * 2) !== Math.floor((this.time - dt) * 2)) Snd.setCrowd(this.excite);
    Gfx.updateShake(rdt);
  }

  btn(name) {
    const d = Input.device;
    if (Input.touchMode) return name;
    if (d === 'gamepad') return { SHOOT: 'A', PASS: 'X', STEAL: 'X', BLOCK: 'A' }[name] || name;
    return { SHOOT: 'SPACE', PASS: 'E', STEAL: 'E', BLOCK: 'SPACE' }[name] || name;
  }
  showTip(key, text) {
    if (this.demo || this.userSide < 0 || this.tip || this.practice) return;
    const seen = Game.settings.tipsSeen || (Game.settings.tipsSeen = {});
    if (seen[key]) return;
    seen[key] = true;
    Game.applySettings();
    this.tip = { text, t: 0, dur: 6 };
  }
  updateTips(rdt) {
    if (this.tip) { this.tip.t += rdt; if (this.tip.t > this.tip.dur) this.tip = null; return; }
    if (this.demo || this.userSide < 0) return;
    const u = this.user;
    if (this.phase === 'live' && u && u.hasBall) {
      this.holdT += rdt;
      this.showTip('shoot', `HOLD ${this.btn('SHOOT')} TO JUMP AND LET GO AT THE TOP FOR A PERFECT SHOT. A QUICK TAP JUST SHOOTS.`);
      if (this.holdT > 7) this.showTip('pass', `PRESS ${this.btn('PASS')} TO PASS TO THE TEAMMATE YOU AIM AT. CUTTERS NEAR THE RIM GET AN ALLEY-OOP.`);
      if (this.holdT > 14) this.showTip('moves', 'KEEP RUNNING ONE WAY TO SPRINT. CUT HARD NEXT TO A DEFENDER TO CROSS HIM OVER.');
    } else if (this.phase === 'live' && u && this.offense !== this.userSide && this.mustFoul(this.userSide)) {
      this.showTip('foul', `TRAILING LATE! GET CLOSE TO THE BALL HANDLER AND PRESS ${this.btn('STEAL')} - A FOUL STOPS THE CLOCK AND GETS YOU THE BALL BACK.`);
    } else if (this.phase === 'live' && u && this.offense !== this.userSide && !this.defenseAuto) {
      this.showTip('defense', Input.touchMode
        ? 'DEFENSE! STAY BETWEEN YOUR MAN AND THE HOOP. TAP STEAL NEAR THE BALL (FAR AWAY IT SWITCHES PLAYER). BLOCK JUMPS.'
        : `DEFENSE! STAY BETWEEN YOUR MAN AND THE HOOP. ${this.btn('STEAL')} = STEAL (FAR AWAY IT SWITCHES PLAYER), ${this.btn('BLOCK')} = JUMP.`);
    } else if (this.phase === 'ft' && this.ft && this.ft.shooter.side === this.userSide && this.ft.st === 'aim') {
      this.showTip('ft', `FREE THROW: PRESS ${this.btn('SHOOT')} WHEN THE WHITE MARKER IS IN THE GREEN.`);
    }
  }

  fastForward() {
    if (this.demo || this.userSide < 0 || this.practice) return false;
    if (this.phase !== 'live' && this.phase !== 'inbound') return false;
    if (!this.defenseAuto) return false;
    if (this.offense === this.userSide) return false;
    if (this.clockSmall) return false;
    return true;
  }

  updateCamera(dt) {
    const half = Gfx.W / 2 / Court.S.ppf;
    let target = this.ball.x;
    if (this.camTarget != null) target = this.camTarget;
    else if (this.phase === 'live' && this.ball.holder) target += this.teams[this.ball.holder.side].dir * 6;
    // at either end the whole basket stanchion stays in view instead of being cut by the screen edge
    const lo = half - 7.8, hi = Court.LEN - half + 7.8;
    target = lo > hi ? 47 : U.clamp(target, lo, hi);
    Court.S.camX = U.lerp(Court.S.camX, target, Math.min(1, dt * 3));
  }

  updateRefs(dt) {
    if (this.hideRefs) return;
    for (let i = 0; i < 2; i++) {
      const r = this.refs[i];
      const tx = U.clamp(this.ball.x + (i === 0 ? -6 : 8) * (this.teams[this.offense].dir), 6, 88);
      const dx = tx - r.x;
      const sp = U.clamp(dx * 2, -13, 13);
      r.x += sp * dt;
      r.moving = Math.abs(sp) > 1.5;
      if (r.moving) r.face = sp > 0 ? 1 : -1;
      r.anim += dt * (0.6 + Math.abs(sp) / 9);
      if (r.whistle > 0) r.whistle -= dt;
    }
  }

  // ---------------------------------------------------------------
  //  phases
  // ---------------------------------------------------------------
  updateIntro(dt) {
    for (const p of this.all) { p.updatePhysics(dt); }
    if (this.pt > (this.demo ? 0.4 : 2.2)) this.startTipoff();
  }

  startTipoff() {
    this.phase = 'tipoff'; this.pt = 0;
    this.placeTipoff();
    const b = this.ball;
    b.state = 'toss'; b.x = 47; b.y = 25; b.z = 6; b.vz = 15;
    this.jumpBall = { decided: false, userPressed: -1 };
    if (this.sounds) Snd.whistle(false);
    if (!this.demo) this.say(this.period > 4 ? 'OVERTIME!' : 'TIP OFF', '#ffd23f', true, 1.2);
  }

  updateTipoff(dt) {
    const b = this.ball;
    const jumpers = [this.teams[0].active[4], this.teams[1].active[4]];
    if (b.state === 'toss') {
      b.vz -= G_BALL * dt; b.z += b.vz * dt;
      // user timing
      if (this.userSide >= 0 && Input.stepPressed('shoot') && this.jumpBall.userPressed < 0) this.jumpBall.userPressed = b.vz;
      if (b.vz < 3 && !jumpers[0].airborne) {
        for (const j of jumpers) { j.startJump(1); j.state = 'jump'; }
      }
      if (b.vz < -1 && !this.jumpBall.decided) {
        this.jumpBall.decided = true;
        let w = jumpers.map(j => Math.pow(j.reach + j.jumpH, 3));
        if (this.userSide >= 0 && this.jumpBall.userPressed !== -1) {
          const q = 1 - Math.min(1, Math.abs(this.jumpBall.userPressed - 2) / 10);
          w[this.userSide] *= 1 + q * 1.5;
        }
        const winSide = Math.random() * (w[0] + w[1]) < w[0] ? 0 : 1;
        this.tipWinner = winSide;
        const T = this.teams[winSide];
        const mate = U.pick(T.active.filter(p => p.slot !== 4 && p.slot <= 2));
        const dx = mate.x - b.x, dy = mate.y - b.y, l = Math.hypot(dx, dy) || 1;
        const sp = Math.min(20, l / 0.7);
        b.loose(dx / l * sp, dy / l * sp, 3);
        b.lastTeam = winSide; b.lastTouch = jumpers[winSide];
        this.offense = winSide;
        for (const p of this.all) if (p.state === 'idle') p.setState('move');
        this.phase = 'live'; this.pt = 0;
        this.clockRunning = true;
        AI.newPossession(this, winSide);
        AI.assignDefense(this, 1 - winSide);
        if (this.sounds) Snd.catchBall();
      }
    }
    for (const p of this.all) { p.updatePhysics(dt); p.integrate(dt, 0, 0); }
  }

  updateLive(dt) {
    const b = this.ball;
    // period already expired (e.g. free throws awarded at the buzzer): end it once the ball is dead
    if (!this.practice && this.clock <= 0 && b.state !== 'shot' && b.state !== 'net' && !this.buzzerPending) { this.clock = 0; this.endPeriod(); return; }
    this.possT += dt;
    // shooter reference for AI contests
    this.shooterNow = null;
    for (const p of this.all) if ((p.state === 'shoot' && p.shot && !p.shot.released) || (p.state === 'drive' && p.drive && !p.drive.released)) this.shooterNow = p;
    this.updateUser(dt);
    this.chooseHelper();
    // AI + movement
    for (const p of this.all) {
      p.updatePhysics(dt);
      if (p.state === 'idle') p.setState('move');
      if (p.state === 'catch' && p.st > 0.1) p.setState('move');
      if (p.state === 'pass' && p.st > 0.2) p.setState('move');
      if (p.state === 'reach' && p.st > 0.3) p.setState('move');
      if ((p.state === 'stumble' || p.state === 'fall') && p.stun <= 0) p.setState('move');
      if (p.state === 'hold' && p.st > 0.3) p.setState('move');
      if (p.state === 'cheer' && p.st > 0.8) p.setState('move');
      if (p.state === 'shoot') this.updateShooter(p, dt);
      if (p.state === 'drive') { this.updateDrive(p, dt); continue; }
      let dv;
      if (p === this.user) dv = this.practice && this.practice.userMove ? this.practice.userMove(p, dt) : this.userMove(p, dt);
      else {
        this.think(p, dt); dv = p.seek(p.tx, p.ty, p.sprint);
        if (p.hasBall && !p.airborne) {
          if (p.x < 2 && dv.x < 0) dv.x = 5; if (p.x > Court.LEN - 2 && dv.x > 0) dv.x = -5;
          if (p.y < 2 && dv.y < 0) dv.y = 5; if (p.y > Court.WID - 2 && dv.y > 0) dv.y = -5;
          p.x = U.clamp(p.x, 0.35, Court.LEN - 0.35); p.y = U.clamp(p.y, 0.35, Court.WID - 0.35);
        }
      }
      if (p.state === 'shoot' && !p.airborne) dv = { x: 0, y: 0 };
      p.integrate(dt, dv.x, dv.y);
      this.drain(p, dt);
    }
    this.collide();
    this.updateBall(dt);
    // clocks
    if (this.clockRunning && !this.practice) {
      this.clock -= dt;
      for (const p of this.all) p.box.min += dt / 60;
      if (b.state !== 'shot' && b.state !== 'net') {
        const before = Math.ceil(this.shotClock);
        this.shotClock -= dt;
        if (this.sounds && this.offense === this.userSide && this.shotClock < 5.5 && Math.ceil(this.shotClock) !== before && this.clock > this.shotClock) Snd.tick();
        if (this.shotClock <= 0 && this.clock > 0.3 && this.phase === 'live') { this.shotClock = 0; this.shotClockViolation(); return; }
      }
      if (this.clock <= 0) {
        this.clock = 0;
        this.clockRunning = false;
        if (b.state === 'shot' && b.shot && b.shot.releasedAt > 0) this.buzzerPending = true;
        else { this.endPeriod(); return; }
      }
    }
    this.benchRecover(dt);
    this.checkOOB();
  }

  updateDead(dt) {
    if (this.ball.state === 'deadball' || this.ball.state === 'net') this.updateBall(dt);
    for (const p of this.all) {
      p.updatePhysics(dt);
      if (p.state === 'shoot' || p.state === 'drive') { if (!p.airborne) p.setState('move'); }
      if ((p.state === 'stumble' || p.state === 'fall') && p.stun <= 0) p.setState('move');
      if (p.state === 'cheer' && p.st > 0.9) p.setState('move');
      const dv = p.seek(p.tx, p.ty, false);
      p.integrate(dt, dv.x * 0.5, dv.y * 0.5);
    }
    this.collide();
    this.deadT -= dt;
    if (this.deadT <= 0 && this.deadFn) { const f = this.deadFn; this.deadFn = null; f(); }
  }

  queueDead(t, fn) {
    this.phase = 'dead'; this.pt = 0;
    this.deadT = t; this.deadFn = fn;
    this.clockRunning = false;
    for (const p of this.all) { p.tx = p.x + p.vx * 0.3; p.ty = p.y + p.vy * 0.3; p.defStance = false; }
  }

  updateBreak(dt) {
    for (const p of this.all) p.updatePhysics(dt);
    const auto = this.demo ? 1.5 : 4.0;
    if (this.pt > auto || (this.pt > 0.6 && !this.demo && (Input.stepPressed('confirm') || Input.stepPressed('shoot') || Input.pointer.stepReleased))) {
      this.startPeriod();
    }
  }

  updateFinal(dt) {
    for (const p of this.all) {
      p.updatePhysics(dt);
      const dv = p.seek(p.tx, p.ty, false);
      p.integrate(dt, dv.x * 0.4, dv.y * 0.4);
    }
    this.updateBall(dt);
  }

  // ---------------------------------------------------------------
  //  AI dispatch
  // ---------------------------------------------------------------
  think(p, dt) {
    const b = this.ball;
    if (p.pmode === 'frozen') { p.tx = p.x; p.ty = p.y; p.defStance = p.side !== this.offense; return; }
    if (p.busy && p.state !== 'move') { p.tx = p.x; p.ty = p.y; return; }
    if (b.state === 'held' && b.holder) {
      if (b.holder === p) { AI.handler(this, p, dt); return; }
      if (b.holder.side === p.side) AI.offBall(this, p, dt);
      else AI.defend(this, p, dt);
      return;
    }
    if (b.state === 'pass' && b.pass) {
      if (b.pass.from.side === p.side) AI.offBall(this, p, dt);
      else AI.defend(this, p, dt);
      return;
    }
    if (b.state === 'shot' || (b.state === 'loose' && b.offRim)) { AI.rebound(this, p, dt); return; }
    if (b.state === 'loose') {
      // two closest per team chase, others hold position
      const T = this.teams[p.side].active.slice().sort((a, c) => U.dist(a.x, a.y, b.x, b.y) - U.dist(c.x, c.y, b.x, b.y));
      if (T.indexOf(p) < 2) AI.chaseLoose(this, p, dt);
      else if (p.side === b.lastTeam) AI.offBall(this, p, dt);
      else AI.defend(this, p, dt);
      return;
    }
    p.tx = p.x; p.ty = p.y;
  }

  chooseHelper() {
    this.helper = null;
    const b = this.ball;
    if (!b.holder || b.state !== 'held') return;
    const h = b.holder;
    const defSide = 1 - h.side;
    const hoop = MH.attackHoop(this, h.side);
    const dh = MH.dist(h, hoop);
    if (dh > 14) return;
    const hDef = AI.defenderOf(this, h);
    if (hDef && MH.dist(hDef, hoop) < dh - 0.5) return; // still in front
    let best = null, bv = Infinity;
    for (const d of this.teams[defSide].active) {
      if (d === hDef || d === this.user) continue;
      const mx = (h.x + hoop.x) / 2, my = (h.y + hoop.y) / 2;
      const v = U.dist(d.x, d.y, mx, my) - (d.slot >= 3 ? 3 : 0);
      if (v < bv) { bv = v; best = d; }
    }
    if (best && bv < 14) this.helper = best;
  }

  drain(p, dt) {
    const base = 1 / (this.qLen * 3.2);
    const staF = 1.5 - p.r.sta / 100;
    const sp = Math.hypot(p.vx, p.vy);
    let k = base * staF * (p.sprint && sp > 5 ? 2.1 : sp > 2 ? 1 : 0.5);
    p.energy = p.energy - k * dt;
  }
  benchRecover(dt) {
    const rec = 1 / (this.qLen * 1.6) * (this.L.user && !this.demo ? Career.energyRecovery(this.L) : 1);
    for (const T of this.teams) for (const d of T.bench) this.energy[d.id] = Math.min(1, this.energy[d.id] + rec * dt);
  }

  // ---------------------------------------------------------------
  //  user control
  // ---------------------------------------------------------------
  updateUser(dt) {
    if (this.userSide < 0) { this.user = null; return; }
    const b = this.ball;
    const T = this.teams[this.userSide];
    const onOff = this.offense === this.userSide;
    let u = this.user;
    if (u && !T.active.includes(u)) u = null;
    if (b.state === 'held' && b.holder && b.holder.side === this.userSide && b.holder.state !== 'inbound') u = b.holder;
    else if (b.state === 'pass' && b.pass && b.pass.to.side === this.userSide) u = b.pass.to;
    else if (b.state === 'held' && b.holder && b.holder.side !== this.userSide) {
      if (this.defenseAuto) u = null;
      else {
        const target = b.holder.state === 'inbound' && this.inb ? this.inb.recv : b.holder;
        if (this.lastOppHolder !== target) {
          // auto-switch to the on-ball defender when the ball changes hands
          const d = AI.defenderOf(this, target);
          if (d) u = d;
          this.lastOppHolder = target;
        }
        if (!u) u = AI.defenderOf(this, target) || T.active[0];
      }
    } else if (b.state === 'loose' || b.state === 'shot') {
      if (!u || (b.state === 'loose' && b.looseT > 0.25 && !this.defenseAuto)) {
        if (!u || U.dist(u.x, u.y, b.x, b.y) > 8) {
          u = U.minBy(T.active, p => U.dist(p.x, p.y, b.x, b.y));
        }
      }
      if (this.defenseAuto && !onOff && b.state === 'shot') u = null;
    }
    if (onOff && !u) u = T.active[0];
    if (u !== this.user) {
      // on defense, flash a ring under the player you now control
      if (this.user && u && !onOff) this.switchT = 0.35;
      this.user = u;
    }
    // pass hint
    this.passHint = null;
    if (u && u.hasBall && u.state === 'move') {
      const mv = Input.move();
      this.passHint = this.pickPassTarget(u, mv.x, mv.y);
    }
  }

  switchUser() {
    const b = this.ball;
    const T = this.teams[this.userSide];
    const cands = T.active.filter(p => p !== this.user);
    const nxt = U.minBy(cands, p => U.dist(p.x, p.y, b.x, b.y));
    if (nxt) { this.user = nxt; this.switchT = 0.35; if (this.sounds) Snd.move(); this.emit('switch', { p: nxt }); }
  }

  pickPassTarget(u, dx, dy) {
    const mates = this.teams[u.side].active.filter(o => o !== u);
    const l = Math.hypot(dx, dy);
    if (l > 0.35) {
      let best = null, bv = -Infinity;
      for (const o of mates) {
        const ox = o.x - u.x, oy = o.y - u.y, ol = Math.hypot(ox, oy) || 1;
        const cos = (ox * dx + oy * dy) / (ol * l);
        if (cos < 0.25) continue;
        const v = cos * 2 - ol / 70 + AI.passSafety(this, u, o) * 0.9;
        if (v > bv) { bv = v; best = o; }
      }
      if (best) return best;
    }
    let best = null, bv = -Infinity;
    for (const o of mates) {
      const v = AI.shotValue(this, o) * (0.4 + AI.passSafety(this, u, o) * 0.6) - MH.dist(u, o) / 120 + (o.ai.mode === 'cut' ? 0.2 : 0);
      if (v > bv) { bv = v; best = o; }
    }
    return best;
  }

  // Two buttons. SHOOT: shoot (tap = quick shot, hold and let go at the top = perfect shot),
  // near the rim a layup or dunk; on defense, jump to block. PASS: pass (cutters near the rim
  // get an alley-oop); on defense, steal when close or switch player when far.
  // Sprinting and crossovers happen on their own.
  userMove(u, dt) {
    const mv = Input.move();
    const b = this.ball;
    const onOff = this.offense === this.userSide;
    u.defStance = false;
    // a pass is on its way to him: he runs to meet the ball on his own, whatever the stick
    // says (aiming at him used to carry him right past it). SHOOT pressed now is saved for
    // the catch instead of jumping: he shoots as soon as he has the ball.
    const inc = b.state === 'pass' && b.pass && b.pass.to === u ? b.pass : null;
    if (inc) {
      if (Input.stepPressed('shoot') && !inc.oop) u.catchShoot = true;
      return u.state === 'move' || u.state === 'catch' ? u.seek(inc.tx, inc.ty, true) : { x: 0, y: 0 };
    }
    if (!u.hasBall) u.catchShoot = false;
    this.autoSprint(u, mv, dt);
    const canAct = u.state === 'move' || u.state === 'catch';
    // ---------- with the ball ----------
    if (u.hasBall) {
      if (canAct) {
        const shootNow = Input.stepPressed('shoot') || u.catchShoot;
        u.catchShoot = false;
        if (shootNow) {
          const hoop = MH.attackHoop(this, u.side);
          const d = MH.dist(u, hoop);
          const towards = (hoop.x - u.x) * u.vx + (hoop.y - u.y) * u.vy > 0;
          if (d < 4.5 || (d < 8.5 && towards && Math.hypot(u.vx, u.vy) > 5)) {
            this.startDrive(u, AI.canDunk(u, d, this) ? 'dunk' : 'layup');
          } else this.startJumper(u, true);
          if (u.state === 'shoot' && u.shot && !Input.isDown('shoot')) u.shot.quick = true;
        } else if (Input.stepPressed('pass')) {
          const tgt = this.pickPassTarget(u, mv.x, mv.y);
          if (tgt) this.doPass(u, tgt, this.lobTo(tgt));
        } else if (Input.pointer.stepTap) {
          const w = Court.toWorld(Input.pointer.tapX, Input.pointer.tapY);
          const tgt = U.minBy(this.teams[u.side].active.filter(o => o !== u), o => U.dist(o.x, o.y + 1.5, w.x, w.y + 3));
          if (tgt && U.dist(tgt.x, tgt.y, w.x, w.y + 3) < 7) this.doPass(u, tgt, this.lobTo(tgt));
        } else this.autoJuke(u, mv, dt);
      }
      // let go of SHOOT: on the way up it fires; a quick tap shoots on its own near the top
      if (u.state === 'shoot' && u.shot && !u.shot.released && u.shot.user && !Input.isDown('shoot')) {
        if (u.shot.phase === 'gather') u.shot.quick = true;
        else if (!u.shot.quick) this.releaseShot(u);
      }
    } else if (onOff || b.state === 'loose' || b.state === 'shot') {
      // ---------- offense without ball / loose ball ----------
      if (Input.stepPressed('shoot') && !u.airborne && u.cd.jump <= 0 && canAct) { u.startJump(1); u.cd.jump = 0.7; }
      if (Input.stepPressed('pass') && !onOff) this.switchUser();
    } else {
      // ---------- defense ----------
      const h = b.holder;
      const dh = h ? U.dist(u.x, u.y, h.x, h.y) : 99;
      if (h && dh < 9) { u.defStance = true; u.face = h.x > u.x ? 1 : -1; }
      if (canAct) {
        if (Input.stepPressed('shoot') && !u.airborne && u.cd.jump <= 0) { u.startJump(1); u.cd.jump = 0.6; }
        else if (Input.stepPressed('pass')) {
          if (h && dh < 5) { if (u.cd.steal <= 0) this.trySteal(u); }
          else this.switchUser();
        }
      }
    }
    if (!canAct && u.state !== 'shoot' && u.state !== 'reach') return { x: 0, y: 0 };
    if (u.state === 'shoot' && !u.airborne) return { x: u.vx * 0.5, y: u.vy * 0.5 };
    const sp = u.maxSpeed();
    return { x: mv.x * sp, y: mv.y * sp };
  }

  // keep running the same way for a moment and you break into a sprint
  // (with the ball only in the open, where nobody can strip you)
  autoSprint(u, mv, dt) {
    const mag = Math.hypot(mv.x, mv.y);
    if (mag > 0.5) {
      const dir = u.runDir;
      const same = dir && (dir.x * mv.x + dir.y * mv.y) / mag > 0.8;
      u.runT = same ? (u.runT || 0) + dt : 0;
      u.runDir = { x: mv.x / mag, y: mv.y / mag };
    } else u.runT = 0;
    const open = !u.hasBall || AI.nearestOpp(this, u).d > 5;
    u.sprint = u.runT > 0.4 && open && u.energy > 0.12;
  }

  // dribble moves happen on their own: cut hard next to a defender, or keep driving into one
  autoJuke(u, mv, dt) {
    const mag = Math.hypot(mv.x, mv.y);
    // a short memory of where you were heading, to spot a hard cut
    const mem = u.mvMem || (u.mvMem = { x: mv.x, y: mv.y });
    const k = Math.min(1, dt * 8);
    const prevX = mem.x, prevY = mem.y;
    mem.x += (mv.x - mem.x) * k; mem.y += (mv.y - mem.y) * k;
    if (u.cd.juke > 0 || mag < 0.5) { u.pushT = 0; return; }
    const near = AI.nearestOpp(this, u);
    if (!near.p || near.d > 4.2 || near.p.airborne || near.p.stun > 0) { u.pushT = 0; return; }
    const pm = Math.hypot(prevX, prevY);
    if (pm > 0.5 && (prevX * mv.x + prevY * mv.y) / (pm * mag) < 0.15) {
      this.doJuke(u, { x: mv.x / mag, y: mv.y / mag });
      mem.x = mv.x; mem.y = mv.y; u.pushT = 0;
      return;
    }
    // stuck pushing into a defender who's walling off the hoop: cross him over toward the middle
    const hoop = MH.attackHoop(this, u.side);
    const into = ((near.p.x - u.x) * mv.x + (near.p.y - u.y) * mv.y) / (near.d * mag) > 0.6 && MH.between(u, near.p, hoop, 0.9);
    u.pushT = into ? (u.pushT || 0) + dt : 0;
    if (u.pushT > 0.45) {
      let lx = -(u.y - near.p.y), ly = u.x - near.p.x;
      if ((25 - u.y) * ly < 0) { lx = -lx; ly = -ly; }
      lx += (hoop.x - u.x) * 0.03; ly += (hoop.y - u.y) * 0.03;
      this.doJuke(u, { x: lx, y: ly });
      u.cd.juke = 1.6;
      u.pushT = 0;
    }
  }

  // passes to a cutter near the rim who can finish go up as alley-oops
  lobTo(o) {
    if (o.ai.mode !== 'cut' && o.ai.mode !== 'roll') return false;
    const hoop = MH.attackHoop(this, o.side);
    return MH.dist(o, hoop) < 12 && (o.r.ath > 62 || o.d.height > 80);
  }

  // ---------------------------------------------------------------
  //  actions
  // ---------------------------------------------------------------
  startJumper(p, user) {
    if (!p.hasBall || (p.busy && p.state !== 'catch')) return;
    p.setState('shoot');
    const w = 0.05 * this.diff.window * (0.75 + (p.r.thr + p.r.mid) / 400);
    p.shot = { phase: 'gather', t: 0, user, released: false, meter: 0, window: w, startD: new Map() };
    for (const df of this.teams[1 - p.side].active) p.shot.startD.set(df, MH.dist(df, p));
    p.vx *= 0.4; p.vy *= 0.4;
    const hoop = MH.attackHoop(this, p.side);
    p.face = hoop.x > p.x ? 1 : -1;
    if (!user) p.shot.aiRelease = U.rand(-0.05, 0.05);
  }

  pumpFake(p) {
    p.setState('hold');
    p.shot = null;
    this.emit('pumpfake', { p });
    if (this.sounds) Snd.catchBall();
  }

  updateShooter(p, dt) {
    const s = p.shot;
    if (!s) { p.setState('move'); return; }
    s.t += dt;
    if (s.phase === 'gather') {
      p.vx *= 0.8; p.vy *= 0.8;
      if (s.t >= 0.13) {
        s.phase = 'rise'; s.t = 0;
        p.vz = Math.sqrt(2 * G_PLAYER * p.jumpH * 0.85); p.z = 0.01;
        s.apexT = p.vz / G_PLAYER;
        s.meterT = s.apexT + 0.2;
        s.ideal = s.apexT / s.meterT;
      }
    } else if (s.phase === 'rise' && !s.released) {
      s.meter = Math.min(1, s.t / s.meterT);
      if (!s.user && s.t >= s.apexT + s.aiRelease) this.releaseShot(p);
      else if (s.quick && s.t >= s.apexT * 0.85) this.releaseShot(p);
      else if (s.meter >= 1) this.releaseShot(p);
    }
  }

  releaseShot(p) {
    const s = p.shot;
    if (!s || s.released || !p.hasBall) return;
    s.released = true;
    const hi = MH.hoopIdx(this, p.side);
    const three = Court.isThree(p.x, p.y, hi);
    let timing = 0, label = null, color = '#ffffff';
    if (s.user && s.quick) {
      // a quick tap: no timing bonus, no penalty
      const near = AI.nearestOpp(this, p);
      this.meterFlash = { label: 'QUICK SHOT', color: '#c8cce0', t: 0, meter: s.meter, ideal: s.ideal, window: s.window, sub: near.d > 7 ? 'WIDE OPEN' : near.d > 4.2 ? 'OPEN' : near.d > 2.4 ? 'CONTESTED' : 'SMOTHERED', subColor: near.d > 4.2 ? '#a8e05f' : '#ff9f43' };
    } else if (s.user) {
      const e = s.meter - (s.ideal || 0.7);
      const w = s.window;
      const ae = Math.abs(e);
      if (ae <= w) { timing = 0.22; label = 'PERFECT!'; color = '#3ddc84'; if (this.sounds) Snd.meterGreen(); this.emit('perfect', { p }); }
      else if (ae <= w * 2.4) { timing = 0.06; label = 'GOOD'; color = '#a8e05f'; }
      else if (ae <= w * 4.2) { timing = -0.08; label = e < 0 ? 'EARLY' : 'LATE'; color = '#ffd23f'; }
      else { timing = -0.2; label = e < 0 ? 'WAY EARLY' : 'WAY LATE'; color = '#ff4d5e'; }
      const near = AI.nearestOpp(this, p);
      const sub = near.d > 7 ? ['WIDE OPEN', '#3ddc84'] : near.d > 4.2 ? ['OPEN', '#a8e05f'] : near.d > 2.4 ? ['CONTESTED', '#ff9f43'] : ['SMOTHERED', '#ff4d5e'];
      this.meterFlash = { label, color, t: 0, meter: s.meter, ideal: s.ideal, window: w, sub: sub[0], subColor: sub[1] };
    } else {
      const skill = (three ? p.r.thr : p.r.mid) / 100;
      const roll = Math.random();
      timing = roll < 0.12 + skill * 0.18 ? 0.2 : roll < 0.62 ? 0.05 : roll < 0.9 ? -0.07 : -0.18;
    }
    const ch = this.shotChance(p, 'jumper', { timing, startD: s.startD });
    this.launchShot(p, 'jumper', ch, three ? 3 : 2);
  }

  startDrive(p, kind) {
    if (!p.hasBall || (p.busy && p.state !== 'catch')) return;
    p.setState('drive');
    p.drive = { phase: 'gather', t: 0, kind, released: false };
  }

  updateDrive(p, dt) {
    const dr = p.drive;
    if (!dr) { p.setState('move'); return; }
    dr.t += dt;
    const hi = MH.hoopIdx(this, p.side), hx = Court.HOOP_X[hi];
    if (dr.phase === 'gather') {
      const dx = hx - p.x, dy = 25 - p.y, l = Math.hypot(dx, dy) || 1;
      const sp = U.clamp(Math.hypot(p.vx, p.vy), 6, 15);
      p.vx = dx / l * sp; p.vy = dy / l * sp;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.face = p.vx >= 0 ? 1 : -1;
      if (dr.t >= 0.12) {
        dr.phase = 'leap'; dr.t = 0;
        const hm = dr.kind === 'dunk' ? 1.2 : 0.95;
        p.vz = Math.sqrt(2 * G_PLAYER * p.jumpH * hm); p.z = 0.01;
        dr.apexT = p.vz / G_PLAYER;
        const d = Math.hypot(hx - p.x, 25 - p.y);
        const stop = dr.kind === 'dunk' ? 1.0 : 1.8;
        const travel = Math.max(0, d - stop);
        const hs = Math.min(18, travel / (dr.apexT * 0.95));
        p.vx = (hx - p.x) / (d || 1) * hs; p.vy = (25 - p.y) / (d || 1) * hs;
      }
      return;
    }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (!dr.released && dr.t >= dr.apexT * (dr.kind === 'dunk' ? 0.92 : 0.82)) {
      dr.released = true;
      if (p.hasBall) this.launchShot(p, dr.kind, this.shotChance(p, dr.kind, {}), 2);
    }
    if (p.hang > 0) { p.vx *= 0.8; p.vy *= 0.8; }
    if (!p.airborne && dr.t > 0.05) { p.setState('move'); p.drive = null; }
  }

  // chance a shot goes in
  shotChance(p, kind, info = {}) {
    const x = info.x != null ? info.x : p.x, y = info.y != null ? info.y : p.y;
    const hi = MH.hoopIdx(this, p.side);
    const hx = Court.HOOP_X[hi];
    const d = U.dist(x, y, hx, 25);
    const three = Court.isThree(x, y, hi);
    const r = p.r;
    let c;
    if (kind === 'dunk') c = 0.88 + ((r.ins + r.ath) / 2 - 72) * 0.003;
    else if (kind === 'layup') c = 0.68 + (r.ins - 75) * 0.005 - Math.max(0, d - 4) * 0.02;
    else if (d < 10) c = 0.47 + ((r.ins + r.mid) / 2 - 75) * 0.0045;
    else if (!three) c = 0.44 - (d - 10) * 0.004 + (r.mid - 75) * 0.0045;
    else {
      c = 0.36 + (r.thr - 78) * 0.0048;
      if (d > 26) c -= (d - 26) * 0.03;
      if (d > 32) c -= (d - 32) * 0.02;
    }
    let contest = 0;
    const co = info.closeout || 0;
    for (const df of this.teams[1 - p.side].active) {
      let dd = Math.max(0.5, U.dist(df.x, df.y, x, y) - co);
      // late closeouts contest less: blend with the distance when the shot started
      if (info.startD && info.startD.has(df)) dd = dd * 0.45 + info.startD.get(df) * 0.55;
      if (dd > 8) continue;
      const front = dd < 2.2 || MH.between({ x, y }, df, { x: hx, y: 25 }, 1.1);
      if (!front) continue;
      let pen;
      if (kind === 'jumper') {
        pen = dd < 2 ? 0.2 : dd < 3.5 ? 0.12 : dd < 5 ? 0.06 : 0.02;
        pen *= 0.7 + df.r.pdef / 250;
        if (df.airborne) pen += 0.05;
      } else {
        pen = dd < 2 ? 0.11 : dd < 3.5 ? 0.07 : dd < 5 ? 0.03 : 0.01;
        pen *= 0.6 + df.r.idef / 250;
        if (dd < 5) pen += Math.max(0, (df.r.blk - 70) * 0.002 + (df.d.height - p.d.height) * 0.004);
        if (df.airborne) pen += 0.03;
        if (kind === 'dunk') pen *= 0.5;
      }
      if (df.stun > 0) pen *= 0.2;
      contest = Math.max(contest, pen);
    }
    if (contest === 0) c += kind === 'jumper' ? 0.05 : 0.04;
    c -= contest;
    if (kind !== 'jumper') {
      // traffic in the paint
      let traffic = 0;
      for (const df of this.teams[1 - p.side].active) if (U.dist(df.x, df.y, hx, 25) < 7 && !(df.stun > 0)) traffic++;
      c -= Math.max(0, traffic - 1) * (kind === 'dunk' ? 0.025 : 0.035);
    }
    c -= (1 - p.energy) * 0.1;
    if (p.onFire) c += 0.09;
    if (p.d.clutch && this.clockSmall) c += 0.04;
    if (this.userSide >= 0) c += p.side === this.userSide ? this.diff.userShoot : this.diff.aiShoot;
    c += this.teams[p.side].mod;
    if (this.practice && this.practice.shotBonus && p.side === this.userSide) c += this.practice.shotBonus;
    if (info.timing != null) c += info.timing;
    else if (info.estimate) c += 0.04;
    return U.clamp(c, 0.02, 0.97);
  }

  launchShot(p, kind, chance, pts) {
    const b = this.ball;
    const hi = MH.hoopIdx(this, p.side);
    const hx = Court.HOOP_X[hi];
    const dir = this.teams[p.side].dir;
    const hp = p.ballHoldPos();
    const dist = U.dist(p.x, p.y, hx, 25);
    // foul?
    let fouler = null;
    for (const df of this.teams[1 - p.side].active) {
      if (this.practice) break;
      const dd = MH.dist(df, p);
      if (dd < 2.5 && (df.airborne || kind !== 'jumper')) {
        let fp = kind === 'jumper' ? 0.06 : 0.1;
        if (df === this.user) fp += 0.04;
        if (df.d.pers === 'Hothead') fp += 0.04;
        if (Math.random() < fp) { fouler = df; break; }
      }
    }
    let made = Math.random() < (fouler ? chance * 0.6 : chance);
    // block?
    let blocker = null;
    for (const df of this.teams[1 - p.side].active) {
      if (df === fouler || !df.airborne) continue;
      const dd = MH.dist(df, p);
      const top = df.z + df.reach + 0.6;
      if (dd < 3.6 && top > hp.z - 0.6) {
        let bp = kind === 'jumper' ? 0.05 : kind === 'layup' ? 0.28 : 0.12;
        bp *= Math.pow(df.r.blk / 70, 2) * U.clamp(1 + (df.d.height - p.d.height) * 0.03, 0.6, 1.5);
        if (df === this.user) bp *= this.practice ? 4 : 1.6;
        bp *= MH.between(p, df, { x: hx, y: 25 }, 0.9) ? 1.2 : 0.4;
        if (Math.random() < bp) { blocker = df; break; }
      }
    }
    if (blocker) made = false;
    // trajectory style
    let style;
    if (blocker) style = 'blocked';
    else if (made) {
      if (kind === 'dunk') style = 'dunk';
      else if (kind === 'layup') style = Math.random() < 0.5 ? 'bank' : 'roll';
      else { const r = Math.random(); style = r < 0.6 ? 'swish' : r < 0.85 ? 'rim' : (Math.abs(p.y - 25) > 6 && dist < 20 ? 'bank' : 'rim'); }
    } else {
      if (kind === 'dunk') style = 'rimout';
      else if (chance < 0.16 && Math.random() < 0.35) style = 'air';
      else style = Math.random() < 0.78 ? 'rimout' : 'boardout';
    }
    let tx = hx, ty = 25, tz = Court.RIM_Z + 0.1;
    if (style === 'rimout') { const a = U.rand(0, Math.PI * 2); tx += Math.cos(a) * 0.75; ty += Math.sin(a) * 0.75; }
    if (style === 'air') { tx += -dir * U.rand(-3, 2.5); ty += U.rand(-2, 2); tz = 8.5; }
    if (style === 'bank' || style === 'boardout') { tx = Court.BOARD_X[hi] + dir * BALL_R; ty = 25 + U.clamp((p.y - 25) * 0.15, -1.2, 1.2); tz = 11.3; }
    let T;
    if (kind === 'jumper') T = U.clamp(0.55 + dist * 0.026, 0.62, 1.45);
    else if (kind === 'layup') T = style === 'bank' ? 0.36 : 0.42;
    else T = 0.13;
    const vz0 = (tz - hp.z + 0.5 * G_BALL * T * T) / T;
    b.state = 'shot'; b.holder = null;
    b.lastTouch = p; b.lastTeam = p.side;
    b.trail = [];
    const passRecent = p.passFrom && this.time - p.passTime < 4.5 && p.passFrom.side === p.side;
    b.shot = {
      shooter: p, kind, pts, made, chance, style, blocker, fouler, blockAt: blocker ? (kind === 'jumper' ? 0.1 : 0.04) : 0,
      sx: hp.x, sy: hp.y, sz: hp.z, tx, ty, tz, T, t: 0, vz0, hi, releasedAt: this.clock,
      assister: passRecent ? p.passFrom : null, banked: false, three: pts === 3, dist,
    };
    p.passFrom = null;
    this.lastShotSide = p.side; this.reboundHoop = hi; this.rimTouched = false;
    p.box.fga++; if (pts === 3) p.box.tpa++;
    if (this.practice) {
      const u = this.user;
      const contested = !!(u && u.side !== p.side && u.airborne && MH.dist(u, p) < 4.8);
      this.emit('shot', { p, kind, pts, made, blocked: !!blocker, contested, dist });
    }
    if (fouler) {
      this.whistle(true);
      this.say('FOUL: ' + fouler.name, '#ffd23f', false, 1.6);
    }
    if (kind === 'dunk' && made) {
      p.hang = 0.28; p.vz = Math.max(p.vz, 1); p.vx *= 0.3; p.vy *= 0.3;
    }
    if (pts === 3 && this.sounds && kind === 'jumper' && p.side === 0) this.excite = Math.min(1, this.excite + 0.1);
  }

  doPass(from, to, lob, inbound = false) {
    if (!from.hasBall || !to) return;
    const b = this.ball;
    const hp = from.ballHoldPos();
    const speed = lob ? 27 : 46;
    let tx = to.x, ty = to.y;
    let dist = U.dist(from.x, from.y, tx, ty);
    let T = Math.max(0.16, dist / speed);
    for (let i = 0; i < 2; i++) {
      tx = to.x + to.vx * T * 0.8; ty = to.y + to.vy * T * 0.8;
      dist = U.dist(from.x, from.y, tx, ty); T = Math.max(0.16, dist / speed);
    }
    let oop = false;
    if (lob && !inbound) {
      const hoop = MH.attackHoop(this, to.side);
      const dTo = MH.dist(to, hoop);
      if (dTo < 14 && (to.r.ath > 60 || to.d.height > 80)) {
        oop = true;
        tx = hoop.x - this.teams[to.side].dir * 1.5;
        ty = 25 + U.clamp((to.y - 25) * 0.3, -1.5, 1.5);
        dist = U.dist(from.x, from.y, tx, ty);
        T = U.clamp(dist / 22, 0.6, 1.15);
      }
    }
    tx = U.clamp(tx, 1.5, Court.LEN - 1.5);
    ty = U.clamp(ty, 1.5, Court.WID - 1.5);
    b.state = 'pass'; b.holder = null;
    b.pass = { from, to, sx: hp.x, sy: hp.y, sz: hp.z, tx, ty, tz: oop ? 10.2 : 4.3, T, t: 0, lob, oop, apex: lob ? (oop ? 3.5 : 6) : Math.min(2, dist * 0.04), checked: new Set(), inbound };
    b.lastTouch = from; b.lastTeam = from.side;
    from.setState('pass');
    to.passFrom = from; to.passTime = this.time; to.catchShoot = false;
    if (this.sounds) Snd.swipe();
  }

  doJuke(p, dir) {
    if (p.cd.juke > 0 || !p.hasBall || (p.busy && p.state !== 'catch')) return;
    p.cd.juke = 1.0;
    const near = AI.nearestOpp(this, p);
    let dx, dy;
    if (dir) { dx = dir.x; dy = dir.y; }
    else if (near.p) {
      const ox = p.x - near.p.x, oy = p.y - near.p.y;
      const side = Math.random() < 0.5 ? 1 : -1;
      dx = -oy * side; dy = ox * side;
      const hoop = MH.attackHoop(this, p.side);
      dx += (hoop.x - p.x) * 0.05;
    } else { dx = this.teams[p.side].dir; dy = 0; }
    const l = Math.hypot(dx, dy) || 1;
    p.burst = 0.3; p.burstX = dx / l; p.burstY = dy / l;
    if (this.sounds) Snd.squeak();
    this.emit('juke', { p, near: near.p && near.d < 6.5 ? near.p : null });
    if (near.p && near.d < 5.5 && !near.p.airborne && near.p.stun <= 0) {
      let pb = 0.13 + (p.r.hnd - near.p.r.pdef) * 0.006 + (near.p.state === 'reach' ? 0.28 : 0);
      if (p === this.user) pb += 0.05;
      if (near.p === this.user) pb *= 0.55;
      if (Math.random() < pb) {
        const fallP = 0.25 + (p.r.hnd - 82) * 0.012;
        if (Math.random() < fallP) {
          near.p.setState('fall'); near.p.stun = 1.2;
          this.say('ANKLES!', '#ff7a1a', true, 1.2);
          this.emit('ankles', { p, victim: near.p });
          if (this.sounds) Snd.ooh();
          this.excite = Math.min(1, this.excite + 0.3);
          this.fx.dust(near.p.x, near.p.y);
        } else {
          near.p.setState('stumble'); near.p.stun = 0.5;
        }
      }
    }
  }

  trySteal(def) {
    if (def.busy && def.state !== 'move') return;
    def.setState('reach'); def.cd.steal = 0.75;
    if (this.sounds) Snd.swipe();
    const h = this.ball.holder;
    if (!h || h.side === def.side || this.ball.state !== 'held' || h.state === 'inbound' || this.phase !== 'live') return;
    const d = U.dist(def.x, def.y, this.ball.x, this.ball.y);
    if (d > 3.5 || (h.airborne && h.state === 'shoot')) return;
    const behind = !MH.between(h, def, MH.attackHoop(this, h.side), 1.4);
    let p = 0.15 + (def.r.stl - h.r.hnd) * 0.006 + (h.sprint ? 0.05 : 0) - (h.burst > 0 ? 0.06 : 0);
    if (def === this.user) p += this.diff.userSteal + (this.practice ? 0.22 : 0);
    if (h === this.user) p *= this.diff.protect;
    if (h.state === 'shoot' || h.state === 'drive') p += 0.08;
    // trailing late, a reach-in is usually a deliberate foul to stop the clock
    const foulP = this.practice ? 0 : this.mustFoul(def.side) ? 0.6 : 0.05 + (behind ? 0.1 : 0) + (def.d.pers === 'Hothead' ? 0.04 : 0);
    const r = Math.random();
    if (r < p) {
      this.ball.stealer = def; this.ball.stealVictim = h;
      if (h.state === 'shoot' || h.state === 'drive') { h.shot = null; h.drive = null; if (!h.airborne) h.setState('move'); }
      if (Math.random() < 0.45) this.gainPossession(def);
      else {
        const dx = def.x - h.x, dy = def.y - h.y, l = Math.hypot(dx, dy) || 1;
        this.ball.loose(dx / l * U.rand(5, 9) + U.rand(-2, 2), dy / l * U.rand(5, 9) + U.rand(-2, 2), U.rand(2, 5));
        this.ball.lastTeam = def.side; this.ball.lastTouch = def;
      }
      if (this.sounds) Snd.steal();
    } else if (r < p + foulP) {
      this.callFoul(def, h, 'reach');
    }
  }

  // ---------------------------------------------------------------
  //  ball
  // ---------------------------------------------------------------
  updateBall(dt) {
    const b = this.ball;
    switch (b.state) {
      case 'held': if (b.holder) b.updateHeld(dt); break;
      case 'pass': this.updatePass(dt); break;
      case 'shot': this.updateShot(dt); break;
      case 'loose': b.updateLoose(dt); this.pickups(); break;
      case 'deadball': b.updateLoose(dt); break;
      case 'net': {
        b.netT += dt;
        b.z -= dt * 9; b.x = U.lerp(b.x, Court.HOOP_X[b.netHoop], 0.3); b.y = U.lerp(b.y, 25, 0.3);
        if (b.z < Court.RIM_Z - 1.6) { b.state = 'deadball'; b.vx = U.rand(-1, 1); b.vy = U.rand(-1, 1); b.vz = -6; }
        break;
      }
    }
    if (b.state === 'shot' || b.state === 'pass' || b.state === 'loose') {
      const fire = b.state === 'shot' && b.shot && b.shot.shooter.onFire;
      if (b.state === 'shot' || fire) {
        b.trail.push({ x: b.x, y: b.y, z: b.z, fire });
        if (b.trail.length > (fire ? 8 : 4)) b.trail.shift();
      } else b.trail.length = 0;
    } else b.trail.length = 0;
  }

  updatePass(dt) {
    const b = this.ball, s = b.pass;
    s.t += dt;
    // the ball follows its man: the aim point slides with the receiver, so a pass still
    // reaches him if he gets bumped or changes direction (alley-oops aim at the rim instead)
    if (!s.oop && s.t < s.T) {
      const to = s.to, rem = s.T - s.t, f = Math.min(1, dt * 8);
      s.tx += (U.clamp(to.x + to.vx * rem * 0.6, 1.5, Court.LEN - 1.5) - s.tx) * f;
      s.ty += (U.clamp(to.y + to.vy * rem * 0.6, 1.5, Court.WID - 1.5) - s.ty) * f;
    }
    const k = Math.min(1, s.t / s.T);
    b.x = U.lerp(s.sx, s.tx, k); b.y = U.lerp(s.sy, s.ty, k);
    b.z = U.lerp(s.sz, s.tz, k) + s.apex * 4 * k * (1 - k);
    // interceptions
    for (const d of this.teams[1 - s.from.side].active) {
      if (s.checked.has(d) || d.stun > 0 || (this.practice && d.pmode)) continue;
      const dd = U.dist(d.x, d.y, b.x, b.y);
      if (dd < 2.0 && b.z < d.z + d.reach + 0.7 && k > 0.12) {
        s.checked.add(d);
        let pi = (0.2 + d.r.stl / 320) * (s.lob ? 0.55 : 1) * (s.inbound ? 0.35 : 1) * U.clamp(1.15 - dd / 2.1, 0, 1);
        if (s.from.side === this.userSide) pi *= this.diff.protect;
        if (d === this.user && d.state === 'reach') pi += 0.25;
        if (Math.random() < pi) {
          s.to.catchShoot = false;
          if (Math.random() < 0.55) {
            b.stealer = d; b.stealVictim = s.from;
            this.gainPossession(d);
            this.say('PICKED OFF!', '#4da3ff', false, 1.2);
          } else {
            b.loose(U.rand(-6, 6), U.rand(-6, 6), U.rand(2, 6));
            b.lastTeam = d.side; b.lastTouch = d;
            b.stealer = d; b.stealVictim = s.from;
            if (this.sounds) Snd.catchBall();
          }
          return;
        }
      }
    }
    const to = s.to;
    if (s.oop && k > 0.2) {
      if (!to.airborne && s.T - s.t < 0.42 && U.dist(to.x, to.y, s.tx, s.ty) < 7 && to.state !== 'stumble' && to.state !== 'fall') {
        const tl = Math.max(0.2, s.T - s.t);
        to.setState('drive');
        to.drive = { phase: 'leap', t: 0, kind: 'dunk', released: false, oop: true, apexT: tl };
        to.vz = Math.sqrt(2 * G_PLAYER * to.jumpH * 1.2); to.z = 0.01;
        to.vx = (s.tx - to.x) / tl * 0.9; to.vy = (s.ty - to.y) / tl * 0.9;
      }
      const dd = U.dist(to.x, to.y, b.x, b.y);
      if (to.airborne && dd < 2.4 && Math.abs(b.z - (to.z + to.reach)) < 2.2) {
        b.give(to);
        to.catchShoot = false;
        // he may have jumped on his own (you pressed SHOOT while the lob was up): he finishes it too
        if (!to.drive) { to.setState('drive'); to.drive = { phase: 'leap', t: 0, kind: 'dunk', released: false, oop: true, apexT: 0.2 }; }
        to.drive.released = true;
        const ch = U.clamp(this.shotChance(to, 'dunk', {}) - 0.04, 0.3, 0.95);
        this.say('ALLEY-OOP!', '#ff7a1a', true, 1.4);
        this.emit('oop', { p: to });
        this.launchShot(to, 'dunk', ch, 2);
        return;
      }
    } else if (k > 0.4) {
      const dd = U.dist(to.x, to.y, b.x, b.y);
      if (dd < 2.1 && b.z < to.z + to.reach + 0.8 && to.stun <= 0 && to.state !== 'fall') {
        b.give(to);
        to.setState('catch');
        to.vx *= 0.5; to.vy *= 0.5;
        this.nameTag = { p: to, t: 0 };
        this.emit('catch', { p: to, from: s.from });
        if (this.sounds) Snd.catchBall();
        if (s.inbound) { this.clockRunning = this.clock > 0; }
        return;
      }
    }
    if (k >= 1) {
      to.catchShoot = false;
      b.loose((s.tx - s.sx) / s.T * 0.5, (s.ty - s.sy) / s.T * 0.5, -1);
      if (s.inbound) this.clockRunning = this.clock > 0;
    }
  }

  updateShot(dt) {
    const b = this.ball, s = b.shot;
    s.t += dt;
    if (s.blocker && s.t >= s.blockAt) {
      const dir = this.teams[s.shooter.side].dir;
      b.loose(-dir * U.rand(6, 13), U.rand(-6, 6), U.rand(-3, 5));
      b.lastTeam = s.blocker.side; b.lastTouch = s.blocker; b.offRim = true;
      s.blocker.box.blk++;
      this.highlights.blocks++;
      this.emit('block', { blocker: s.blocker, shooter: s.shooter });
      this.say(U.pick(['REJECTED!', 'BLOCKED!', 'GET THAT OUT!', 'DENIED!']), '#4da3ff', true, 1.3);
      if (this.sounds) { Snd.block(); Snd.cheer(0.8, 1.6); }
      this.fx.spark(b.x, b.y, b.z);
      this.excite = Math.min(1, this.excite + 0.4);
      Gfx.shake(2, 0.15);
      if (s.fouler) this.resolveFoulShot(s, false);
      return;
    }
    const k = Math.min(1, s.t / s.T);
    b.x = U.lerp(s.sx, s.tx, k); b.y = U.lerp(s.sy, s.ty, k);
    b.z = s.sz + s.vz0 * s.t - 0.5 * G_BALL * s.t * s.t;
    if (k >= 1) this.resolveShot(s);
  }

  resolveShot(s) {
    const b = this.ball;
    const hi = s.hi;
    const dir = this.teams[s.shooter.side].dir;
    switch (s.style) {
      case 'swish': case 'dunk':
        this.ballThrough(s);
        break;
      case 'rim': case 'roll':
        if (!s.rolled) {
          s.rolled = true;
          if (this.sounds) Snd.rim(0.6);
          // small bounce, then drop
          s.sx = b.x; s.sy = b.y; s.sz = b.z; s.tx = Court.HOOP_X[hi]; s.ty = 25; s.tz = Court.RIM_Z;
          s.T = 0.3; s.t = 0; s.vz0 = (s.tz - s.sz + 0.5 * G_BALL * s.T * s.T) / s.T;
          s.style = 'swish'; s.quiet = true;
          this.rimTouched = true;
        }
        break;
      case 'bank':
        if (!s.banked) {
          s.banked = true;
          if (this.sounds) Snd.board();
          s.sx = b.x; s.sy = b.y; s.sz = b.z; s.tx = Court.HOOP_X[hi]; s.ty = 25; s.tz = Court.RIM_Z;
          s.T = 0.2; s.t = 0; s.vz0 = (s.tz - s.sz + 0.5 * G_BALL * s.T * s.T) / s.T;
          s.style = 'swish'; s.quiet = true; s.bankShot = true;
        }
        break;
      case 'boardout':
        if (this.sounds) Snd.board();
        b.loose(dir * -U.rand(3, 7), U.rand(-4, 4), U.rand(2, 7));
        b.offRim = true; this.rimTouched = true;
        this.afterMiss(s);
        break;
      case 'rimout': {
        if (this.sounds) Snd.rim(1);
        const hx = Court.HOOP_X[hi];
        let dx = b.x - hx, dy = b.y - 25; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
        const sp = U.rand(4, 10);
        b.loose(dx * sp - dir * U.rand(0, 3), dy * sp + U.rand(-2, 2), U.rand(5, 12));
        b.offRim = true; this.rimTouched = true;
        this.fx.rimShake[hi] = 0.15;
        this.afterMiss(s);
        break;
      }
      case 'air':
        b.loose((s.tx - s.sx) / s.T, (s.ty - s.sy) / s.T, s.vz0 - G_BALL * s.T);
        b.offRim = true;
        this.say('AIRBALL!', '#ff4d5e', false, 1.2);
        if (this.sounds && s.shooter.side !== 0) Snd.ooh();
        this.afterMiss(s);
        break;
    }
  }

  afterMiss(s) {
    const p = s.shooter;
    p.hot = 0;
    if (p.onFire) { p.onFire = false; }
    if (this.practice) { this.emit('miss', { s }); return; }
    if (s.three && this.sounds) Snd.ooh();
    if (s.fouler) this.resolveFoulShot(s, false);
    else if (this.buzzerPending) { this.buzzerPending = false; this.endPeriod(); }
  }

  ballThrough(s) {
    const b = this.ball;
    const p = s.shooter;
    b.state = 'net'; b.netT = 0; b.netHoop = s.hi;
    b.x = Court.HOOP_X[s.hi]; b.y = 25; b.z = Court.RIM_Z;
    this.fx.net[s.hi] = 1;
    if (this.sounds) {
      if (s.kind === 'dunk') Snd.dunk();
      else if (!s.quiet || s.bankShot) Snd.swish();
      else Snd.swish();
    }
    if (s.kind === 'dunk') {
      this.fx.rimShake[s.hi] = 0.5;
      Gfx.shake(3, 0.25);
      this.fx.spark(b.x, b.y, b.z);
      this.slowmo(0.35, 0.4);
      p.box.dunks++;
      this.highlights.dunks++;
    }
    this.scored(s);
  }

  trackRun(side, pts) {
    const r = this.run;
    if (r.side === side) r.pts += pts; else { r.side = side; r.pts = pts; r.said = 0; }
    const step = r.pts >= 14 ? 14 : r.pts >= 10 ? 10 : r.pts >= 7 ? 7 : 0;
    if (step && step > r.said && !this.practice && !this.demo) {
      r.said = step;
      this.say(this.teams[side].t.abbr + ' ON A ' + r.pts + '-0 RUN!', side === this.userSide ? '#3ddc84' : '#ff9f43', false, 2);
      if (side === 0) { this.excite = Math.min(1, this.excite + 0.25); if (this.sounds && step >= 10) Snd.organCharge(); }
    }
  }

  scored(s) {
    const p = s.shooter;
    const T = this.teams[p.side];
    const pts = s.pts;
    this.trackRun(p.side, pts);
    T.score += pts;
    T.q[this.period - 1] = (T.q[this.period - 1] || 0) + pts;
    p.box.fgm++; p.box.pts += pts;
    if (pts === 3) { p.box.tpm++; this.highlights.threes++; }
    if (s.assister && s.assister.side === p.side && s.assister !== p) s.assister.box.ast++;
    for (const q of T.active) q.box.pm += pts;
    for (const q of this.teams[1 - p.side].active) q.box.pm -= pts;
    // hot hand
    p.hot++;
    if (p.hot === 3 && !p.onFire) { p.onFire = true; this.say(p.name + ' IS ON FIRE!', '#ff7a1a', true, 1.6); if (this.sounds) Snd.cheer(1, 2); this.emit('onfire', { p }); }
    // messages
    const buzzer = this.buzzerPending || (this.clock <= 0.01 && s.releasedAt > 0);
    let label;
    if (buzzer) label = 'BUZZER BEATER!!';
    else if (s.kind === 'dunk') label = U.pick(['SLAM DUNK!', 'BOOM!', 'JAM!', 'POSTERIZED!', 'THROWN DOWN!']);
    else if (pts === 3) label = s.style === 'swish' && !s.quiet ? U.pick(['SPLASH!', 'BANG!', 'FROM DOWNTOWN!', 'NOTHING BUT NET!']) : 'THREE!';
    else if (s.kind === 'layup') label = s.bankShot ? 'OFF THE GLASS' : null;
    else if (s.style === 'swish' && !s.quiet) label = 'SWISH';
    if (s.fouler) label = 'AND ONE!';
    if (label) this.say(label, buzzer ? '#ffd23f' : s.kind === 'dunk' ? '#ff7a1a' : pts === 3 ? '#3ddc84' : '#ffffff', true, buzzer ? 2.2 : 1.3);
    this.fx.text(Court.HOOP_X[s.hi], 25, 12, '+' + pts, p.side === this.userSide ? '#ffd23f' : '#ffffff');
    if (pts === 3 || s.kind === 'dunk' || buzzer) this.fx.confetti(Court.HOOP_X[s.hi], 25, 11, [T.t.pri, T.t.sec, '#ffffff']);
    // crowd
    const homeScored = p.side === 0;
    const big = s.kind === 'dunk' || pts === 3 || buzzer;
    this.excite = Math.min(1, this.excite + (homeScored ? (big ? 0.55 : 0.3) : 0.12));
    if (this.sounds) {
      if (homeScored) { Snd.cheer(big ? 1.3 : 0.7, big ? 2.6 : 1.6); if (big && Math.random() < 0.3) Snd.organCharge(); }
      else if (big) Snd.ooh();
      else Snd.cheer(0.25, 1);
    }
    if (buzzer) { this.slowmo(1.2, 0.3); Gfx.shake(2, 0.3); this.flash = 1; }
    else if (s.kind === 'dunk') this.flash = 0.6;
    p.setState(p.airborne ? p.state : 'cheer');
    // clock stops after made baskets in the final minute of the 4th / OT
    if (this.period >= 4 && this.clock < 60) this.clockRunning = false;
    if (this.practice) { this.practiceHalt(); this.emit('score', { s }); return; }
    this.emit('score', { s, buzzer });
    if (s.fouler) { this.resolveFoulShot(s, true); return; }
    if (this.buzzerPending || (this.clock <= 0 && !this.clockRunning)) {
      this.buzzerPending = false;
      this.queueDead(0.9, () => this.endPeriod());
      return;
    }
    const other = 1 - p.side;
    this.queueDead(0.8, () => this.setupInbound(other, 'baseline'));
  }

  resolveFoulShot(s, made) {
    const shooter = s.shooter;
    const fouler = s.fouler;
    s.fouler = null;
    this.addFoul(fouler, shooter);
    if (!made) {
      // missed shot doesn't count as an attempt
      shooter.box.fga--; if (s.pts === 3) shooter.box.tpa--;
    }
    const n = made ? 1 : s.pts;
    this.buzzerPending = false;
    this.queueDead(1.0, () => this.setupFT(shooter, n));
  }

  pickups() {
    const b = this.ball;
    let best = null, bv = -Infinity;
    for (const p of this.all) {
      if (p.stun > 0 || p.state === 'fall' || p.state === 'stumble' || p.state === 'shoot' || p.state === 'drive') continue;
      if (p !== this.user && (p.x < -0.2 || p.x > Court.LEN + 0.2 || p.y < -0.2 || p.y > Court.WID + 0.2)) continue;
      const dxy = U.dist(p.x, p.y, b.x, b.y);
      const rr = 1.2 + p.r.reb / 100 * 0.8 + (p.airborne ? 0.3 : 0);
      const top = p.z + p.reach + (p.airborne ? 0.7 : 0.2);
      if (dxy < rr && b.z < top && b.z > p.z - 0.6) {
        const v = (b.offRim ? p.r.reb : 60) * U.rand(0.6, 1.4) + (p === this.user ? 12 : 0) - dxy * 12 + (p.airborne ? 10 : 0);
        if (v > bv) { bv = v; best = p; }
      }
    }
    if (best) this.gainPossession(best);
  }

  gainPossession(p) {
    const b = this.ball;
    const wasRebound = b.offRim;
    if (wasRebound) {
      if (p.side === this.lastShotSide) p.box.oreb++; else p.box.dreb++;
    }
    if (b.stealer) {
      if (p.side === b.stealer.side) {
        this.lastStealer = b.stealer;
        b.stealer.box.stl++;
        if (b.stealVictim) b.stealVictim.box.tov++;
        this.say('STOLEN!', '#4da3ff', false, 1.2);
        this.excite = Math.min(1, this.excite + (b.stealer.side === 0 ? 0.3 : 0.1));
        if (this.sounds && b.stealer.side === 0) Snd.cheer(0.7, 1.4);
      }
      b.stealer = null; b.stealVictim = null;
    }
    const prevOff = this.offense;
    b.give(p);
    this.nameTag = { p, t: 0 };
    if (p !== this.user) {
      p.tx = U.clamp(p.x, 4, Court.LEN - 4); p.ty = U.clamp(p.y, 4, Court.WID - 4); p.cd.think = Math.min(p.cd.think, 0.08);
      p.vx *= 0.3; p.vy *= 0.3;
    }
    if (p.state === 'move' || p.state === 'jump') { if (!p.airborne) p.setState('catch'); }
    if (this.sounds) Snd.catchBall();
    if (p.side !== prevOff) this.changePossession(p.side);
    else if (wasRebound && this.rimTouched) this.shotClock = Math.max(this.shotClock, 14);
    const wasSteal = this.lastStealer && this.lastStealer.side === p.side;
    this.lastStealer = null;
    this.rimTouched = false;
    if (this.phase === 'live' && !this.clockRunning && this.clock > 0 && !this.practice) this.clockRunning = true;
    this.emit('possession', { p, steal: wasSteal, rebound: wasRebound });
  }

  changePossession(side) {
    this.offense = side; this.shotClock = 24; this.possT = 0;
    AI.newPossession(this, side);
    this.lastOppHolder = null;
  }

  // ---------------------------------------------------------------
  //  collisions & screens
  // ---------------------------------------------------------------
  collide() {
    const ps = this.all;
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i];
      if (a.state === 'inbound') continue;
      for (let j = i + 1; j < ps.length; j++) {
        const c = ps[j];
        if (c.state === 'inbound') continue;
        if (Math.abs(a.z - c.z) > 3) continue;
        const dx = c.x - a.x, dy = c.y - a.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        const minD = 2.0;
        if (d >= minD || d < 0.001) continue;
        const ov = minD - d, nx = dx / d, ny = dy / d;
        const ma = this.mass(a), mc = this.mass(c);
        let ta = mc / (ma + mc), tc = ma / (ma + mc);
        // a set defender in front of the ball handler is a wall: the driver must go around (or juke)
        if (a.side !== c.side) {
          const hb = a.hasBall ? a : c.hasBall ? c : null;
          const df = hb === a ? c : hb === c ? a : null;
          const hoopW = hb ? MH.attackHoop(this, hb.side) : null;
          if (hb && df && !hb.airborne && !df.airborne && df.stun <= 0 && hb.burst <= 0 && hb.state !== 'drive' &&
              MH.dist(hb, hoopW) < 28 && MH.between(hb, df, hoopW, 0.8)) {
            const sx = hb === a ? -nx : nx, sy = hb === a ? -ny : ny; // push direction for the handler
            if (hb === a) { ta = 0.9; tc = 0.1; } else { ta = 0.1; tc = 0.9; }
            // kill the handler's velocity into the defender
            const into = -(hb.vx * sx + hb.vy * sy);
            if (into > 0) { hb.vx += sx * into * 0.85; hb.vy += sy * into * 0.85; }
          }
        }
        a.x -= nx * ov * ta; a.y -= ny * ov * ta;
        c.x += nx * ov * tc; c.y += ny * ov * tc;
        if (a.side !== c.side) {
          const off = a.side === this.offense ? a : c, def = off === a ? c : a;
          // screens slow defenders down
          if (!off.hasBall && (off.ai.mode === 'screen' || Math.hypot(off.vx, off.vy) < 3) && Math.hypot(def.vx, def.vy) > 5) def.screened = 0.4;
          // charges
          if (!this.practice && off.hasBall && Math.hypot(off.vx, off.vy) > 13 && Math.hypot(def.vx, def.vy) < 2.5 && !off.airborne && def.stun <= 0 && this.time - (this.lastCharge || 0) > 2 && MH.between(off, def, MH.attackHoop(this, off.side), 0.5)) {
            this.lastCharge = this.time;
            if (Math.random() < 0.015 + def.r.pdef / 5000) { this.offensiveFoul(off, def); return; }
          }
        }
      }
    }
  }
  mass(p) {
    let m = p.d.height / 78;
    if (p.defStance && Math.hypot(p.vx, p.vy) < 4) m *= 1.6;
    if (p.hasBall) m *= 0.9;
    if (p.airborne) m *= 0.5;
    return m;
  }

  // ---------------------------------------------------------------
  //  rules
  // ---------------------------------------------------------------
  checkOOB() {
    const b = this.ball;
    if (this.phase !== 'live') return;
    if (b.state === 'held' && b.holder && b.holder.state !== 'inbound') {
      const h = b.holder;
      if (h.x < -0.25 || h.x > Court.LEN + 0.25 || h.y < -0.25 || h.y > Court.WID + 0.25) {
        if (!h.airborne) this.turnover(h, 'OUT OF BOUNDS');
      }
    } else if (b.state === 'loose' && b.z < 1.3) {
      if (b.x < -0.4 || b.x > Court.LEN + 0.4 || b.y < -0.4 || b.y > Court.WID + 0.4) {
        const side = 1 - (b.lastTeam < 0 ? 0 : b.lastTeam);
        this.whistle(false);
        this.say('OUT OF BOUNDS', '#ffffff', false, 1.2);
        b.state = 'deadball';
        b.stealer = null;
        if (this.practice) { this.practiceHalt(); this.emit('dead', { type: 'out' }); return; }
        const x = U.clamp(b.x, 6, Court.LEN - 6), y = b.y;
        this.queueDead(0.9, () => this.setupInbound(side, 'side', x, y));
      }
    }
  }

  turnover(h, why) {
    h.box.tov++;
    this.whistle(false);
    this.say(why, '#ffffff', false, 1.4);
    if (this.practice) {
      const b0 = this.ball; b0.holder = null; b0.state = 'deadball'; b0.vz = 2;
      this.practiceHalt(); this.emit('dead', { type: why }); return;
    }
    const b = this.ball;
    b.holder = null; b.state = 'deadball'; b.vx = 0; b.vy = 0; b.vz = 2;
    const side = 1 - h.side;
    const x = U.clamp(h.x, 6, Court.LEN - 6), y = h.y;
    this.queueDead(0.9, () => { this.subsWindow(); this.setupInbound(side, 'side', x, y); });
  }

  shotClockViolation() {
    const b = this.ball;
    const T = this.offense;
    if (b.holder) b.holder.box.tov++;
    if (this.sounds) Snd.buzzer();
    this.say('SHOT CLOCK VIOLATION', '#ff4d5e', true, 1.6);
    if (b.holder) { b.holder.shot = null; b.holder.drive = null; if (!b.holder.airborne) b.holder.setState('move'); }
    b.holder = null; b.state = 'deadball'; b.vz = 2;
    const hoop = MH.attackHoop(this, T);
    const x = hoop.x + (hoop.x < 47 ? 22 : -22);
    this.queueDead(1.0, () => { this.subsWindow(); this.setupInbound(1 - T, 'side', x, 0); });
  }

  offensiveFoul(off, def) {
    off.box.pf++; off.box.tov++;
    this.whistle(true);
    this.say('CHARGE! ' + off.name, '#ffd23f', true, 1.6);
    def.setState('fall'); def.stun = 0.9;
    const b = this.ball;
    b.holder = null; b.state = 'deadball'; b.vz = 3; b.vx = U.rand(-3, 3);
    const x = U.clamp(off.x, 6, Court.LEN - 6), y = off.y;
    this.checkFoulOut(off);
    this.queueDead(1.1, () => { this.subsWindow(); this.setupInbound(def.side, 'side', x, y); });
  }

  addFoul(def, off) {
    def.box.pf++;
    this.teams[def.side].fouls++;
    this.checkFoulOut(def);
  }
  checkFoulOut(p) {
    if (p.box.pf >= 6) {
      this.teams[p.side].fouledOut.add(p.d.id);
      this.say(p.name + ' FOULED OUT', '#ff4d5e', false, 2);
      p.mustSub = true;
    }
  }

  callFoul(def, off, kind) {
    this.whistle(true);
    this.addFoul(def, off);
    this.say('FOUL: ' + def.name, '#ffd23f', false, 1.5);
    const b = this.ball;
    if (off.shot) { off.shot = null; } if (off.drive) off.drive = null;
    if (!off.airborne) off.setState('move');
    b.holder = null; b.state = 'deadball'; b.vz = 1.5; b.vx = 0; b.vy = 0;
    const bonus = this.teams[def.side].fouls >= 5;
    if (bonus) { this.say('BONUS', '#ffffff', false, 1.2); this.queueDead(1.0, () => { this.subsWindow(); this.setupFT(off, 2); }); }
    else {
      const x = U.clamp(off.x, 6, Court.LEN - 6), y = off.y;
      this.queueDead(1.0, () => { this.subsWindow(); this.setupInbound(off.side, 'side', x, y); });
    }
  }

  // ---------------------------------------------------------------
  //  inbounds
  // ---------------------------------------------------------------
  setupInbound(side, kind, x, y) {
    if (!this.practice && this.clock <= 0 && this.period >= 1 && this.phase !== 'break') { this.endPeriod(); return; }
    this.phase = 'inbound'; this.pt = 0;
    this.clockRunning = false;
    const T = this.teams[side];
    if (this.offense !== side) this.changePossession(side);
    else { this.shotClock = Math.max(this.shotClock, kind === 'baseline' ? 24 : 14); if (kind === 'baseline') this.shotClock = 24; }
    this.subsWindow();
    const dir = T.dir;
    let ix, iy, rx, ry;
    if (kind === 'baseline') {
      // inbound from the baseline behind the hoop this team defends
      const defX = dir > 0 ? 0 : Court.LEN;
      ix = defX - dir * 1.2; iy = 25 + U.rand(-5, 5);
      rx = defX + dir * 9; ry = iy + (iy > 25 ? -6 : 6);
    } else {
      iy = y < 25 ? -1.2 : Court.WID + 1.2;
      ix = U.clamp(x, 6, Court.LEN - 6);
      rx = ix + dir * 3; ry = y < 25 ? 6 : Court.WID - 6;
    }
    const passer = kind === 'baseline' ? (T.active[4] || T.active[0]) : (T.active[2] || T.active[0]);
    const recv = T.active.find(p => p !== passer && p.slot === 0) || T.active.find(p => p !== passer);
    for (const p of this.all) { p.shot = null; p.drive = null; p.z = 0; p.vz = 0; if (p.state !== 'fall') p.setState('move'); p.defStance = false; }
    passer.x = ix; passer.y = iy; passer.vx = passer.vy = 0;
    passer.setState('inbound');
    passer.face = dir;
    this.ball.give(passer);
    this.ball.state = 'held';
    this.inb = { side, passer, recv, rx, ry, kind };
    recv.tx = rx; recv.ty = ry;
    AI.assignDefense(this, 1 - side);
  }

  updateInbound(dt) {
    const I = this.inb;
    this.updateUser(dt);
    if (this.user === I.passer) this.user = I.recv;
    for (const p of this.all) {
      p.updatePhysics(dt);
      if (p === I.passer) { p.vx = p.vy = 0; continue; }
      if ((p.state === 'stumble' || p.state === 'fall') && p.stun <= 0) p.setState('move');
      if (p.state === 'catch' && p.st > 0.1) p.setState('move');
      if (p.state === 'cheer' && p.st > 0.8) p.setState('move');
      let dv;
      if (p === this.user && p.side === I.side) dv = this.userMove(p, dt);
      else if (p === this.user) dv = this.userMove(p, dt);
      else if (p === I.recv) { dv = p.seek(I.rx, I.ry, MH.dist(p, { x: I.rx, y: I.ry }) > 6); }
      else if (p.side === I.side) { AI.offBall(this, p, dt); dv = p.seek(p.tx, p.ty, p.sprint); }
      else { AI.defend(this, p, dt); dv = p.seek(p.tx, p.ty, p.sprint); }
      p.integrate(dt, dv.x, dv.y);
    }
    this.collide();
    if (this.ball.holder) this.ball.updateHeld(dt);
    if (this.phase !== 'inbound' || !this.inb || this.ball.holder !== I.passer) return;
    const ready = this.pt > (I.kind === 'baseline' ? 0.7 : 1.1) && (MH.dist(I.recv, { x: I.rx, y: I.ry }) < 4 || this.pt > 2.2 || this.user === I.recv);
    if (ready && this.pt > 0.6) {
      this.phase = 'live'; this.pt = 0;
      I.passer.setState('move');
      this.doPass(I.passer, I.recv, false, true);
      this.inb = null;
    }
  }

  // ---------------------------------------------------------------
  //  free throws
  // ---------------------------------------------------------------
  setupFT(shooter, n) {
    if (!this.teams[shooter.side].active.includes(shooter)) shooter = this.teams[shooter.side].active[0];
    this.phase = 'ft'; this.pt = 0;
    this.clockRunning = false;
    const side = shooter.side;
    const hi = MH.hoopIdx(this, side);
    const hx = Court.HOOP_X[hi];
    const dir = this.teams[side].dir;
    const ftX = hi === 0 ? Court.FT_X + 0.6 : Court.LEN - Court.FT_X - 0.6;
    this.ft = { shooter, n, i: 0, t: 0, st: 'setup', meter: 0, mdir: 1, hi, made: 0 };
    if (this.offense !== side) { this.offense = side; this.shotClock = 24; }
    const laneX = (u) => hi === 0 ? u : Court.LEN - u;
    const defSpots = [[laneX(7), Court.KEY_Y0 - 1.3], [laneX(7), Court.KEY_Y1 + 1.3], [laneX(13.5), Court.KEY_Y0 - 1.3]];
    const offSpots = [[laneX(10.5), Court.KEY_Y0 - 1.3], [laneX(10.5), Court.KEY_Y1 + 1.3]];
    const back = (i) => [laneX(30 + i * 3), 25 + (i % 2 ? 12 : -12)];
    shooter.tx = ftX; shooter.ty = 25;
    let oi = 0, di = 0;
    const offs = this.teams[side].active.filter(p => p !== shooter).sort((a, b) => b.slot - a.slot);
    const defs = this.teams[1 - side].active.slice().sort((a, b) => b.slot - a.slot);
    offs.forEach((p, i) => { const s = i < 2 ? offSpots[i] : back(i); p.tx = s[0]; p.ty = s[1]; });
    defs.forEach((p, i) => { const s = i < 3 ? defSpots[i] : back(i + 2); p.tx = s[0]; p.ty = s[1]; });
    for (const p of this.all) { p.shot = null; p.drive = null; p.setState('move'); p.defStance = false; }
    this.ball.give(shooter);
    void oi; void di; void hx; void dir;
  }

  updateFT(dt) {
    const F = this.ft;
    F.t += dt;
    const s = F.shooter;
    for (const p of this.all) {
      p.updatePhysics(dt);
      if (p.state === 'cheer' && p.st > 0.8) p.setState('move');
      const dv = p.seek(p.tx, p.ty, U.dist(p.x, p.y, p.tx, p.ty) > 5);
      p.integrate(dt, F.st === 'setup' ? dv.x : dv.x * 0.3, F.st === 'setup' ? dv.y : dv.y * 0.3);
      if (U.dist(p.x, p.y, p.tx, p.ty) < 1.5 && Math.hypot(p.vx, p.vy) < 2) p.face = Court.HOOP_X[F.hi] > p.x ? 1 : -1;
    }
    if (F.st === 'setup') {
      this.ball.updateHeld(dt);
      if (F.t > 1.1) {
        F.st = 'aim'; F.t = 0;
        for (const p of this.all) { p.x = p.tx; p.y = p.ty; p.vx = p.vy = 0; p.face = Court.HOOP_X[F.hi] > p.x ? 1 : -1; }
        s.setState('ftwait');
      }
      return;
    }
    if (F.st === 'pause') {
      this.updateBall(dt);
      if (F.t > 0.6) { this.ball.give(s); s.setState('ftwait'); F.st = 'aim'; F.t = 0; F.meter = 0; F.mdir = 1; }
      return;
    }
    if (F.st === 'aim') {
      this.ball.updateHeld(dt);
      const userShoots = s.side === this.userSide && !this.demo;
      if (userShoots) {
        F.meter += F.mdir * dt * 1.5;
        if (F.meter >= 1) { F.meter = 1; F.mdir = -1; }
        if (F.meter <= 0) { F.meter = 0; F.mdir = 1; }
        if (F.t > 0.25 && (Input.stepPressed('shoot') || Input.stepPressed('pass') || Input.pointer.stepTap)) this.shootFT(true);
      } else if (F.t > 0.6) this.shootFT(false);
      return;
    }
    if (F.st === 'flight') {
      const b = this.ball, sh = F.shotObj;
      sh.t += dt;
      const k = Math.min(1, sh.t / sh.T);
      b.x = U.lerp(sh.sx, sh.tx, k); b.y = U.lerp(sh.sy, sh.ty, k);
      b.z = sh.sz + sh.vz0 * sh.t - 0.5 * G_BALL * sh.t * sh.t;
      if (k < 1) return;
      F.i++;
      const last = F.i >= F.n;
      if (sh.made) {
        s.box.ftm++; s.box.pts++;
        const T = this.teams[s.side];
        T.score++;
        this.trackRun(s.side, 1);
        const qi = this.period - 1;
        T.q[qi] = (T.q[qi] || 0) + 1;
        for (const q of T.active) q.box.pm++;
        for (const q of this.teams[1 - s.side].active) q.box.pm--;
        if (this.sounds) { Snd.swish(); if (s.side === 0) Snd.cheer(0.4, 1); }
        this.fx.net[F.hi] = 1;
        b.state = 'net'; b.netT = 0; b.netHoop = F.hi;
        this.emit('ft', { made: true, last });
        if (last && this.practice) { this.ft = null; this.practiceHalt(); }
        else if (last) { this.ft = null; this.queueDead(0.9, () => this.setupInbound(1 - s.side, 'baseline')); }
        else { F.st = 'pause'; F.t = 0; }
      } else {
        if (this.sounds) Snd.rim(0.8);
        this.emit('ft', { made: false, last });
        if (last && this.practice) {
          const dir = this.teams[s.side].dir;
          b.state = 'deadball'; b.vz = 5; b.vx = -dir * 2; b.vy = U.rand(-2, 2);
          this.ft = null; this.practiceHalt();
        } else if (last) {
          const dir = this.teams[s.side].dir;
          b.loose(-dir * U.rand(3, 7), U.rand(-5, 5), U.rand(6, 10));
          b.offRim = true; b.lastTeam = s.side; this.lastShotSide = s.side; this.reboundHoop = F.hi; this.rimTouched = true;
          this.ft = null;
          this.phase = 'live'; this.pt = 0;
          this.clockRunning = this.clock > 0;
        } else {
          const dir = this.teams[s.side].dir;
          b.state = 'deadball'; b.vz = 5; b.vx = -dir * 2; b.vy = U.rand(-2, 2);
          F.st = 'pause'; F.t = 0;
        }
      }
    }
  }

  shootFT(user) {
    const F = this.ft, s = F.shooter;
    let bonus = 0;
    if (user) {
      const e = Math.abs(F.meter - 0.5);
      const w = 0.07 * this.diff.window;
      let label, color;
      if (e < w) { bonus = 0.16; label = 'PERFECT!'; color = '#3ddc84'; if (this.sounds) Snd.meterGreen(); }
      else if (e < w * 2.5) { bonus = 0.04; label = 'GOOD'; color = '#a8e05f'; }
      else if (e < w * 4.5) { bonus = -0.1; label = 'OFF'; color = '#ffd23f'; }
      else { bonus = -0.3; label = 'BRICK'; color = '#ff4d5e'; }
      this.meterFlash = { label, color, t: 0, ft: true };
    } else bonus = U.rand(-0.05, 0.08);
    let p = 0.3 + s.r.ft * 0.0062 + bonus;
    if (this.userSide >= 0) p += (s.side === this.userSide ? this.diff.userShoot : this.diff.aiShoot) * 0.5;
    if (s.d.clutch && this.clockSmall) p += 0.05;
    p -= (1 - s.energy) * 0.05;
    p = U.clamp(p, 0.2, 0.97);
    const made = Math.random() < p;
    s.box.fta++;
    const hp = s.ballHoldPos();
    const hx = Court.HOOP_X[F.hi];
    const T = 0.85;
    let tx = hx, ty = 25;
    const tz = Court.RIM_Z + 0.05;
    if (!made) { const a = U.rand(0, Math.PI * 2); tx += Math.cos(a) * 0.7; ty += Math.sin(a) * 0.7; }
    const sz = s.z + s.hFt * 1.1;
    const vz0 = (tz - sz + 0.5 * G_BALL * T * T) / T;
    F.shotObj = { made, sx: hp.x, sy: hp.y, sz, tx, ty, tz, T, t: 0, vz0 };
    this.ball.holder = null; this.ball.state = 'ftflight';
    s.shot = { phase: 'rise', released: true, t: 0 };
    s.setState('shoot');
    s.vz = 5; s.z = 0.01;
    F.st = 'flight'; F.t = 0;
  }

  // ---------------------------------------------------------------
  //  periods
  // ---------------------------------------------------------------
  endPeriod() {
    if (this.phase === 'break' || this.phase === 'final') return;
    if (this.sounds) Snd.buzzer();
    this.clockRunning = false;
    this.buzzerPending = false;
    const b = this.ball;
    if (b.holder) { b.holder.shot = null; b.holder.drive = null; }
    b.holder = null; b.state = 'deadball';
    const s0 = this.teams[0].score, s1 = this.teams[1].score;
    if (this.period >= 4 && s0 !== s1) {
      this.phase = 'final'; this.pt = 0;
      const winner = s0 > s1 ? 0 : 1;
      this.say('FINAL', '#ffd23f', true, 3);
      for (const p of this.teams[winner].active) { p.setState('cheer'); }
      if (this.sounds) {
        if (winner === 0) Snd.cheer(1.5, 3.5); else Snd.boo();
      }
      this.excite = winner === 0 ? 1 : 0.2;
      this.finish();
      return;
    }
    this.phase = 'break'; this.pt = 0;
    const half = this.period === 2;
    this.breakTitle = this.period >= 4 ? 'END OF REGULATION' : half ? 'HALFTIME' : 'END OF ' + this.periodName + ' QUARTER';
    if (this.period > 4) this.breakTitle = 'END OF ' + this.periodName;
    for (const T of this.teams) for (const p of T.roster) this.energy[p.id] = Math.min(1, this.energy[p.id] + (half ? 0.35 : 0.14));
  }

  startPeriod() {
    const wasHalf = this.period === 2;
    this.period++;
    this.clock = this.period > 4 ? this.otLen : this.qLen;
    this.shotClock = 24;
    for (const T of this.teams) T.fouls = 0;
    if (wasHalf) for (const T of this.teams) T.dir = -T.dir;
    this.subsWindow(true);
    if (this.period > 4) { this.startTipoff(); return; }
    // possession arrow: tip loser gets Q2 and Q3, winner gets Q4
    const loser = 1 - Math.max(0, this.tipWinner);
    const side = (this.period === 2 || this.period === 3) ? loser : 1 - loser;
    // reset positions in backcourt
    for (const T of this.teams) {
      T.active.forEach((p, i) => {
        const w = MH.toWorld(this, T.side, 60 + i * 3, (i - 2) * 6);
        p.x = w.x; p.y = U.clamp(w.y, 3, 47); p.vx = p.vy = 0; p.z = 0; p.vz = 0; p.setState('move');
      });
    }
    this.setupInbound(side, 'baseline');
  }

  // ---------------------------------------------------------------
  //  substitutions
  // ---------------------------------------------------------------
  subsWindow(force) {
    for (const T of this.teams) {
      const auto = T.side !== this.userSide || this.settings.autoSubs || this.demo;
      for (const p of T.active.slice()) {
        if (p.mustSub) { this.autoSubFor(T, p, true); continue; }
        if (!auto) continue;
        if (p.energy < 0.6) this.autoSubFor(T, p, false);
      }
      if (auto) this.returnStarters(T);
    }
    if (this.pendingUserSubs && this.pendingUserSubs.length) {
      for (const [outId, inId] of this.pendingUserSubs) this.applySub(this.userSide, outId, inId);
      this.pendingUserSubs = [];
    }
  }

  bestBenchFor(T, slot, minEnergy) {
    let best = null, bv = -Infinity;
    for (const d of T.bench) {
      if (T.fouledOut.has(d.id) || d.injury) continue;
      const e = this.energy[d.id];
      if (e < minEnergy) continue;
      const v = d.ovr * (0.75 + 0.25 * Players.posFits(d.pos, slot)) * (0.6 + e * 0.4);
      if (v > bv) { bv = v; best = d; }
    }
    return best;
  }

  autoSubFor(T, p, must) {
    const sub = this.bestBenchFor(T, p.slot, must ? 0 : Math.max(0.78, p.energy + 0.2));
    if (sub) this.applySub(T.side, p.d.id, sub.id);
  }

  returnStarters(T) {
    for (const sid of T.starters) {
      if (T.fouledOut.has(sid)) continue;
      const d = T.bench.find(x => x.id === sid);
      if (!d || this.energy[sid] < 0.9) continue;
      // replace the weakest non-starter on court
      const cand = T.active.filter(p => !T.starters.includes(p.d.id)).sort((a, b) => a.d.ovr - b.d.ovr)[0];
      if (cand) this.applySub(T.side, cand.d.id, sid);
    }
  }

  applySub(side, outId, inId) {
    const T = this.teams[side];
    const out = T.active.find(p => p.d.id === outId);
    const inD = T.bench.find(d => d.id === inId);
    if (!out || !inD) return false;
    if (this.ball.holder === out) return false;
    const cp = new CourtPlayer(this, inD, side, out.slot);
    cp.x = out.x; cp.y = out.y; cp.face = out.face; cp.tx = out.tx; cp.ty = out.ty;
    T.active[T.active.indexOf(out)] = cp;
    T.bench = T.bench.filter(d => d.id !== inId);
    T.bench.push(out.d);
    for (const d of this.teams[1 - side].active) if (d.man === out) d.man = cp;
    cp.man = out.man;
    if (this.user === out) this.user = cp;
    if (side === this.userSide && !this.demo) this.say('SUB: ' + cp.name, '#8a92b8', false, 1.2);
    return true;
  }

  // ---------------------------------------------------------------
  //  practice court setup (tutorial)
  //  cfg: { off: [[u,v]...] user team spots, def: [[u,v]...] opponent spots,
  //         frame: 'user'|'opp' (whose attack frame the spots use), oppBall: bool,
  //         holder: index of ball holder in its team list, user: index of user-controlled player,
  //         defMode: pmode for opponents, offMode: pmode for the opponent ball handler }
  practiceSetup(cfg) {
    const us = this.userSide, them = 1 - us;
    if (!this.allCP) this.allCP = [this.teams[0].active.slice(), this.teams[1].active.slice()];
    const frameSide = cfg.frame === 'opp' ? them : us;
    const place = (side, spots, mode) => {
      const T = this.teams[side];
      const pool = side === us && cfg.order ? cfg.order.map(i => this.allCP[side][i]).filter(Boolean).concat(this.allCP[side].filter((p, i) => !cfg.order.includes(i))) : this.allCP[side];
      T.active = pool.slice(0, spots.length);
      T.active.forEach((p, i) => {
        const w = MH.toWorld(this, frameSide, spots[i][0], spots[i][1]);
        p.x = w.x; p.y = w.y; p.z = 0; p.vx = p.vy = p.vz = 0;
        p.state = 'move'; p.st = 0; p.shot = null; p.drive = null; p.stun = 0; p.burst = 0; p.screened = 0; p.hang = 0;
        for (const k in p.cd) p.cd[k] = 0;
        p.tx = p.x; p.ty = p.y; p.lagX = p.x; p.lagY = p.y; p.lagT = 0;
        p.pmode = mode || null; p.defStance = false; p.hot = 0; p.onFire = false;
        p.ai.mode = 'spot'; p.ai.t = 1.5; p.passFrom = null; p.mustSub = false; p.homeX = null; p.homeY = null;
        p.slot = i;
        p.face = this.teams[side].dir;
        this.energy[p.d.id] = 1;
      });
      T.bench = T.roster.filter(d => !T.active.some(p => p.d === d));
    };
    place(us, cfg.off || [], cfg.userMode || null);
    place(them, cfg.def || [], cfg.defMode || null);
    const b = this.ball;
    b.trail = []; b.stealer = null; b.stealVictim = null; b.offRim = false; b.shot = null; b.pass = null;
    this.phase = 'live'; this.pt = 0; this.clockRunning = false; this.shotClock = 24; this.possT = 0;
    this.msgs = []; this.ft = null; this.inb = null; this.deadFn = null; this.deadT = 0; this.buzzerPending = false;
    this.meterFlash = null; this.shooterNow = null; this.nameTag = null; this.slowT = 0; this.helper = null;
    const holderTeam = cfg.oppBall ? them : us;
    const holder = this.teams[holderTeam].active[cfg.holder || 0] || null;
    if (holder) {
      b.give(holder);
      this.offense = holderTeam;
      if (cfg.offMode && cfg.oppBall) holder.pmode = cfg.offMode;
      AI.newPossession(this, holderTeam);
      b.updateHeld(0);
    } else {
      b.state = 'dead'; b.holder = null;
      this.offense = us;
    }
    if (cfg.oppBall) {
      this.user = this.teams[us].active[cfg.user || 0] || null;
      this.lastOppHolder = holder;
    } else {
      this.user = holder || this.teams[us].active[0] || null;
    }
  }

  // timeout: rest the team a little, allow subs. Usable when you have the ball or on a dead ball.
  canTimeout(side) {
    if (this.timeouts[side] <= 0) return false;
    if (this.phase === 'final' || this.phase === 'break' || this.phase === 'intro' || this.phase === 'tipoff') return false;
    if (this.phase === 'live') return this.offense === side && this.ball.state === 'held' && this.ball.holder && this.ball.holder.side === side;
    return true;
  }
  callTimeout(side) {
    if (!this.canTimeout(side)) return false;
    this.timeouts[side]--;
    this.whistle(false);
    this.say('TIMEOUT ' + this.teams[side].t.abbr, '#ffd23f', true, 1.4);
    for (const p of this.teams[side].roster) this.energy[p.id] = Math.min(1, this.energy[p.id] + 0.12);
    const wasLive = this.phase === 'live';
    if (wasLive) {
      const h = this.ball.holder;
      const x = U.clamp(h.x, 10, Court.LEN - 10), y = h.y;
      this.ball.state = 'deadball'; this.ball.holder = null; this.ball.vz = 0;
      this.queueDead(0.6, () => { this.subsWindow(); this.setupInbound(side, 'side', x, y); });
    }
    return true;
  }

  // ---------------------------------------------------------------
  //  finishing
  // ---------------------------------------------------------------
  splitBoxes() {
    const bh = {}, ba = {};
    for (const p of this.teams[0].t.lineup) if (this.box[p]) bh[p] = this.box[p];
    for (const p of this.teams[1].t.lineup) if (this.box[p]) ba[p] = this.box[p];
    return [bh, ba];
  }

  finish() {
    const [bh, ba] = this.splitBoxes();
    this.result = {
      home: { id: this.teams[0].t.id, score: this.teams[0].score, box: bh, q: this.teams[0].q.slice() },
      away: { id: this.teams[1].t.id, score: this.teams[1].score, box: ba, q: this.teams[1].q.slice() },
      ot: Math.max(0, this.period - 4),
      played: true,
      highlights: this.highlights,
    };
    if (typeof Ach !== 'undefined') Ach.gameOver(this);
  }

  simToEnd() {
    const total = this.qLen * 4;
    const elapsed = Math.min(total, (Math.min(this.period, 4) - 1) * this.qLen + (this.period <= 4 ? this.qLen - this.clock : this.qLen));
    const [bh, ba] = this.splitBoxes();
    const res = Sim.simGame(this.L, this.teams[0].t.id, this.teams[1].t.id, {
      quarterLen: this.qLen / 60, userTeam: this.userSide >= 0 ? this.teams[this.userSide].t.id : -1,
      difficulty: this.o.difficulty, startScore: [this.teams[0].score, this.teams[1].score],
      fromFrac: elapsed / total, boxHome: bh, boxAway: ba,
      modHome: this.teams[0].mod, modAway: this.teams[1].mod,
    });
    res.home.q = this.teams[0].q.slice(); res.away.q = this.teams[1].q.slice();
    res.simmed = true;
    this.teams[0].score = res.home.score; this.teams[1].score = res.away.score;
    this.result = res;
    this.phase = 'final';
    return res;
  }

  // ---------------------------------------------------------------
  //  render
  // ---------------------------------------------------------------
  draw() {
    const ctx = Gfx.ctx;
    ctx.save();
    ctx.translate(Gfx.G.shakeX, Gfx.G.shakeY);
    Court.drawBackground(this.time, this.excite, this.banners, this.jerseys);
    Court.drawFloor();
    this.drawBenches();
    Court.drawScorerTable(this.time, this.teams[0].score, this.teams[1].score);
    Court.drawStanchion(0, this.teams[0].t);
    Court.drawStanchion(1, this.teams[0].t);
    this.drawReflections();
    // shadows
    const b = this.ball;
    for (const p of this.all) {
      const r = Math.max(2, 4 - p.z * 0.35);
      ctx.globalAlpha = 0.32;
      Gfx.ellipse(Court.sx(p.x), Court.sy(p.y) + 0.5, r + 0.5, 1.6, '#000');
    }
    if (!this.hideRefs) for (const r of this.refs) { ctx.globalAlpha = 0.28; Gfx.ellipse(Court.sx(r.x), Court.sy(r.y) + 0.5, 3.5, 1.4, '#000'); }
    if (b.state !== 'dead') {
      ctx.globalAlpha = U.clamp(0.4 - b.z * 0.02, 0.12, 0.4);
      Gfx.ellipse(Court.sx(b.x), Court.sy(b.y) + 0.5, Math.max(1.2, 2.2 - b.z * 0.05), 1, '#000');
    }
    ctx.globalAlpha = 1;
    // user ring
    if (this.user && !this.demo) {
      const u = this.user;
      const pulse = Math.floor(this.time * 4) % 2;
      const col = this.offense === this.userSide ? '#ffd23f' : '#4da3ff';
      Gfx.ellipseLine(Court.sx(u.x), Court.sy(u.y), 5 + pulse, 2 + pulse * 0.5, col);
      if (this.switchT > 0) {
        const k = 1 - this.switchT / 0.35;
        ctx.globalAlpha = 1 - k;
        Gfx.ellipseLine(Court.sx(u.x), Court.sy(u.y), 6 + k * 9, 2.5 + k * 3.5, col);
        ctx.globalAlpha = 1;
      }
    }
    // who you are guarding
    if (this.user && !this.demo && this.offense !== this.userSide && this.user.man && this.all.includes(this.user.man) && this.phase === 'live') {
      const mm = this.user.man;
      Gfx.ellipseLine(Court.sx(mm.x), Court.sy(mm.y), 4, 1.5, '#ff4d5e');
    }
    // pass target hint
    if (this.passHint && !this.demo && this.user && this.user.hasBall) {
      const h = this.passHint;
      Gfx.ellipseLine(Court.sx(h.x), Court.sy(h.y), 4, 1.6, '#ffffff88');
    }
    // floor-level drawing for practice drills (spot markers)
    if (this.underlay) this.underlay(this);
    // depth-sorted entities
    const ents = [];
    for (const p of this.all) ents.push({ y: p.y, t: 'p', o: p });
    if (!this.hideRefs) for (const r of this.refs) ents.push({ y: r.y, t: 'r', o: r });
    // extra depth-sorted drawables (practice drills: ball racks, extra balls)
    if (this.props) for (const pr of this.props) ents.push({ y: typeof pr.depth === 'function' ? pr.depth() : pr.y, t: 'x', o: pr });
    let by = b.y + 0.05;
    for (let i = 0; i < 2; i++) {
      const hx = Court.HOOP_X[i];
      if (Math.abs(b.x - hx) < 1.6 && Math.abs(b.y - 25) < 1.6 && b.z > 6 && b.z < 11.5) by = 25;
      ents.push({ y: 24.9, t: 'hb', i });
      ents.push({ y: 25.12, t: 'hf', i });
    }
    if (b.state !== 'dead') ents.push({ y: by, t: 'b' });
    ents.sort((a, c) => a.y - c.y);
    for (const e of ents) {
      if (e.t === 'p') e.o.draw(this.teams[e.o.side].kit);
      else if (e.t === 'r') this.drawRef(e.o);
      else if (e.t === 'b') b.draw();
      else if (e.t === 'x') e.o.draw(this);
      else if (e.t === 'hb') Court.drawHoopBack(e.i, this.fx.rimShake[e.i] > 0 ? this.fx.rimShake[e.i] : 0, this.teams[0].t);
      else if (e.t === 'hf') Court.drawHoopFront(e.i, this.fx.rimShake[e.i] > 0 ? this.fx.rimShake[e.i] : 0, Math.max(0, this.fx.net[e.i]));
    }
    // open teammate callouts
    if (this.user && !this.demo && this.user.hasBall && this.phase === 'live' && Math.floor(this.time * 3) % 3 !== 0) {
      const hoop = MH.attackHoop(this, this.user.side);
      for (const o of this.teams[this.user.side].active) {
        if (o === this.user || o.busy) continue;
        const open = AI.nearestOpp(this, o).d;
        let col = null;
        if ((o.ai.mode === 'cut' || o.ai.mode === 'roll') && open > 4.5 && MH.dist(o, hoop) < 12) col = '#ffd23f';
        else if (Court.isThree(o.x, o.y, MH.hoopIdx(this, o.side)) && open > 8 && o.r.thr >= 74) col = '#3ddc84';
        if (col) Font.draw('!', Court.sx(o.x), Court.sy(o.y, o.z) - o.hPx - 10, col, { align: 'center', outline: '#05060d' });
      }
    }
    // overhead arrow for user (gone once the game is over)
    if (this.user && !this.demo && this.phase !== 'final') {
      const u = this.user;
      const px = Court.sx(u.x), py = Court.sy(u.y, u.z) - u.hPx - 9 + (Math.floor(this.time * 4) % 2);
      Font.draw('▼', px, py, this.offense === this.userSide ? '#ffd23f' : '#4da3ff', { align: 'center', outline: '#05060d' });
    }
    // name tag of the new ball handler
    if (this.nameTag && !this.demo && this.phase !== 'final') {
      const nt = this.nameTag;
      nt.t += U.fdt();
      if (nt.t > 1.3 || !this.all.includes(nt.p)) this.nameTag = null;
      else {
        const p = nt.p;
        const a = nt.t > 1.0 ? (1.3 - nt.t) / 0.3 : 1;
        ctx.globalAlpha = a;
        const col = p.side === this.userSide ? '#ffffff' : '#c8cce0';
        // sit above your marker when you are right next to him (usually guarding him)
        let off = p === this.user ? 19 : 11;
        const u = this.user;
        if (u && p !== u && !this.demo && Math.abs(Court.sx(p.x) - Court.sx(u.x)) < 18 &&
          Math.abs((Court.sy(p.y, p.z) - p.hPx) - (Court.sy(u.y, u.z) - u.hPx)) < 14) off = 23;
        Font.draw(p.name, Court.sx(p.x), Court.sy(p.y, p.z) - p.hPx - off, col, { align: 'center', outline: U.shade(this.teams[p.side].t.pri, -0.4) });
        ctx.globalAlpha = 1;
      }
    }
    this.fx.draw();
    ctx.restore();
    if (this.flash > 0) {
      ctx.globalAlpha = Math.min(0.45, this.flash * 0.45);
      Gfx.rect(0, 0, Gfx.W, Gfx.H, '#ffffff');
      ctx.globalAlpha = 1;
      this.flash = Math.max(0, this.flash - 7.2 * U.fdt());
    }
  }

  // glossy hardwood: faint, squashed mirror images of everyone on the floor
  drawReflections() {
    const ctx = Gfx.ctx;
    const x0 = Court.sx(-9), x1 = Court.sx(103), y0 = Court.sy(-5), y1 = Court.sy(55);
    const SQ = 0.5;
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
    const mirror = (img, sx, wy, lift, ax, ay, alpha) => {
      const fy = Court.sy(wy, 0);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(0, fy);
      ctx.scale(1, -SQ);
      ctx.drawImage(img, sx - ax, -lift - ay);
      ctx.restore();
    };
    for (const p of this.all) {
      const [pose, frame] = p.poseFrame();
      const img = Sprites.player(p.d, this.teams[p.side].kit, pose, frame, p.face);
      const lift = Court.sy(p.y, 0) - Court.sy(p.y, p.z);
      mirror(img, Court.sx(p.x), p.y, lift, Sprites.AX, Sprites.AY, U.clamp(0.14 - lift * 0.004, 0.04, 0.14));
    }
    if (!this.hideRefs) {
      const kit = { jersey: '#d9d9d9', trim: '#151515', shorts: '#1a1a1a' };
      for (const r of this.refs) {
        const img = Sprites.player(r.d, kit, r.moving ? 'run' : 'stand', r.moving ? Math.floor(r.anim * 1.6) % 8 : 0, r.face);
        mirror(img, Court.sx(r.x), r.y, 0, Sprites.AX, Sprites.AY, 0.1);
      }
    }
    const b = this.ball;
    if (b.state !== 'dead') {
      const lift = Court.sy(b.y, 0) - Court.sy(b.y, b.z);
      if (lift < 40) mirror(Sprites.ball(), Court.sx(b.x), b.y, lift, 3, 3, U.clamp(0.22 - lift * 0.005, 0.04, 0.22));
    }
    ctx.restore();
  }

  drawRef(r) {
    const kit = { jersey: '#d9d9d9', trim: '#151515', shorts: '#1a1a1a' };
    let pose = r.moving ? 'run' : 'stand', frame = r.moving ? Math.floor(r.anim * 1.6) % 8 : 0;
    if (r.whistle > 0) { pose = 'cheer'; frame = 1; }
    const img = Sprites.player(r.d, kit, pose, frame, r.face);
    Gfx.ctx.drawImage(img, Court.sx(r.x) - Sprites.AX, Court.sy(r.y) - Sprites.AY);
    // stripes overlay
    const px = Court.sx(r.x), py = Court.sy(r.y);
    const top = py - Math.round(r.d.height / 12 * Court.PX_H * 0.73), bot = py - Math.round(r.d.height / 12 * Court.PX_H * 0.5);
    for (let yy = top; yy < bot; yy += 2) Gfx.rect(px - 2, yy, 5, 1, '#202020');
  }

  drawBenches() {
    const y = -3.6;
    for (let s = 0; s < 2; s++) {
      const T = this.teams[s];
      const x0 = s === 0 ? 21 : 59;
      // bench seats
      const sx0 = Court.sx(x0 - 1), sx1 = Court.sx(x0 + 15);
      Gfx.rect(sx0, Court.sy(y, 1.6), sx1 - sx0, 2, '#2a2e40');
      T.bench.slice(0, 8).forEach((d, i) => {
        const img = Sprites.player(d, T.kit, 'sit', 0, s === 0 ? 1 : -1);
        Gfx.ctx.drawImage(img, Court.sx(x0 + i * 1.9) - Sprites.AX, Court.sy(y) - Sprites.AY);
      });
    }
  }
}
