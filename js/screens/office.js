'use strict';
// =====================================================================
//  Front office: facilities, staff, team actions, finances
// =====================================================================

Screens.office = {
  enter(p) { this.p = p || {}; this.tab = this.tab || 0; Snd.playMusic('menu'); },
  draw() {
    const L = Game.league, S = Gfx.safe, u = L.user;
    const ut = L.teams[u.teamId];
    Scr.bg(ut);
    Scr.header('FRONT OFFICE');
    this.tab = UI.tabs('of_tabs', S.x + 6, S.y + 24, 360, 12, ['FACILITIES', 'STAFF', 'TEAM ACTIONS', 'FINANCES'], this.tab);
    const y = S.y + 42;
    if (this.tab === 0) this.facilities(L, S, y);
    else if (this.tab === 1) this.staff(L, S, y);
    else if (this.tab === 2) this.actions(L, S, y);
    else this.finances(L, S, y);
    if (Scr.backButton()) Game.go(this.p.back || 'hub');
  },
  facilities(L, S, y) {
    const u = L.user;
    const keys = ['arena', 'training', 'medical', 'scouting'];
    keys.forEach((k, i) => {
      const f = Career.FAC[k];
      const lvl = u.facilities[k];
      const by = y + i * 50;
      Gfx.panel(S.x + 6, by, 468, 46, {});
      Font.draw(f.name, S.x + 16, by + 8, '#ffffff', { scale: 1 });
      for (let j = 0; j < 5; j++) {
        Gfx.rect(S.x + 16 + j * 14, by + 20, 12, 8, '#05060d');
        Gfx.rect(S.x + 17 + j * 14, by + 21, 10, 6, j < lvl ? '#ffd23f' : '#1e2650');
      }
      Font.draw('LEVEL ' + lvl, S.x + 92, by + 20, '#8a92b8');
      Font.draw(f.desc[0], S.x + 150, by + 10, '#c8cce0');
      Font.draw(f.desc[1], S.x + 150, by + 20, '#8a92b8');
      Font.draw(this.facEffect(k, lvl), S.x + 150, by + 31, '#3ddc84');
      if (lvl < 5) {
        const cost = Career.FAC_COST[lvl + 1];
        if (UI.button('fac_' + k, S.x + 380, by + 14, 86, 18, 'UPGRADE ' + cost + 'CC', { style: u.cc >= cost ? 'primary' : 'normal', disabled: u.cc < cost })) {
          if (Career.upgradeFacility(L, k)) { Snd.coin(); UI.toast(f.name + ' UPGRADED TO LEVEL ' + (lvl + 1)); Game.save(); }
        }
      } else Font.draw('MAXED', S.x + 423, by + 19, '#ffd23f', { align: 'center' });
    });
  },
  facEffect(k, lvl) {
    const pct = v => (v > 0 ? '+' : '') + v + '%';
    switch (k) {
      case 'arena': return 'HOME SHOOTING +' + (0.4 + (lvl - 1) * 0.2).toFixed(1) + '%  ·  FAN GROWTH ' + pct((lvl - 2) * 15);
      case 'training': return 'DEVELOPMENT BONUS +' + ((lvl - 1) * 0.35).toFixed(2) + ' OVR/YR' + (lvl >= 4 ? '  ·  TRAINING +1' : '');
      case 'medical': return 'INJURY LENGTH ' + Math.round(([1.3, 1.0, 0.85, 0.7, 0.55][lvl - 1]) * 100) + '%  ·  BENCH RECOVERY ' + pct((lvl - 2) * 6);
      case 'scouting': return 'PROSPECT RATING RANGE +/-' + [9, 7, 5, 3, 1][lvl - 1];
    }
    return '';
  },
  staff(L, S, y) {
    const u = L.user;
    const roles = ['off', 'def', 'dev'];
    roles.forEach((role, i) => {
      const R = Career.STAFF_ROLES[role];
      const cur = u.staff[role];
      const bx = S.x + 6 + i * 158;
      Gfx.panel(bx, y, 152, 200, { title: R.name });
      Gfx.ctx.drawImage(Sprites.coachIcon(L.teams[u.teamId].pri), bx + 8, y + 18);
      Font.draw(Font.fit(cur.name.toUpperCase(), 100), bx + 46, y + 20, '#ffffff');
      UI.stars(bx + 46, y + 32, cur.stars);
      Font.draw('AGE ' + cur.age, bx + 46, y + 42, '#8a92b8');
      U.wrapText(R.desc, 22).forEach((l, j) => Font.draw(l, bx + 8, y + 56 + j * 9, '#c8cce0'));
      Font.draw('AVAILABLE', bx + 8, y + 82, '#ffd23f');
      const pool = u.staffPool[role] || [];
      pool.forEach((c, j) => {
        const cy = y + 94 + j * 34;
        const cost = Career.staffCost(c.stars);
        if (UI.button('st_' + role + j, bx + 6, cy, 140, 30, null, {
          disabled: u.cc < cost,
          draw: (x, yy, w, h, st) => {
            UI.drawButton(x, yy, w, h, null, st, { disabled: u.cc < cost });
            Font.draw(Font.fit(c.name.toUpperCase(), 90), x + 5, yy + 5, '#ffffff');
            UI.stars(x + 5, yy + 15, c.stars);
            Font.draw(cost + 'CC', x + w - 5, yy + 16, u.cc >= cost ? '#ffd23f' : '#ff4d5e', { align: 'right' });
          },
        })) {
          UI.openModal({
            title: 'HIRE COACH?', text: `HIRE ${c.name.toUpperCase()} (${c.stars} STARS) AS ${R.name} FOR ${cost} CC? ${cur.name.toUpperCase()} WILL BE LET GO.`,
            buttons: [{ label: 'HIRE', style: 'primary', action: () => { if (Career.hireStaff(L, role, j)) { Snd.coin(); UI.toast('NEW ' + R.name + ' HIRED'); Game.save(); } } }, { label: 'CANCEL' }],
          });
        }
      });
    });
    Font.draw('THE CANDIDATE POOL REFRESHES EVERY SEASON', S.x + 474, S.y + 254, '#4a5280', { align: 'right' });
  },
  actions(L, S, y) {
    const u = L.user;
    const now = L.day + L.year * 1000;
    const items = [
      { id: 'dinner', name: 'TEAM DINNER', cost: 5, desc: 'ALL PLAYERS +7 MORALE, CHEMISTRY +5', cd: 5, last: u.dinnerDay, fn: () => Career.teamDinner(L) },
      { id: 'promo', name: 'PROMO NIGHT', cost: 4, desc: 'FREE T-SHIRTS AND HOT DOGS. FANS +6', cd: 5, last: u.promoDay, fn: () => Career.promoNight(L) },
    ];
    items.forEach((it, i) => {
      const by = y + i * 56;
      Gfx.panel(S.x + 6, by, 468, 50, {});
      Font.draw(it.name, S.x + 16, by + 10, '#ffffff', { scale: 2 });
      Font.draw(it.desc, S.x + 16, by + 30, '#8a92b8');
      const wait = it.cd - (now - it.last);
      const ok = wait <= 0 && u.cc >= it.cost;
      if (UI.button('act_' + it.id, S.x + 360, by + 15, 104, 20, wait > 0 ? 'IN ' + U.plural(wait, 'GAME') : 'DO IT: ' + it.cost + 'CC', { style: ok ? 'primary' : 'normal', disabled: !ok })) {
        if (it.fn()) { Snd.coin(); UI.toast(it.name + ' WAS A HIT!'); Game.save(); }
      }
    });
    // team mood summary
    const ros = League.roster(L, L.teams[u.teamId]);
    const unhappy = ros.filter(p => p.morale < 35);
    const by = y + 120;
    Gfx.panel(S.x + 6, by, 468, 80, { title: 'LOCKER ROOM' });
    Scr.meter(S.x + 16, by + 20, 200, 'CHEMISTRY', u.chem);
    Scr.meter(S.x + 16, by + 32, 200, 'AVG MORALE', ros.reduce((s, p) => s + p.morale, 0) / Math.max(1, ros.length));
    Font.draw('LEADERS: ' + (ros.filter(p => p.pers === 'Leader').map(p => p.last.toUpperCase()).join(', ') || 'NONE'), S.x + 16, by + 46, '#3ddc84');
    Font.draw('UNHAPPY: ' + (unhappy.map(p => p.last.toUpperCase()).join(', ') || 'NOBODY'), S.x + 16, by + 58, unhappy.length ? '#ff9f43' : '#8a92b8');
    Font.draw('CHEMISTRY GIVES A SMALL SHOOTING BOOST', S.x + 250, by + 22, '#4a5280');
    Font.draw('ON THE COURT AND IN SIMULATED GAMES.', S.x + 250, by + 32, '#4a5280');
  },
  finances(L, S, y) {
    const u = L.user, t = L.teams[u.teamId];
    const ros = League.roster(L, t).slice().sort((a, b) => b.contract.salary - a.contract.salary);
    const pay = League.payroll(L, t);
    Gfx.panel(S.x + 6, y, 180, 200, { title: 'SALARY CAP' });
    let ly = y + 20;
    const line = (k, v, c = '#ffffff') => { Font.draw(k, S.x + 14, ly, '#8a92b8'); Font.draw(v, S.x + 178, ly, c, { align: 'right' }); ly += 11; };
    line('SALARY CAP', U.money(League.CAP));
    line('PAYROLL', U.money(pay), pay > League.CAP ? '#ff4d5e' : '#ffffff');
    line('CAP SPACE', U.money(League.CAP - pay), pay > League.CAP ? '#ff4d5e' : '#3ddc84');
    line('ROSTER', t.lineup.length + ' / ' + League.ROSTER_MAX);
    ly += 6;
    U.wrapText('OVER THE CAP YOU CAN STILL RE-SIGN YOUR OWN PLAYERS AND SIGN MINIMUM DEALS, BUT TRADES MUST MATCH SALARIES.', 26).forEach(l => { Font.draw(l, S.x + 14, ly, '#4a5280'); ly += 9; });
    ly += 6;
    line('COACH CREDITS', u.cc + ' CC', '#ffd23f');
    line('CAREER RECORD', u.totalW + '-' + u.totalL);
    const cols = [
      { label: 'PLAYER', w: 120, get: p => Players.shortName(p).toUpperCase() },
      { label: 'OVR', w: 28, align: 'right', get: p => p.ovr, color: p => UI.ratingColor(p.ovr) },
      { label: 'SALARY', w: 50, align: 'right', get: p => U.money(p.contract.salary) },
      { label: 'YRS', w: 26, align: 'right', get: p => p.contract.years },
      { label: 'VALUE', w: 50, align: 'right', get: p => { const f = Players.marketSalary(p); return p.contract.salary <= f * 0.85 ? 'BARGAIN' : p.contract.salary > f * 1.3 ? 'OVERPAID' : 'FAIR'; }, color: p => { const f = Players.marketSalary(p); return p.contract.salary <= f * 0.85 ? '#3ddc84' : p.contract.salary > f * 1.3 ? '#ff4d5e' : '#8a92b8'; } },
    ];
    const c = Scr.table('fin_tbl', S.x + 192, y, 282, 200, cols, ros, { rowH: 12 });
    if (c >= 0) Game.go('player', { pid: ros[c].id, back: 'office', backParams: this.p });
  },
};
