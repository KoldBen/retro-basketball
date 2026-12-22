'use strict';
// =====================================================================
//  League screens: standings, schedule, leaders, bracket, scouting, history
// =====================================================================

Screens.standings = {
  enter(p) { this.p = p || {}; const L = Game.league; this.tab = L.teams[L.user.teamId].conf === 'E' ? 0 : 1; },
  draw() {
    const L = Game.league, S = Gfx.safe;
    const ut = L.teams[L.user.teamId];
    Scr.bg(ut);
    Scr.header('STANDINGS', { sub: L.phase === 'regular' ? 'DAY ' + (L.day + 1) + ' OF ' + L.schedule.length : 'FINAL' });
    this.tab = UI.tabs('st_tabs', S.x + 6, S.y + 24, 280, 12, ['EAST', 'WEST', 'LEAGUE', 'POWER'], this.tab);
    if (this.tab === 3) { this.drawPower(L, S, ut); if (Scr.backButton()) Game.go(this.p.back || 'hub'); return; }
    const conf = this.tab === 0 ? 'E' : this.tab === 1 ? 'W' : null;
    const st = League.standings(L, conf);
    const leader = st[0];
    const cut = conf ? L.settings.playoffTeams : 0;
    const cols = [
      { label: '#', w: 18, get: (t, i) => i + 1, color: (t, i) => conf && i < cut ? '#3ddc84' : '#8a92b8' },
      { label: 'TEAM', w: 150, draw: (t, x, y) => { Scr.swatch(x, y + 2, t); Font.draw((t.city + ' ' + t.name).toUpperCase(), x + 6, y + 2, t.id === ut.id ? '#ffd23f' : '#ffffff'); } },
      { label: 'W', w: 24, align: 'right', get: t => t.w },
      { label: 'L', w: 24, align: 'right', get: t => t.l },
      { label: 'PCT', w: 34, align: 'right', get: t => (t.w + t.l ? (t.w / (t.w + t.l)).toFixed(3).replace(/^0/, '') : '.000') },
      { label: 'GB', w: 30, align: 'right', get: t => { const gb = League.gamesBehind(leader, t); return gb === 0 ? '-' : gb.toFixed(1); } },
      { label: 'STRK', w: 34, align: 'right', get: t => t.streak > 0 ? 'W' + t.streak : t.streak < 0 ? 'L' + (-t.streak) : '-', color: t => t.streak > 0 ? '#3ddc84' : t.streak < 0 ? '#ff4d5e' : '#8a92b8' },
      { label: 'L10', w: 36, align: 'right', get: t => { const w = t.last.filter(x => x).length; return w + '-' + (t.last.length - w); } },
      { label: 'DIFF', w: 36, align: 'right', get: t => { const g = t.w + t.l; return g ? U.signed(((t.pf - t.pa) / g).toFixed(1)) : '-'; }, color: t => t.pf >= t.pa ? '#3ddc84' : '#ff4d5e' },
      { label: 'OVR', w: 30, align: 'right', get: t => League.teamOvr(L, t), color: t => UI.ratingColor(League.teamOvr(L, t)) },
    ];
    const clicked = Scr.table('st_tbl', S.x + 6, S.y + 40, 468, 206, cols, st, {
      rowH: 12, highlight: (t, i) => (t.id === ut.id ? '#262e60' : null),
    });
    if (conf && cut < st.length) Gfx.hline(S.x + 6, S.y + 51 + cut * 12 - UI_scrollOffset('st_tbl'), 464, '#3ddc84');
    if (clicked >= 0) Game.go('teamview', { tid: st[clicked].id, back: 'standings' });
    if (Scr.backButton()) Game.go(this.p.back || 'hub');
  },
};
function UI_scrollOffset() { return 0; }

