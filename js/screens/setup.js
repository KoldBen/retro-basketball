'use strict';
// =====================================================================
//  New career wizard + quick game setup
// =====================================================================

const SEASON_OPTS = [12, 20, 29, 41, 58, 82];
const QUARTER_OPTS = [1, 2, 3, 4, 5, 6, 8, 10, 12];
const PLAYOFF_OPTS = [8, 16];
const SERIES_OPTS = [1, 3, 5, 7];
const DIFF_DESC = [
  'BIG SHOT WINDOWS. FORGIVING DEFENSE. GREAT FOR LEARNING.',
  'BALANCED. THE WAY THE GAME WAS MEANT TO BE PLAYED.',
  'SMARTER AI, TIGHTER TIMING, TOUGHER OWNERS.',
  'FOR LEGENDS ONLY. EVERY POSSESSION IS A FIGHT.',
];

function teamStars(L, t) {
  const o = League.teamOvr(L, t);
  return U.clamp(Math.round((o - 66) / 3.2 * 2) / 2, 0.5, 5);
}

function cycle(arr, v, d) {
  let i = arr.indexOf(v);
  if (i < 0) i = 0;
  return arr[(i + d + arr.length) % arr.length];
}

function optionRow(id, x, y, w, label, valueText, onChange, sub) {
  Font.draw(label, x, y + 4, UI.C.dim);
  const vx = x + w - 120;
  if (UI.button(id + '_l', vx, y, 16, 14, '◀', { sound: Snd.move })) onChange(-1);
  Gfx.rect(vx + 18, y, 84, 14, '#0d1126');
  Font.draw(valueText, vx + 60, y + 4, '#ffffff', { align: 'center' });
  if (UI.button(id + '_r', vx + 104, y, 16, 14, '▶', { sound: Snd.move })) onChange(1);
  if (sub) Font.draw(sub, x, y + 15, '#4a5280');
}

function teamGrid(L, x, y, sel, onPick, idPrefix = 'tg') {
  // 5 columns x 6 rows (east rows 0-2, west rows 3-5)
  const cw = 56, ch = 22;
  const east = L.teams.filter(t => t.conf === 'E'), west = L.teams.filter(t => t.conf === 'W');
  Font.draw('EAST', x, y, '#8a92b8');
  Font.draw('WEST', x, y + 3 * ch + 12, '#8a92b8');
  const draw = (list, oy) => list.forEach((t, i) => {
    const cx = x + (i % 5) * cw, cy = oy + Math.floor(i / 5) * ch;
    const st = UI.hit(idPrefix + t.id, cx, cy, cw - 3, ch - 3);
    const on = sel === t.id;
    Gfx.rect(cx, cy, cw - 3, ch - 3, on ? U.shade(t.pri, 0.1) : '#121733');
    if (st.hover || st.focus || on) Gfx.frame(cx - 1, cy - 1, cw - 1, ch - 1, on ? '#ffd23f' : '#ffb000');
    const b = Sprites.badge(t, 1);
    Gfx.ctx.drawImage(b, cx + Math.floor((cw - 3 - b.width) / 2), cy + 2);
    if (st.clicked) { Snd.click(); onPick(t.id); }
  });
  draw(east, y + 9);
  draw(west, y + 3 * ch + 21);
}

