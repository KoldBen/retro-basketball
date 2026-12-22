'use strict';
// =====================================================================
//  Game flow: pregame -> match -> postgame -> press conference
// =====================================================================

// box score table for one team. box: {pid: stats}
function drawBoxTable(id, x, y, w, h, L, team, box, starters) {
  const ids = team.lineup.filter(pid => box[pid]);
  const rows = ids.map(pid => ({ p: L.players[pid], b: box[pid] })).filter(r => r.p);
  rows.sort((a, c) => (c.b.min > 0) - (a.b.min > 0) || (starters && starters.includes(c.p.id)) - (starters && starters.includes(a.p.id)) || c.b.min - a.b.min);
  const sum = { min: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0 };
  for (const r of rows) { const b = r.b; sum.pts += b.pts; sum.reb += b.oreb + b.dreb; sum.ast += b.ast; sum.stl += b.stl; sum.blk += b.blk; sum.tov += b.tov; sum.fgm += b.fgm; sum.fga += b.fga; sum.tpm += b.tpm; sum.tpa += b.tpa; sum.ftm += b.ftm; sum.fta += b.fta; }
  const cols = [
    { label: 'PLAYER', w: 84, get: r => r.p ? (r.p.first[0] + '. ' + r.p.last).toUpperCase() : '', color: r => r.b.min > 0 ? '#ffffff' : '#4a5280' },
    { label: 'MIN', w: 24, align: 'right', get: r => r.b.min > 0 ? Math.round(r.b.min) : 'DNP' },
    { label: 'PTS', w: 24, align: 'right', get: r => r.b.pts, color: r => r.b.pts >= 15 ? '#ffd23f' : '#ffffff' },
    { label: 'REB', w: 24, align: 'right', get: r => r.b.oreb + r.b.dreb },
    { label: 'AST', w: 24, align: 'right', get: r => r.b.ast },
    { label: 'STL', w: 22, align: 'right', get: r => r.b.stl },
    { label: 'BLK', w: 22, align: 'right', get: r => r.b.blk },
    { label: 'TO', w: 18, align: 'right', get: r => r.b.tov },
    { label: 'FG', w: 34, align: 'right', get: r => r.b.fgm + '-' + r.b.fga },
    { label: '3P', w: 34, align: 'right', get: r => r.b.tpm + '-' + r.b.tpa },
    { label: 'FT', w: 34, align: 'right', get: r => r.b.ftm + '-' + r.b.fta },
    { label: '+/-', w: 26, align: 'right', get: r => U.signed(Math.round(r.b.pm || 0)), color: r => (r.b.pm || 0) > 0 ? '#3ddc84' : (r.b.pm || 0) < 0 ? '#ff4d5e' : '#8a92b8' },
  ];
  const clicked = Scr.table(id, x, y, w, h - 11, cols, rows, { rowH: 10 });
  // totals
  const ty = y + h - 10;
  Gfx.rect(x, ty, w - 4, 10, '#1b2246');
  Font.draw('TOTALS', x + 3, ty + 2, '#ffd23f');
  const tot = [sum.pts, sum.reb, sum.ast, sum.stl, sum.blk, sum.tov, sum.fgm + '-' + sum.fga, sum.tpm + '-' + sum.tpa, sum.ftm + '-' + sum.fta];
  let cx = x + 3 + 84 + 24;
  const ws = [24, 24, 24, 22, 22, 18, 34, 34, 34];
  tot.forEach((v, i) => { Font.draw(String(v), cx + ws[i] - 2, ty + 2, '#ffffff', { align: 'right' }); cx += ws[i]; });
  if (clicked >= 0 && rows[clicked]) return rows[clicked].p;
  return null;
}

function lineScore(x, y, res, L) {
  const hq = res.home.q || [], aq = res.away.q || [];
  const n = Math.max(4, hq.length, aq.length);
  const cw = 18;
  Font.draw('TEAM', x, y, '#8a92b8');
  for (let i = 0; i < n; i++) Font.draw(i < 4 ? String(i + 1) : 'OT', x + 34 + i * cw, y, '#8a92b8', { align: 'center' });
  Font.draw('T', x + 34 + n * cw, y, '#ffd23f', { align: 'center' });
  [[res.away, aq], [res.home, hq]].forEach(([side, q], r) => {
    const t = L.teams[side.id];
    const yy = y + 10 + r * 10;
    Font.draw(t.abbr, x, yy, Scr.teamColorText(t));
    for (let i = 0; i < n; i++) Font.draw(q[i] != null ? String(q[i]) : (res.simmed ? '-' : '0'), x + 34 + i * cw, yy, '#ffffff', { align: 'center' });
    Font.draw(String(side.score), x + 34 + n * cw, yy, '#ffd23f', { align: 'center' });
  });
}

// record a finished (or simulated) user game into the league
function recordUserGame(L, result) {
  let out;
  if (L.phase === 'regular') out = League.playDay(L, result);
  else if (L.phase === 'playoffs') out = League.playoffDay(L, result);
  Game.save();
  return out;
}

// ---------------------------------------------------------------
//  Pregame
// ---------------------------------------------------------------
// your game plan (offense + defense styles), saved in the settings
function gamePlanRows(prefix, x, y, w, onChange) {
  const st = Game.settings;
  const cur = Object.assign({}, AI.NO_STYLE, st.style || {});
  const cycle = (kind, d) => {
    const keys = Object.keys(AI.STYLES[kind]);
    const i = Math.max(0, keys.indexOf(cur[kind]));
    st.style = Object.assign({}, cur, { [kind]: keys[(i + d + keys.length) % keys.length] });
    Game.applySettings();
    if (onChange) onChange(st.style);
  };
  optionRow(prefix + '_off', x, y, w, 'OFFENSE', AI.STYLES.off[cur.off][0], d => cycle('off', d), AI.STYLES.off[cur.off][1]);
  optionRow(prefix + '_def', x, y + 28, w, 'DEFENSE', AI.STYLES.def[cur.def][0], d => cycle('def', d), AI.STYLES.def[cur.def][1]);
}
function styleText(s) { return AI.STYLES.off[s.off][0] + ' · ' + AI.STYLES.def[s.def][0] + ' D'; }

