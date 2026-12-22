'use strict';
// =====================================================================
//  On-court entities: players and the ball
// =====================================================================

const G_BALL = 32;       // gravity for the ball (ft/s^2)
const G_PLAYER = 38;     // gravity for players (snappier jumps)
const BALL_R = 0.39;

// ---------- match geometry helpers ----------
const MH = {
  hoopIdx(m, side) { return m.teams[side].dir > 0 ? 1 : 0; },
  hoop(idx) { return { x: Court.HOOP_X[idx], y: Court.HOOP_Y }; },
  attackHoop(m, side) { return MH.hoop(MH.hoopIdx(m, side)); },
  toWorld(m, side, u, v) { const d = m.teams[side].dir; return { x: d > 0 ? Court.LEN - u : u, y: 25 + v }; },
  toAttack(m, side, x, y) { const d = m.teams[side].dir; return { u: d > 0 ? Court.LEN - x : x, v: y - 25 }; },
  dist(a, b) { return U.dist(a.x, a.y, b.x, b.y); },
  // is point b in the cone in front of a (toward target t)?
  between(a, b, t, maxAngle = 0.6) {
    const ax = t.x - a.x, ay = t.y - a.y, bx = b.x - a.x, by = b.y - a.y;
    const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    if (la < 0.01 || lb < 0.01) return false;
    const cos = (ax * bx + ay * by) / (la * lb);
    return cos > Math.cos(maxAngle) && lb < la + 1;
  },
  segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = U.clamp(t, 0, 1);
    return U.dist(px, py, ax + dx * t, ay + dy * t);
  },
};

// ---------------------------------------------------------------
//  Court player
// ---------------------------------------------------------------
class CourtPlayer {
  constructor(m, d, side, slot) {
    this.m = m; this.d = d; this.side = side; this.slot = slot;
    this.r = d.r;
    this.x = 47; this.y = 25; this.z = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.face = side === 0 ? 1 : -1;
    this.state = 'move'; this.st = 0; this.anim = 0;
    this.tx = this.x; this.ty = this.y; this.sprint = false;
    this.lagX = this.x; this.lagY = this.y; this.lagT = 0;
    this.cd = { steal: 0, jump: 0, juke: 0, think: U.rand(0, 0.3), pass: 0 };
    this.stun = 0; this.screened = 0; this.burst = 0; this.burstX = 0; this.burstY = 0;
    this.hFt = d.height / 12;
    this.reach = this.hFt * 1.33;
    this.jumpH = 1.6 + d.r.ath / 100 * 1.9;
    this.hot = 0; this.onFire = false;
    this.man = null;
    this.ai = { mode: 'spot', t: 0, tx: 0, ty: 0 };
    this.shot = null;      // shot-in-progress info
    this.drive = null;
    this.receiving = false;
    this.kitIdx = side;
    this.hPx = Math.round(U.clamp(this.hFt * Court.PX_H, 20, 34));
    this.defStance = false;
    this.lastSqueak = 0;
  }
  get hasBall() { return this.m.ball.holder === this; }
  get box() { return this.m.box[this.d.id]; }
  get energy() { return this.m.energy[this.d.id]; }
  set energy(v) { this.m.energy[this.d.id] = U.clamp(v, 0, 1); }
  get team() { return this.m.teams[this.side]; }
  get airborne() { return this.z > 0.05; }
  get busy() { return this.state !== 'move'; }
  get name() { return this.d.last.toUpperCase(); }

  maxSpeed() {
    let s = 11.2 + this.r.spd / 100 * 6.8;
    s *= 0.82 + 0.18 * this.energy;
    if (this.sprint) s *= 1.2;
    if (this.hasBall) s *= 0.88 + this.r.hnd / 100 * 0.08;
    if (this.burst > 0) s *= 1.5;
    if (this.screened > 0) s *= 0.45;
    if (this.state === 'reach') s *= 0.5;
    if (this.defStance && !this.sprint) s *= 0.94;
    return s;
  }

  setState(s, keepT) { this.state = s; if (!keepT) this.st = 0; }

  // desired velocity toward (tx,ty) with arrival slowdown
  seek(tx, ty, sprint) {
    const dx = tx - this.x, dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    this.sprint = !!sprint;
    if (d < 0.35) return { x: 0, y: 0 };
    const sp = this.maxSpeed() * U.clamp(d / 3, 0.25, 1);
    return { x: dx / d * sp, y: dy / d * sp };
  }

