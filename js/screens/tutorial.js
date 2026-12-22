'use strict';
// =====================================================================
//  Interactive tutorial: a practice court with guided lessons that use
//  the real game controls and engine.
// =====================================================================

const TUTORIAL = (() => {
  // spots are in the user's attack frame: u = feet from the attacked baseline, v = side offset
  const isRim = (k) => k === 'layup' || k === 'dunk';

  // four quick lessons: you only need move, SHOOT and PASS
  return [
    {
      id: 'shoot', title: 'SHOOTING', goal: 1, unit: 'MAKES', shotBonus: 0.2,
      text: (b) => [`MOVE WITH ${b.MOVE}.`, `HOLD ${b.SHOOT} TO JUMP, LET GO AT THE TOP. MAKE A SHOT!`],
      setup: (T) => T.m.practiceSetup({ off: [[19, 9]], def: [] }),
      event(T, type) {
        if (type === 'score') return 'progress';
        if (type === 'miss' || type === 'dead') return 'reset';
      },
    },
    {
      id: 'rim', title: 'DRIVING', goal: 1, unit: 'BASKETS', shotBonus: 0.15,
      text: (b) => ['RUN AT THE HOOP. WHEN YOU GET CLOSE,', `PRESS ${b.SHOOT} TO LAY IT UP OR DUNK IT.`],
      setup: (T) => T.m.practiceSetup({ off: [[32, -8]], def: [] }),
      event(T, type, d) {
        if (type === 'shot' && !isRim(d.kind)) T.note('GET CLOSER TO THE RIM FIRST!');
        if (type === 'score' && isRim(d.s.kind)) return 'progress';
        if (type === 'score' || type === 'miss' || type === 'dead') return 'reset';
      },
    },
    {
      id: 'pass', title: 'PASSING', goal: 1, unit: 'PASSES',
      text: (b) => [`PRESS ${b.PASS} TO PASS TO YOUR TEAMMATE.`, Input.touchMode ? 'YOU CAN ALSO JUST TAP THE TEAMMATE YOU WANT.' : 'AIM AT A TEAMMATE TO PICK WHO GETS IT.'],
      setup: (T) => T.m.practiceSetup({ off: [[29, 0], [22.8, 17.6]], def: [] }),
      event(T, type, d) {
        if (type === 'catch' && d.p.side === T.m.userSide) return 'progress';
        if (type === 'score' || type === 'miss' || type === 'dead') return 'reset';
      },
    },
    {
      id: 'steal', title: 'DEFENSE', goal: 1, unit: 'STEALS',
      text: (b) => ['ON DEFENSE, GET RIGHT NEXT TO THE DRIBBLER', `AND PRESS ${b.STEAL} TO STEAL IT. (${b.BLOCK} JUMPS TO BLOCK.)`],
      setup: (T) => T.m.practiceSetup({ frame: 'opp', oppBall: true, def: [[27, 2]], off: [[21, 1]], offMode: 'dribble', defMode: 'passive' }),
      event(T, type, d) {
        if (type === 'possession' && d.p.side === T.m.userSide) return 'progress';
        if (type === 'score' || type === 'miss' || type === 'dead') return 'reset';
      },
    },
  ];
})();

