'use strict';
// =====================================================================
//  Roster management, player card, other team rosters
// =====================================================================

const ROLE = ['PG', 'SG', 'SF', 'PF', 'C'];
function roleLabel(i) { return i < 5 ? ROLE[i] : i === 5 ? '6TH' : 'BN'; }
function pct(m, a) { return a > 0 ? (m / a * 100).toFixed(0) : '-'; }
function perG(s, k) { return s.gp ? (s[k] / s.gp).toFixed(1) : '-'; }

function rosterColumns(tab, L, opts = {}) {
  const role = { label: '', w: 22, get: (r) => r.injury ? 'INJ' : roleLabel(r._i), color: (r) => r.injury ? '#ff4d5e' : r._i < 5 ? '#ffd23f' : '#8a92b8' };
  const name = { label: 'NAME', w: opts.nameW || 100, get: (r) => (r.first[0] + '. ' + r.last).toUpperCase() };
  const pos = { label: 'POS', w: 22, get: (r) => r.pos, color: () => '#8a92b8' };
  const age = { label: 'AGE', w: 22, align: 'right', get: (r) => r.age };
  const ovr = { label: 'OVR', w: 26, align: 'center', draw: (r, x, y) => Scr.ovrBox(x + 2, y + 1, r.ovr) };
  const rat = (k, label) => ({ label, w: 24, align: 'right', get: (r) => r.r[k], color: (r) => UI.ratingColor(r.r[k]) });
  if (tab === 0) {
    return [role, name, pos, age, ovr,
      { label: 'POT', w: 24, align: 'center', get: (r) => Scr.potGrade(r), color: () => '#b07cff' },
      rat('ins', 'INS'), rat('mid', 'MID'), rat('thr', '3PT'), rat('pas', 'PAS'), rat('hnd', 'HND'),
      { label: 'DEF', w: 24, align: 'right', get: (r) => Math.round((r.r.pdef + r.r.idef) / 2), color: (r) => UI.ratingColor(Math.round((r.r.pdef + r.r.idef) / 2)) },
      rat('reb', 'REB'), rat('ath', 'ATH'),
    ];
  }
  if (tab === 1) {
    return [role, name, pos,
      { label: 'GP', w: 20, align: 'right', get: (r) => r.stats.gp },
      { label: 'MIN', w: 26, align: 'right', get: (r) => perG(r.stats, 'min') },
      { label: 'PTS', w: 28, align: 'right', get: (r) => perG(r.stats, 'pts'), color: () => '#ffd23f' },
      { label: 'REB', w: 28, align: 'right', get: (r) => r.stats.gp ? ((r.stats.oreb + r.stats.dreb) / r.stats.gp).toFixed(1) : '-' },
      { label: 'AST', w: 28, align: 'right', get: (r) => perG(r.stats, 'ast') },
      { label: 'STL', w: 26, align: 'right', get: (r) => perG(r.stats, 'stl') },
      { label: 'BLK', w: 26, align: 'right', get: (r) => perG(r.stats, 'blk') },
      { label: 'FG%', w: 26, align: 'right', get: (r) => pct(r.stats.fgm, r.stats.fga) },
      { label: '3P%', w: 26, align: 'right', get: (r) => pct(r.stats.tpm, r.stats.tpa) },
      { label: 'FT%', w: 26, align: 'right', get: (r) => pct(r.stats.ftm, r.stats.fta) },
    ];
  }
  return [role, name, pos, age, ovr,
    { label: 'SALARY', w: 46, align: 'right', get: (r) => U.money(r.contract.salary), color: (r) => r.contract.salary > Players.marketSalary(r) * 1.25 ? '#ff9f43' : '#ffffff' },
    { label: 'YRS', w: 24, align: 'right', get: (r) => r.contract.years, color: (r) => r.contract.years <= 1 ? '#ffd23f' : '#ffffff' },
    { label: 'MORALE', w: 54, draw: (r, x, y) => UI.bar(x + 2, y + 3, 44, 4, r.morale / 100, r.morale >= 60 ? '#3ddc84' : r.morale >= 35 ? '#ffd23f' : '#ff4d5e') },
    { label: 'PERSONALITY', w: 70, get: (r) => r.pers.toUpperCase(), color: (r) => r.pers === 'Diva' || r.pers === 'Hothead' ? '#ff9f43' : r.pers === 'Leader' ? '#3ddc84' : '#8a92b8' },
    { label: 'STATUS', w: 60, get: (r) => r.injury ? 'OUT ' + r.injury.games + 'G' : r.morale < 25 ? 'UNHAPPY' : 'OK', color: (r) => r.injury ? '#ff4d5e' : r.morale < 25 ? '#ff9f43' : '#3ddc84' },
  ];
}