Screens.standings.drawPower = function (L, S, ut) {
  const score = (t) => {
    const g = t.w + t.l;
    const wp = g ? t.w / g : 0.5;
    const diff = g ? (t.pf - t.pa) / g : 0;
    return wp * 55 + (League.teamOvr(L, t) - 70) * 2.2 + diff * 0.8 + U.clamp(t.streak, -5, 5) * 0.8;
  };
  const ts = L.teams.slice().sort((a, b) => score(b) - score(a));
  const blurb = (t, i) => {
    if (i === 0) return 'THE TEAM TO BEAT';
    if (t.streak >= 4) return 'RED HOT';
    if (t.streak <= -4) return 'FREE FALLING';
    if (i < 6) return 'CONTENDER';
    if (i < 14) return 'PLAYOFF HOPEFUL';
    if (i < 22) return 'IN THE MIX';
    return 'REBUILDING';
  };
  const cols = [
    { label: '#', w: 22, get: (t, i) => i + 1, color: (t, i) => i < 3 ? '#ffd23f' : '#8a92b8' },
    { label: 'TEAM', w: 150, draw: (t, x, y) => { Scr.swatch(x, y + 2, t); Font.draw((t.city + ' ' + t.name).toUpperCase(), x + 6, y + 2, t.id === ut.id ? '#ffd23f' : '#ffffff'); } },
    { label: 'REC', w: 46, align: 'right', get: t => t.w + '-' + t.l },
    { label: 'OVR', w: 34, align: 'right', get: t => League.teamOvr(L, t), color: t => UI.ratingColor(League.teamOvr(L, t)) },
    { label: 'STRK', w: 38, align: 'right', get: t => t.streak > 0 ? 'W' + t.streak : t.streak < 0 ? 'L' + (-t.streak) : '-', color: t => t.streak > 0 ? '#3ddc84' : t.streak < 0 ? '#ff4d5e' : '#8a92b8' },
    { label: '', w: 10, get: () => '' },
    { label: 'VERDICT', w: 150, get: (t, i) => blurb(t, i), color: () => '#8a92b8' },
  ];
  const c = Scr.table('pw_tbl', S.x + 6, S.y + 40, 468, 206, cols, ts, { rowH: 12, highlight: (t) => (t.id === ut.id ? '#262e60' : null) });
  if (c >= 0) Game.go('teamview', { tid: ts[c].id, back: 'standings' });
};

// ---------------------------------------------------------------
Screens.schedule = {
  enter(p) { this.p = p || {}; },
  draw() {
    const L = Game.league, S = Gfx.safe;
    const ut = L.teams[L.user.teamId];
    Scr.bg(ut);
    Scr.header('SCHEDULE & RESULTS', { sub: `${ut.w}-${ut.l}` });
    const rows = [];
    L.schedule.forEach((day, d) => {
      const g = day.find(x => x.h === ut.id || x.a === ut.id);
      if (g) rows.push({ d, g, playoff: false });
    });
    for (const b of L.userBoxes) if (b.playoff && b.year === L.year) rows.push({ d: b.day, g: { h: b.h, a: b.a, hs: b.hs, as: b.as, played: true, ot: b.ot }, playoff: true, box: b });
    const cols = [
      { label: 'GAME', w: 40, get: (r, i) => r.playoff ? 'PO' : String(r.d + 1), color: r => r.playoff ? '#ffd23f' : '#8a92b8' },
      { label: '', w: 22, get: r => r.g.h === ut.id ? 'VS' : '@', color: () => '#8a92b8' },
      { label: 'OPPONENT', w: 170, draw: (r, x, y) => { const o = L.teams[r.g.h === ut.id ? r.g.a : r.g.h]; Scr.swatch(x, y + 2, o); Font.draw((o.city + ' ' + o.name).toUpperCase(), x + 6, y + 2, '#ffffff'); } },
      { label: 'RESULT', w: 90, draw: (r, x, y) => {
        if (!r.g.played) { Font.draw(r.d === L.day && L.phase === 'regular' ? 'NEXT' : '-', x, y + 2, r.d === L.day ? '#ffd23f' : '#4a5280'); return; }
        const us = r.g.h === ut.id ? r.g.hs : r.g.as, them = r.g.h === ut.id ? r.g.as : r.g.hs;
        Font.draw((us > them ? 'W ' : 'L ') + us + '-' + them + (r.g.ot ? ' OT' : ''), x, y + 2, us > them ? '#3ddc84' : '#ff4d5e');
      } },
      { label: 'OPP REC', w: 60, align: 'right', get: r => { const o = L.teams[r.g.h === ut.id ? r.g.a : r.g.h]; return o.w + '-' + o.l; }, color: () => '#8a92b8' },
      { label: '', w: 70, align: 'right', get: r => r.g.played ? 'BOX ▶' : '', color: () => '#4da3ff' },
    ];
    const clicked = Scr.table('sch_tbl', S.x + 6, S.y + 26, 468, 220, cols, rows, { rowH: 12, highlight: (r) => (r.d === L.day && L.phase === 'regular' && !r.playoff ? '#262e60' : null) });
    if (clicked >= 0) {
      const r = rows[clicked];
      if (r.g.played) {
        const box = r.box || L.userBoxes.find(b => b.year === L.year && !b.playoff && b.day === r.d);
        if (box) {
          const res = { home: { id: box.h, score: box.hs, box: League.expandBox(box.hb) }, away: { id: box.a, score: box.as, box: League.expandBox(box.ab) }, ot: box.ot, simmed: true };
          Game.go('boxscore', { result: res, back: 'schedule' });
        } else UI.toast('BOX SCORE NOT AVAILABLE', UI.C.dim);
      }
    }
    if (Scr.backButton()) Game.go(this.p.back || 'hub');
  },
};