Screens.pregame = {
  enter() {
    const L = Game.league;
    if (AllStar.pending(L)) { Game.go('allstar'); return; }
    this.g = League.userGameToday(L);
    if (!this.g) { Game.goHome(); return; }
    this.plan = false;
    Snd.playMusic('menu');
  },
  draw() {
    const L = Game.league, S = Gfx.safe;
    const g = this.g;
    if (!g) return;
    const ut = L.teams[L.user.teamId];
    const home = L.teams[g.h], away = L.teams[g.a];
    const opp = home.id === ut.id ? away : home;
    Scr.bg(opp);
    let label;
    if (L.phase === 'playoffs') {
      const s = League.userSeries(L);
      label = League.roundName(L, L.playoffs.round) + ' - GAME ' + (s.games.length + 1);
    } else label = 'GAME ' + (L.day + 1) + ' OF ' + L.schedule.length;
    const rival = League.isRival(L, g.h, g.a);
    Scr.header('GAME DAY', { sub: label + (rival ? '  \u2605 RIVALRY GAME \u2605' : '') });
    const y = S.y + 26;
    // matchup banner
    Gfx.panel(S.x + 6, y, 468, 62, {});
    const bA = Sprites.badge(away, 2), bH = Sprites.badge(home, 2);
    Gfx.ctx.drawImage(bA, S.x + 30, y + 7);
    Gfx.ctx.drawImage(bH, S.x + 450 - bH.width, y + 7);
    Font.draw(League.teamName(away).toUpperCase(), S.x + 30, y + 40, '#ffffff');
    Font.draw(League.teamName(home).toUpperCase(), S.x + 450, y + 40, '#ffffff', { align: 'right' });
    Font.draw(away.w + '-' + away.l, S.x + 30, y + 50, '#8a92b8');
    Font.draw(home.w + '-' + home.l, S.x + 450, y + 50, '#8a92b8', { align: 'right' });
    Font.draw('@', S.x + 240, y + 14, '#ffd23f', { align: 'center', scale: 2 });
    if (L.phase === 'playoffs') {
      const s = League.userSeries(L);
      const hiT = L.teams[s.hi], loT = L.teams[s.lo];
      Font.draw(`SERIES: ${hiT.abbr} ${s.wh} - ${s.wl} ${loT.abbr}`, S.x + 240, y + 36, '#ffffff', { align: 'center' });
    } else {
      UI.stars(S.x + 196, y + 36, teamStars(L, away));
      UI.stars(S.x + 244, y + 36, teamStars(L, home));
      Font.draw('TEAM RATINGS', S.x + 240, y + 46, '#4a5280', { align: 'center' });
    }
    // lineups
    const ly = y + 68;
    for (const [t, x] of [[away, S.x + 6], [home, S.x + 244]]) {
      Gfx.panel(x, ly, 230, 108, { title: t.abbr + ' STARTERS', titleColor: Scr.teamColorText(t) });
      const ps = t.lineup.map(id => L.players[id]).filter(p => p && !p.injury).slice(0, 5);
      ps.forEach((p, i) => {
        const yy = ly + 18 + i * 14;
        Font.draw(['PG', 'SG', 'SF', 'PF', 'C'][i], x + 8, yy + 2, '#8a92b8');
        Font.draw(Font.fit(Players.fullName(p).toUpperCase(), 130), x + 28, yy + 2, '#ffffff');
        Scr.ovrBox(x + 200, yy, p.ovr);
      });
      const inj = t.lineup.map(id => L.players[id]).filter(p => p && p.injury);
      if (inj.length) Font.draw('OUT: ' + inj.map(p => p.last.toUpperCase()).join(', ').slice(0, 34), x + 8, ly + 94, '#ff4d5e');
    }
    // key matchup
    const oppStar = League.roster(L, opp).slice().sort((a, b) => b.ovr - a.ovr)[0];
    const info = oppStar.stats.gp ? Scr.playerLine(oppStar) : oppStar.arch.toUpperCase();
    Font.draw('KEY: STOP ' + Players.fullName(oppStar).toUpperCase() + ' (' + oppStar.pos + ' ' + oppStar.ovr + ', ' + info + ')', S.x + 240, ly + 113, '#ffd23f', { align: 'center' });
    const oppStyle = AI.teamStyle({ roster: League.roster(L, opp).filter(p => !p.injury) });
    Font.draw(opp.abbr + ' PLAY ' + styleText(oppStyle), S.x + 240, ly + 125, '#8a92b8', { align: 'center' });
    if (this.plan) { this.drawPlan(opp, oppStyle); return; }
    // buttons
    const by = S.y + 248;
    if (UI.button('pg_plan', S.x + 72, by, 88, 17, 'GAME PLAN', {})) { this.plan = true; UI.focusId = 'gp_off_r'; }
    if (UI.button('pg_play', S.x + 330, by, 144, 17, 'PLAY GAME ▶', { style: 'primary', autofocus: true })) this.play();
    if (UI.button('pg_sim', S.x + 248, by, 76, 17, 'SIM', {})) this.sim();
    if (UI.button('pg_lineup', S.x + 166, by, 76, 17, 'LINEUP', {})) Game.go('roster', { back: 'pregame' });
    if (Scr.backButton()) Game.go('hub');
  },
  drawPlan(opp, oppStyle) {
    const W = Gfx.W, H = Gfx.H;
    Gfx.ctx.globalAlpha = 0.7; Gfx.rect(0, 0, W, H, '#03040a'); Gfx.ctx.globalAlpha = 1;
    const pw = 300, ph = 118, x = Math.floor((W - pw) / 2), y = Math.floor((H - ph) / 2);
    Gfx.panel(x, y, pw, ph, { title: 'GAME PLAN', titleColor: '#ffd23f' });
    gamePlanRows('gp', x + 12, y + 18, pw - 24);
    Font.draw('THEY PLAY ' + styleText(oppStyle), x + pw / 2, y + 78, '#8a92b8', { align: 'center' });
    if (UI.button('gp_done', x + pw / 2 - 40, y + ph - 22, 80, 15, 'DONE', { style: 'primary' }) || UI.back()) { this.plan = false; UI.focusId = 'pg_plan'; }
  },
  play() {
    const L = Game.league, g = this.g;
    const userSide = g.h === L.user.teamId ? 0 : 1;
    let label = null;
    if (L.phase === 'playoffs') { const s = League.userSeries(L); label = League.roundName(L, L.playoffs.round) + ' GAME ' + (s.games.length + 1); }
    else {
      // a little billing for the big nights
      const opp = g.h === L.user.teamId ? g.a : g.h;
      if (League.isRival(L, L.user.teamId, opp)) label = 'RIVALRY GAME';
      else if (L.day === 0) label = 'SEASON OPENER';
      else if (L.day === L.schedule.length - 1) label = 'REGULAR SEASON FINALE';
    }
    Game.go('match', { L, homeId: g.h, awayId: g.a, userSide, quarterLen: L.settings.quarterLen, difficulty: L.settings.difficulty, playoff: L.phase === 'playoffs', label });
  },
  sim() {
    const L = Game.league;
    const out = recordUserGame(L, null);
    if (out && out.userRes) Game.go('postgame', { result: out.userRes, simmed: true, g: out.userGame });
    else Game.goHome();
  },
};

