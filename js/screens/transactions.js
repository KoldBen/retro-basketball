'use strict';
// =====================================================================
//  Transactions: trades, free agency, re-signing, draft
// =====================================================================

Screens.trade = {
  enter(p) {
    this.p = p || {};
    this.tid = this.p.tid != null ? this.p.tid : null;
    this.give = []; this.get = [];
  },
  draw() {
    const L = Game.league, S = Gfx.safe;
    const ut = L.teams[L.user.teamId];
    const open = (L.phase === 'regular' && L.day < L.tradeDeadlineDay) || (L.phase === 'offseason' && L.offStep === 'fa');
    Scr.bg(this.tid != null ? L.teams[this.tid] : ut);
    Scr.header('TRADES', { sub: open ? (L.phase === 'regular' ? 'DEADLINE IN ' + U.plural(L.tradeDeadlineDay - L.day, 'GAME') : 'OFFSEASON') : 'TRADE WINDOW CLOSED' });
    if (!open) {
      Font.draw('TRADES ARE ONLY ALLOWED BEFORE THE DEADLINE', S.x + 240, S.y + 110, '#8a92b8', { align: 'center' });
      Font.draw('AND DURING OFFSEASON FREE AGENCY.', S.x + 240, S.y + 122, '#8a92b8', { align: 'center' });
      if (Scr.backButton()) Game.goHome();
      return;
    }
    if (this.tid == null) { this.pickTeam(L, S); return; }
    const them = L.teams[this.tid];
    const colW = 230;
    const listFor = (team, sel, x, title) => {
      Font.draw(title, x, S.y + 26, Scr.teamColorText(team));
      const ros = League.roster(L, team);
      const cols = [
        { label: '', w: 12, get: p => sel.includes(p.id) ? '✓' : '', color: () => '#3ddc84' },
        { label: 'PLAYER', w: 86, get: p => Players.shortName(p).toUpperCase(), color: p => p.injury ? '#ff4d5e' : '#ffffff' },
        { label: 'POS', w: 22, get: p => p.pos, color: () => '#8a92b8' },
        { label: 'AGE', w: 22, align: 'right', get: p => p.age },
        { label: 'OVR', w: 26, align: 'center', draw: (p, xx, yy) => Scr.ovrBox(xx + 2, yy + 1, p.ovr) },
        { label: '$ / YRS', w: 54, align: 'right', get: p => U.money(p.contract.salary) + '/' + p.contract.years },
      ];
      const c = Scr.table('tr_' + team.id, x, S.y + 36, colW, 140, cols, ros, { rowH: 12, selected: (p) => sel.includes(p.id) });
      if (c >= 0) {
        const id = ros[c].id;
        const i = sel.indexOf(id);
        if (i >= 0) sel.splice(i, 1);
        else if (sel.length < 3) sel.push(id);
        else UI.toast('MAX 3 PLAYERS PER SIDE', UI.C.bad);
      }
    };
    listFor(ut, this.give, S.x + 6, 'YOU SEND');
    listFor(them, this.get, S.x + 244, them.abbr + ' SEND');
    // evaluation
    const ev = League.evaluateTrade(L, this.tid, this.give, this.get);
    const salIn = this.get.reduce((s, id) => s + L.players[id].contract.salary, 0);
    const salOut = this.give.reduce((s, id) => s + L.players[id].contract.salary, 0);
    const y = S.y + 182;
    Gfx.panel(S.x + 6, y, 468, 60, {});
    Font.draw('SALARY OUT ' + U.money(salOut) + '   IN ' + U.money(salIn), S.x + 16, y + 8, '#c8cce0');
    Font.draw('YOUR PAYROLL AFTER: ' + U.money(League.payroll(L, ut) - salOut + salIn), S.x + 16, y + 18, '#8a92b8');
    let mood, col;
    if (ev.reason) { mood = ev.reason; col = '#ff9f43'; }
    else if (ev.ratio >= 1) { mood = 'THEY WOULD ACCEPT THIS DEAL'; col = '#3ddc84'; }
    else if (ev.ratio >= 0.85) { mood = 'GETTING CLOSE...'; col = '#ffd23f'; }
    else if (ev.ratio >= 0.6) { mood = 'NOT ENOUGH VALUE'; col = '#ff9f43'; }
    else { mood = 'NO WAY.'; col = '#ff4d5e'; }
    Font.draw(them.abbr + ' GM: ' + mood, S.x + 16, y + 32, col);
    UI.bar(S.x + 16, y + 44, 200, 5, Math.min(1, ev.ratio || 0), col);
    if (UI.button('tr_prop', S.x + 360, y + 22, 104, 20, 'PROPOSE', { style: 'primary', disabled: !this.give.length || !this.get.length })) this.propose(L, ev);
    if (UI.button('tr_other', S.x + 250, y + 22, 104, 20, 'OTHER TEAM', {})) { this.tid = null; this.give = []; this.get = []; }
    if (Scr.backButton()) Game.goHome();
  },
  pickTeam(L, S) {
    const ut = L.teams[L.user.teamId];
    const teams = L.teams.filter(t => t.id !== ut.id).sort((a, b) => League.teamOvr(L, b) - League.teamOvr(L, a));
    Font.draw('SELECT A TRADE PARTNER', S.x + 6, S.y + 26, '#ffd23f');
    const cols = [
      { label: 'TEAM', w: 170, draw: (t, x, y) => { Scr.swatch(x, y + 2, t); Font.draw(League.teamName(t).toUpperCase(), x + 6, y + 2, '#ffffff'); } },
      { label: 'REC', w: 50, align: 'right', get: t => t.w + '-' + t.l },
      { label: 'OVR', w: 40, align: 'right', get: t => League.teamOvr(L, t), color: t => UI.ratingColor(League.teamOvr(L, t)) },
      { label: 'CAP SPACE', w: 70, align: 'right', get: t => U.money(League.capSpace(L, t)), color: t => League.capSpace(L, t) > 0 ? '#3ddc84' : '#ff9f43' },
      { label: 'STAR', w: 130, align: 'right', get: t => { const s = League.roster(L, t).slice().sort((a, b) => b.ovr - a.ovr)[0]; return s ? Players.shortName(s).toUpperCase() + ' ' + s.ovr : ''; }, color: () => '#8a92b8' },
    ];
    const c = Scr.table('tr_teams', S.x + 6, S.y + 36, 468, 210, cols, teams, { rowH: 12 });
    if (c >= 0) { this.tid = teams[c].id; this.give = []; this.get = []; }
    if (Scr.backButton()) Game.goHome();
  },
  propose(L, ev) {
    if (ev.ok) {
      UI.openModal({
        title: 'TRADE ACCEPTED!', text: 'THE ' + L.teams[this.tid].name.toUpperCase() + ' AGREE TO THE DEAL.',
        buttons: [{ label: 'CONFIRM', style: 'primary', action: () => { League.executeTrade(L, this.tid, this.give, this.get); this.give = []; this.get = []; Game.save(); Snd.coin(); UI.toast('TRADE COMPLETE'); } }, { label: 'CANCEL' }],
      });
    } else {
      Snd.error();
      UI.openModal({ title: 'TRADE REJECTED', text: ev.reason || 'THEY WANT MORE VALUE IN RETURN. TRY ADDING A BETTER OR YOUNGER PLAYER.', buttons: [{ label: 'OK' }] });
    }
  },
};