Screens.roster = {
  enter(p) {
    this.p = p || {};
    this.tab = this.tab || 0;
    this.swap = false; this.sel = -1;
    Snd.playMusic('menu');
  },
  draw() {
    const L = Game.league, S = Gfx.safe;
    const t = L.teams[L.user.teamId];
    Scr.bg(t);
    const ros = League.roster(L, t);
    Scr.header('ROSTER', { sub: `${ros.length}/${League.ROSTER_MAX}  ·  PAYROLL ${U.money(League.payroll(L, t))} / ${U.money(League.CAP)}` });
    this.tab = UI.tabs('ros_tabs', S.x + 6, S.y + 24, 240, 12, ['RATINGS', 'STATS', 'CONTRACTS'], this.tab);
    const rows = ros.map((p, i) => Object.assign(Object.create(p), { _i: i }));
    const cols = rosterColumns(this.tab, L);
    const clicked = Scr.table('ros_tbl', S.x + 6, S.y + 40, 468, 204, cols, rows, {
      rowH: 13,
      selected: (r, i) => this.swap && i === this.sel,
      highlight: (r, i) => i === 5 ? null : null,
    });
    // starters divider
    if (clicked >= 0) {
      if (this.swap) this.swapPick(clicked);
      else Game.go('player', { pid: ros[clicked].id, list: ros.map(p => p.id), back: 'roster', backParams: this.p });
    }
    const by = S.y + 250;
    if (UI.button('ros_swap', S.x + 236, by, 80, 15, this.swap ? 'SWAP: ON' : 'SWAP SPOTS', { style: this.swap ? 'good' : 'normal' })) { this.swap = !this.swap; this.sel = -1; }
    const auto = L.user.autoLineup;
    if (UI.button('ros_auto', S.x + 320, by, 84, 15, auto ? 'AUTO LINEUP' : 'MANUAL', { style: auto ? 'good' : 'normal' })) {
      L.user.autoLineup = !auto;
      if (L.user.autoLineup) { League.autoLineup(L, t); UI.toast('BEST LINEUP SET'); }
      Game.save();
    }
    if (UI.button('ros_best', S.x + 408, by, 66, 15, 'BEST 5', {})) { League.autoLineup(L, t); Game.save(); UI.toast('BEST LINEUP SET'); }
    if (this.swap) Font.draw(this.sel < 0 ? 'PICK A PLAYER TO MOVE' : 'PICK A SPOT TO SWAP WITH', S.x + 70, by + 4, '#ffd23f');
    if (Scr.backButton()) Game.go(this.p.back || 'hub');
  },
  swapPick(i) {
    const L = Game.league, t = L.teams[L.user.teamId];
    if (this.sel < 0) { this.sel = i; return; }
    if (this.sel !== i) {
      const a = t.lineup[this.sel];
      t.lineup[this.sel] = t.lineup[i];
      t.lineup[i] = a;
      L.user.autoLineup = false;
      Snd.click();
      Game.save();
    }
    this.sel = -1;
  },
};

