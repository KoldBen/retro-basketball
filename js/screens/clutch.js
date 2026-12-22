'use strict';
// =====================================================================
//  Clutch Challenges: end-of-game situations played on the real engine.
//  Your career roster (or a fresh league) against your rival.
// =====================================================================

const CLUTCH = [
  { id: 'tied', title: 'LAST SHOT', us: 58, them: 58, clock: 12, ball: 'us', stars: [1, 2, 3], hint: 'TIED GAME. MILK THE CLOCK OR ATTACK EARLY - YOUR CALL.' },
  { id: 'down2', title: 'DOWN TWO', us: 56, them: 58, clock: 10, ball: 'us', stars: [0, 1, 2], hint: 'A TWO SENDS IT TO OVERTIME. A THREE WINS IT.' },
  { id: 'down3', title: 'NEED A THREE', us: 55, them: 58, clock: 8, ball: 'us', stars: [0, 1, 2], hint: 'ONLY A THREE TIES IT. FIND AN OPEN SHOOTER BEHIND THE ARC.' },
  { id: 'stop2', title: 'GET A STOP', us: 60, them: 58, clock: 16, ball: 'them', stars: [1, 3, 4], hint: 'UP TWO ON DEFENSE. CONTEST EVERYTHING AND GRAB THE REBOUND.' },
  { id: 'up1', title: 'HOLD THE LEAD', us: 59, them: 58, clock: 26, ball: 'them', stars: [1, 3, 5], hint: 'UP ONE. GET ONE STOP, THEN CLOSE IT OUT.' },
  { id: 'steal', title: 'STEAL IT BACK', us: 57, them: 58, clock: 15, ball: 'them', stars: [1, 2, 3], hint: 'DOWN ONE, THEIR BALL. SWIPE FOR A STEAL - OR FOUL TO STOP THE CLOCK - THEN SCORE.' },
  { id: 'down4', title: 'TWO POSSESSIONS', us: 54, them: 58, clock: 28, ball: 'us', stars: [0, 1, 3], hint: 'DOWN FOUR. SCORE QUICKLY, THEN FOUL OR GET A STOP.' },
  { id: 'down6', title: 'MIRACLE COMEBACK', us: 52, them: 58, clock: 40, ball: 'us', stars: [0, 1, 3], hint: 'DOWN SIX WITH 40 SECONDS TO GO. SCORE FAST AND FOUL TO STOP THE CLOCK.' },
];

const Clutch = {
  situation(c) {
    const d = c.us - c.them;
    return (d === 0 ? 'TIED' : d > 0 ? 'UP ' + d : 'DOWN ' + (-d)) + '  ·  0:' + String(c.clock).padStart(2, '0') + ' LEFT  ·  ' + (c.ball === 'us' ? 'YOUR BALL' : 'THEIR BALL');
  },
  goal(t) { return t <= 0 ? 'TIE OR WIN' : t === 1 ? 'WIN' : 'WIN BY ' + t + '+'; },
  starsFor(c, margin) { let s = 0; for (const t of c.stars) if (margin >= t) s++; return s; },
  best(id) { const b = Game.settings.clutch; return (b && b[id]) || 0; },
  total() { return CLUTCH.reduce((s, c) => s + Clutch.best(c.id), 0); },
};