// ---------------------------------------------------------------
//  Free agents (in-season pickups and offseason free agency)
// ---------------------------------------------------------------
Screens.freeagents = {
  enter(p) { this.p = p || {}; Snd.playMusic('menu'); },
  draw() {
    const L = Game.league, S = Gfx.safe;
    const ut = L.teams[L.user.teamId];
    const off = L.phase === 'offseason' && L.offStep === 'fa';
    Scr.bg(ut);
    const space = League.capSpace(L, ut);
    Scr.header(off ? 'FREE AGENCY' : 'FREE AGENTS', { sub: `CAP SPACE ${U.money(space)}  ·  ROSTER ${ut.lineup.length}/${League.ROSTER_MAX}` });
    const fas = L.freeAgents.map(id => L.players[id]).filter(Boolean).sort((a, b) => b.ovr - a.ovr);
    const cols = [
      { label: 'PLAYER', w: 120, get: p => Players.fullName(p).toUpperCase(), color: p => p.refused === L.year ? '#4a5280' : '#ffffff' },
      { label: 'POS', w: 26, get: p => p.pos, color: () => '#8a92b8' },
      { label: 'AGE', w: 26, align: 'right', get: p => p.age },
      { label: 'OVR', w: 28, align: 'center', draw: (p, x, y) => Scr.ovrBox(x + 3, y + 1, p.ovr) },
      { label: 'POT', w: 28, align: 'center', get: p => Scr.potGrade(p), color: () => '#b07cff' },
      { label: 'ASKING', w: 66, align: 'right', get: p => U.money(p.contract.salary) + ' X' + p.contract.years },
      { label: '', w: 4, get: () => '' },
      { label: 'INTEREST', w: 74, draw: (p, x, y) => { const v = p.refused === L.year ? 0 : League.faInterest(L, p, ut.id); UI.bar(x + 6, y + 3, 40, 4, v / 100, v >= 60 ? '#3ddc84' : v >= 35 ? '#ffd23f' : '#ff4d5e'); Font.draw(p.refused === L.year ? 'NO' : v + '%', x + 69, y + 2, '#8a92b8', { align: 'right' }); } },
      { label: 'TYPE', w: 88, get: p => p.arch.toUpperCase(), color: () => '#5a6290' },
    ];
    const c = Scr.table('fa_tbl', S.x + 6, S.y + 26, 468, 218, cols, fas, { rowH: 12, empty: 'NO FREE AGENTS AVAILABLE' });
    if (c >= 0) this.offer(L, fas[c]);
    if (off) {
      if (UI.button('fa_day', S.x + 250, S.y + 250, 100, 15, 'ADVANCE DAY', {})) { League.aiFreeAgency(L, 1); Game.save(); UI.toast('OTHER TEAMS MADE MOVES'); }
      if (UI.button('fa_start', S.x + 356, S.y + 250, 118, 15, 'START SEASON ▶', { style: 'primary' })) this.startSeason(L);
      if (UI.button('fa_roster', S.x + 74, S.y + 250, 60, 15, 'ROSTER', {})) Game.go('roster', { back: 'freeagents' });
      if (UI.button('fa_trade', S.x + 138, S.y + 250, 60, 15, 'TRADE', {})) Game.go('trade', {});
      if (UI.button('fa_office', S.x + 6, S.y + 250, 64, 15, 'OFFICE', {})) Game.go('office', { back: 'freeagents' });
    } else if (Scr.backButton()) Game.go(this.p.back || 'hub');
  },
  offer(L, p) {
    const ut = L.teams[L.user.teamId];
    if (p.refused === L.year) { UI.openModal({ title: 'NOT INTERESTED', text: Players.fullName(p).toUpperCase() + ' HAS ALREADY TURNED YOU DOWN THIS YEAR.', buttons: [{ label: 'OK' }] }); return; }
    if (ut.lineup.length >= League.ROSTER_MAX) { UI.openModal({ title: 'ROSTER FULL', text: 'YOU HAVE ' + League.ROSTER_MAX + ' PLAYERS. RELEASE SOMEONE FIRST.', buttons: [{ label: 'OK' }] }); return; }
    const space = League.capSpace(L, ut);
    const sal = p.contract.salary;
    const minDeal = sal <= 1.6;
    if (sal > space && !minDeal) {
      UI.openModal({ title: 'NO CAP SPACE', text: `${Players.fullName(p).toUpperCase()} WANTS ${U.money(sal)} BUT YOU ONLY HAVE ${U.money(Math.max(0, space))} OF CAP SPACE.`, buttons: [{ label: 'OK' }] });
      return;
    }
    const interest = League.faInterest(L, p, ut.id);
    UI.openModal({
      title: 'MAKE AN OFFER',
      text: `${Players.fullName(p).toUpperCase()} (${p.pos}, ${p.age}, ${p.ovr} OVR) ASKS FOR ${U.money(sal)} X ${p.contract.years} YEARS. INTEREST IN YOUR TEAM: ${interest}%.`,
      buttons: [
        { label: 'OFFER', style: 'primary', action: () => this.sign(L, p, 1, interest) },
        { label: '+20% CASH', action: () => this.sign(L, p, 1.2, interest + 30) },
        { label: 'CANCEL' },
      ],
    });
  },
  sign(L, p, mult, interest) {
    const ut = L.teams[L.user.teamId];
    const sal = Math.round(p.contract.salary * mult * 10) / 10;
    if (sal > League.capSpace(L, ut) && sal > 1.6) { UI.toast('NOT ENOUGH CAP SPACE', UI.C.bad); Snd.error(); return; }
    if (Math.random() * 100 < interest + 20) {
      League.signFreeAgent(L, p.id, { salary: sal, years: p.contract.years });
      if (L.user.autoLineup) League.autoLineup(L, ut);
      Game.save(); Snd.coin();
      UI.openModal({ title: 'SIGNED!', text: Players.fullName(p).toUpperCase() + ' JOINS THE ' + ut.name.toUpperCase() + '!', buttons: [{ label: 'GREAT' }] });
    } else {
      p.refused = L.year;
      Snd.error();
      UI.openModal({ title: 'OFFER DECLINED', text: Players.fullName(p).toUpperCase() + ' DECIDED TO LOOK ELSEWHERE.', buttons: [{ label: 'OK' }] });
    }
  },
  startSeason(L) {
    const ut = L.teams[L.user.teamId];
    const go = () => { League.startNewSeason(L); L.contractsDone = false; L.devReport = null; Game.save(); Snd.fanfare(); Game.go('hub'); };
    if (ut.lineup.length < League.ROSTER_MIN) {
      UI.openModal({ title: 'SHORT ROSTER', text: `YOU HAVE ${ut.lineup.length} PLAYERS. THE LEAGUE WILL SIGN MINIMUM PLAYERS TO REACH ${League.ROSTER_MIN}.`, buttons: [{ label: 'OK', style: 'primary', action: go }, { label: 'CANCEL' }] });
    } else go();
  },
};