Screens.tutorial = {
  enter(p) {
    this.p = p || {};
    const L0 = Game.league;
    let teamId = L0 && L0.user ? L0.user.teamId : -1;
    if (teamId < 0) {
      const sum = Save.careerSummary();
      const i = sum ? TEAM_DATA.findIndex(t => (t.city + ' ' + t.name) === sum.team) : -1;
      teamId = i >= 0 ? i : 20;
    }
    this.L = League.create({ seasonGames: 12, quarterLen: 12 });
    this.L.temp = true;
    const opp = teamId === 1 ? 0 : 1;
    this.m = new Match({
      L: this.L, homeId: teamId, awayId: opp, userSide: 0, quarterLen: 12, difficulty: 0,
      settings: Game.settings, practice: { event: (t, d) => this.onEvent(t, d), shotBonus: 0 },
    });
    this.paused = false;
    this.finished = false;
    this.flash = null;
    Snd.stopMusic();
    Snd.startCrowd();
    Snd.setCrowd(0.12);
    Input.clearAll();
    Input.setTouchRoles((x, y, mouse) => (this.paused || UI.modalOpen || this.finished) ? null : HUD.touchRole(x, y, mouse));
    this.startLesson(this.p.start || 0);
    if (!this.p.start) {
      this.paused = true;
      UI.openModal({
        title: 'WELCOME TO PRACTICE', titleColor: '#ffd23f',
        text: `${TUTORIAL.length} QUICK LESSONS, ABOUT A MINUTE IN ALL. YOU ONLY NEED TO MOVE AND TWO BUTTONS: SHOOT AND PASS. PRESS ${Input.touchMode ? 'THE II BUTTON' : (Input.device === 'gamepad' ? 'START' : 'ESC')} ANY TIME TO SKIP.`,
        buttons: [{ label: "LET'S GO", style: 'primary', action: () => { this.paused = false; Input.clearAll(); } }, { label: 'NOT NOW', action: () => this.quit() }],
        wrap: 46,
      });
    }
  },
  // screen-manager leave hook
  exit() { Snd.stopCrowd(); },
  quit() { Game.go(this.p.back || 'title', this.p.backParams); },
  // device-aware button names
  get b() {
    const m = this.m;
    const names = ['SHOOT', 'PASS', 'STEAL', 'BLOCK'];
    const o = {};
    for (const n of names) o[n] = Input.touchMode ? n : m.btn(n);
    o.MOVE = Input.touchMode ? 'THE LEFT THUMB STICK' : Input.device === 'gamepad' ? 'THE LEFT STICK' : 'WASD OR THE ARROW KEYS';
    return o;
  },
  get lesson() { return TUTORIAL[this.li]; },
  startLesson(i) {
    this.li = U.clamp(i, 0, TUTORIAL.length - 1);
    this.progress = 0;
    this.done = false; this.doneT = 0;
    this.resetT = 0;
    this.noteMsg = null;
    this.setupLesson();
  },
  setupLesson() {
    const ls = this.lesson;
    this.m.practice.shotBonus = ls.shotBonus || 0;
    this.m.fx.parts.length = 0;
    ls.setup(this);
    this.resetT = 0;
  },
  addProgress() {
    if (this.done) return;
    this.progress++;
    Snd.coin();
    this.flash = { t: 0 };
    if (this.progress >= this.lesson.goal) this.complete();
  },
  complete() {
    this.done = true; this.doneT = 0;
    Snd.fanfare();
    const m = this.m;
    const hoop = MH.attackHoop(m, m.userSide);
    m.fx.confetti(hoop.x, 25, 10, [m.teams[0].t.pri, m.teams[0].t.sec, '#ffffff', '#ffd23f']);
  },
  note(text) { this.noteMsg = { text, t: 0 }; },
  onEvent(type, d) {
    if (this.done || this.finished) return;
    const ls = this.lesson;
    if (!ls.event) return;
    const r = ls.event.call(ls, this, type, d);
    if (r === 'progress') {
      this.addProgress();
      // after a made basket, set the drill up again
      if (!this.done && type === 'score') this.resetT = 1.1;
    } else if (r === 'reset' && this.resetT <= 0) {
      this.resetT = type === 'score' ? 1.1 : type === 'miss' ? 1.6 : 1.0;
    }
  },
  update(dt) {
    if (this.finished) return;
    if (UI.modalOpen) return;
    if (!this.paused && Input.stepPressed('pause')) { this.paused = true; UI.focusId = null; Input.clearAll(); return; }
    if (this.paused) return;
    const m = this.m;
    m.update(dt);
    const ls = this.lesson;
    if (ls.update && !this.done) ls.update.call(ls, this, dt);
    if (this.noteMsg) { this.noteMsg.t += dt; if (this.noteMsg.t > 2.4) this.noteMsg = null; }
    if (this.flash) { this.flash.t += dt; if (this.flash.t > 0.8) this.flash = null; }
    if (this.done) {
      this.doneT += dt;
      if (this.doneT > 1.7) {
        if (this.li + 1 >= TUTORIAL.length) this.finish();
        else this.startLesson(this.li + 1);
      }
      return;
    }
    if (this.resetT > 0) {
      this.resetT -= dt;
      if (this.resetT <= 0) this.setupLesson();
    }
    // safety: if a lesson stalls in a dead phase, reset it
    if (m.phase === 'dead' && this.resetT <= 0 && m.pt > 2) this.setupLesson();
  },
  finish() {
    this.finished = true;
    Game.settings.tutorialDone = true;
    Game.applySettings();
    Ach.unlock('grad');
    Snd.fanfare();
    UI.openModal({
      title: 'TUTORIAL COMPLETE!', titleColor: '#3ddc84',
      text: "THAT'S ALL YOU NEED! OPEN SHOTS GO IN MORE, SO MOVE THE BALL. SPRINTS AND CROSSOVERS HAPPEN ON THEIR OWN. GOOD LUCK, COACH!",
      buttons: [{ label: "LET'S PLAY", style: 'primary', action: () => this.quit() }, { label: 'PRACTICE MORE', action: () => { this.finished = false; this.startLesson(0); } }],
      wrap: 46, cancel: false,
    });
  },
  exitTutorial() { this.quit(); },
  draw(dt) {
    const m = this.m;
    m.draw();
    this.drawMarkers();
    HUD.draw(m);
    this.drawPanel();
    if (this.done) this.drawComplete();
    if (this.noteMsg) {
      const a = this.noteMsg.t > 2 ? (2.4 - this.noteMsg.t) / 0.4 : 1;
      Gfx.ctx.globalAlpha = U.clamp(a, 0, 1);
      Font.draw(this.noteMsg.text, Gfx.W / 2, Court.sy(0) - 6, '#ffd23f', { align: 'center', outline: '#05060d' });
      Gfx.ctx.globalAlpha = 1;
    }
    if (this.paused && !UI.modalOpen) this.drawPause();
  },
  drawMarkers() {
    const ls = this.lesson;
    if (!ls.markers || this.done) return;
    const m = this.m;
    for (const mk of ls.markers(this)) {
      const w = MH.toWorld(m, m.userSide, mk[0], mk[1]);
      const sx = Court.sx(w.x), sy = Court.sy(w.y);
      const pulse = Math.sin(m.time * 6) * 1.5;
      Gfx.ctx.globalAlpha = 0.35;
      Gfx.ellipse(sx, sy, 9 + pulse, 4 + pulse * 0.5, '#ffd23f');
      Gfx.ctx.globalAlpha = 1;
      Gfx.ellipseLine(sx, sy, 9 + pulse, 4 + pulse * 0.5, '#ffd23f');
      Font.draw('▼', sx, sy - 18 + Math.round(Math.sin(m.time * 5) * 2), '#ffd23f', { align: 'center', outline: '#05060d' });
    }
  },
  drawPanel() {
    const ls = this.lesson;
    const W = Gfx.W;
    const lines = ls.text(this.b);
    const pw = Math.min(W - 16, 420), ph = 14 + lines.length * 9 + 6;
    const x = Math.floor((W - pw) / 2), y = 3;
    Gfx.rect(x, y, pw, ph, '#05060d');
    Gfx.rect(x + 1, y + 1, pw - 2, ph - 2, '#111733');
    Gfx.rect(x + 1, y + 1, pw - 2, 1, '#2e3a72');
    Gfx.rect(x + 1, y + 1, 3, ph - 2, this.done ? '#3ddc84' : '#ffd23f');
    const lbl = `LESSON ${this.li + 1}/${TUTORIAL.length}`;
    Font.draw(lbl, x + 9, y + 4, '#8a92b8');
    Font.draw(ls.title, x + 9 + Font.measure(lbl) + 8, y + 4, this.done ? '#3ddc84' : '#ffd23f');
    lines.forEach((l, i) => Font.draw(l, x + 9, y + 15 + i * 9, '#ffffff'));
    // progress pips
    const goal = ls.goal;
    const px = x + pw - 10 - goal * 9;
    for (let i = 0; i < goal; i++) {
      const on = i < this.progress;
      Font.draw(on ? '●' : '○', px + i * 9, y + 4, on ? '#3ddc84' : '#4a5280');
    }
    Font.draw(ls.unit, px - 4, y + 4, '#4a5280', { align: 'right' });
    if (this.flash) {
      const k = this.flash.t / 0.8;
      Gfx.ctx.globalAlpha = 1 - k;
      Font.draw('+1', x + pw - 16, y + ph + 2 - Math.round(k * 6), '#3ddc84', { outline: '#05060d' });
      Gfx.ctx.globalAlpha = 1;
    }
  },
  drawComplete() {
    const W = Gfx.W, H = Gfx.H;
    const k = U.easeOutBack(Math.min(1, this.doneT * 4));
    const y = Math.round(H * 0.38);
    Gfx.ctx.globalAlpha = 0.75 * Math.min(1, this.doneT * 4);
    Gfx.rect(0, y - 6, W, 40, '#05060d');
    Gfx.ctx.globalAlpha = 1;
    const last = this.li + 1 >= TUTORIAL.length;
    Font.draw(['NICE!', 'GREAT!', 'PERFECT!', 'SWEET!', 'YOU GOT IT!'][this.li % 5], W / 2, y - Math.round((1 - k) * 10), '#3ddc84', { align: 'center', scale: 3, outline: '#05060d' });
    Font.draw(last ? 'ALL LESSONS COMPLETE' : 'NEXT: ' + TUTORIAL[this.li + 1].title, W / 2, y + 25, '#ffffff', { align: 'center' });
  },
  drawPause() {
    const W = Gfx.W, H = Gfx.H;
    Gfx.ctx.globalAlpha = 0.7; Gfx.rect(0, 0, W, H, '#03040a'); Gfx.ctx.globalAlpha = 1;
    const pw = 190, ph = 150, x = Math.floor((W - pw) / 2), y = Math.floor((H - ph) / 2);
    Gfx.panel(x, y, pw, ph, { title: 'PRACTICE MENU' });
    const items = [['resume', 'RESUME', 'primary'], ['restart', 'RESTART LESSON'], ['skip', 'SKIP LESSON'], ['prev', 'PREVIOUS LESSON'], ['controls', 'CONTROLS'], ['exit', 'EXIT TUTORIAL', 'danger']];
    items.forEach(([id, label, style], i) => {
      if (UI.button('tut_' + id, x + 12, y + 18 + i * 21, pw - 24, 16, label, { style: style || 'normal', autofocus: i === 0, disabled: id === 'prev' && this.li === 0 })) this.menu(id);
    });
    if (this.showControls) {
      drawControlsHelp(Gfx.safe.x + 30, Gfx.safe.y + 20, 420, 220);
      if (UI.button('tut_ctl_back', Gfx.safe.x + 200, Gfx.safe.y + 246, 80, 16, 'BACK', { style: 'primary' }) || UI.back()) this.showControls = false;
      return;
    }
    if (UI.back() || Input.pressed('pause')) { this.paused = false; Input.clearAll(); }
  },
  menu(id) {
    if (id === 'resume') { this.paused = false; Input.clearAll(); }
    else if (id === 'restart') { this.startLesson(this.li); this.paused = false; Input.clearAll(); }
    else if (id === 'skip') {
      this.paused = false; Input.clearAll();
      if (this.li + 1 >= TUTORIAL.length) this.finish(); else this.startLesson(this.li + 1);
    } else if (id === 'prev') { this.startLesson(this.li - 1); this.paused = false; Input.clearAll(); }
    else if (id === 'controls') this.showControls = true;
    else if (id === 'exit') this.exitTutorial();
  },
};