Screens.clutch = {
  enter(p) {
    this.p = p || {};
    this.stage = 'list';
    this.m = null;
    this.paused = false;
    this.loadTeams();
    Snd.playMusic('theme');
    Input.clearAll();
    Input.setTouchRoles((x, y, mouse) => (this.stage !== 'play' || this.paused || this.intro || UI.modalOpen || (this.m && this.m.phase === 'final')) ? null : HUD.touchRole(x, y, mouse));
  },
  exit() { Snd.stopCrowd(); },
  // your career team (read-only copy) against its rival, or a fresh league
  loadTeams() {
    let L = null;
    try { L = Save.loadCareer(); } catch (e) { L = null; }
    if (!(L && Array.isArray(L.teams) && L.user && L.teams[L.user.teamId] && L.players)) L = null;
    let uid;
    if (L) { uid = L.user.teamId; this.diff = L.settings ? L.settings.difficulty : 1; this.career = true; }
    else {
      L = League.create({ seasonGames: 12, quarterLen: 3 });
      const lal = L.teams.find(t => t.abbr === 'LAL');
      uid = lal ? lal.id : 0;
      this.diff = 1; this.career = false;
    }
    L.temp = true;
    const ut = L.teams[uid];
    const others = L.teams.filter(t => t.id !== uid);
    const rivals = others.filter(t => typeof isRivalAbbr === 'function' && isRivalAbbr(ut.abbr, t.abbr));
    const opp = U.maxBy(rivals.length ? rivals : others, t => League.teamOvr(L, t));
    this.L = L; this.uid = uid; this.oid = opp.id;
  },

  // ---------- a challenge ----------
  start(i) {
    this.ci = i;
    const c = CLUTCH[i];
    const L = this.L;
    const settings = Object.assign({}, Game.settings, { defense: 'manual' });
    const m = new Match({ L, homeId: this.uid, awayId: this.oid, userSide: 0, quarterLen: 3, difficulty: this.diff, settings, label: 'CLUTCH' });
    const us = 0, them = 1;
    m.period = 4; m.clock = c.clock; m.clockRunning = false;
    m.teams[us].score = c.us; m.teams[them].score = c.them;
    const split = (s) => { const a = Math.floor(s / 4); return [a + 2, a - 1, a + 1, s - (3 * a + 2)]; };
    m.teams[us].q = split(c.us); m.teams[them].q = split(c.them);
    m.tipWinner = 0;
    // late in a close game both teams are in the bonus: every foul means free throws
    for (const T of m.teams) T.fouls = 5;
    m.timeouts = [1, 1];
    for (const T of m.teams) for (const p of T.roster) m.energy[p.id] = 0.85;
    // set the floor: offense on its spots, defenders between their man and the hoop
    const off = c.ball === 'us' ? us : them;
    m.offense = off; m.shotClock = 24;
    AI.newPossession(m, off);
    for (const p of m.teams[off].active) {
      const s = AI.spotFor(m, p);
      p.x = s.x; p.y = U.clamp(s.y, 3, 47); p.vx = p.vy = 0; p.tx = p.x; p.ty = p.y; p.setState('move');
    }
    AI.assignDefense(m, 1 - off);
    const hoop = MH.attackHoop(m, off);
    for (const d of m.teams[1 - off].active) {
      const o = d.man || m.teams[off].active[d.slot] || m.teams[off].active[0];
      const dx = hoop.x - o.x, dy = hoop.y - o.y, l = Math.hypot(dx, dy) || 1;
      d.x = o.x + dx / l * 3; d.y = o.y + dy / l * 3; d.vx = d.vy = 0; d.tx = d.x; d.ty = d.y; d.setState('move');
      d.face = o.x > d.x ? 1 : -1;
    }
    m.setupInbound(off, 'side', MH.toWorld(m, off, 30, 0).x, 2);
    m.shotClock = 24;
    Court.S.camX = U.clamp(m.ball.x, 40, 54);
    // no overtime here: a tie ends the challenge too
    const end = m.endPeriod.bind(m);
    m.endPeriod = () => {
      if (m.phase === 'final' || m.phase === 'break') return;
      if (m.teams[0].score !== m.teams[1].score) { end(); return; }
      if (m.sounds) Snd.buzzer();
      m.clockRunning = false; m.buzzerPending = false;
      if (m.ball.holder) { m.ball.holder.shot = null; m.ball.holder.drive = null; }
      m.ball.holder = null; m.ball.state = 'deadball';
      m.phase = 'final'; m.pt = 0;
      m.say('TIED AT THE BUZZER', '#ffd23f', true, 1.4);   // gone before the result card
    };
    m.showTip = () => {};   // no first-time coach tips over a 10-second challenge
    this.m = m;
    this.stage = 'play';
    this.intro = true;
    this.paused = false;
    this.finalT = 0;
    this.recorded = null;
    Snd.stopMusic();
    Snd.startCrowd();
    Snd.setCrowd(0.55);
    m.excite = 0.65;
    Input.clearAll();
    UI.focusId = null;
  },
  update(dt) {
    if (this.stage !== 'play' || UI.modalOpen) return;
    const m = this.m;
    if (this.intro) {
      m.time += dt;
      Gfx.updateShake(dt);
      if (Input.stepPressed('confirm') || Input.stepPressed('shoot') || Input.pointer.stepReleased) { this.intro = false; Input.clearAll(); }
      return;
    }
    if (this.paused) return;
    if (Input.stepPressed('pause') && m.phase !== 'final') { this.paused = true; UI.focusId = null; Input.clearAll(); return; }
    m.update(dt);
    if (m.phase === 'final') {
      this.finalT += dt;
      if (!this.recorded) this.record();
    }
  },
  record() {
    const c = CLUTCH[this.ci], m = this.m;
    const margin = m.teams[0].score - m.teams[1].score;
    const stars = Clutch.starsFor(c, margin);
    const prev = Clutch.best(c.id);
    this.recorded = { margin, stars, best: stars > prev };
    if (stars > prev) {
      Game.settings.clutch = Game.settings.clutch || {};
      Game.settings.clutch[c.id] = stars;
      Game.applySettings();
    }
    if (stars >= 3) Ach.unlock('clutch3');
    if (CLUTCH.every(x => Clutch.best(x.id) >= 1)) Ach.unlock('iceveins');
  },
  draw() {
    if (this.stage === 'list') { this.drawList(); return; }
    const m = this.m;
    m.draw();
    HUD.draw(m);
    if (this.intro) this.drawIntro();
    else if (m.phase === 'final' && this.finalT > 1.4 && !this.paused) this.drawResult();
    if (this.paused && !UI.modalOpen) this.drawPause();
  },

  // ---------- screens ----------
  drawList() {
    const S = Gfx.safe, L = this.L;
    const ut = L.teams[this.uid], ot = L.teams[this.oid];
    Scr.bg(ut);
    Scr.header('CLUTCH CHALLENGES', { noTeam: true, noCC: true, sub: '★ ' + Clutch.total() + ' / ' + CLUTCH.length * 3 });
    Font.draw((this.career ? 'YOUR ' : '') + League.teamName(ut).toUpperCase() + ' VS ' + League.teamName(ot).toUpperCase() + ' · 4TH QUARTER · ' + DIFF[this.diff].name, S.x + 240, S.y + 27, '#8a92b8', { align: 'center' });
    CLUTCH.forEach((c, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const x = S.x + 6 + col * 236, y = S.y + 38 + row * 52, w = 232, h = 48;
      const best = Clutch.best(c.id);
      if (UI.button('cl_' + c.id, x, y, w, h, null, {
        autofocus: i === 0,
        draw: (bx, by, bw, bh, st) => {
          UI.drawButton(bx, by, bw, bh, null, st, {});
          Font.draw((i + 1) + '. ' + c.title, bx + 7, by + 5, best ? '#ffd23f' : '#ffffff');
          for (let s = 0; s < 3; s++) Font.draw(s < best ? '★' : '☆', bx + bw - 30 + s * 8, by + 5, s < best ? '#ffd23f' : '#3a4170');
          Font.draw(Clutch.situation(c), bx + 7, by + 17, '#c8cce0');
          Font.draw(c.stars.map((t, k) => '★'.repeat(k + 1) + ' ' + Clutch.goal(t)).join('   '), bx + 7, by + 31, '#6a74a6');
        },
      })) this.start(i);
    });
    if (Scr.backButton()) Game.go(this.p.back || 'title');
  },
  drawIntro() {
    const W = Gfx.W, H = Gfx.H, c = CLUTCH[this.ci];
    Gfx.ctx.globalAlpha = 0.6; Gfx.rect(0, 0, W, H, '#03040a'); Gfx.ctx.globalAlpha = 1;
    const pw = 300, ph = 118, x = Math.floor((W - pw) / 2), y = Math.floor(H / 2) - 56;
    Gfx.panel(x, y, pw, ph, { title: 'CHALLENGE ' + (this.ci + 1) + ': ' + c.title, titleColor: '#ffd23f' });
    Font.draw(Clutch.situation(c), W / 2, y + 20, '#ffffff', { align: 'center', scale: 1 });
    const lines = U.wrapText(c.hint, 52);
    lines.forEach((l, i) => Font.draw(l, W / 2, y + 36 + i * 9, '#c8cce0', { align: 'center' }));
    c.stars.forEach((t, k) => {
      const col = ['#c8cce0', '#ffd23f', '#3ddc84'][k];
      Font.draw('★'.repeat(k + 1), W / 2 - 22, y + 60 + k * 10, col, { align: 'right' });
      Font.draw(Clutch.goal(t), W / 2 - 14, y + 60 + k * 10, col);
    });
    if (Math.floor(this.m.time * 2) % 2 === 0) Font.draw(Input.touchMode ? 'TAP TO START' : 'PRESS ' + this.m.btn('SHOOT') + ' TO START', W / 2, y + ph - 14, '#ffd23f', { align: 'center' });
  },
  drawResult() {
    const W = Gfx.W, H = Gfx.H, c = CLUTCH[this.ci], r = this.recorded;
    if (!r) return;
    const k = U.easeOutBack(Math.min(1, (this.finalT - 1.4) * 4));
    Gfx.ctx.globalAlpha = 0.55 * Math.min(1, k); Gfx.rect(0, 0, W, H, '#000'); Gfx.ctx.globalAlpha = 1;
    const pw = 260, ph = 116, x = Math.floor((W - pw) / 2), y = Math.floor(H / 2) - 54 + Math.round((1 - k) * 20);
    const ok = r.stars > 0;
    Gfx.panel(x, y, pw, ph, { title: c.title, titleColor: ok ? '#3ddc84' : '#ff4d5e' });
    Font.draw(ok ? 'CHALLENGE COMPLETE!' : 'NOT THIS TIME', W / 2, y + 18, ok ? '#3ddc84' : '#ff4d5e', { align: 'center', scale: 2, outline: '#05060d' });
    for (let s = 0; s < 3; s++) Font.draw(s < r.stars ? '★' : '☆', W / 2 - 16 + s * 12, y + 40, s < r.stars ? '#ffd23f' : '#3a4170', { scale: 1 });
    const m = this.m;
    const fin = `FINAL: ${m.teams[1].t.abbr} ${m.teams[1].score} - ${m.teams[0].score} ${m.teams[0].t.abbr}`;
    Font.draw(fin, W / 2, y + 54, '#ffffff', { align: 'center' });
    if (r.best && r.stars > 0) Font.draw('NEW BEST!', W / 2, y + 66, '#ffd23f', { align: 'center' });
    else if (!ok) Font.draw('GOAL: ' + Clutch.goal(c.stars[0]), W / 2, y + 66, '#8a92b8', { align: 'center' });
    const by = y + ph - 24, bw = 74;
    const fresh = this.finalT < 2.2;   // ignore keys for a moment: SPACE was just shooting
    if (UI.button('cl_retry', x + 10, by, bw, 16, 'RETRY', { style: ok ? 'normal' : 'primary', autofocus: !ok, noKey: fresh })) this.start(this.ci);
    const hasNext = this.ci + 1 < CLUTCH.length;
    if (UI.button('cl_next', x + 10 + bw + 6, by, bw, 16, 'NEXT', { style: ok ? 'primary' : 'normal', autofocus: ok, disabled: !hasNext, noKey: fresh })) this.start(this.ci + 1);
    if (UI.button('cl_list', x + 10 + (bw + 6) * 2, by, bw, 16, 'ALL', { noKey: fresh })) this.toList();
  },
  drawPause() {
    const W = Gfx.W, H = Gfx.H, S = Gfx.safe;
    Gfx.ctx.globalAlpha = 0.7; Gfx.rect(0, 0, W, H, '#03040a'); Gfx.ctx.globalAlpha = 1;
    if (this.showControls) {
      drawControlsHelp(S.x + 30, S.y + 20, 420, 220);
      if (UI.button('cl_ctl_back', S.x + 200, S.y + 246, 80, 16, 'BACK', { style: 'primary' }) || UI.back()) this.showControls = false;
      return;
    }
    const pw = 170, ph = 112, x = Math.floor((W - pw) / 2), y = Math.floor((H - ph) / 2);
    Gfx.panel(x, y, pw, ph, { title: 'PAUSED' });
    const items = [['resume', 'RESUME', 'primary'], ['restart', 'RESTART'], ['controls', 'CONTROLS'], ['quit', 'ALL CHALLENGES', 'danger']];
    items.forEach(([id, label, style], i) => {
      if (UI.button('cl_p_' + id, x + 12, y + 18 + i * 22, pw - 24, 16, label, { style: style || 'normal', autofocus: i === 0 })) {
        if (id === 'resume') { this.paused = false; Input.clearAll(); }
        else if (id === 'restart') this.start(this.ci);
        else if (id === 'controls') this.showControls = true;
        else this.toList();
      }
    });
    if (UI.back() || Input.pressed('pause')) { this.paused = false; Input.clearAll(); }
  },
  toList() {
    this.stage = 'list'; this.m = null; this.paused = false; this.intro = false;
    Snd.stopCrowd(); Snd.playMusic('theme');
    UI.focusId = 'cl_' + CLUTCH[Math.min(CLUTCH.length - 1, this.ci || 0)].id;
  },
};