function teamDetail(L, t, x, y, w, h) {
  Gfx.panel(x, y, w, h, {});
  const b = Sprites.badge(t, 2);
  Gfx.ctx.drawImage(b, x + Math.floor((w - b.width) / 2), y + 8);
  Font.draw(t.city.toUpperCase(), x + w / 2, y + 40, '#8a92b8', { align: 'center' });
  Font.draw(t.name.toUpperCase(), x + w / 2, y + 50, '#ffffff', { align: 'center', scale: t.name.length > 9 ? 1 : 2 });
  const st = teamStars(L, t);
  UI.stars(x + Math.floor((w - 40) / 2), y + 68, st);
  const ovrs = L.teams.map(x2 => ({ id: x2.id, o: League.teamOvr(L, x2) })).sort((a, c) => c.o - a.o);
  const rank = ovrs.findIndex(o => o.id === t.id) + 1;
  let ty = y + 82;
  const line = (k, v, c = '#ffffff') => { Font.draw(k, x + 8, ty, '#8a92b8'); Font.draw(v, x + w - 8, ty, c, { align: 'right' }); ty += 10; };
  line('TEAM RANK', '#' + rank + ' OF 30', rank <= 6 ? '#3ddc84' : rank >= 24 ? '#ff4d5e' : '#ffffff');
  line('CONFERENCE', t.conf === 'E' ? 'EAST' : 'WEST');
  line('MARKET', ['SMALL', 'MEDIUM', 'BIG'][t.market - 1]);
  const ps = League.roster(L, t).slice().sort((a, c) => c.ovr - a.ovr);
  const star = ps[0];
  line('STAR', Players.shortName(star).toUpperCase() + ' ' + star.ovr, UI.ratingColor(star.ovr));
  const young = ps.filter(p => p.age <= 23).sort((a, c) => c.pot - a.pot)[0];
  if (young) line('PROSPECT', Players.shortName(young).toUpperCase() + ' ' + Scr.potGrade(young), '#b07cff');
  line('PAYROLL', U.money(League.payroll(L, t)));
  const exp = rank <= 4 ? 'TITLE OR BUST' : rank <= 10 ? 'DEEP PLAYOFF RUN' : rank <= 17 ? 'MAKE PLAYOFFS' : rank <= 23 ? 'COMPETE' : 'REBUILD';
  ty += 2;
  Font.draw('OWNER EXPECTS:', x + 8, ty, '#8a92b8'); ty += 10;
  Font.draw(exp, x + 8, ty, '#ffd23f');
}