// ---------------------------------------------------------------
Screens.leaders = {
  enter(p) { this.p = p || {}; this.tab = this.tab || 0; },
  draw() {
    const L = Game.league, S = Gfx.safe;
    const ut = L.teams[L.user.teamId];
    Scr.bg(ut);
    Scr.header('LEAGUE LEADERS', { sub: L.year + '-' + String(L.year + 1).slice(2) });
    const cats = ['PTS', 'REB', 'AST', 'STL', 'BLK', 'FG%', '3P%', 'FT%'];
    this.tab = UI.tabs('ld_tabs', S.x + 6, S.y + 24, 468, 12, cats, this.tab);
    const maxGp = Math.max(1, ...L.teams.map(t => t.w + t.l));
    const minGp = Math.max(1, Math.floor(maxGp * 0.4));
    let ps = Object.values(L.players).filter(p => p.teamId >= 0 && p.stats.gp >= minGp);
    const val = (p) => {
      const s = p.stats, g = s.gp;
      switch (this.tab) {
        case 0: return s.pts / g; case 1: return (s.oreb + s.dreb) / g; case 2: return s.ast / g;
        case 3: return s.stl / g; case 4: return s.blk / g;
        case 5: return s.fga >= g * 3 ? s.fgm / s.fga : -1;
        case 6: return s.tpa >= g * 1.2 ? s.tpm / s.tpa : -1;
        case 7: return s.fta >= g * 1 ? s.ftm / s.fta : -1;
      }
      return 0;
    };
    ps = ps.filter(p => val(p) >= 0).sort((a, b) => val(b) - val(a)).slice(0, 25);
    const cols = [
      { label: '#', w: 20, get: (p, i) => i + 1, color: (p, i) => i < 3 ? '#ffd23f' : '#8a92b8' },
      { label: 'PLAYER', w: 150, get: p => Players.fullName(p).toUpperCase(), color: p => p.teamId === ut.id ? '#ffd23f' : '#ffffff' },
      { label: 'TEAM', w: 40, get: p => L.teams[p.teamId].abbr, color: p => Scr.teamColorText(L.teams[p.teamId]) },
      { label: 'POS', w: 30, get: p => p.pos, color: () => '#8a92b8' },
      { label: 'GP', w: 30, align: 'right', get: p => p.stats.gp },
      { label: cats[this.tab], w: 60, align: 'right', get: p => this.tab >= 5 ? (val(p) * 100).toFixed(1) : val(p).toFixed(1), color: () => '#ffd23f' },
      { label: 'LINE', w: 130, align: 'right', get: p => Scr.playerLine(p), color: () => '#8a92b8' },
    ];
    const clicked = Scr.table('ld_tbl', S.x + 6, S.y + 40, 468, 206, cols, ps, { rowH: 12, empty: 'NO GAMES PLAYED YET' });
    if (clicked >= 0) Game.go('player', { pid: ps[clicked].id, back: 'leaders' });
    if (Scr.backButton()) Game.go(this.p.back || 'hub');
  },
};