// ---------------------------------------------------------------
//  Match
// ---------------------------------------------------------------
Screens.match = {
  enter(p) {
    this.p = p;
    this.L = p.L || Game.league;
    this.m = new Match({
      L: this.L, homeId: p.homeId, awayId: p.awayId, userSide: p.userSide,
      quarterLen: p.quarterLen || 3, difficulty: p.difficulty == null ? 1 : p.difficulty,
      settings: Game.settings, playoff: p.playoff, label: p.label,
    });
    this.paused = false; this.view = 'menu'; this.finalT = 0;
    this.subSel = null; this.boxTab = p.userSide === 1 ? 1 : 0;
    Snd.stopMusic();
    Snd.startCrowd();
    Input.clearAll();
    Input.setTouchRoles((x, y, mouse) => (this.paused || this.m.phase === 'final' || this.m.phase === 'break') ? null : HUD.touchRole(x, y, mouse));
    this.blurHandler = () => { if (!this.paused && this.m.phase !== 'final') this.pause(); };
    window.addEventListener('blur', this.blurHandler);
  },
  exit() {
    Snd.stopCrowd();
    Input.setTouchRoles(null);
    window.removeEventListener('blur', this.blurHandler);
  },
  pause() { this.paused = true; this.view = 'menu'; Snd.setCrowd(0.1); UI.focusId = null; Input.clearAll(); },
  resume() { this.paused = false; Input.clearAll(); },
  update(dt) {
    const m = this.m;
    if (this.paused) return;
    if (Input.stepPressed('pause') && m.phase !== 'final') { this.pause(); return; }
    const reps = m.userSide < 0 ? (Game.debugSpeed || 1) : 1;
    for (let i = 0; i < reps; i++) m.update(dt);
    if (m.phase === 'final') this.finalT += dt;
  },
  draw(dt) {
    const m = this.m;
    m.draw();
    HUD.draw(m);
    if (m.phase === 'final' && this.finalT > 1.6 && !this.paused) this.drawFinal();
    if (this.paused) this.drawPause();
  },
  drawFinal() {
    const m = this.m, W = Gfx.W, H = Gfx.H;
    const pw = 260, ph = 120;
    const x = Math.floor((W - pw) / 2), y = Math.floor((H - ph) / 2) - 6;
    const k = U.easeOutBack(Math.min(1, (this.finalT - 1.6) * 4));
    Gfx.ctx.globalAlpha = 0.55 * Math.min(1, k); Gfx.rect(0, 0, W, H, '#000'); Gfx.ctx.globalAlpha = 1;
    const yy = y + Math.round((1 - k) * 30);
    Gfx.panel(x, yy, pw, ph, { title: 'FINAL' + (m.period > 4 ? ' / ' + (m.period === 5 ? 'OT' : (m.period - 4) + 'OT') : '') });
    const away = m.teams[1], home = m.teams[0];
    const bA = Sprites.badge(away.t, 2), bH = Sprites.badge(home.t, 2);
    Gfx.ctx.drawImage(bA, x + 16, yy + 22);
    Gfx.ctx.drawImage(bH, x + pw - 16 - bH.width, yy + 22);
    Font.draw(String(away.score), x + 100, yy + 26, away.score > home.score ? '#ffd23f' : '#ffffff', { scale: 3, align: 'center' });
    Font.draw(String(home.score), x + pw - 100, yy + 26, home.score > away.score ? '#ffd23f' : '#ffffff', { scale: 3, align: 'center' });
    Font.draw('-', x + pw / 2, yy + 30, '#8a92b8', { scale: 2, align: 'center' });
    if (m.userSide >= 0) {
      const won = m.teams[m.userSide].score > m.teams[1 - m.userSide].score;
      Font.draw(won ? 'VICTORY!' : 'DEFEAT', x + pw / 2, yy + 58, won ? '#3ddc84' : '#ff4d5e', { scale: 2, align: 'center', outline: '#05060d' });
    }
    // player of the game
    let best = null, bv = -1;
    for (const T of m.teams) for (const p of T.roster) {
      const b = m.box[p.id];
      const v = b.pts + (b.oreb + b.dreb) * 1.1 + b.ast * 1.4 + b.stl * 2 + b.blk * 2 + (T.score > m.teams[1 - T.side].score ? 4 : 0);
      if (v > bv) { bv = v; best = { p, b, T }; }
    }
    if (best) Font.draw('PLAYER OF THE GAME: ' + Players.shortName(best.p).toUpperCase() + '  ' + best.b.pts + 'P ' + (best.b.oreb + best.b.dreb) + 'R ' + best.b.ast + 'A', x + pw / 2, yy + 80, '#ffffff', { align: 'center' });
    if (UI.button('final_cont', x + pw / 2 - 50, yy + 96, 100, 16, 'CONTINUE', { style: 'primary', autofocus: true, noKey: this.finalT < 2.3 })) this.finish();
  },
  finish() {
    const m = this.m;
    const res = m.result || m.simToEnd();
    if (this.p.quick) { Game.go('boxscore', { L: this.L, result: res, quick: true }); return; }
    if (this.p.allStar) { AllStar.record(Game.league, this.L, res); Game.save(); Game.go('allstar'); return; }
    const L = Game.league;
    const out = recordUserGame(L, res);
    Game.go('postgame', { result: res, g: out ? out.userGame : null, highlights: m.highlights });
  },
  drawPause() {
    const W = Gfx.W, H = Gfx.H, S = Gfx.safe, m = this.m;
    Gfx.ctx.globalAlpha = 0.7; Gfx.rect(0, 0, W, H, '#03040a'); Gfx.ctx.globalAlpha = 1;
    if (this.view === 'menu') {
      const pw = 170, ph = this.p.quick ? 250 : 210, x = Math.floor((W - pw) / 2), y = Math.floor((H - ph) / 2);
      Gfx.panel(x, y, pw, ph, { title: 'PAUSED  ' + m.teams[1].t.abbr + ' ' + m.teams[1].score + '-' + m.teams[0].score + ' ' + m.teams[0].t.abbr });
      const us = m.userSide >= 0 ? m.userSide : 0;
      const items = [['resume', 'RESUME', 'primary'], ['timeout', 'TIMEOUT (' + m.timeouts[us] + ' LEFT)', 'normal', !m.canTimeout(us)], ['subs', 'SUBSTITUTIONS'], ['plan', 'GAME PLAN', 'normal', m.userSide < 0], ['box', 'BOX SCORE'], ['opts', 'OPTIONS'], ['controls', 'CONTROLS'], ['sim', 'SIM TO END']];
      if (this.p.quick) { items.push(['restart', 'RESTART GAME']); items.push(['quit', 'QUIT GAME', 'danger']); }
      items.forEach(([id, label, style, dis], i) => {
        if (UI.button('pm_' + id, x + 12, y + 18 + i * 20, pw - 24, 16, label, { style: style || 'normal', autofocus: i === 0, disabled: !!dis })) this.menuAction(id);
      });
      if (UI.back() || Input.pressed('pause')) this.resume();
    } else if (this.view === 'subs') this.drawSubs();
    else if (this.view === 'box') this.drawBox();
    else if (this.view === 'opts') this.drawOpts();
    else if (this.view === 'plan') this.drawPlanView();
    else if (this.view === 'controls') { drawControlsHelp(S.x + 30, S.y + 20, 420, 220); if (UI.button('ctl_back', S.x + 200, S.y + 246, 80, 16, 'BACK', { style: 'primary' }) || UI.back()) this.view = 'menu'; }
    void S;
  },
  menuAction(id) {
    const m = this.m;
    if (id === 'resume') this.resume();
    else if (id === 'timeout') { if (m.callTimeout(m.userSide >= 0 ? m.userSide : 0)) { this.view = 'subs'; this.subSel = null; } }
    else if (id === 'subs') { this.view = 'subs'; this.subSel = null; }
    else if (id === 'box') this.view = 'box';
    else if (id === 'opts') this.view = 'opts';
    else if (id === 'plan') { this.view = 'plan'; UI.focusId = 'mp_off_r'; }
    else if (id === 'controls') this.view = 'controls';
    else if (id === 'sim') {
      UI.openModal({
        title: 'SIM TO END?', text: 'THE REST OF THIS GAME WILL BE SIMULATED FROM THE CURRENT SCORE.',
        buttons: [{ label: 'SIM IT', style: 'primary', action: () => { m.simToEnd(); this.paused = false; this.finish(); } }, { label: 'CANCEL' }],
      });
    } else if (id === 'quit') Game.go('quickgame');
    else if (id === 'restart') Game.go('match', this.p);
  },
  drawSubs() {
    const m = this.m, S = Gfx.safe;
    const us = m.userSide >= 0 ? m.userSide : 0;
    const T = m.teams[us];
    const x = S.x + 20, y = S.y + 18, w = 440, h = 226;
    Gfx.panel(x, y, w, h, { title: 'SUBSTITUTIONS - ' + T.t.abbr });
    Font.draw('ON COURT', x + 10, y + 18, '#ffd23f');
    Font.draw('BENCH', x + 226, y + 18, '#ffd23f');
    const row = (d, xx, yy, onCourt, i) => {
      const id = 'sub_' + (onCourt ? 'c' : 'b') + d.id;
      const sel = this.subSel && this.subSel.id === d.id;
      const fo = T.fouledOut.has(d.id);
      const dis = fo && !onCourt;
      if (UI.button(id, xx, yy, 206, 15, null, {
        disabled: dis,
        draw: (bx, by, bw, bh, st) => {
          UI.drawButton(bx, by, bw, bh, null, st, { selected: sel, disabled: dis });
          Font.draw(onCourt ? ['PG', 'SG', 'SF', 'PF', 'C'][i] : d.pos, bx + 5, by + 4, '#8a92b8');
          Font.draw(Font.fit(Players.shortName(d).toUpperCase(), 80), bx + 24, by + 4, fo ? '#ff4d5e' : '#ffffff');
          Font.draw(String(d.ovr), bx + 110, by + 4, UI.ratingColor(d.ovr));
          const e = m.energy[d.id];
          UI.bar(bx + 128, by + 5, 40, 4, e, e > 0.6 ? '#3ddc84' : e > 0.35 ? '#ffd23f' : '#ff4d5e');
          const b = m.box[d.id];
          Font.draw(b.pf + 'F', bx + bw - 5, by + 4, b.pf >= 5 ? '#ff4d5e' : '#8a92b8', { align: 'right' });
        },
      })) this.pickSub(d, onCourt);
    };
    T.active.forEach((cp, i) => row(cp.d, x + 10, y + 28 + i * 17, true, i));
    T.bench.forEach((d, i) => { if (i < 10) row(d, x + 226, y + 28 + i * 17, false, i); });
    // notes stay in the left column, under the five on court
    const nq = m.pendingUserSubs ? m.pendingUserSubs.length : 0;
    if (nq) Font.draw(nq + (nq === 1 ? ' SUB' : ' SUBS') + ' QUEUED FOR THE NEXT STOP', x + 10, y + 120, '#ffd23f');
    const note = this.subSel ? 'NOW PICK A PLAYER TO SWAP WITH ' + this.subSel.last.toUpperCase() : 'PICK A PLAYER ON COURT, THEN ONE ON THE BENCH.';
    U.wrapText(note, 33).forEach((l, i) => Font.draw(l, x + 10, y + 134 + i * 10, '#8a92b8'));
    const auto = Game.settings.autoSubs;
    if (UI.button('sub_auto', x + 10, y + h - 24, 120, 16, 'AUTO SUBS: ' + (auto ? 'ON' : 'OFF'), { style: auto ? 'good' : 'normal' })) { Game.settings.autoSubs = !auto; Game.applySettings(); }
    if (UI.button('sub_done', x + w - 100, y + h - 24, 90, 16, 'DONE', { style: 'primary' }) || UI.back()) this.view = 'menu';
  },
  pickSub(d, onCourt) {
    const m = this.m;
    const us = m.userSide >= 0 ? m.userSide : 0;
    if (!this.subSel) { this.subSel = d; this.subSelCourt = onCourt; return; }
    if (this.subSel.id === d.id) { this.subSel = null; return; }
    if (this.subSelCourt === onCourt) { this.subSel = d; return; }
    const outD = onCourt ? d : this.subSel, inD = onCourt ? this.subSel : d;
    this.subSel = null;
    const live = m.phase === 'live' || m.phase === 'ft';
    if (!live && m.applySub(us, outD.id, inD.id)) { UI.toast(inD.last.toUpperCase() + ' CHECKS IN'); return; }
    m.pendingUserSubs = m.pendingUserSubs || [];
    m.pendingUserSubs = m.pendingUserSubs.filter(([o, i]) => o !== outD.id && i !== inD.id);
    m.pendingUserSubs.push([outD.id, inD.id]);
    UI.toast('SUB QUEUED FOR NEXT STOPPAGE', '#ffd23f');
  },
  drawBox() {
    const m = this.m, S = Gfx.safe;
    const x = S.x + 6, y = S.y + 14, w = 468, h = 236;
    Gfx.panel(x, y, w, h, { title: 'BOX SCORE' });
    this.boxTab = UI.tabs('mbox_tabs', x + 160, y + 2, 140, 11, [m.teams[1].t.abbr, m.teams[0].t.abbr], this.boxTab === 1 ? 0 : 1) === 0 ? 1 : 0;
    const T = m.teams[this.boxTab];
    drawBoxTable('mbox', x + 4, y + 16, w - 8, h - 40, this.L, T.t, m.box, T.starters);
    if (UI.button('mbox_back', x + w / 2 - 40, y + h - 20, 80, 15, 'BACK', { style: 'primary' }) || UI.back()) this.view = 'menu';
  },
  drawPlanView() {
    const m = this.m, S = Gfx.safe;
    const us = m.userSide >= 0 ? m.userSide : 0;
    const pw = 300, ph = 124, x = S.x + 90, y = S.y + 60;
    Gfx.panel(x, y, pw, ph, { title: 'GAME PLAN - ' + m.teams[us].t.abbr, titleColor: '#ffd23f' });
    gamePlanRows('mp', x + 12, y + 18, pw - 24, (style) => { m.teams[us].style = { off: style.off, def: style.def }; });
    Font.draw(m.teams[1 - us].t.abbr + ' PLAY ' + styleText(m.teams[1 - us].style || AI.NO_STYLE), x + pw / 2, y + 80, '#8a92b8', { align: 'center' });
    if (UI.button('mp_back', x + pw / 2 - 40, y + ph - 22, 80, 15, 'BACK', { style: 'primary' }) || UI.back()) this.view = 'menu';
  },
  drawOpts() {
    const S = Gfx.safe, st = Game.settings;
    const x = S.x + 100, y = S.y + 30, w = 280, h = 190;
    Gfx.panel(x, y, w, h, { title: 'OPTIONS' });
    const tog = (id, yy, label, val, fn) => {
      Font.draw(label, x + 12, yy + 4, '#c8cce0');
      if (UI.button(id, x + w - 102, yy, 90, 14, val, {})) fn();
    };
    const sp = GAME_SPEEDS[st.speed] ? st.speed : 1;
    tog('o_speed', y + 20, 'GAME SPEED', GAME_SPEEDS[sp].name, () => { st.speed = (sp + 1) % 3; });
    tog('o_meter', y + 38, 'SHOT METER', st.meter ? 'ON' : 'OFF', () => { st.meter = !st.meter; });
    tog('o_def', y + 56, 'DEFENSE', st.defense === 'auto' ? 'AUTO (SIM)' : 'YOU CONTROL', () => { st.defense = st.defense === 'auto' ? 'manual' : 'auto'; });
    tog('o_hint', y + 74, 'CONTROL HINTS', st.hints ? 'ON' : 'OFF', () => { st.hints = !st.hints; });
    tog('o_shake', y + 92, 'SCREEN SHAKE', st.shake ? 'ON' : 'OFF', () => { st.shake = !st.shake; });
    tog('o_sfx', y + 110, 'SOUND FX', Math.round(st.sfx * 10) + '/10', () => { st.sfx = st.sfx >= 1 ? 0 : Math.round((st.sfx + 0.1) * 10) / 10; });
    tog('o_mus', y + 128, 'MUSIC', Math.round(st.music * 10) + '/10', () => { st.music = st.music >= 1 ? 0 : Math.round((st.music + 0.1) * 10) / 10; });
    tog('o_auto', y + 146, 'AUTO SUBS', st.autoSubs ? 'ON' : 'OFF', () => { st.autoSubs = !st.autoSubs; });
    if (UI.button('o_back', x + w / 2 - 40, y + h - 22, 80, 15, 'BACK', { style: 'primary' }) || UI.back()) { Game.applySettings(); this.view = 'menu'; }
  },
};