Screens.setup = {
  enter() {
    this.step = 0;
    this.o = { difficulty: 1, seasonGames: 20, quarterLen: 2, playoffTeams: 16, seriesLen: 3 };
    this.coach = 'COACH ' + U.pick(LAST_NAMES).toUpperCase();
    this.L = null;
    this.sel = 20;
    Snd.playMusic('menu');
  },
  makeLeague() {
    this.L = League.create({
      seasonGames: this.o.seasonGames, quarterLen: this.o.quarterLen, difficulty: this.o.difficulty,
      playoffTeams: this.o.playoffTeams / 2, seriesLen: this.o.seriesLen, year: 2026,
    });
  },
  draw(dt) {
    const S = Gfx.safe;
    Scr.bg(this.L ? this.L.teams[this.sel] : null);
    const titles = ['SELECT DIFFICULTY', 'SEASON SETTINGS', 'CHOOSE YOUR TEAM', 'YOUR COACH'];
    Scr.header('NEW CAREER', { noTeam: true, noCC: true, sub: (this.step + 1) + '/4  ' + titles[this.step] });
    const x = S.x + 10, y = S.y + 30;
    if (this.step === 0) this.drawDifficulty(x, y);
    else if (this.step === 1) this.drawOptions(x, y);
    else if (this.step === 2) this.drawTeams(x, y);
    else this.drawCoach(x, y);
    if (Scr.backButton(this.step === 0 ? 'MENU' : 'BACK')) {
      if (this.step === 0) Game.go('title');
      else this.step--;
    }
  },
  drawDifficulty(x, y) {
    const S = Gfx.safe;
    for (let i = 0; i < 4; i++) {
      const by = y + 6 + i * 50;
      const on = this.o.difficulty === i;
      if (UI.button('d' + i, S.x + 60, by, 360, 42, null, {
        autofocus: i === this.o.difficulty,
        draw: (bx, byy, bw, bh, st) => {
          UI.drawButton(bx, byy, bw, bh, null, st, { selected: on });
          Font.draw(DIFF[i].name, bx + 12, byy + 8, on ? '#ffd23f' : '#ffffff', { scale: 2 });
          UI.stars(bx + bw - 50, byy + 9, i + 1.5 > 5 ? 5 : [1, 2.5, 3.5, 5][i]);
          Font.draw(DIFF_DESC[i], bx + 12, byy + 27, '#8a92b8');
        },
      })) { this.o.difficulty = i; this.step = 1; }
    }
  },
  drawOptions(x, y) {
    const S = Gfx.safe;
    const px = S.x + 70, pw = 340;
    Gfx.panel(px - 10, y, pw + 20, 168, { title: 'LEAGUE FORMAT' });
    let ry = y + 22;
    const o = this.o;
    optionRow('sg', px, ry, pw, 'SEASON LENGTH', o.seasonGames + ' GAMES', d => { o.seasonGames = cycle(SEASON_OPTS, o.seasonGames, d); }, o.seasonGames <= 20 ? 'QUICK SEASONS' : o.seasonGames >= 58 ? 'A LONG GRIND' : 'FULL EXPERIENCE');
    ry += 30;
    optionRow('ql', px, ry, pw, 'QUARTER LENGTH', o.quarterLen + ' MIN', d => { o.quarterLen = cycle(QUARTER_OPTS, o.quarterLen, d); }, 'ABOUT ' + Math.round(o.quarterLen * 4 * 1.25 + 1.5) + ' REAL MINUTES PER GAME');
    ry += 30;
    optionRow('pt', px, ry, pw, 'PLAYOFF TEAMS', o.playoffTeams + ' TEAMS', d => { o.playoffTeams = cycle(PLAYOFF_OPTS, o.playoffTeams, d); }, (o.playoffTeams / 2) + ' PER CONFERENCE');
    ry += 30;
    optionRow('sl', px, ry, pw, 'PLAYOFF SERIES', o.seriesLen === 1 ? 'SINGLE GAME' : 'BEST OF ' + o.seriesLen, d => { o.seriesLen = cycle(SERIES_OPTS, o.seriesLen, d); }, o.seriesLen > 1 ? 'FINALS ARE LONGER' : 'WIN OR GO HOME');
    ry += 34;
    if (UI.button('opt_next', S.x + 190, y + 178, 100, 18, 'NEXT ▶', { style: 'primary', autofocus: true })) {
      this.makeLeague();
      this.step = 2;
    }
  },
  drawTeams(x, y) {
    const S = Gfx.safe;
    const L = this.L;
    teamGrid(L, S.x + 10, y, this.sel, (id) => { this.sel = id; });
    teamDetail(L, L.teams[this.sel], S.x + 296, y, 178, 196);
    if (UI.button('team_next', S.x + 410, S.y + 250, 64, 15, 'SELECT ▶', { style: 'primary' })) this.step = 3;
    if (UI.button('team_rand', S.x + 330, S.y + 250, 74, 15, 'RANDOM', {})) this.sel = U.randi(0, 29);
  },
  drawCoach(x, y) {
    const S = Gfx.safe;
    const L = this.L, t = L.teams[this.sel];
    Gfx.panel(S.x + 80, y, 320, 190, { title: 'SIGN YOUR CONTRACT' });
    Gfx.ctx.drawImage(Sprites.coachIcon(t.pri), S.x + 96, y + 22, 48, 48);
    Font.draw('HEAD COACH', S.x + 156, y + 24, '#8a92b8');
    this.coach = UI.textField('coachname', S.x + 156, y + 34, 228, 16, this.coach, 18) || this.coach;
    Font.draw(Input.touchMode ? 'TAP THE NAME TO EDIT' : 'CLICK THE NAME TO EDIT', S.x + 156, y + 54, '#4a5280');
    const b = Sprites.badge(t, 2);
    Gfx.ctx.drawImage(b, S.x + 96, y + 80);
    Font.draw(League.teamName(t).toUpperCase(), S.x + 156, y + 84, '#ffffff');
    Font.draw(DIFF[this.o.difficulty].name + '  ·  ' + this.o.seasonGames + ' GAMES  ·  ' + this.o.quarterLen + ' MIN QTRS', S.x + 156, y + 96, '#8a92b8');
    Font.draw('PLAYOFFS: ' + this.o.playoffTeams + ' TEAMS, ' + (this.o.seriesLen === 1 ? 'SINGLE GAME' : 'BEST OF ' + this.o.seriesLen), S.x + 156, y + 106, '#8a92b8');
    const lines = U.wrapText('BUILD A DYNASTY. PLAY EVERY GAME ON THE COURT, MANAGE THE ROSTER, KEEP THE OWNER HAPPY AND HANG BANNERS IN THE RAFTERS.', 48);
    lines.forEach((l, i) => Font.draw(l, S.x + 96, y + 126 + i * 9, '#c8cce0'));
    if (UI.button('start_career', S.x + 170, y + 164, 140, 18, 'START CAREER', { style: 'primary', autofocus: true })) this.start();
  },
  start() {
    UI.stopEditing();
    const L = this.L;
    const name = (this.coach || 'COACH').trim().toUpperCase() || 'COACH';
    Career.init(L, { teamId: this.sel, coach: name });
    for (const t of L.teams) t.tierStart = League.estimateTier(L, t);
    Game.league = L;
    Game.save();
    Snd.fanfare();
    Game.go('hub', { welcome: true });
  },
};

