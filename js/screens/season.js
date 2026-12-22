'use strict';
// =====================================================================
//  Season end: awards & champion celebration, development, firing
// =====================================================================

function drawTrophy(x, y, s = 1) {
  const R = (a, b, w, h, c) => Gfx.rect(x + a * s, y + b * s, w * s, h * s, c);
  const G = '#ffd23f', D = '#c89a1a', H = '#fff2a8';
  R(4, 0, 24, 3, D); R(5, 3, 22, 14, G); R(7, 17, 18, 4, G); R(10, 21, 12, 3, D);
  R(13, 24, 6, 8, G); R(9, 32, 14, 3, D); R(6, 35, 20, 6, '#6b4a1a'); R(7, 36, 18, 4, '#8a6224');
  R(0, 4, 5, 2, G); R(0, 4, 2, 8, G); R(0, 11, 6, 2, G);
  R(27, 4, 5, 2, G); R(30, 4, 2, 8, G); R(26, 11, 6, 2, G);
  R(8, 5, 3, 10, H); R(13, 25, 2, 6, H);
}

Screens.awards = {
  enter() {
    const L = Game.league;
    this.t = 0;
    this.conf = [];
    this.champ = L.playoffs && L.playoffs.champion === L.user.teamId;
    if (this.champ) { Snd.fanfare(); Snd.playMusic('theme'); } else Snd.playMusic('menu');
  },
  update(dt) {
    this.t = (this.t || 0) + dt;
    if (!this.conf) this.conf = [];
    if (this.champ && Math.random() < 0.6) {
      const L = Game.league, t = L.teams[L.user.teamId];
      this.conf.push({ x: U.rand(0, Gfx.W), y: -4, vx: U.rand(-15, 15), vy: U.rand(30, 70), c: U.pick([t.pri, t.sec, '#ffd23f', '#ffffff']), r: U.rand(0, 6) });
    }
    for (const c of this.conf) { c.x += c.vx * dt; c.y += c.vy * dt; c.r += dt * 8; }
    this.conf = this.conf.filter(c => c.y < Gfx.H + 5);
  },
  draw() {
    const L = Game.league, S = Gfx.safe;
    const ut = L.teams[L.user.teamId];
    const A = L.history.awards[0];
    const ch = L.history.champions[0];
    const champT = L.teams[ch.teamId];
    Scr.bg(champT);
    Scr.header('SEASON IN REVIEW', { sub: `${L.year}-${String(L.year + 1).slice(2)}` });
    // champion banner
    const y = S.y + 26;
    Gfx.panel(S.x + 6, y, 200, 110, { title: this.champ ? 'YOU WON IT ALL!' : 'LEAGUE CHAMPIONS', titleColor: '#ffd23f' });
    const bounce = Math.round(Math.abs(Math.sin(this.t * 2.5)) * (this.champ ? 4 : 0));
    drawTrophy(S.x + 18, y + 22 - bounce, 1.5);
    const b = Sprites.badge(champT, 2);
    Gfx.ctx.drawImage(b, S.x + 76, y + 24);
    Font.draw(champT.name.toUpperCase(), S.x + 76, y + 56, '#ffffff', { scale: champT.name.length > 8 ? 1 : 2 });
    Font.draw('OVER ' + ch.runnerUp, S.x + 76, y + 74, '#8a92b8');
    if (ch.fmvp) Font.draw('FINALS MVP: ' + ch.fmvp.toUpperCase().slice(0, 20), S.x + 14, y + 94, '#ffd23f');
    // awards
    Gfx.panel(S.x + 212, y, 262, 110, { title: 'AWARDS' });
    let ay = y + 18;
    const aw = (label, a) => {
      if (!a) return;
      Font.draw(label, S.x + 220, ay, '#8a92b8');
      Font.draw(Font.fit(a.name.toUpperCase() + ' (' + a.team + ')', 170), S.x + 290, ay, a.team === ut.abbr ? '#ffd23f' : '#ffffff');
      ay += 10;
    };
    aw('MVP', A.mvp); aw('DEF POY', A.dpoy); aw('ROOKIE', A.roy); aw('6TH MAN', A.smoy); aw('MOST IMP', A.mip);
    if (A.coy) { Font.draw('COACH', S.x + 220, ay, '#8a92b8'); Font.draw(A.coy.user ? U.coachName(L.user.coach) + ' (' + A.coy.team + ')' : A.coy.team + ' HEAD COACH', S.x + 290, ay, A.coy.user ? '#ffd23f' : '#ffffff'); ay += 10; }
    const al = U.wrapText('ALL-LEAGUE: ' + A.allLeague.map(p => p.name.split(' ').slice(-1)[0].toUpperCase()).join(', '), 40);
    al.forEach((l, i) => Font.draw(l, S.x + 220, ay + 2 + i * 9, '#c8cce0'));
    // owner review
    const R = L.user.lastReview || { exp: 2, got: 0, delta: 0, bonus: 0 };
    const ry = y + 116;
    Gfx.panel(S.x + 6, ry, 468, 100, { title: 'OWNER REVIEW', titleColor: R.delta >= 0 ? '#3ddc84' : '#ff4d5e' });
    Font.draw('GOAL: ' + (L.user.expectation ? L.user.expectation.text : ''), S.x + 16, ry + 18, '#c8cce0');
    Font.draw('RESULT: ' + ut.w + '-' + ut.l + ', ' + (R.result || ''), S.x + 16, ry + 28, '#ffffff');
    Font.draw('OWNER CONFIDENCE ' + U.signed(R.delta), S.x + 16, ry + 42, R.delta >= 0 ? '#3ddc84' : '#ff4d5e');
    UI.bar(S.x + 16, ry + 52, 200, 6, L.user.owner / 100, L.user.owner >= 50 ? '#3ddc84' : L.user.owner >= 25 ? '#ffd23f' : '#ff4d5e');
    Font.draw(Math.round(L.user.owner) + '/100', S.x + 222, ry + 51, '#ffffff');
    Font.draw('SEASON BONUS: +' + R.bonus + ' CC', S.x + 16, ry + 66, '#ffd23f');
    const msg = L.user.fired ? 'THE OWNER HAS SEEN ENOUGH...' : R.champion ? 'A PARADE IS BEING PLANNED IN YOUR HONOR!' : R.got >= R.exp ? 'YOUR JOB IS SAFE. ON TO NEXT SEASON.' : 'IMPROVE NEXT YEAR OR YOU ARE GONE.';
    Font.draw(msg, S.x + 16, ry + 80, L.user.fired ? '#ff4d5e' : '#c8cce0');
    if (this.champ) drawTrophy(S.x + 420, ry + 30, 1);
    // confetti
    for (const c of this.conf) Gfx.rect(c.x, c.y, Math.sin(c.r) > 0 ? 2 : 1, 2, c.c);
    if (UI.button('aw_cont', S.x + 356, S.y + 250, 118, 15, 'CONTINUE ▶', { style: 'primary', autofocus: true })) {
      if (L.user.fired) { Game.go('fired'); return; }
      L.offStep = 'progress';
      Game.save();
      Game.go('progress');
    }
    if (UI.button('aw_bracket', S.x + 6, S.y + 250, 80, 15, 'BRACKET', {})) Game.go('bracket', { back: 'awards' });
  },
};