function drawControlsHelp(x, y, w, h) {
  Gfx.panel(x, y, w, h, { title: 'CONTROLS' });
  // just three things to learn: move, SHOOT, PASS
  const cx = [x + 12, x + Math.round(w * 0.24), x + Math.round(w * 0.5), x + Math.round(w * 0.74)];
  const rows = [
    ['', 'KEYBOARD', 'GAMEPAD', 'TOUCH'],
    ['MOVE', 'WASD / ARROWS', 'LEFT STICK', 'LEFT THUMB'],
    ['SHOOT', 'SPACE', 'A', 'SHOOT BUTTON'],
    ['PASS', 'E', 'X OR B', 'PASS BUTTON'],
    ['PAUSE', 'ESC', 'START', 'II BUTTON'],
  ];
  rows.forEach((r, i) => {
    const yy = y + 20 + i * 15;
    r.forEach((t, j) => Font.draw(t, cx[j], yy, i === 0 ? '#8a92b8' : j === 0 ? '#ffd23f' : '#ffffff'));
    if (i === 0) Gfx.hline(x + 8, yy + 10, w - 16, '#2e3a72');
  });
  const tips = [
    'HOLD SHOOT, LET GO AT THE TOP OF THE JUMP FOR A PERFECT SHOT.',
    'A QUICK TAP JUST SHOOTS. NEAR THE RIM YOU LAY IT UP OR DUNK.',
    'DEFENSE: SHOOT JUMPS TO BLOCK, PASS STEALS OR SWITCHES PLAYER.',
    'SPRINTS, CROSSOVERS AND ALLEY-OOPS HAPPEN ON THEIR OWN.',
  ];
  tips.forEach((t, i) => Font.draw(t, x + 12, y + h - 50 + i * 11, '#c8cce0'));
  // keyboard picture in the free space: all left hand - W A S D move, E passes, SPACE shoots
  const top = y + 92, bottom = y + h - 54;
  if (bottom - top >= 40) {
    const key = (kx, ky, kw, ch, col) => {
      Gfx.rect(kx, ky, kw, 12, '#05060d');
      Gfx.rect(kx + 1, ky + 1, kw - 2, 10, col);
      Gfx.rect(kx + 1, ky + 1, kw - 2, 1, U.shade(col, 0.35));
      Gfx.rect(kx + 1, ky + 9, kw - 2, 2, U.shade(col, -0.35));
      Font.draw(ch, kx + Math.round(kw / 2), ky + 2, '#ffffff', { align: 'center' });
    };
    const grey = '#3a4170', blue = '#2f6fc0', orange = '#c85a12';
    const picW = 74 + 26 + 84;
    const kx = Math.round(x + (w - picW) / 2), ky = Math.round((top + bottom) / 2) - 19;
    key(kx + 14, ky, 13, 'W', grey); key(kx + 28, ky, 13, 'E', blue);
    key(kx, ky + 13, 13, 'A', grey); key(kx + 14, ky + 13, 13, 'S', grey); key(kx + 28, ky + 13, 13, 'D', grey);
    key(kx + 6, ky + 26, 68, 'SPACE', orange);
    const lx = kx + 74 + 26;
    Font.draw('W A S D', lx, ky + 3, '#c8cce0'); Font.draw('MOVE', lx + 50, ky + 3, '#8a92b8');
    Font.draw('E', lx, ky + 16, '#7dbbff'); Font.draw('PASS', lx + 50, ky + 16, '#7dbbff');
    Font.draw('SPACE', lx, ky + 29, '#ff9f43'); Font.draw('SHOOT', lx + 50, ky + 29, '#ff9f43');
  }
}