// ---------------------------------------------------------------
Screens.bracket = {
  enter(p) { this.p = p || {}; },
  draw() {
    const L = Game.league, S = Gfx.safe;
    const ut = L.teams[L.user.teamId];
    Scr.bg(ut);
    Scr.header('PLAYOFF BRACKET');
    const P = L.playoffs;
    if (!P) { Font.draw('THE PLAYOFFS HAVE NOT STARTED.', S.x + 240, S.y + 120, '#8a92b8', { align: 'center' }); if (Scr.backButton()) Game.go('hub'); return; }
    const nConfRounds = Math.round(Math.log2(L.settings.playoffTeams));
    const colW = 76, boxH = 20;
    const top = S.y + 34, height = 200;
    const drawSeries = (s, x, y) => {
      Gfx.rect(x, y, colW - 4, boxH, '#05060d');
      Gfx.rect(x + 1, y + 1, colW - 6, boxH - 2, '#141a36');
      const line = (tid, seed, wins, yy, won) => {
        const t = L.teams[tid];
        Gfx.rect(x + 2, yy, 2, 7, t.pri);
        Font.draw((seed ? seed + ' ' : '') + t.abbr, x + 6, yy, t.id === ut.id ? '#ffd23f' : won ? '#ffffff' : s.done ? '#4a5280' : '#c8cce0');
        Font.draw(String(wins), x + colW - 8, yy, won ? '#3ddc84' : '#8a92b8', { align: 'right' });
      };
      line(s.hi, s.hiSeed, s.wh, y + 2, s.done && s.winner === s.hi);
      line(s.lo, s.loSeed, s.wl, y + 11, s.done && s.winner === s.lo);
    };
    for (let r = 0; r < P.rounds.length; r++) {
      const round = P.rounds[r];
      if (round.length === 1 && round[0].conf === 'F') {
        const x = S.x + 240 - colW / 2 + 2;
        Font.draw('FINALS', S.x + 240, top - 8, '#ffd23f', { align: 'center' });
        drawSeries(round[0], x, top + height / 2 - boxH / 2);
        continue;
      }
      for (const conf of ['E', 'W']) {
        const ss = round.filter(s => s.conf === conf);
        const x = conf === 'W' ? S.x + 6 + r * colW : S.x + 474 - (r + 1) * colW + 4;
        const n = ss.length;
        ss.forEach((s, i) => {
          const y = top + (height / n) * (i + 0.5) - boxH / 2;
          drawSeries(s, x, y);
        });
        if (r === 0) Font.draw(conf === 'W' ? 'WEST' : 'EAST', conf === 'W' ? S.x + 8 : S.x + 472, top - 8, '#8a92b8', { align: conf === 'W' ? 'left' : 'right' });
      }
    }
    void nConfRounds;
    if (P.champion != null) {
      const ct = L.teams[P.champion];
      Font.draw('CHAMPIONS: ' + League.teamName(ct).toUpperCase(), S.x + 240, S.y + 236, '#ffd23f', { align: 'center' });
    }
    if (Scr.backButton()) Game.go(this.p.back || 'hub');
  },
};

