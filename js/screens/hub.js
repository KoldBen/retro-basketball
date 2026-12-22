'use strict';
// =====================================================================
//  Hub: the career home screen
// =====================================================================

Screens.hub = {
  enter(p) {
    const L = Game.league;
    if (!L) { Game.go('title'); return; }
    if (L.phase === 'offseason' || L.user.fired) { Game.goHome(); return; }
    Snd.playMusic('menu');
    this.t = 0;
    if (p && p.welcome) {
      const t = L.teams[L.user.teamId];
      UI.openModal({
        title: 'WELCOME, ' + U.coachName(L.user.coach),
        text: `YOU ARE THE NEW HEAD COACH OF THE ${League.teamName(t).toUpperCase()}. PLAY YOUR GAMES ON THE COURT OR SIM THEM. WIN TO EARN COACH CREDITS (CC) - SPEND THEM ON TRAINING, STAFF AND FACILITIES. KEEP YOUR OWNER AND FANS HAPPY. GOAL THIS SEASON: ${L.user.expectation.text}.`,
        buttons: Game.settings.tutorialDone ? [{ label: "LET'S GO", style: 'primary' }]
          : [{ label: 'PLAY TUTORIAL', style: 'primary', action: () => Game.go('tutorial', { back: 'hub' }) }, { label: 'SKIP IT' }],
        wrap: 46,
      });
    }
    if (L.phase === 'playoffs' && L.playoffs && !L.playoffs.splashShown) {
      L.playoffs.splashShown = true;
      const ut = L.teams[L.user.teamId];
      const s = League.userSeries(L);
      if (s) {
        const opp = L.teams[s.hi === ut.id ? s.lo : s.hi];
        const seed = s.hi === ut.id ? s.hiSeed : s.loSeed;
        UI.openModal({ title: 'PLAYOFFS!', titleColor: '#ffd23f', text: `YOU CLINCHED THE ${U.ordinal(seed)} SEED IN THE ${ut.conf === 'E' ? 'EAST' : 'WEST'}. FIRST UP: THE ${League.teamName(opp).toUpperCase()} (${opp.w}-${opp.l}). ${s.bestOf > 1 ? 'BEST OF ' + s.bestOf + '.' : 'ONE GAME, WIN OR GO HOME.'}`, buttons: [{ label: "LET'S GO", style: 'primary' }] });
        Snd.fanfare();
      } else {
        UI.openModal({ title: 'SEASON OVER', text: `THE ${ut.name.toUpperCase()} FINISHED ${ut.w}-${ut.l} AND MISSED THE PLAYOFFS. THE OWNER WILL NOT BE PLEASED.`, buttons: [{ label: 'OK' }] });
      }
      Game.save();
    }
    if (L.user.seasonIntro && L.phase === 'regular' && !UI.modalOpen) {
      L.user.seasonIntro = false;
      const ovrs = L.teams.map(t => ({ t, o: League.teamOvr(L, t) })).sort((a, b) => b.o - a.o);
      const favs = ovrs.slice(0, 3).map(x => x.t.abbr).join(', ');
      const ut = L.teams[L.user.teamId];
      const rank = ovrs.findIndex(x => x.t.id === ut.id) + 1;
      UI.openModal({
        title: `${L.year}-${String(L.year + 1).slice(2)} SEASON PREVIEW`, titleColor: '#ffd23f',
        text: `PRESEASON RANKINGS HAVE THE ${ut.name.toUpperCase()} AT #${rank} OF 30. TITLE FAVORITES: ${favs}. THE OWNER EXPECTS YOU TO ${L.user.expectation.text}. COACH CREDITS: ${L.user.cc}.`,
        buttons: [{ label: 'TIP IT OFF', style: 'primary' }], wrap: 46,
      });
      Game.save();
    }
    const pend = Career.pendingActions(L);
    if (pend.length) UI.toast(pend.length === 1 ? '1 MESSAGE NEEDS YOUR ATTENTION' : pend.length + ' MESSAGES NEED YOUR ATTENTION', UI.C.gold);
  },
  update(dt) { this.t += dt; },

  // Layout: the menu runs down the left in three labelled groups. On the right, the
  // next game sits on top, team status and standings below it, then the last result
  // and the news. Save & quit and settings sit bottom left, where BACK is elsewhere.
  draw() {
    const L = Game.league;
    if (!L || L.phase === 'offseason') return;
    const S = Gfx.safe;
    const ut = L.teams[L.user.teamId];
    Scr.bg(ut);
    const rank = League.confRank(L, ut);
    Scr.header(League.teamName(ut).toUpperCase(), { sub: `${ut.w}-${ut.l}  ${U.ordinal(rank)} ${ut.conf === 'E' ? 'EAST' : 'WEST'}` });
    const top = S.y + 26, mx = S.x + 116, mw = 358;
    this.drawMenu(L, S.x + 6, top, 104, 218);
    this.drawGameCard(L, mx, top, mw, 88);
    this.drawMeters(L, mx, top + 93, 184, 80);
    this.drawStandings(L, mx + 190, top + 93, mw - 190, 80);
    this.drawNews(L, mx, top + 178, mw, 40);
    this.drawFooter(L, S.x + 6, S.y + 250);
  },

  // ---------- next game ----------
  drawGameCard(L, x, y, w, h) {
    const C = UI.C;
    const ut = L.teams[L.user.teamId];
    // a row of buttons centred along the bottom of the card; returns its left edge
    const buttons = (list) => {
      const total = list.reduce((s, b) => s + b.w, 0) + (list.length - 1) * 6;
      const x0 = x + Math.floor((w - total) / 2);
      let bx = x0;
      for (const b of list) {
        if (UI.button(b.id, bx, y + h - 23, b.w, 18, b.label, { style: b.style || 'normal', autofocus: b.focus })) b.fn();
        bx += b.w + 6;
      }
      return x0;
    };
    if (AllStar.pending(L)) {
      Gfx.panel(x, y, w, h, { title: 'ALL-STAR WEEKEND', titleColor: C.gold });
      const mine = L.allStar.east.concat(L.allStar.west).map(id => L.players[id]).filter(p => p && p.teamId === L.user.teamId);
      Font.draw('THE BEST OF THE EAST AND WEST MEET THIS WEEKEND.', x + w / 2, y + 26, '#ffffff', { align: 'center' });
      const names = mine.length ? 'YOUR ALL-STARS: ' + mine.map(p => p.last.toUpperCase()).join(', ') : 'NO SELECTIONS FOR YOUR TEAM THIS YEAR';
      Font.draw(Font.fit(names, w - 24), x + w / 2, y + 40, mine.length ? C.gold : C.dim, { align: 'center' });
      const bx = buttons([{ id: 'hub_allstar', label: 'ALL-STAR GAME ▶', w: 150, style: 'primary', focus: true, fn: () => Game.go('allstar') }]);
      // twinkling stars on both sides of the button
      for (let i = 0; i < 4; i++) {
        const tw = Math.round(Math.sin(this.t * 3 + i) * 2), col = i % 2 ? C.gold : '#ffffff';
        Font.draw('★', bx - 18 - i * 13, y + h - 21 + (i % 2) * 4 + tw, col);
        Font.draw('★', bx + 162 + i * 13, y + h - 21 + ((i + 1) % 2) * 4 - tw, col);
      }
      return;
    }
    const g = League.userGameToday(L);
    const title = L.phase === 'regular' ? `NEXT GAME  ·  ${L.day + 1} OF ${L.schedule.length}` : 'PLAYOFFS  ·  ' + League.roundName(L, L.playoffs.round);
    Gfx.panel(x, y, w, h, { title });
    if (g) {
      const home = g.h === ut.id;
      const opp = L.teams[home ? g.a : g.h];
      // right end of the title bar: the series score, a rivalry, or how the team is rolling
      const tagX = x + w - 8, tagY = y + 4;
      if (L.phase === 'playoffs') {
        const s = League.userSeries(L);
        const mine = s.hi === ut.id ? s.wh : s.wl, theirs = s.hi === ut.id ? s.wl : s.wh;
        Font.draw(`SERIES ${mine}-${theirs}  ·  BEST OF ${s.bestOf}`, tagX, tagY, mine > theirs ? C.good : mine < theirs ? C.bad : '#ffffff', { align: 'right' });
      } else if (League.isRival(L, ut.id, opp.id)) {
        const tw = Font.measure('RIVALRY GAME');
        Gfx.rect(tagX - tw - 4, tagY - 1, tw + 8, 9, '#c0262f');
        Font.draw('RIVALRY GAME', tagX, tagY, '#ffffff', { align: 'right' });
      } else if (ut.w + ut.l === 0) Font.draw('SEASON OPENER', tagX, tagY, C.dim, { align: 'right' });
      else if (Math.abs(ut.streak) >= 2) Font.draw((ut.streak > 0 ? 'WON ' : 'LOST ') + Math.abs(ut.streak) + ' IN A ROW', tagX, tagY, ut.streak > 0 ? C.good : C.bad, { align: 'right' });
      // the matchup: your team on the left, the opponent on the right
      this.drawSide(L, ut, x + 10, y + 18, 1, w / 2 - 26);
      this.drawSide(L, opp, x + w - 10, y + 18, -1, w / 2 - 26);
      Font.draw(home ? 'VS' : '@', x + w / 2, y + 26, C.gold, { scale: 2, align: 'center' });
      const list = [{ id: 'hub_play', label: 'PLAY ▶', w: 120, style: 'primary', focus: true, fn: () => Game.go('pregame') }, { id: 'hub_sim', label: 'SIM', w: 56, fn: () => this.simOne() }];
      if (L.phase === 'regular') list.push({ id: 'hub_sim5', label: 'SIM 5', w: 56, fn: () => this.simMany(5) });
      buttons(list);
    } else if (L.phase === 'playoffs') {
      const alive = League.userAlive(L);
      const s = League.userSeries(L);
      const won = !!(s && s.done && s.winner === ut.id);
      let msg;
      if (won) msg = 'SERIES WON! WAITING FOR THE NEXT ROUND.';
      else if (!L.user.madePlayoffs) msg = 'YOU MISSED THE PLAYOFFS. THE TITLE CHASE GOES ON WITHOUT YOU.';
      else msg = 'YOUR SEASON IS OVER. THE PLAYOFFS CONTINUE.';
      U.wrapText(msg, 52).forEach((l, i) => Font.draw(l, x + w / 2, y + 30 + i * 11, '#c8cce0', { align: 'center' }));
      buttons([
        { id: 'hub_cont', label: alive || won ? 'CONTINUE ▶' : 'SIM TO FINALS ▶', w: 140, style: 'primary', focus: true, fn: () => this.simPlayoffs(!won) },
        { id: 'hub_bracket', label: 'BRACKET', w: 72, fn: () => Game.go('bracket') },
      ]);
    }
  },
  // one side of the matchup: badge on the outer edge with the team rating under it,
  // then city, name, and record with conference rank toward the middle
  drawSide(L, t, edge, y, dir, maxW) {
    const C = UI.C;
    const b = Sprites.badge(t, 2);
    const bx = dir > 0 ? edge : edge - b.width;
    Gfx.ctx.drawImage(b, bx, y);
    UI.stars(bx + Math.round((b.width - 39) / 2), y + 33, teamStars(L, t));
    const tx = dir > 0 ? bx + b.width + 6 : bx - 6;
    const tw = maxW - b.width - 6;
    const al = dir > 0 ? 'left' : 'right';
    Font.draw(Font.fit(t.city.toUpperCase(), tw), tx, y + 2, C.dim, { align: al });
    Font.draw(Font.fit(t.name.toUpperCase(), tw), tx, y + 12, '#ffffff', { align: al });
    const rec = `${t.w}-${t.l}`, rk = `${U.ordinal(League.confRank(L, t))} ${t.conf === 'E' ? 'EAST' : 'WEST'}`;
    const lx = dir > 0 ? tx : tx - Font.measure(rec) - 12 - Font.measure(rk);
    Font.draw(rec, lx, y + 22, '#ffffff');
    Font.draw(rk, lx + Font.measure(rec) + 12, y + 22, C.dim);
  },

  // ---------- team status ----------
  drawMeters(L, x, y, w, h) {
    const C = UI.C, u = L.user;
    Gfx.panel(x, y, w, h, { title: 'TEAM STATUS' });
    Scr.meter(x + 8, y + 16, w - 16, 'FANS', u.fan);
    Scr.meter(x + 8, y + 26, w - 16, 'OWNER', u.owner, u.owner < 30 ? C.bad : null);
    Scr.meter(x + 8, y + 36, w - 16, 'CHEMISTRY', u.chem);
    Gfx.hline(x + 8, y + 46, w - 16, '#262f5e');
    Font.draw('GOAL', x + 8, y + 49, C.dim);
    U.wrapText(u.expectation ? u.expectation.text : '', Math.floor((w - 52) / 6)).slice(0, 2)
      .forEach((l, i) => Font.draw(l, x + 44, y + 49 + i * 9, C.gold));
    const pay = League.payroll(L, L.teams[u.teamId]);
    Font.draw('PAYROLL', x + 8, y + 68, C.dim);
    Font.draw(U.money(pay) + ' / ' + U.money(League.CAP), x + 56, y + 68, pay > League.CAP ? C.bad : '#ffffff');
  },

  // ---------- conference standings: the top six, or the top five plus you ----------
  drawStandings(L, x, y, w, h) {
    const C = UI.C;
    const ut = L.teams[L.user.teamId];
    const st = League.standings(L, ut.conf);
    Gfx.panel(x, y, w, h, { title: (ut.conf === 'E' ? 'EAST' : 'WEST') + ' STANDINGS' });
    const idx = st.indexOf(ut);
    const rows = idx >= 6 ? st.slice(0, 5).concat([ut]) : st.slice(0, 6);
    rows.forEach((t, i) => {
      const r = st.indexOf(t) + 1;
      const yy = y + 17 + i * 10;
      const me = t === ut;
      if (me) Gfx.rect(x + 3, yy - 2, w - 6, 10, '#2a3570');
      Font.draw(r + '.', x + 22, yy, r <= L.settings.playoffTeams ? C.good : C.dim, { align: 'right' });
      Font.draw(Font.fit(t.abbr + ' ' + t.name.toUpperCase(), w - 68), x + 27, yy, me ? C.gold : '#ffffff');
      Font.draw(t.w + '-' + t.l, x + w - 8, yy, me ? C.gold : '#c8cce0', { align: 'right' });
    });
  },

  // ---------- last result and news (one headline at a time) ----------
  drawNews(L, x, y, w, h) {
    const C = UI.C;
    Gfx.panel(x, y, w, h, {});
    const vx = x + 66;
    Font.draw('LAST GAME', x + 8, y + 5, C.dim);
    const lg = L.user.lastGame;
    if (!lg) Font.draw('FIRST GAME OF THE SEASON COMING UP!', vx, y + 5, '#c8cce0');
    else {
      const res = (lg.won ? 'W ' : 'L ') + lg.us + '-' + lg.them + (lg.ot ? ' OT' : '');
      Font.draw(res, vx, y + 5, lg.won ? C.good : C.bad);
      Font.draw((lg.home ? 'VS ' : '@ ') + lg.opp, vx + Font.measure(res) + 6, y + 5, '#ffffff');
      const p = lg.best && L.players[lg.best.pid];
      if (p) Font.draw(`${p.last.toUpperCase()} ${lg.best.pts}P ${lg.best.reb}R ${lg.best.ast}A`, x + w - 8, y + 5, '#c8cce0', { align: 'right' });
    }
    Gfx.hline(x + 6, y + 15, w - 12, '#262f5e');
    const items = this.newsItems(L);
    const it = items[Math.floor(this.t / 6) % items.length];
    Font.draw(it.tip ? 'TIP' : 'NEWS', x + 8, y + 19, it.tip ? C.blue : C.bad);
    const lines = U.wrapText(it.text, Math.floor((w - 74) / 6));
    lines.slice(0, 2).forEach((l, i) => Font.draw(i === 1 && lines.length > 2 ? Font.fit(l + ' ' + lines[2], w - 74) : l, vx, y + 19 + i * 9, '#c8cce0'));
  },
  // the latest league headlines, with a coaching tip first
  newsItems(L) {
    const TIPS = [
      'OPEN SHOTS GO IN FAR MORE OFTEN - MOVE THE BALL',
      'SPEND CC ON THE TRAINING CENTER TO GROW YOUNG PLAYERS FASTER',
      'UNHAPPY PLAYERS HURT CHEMISTRY - GIVE THEM MINUTES OR A TEAM DINNER',
      'RIVALRY WINS PAY EXTRA COACH CREDITS',
      'UPGRADE SCOUTING TO SEE DRAFT PROSPECTS CLEARLY',
      'PERFECT RELEASES (GREEN) ADD A BIG BOOST TO YOUR SHOT',
      'TRADE OFFERS FROM OTHER TEAMS SHOW UP IN YOUR INBOX',
      'NEW TO THE GAME? TRY THE TUTORIAL FROM THE TITLE SCREEN',
      'SET YOUR GAME PLAN ON GAME DAY - RUN & GUN, POUND INSIDE, PRESSURE D',
      'TRAILING LATE? SWIPE AT THE BALL TO FOUL AND STOP THE CLOCK',
      'SHARPEN YOUR NERVES IN CLUTCH TIME ON THE TITLE SCREEN',
      'BACK UP YOUR CAREER FROM SETTINGS BEFORE CLEARING BROWSER DATA',
    ];
    const tip = { tip: true, text: TIPS[Math.floor(L.day + L.year) % TIPS.length] };
    return [tip].concat(L.news.slice(0, 3).map(n => ({ text: n.text })));
  },

  // ---------- menu ----------
  drawMenu(L, x, y, w, h) {
    const unread = Career.unread(L);
    const trades = L.phase === 'regular' && L.day < L.tradeDeadlineDay;
    const groups = [
      ['MY TEAM', [['roster', 'ROSTER'], ['inbox', 'INBOX', unread], ['office', 'FRONT OFFICE']]],
      ['PLAYER MOVES', [['trade', 'TRADES', 0, !trades], ['freeagents', 'FREE AGENTS'], ['draftscout', 'DRAFT SCOUTING']]],
      ['LEAGUE', [['standings', 'STANDINGS'], ['schedule', 'SCHEDULE'], ['leaders', 'LEAGUE STATS'], ['history', 'HISTORY']]],
    ];
    Gfx.panel(x, y, w, h, {});
    let yy = y + 5;
    for (const [group, items] of groups) {
      Font.draw(group, x + 7, yy, UI.C.dim);
      const gw = Font.measure(group);
      Gfx.hline(x + 11 + gw, yy + 3, w - 18 - gw, '#2a3264');
      yy += 11;
      for (const [id, label, badge, disabled] of items) {
        // the tap area fills the whole row pitch (easier on a tablet); the row itself is drawn 15px tall
        const draw = (bx, by, bw, bh, st) => this.drawMenuItem(bx, by, bw, 15, label, st, badge, disabled);
        if (UI.button('hub_' + id, x + 4, yy, w - 8, 17, label, { disabled, draw })) this.menu(id);
        yy += 17;
      }
      yy += 3;
    }
  },
  // a flat list row: lighter with an accent bar on the left when focused
  drawMenuItem(x, y, w, h, label, st, badge, disabled) {
    const C = UI.C;
    const on = (st.focus || st.hover) && !disabled;
    const oy = st.down ? 1 : 0;
    Gfx.rect(x, y + oy, w, h, disabled ? '#141932' : on ? '#2c3876' : '#1d2449');
    if (on) Gfx.rect(x, y + oy, 2, h, C.accent);
    Font.draw(label, x + 8, y + 4 + oy, disabled ? C.dark : on ? '#ffffff' : '#d0d5ee', { shadow: '#05060d' });
    if (badge) {
      const s = String(badge), bw = Math.max(9, Font.measure(s) + 5);
      Gfx.rect(x + w - bw - 3, y + 3 + oy, bw, 8, C.bad);
      Font.draw(s, x + w - 3 - Math.floor(bw / 2), y + 4 + oy, '#ffffff', { align: 'center' });
    }
  },
  // bottom row: save & quit and settings on the left, the season on the right
  drawFooter(L, x, y) {
    const C = UI.C;
    if (UI.button('hub_quit', x, y, 74, 15, 'SAVE & QUIT', { style: 'ghost' })) this.menu('quit');
    if (UI.button('hub_settings', x + 78, y, 62, 15, 'SETTINGS', { style: 'ghost' })) this.menu('settings');
    let right = x + 468;
    if (L.phase === 'regular') {
      const left = L.tradeDeadlineDay - L.day;
      const dl = left > 0 ? 'TRADE DEADLINE IN ' + U.plural(left, 'GAME') : 'TRADE DEADLINE PASSED';
      Font.draw(dl, right, y + 4, left > 0 && left <= 3 ? C.gold : C.dark, { align: 'right' });
      right -= Font.measure(dl) + 14;
    }
    Font.draw(`SEASON ${L.year}-${String(L.year + 1).slice(2)}`, right, y + 4, C.dark, { align: 'right' });
  },
  menu(id) {
    if (id === 'quit') { Game.save(); UI.toast('GAME SAVED'); Game.league = null; Game.go('title'); return; }
    if (id === 'trade') { Game.go('trade'); return; }
    Game.go(id, { back: 'hub' });
  },

  simOne() {
    const L = Game.league;
    const out = recordUserGame(L, null);
    if (out && out.userRes) Game.go('postgame', { result: out.userRes, simmed: true, g: out.userGame });
    else Game.goHome();
  },
  simMany(n) {
    const L = Game.league;
    let played = 0;
    for (let i = 0; i < n && L.phase === 'regular'; i++) {
      const res = League.playDay(L, null);
      if (res && res.userRes) played++;
      if (L.user.pressQueue) L.user.pressQueue = null;
      if (AllStar.pending(L)) break;
    }
    Game.save();
    // say how many really went by (the All-Star break or the end of the season can stop it early)
    if (played) UI.toast('SIMULATED ' + U.plural(played, 'GAME'));
    Game.goHome();
  },
  simPlayoffs(toEnd) {
    const L = Game.league;
    let guard = 0;
    if (toEnd) {
      while (L.phase === 'playoffs' && guard++ < 400) League.playoffDay(L, null);
    } else {
      // advance until the user has a game again or playoffs end
      while (L.phase === 'playoffs' && !League.userGameToday(L) && guard++ < 400) {
        const before = L.playoffs.round;
        League.playoffDay(L, null);
        if (L.playoffs && L.playoffs.round !== before) break;
      }
    }
    L.user.pressQueue = null;
    Game.save();
    Game.goHome();
  },
};