// ---------------------------------------------------------------
//  Box score (quick games / history)
// ---------------------------------------------------------------
Screens.boxscore = {
  enter(p) { this.p = p; this.tab = 0; Snd.playMusic('menu'); },
  draw() {
    const S = Gfx.safe, p = this.p;
    const L = p.L || Game.league;
    const res = p.result;
    const home = L.teams[res.home.id], away = L.teams[res.away.id];
    Scr.bg(home);
    Scr.header('BOX SCORE', { noTeam: !!p.quick, noCC: !!p.quick, sub: `${away.abbr} ${res.away.score} @ ${home.abbr} ${res.home.score}` });
    lineScore(S.x + 10, S.y + 28, res, L);
    this.tab = UI.tabs('bs_tabs', S.x + 250, S.y + 28, 220, 12, [away.abbr, home.abbr], this.tab);
    const T = this.tab === 0 ? away : home;
    const box = this.tab === 0 ? res.away.box : res.home.box;
    const pl = drawBoxTable('bs_tbl', S.x + 6, S.y + 58, 468, 186, L, T, box);
    if (pl && !p.quick) Game.go('player', { pid: pl.id, back: 'boxscore', backParams: p });
    if (Scr.backButton(p.quick ? 'DONE' : 'BACK')) {
      if (p.quick) Game.go('quickgame');
      else if (p.back) Game.go(p.back, p.backParams);
      else Game.go('schedule');
    }
  },
};