// ---------------------------------------------------------------
//  Quick game
// ---------------------------------------------------------------
Screens.quickgame = {
  enter() {
    if (!this.L) { this.L = League.create({ seasonGames: 12, quarterLen: 3 }); this.L.temp = true; }
    if (this.home == null) { this.home = 20; this.away = 1; }
    this.side = this.side == null ? 0 : this.side;
    this.diff = this.diff == null ? 1 : this.diff;
    this.q = this.q || 2;
    this.picking = null;
    Snd.playMusic('menu');
  },
  draw() {
    const S = Gfx.safe, L = this.L;
    Scr.bg(L.teams[this.side === 0 ? this.home : this.away]);
    Scr.header('QUICK GAME', { noTeam: true, noCC: true, sub: 'EXHIBITION' });
    if (this.picking != null) {
      Font.draw('SELECT ' + (this.picking === 0 ? 'HOME' : 'AWAY') + ' TEAM', S.x + 10, S.y + 26, '#ffd23f');
      teamGrid(L, S.x + 10, S.y + 38, this.picking === 0 ? this.home : this.away, (id) => {
        if (this.picking === 0) this.home = id; else this.away = id;
        if (this.home === this.away) { if (this.picking === 0) this.away = (id + 1) % 30; else this.home = (id + 1) % 30; }
        this.picking = null;
      }, 'qg');
      teamDetail(L, L.teams[this.picking === 0 ? this.home : this.away], S.x + 296, S.y + 30, 178, 196);
      if (Scr.backButton('BACK')) this.picking = null;
      return;
    }
    const y = S.y + 32;
    const cardW = 170;
    for (const side of [1, 0]) {
      const tid = side === 0 ? this.home : this.away;
      const t = L.teams[tid];
      const cx = side === 1 ? S.x + 40 : S.x + 270;
      Gfx.panel(cx, y, cardW, 120, { title: side === 0 ? 'HOME' : 'AWAY', titleColor: this.side === side ? '#ffd23f' : '#8a92b8' });
      const b = Sprites.badge(t, 2);
      Gfx.ctx.drawImage(b, cx + Math.floor((cardW - b.width) / 2), y + 20);
      Font.draw(League.teamName(t).toUpperCase(), cx + cardW / 2, y + 54, '#ffffff', { align: 'center' });
      UI.stars(cx + cardW / 2 - 20, y + 66, teamStars(L, t));
      if (UI.button('qg_prev' + side, cx + 8, y + 80, 20, 14, '◀')) this.cycleTeam(side, -1);
      if (UI.button('qg_pick' + side, cx + 32, y + 80, cardW - 64, 14, 'CHOOSE')) this.picking = side;
      if (UI.button('qg_next' + side, cx + cardW - 28, y + 80, 20, 14, '▶')) this.cycleTeam(side, 1);
      if (UI.button('qg_ctrl' + side, cx + 30, y + 99, cardW - 60, 14, this.side === side ? '★ YOU ★' : 'PLAY AS', { style: this.side === side ? 'good' : 'ghost' })) this.side = side;
    }
    Font.draw('VS', S.x + 240, y + 54, '#ffd23f', { align: 'center', scale: 2 });
    const oy = y + 132;
    optionRow('qd', S.x + 110, oy, 260, 'DIFFICULTY', DIFF[this.diff].name, d => { this.diff = (this.diff + d + 4) % 4; });
    optionRow('qq', S.x + 110, oy + 22, 260, 'QUARTER LENGTH', this.q + ' MIN', d => { this.q = cycle(QUARTER_OPTS, this.q, d); });
    if (UI.button('qg_play', S.x + 180, S.y + 222, 120, 20, 'TIP OFF ▶', { style: 'primary', autofocus: true })) {
      Game.go('match', { L, homeId: this.home, awayId: this.away, userSide: this.side, quarterLen: this.q, difficulty: this.diff, quick: true });
    }
    if (Scr.backButton('MENU')) Game.go('title');
  },
  cycleTeam(side, d) {
    if (side === 0) { do { this.home = (this.home + d + 30) % 30; } while (this.home === this.away); }
    else { do { this.away = (this.away + d + 30) % 30; } while (this.home === this.away); }
  },
};
