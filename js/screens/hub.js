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
  draw() {
    const L = Game.league;
    if (!L || L.phase === 'offseason') return;
    const S = Gfx.safe;
    const ut = L.teams[L.user.teamId];
    Scr.bg(ut);
    const rank = League.confRank(L, ut);
    Scr.header(League.teamName(ut).toUpperCase(), { sub: `${ut.w}-${ut.l}  ${U.ordinal(rank)} ${ut.conf === 'E' ? 'EAST' : 'WEST'}` });
    const lx = S.x + 6, rx = S.x + 244;
    this.drawGameCard(L, lx, S.y + 26, 232, 92);
    this.drawLastGame(L, lx, S.y + 122, 232);
    this.drawMeters(L, lx, S.y + 140, 232, 62);
    this.drawMenu(L, rx, S.y + 26);
    this.drawStandings(L, rx, S.y + 168, 230, 78);
    this.drawTicker(L, S.y + 206, lx, 232);
    // season label
    Font.draw(`SEASON ${L.year}-${String(L.year + 1).slice(2)}`, S.x + 6, S.y + 258, '#4a5280');
    if (L.phase === 'regular') {
      const left = L.tradeDeadlineDay - L.day;
      Font.draw(left > 0 ? 'TRADE DEADLINE IN ' + U.plural(left, 'GAME') : 'TRADE DEADLINE PASSED', S.x + 474, S.y + 258, left > 0 && left <= 3 ? '#ffd23f' : '#4a5280', { align: 'right' });
    }
  },
  drawGameCard(L, x, y, w, h) {
    if (AllStar.pending(L)) {
      Gfx.panel(x, y, w, h, { title: 'ALL-STAR WEEKEND', titleColor: '#ffd23f' });
      // twinkling stars beside the button, clear of the text
      for (let i = 0; i < 5; i++) Font.draw('\u2605', x + w - 18 - i * 13, y + h - 21 + (i % 2) * 5 + Math.round(Math.sin(this.t * 3 + i) * 2), i % 2 ? '#ffd23f' : '#ffffff');
      const mine = L.allStar.east.concat(L.allStar.west).map(id => L.players[id]).filter(p => p && p.teamId === L.user.teamId);
      Font.draw('THE BEST OF THE EAST AND WEST', x + 10, y + 20, '#ffffff');
      Font.draw('MEET THIS WEEKEND.', x + 10, y + 30, '#ffffff');
      Font.draw(mine.length ? 'YOUR ALL-STARS: ' + mine.map(p => p.last.toUpperCase()).join(', ').slice(0, 26) : 'NO SELECTIONS FOR YOUR TEAM', x + 10, y + 44, mine.length ? '#ffd23f' : '#8a92b8');
      if (UI.button('hub_allstar', x + 8, y + h - 24, 150, 18, 'ALL-STAR GAME \u25B6', { style: 'primary', autofocus: true })) Game.go('allstar');
      return;
    }
    const g = League.userGameToday(L);
    const ut = L.teams[L.user.teamId];
    let title;
    if (L.phase === 'regular') title = `NEXT GAME  ·  ${L.day + 1} OF ${L.schedule.length}`;
    else title = 'PLAYOFFS  ·  ' + League.roundName(L, L.playoffs.round);
    Gfx.panel(x, y, w, h, { title });
    if (g) {
      const home = g.h === ut.id;
      const opp = L.teams[home ? g.a : g.h];
      const b = Sprites.badge(opp, 2);
      Gfx.ctx.drawImage(b, x + 10, y + 20);
      Font.draw(home ? 'VS' : '@', x + 16 + b.width, y + 22, '#ffd23f', { scale: 2 });
      const nx = x + 46 + b.width, nw = x + w - 6 - nx;
      Font.draw(Font.fit(opp.city.toUpperCase(), nw), nx, y + 20, '#8a92b8');
      Font.draw(Font.fit(opp.name.toUpperCase(), nw), nx, y + 30, '#ffffff');
      Font.draw(`${opp.w}-${opp.l}  ${U.ordinal(League.confRank(L, opp))} ${opp.conf === 'E' ? 'EAST' : 'WEST'}`, nx, y + 40, '#8a92b8');
      UI.stars(x + 12, y + 50, teamStars(L, opp));
      if (League.isRival(L, ut.id, opp.id)) {
        const blink = Math.floor(this.t * 2) % 2 === 0;
        Gfx.rect(x + 56, y + 49, 40, 9, blink ? '#c0262f' : '#8a1b25');
        Font.draw('RIVAL', x + 76, y + 50, '#ffffff', { align: 'center' });
      }
      if (L.phase === 'playoffs') {
        const s = League.userSeries(L);
        const mine = s.hi === ut.id ? s.wh : s.wl, theirs = s.hi === ut.id ? s.wl : s.wh;
        Font.draw(`SERIES ${mine}-${theirs}  ·  BEST OF ${s.bestOf}`, x + w - 8, y + 50, mine > theirs ? '#3ddc84' : mine < theirs ? '#ff4d5e' : '#ffffff', { align: 'right' });
      } else {
        const streak = ut.streak > 0 ? 'W' + ut.streak : ut.streak < 0 ? 'L' + (-ut.streak) : '-';
        if (ut.w + ut.l === 0) Font.draw('SEASON OPENER', x + w - 8, y + 50, '#8a92b8', { align: 'right' });
        else Font.draw('STREAK ' + streak, x + w - 8, y + 50, ut.streak > 0 ? '#3ddc84' : ut.streak < 0 ? '#ff4d5e' : '#8a92b8', { align: 'right' });
      }
      if (UI.button('hub_play', x + 8, y + h - 24, 110, 18, 'PLAY ▶', { style: 'primary', autofocus: true })) Game.go('pregame');
      if (UI.button('hub_sim', x + 122, y + h - 24, 50, 18, 'SIM', {})) this.simOne();
      if (L.phase === 'regular' && UI.button('hub_sim5', x + 176, y + h - 24, 48, 18, 'SIM 5', {})) this.simMany(5);
    } else if (L.phase === 'playoffs') {
      const alive = League.userAlive(L);
      const s = League.userSeries(L);
      let msg;
      if (s && s.done && s.winner === ut.id) msg = 'SERIES WON! WAITING FOR THE NEXT ROUND.';
      else if (!L.user.madePlayoffs) msg = 'YOU MISSED THE PLAYOFFS. THE TITLE CHASE GOES ON WITHOUT YOU.';
      else msg = 'YOUR SEASON IS OVER. THE PLAYOFFS CONTINUE.';
      U.wrapText(msg, 36).forEach((l, i) => Font.draw(l, x + 10, y + 22 + i * 10, '#c8cce0'));
      if (UI.button('hub_cont', x + 8, y + h - 24, 140, 18, alive || (s && s.done && s.winner === ut.id) ? 'CONTINUE ▶' : 'SIM TO FINALS ▶', { style: 'primary', autofocus: true })) this.simPlayoffs(!(s && s.done && s.winner === ut.id));
      if (UI.button('hub_bracket', x + 152, y + h - 24, 72, 18, 'BRACKET', {})) Game.go('bracket');
    }
  },
  drawLastGame(L, x, y, w) {
    const lg = L.user.lastGame;
    if (!lg) { Font.draw('FIRST GAME OF THE SEASON COMING UP!', x + 2, y + 4, '#8a92b8'); return; }
    const res = (lg.won ? 'W ' : 'L ') + lg.us + '-' + lg.them + (lg.ot ? ' OT' : '');
    Font.draw('LAST:', x + 2, y + 2, '#8a92b8');
    Font.draw(res, x + 32, y + 2, lg.won ? '#3ddc84' : '#ff4d5e');
    Font.draw((lg.home ? 'VS ' : '@ ') + lg.opp, x + 36 + Font.measure(res), y + 2, '#ffffff');
    if (lg.best) {
      const p = L.players[lg.best.pid];
      if (p) Font.draw(`${p.last.toUpperCase()} ${lg.best.pts}P ${lg.best.reb}R ${lg.best.ast}A`, x + w - 2, y + 2, '#c8cce0', { align: 'right' });
    }
  },
  drawMeters(L, x, y, w, h) {
    const u = L.user;
    Gfx.panel(x, y, w, h, {});
    Scr.meter(x + 8, y + 7, w - 16, 'FANS', u.fan);
    Scr.meter(x + 8, y + 18, w - 16, 'OWNER', u.owner, u.owner < 30 ? '#ff4d5e' : null);
    Scr.meter(x + 8, y + 29, w - 16, 'CHEMISTRY', u.chem);
    Font.draw('GOAL:', x + 8, y + 42, '#8a92b8');
    Font.draw(Font.fit(u.expectation ? u.expectation.text : '', w - 50), x + 40, y + 42, '#ffd23f');
    const pay = League.payroll(L, L.teams[u.teamId]);
    Font.draw('PAYROLL ' + U.money(pay) + ' / ' + U.money(League.CAP), x + 8, y + 52, pay > League.CAP ? '#ff4d5e' : '#8a92b8');
  },
  drawMenu(L, x, y) {
    const unread = Career.unread(L);
    const trades = L.phase === 'regular' && L.day < L.tradeDeadlineDay;
    const items = [
      ['roster', 'ROSTER'], ['standings', 'STANDINGS'],
      ['schedule', 'SCHEDULE'], ['leaders', 'LEAGUE STATS'],
      ['inbox', 'INBOX', unread], ['office', 'FRONT OFFICE'],
      ['trade', 'TRADES', 0, !trades], ['freeagents', 'FREE AGENTS'],
      ['draftscout', 'DRAFT SCOUTING'], ['history', 'HISTORY'],
      ['settings', 'SETTINGS'], ['quit', 'SAVE & QUIT'],
    ];
    items.forEach(([id, label, badge, disabled], i) => {
      const bx = x + (i % 2) * 116, by = y + Math.floor(i / 2) * 23;
      if (UI.button('hub_' + id, bx, by, 112, 19, label, { badge: badge || 0, disabled, style: id === 'quit' ? 'ghost' : 'normal' })) this.menu(id);
    });
  },
  menu(id) {
    if (id === 'quit') { Game.save(); UI.toast('GAME SAVED'); Game.league = null; Game.go('title'); return; }
    if (id === 'trade') { Game.go('trade'); return; }
    Game.go(id, { back: 'hub' });
  },
  drawStandings(L, x, y, w, h) {
    const ut = L.teams[L.user.teamId];
    const st = League.standings(L, ut.conf);
    Gfx.panel(x, y, w, h, { title: (ut.conf === 'E' ? 'EAST' : 'WEST') + ' STANDINGS' });
    const idx = st.indexOf(ut);
    let rows = st.slice(0, 5);
    if (idx >= 5) rows = st.slice(0, 4).concat([ut]);
    rows.forEach((t, i) => {
      const r = st.indexOf(t) + 1;
      const yy = y + 17 + i * 11;
      const me = t === ut;
      if (me) Gfx.rect(x + 3, yy - 2, w - 6, 10, '#2a3570');
      Font.draw(r + '.', x + 8, yy, r <= L.settings.playoffTeams ? '#3ddc84' : '#8a92b8');
      Font.draw(t.abbr + ' ' + t.name.toUpperCase(), x + 24, yy, me ? '#ffd23f' : '#ffffff');
      Font.draw(t.w + '-' + t.l, x + w - 8, yy, '#ffffff', { align: 'right' });
    });
  },
  drawTicker(L, y, x, w) {
    const TIPS = [
      'TIP: OPEN SHOTS GO IN FAR MORE OFTEN - MOVE THE BALL',
      'TIP: SPEND CC ON THE TRAINING CENTER TO GROW YOUNG PLAYERS FASTER',
      'TIP: UNHAPPY PLAYERS HURT CHEMISTRY - GIVE THEM MINUTES OR A TEAM DINNER',
      'TIP: RIVALRY WINS PAY EXTRA COACH CREDITS',
      'TIP: UPGRADE SCOUTING TO SEE DRAFT PROSPECTS CLEARLY',
      'TIP: PERFECT RELEASES (GREEN) ADD A BIG BOOST TO YOUR SHOT',
      'TIP: TRADE OFFERS FROM OTHER TEAMS SHOW UP IN YOUR INBOX',
      'TIP: NEW TO THE GAME? TRY THE TUTORIAL FROM THE TITLE SCREEN',
      'TIP: SET YOUR GAME PLAN ON GAME DAY - RUN & GUN, POUND INSIDE, PRESSURE D',
      'TIP: TRAILING LATE? SWIPE AT THE BALL TO FOUL AND STOP THE CLOCK',
      'TIP: SHARPEN YOUR NERVES IN CLUTCH TIME ON THE TITLE SCREEN',
      'TIP: BACK UP YOUR CAREER FROM SETTINGS BEFORE CLEARING BROWSER DATA',
    ];
    const tip = TIPS[Math.floor(L.day + L.year) % TIPS.length];
    const news = [tip].concat(L.news.slice(0, 8).map(n => n.text)).join('   ★   ');
    if (!news) return;
    Gfx.rect(x, y, w, 11, '#05060d');
    Gfx.rect(x + 1, y + 1, 30, 9, '#c0262f');
    Font.draw('NEWS', x + 4, y + 2, '#ffffff');
    const ctx = Gfx.ctx;
    ctx.save(); ctx.beginPath(); ctx.rect(x + 33, y + 1, w - 34, 9); ctx.clip();
    const tw = Font.measure(news) + 60;
    const off = Math.floor(this.t * 28) % tw;
    for (let xx = x + 33 - off; xx < x + w; xx += tw) Font.draw(news, xx, y + 2, '#c8cce0');
    ctx.restore();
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