// ---------------------------------------------------------------
//  Re-sign expiring contracts (offseason)
// ---------------------------------------------------------------
Screens.resign = {
  enter() {
    const L = Game.league;
    if (!L.contractsDone) { League.processContracts(L); L.contractsDone = true; Game.save(); }
    Snd.playMusic('menu');
  },
  draw() {
    const L = Game.league, S = Gfx.safe;
    const ut = L.teams[L.user.teamId];
    Scr.bg(ut);
    Scr.header('OFFSEASON: RE-SIGN PLAYERS', { sub: 'PAYROLL ' + U.money(League.payroll(L, ut)) });
    const exp = (L.expiring || []).map(id => L.players[id]).filter(Boolean);
    Font.draw(exp.length ? 'THESE CONTRACTS HAVE EXPIRED. RE-SIGN THEM OR LET THEM WALK.' : 'NO EXPIRING CONTRACTS THIS YEAR.', S.x + 6, S.y + 26, '#c8cce0');
    exp.forEach((p, i) => {
      const y = S.y + 40 + i * 30;
      Gfx.panel(S.x + 6, y, 468, 27, {});
      Gfx.ctx.drawImage(Sprites.portrait(p, ut), S.x + 9, y + 3, 21, 21);
      Font.draw(Players.fullName(p).toUpperCase(), S.x + 36, y + 5, '#ffffff');
      Font.draw(`${p.pos}  AGE ${p.age}  ${p.pers.toUpperCase()}`, S.x + 36, y + 15, '#8a92b8');
      Scr.ovrBox(S.x + 180, y + 9, p.ovr);
      Font.draw(Scr.potGrade(p), S.x + 206, y + 10, '#b07cff');
      Font.draw('ASKS ' + U.money(p.ask.salary) + ' X ' + p.ask.years, S.x + 232, y + 10, '#ffd23f');
      if (UI.button('rs_y' + p.id, S.x + 330, y + 6, 64, 15, 'RE-SIGN', { style: 'good' })) { League.resignPlayer(L, p.id); Game.save(); Snd.coin(); UI.toast(p.last.toUpperCase() + ' RE-SIGNED'); }
      if (UI.button('rs_n' + p.id, S.x + 400, y + 6, 66, 15, 'LET GO', { style: 'danger' })) { League.releaseExpiring(L, p.id); Game.save(); UI.toast(p.last.toUpperCase() + ' HITS FREE AGENCY', UI.C.gold); }
    });
    if (UI.button('rs_cont', S.x + 356, S.y + 250, 118, 15, 'TO THE DRAFT ▶', { style: 'primary' })) {
      const go = () => { League.finishResign(L); Game.save(); Game.go('draft'); };
      if (exp.length) UI.openModal({ title: 'CONTINUE?', text: 'UNSIGNED PLAYERS WILL BECOME FREE AGENTS.', buttons: [{ label: 'CONTINUE', style: 'primary', action: go }, { label: 'CANCEL' }] });
      else go();
    }
    if (UI.button('rs_roster', S.x + 6, S.y + 250, 70, 15, 'ROSTER', {})) Game.go('roster', { back: 'resign' });
  },
};