// ---------------------------------------------------------------
//  Player card
// ---------------------------------------------------------------
Screens.player = {
  enter(p) { this.p = p; this.view = 0; this.train = false; Snd.playMusic('menu'); },
  draw() {
    const L = Game.league || (this.p.L), S = Gfx.safe;
    const p = L.players[this.p.pid];
    if (!p) { Game.go(this.p.back || 'hub', this.p.backParams); return; }
    const team = p.teamId >= 0 ? L.teams[p.teamId] : null;
    const mine = L.user && p.teamId === L.user.teamId;
    Scr.bg(team);
    const status = p.teamId === -2 ? 'DRAFT PROSPECT' : p.teamId === -1 ? 'FREE AGENT' : team.city.toUpperCase() + ' ' + team.name.toUpperCase();
    Scr.header(Players.fullName(p).toUpperCase(), { team: team || undefined, noTeam: !team, sub: status });
    const y = S.y + 24;
    const prospect = p.teamId === -2;
    // ---- left: bio ----
    Gfx.panel(S.x + 6, y, 146, 222, {});
    const por = Sprites.portrait(p, team);
    Gfx.ctx.drawImage(por, S.x + 13, y + 8, 64, 64);
    Font.draw('#' + (p.num || '--'), S.x + 84, y + 10, '#ffd23f', { scale: 2 });
    Font.draw(p.pos, S.x + 84, y + 30, '#ffffff', { scale: 2 });
    Font.draw('AGE ' + p.age, S.x + 84, y + 50, '#c8cce0');
    // archetype gets the full panel width under the portrait
    Font.draw(Font.fit(p.arch.toUpperCase(), 134), S.x + 12, y + 77, '#8a92b8');
    let by = y + 89;
    const bl = (k, v, c = '#ffffff') => { Font.draw(k, S.x + 12, by, '#8a92b8'); Font.draw(v, S.x + 146, by, c, { align: 'right' }); by += 10; };
    bl('HEIGHT', U.height(p.height));
    bl('EXPERIENCE', p.exp ? U.plural(p.exp, 'YR') : 'ROOKIE');
    bl('FROM', p.college.toUpperCase().slice(0, 16));
    if (p.draft) bl('DRAFTED', p.draft.year + ' R' + p.draft.round + ' #' + p.draft.pick);
    bl('PERSONALITY', p.pers.toUpperCase(), p.pers === 'Diva' || p.pers === 'Hothead' ? '#ff9f43' : '#3ddc84');
    U.wrapText(Players.PERS_DESC[p.pers], 22).forEach(l => { Font.draw(l, S.x + 12, by, '#5a6290'); by += 9; }); by += 3;
    Font.draw('TRAITS', S.x + 12, by, '#8a92b8'); by += 10;
    const traits = prospect ? ['SCOUT TO REVEAL'] : Players.traits(p);
    if (!traits.length) { Font.draw('NONE', S.x + 12, by, '#4a5280'); by += 10; }
    traits.slice(0, Math.max(1, Math.min(6, Math.floor((y + 219 - by) / 11)))).forEach(tr => { Gfx.rect(S.x + 12, by - 1, Font.measure(tr) + 6, 9, '#23306a'); Font.draw(tr, S.x + 15, by, '#ffd23f'); by += 11; });
    // ---- middle: ratings ----
    const mx = S.x + 158, mw = 168;
    Gfx.panel(mx, y, mw, 222, { title: this.train ? 'TRAIN: PICK A RATING' : 'RATINGS', titleColor: this.train ? '#3ddc84' : undefined });
    Players.KEYS.forEach((k, i) => {
      const ry = y + 18 + i * 14.4;
      const v = p.r[k];
      const show = prospect ? null : v;
      if (this.train && mine) {
        const cost = Players.trainCost(p, k);
        if (UI.button('tr_' + k, mx + 6, ry - 2, mw - 12, 13, null, {
          draw: (bx, byy, bw, bh, st) => {
            UI.drawButton(bx, byy, bw, bh, null, st, {});
            Font.draw(Players.LABEL[k], bx + 4, byy + 3, '#c8cce0');
            Font.draw(String(v), bx + 104, byy + 3, UI.ratingColor(v), { align: 'right' });
            Font.draw('+' + cost + 'CC', bx + bw - 4, byy + 3, L.user.cc >= cost ? '#ffd23f' : '#ff4d5e', { align: 'right' });
          },
        })) this.doTrain(p, k);
      } else {
        Font.draw(Players.LABEL[k], mx + 8, ry, '#c8cce0');
        if (show == null) Font.draw('??', mx + mw - 8, ry, '#4a5280', { align: 'right' });
        else {
          UI.bar(mx + 84, ry + 1, 52, 5, v / 100, UI.ratingColor(v));
          Font.draw(String(v), mx + mw - 8, ry, UI.ratingColor(v), { align: 'right' });
        }
      }
    });
    // ---- right: summary ----
    const rx = S.x + 332, rw = 142;
    Gfx.panel(rx, y, rw, 110, {});
    Font.draw('OVR', rx + 10, y + 8, '#8a92b8');
    const ovrTxt = prospect ? Scr.scoutRange(p, 'ovr') : String(p.ovr);
    Font.draw(ovrTxt, rx + 10, y + 18, prospect ? '#ffffff' : UI.ratingColor(p.ovr), { scale: prospect ? 2 : 3 });
    Font.draw('POT', rx + 80, y + 8, '#8a92b8');
    Font.draw(prospect ? Scr.scoutRange(p, 'pot') : Scr.potGrade(p), rx + 80, y + 18, '#b07cff', { scale: prospect ? 1 : 3 });
    UI.stars(rx + 10, y + 44, Players.stars(prospect ? p.ovr : p.ovr));
    let ry2 = y + 58;
    const rl = (k, v, c = '#ffffff') => { Font.draw(k, rx + 8, ry2, '#8a92b8'); Font.draw(v, rx + rw - 8, ry2, c, { align: 'right' }); ry2 += 10; };
    if (p.teamId >= 0) rl('CONTRACT', U.money(p.contract.salary) + ' X ' + p.contract.years);
    else if (p.teamId === -1) rl('ASKING', U.money(p.contract.salary) + ' X ' + p.contract.years, '#ffd23f');
    else rl('RANK', '#' + (p.draftRank || '-'));
    if (!prospect) {
      Font.draw('MORALE', rx + 8, ry2, '#8a92b8');
      UI.bar(rx + 60, ry2 + 1, rw - 68, 5, p.morale / 100, p.morale >= 60 ? '#3ddc84' : p.morale >= 35 ? '#ffd23f' : '#ff4d5e'); ry2 += 10;
    }
    rl('STATUS', p.injury ? p.injury.name.slice(0, 13) : 'HEALTHY', p.injury ? '#ff4d5e' : '#3ddc84');
    if (p.injury) rl('OUT', U.plural(p.injury.games, 'GAME'), '#ff4d5e');
    // ---- stats box ----
    Gfx.panel(rx, y + 114, rw, 108, { title: this.view === 0 ? 'THIS SEASON' : 'CAREER' });
    if (this.view === 0) {
      const s = p.stats;
      let sy = y + 132;
      const sl = (k, v, c = '#ffffff') => { Font.draw(k, rx + 8, sy, '#8a92b8'); Font.draw(v, rx + rw - 8, sy, c, { align: 'right' }); sy += 10; };
      sl('GAMES', s.gp + (s.gs ? ' (' + s.gs + ' GS)' : ''));
      sl('POINTS', perG(s, 'pts'), '#ffd23f');
      sl('REBOUNDS', s.gp ? ((s.oreb + s.dreb) / s.gp).toFixed(1) : '-');
      sl('ASSISTS', perG(s, 'ast'));
      sl('STL / BLK', perG(s, 'stl') + ' / ' + perG(s, 'blk'));
      sl('FG / 3P', pct(s.fgm, s.fga) + '% / ' + pct(s.tpm, s.tpa) + '%');
      sl('FT', pct(s.ftm, s.fta) + '%');
      if (p.highs) sl('HIGH', p.highs.pts + ' PTS');
    } else {
      const tot = League.careerTotals(p);
      let sy = y + 132;
      const sl = (k, v, c = '#ffffff') => { Font.draw(k, rx + 8, sy, '#8a92b8'); Font.draw(v, rx + rw - 8, sy, c, { align: 'right' }); sy += 10; };
      sl('SEASONS', String(p.career.length + (p.stats.gp ? 1 : 0)));
      sl('GAMES', String(tot.gp));
      sl('PPG', perG(tot, 'pts'), '#ffd23f');
      sl('RPG', tot.gp ? ((tot.oreb + tot.dreb) / tot.gp).toFixed(1) : '-');
      sl('APG', perG(tot, 'ast'));
      sl('TOTAL PTS', String(Math.round(tot.pts)));
      sl('AWARDS', String(p.awards.length), p.awards.length ? '#ffd23f' : '#ffffff');
      const last = p.awards.slice(-1)[0];
      if (last) Font.draw(last.slice(0, 22), rx + 8, sy, '#ffd23f');
    }
    // ---- buttons ----
    const bty = S.y + 250;
    if (UI.button('pl_view', S.x + 332, bty, 46, 15, this.view === 0 ? 'TOTALS' : 'SEASON', {})) this.view = 1 - this.view;
    if (p.teamId !== -2 && UI.button('pl_seasons', S.x + 382, bty, 46, 15, 'YEARS', {})) Game.go('playercareer', this.p);
    if (this.p.list && this.p.list.length > 1) {
      const d = Scr.pageButtons('pl_prev', 'pl_next', S.x + 432, bty);
      if (d) {
        const i = this.p.list.indexOf(p.id);
        this.p.pid = this.p.list[(i + d + this.p.list.length) % this.p.list.length];
        this.train = false;
      }
    }
    if (mine) {
      const used = (L.user.trainUsed && L.user.trainUsed[p.id]) || 0;
      if (UI.button('pl_train', S.x + 74, bty, 70, 15, this.train ? 'DONE' : 'TRAIN ' + (3 - used) + '/3', { style: this.train ? 'good' : 'normal', disabled: used >= 3 && !this.train })) this.train = !this.train;
      if (L.phase === 'regular' && p.contract.years <= 1 && UI.button('pl_ext', S.x + 148, bty, 64, 15, 'EXTEND', {})) this.extend(p);
      if (UI.button('pl_rel', S.x + 216, bty, 64, 15, 'RELEASE', { style: 'danger' })) this.release(p);
    }
    if (Scr.backButton()) Game.go(this.p.back || 'hub', this.p.backParams);
  },
  doTrain(p, k) {
    const L = Game.league;
    const r = Career.trainPlayer(L, p, k);
    if (r.ok) { Snd.coin(); UI.toast(`${Players.LABEL[k]} +${r.gain} (-${r.cost} CC)`); Game.save(); if ((L.user.trainUsed[p.id] || 0) >= 3) this.train = false; }
    else { Snd.error(); UI.toast(r.why, UI.C.bad); }
  },
  extend(p) {
    const L = Game.league;
    if (!p.extAsk) p.extAsk = Players.askingContract(p, Career.contractMood(L, p) * 1.05);
    const a = p.extAsk;
    const willing = p.morale >= 35 || p.pers === 'Team Player';
    UI.openModal({
      title: 'CONTRACT EXTENSION',
      text: willing ? `${Players.fullName(p).toUpperCase()} WANTS ${U.money(a.salary)} PER YEAR FOR ${a.years} MORE YEARS. (CURRENT: ${U.money(p.contract.salary)})`
        : `${Players.fullName(p).toUpperCase()} IS UNHAPPY AND REFUSES TO NEGOTIATE RIGHT NOW. RAISE HIS MORALE FIRST.`,
      buttons: willing ? [{ label: 'SIGN', style: 'primary', action: () => { p.contract = { salary: a.salary, years: a.years + 1 }; delete p.extAsk; p.morale = Math.min(100, p.morale + 10); Game.save(); Snd.coin(); UI.toast('EXTENSION SIGNED'); } }, { label: 'NOT NOW' }] : [{ label: 'OK' }],
    });
  },
  release(p) {
    const L = Game.league, t = L.teams[L.user.teamId];
    if (t.lineup.length <= 9) { UI.toast('ROSTER TOO SMALL TO RELEASE', UI.C.bad); Snd.error(); return; }
    UI.openModal({
      title: 'RELEASE PLAYER?',
      text: `RELEASE ${Players.fullName(p).toUpperCase()} (${p.pos}, ${p.ovr} OVR)? HE WILL BECOME A FREE AGENT. TEAMMATES MAY NOT LIKE IT.`,
      buttons: [{ label: 'RELEASE', style: 'danger', action: () => {
        League.releasePlayer(L, p.id);
        L.user.chem = Math.max(0, L.user.chem - (p.ovr >= 75 ? 4 : 1));
        if (L.user.autoLineup) League.autoLineup(L, t);
        Game.save();
        UI.toast(p.last.toUpperCase() + ' RELEASED', UI.C.gold);
        Game.go(this.p.back || 'roster', this.p.backParams);
      } }, { label: 'CANCEL' }],
    });
  },
};