// ---------------------------------------------------------------
//  Postgame
// ---------------------------------------------------------------
Screens.postgame = {
  enter(p) {
    this.p = p; this.tab = 0; this.t = 0;
    const L = Game.league;
    const res = p.result;
    const uid = L.user.teamId;
    const us = res.home.id === uid ? res.home : res.away;
    const them = res.home.id === uid ? res.away : res.home;
    this.won = us.score > them.score;
    if (this.won) Snd.fanfare(); else Snd.sad();
    Snd.playMusic('menu');
  },
  update(dt) { this.t += dt; },
  draw() {
    const S = Gfx.safe, L = Game.league, p = this.p, res = p.result;
    const uid = L.user.teamId;
    const home = L.teams[res.home.id], away = L.teams[res.away.id];
    const ut = L.teams[uid];
    Scr.bg(ut);
    const lg = L.user.lastGame;
    Scr.header(p.simmed ? 'SIMULATED RESULT' : 'FINAL', { sub: lg && lg.playoff ? 'PLAYOFFS' : 'REGULAR SEASON' });
    const y = S.y + 26;
    // score banner
    Gfx.panel(S.x + 6, y, 300, 66, {});
    const bA = Sprites.badge(away, 2), bH = Sprites.badge(home, 2);
    Gfx.ctx.drawImage(bA, S.x + 16, y + 8);
    Gfx.ctx.drawImage(bH, S.x + 296 - bH.width, y + 8);
    Font.draw(String(res.away.score), S.x + 118, y + 12, res.away.score > res.home.score ? '#ffd23f' : '#ffffff', { scale: 3, align: 'center' });
    Font.draw(String(res.home.score), S.x + 194, y + 12, res.home.score > res.away.score ? '#ffd23f' : '#ffffff', { scale: 3, align: 'center' });
    Font.draw('-', S.x + 156, y + 16, '#8a92b8', { scale: 2, align: 'center' });
    const pop = U.easeOutBack(Math.min(1, this.t * 3));
    Font.draw(this.won ? 'WIN' : 'LOSS', S.x + 156, y + 40 + Math.round((1 - pop) * 10), this.won ? '#3ddc84' : '#ff4d5e', { scale: 2, align: 'center', outline: '#05060d' });
    if (res.ot) Font.draw(res.ot > 1 ? res.ot + 'OT' : 'OT', S.x + 156, y + 4, '#ffd23f', { align: 'center' });
    lineScore(S.x + 14, y + 72, res, L);
    // rewards panel
    const rx = S.x + 312;
    Gfx.panel(rx, y, 162, 100, { title: 'RESULTS' });
    let ry = y + 18;
    if (lg) {
      Font.draw('COACH CREDITS', rx + 8, ry, '#8a92b8'); Font.draw('+' + lg.cc + ' CC', rx + 154, ry, '#ffd23f', { align: 'right' }); ry += 11;
    }
    Font.draw('RECORD', rx + 8, ry, '#8a92b8'); Font.draw(ut.w + '-' + ut.l, rx + 154, ry, '#ffffff', { align: 'right' }); ry += 11;
    if (L.phase === 'regular' || (L.phase === 'playoffs' && !L.playoffs.round && !lg.playoff)) {
      Font.draw('CONF RANK', rx + 8, ry, '#8a92b8'); Font.draw(U.ordinal(League.confRank(L, ut)), rx + 154, ry, '#ffffff', { align: 'right' }); ry += 11;
    }
    if (lg && lg.playoff && L.playoffs) {
      let s = null;
      for (let r = L.playoffs.rounds.length - 1; r >= 0 && !s; r--) s = L.playoffs.rounds[r].find(x => (x.hi === uid || x.lo === uid) && x.games.length);
      if (s) {
        const mine = s.hi === uid ? s.wh : s.wl, theirs = s.hi === uid ? s.wl : s.wh;
        const txt = s.done ? (s.winner === uid ? 'SERIES WON ' : 'SERIES LOST ') + Math.max(mine, theirs) + '-' + Math.min(mine, theirs) : 'SERIES ' + mine + '-' + theirs;
        Font.draw('PLAYOFFS', rx + 8, ry, '#8a92b8'); Font.draw(txt, rx + 154, ry, s.done ? (s.winner === uid ? '#3ddc84' : '#ff4d5e') : '#ffd23f', { align: 'right' }); ry += 11;
      }
    }
    Scr.meter(rx + 8, ry + 2, 146, 'FANS', L.user.fan); ry += 11;
    Scr.meter(rx + 8, ry + 2, 146, 'OWNER', L.user.owner); ry += 11;
    Scr.meter(rx + 8, ry + 2, 146, 'CHEMISTRY', L.user.chem); ry += 11;
    // highlights
    const hl = p.highlights;
    if (hl) Font.draw(`DUNKS ${hl.dunks}  THREES ${hl.threes}  BLOCKS ${hl.blocks}`, rx + 81, y + 104, '#8a92b8', { align: 'center' });
    // box score
    this.tab = UI.tabs('pg_tabs', S.x + 6, y + 110, 160, 11, [ut.abbr, (res.home.id === uid ? away : home).abbr], this.tab);
    const T = this.tab === 0 ? ut : (res.home.id === uid ? away : home);
    const box = T.id === res.home.id ? res.home.box : res.away.box;
    const pl = drawBoxTable('pg_box', S.x + 6, y + 124, 468, 96, L, T, box);
    if (pl) Game.go('player', { pid: pl.id, back: 'postgame', backParams: this.p });
    if (UI.button('pg_cont', S.x + 374, S.y + 250, 100, 15, 'CONTINUE ▶', { style: 'primary', autofocus: true })) {
      if (L.user.pressQueue) Game.go('press');
      else Game.goHome();
    }
  },
};