Screens.progress = {
  enter() {
    const L = Game.league;
    if (!L.devReport) {
      L.devReport = League.offseasonDevelop(L);
      Game.save();
    }
    Snd.playMusic('menu');
  },
  draw() {
    const L = Game.league, S = Gfx.safe;
    const ut = L.teams[L.user.teamId];
    Scr.bg(ut);
    Scr.header('OFFSEASON: PLAYER DEVELOPMENT', { sub: 'NEW SEASON ' + (L.year + 1) });
    const rep = L.devReport;
    const rows = rep.report.map(r => ({ p: L.players[r.pid], b: r.before, a: r.after })).filter(r => r.p).sort((x, y) => (y.a - y.b) - (x.a - x.b));
    const cols = [
      { label: 'PLAYER', w: 104, get: r => Players.shortName(r.p).toUpperCase() },
      { label: 'POS', w: 26, get: r => r.p.pos, color: () => '#8a92b8' },
      { label: 'AGE', w: 26, align: 'right', get: r => r.p.age },
      { label: 'OLD', w: 30, align: 'right', get: r => r.b, color: r => UI.ratingColor(r.b) },
      { label: 'NEW', w: 30, align: 'right', get: r => r.a, color: r => UI.ratingColor(r.a) },
      { label: 'CHANGE', w: 44, align: 'right', get: r => (r.a > r.b ? '↑' : r.a < r.b ? '↓' : '') + U.signed(r.a - r.b), color: r => r.a > r.b ? '#3ddc84' : r.a < r.b ? '#ff4d5e' : '#8a92b8' },
      { label: 'POT', w: 30, align: 'center', get: r => Scr.potGrade(r.p), color: () => '#b07cff' },
    ];
    Scr.table('pr_tbl', S.x + 6, S.y + 26, 300, 218, cols, rows, { rowH: 12, empty: 'NO PLAYERS' });
    Gfx.panel(S.x + 312, S.y + 26, 162, 218, { title: 'RETIREMENTS' });
    const ret = rep.retired.slice().sort((a, b) => (b.user - a.user) || (b.ovr - a.ovr)).slice(0, 18);
    ret.forEach((r, i) => {
      Font.draw(Font.fit(r.name.toUpperCase(), 110), S.x + 320, S.y + 44 + i * 10, r.user ? '#ffd23f' : '#c8cce0');
      Font.draw(String(r.age), S.x + 466, S.y + 44 + i * 10, '#8a92b8', { align: 'right' });
    });
    if (!ret.length) Font.draw('NOBODY RETIRED', S.x + 320, S.y + 44, '#8a92b8');
    if (UI.button('pr_cont', S.x + 356, S.y + 250, 118, 15, 'CONTRACTS ▶', { style: 'primary', autofocus: true })) {
      L.offStep = 'resign';
      Game.save();
      Game.go('resign');
    }
  },
};