// ---------------------------------------------------------------
//  Other team roster (view)
// ---------------------------------------------------------------
Screens.teamview = {
  enter(p) { this.p = p; this.tab = 0; },
  draw() {
    const L = Game.league, S = Gfx.safe;
    const t = L.teams[this.p.tid];
    Scr.bg(t);
    Scr.header(League.teamName(t).toUpperCase(), { team: t, sub: `${t.w}-${t.l}  ·  OVR ${League.teamOvr(L, t)}` });
    this.tab = UI.tabs('tv_tabs', S.x + 6, S.y + 24, 240, 12, ['RATINGS', 'STATS', 'CONTRACTS'], this.tab);
    // franchise honors: championships and numbers hanging in the rafters
    const titles = (L.history.champions || []).filter(c => c.teamId === t.id).length;
    const raf = (t.retired || []).map(r => '#' + r.num).join(' ');
    const honors = [titles ? titles + ' TITLE' + (titles > 1 ? 'S' : '') : '', raf ? 'RETIRED ' + Font.fit(raf, 120) : ''].filter(Boolean).join('  ·  ');
    if (honors) Font.draw(honors, S.x + 474, S.y + 26, '#ffd23f', { align: 'right' });
    const ros = League.roster(L, t);
    const rows = ros.map((p, i) => Object.assign(Object.create(p), { _i: i }));
    const clicked = Scr.table('tv_tbl', S.x + 6, S.y + 40, 468, 204, rosterColumns(this.tab, L), rows, { rowH: 13 });
    if (clicked >= 0) Game.go('player', { pid: ros[clicked].id, list: ros.map(p => p.id), back: 'teamview', backParams: this.p });
    const canTrade = L.phase === 'regular' && L.day < L.tradeDeadlineDay && t.id !== L.user.teamId;
    if (t.id !== L.user.teamId && UI.button('tv_trade', S.x + 374, S.y + 250, 100, 15, 'PROPOSE TRADE', { disabled: !canTrade })) Game.go('trade', { tid: t.id });
    if (Scr.backButton()) Game.go(this.p.back || 'standings', this.p.backParams);
  },
};