// ---------------------------------------------------------------
Screens.draftscout = {
  enter(p) { this.p = p || {}; },
  draw() {
    const L = Game.league, S = Gfx.safe;
    const ut = L.teams[L.user.teamId];
    Scr.bg(ut);
    const lvl = L.user.facilities.scouting;
    Scr.header('DRAFT SCOUTING', { sub: `${L.year + 1} CLASS  ·  SCOUTING LEVEL ${lvl}/5` });
    const ps = L.prospects.map(id => L.players[id]).filter(Boolean).sort((a, b) => (b.ovr * 0.45 + b.pot * 0.55 + (b.scout ? b.scout.o * 2 : 0)) - (a.ovr * 0.45 + a.pot * 0.55 + (a.scout ? a.scout.o * 2 : 0)));
    const cols = [
      { label: '#', w: 20, get: (p, i) => i + 1, color: () => '#8a92b8' },
      { label: 'PROSPECT', w: 130, get: p => Players.fullName(p).toUpperCase() },
      { label: 'POS', w: 28, get: p => p.pos, color: () => '#8a92b8' },
      { label: 'AGE', w: 26, align: 'right', get: p => p.age },
      { label: 'HT', w: 30, align: 'right', get: p => U.height(p.height) },
      { label: 'FROM', w: 100, get: p => p.college.toUpperCase() },
      { label: 'OVR', w: 52, align: 'right', get: p => Scr.scoutRange(p, 'ovr'), color: () => '#ffffff' },
      { label: 'POT', w: 52, align: 'right', get: p => Scr.scoutRange(p, 'pot'), color: () => '#b07cff' },
    ];
    const clicked = Scr.table('ds_tbl', S.x + 6, S.y + 26, 468, 220, cols, ps, { rowH: 12 });
    if (clicked >= 0) Game.go('player', { pid: ps[clicked].id, list: ps.map(p => p.id), back: 'draftscout' });
    Font.draw('UPGRADE YOUR SCOUTING DEPT FOR SHARPER RANGES', S.x + 474, S.y + 254, '#4a5280', { align: 'right' });
    if (Scr.backButton()) Game.go(this.p.back || 'hub');
  },
};