  integrate(dt, dvx, dvy) {
    if (this.stun > 0 || this.state === 'fall' || this.state === 'stumble') { dvx = 0; dvy = 0; }
    if (this.airborne && (this.state === 'shoot' || this.state === 'jump' || this.state === 'drive')) { dvx = this.vx * 0.98; dvy = this.vy * 0.98; }
    if (this.burst > 0) { const sp = this.maxSpeed(); dvx = this.burstX * sp; dvy = this.burstY * sp; }
    const acc = (this.airborne ? 12 : 75) * dt;
    const pvx = this.vx;
    this.vx += U.clamp(dvx - this.vx, -acc, acc);
    this.vy += U.clamp(dvy - this.vy, -acc, acc);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // stay on the arena floor: you can step out of bounds, but not off into the stands
    if (this.x < -6) { this.x = -6; if (this.vx < 0) this.vx = 0; } else if (this.x > 100) { this.x = 100; if (this.vx > 0) this.vx = 0; }
    if (this.y < -2.5) { this.y = -2.5; if (this.vy < 0) this.vy = 0; } else if (this.y > 53) { this.y = 53; if (this.vy > 0) this.vy = 0; }
    const sp = Math.hypot(this.vx, this.vy);
    if (Math.abs(this.vx) > 1.2 && !this.defStance) this.face = this.vx > 0 ? 1 : -1;
    // sneaker squeaks on hard direction changes
    if (Math.sign(pvx) !== Math.sign(this.vx) && Math.abs(pvx) > 6 && this.m.time - this.lastSqueak > 0.4 && this.m.sounds) {
      this.lastSqueak = this.m.time;
      if (Math.random() < 0.5) Snd.squeak();
    }
    this.anim += dt * (0.6 + sp / 9);
    return sp;
  }

  startJump(heightMul = 1, state = 'jump') {
    if (this.airborne) return false;
    this.vz = Math.sqrt(2 * G_PLAYER * this.jumpH * heightMul);
    this.setState(state);
    return true;
  }

  updatePhysics(dt) {
    if (this.hang > 0) {
      this.hang -= dt;
      this.vz = 0;
    } else if (this.z > 0 || this.vz > 0) {
      this.z += this.vz * dt;
      this.vz -= G_PLAYER * dt;
      if (this.z <= 0) {
        this.z = 0; this.vz = 0;
        this.onLand();
      }
    }
    for (const k in this.cd) if (this.cd[k] > 0) this.cd[k] -= dt;
    if (this.stun > 0) this.stun -= dt;
    if (this.screened > 0) this.screened -= dt;
    if (this.burst > 0) this.burst -= dt;
    this.st += dt;
  }

  onLand() {
    if (this.state === 'jump' || this.state === 'shoot' || this.state === 'drive') {
      if (this.state === 'shoot' && this.hasBall) return; // still holding? (shouldn't happen)
      this.setState('move');
    }
  }

  poseFrame() {
    const st = this.state;
    const sp = Math.hypot(this.vx, this.vy);
    const f8 = Math.floor(this.anim * 1.6) % 8;
    switch (st) {
      case 'shoot': {
        const sh = this.shot;
        if (!sh || sh.phase === 'gather') return ['shoot0', 0];
        if (!sh.released) return ['shoot1', 0];
        return ['shoot2', 0];
      }
      case 'drive': {
        const dr = this.drive;
        if (!dr || dr.phase === 'gather') return ['drib', f8];
        if (dr.kind === 'dunk') return dr.released ? ['dunk2', 0] : ['dunk', 0];
        return ['layup', 0];
      }
      case 'pass': return ['pass', 0];
      case 'catch': return ['catch', 0];
      case 'jump': return ['jump', 0];
      case 'reach': return ['reach', 0];
      case 'stumble': return ['stumble', 0];
      case 'fall': return ['fall', 0];
      case 'cheer': return ['cheer', Math.floor(this.st * 5) % 2];
      case 'hold': case 'inbound': return ['hold', 0];
      case 'ftwait': return this.hasBall ? ['dribst', Math.floor(this.st * 6) % 4] : ['stand', 0];
      case 'idle': return ['stand', Math.floor(this.m.time * 1.5 + this.slot) % 2];
    }
    if (this.hasBall) {
      if (sp > 2) return ['drib', f8];
      return ['dribst', Math.floor(this.m.time * 6) % 4];
    }
    if (this.defStance) {
      if (sp > 1.5) return ['defend', Math.floor(this.anim * 1.4) % 2];
      return ['defend', 0];
    }
    if (sp > 1.4) return ['run', f8];
    return ['stand', Math.floor(this.m.time * 1.5 + this.slot) % 2];
  }

  draw(kit) {
    const [pose, frame] = this.poseFrame();
    const img = Sprites.player(this.d, kit, pose, frame, this.face);
    const px = Court.sx(this.x), py = Court.sy(this.y, this.z);
    Gfx.ctx.drawImage(img, px - Sprites.AX, py - Sprites.AY);
    if (this.onFire && Math.random() < 0.6 * U.fdt() * 60) this.m.fx.flame(this.x + U.rand(-0.5, 0.5), this.y, this.z + this.hFt * U.rand(0.3, 1.1));
  }

  // world position of the ball when held in the current pose
  ballHoldPos() {
    const [pose, frame] = this.poseFrame();
    const J = Sprites.pose(pose, frame);
    const b = J.ball || J.hF;
    const s = this.hFt / 26;
    return { x: this.x + this.face * b[0] / Court.PPF, y: this.y + 0.15, z: this.z + (-b[1]) * s, hasJoint: !!J.ball };
  }
}