// ---------------------------------------------------------------
//  Season-by-season career stats
// ---------------------------------------------------------------
Screens.playercareer = {
  enter(p) { this.p = p; this.po = false; },
  draw() {
    const L = Game.league, S = Gfx.safe;
    const p = L.players[this.p.pid];
    if (!p) { Game.go('roster'); return; }
    const team = p.teamId >= 0 ? L.teams[p.teamId] : null;
    Scr.bg(team);
    Scr.header(Players.fullName(p).toUpperCase(), { team: team || undefined, noTeam: !team, sub: 'CAREER STATS' });
    this.po = UI.tabs('pc_tabs', S.x + 6, S.y + 24, 200, 12, ['REGULAR SEASON', 'PLAYOFFS'], this.po ? 1 : 0) === 1;
    const rows = p.career.map(c => ({ y: c.y, t: c.t, s: Players.unpackStats(this.po ? c.p : c.s), o: c.o }));
    const cur = this.po ? p.pstats : p.stats;
    if (cur && cur.gp) rows.push({ y: L.year, t: team ? team.abbr : 'FA', s: cur, o: p.ovr, now: true });
    const list = rows.filter(r => r.s && r.s.gp > 0);
    const tot = Players.emptyStats();
    for (const r of list) for (const k in tot) tot[k] += r.s[k] || 0;
    if (list.length > 1) list.push({ y: 'TOTAL', t: '', s: tot, o: '', total: true });
    const g = (s, k) => s.gp ? (s[k] / s.gp).toFixed(1) : '-';
    const cols = [
      { label: 'SEASON', w: 52, get: r => r.total ? 'CAREER' : r.y + '-' + String(r.y + 1).slice(2), color: r => r.total ? '#ffd23f' : r.now ? '#3ddc84' : '#ffffff' },
      { label: 'TEAM', w: 36, get: r => r.t, color: () => '#8a92b8' },
      { label: 'GP', w: 26, align: 'right', get: r => r.s.gp },
      { label: 'MIN', w: 30, align: 'right', get: r => g(r.s, 'min') },
      { label: 'PTS', w: 32, align: 'right', get: r => g(r.s, 'pts'), color: () => '#ffd23f' },
      { label: 'REB', w: 32, align: 'right', get: r => r.s.gp ? ((r.s.oreb + r.s.dreb) / r.s.gp).toFixed(1) : '-' },
      { label: 'AST', w: 32, align: 'right', get: r => g(r.s, 'ast') },
      { label: 'STL', w: 30, align: 'right', get: r => g(r.s, 'stl') },
      { label: 'BLK', w: 30, align: 'right', get: r => g(r.s, 'blk') },
      { label: 'FG%', w: 32, align: 'right', get: r => pct(r.s.fgm, r.s.fga) },
      { label: '3P%', w: 32, align: 'right', get: r => pct(r.s.tpm, r.s.tpa) },
      { label: 'FT%', w: 32, align: 'right', get: r => pct(r.s.ftm, r.s.fta) },
      { label: 'OVR', w: 30, align: 'right', get: r => r.o, color: r => r.o ? UI.ratingColor(r.o) : '#8a92b8' },
    ];
    Scr.table('pc_tbl', S.x + 6, S.y + 40, 468, 150, cols, list, { rowH: 12, empty: this.po ? 'NO PLAYOFF GAMES YET' : 'NO GAMES PLAYED YET', highlight: r => (r.total ? '#1b2246' : null) });
    // awards
    Gfx.panel(S.x + 6, S.y + 194, 468, 52, { title: 'AWARDS & HONORS' });
    const aw = p.awards.slice().reverse();
    if (!aw.length) Font.draw('NONE YET', S.x + 14, S.y + 212, '#4a5280');
    aw.slice(0, 8).forEach((a, i) => Font.draw(a, S.x + 14 + (i % 2) * 230, S.y + 212 + Math.floor(i / 2) * 9, '#ffd23f'));
    if (Scr.backButton()) Game.go('player', this.p);
  },
};
