'use strict';
// =====================================================================
//  Title screen with live AI demo game in the background
// =====================================================================

Screens.title = {
  enter() {
    this.t = 0;
    this.summary = Save.careerSummary();
    this.featured = false;
    if (!this.demoL) { this.demoL = League.create({ seasonGames: 12, quarterLen: 12 }); this.demoL.temp = true; }
    this.newDemo();
    Snd.playMusic('theme');
    Snd.stopCrowd();
  },
  newDemo() {
    const ids = U.shuffle(U.range(30));
    // feature the player's own franchise when a career exists
    if (this.summary && !this.featured) {
      const t = this.demoL.teams.find(x => (x.city + ' ' + x.name) === this.summary.team);
      if (t) { ids.splice(ids.indexOf(t.id), 1); ids.unshift(t.id); this.featured = true; }
    }
    this.demo = new Match({ L: this.demoL, homeId: ids[0], awayId: ids[1], userSide: -1, demo: true, quarterLen: 12, difficulty: 2, settings: Game.settings });
    this.demoT = 0;
  },
  update(dt) {
    this.t += dt;
    if (this.demo) {
      this.demo.update(dt);
      this.demoT += dt;
      if (this.demo.phase === 'final' || this.demoT > 100) this.newDemo();
    }
  },
  draw(dt) {
    const W = Gfx.W, H = Gfx.H, S = Gfx.safe;
    const ctx = Gfx.ctx;
    this.demo.draw();
    ctx.globalAlpha = 0.62;
    Gfx.rect(0, 0, W, H, '#060814');
    ctx.globalAlpha = 1;
    // vignette bars
    Gfx.rect(0, 0, W, 4, '#000'); Gfx.rect(0, H - 4, W, 4, '#000');

    // ---- logo ----
    const cx = Math.floor(W / 2);
    const ly = S.y + 22;
    const bounce = Math.abs(Math.sin(this.t * 3.2)) * 10;
    // extruded RETRO
    for (let i = 4; i >= 1; i--) Font.draw('RETRO', cx, ly + i, i === 1 ? '#7a2e00' : '#3a1600', { scale: 4, align: 'center' });
    Font.draw('RETRO', cx, ly, '#ff8a1a', { scale: 4, align: 'center', outline: '#1a0800' });
    // shine sweep
    const sw = (this.t * 80) % 260 - 60;
    ctx.save();
    ctx.beginPath(); ctx.rect(cx - 58 + sw, ly, 8, 28); ctx.clip();
    Font.draw('RETRO', cx, ly, '#ffd9a0', { scale: 4, align: 'center' });
    ctx.restore();
    for (let i = 3; i >= 1; i--) Font.draw('BASKETBALL', cx, ly + 34 + i, '#1b2347', { scale: 3, align: 'center' });
    Font.draw('BASKETBALL', cx, ly + 34, '#ffffff', { scale: 3, align: 'center', outline: '#05060d' });
    // bouncing ball
    const ball = Sprites.bigBall();
    const bx = cx + 70, by = Math.round(ly - 1 - bounce);
    ctx.globalAlpha = 0.4; Gfx.ellipse(bx + 7.5, ly + 25, 7 - bounce * 0.3, 2, '#000'); ctx.globalAlpha = 1;
    ctx.drawImage(ball, bx, by);

    // ---- menu ----
    const L = Game.league;
    const items = [];
    if (this.summary) items.push(['continue', 'CONTINUE CAREER', 'primary']);
    items.push(['new', 'NEW CAREER', this.summary ? 'normal' : 'primary']);
    items.push(['quick', 'QUICK GAME', 'normal']);
    items.push(['modes', null, 'normal']);
    items.push(['tutorial', Game.settings.tutorialDone ? 'TUTORIAL' : 'TUTORIAL  ★ NEW', 'normal']);
    const bw = 150, bh = 17;
    let y = S.y + 104;
    for (const [id, label, style] of items) {
      if (id === 'modes') {
        // two quick modes share a row
        const hw = (bw - 4) / 2;
        if (UI.button('t_contest', cx - bw / 2, y, hw, bh, '3PT CONTEST', { style })) this.choose('contest');
        if (UI.button('t_clutch', cx - bw / 2 + hw + 4, y, hw, bh, 'CLUTCH TIME', { style })) this.choose('clutch');
      } else if (UI.button('t_' + id, cx - bw / 2, y, bw, bh, label, { style, autofocus: id === items[0][0] })) this.choose(id);
      y += bh + 4;
      if (id === 'continue' && this.summary) {
        const s = this.summary;
        Font.draw(`${s.team.toUpperCase()}  ${s.season}-${String(s.season + 1).slice(2)}  (${s.w}-${s.l})`, cx, y - 4, '#aab2d8', { align: 'center', outline: '#05060d' });
        y += 6;
      }
    }
    // secondary row
    const small = [['help', 'HOW TO PLAY'], ['trophies', 'TROPHIES ' + Ach.count() + '/' + Ach.LIST.length], ['settings', 'SETTINGS']];
    const sbw = 104, gap = 6, rowX = cx - (sbw * 3 + gap * 2) / 2;
    small.forEach(([id, label], i) => {
      if (UI.button('t_' + id, rowX + i * (sbw + gap), y + 4, sbw, 15, label, { style: 'ghost' })) this.choose(id);
    });
    void L;
    // footer
    ctx.globalAlpha = 0.75; Gfx.rect(0, S.y + 255, W, 13, '#05060d'); ctx.globalAlpha = 1;
    Font.draw('A FAN-MADE RETRO HOOPS GAME  ·  NBA CITIES & COLORS  ·  FICTIONAL PLAYERS', cx, S.y + 258, '#5a6290', { align: 'center' });
    const blink = Math.floor(this.t * 1.5) % 2 === 0;
    if (blink && !Snd.ready) Font.draw(Input.touchMode ? 'TAP ANYWHERE FOR SOUND' : 'CLICK OR PRESS ANY KEY FOR SOUND', cx, S.y + 244, '#aab2d8', { align: 'center', outline: '#05060d' });
  },
  choose(id) {
    switch (id) {
      case 'continue': {
        const L = Save.loadCareer();
        if (!L) { UI.toast('SAVE COULD NOT BE LOADED', UI.C.bad); return; }
        Game.league = L;
        League.syncIds(L);
        Game.goHome();
        break;
      }
      case 'new':
        if (this.summary) {
          UI.openModal({
            title: 'START OVER?', text: 'STARTING A NEW CAREER WILL ERASE YOUR CURRENT SAVE.',
            buttons: [{ label: 'ERASE', style: 'danger', action: () => Game.go('setup') }, { label: 'CANCEL' }],
          });
        } else Game.go('setup');
        break;
      case 'quick': Game.go('quickgame'); break;
      case 'contest': Game.go('contest', { mode: 'solo', back: 'title' }); break;
      case 'clutch': Game.go('clutch', { back: 'title' }); break;
      case 'tutorial': Game.go('tutorial', { back: 'title' }); break;
      case 'help': Game.go('help', { from: 'title' }); break;
      case 'trophies': Game.go('achievements', { back: 'title' }); break;
      case 'settings': Game.go('settings', { from: 'title' }); break;
    }
  },
};