// ---------------------------------------------------------------
//  Draft
// ---------------------------------------------------------------
Screens.draft = {
  enter() {
    const L = Game.league;
    if (!L.draft) League.setupDraft(L);
    this.auto = true; this.timer = 0; this.sel = null;
    if (!L.draft.revealed && L.draft.lotteryWinners && L.draft.lotteryWinners.length) {
      L.draft.revealed = true;
      this.auto = false;
      const ut = L.teams[L.user.teamId];
      const lines = L.draft.lotteryWinners.map((tid, i) => `#${i + 1} ${L.teams[tid].city.toUpperCase()} ${L.teams[tid].name.toUpperCase()}`).join('.  ');
      const mine = L.draft.order.indexOf(ut.id);
      UI.openModal({
        title: 'DRAFT LOTTERY RESULTS', titleColor: '#ffd23f',
        text: `${lines}.  YOUR FIRST PICK: #${mine + 1}.`,
        buttons: [{ label: 'START THE DRAFT', style: 'primary', action: () => { this.auto = true; } }],
        wrap: 46, cancel: false,
      });
      Game.save();
    }
    Snd.playMusic('theme');
  },
  update(dt) {
    const L = Game.league;
    const D = L.draft;
    if (!D || D.pick >= D.order.length || !L.prospects.length) return;
    const tid = D.order[D.pick];
    if (tid === L.user.teamId) return;
    if (!this.auto) return;
    this.timer += dt;
    if (this.timer > (this.fast ? 0.02 : 0.22)) {
      this.timer = 0;
      League.makePick(L, League.aiPickFor(L, tid));
      Snd.tick();
    }
  },
  draw() {
    const L = Game.league, S = Gfx.safe;
    const ut = L.teams[L.user.teamId];
    const D = L.draft;
    Scr.bg(ut);
    const done = D.pick >= D.order.length || !L.prospects.length;
    const onClock = done ? null : L.teams[D.order[D.pick]];
    Scr.header(L.year + 1 + ' DRAFT', { sub: done ? 'COMPLETE' : 'ROUND ' + (D.pick < 30 ? 1 : 2) + '  PICK ' + ((D.pick % 30) + 1) });
    // left: on the clock + recent picks
    Gfx.panel(S.x + 6, S.y + 24, 150, 222, { title: done ? 'DRAFT OVER' : 'ON THE CLOCK' });
    if (onClock) {
      const b = Sprites.badge(onClock, 2);
      Gfx.ctx.drawImage(b, S.x + 81 - b.width / 2, S.y + 40);
      Font.draw(onClock.name.toUpperCase(), S.x + 81, S.y + 72, onClock.id === ut.id ? '#ffd23f' : '#ffffff', { align: 'center' });
      if (onClock.id === ut.id && Math.floor(UI.time * 3) % 2) Font.draw('YOUR PICK!', S.x + 81, S.y + 82, '#3ddc84', { align: 'center' });
    }
    Font.draw('RECENT PICKS', S.x + 14, S.y + 96, '#8a92b8');
    D.picks.slice(-12).reverse().forEach((pk, i) => {
      const p = L.players[pk.pid];
      const t = L.teams[pk.team];
      Font.draw(pk.pick + '. ' + t.abbr + ' ' + (p ? p.last.toUpperCase().slice(0, 10) : '?'), S.x + 14, S.y + 108 + i * 10, t.id === ut.id ? '#ffd23f' : '#c8cce0');
    });
    // right: prospects
    const ps = L.prospects.map(id => L.players[id]).filter(Boolean);
    const cols = [
      { label: 'RK', w: 20, get: p => p.draftRank, color: () => '#8a92b8' },
      { label: 'PROSPECT', w: 92, get: p => Players.shortName(p).toUpperCase() },
      { label: 'POS', w: 22, get: p => p.pos, color: () => '#8a92b8' },
      { label: 'AGE', w: 22, align: 'right', get: p => p.age },
      { label: 'OVR', w: 42, align: 'right', get: p => Scr.scoutRange(p, 'ovr') },
      { label: 'POT', w: 42, align: 'right', get: p => Scr.scoutRange(p, 'pot'), color: () => '#b07cff' },
      { label: '', w: 6, get: () => '' },
      { label: 'FROM', w: 60, get: p => p.college.toUpperCase(), color: () => '#4a5280' },
    ];
    const c = Scr.table('dr_tbl', S.x + 162, S.y + 24, 312, 200, cols, ps, { rowH: 12, selected: p => this.sel === p.id, empty: done ? '' : 'NO PROSPECTS LEFT' });
    if (done) {
      // recap of your new rookies
      const mine = D.picks.filter(pk => pk.team === ut.id).map(pk => ({ pk, p: L.players[pk.pid] })).filter(x => x.p);
      Gfx.panel(S.x + 162, S.y + 40, 312, 30 + Math.max(1, mine.length) * 12, { title: 'YOUR DRAFT CLASS', titleColor: '#ffd23f' });
      if (!mine.length) Font.draw('YOU HAD NO PICKS THIS YEAR', S.x + 172, S.y + 58, '#8a92b8');
      mine.forEach(({ pk, p }, i) => {
        const yy = S.y + 58 + i * 12;
        Font.draw('#' + pk.pick, S.x + 172, yy, '#8a92b8');
        Font.draw(Players.fullName(p).toUpperCase(), S.x + 198, yy, '#ffffff');
        Font.draw(p.pos + '  AGE ' + p.age + '  OVR ' + Scr.scoutRange(p, 'ovr') + '  POT ' + Scr.scoutRange(p, 'pot'), S.x + 466, yy, '#c8cce0', { align: 'right' });
      });
    }
    if (c >= 0) {
      if (this.sel === ps[c].id) Game.go('player', { pid: ps[c].id, back: 'draft' });
      else this.sel = ps[c].id;
    }
    const myTurn = onClock && onClock.id === ut.id;
    const by = S.y + 230;
    if (done) {
      if (UI.button('dr_done', S.x + 356, S.y + 250, 118, 15, 'FREE AGENCY ▶', { style: 'primary', autofocus: true })) { League.finishDraft(L); Game.save(); Game.go('freeagents'); }
    } else if (myTurn) {
      const selP = this.sel != null ? L.players[this.sel] : null;
      if (UI.button('dr_pick', S.x + 162, by, 150, 15, selP ? 'DRAFT ' + selP.last.toUpperCase() : 'SELECT A PROSPECT', { style: 'primary', disabled: !selP })) {
        League.makePick(L, this.sel); this.sel = null; Game.save(); Snd.fanfare();
        UI.toast('WELCOME TO THE TEAM, ' + selP.last.toUpperCase() + '!');
      }
      if (UI.button('dr_autopick', S.x + 318, by, 80, 15, 'AUTO PICK', {})) { League.makePick(L, League.aiPickFor(L, ut.id)); Game.save(); }
    } else {
      if (UI.button('dr_fast', S.x + 162, by, 120, 15, this.fast ? 'NORMAL SPEED' : 'FAST FORWARD', {})) this.fast = !this.fast;
    }
    if (!done && UI.button('dr_simall', S.x + 404, by, 70, 15, 'SIM ALL', {})) {
      UI.openModal({ title: 'SIM THE DRAFT?', text: 'YOUR PICKS WILL BE MADE AUTOMATICALLY.', buttons: [{ label: 'SIM', style: 'primary', action: () => {
        while (L.draft.pick < L.draft.order.length && L.prospects.length) League.makePick(L, League.aiPickFor(L, L.draft.order[L.draft.pick]));
        Game.save();
      } }, { label: 'CANCEL' }] });
    }
  },
};