// ---------------------------------------------------------------
//  Press conference
// ---------------------------------------------------------------
Screens.press = {
  enter() { this.q = Game.league.user.pressQueue; this.answered = null; this.t = 0; if (!this.q) Game.goHome(); },
  update(dt) { this.t += dt; },
  draw() {
    const S = Gfx.safe, L = Game.league;
    if (!this.q) return;
    const ut = L.teams[L.user.teamId];
    Scr.bg(ut);
    Scr.header('PRESS CONFERENCE');
    // podium scene
    const y = S.y + 30;
    Gfx.panel(S.x + 20, y, 440, 80, {});
    // backdrop logos
    for (let i = 0; i < 6; i++) Gfx.ctx.drawImage(Sprites.badge(ut, 1), S.x + 40 + i * 70, y + 8 + (i % 2) * 20);
    Gfx.ctx.globalAlpha = 0.7; Gfx.rect(S.x + 22, y + 2, 436, 76, '#0b0e1a'); Gfx.ctx.globalAlpha = 1;
    Gfx.ctx.drawImage(Sprites.coachIcon(ut.pri), S.x + 216, y + 12, 48, 48);
    Gfx.rect(S.x + 200, y + 56, 80, 22, '#2a2e40'); Gfx.rect(S.x + 200, y + 56, 80, 2, '#4a5068');
    Font.draw(ut.abbr, S.x + 240, y + 64, '#ffffff', { align: 'center' });
    // reporters in the foreground with microphones
    for (let i = 0; i < 9; i++) {
      const rx = S.x + 36 + i * 48 + (i % 2) * 6, ry = y + 62 + (i % 3) * 3;
      Gfx.rect(rx - 7, ry + 4, 14, 12, ['#2a2e40', '#3a3f58', '#23263a'][i % 3]);
      Gfx.circle(rx, ry, 5, ['#1a1310', '#3b2414', '#6b4423', '#2a2a2a'][i % 4]);
      if (i % 2 === 0) { Gfx.rect(rx + 6, ry - 6, 2, 10, '#111'); Gfx.rect(rx + 5, ry - 9, 4, 4, '#c0262f'); }
      if (i % 3 === 1) { Gfx.rect(rx - 10, ry - 4, 6, 5, '#111'); Gfx.rect(rx - 9, ry - 3, 2, 2, '#4da3ff'); }
    }
    // flashing cameras
    if (Math.random() < 0.25 * U.fdt() * 60) { const fx = S.x + U.randi(30, 440), fy = y + U.randi(50, 72); Gfx.rect(fx, fy, 3, 3, '#ffffff'); Gfx.px(fx - 1, fy + 1, '#fffbd0'); Gfx.px(fx + 3, fy + 1, '#fffbd0'); }
    // question
    Font.draw('REPORTER:', S.x + 24, y + 90, '#8a92b8');
    const lines = U.wrapText('"' + this.q.q + '"', 70);
    lines.forEach((l, i) => Font.draw(l, S.x + 24, y + 102 + i * 10, '#ffffff'));
    const by = y + 106 + lines.length * 10;
    if (!this.answered) {
      this.q.a.forEach((a, i) => {
        if (UI.button('press_' + i, S.x + 24, by + i * 20, 432, 16, a[0], { align: 'left', autofocus: i === 0 })) {
          this.answered = { i, out: Career.answerPress(L, this.q, i) };
          Game.save();
        }
      });
    } else {
      Font.draw('YOU: "' + this.q.a[this.answered.i][0] + '"', S.x + 24, by, '#ffd23f');
      this.answered.out.forEach((o, i) => {
        Font.draw(o[0], S.x + 40, by + 16 + i * 10, '#c8cce0');
        Font.draw(U.signed(o[1]), S.x + 220, by + 16 + i * 10, o[1] >= 0 ? '#3ddc84' : '#ff4d5e');
      });
      if (!this.answered.out.length) Font.draw('NO IMPACT.', S.x + 40, by + 16, '#8a92b8');
      if (UI.button('press_done', S.x + 374, S.y + 250, 100, 15, 'CONTINUE ▶', { style: 'primary', autofocus: true })) Game.goHome();
    }
  },
};