// ---------------------------------------------------------------
Screens.history = {
  enter(p) { this.p = p || {}; this.tab = 0; },
  draw() {
    const L = Game.league, S = Gfx.safe;
    const ut = L.teams[L.user.teamId];
    Scr.bg(ut);
    Scr.header('HISTORY');
    this.tab = UI.tabs('hi_tabs', S.x + 6, S.y + 24, 440, 12, ['CHAMPIONS', 'AWARDS', 'YOUR CAREER', 'LEGENDS', 'RECORDS'], this.tab);
    if (UI.button('hi_trophies', S.x + 374, S.y + 250, 100, 15, 'TROPHY ROOM', { style: 'primary' })) Game.go('achievements', { back: 'history' });
    const H = L.history;
    let cols, rows, empty;
    if (this.tab === 0) {
      rows = H.champions;
      cols = [
        { label: 'SEASON', w: 60, get: c => c.year + '-' + String(c.year + 1).slice(2) },
        { label: 'CHAMPION', w: 150, get: c => { const t = L.teams.find(x => x.abbr === c.team); return t ? League.teamName(t).toUpperCase() : c.team; }, color: c => c.teamId === ut.id ? '#ffd23f' : '#ffffff' },
        { label: 'RUNNER UP', w: 80, get: c => c.runnerUp, color: () => '#8a92b8' },
        { label: 'FINALS MVP', w: 170, get: c => (c.fmvp || '').toUpperCase() },
      ];
      empty = 'NO CHAMPIONS CROWNED YET';
    } else if (this.tab === 1) {
      rows = [];
      for (const a of H.awards) {
        const add = (k, label) => { if (a[k]) rows.push({ year: a.year, award: label, name: a[k].name, team: a[k].team }); };
        add('mvp', 'MVP'); add('dpoy', 'DEFENSIVE POY'); add('roy', 'ROOKIE OF YEAR'); add('smoy', 'SIXTH MAN'); add('mip', 'MOST IMPROVED');
        if (a.coy) rows.push({ year: a.year, award: 'COACH OF YEAR', name: a.coy.user ? U.coachName(L.user.coach) : 'HEAD COACH', team: a.coy.team });
      }
      cols = [
        { label: 'YEAR', w: 50, get: r => String(r.year) },
        { label: 'AWARD', w: 120, get: r => r.award, color: () => '#ffd23f' },
        { label: 'WINNER', w: 200, get: r => r.name.toUpperCase() },
        { label: 'TEAM', w: 60, get: r => r.team, color: r => r.team === ut.abbr ? '#ffd23f' : '#8a92b8' },
      ];
      empty = 'AWARDS ARE HANDED OUT AFTER EACH SEASON';
    } else if (this.tab === 2) {
      rows = H.userSeasons;
      cols = [
        { label: 'SEASON', w: 60, get: c => c.year + '-' + String(c.year + 1).slice(2) },
        { label: 'TEAM', w: 60, get: c => c.team },
        { label: 'RECORD', w: 70, get: c => c.w + '-' + c.l },
        { label: 'RESULT', w: 200, get: c => c.result, color: c => c.champion ? '#ffd23f' : '#ffffff' },
      ];
      empty = 'FINISH A SEASON TO BUILD YOUR LEGACY';
      const u = L.user;
      Font.draw(Font.fit(`${U.coachName(u.coach)}  ·  ${u.totalW}-${u.totalL}  ·  ${u.titles} TITLE${u.titles === 1 ? '' : 'S'}  ·  ${u.playoffApps} PLAYOFF APP${u.playoffApps === 1 ? '' : 'S'}`, 296), S.x + 220, S.y + 254, '#ffd23f', { align: 'center' });
    } else if (this.tab === 4) {
      const rec = L.records || { game: {}, franchise: {} };
      const fr = rec.franchise[ut.abbr] || {};
      rows = [];
      for (const [cat, label] of League.REC_CATS) {
        const g = rec.game[cat], f = fr[cat];
        rows.push({ label, g, f });
      }
      cols = [
        { label: 'SINGLE GAME', w: 80, get: r => r.label, color: () => '#ffd23f' },
        { label: 'LEAGUE RECORD', w: 200, get: r => r.g ? r.g.v + '  ' + r.g.name.toUpperCase() + ' (' + r.g.team + ', ' + r.g.year + ')' : '-' },
        { label: ut.name.toUpperCase() + ' RECORD', w: 180, get: r => r.f ? r.f.v + '  ' + r.f.name.toUpperCase() + ' (' + r.f.year + ')' : '-', color: () => Scr.teamColorText(ut) },
      ];
      empty = 'NO RECORDS YET';
      const steps = League.milestoneSteps(L);
      Font.draw(Font.fit('POINT MILESTONES: ' + steps.join(' / '), 296), S.x + 220, S.y + 254, '#4a5280', { align: 'center' });
    } else {
      rows = H.retired;
      cols = [
        { label: 'PLAYER', w: 150, get: r => r.name.toUpperCase(), color: r => r.hof ? '#ffd23f' : '#ffffff' },
        { label: 'POS', w: 30, get: r => r.pos, color: () => '#8a92b8' },
        { label: 'LAST', w: 40, get: r => r.team },
        { label: 'RETIRED', w: 50, get: r => String(r.year) },
        { label: 'SEASONS', w: 50, align: 'right', get: r => r.seasons },
        { label: 'PPG', w: 40, align: 'right', get: r => r.ppg },
        { label: 'HOF', w: 34, align: 'right', get: r => r.hof ? '★' : '', color: () => '#ffd23f' },
        { label: 'RAFTERS', w: 60, align: 'right', get: r => r.jersey || '', color: r => r.jersey && r.jersey.endsWith(ut.abbr) ? '#ffd23f' : '#c8cce0' },
      ];
      empty = 'NO RETIREMENTS YET';
    }
    Scr.table('hi_tbl_' + this.tab, S.x + 6, S.y + 40, 468, 206, cols, rows, { rowH: 12, empty });
    if (Scr.backButton()) Game.go(this.p.back || 'hub');
  },
};