// ---------------------------------------------------------------
//  Ball
// ---------------------------------------------------------------
class Ball {
  constructor(m) {
    this.m = m;
    this.x = 47; this.y = 25; this.z = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.state = 'dead';   // held | pass | shot | loose | dead
    this.holder = null;
    this.lastTouch = null;
    this.lastTeam = -1;
    this.shot = null; this.pass = null;
    this.dribPhase = 0;
    this.trail = [];
    this.spin = 0;
    this.offRim = false;  // loose after a shot (rebound)
    this.looseT = 0;
  }

  give(p) {
    this.holder = p;
    this.state = 'held';
    this.shot = null; this.pass = null;
    this.lastTouch = p; this.lastTeam = p.side;
    this.offRim = false;
    this.vx = this.vy = this.vz = 0;
  }

  loose(vx, vy, vz) {
    this.holder = null;
    this.state = 'loose';
    this.vx = vx; this.vy = vy; this.vz = vz;
    this.shot = null; this.pass = null;
    this.looseT = 0;
  }

  updateHeld(dt) {
    const p = this.holder;
    const busy = p.state === 'shoot' || p.state === 'drive' || p.state === 'pass' || p.state === 'catch' || p.state === 'hold' || p.state === 'inbound';
    if (busy || p.airborne) {
      const h = p.ballHoldPos();
      this.x = h.x; this.y = h.y; this.z = h.z;
      return;
    }
    // dribble
    const sp = Math.hypot(p.vx, p.vy);
    const rate = 2.1 + sp * 0.11;
    const prev = this.dribPhase;
    this.dribPhase += dt * rate;
    const hand = p.hFt * 0.47;
    const ph = this.dribPhase % 1;
    const zz = BALL_R + (hand - BALL_R) * Math.abs(Math.cos(ph * Math.PI));
    if (Math.floor(prev + 0.5) !== Math.floor(this.dribPhase + 0.5) && this.m.sounds) Snd.bounce(0.35);
    this.x = p.x + p.face * (0.85 + sp * 0.02) + p.vx * 0.03;
    this.y = p.y + 0.55;
    this.z = zz;
  }

  updateLoose(dt) {
    const px = this.x;
    this.vz -= G_BALL * dt;
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    this.looseT += dt;
    // backboards
    for (let i = 0; i < 2; i++) {
      const bx = Court.BOARD_X[i];
      const inside = i === 0 ? (px >= bx + BALL_R && this.x < bx + BALL_R) : (px <= bx - BALL_R && this.x > bx - BALL_R);
      if (inside && Math.abs(this.y - 25) < Court.BOARD_HALF && this.z > Court.BOARD_Z0 && this.z < Court.BOARD_Z1) {
        this.x = i === 0 ? bx + BALL_R : bx - BALL_R;
        this.vx = -this.vx * 0.55;
        if (this.m.sounds) Snd.board();
      }
    }
    if (this.z < BALL_R) {
      this.z = BALL_R;
      if (this.vz < -2.5) {
        if (this.m.sounds) Snd.bounce(U.clamp(-this.vz / 18, 0.2, 1));
        this.vz = -this.vz * 0.62;
        this.vx *= 0.86; this.vy *= 0.86;
      } else {
        this.vz = 0;
        const f = Math.max(0, 1 - 1.6 * dt);
        this.vx *= f; this.vy *= f;
      }
    }
    this.spin += dt * Math.hypot(this.vx, this.vy);
  }

  // predict where the ball will be reachable (z below h while descending)
  predict(h = 9, maxT = 1.6) {
    let x = this.x, y = this.y, z = this.z, vx = this.vx, vy = this.vy, vz = this.vz;
    if (this.state === 'shot' && this.shot) return { x: this.shot.tx, y: this.shot.ty, t: Math.max(0, this.shot.T - this.shot.t) };
    const dt = 1 / 30;
    for (let t = 0; t < maxT; t += dt) {
      vz -= G_BALL * dt; x += vx * dt; y += vy * dt; z += vz * dt;
      if (z < BALL_R) { z = BALL_R; vz = -vz * 0.62; vx *= 0.86; vy *= 0.86; }
      if (vz < 0 && z < h) return { x, y, t };
    }
    return { x, y, t: maxT };
  }

  draw() {
    const img = Sprites.ball();
    const px = Court.sx(this.x), py = Court.sy(this.y, this.z);
    const ctx = Gfx.ctx;
    // trail for fast/hot shots
    if (this.trail.length) {
      for (let i = 0; i < this.trail.length; i++) {
        const t = this.trail[i];
        ctx.globalAlpha = (i + 1) / this.trail.length * 0.35;
        Gfx.rect(Court.sx(t.x) - 1, Court.sy(t.y, t.z) - 1, 3, 3, t.fire ? '#ff7a1a' : '#f0a050');
      }
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(img, px - 3, py - 3);
  }
}
