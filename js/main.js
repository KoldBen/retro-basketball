'use strict';
// =====================================================================
//  Boot + main loop + screen manager
// =====================================================================

const Game = {
  settings: null,
  league: null,
  screen: null,
  screenName: '',
  params: null,
  fade: { a: 0, dir: 0, next: null, params: null },
  time: 0,
  fps: 60,

  go(name, params) {
    if (!Screens[name]) { console.error('No screen', name); return; }
    if (this.fade.dir === 1) { this.fade.next = name; this.fade.params = params; return; }
    if (!this.screen) { this.switchTo(name, params); return; }
    this.fade.dir = 1; this.fade.next = name; this.fade.params = params;
  },
  switchTo(name, params) {
    if (this.screen && this.screen.exit) this.screen.exit();
    UI.closeModal();
    UI.stopEditing();
    UI.focusId = null;
    Input.setTouchRoles(null);
    this.screenName = name;
    this.params = params || {};
    this.screen = Screens[name];
    if (this.screen.enter) this.screen.enter(this.params);
  },
  save() {
    if (this.league && !this.league.temp) {
      const ok = Save.saveCareer(this.league);
      // browser storage full or blocked: say so (at most every 20s) instead of failing quietly
      if (!ok && Date.now() - (this.saveWarnT || 0) > 20000) {
        this.saveWarnT = Date.now();
        UI.toast('COULD NOT SAVE! USE BACKUP SAVE IN SETTINGS', '#ff4d5e');
      }
      return ok;
    }
    return false;
  },
  applySettings() {
    Snd.setVolumes(this.settings.sfx, this.settings.music);
    Save.saveSettings(this.settings);
  },
  // the hub (or offseason step) screen for the current career state
  home() {
    const L = this.league;
    if (!L) return 'title';
    if (L.user.fired) return 'fired';
    if (L.phase === 'offseason') {
      return { awards: 'awards', progress: 'progress', resign: 'resign', draft: 'draft', fa: 'freeagents' }[L.offStep] || 'hub';
    }
    return 'hub';
  },
  goHome() { this.go(this.home()); },
};

(function boot() {
  const STEP = 1 / 60;
  Gfx.init();
  Input.init();
  Font.build();
  Game.settings = Save.loadSettings();
  Snd.setVolumes(Game.settings.sfx, Game.settings.music);
  // menu music turns into the playoff loop while your career is in the playoffs
  Snd.resolve = (n) => (n === 'menu' && Game.league && !Game.league.temp && Game.league.phase === 'playoffs' ? 'playoffs' : n);
  const loading = document.getElementById('loading');
  if (loading) loading.remove();

  let last = performance.now(), acc = 0, fpsAcc = 0, fpsN = 0;
  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    if (dt < 0) dt = 0;
    acc += dt;
    Game.time += dt;
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 1) { Game.fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
    try {
      Input.beginFrame();
      UI.begin(dt);
      let steps = 0;
      while (acc >= STEP && steps < 5) {
        Input.beginStep();
        if (Game.screen && Game.screen.update) Game.screen.update(STEP);
        acc -= STEP; steps++;
      }
      if (steps >= 5) acc = 0;
      Game.dt = dt;
      const ctx = Gfx.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      if (Game.screen && Game.screen.draw) Game.screen.draw(dt);
      UI.drawModal(dt);
      UI.drawToasts(dt);
      UI.end();
      // fade transitions
      const f = Game.fade;
      if (f.dir !== 0) {
        f.a += dt * 7 * f.dir;
        if (f.dir === 1 && f.a >= 1) { f.a = 1; Game.switchTo(f.next, f.params); f.dir = -1; }
        else if (f.dir === -1 && f.a <= 0) { f.a = 0; f.dir = 0; }
      }
      if (f.a > 0) { ctx.globalAlpha = f.a; Gfx.rect(0, 0, Gfx.W, Gfx.H, '#000'); ctx.globalAlpha = 1; }
      if (Gfx.G.ch > Gfx.G.cw * 1.15 && Input.touchMode) {
        Gfx.rect(0, 0, Gfx.W, Gfx.H, '#05060d');
        Font.draw('ROTATE YOUR DEVICE', Gfx.W / 2, Gfx.H / 2 - 12, '#ffd23f', { align: 'center', scale: 2 });
        Font.draw('RETRO BASKETBALL PLAYS IN LANDSCAPE', Gfx.W / 2, Gfx.H / 2 + 10, '#8a92b8', { align: 'center' });
      }
      Gfx.present();
      if (Game.settings.scanlines) Gfx.scanlines(0.16);
    } catch (err) {
      console.error(err);
      showError(err);
    }
    requestAnimationFrame(frame);
  }

  let errShown = 0;
  function showError(err) {
    if (Date.now() - errShown < 3000) return;
    errShown = Date.now();
    try { UI.toast('ERROR: ' + String(err && err.message || err).toUpperCase().slice(0, 40), '#ff4d5e'); } catch (e) { /* ignore */ }
  }

  window.addEventListener('beforeunload', () => { if (Game.league && Game.screenName !== 'match') Game.save(); });
  // developer test hooks: ?test=quick | ?test=watch&speed=4&q=3
  const qs = new URLSearchParams(location.search);
  const test = qs.get('test');
  Game.debugSpeed = Math.max(1, Math.min(16, +(qs.get('speed') || 1)));
  if (test === 'quick' || test === 'watch') {
    const q = +(qs.get('q') || 3);
    const L = League.create({ seasonGames: 12, quarterLen: q });
    L.temp = true;
    const h = qs.get('h') != null ? +qs.get('h') : 20, a = qs.get('a') != null ? +qs.get('a') : 1;
    Game.go('match', { L, homeId: h, awayId: a, userSide: test === 'watch' ? -1 : 0, quarterLen: q, difficulty: +(qs.get('d') || 1), quick: true });
  } else if (test === 'sprites') {
    Game.go('spritetest');
  } else Game.go('title');
  requestAnimationFrame(frame);
})();