Screens.fired = {
  enter() {
    const L = Game.league;
    if (!L.user.offers) L.user.offers = Career.jobOffers(L);
    Snd.sad();
    Snd.playMusic('menu');
  },
  draw() {
    const L = Game.league, S = Gfx.safe;
    Scr.bg(null);
    Scr.header("YOU'RE FIRED", { noTeam: true });
    const old = L.teams[L.user.teamId];
    Gfx.panel(S.x + 40, S.y + 30, 400, 60, {});
    Font.draw('THE ' + League.teamName(old).toUpperCase() + ' HAVE RELIEVED YOU OF YOUR DUTIES.', S.x + 240, S.y + 44, '#ff4d5e', { align: 'center' });
    Font.draw('BUT YOUR PHONE IS RINGING... THESE TEAMS WANT YOU:', S.x + 240, S.y + 64, '#c8cce0', { align: 'center' });
    (L.user.offers || []).forEach((tid, i) => {
      const t = L.teams[tid];
      const x = S.x + 40 + i * 136;
      if (UI.button('job_' + tid, x, S.y + 100, 128, 110, null, {
        autofocus: i === 0,
        draw: (bx, by, bw, bh, st) => {
          UI.drawButton(bx, by, bw, bh, null, st, {});
          const b = Sprites.badge(t, 2);
          Gfx.ctx.drawImage(b, bx + Math.floor((bw - b.width) / 2), by + 10);
          Font.draw(t.city.toUpperCase(), bx + bw / 2, by + 44, '#8a92b8', { align: 'center' });
          Font.draw(t.name.toUpperCase(), bx + bw / 2, by + 54, '#ffffff', { align: 'center' });
          UI.stars(bx + bw / 2 - 20, by + 68, teamStars(L, t));
          Font.draw('OVR ' + League.teamOvr(L, t), bx + bw / 2, by + 82, '#c8cce0', { align: 'center' });
          Font.draw('ACCEPT', bx + bw / 2, by + 96, '#3ddc84', { align: 'center' });
        },
      })) {
        Career.takeJob(L, tid);
        L.user.offers = null;
        L.offStep = 'progress';
        L.devReport = null;
        Game.save();
        Snd.fanfare();
        Game.go('progress');
      }
    });
    if (UI.button('job_retire', S.x + 190, S.y + 222, 100, 16, 'RETIRE', { style: 'danger' })) {
      UI.openModal({ title: 'RETIRE?', text: 'YOUR CAREER WILL END AND THE SAVE WILL BE DELETED.', buttons: [{ label: 'RETIRE', style: 'danger', action: () => { Save.deleteCareer(); Game.league = null; Game.go('title'); } }, { label: 'CANCEL' }] });
    }
  },
};
