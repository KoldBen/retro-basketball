'use strict';
// =====================================================================
//  Settings, how to play, inbox
// =====================================================================

Screens.settings = {
  enter(p) { this.p = p || {}; },
  draw() {
    const S = Gfx.safe, st = Game.settings, L = Game.league;
    Scr.bg(L && L.user ? L.teams[L.user.teamId] : null);
    Scr.header('SETTINGS', { noTeam: !L, noCC: !L });
    const x = S.x + 60, w = 360;
    Gfx.panel(x - 10, S.y + 26, w + 20, 220, {});
    let y = S.y + 32;
    const row = (id, label, val, fn, sub) => { optionRow(id, x, y, w, label, val, fn, sub); y += sub ? 23 : 17; };
    const vol = (v) => Math.round(v * 10) + ' / 10';
    row('s_sfx', 'SOUND EFFECTS', vol(st.sfx), d => { st.sfx = U.clamp(Math.round((st.sfx + d * 0.1) * 10) / 10, 0, 1); Game.applySettings(); Snd.click(); });
    row('s_mus', 'MUSIC', vol(st.music), d => { st.music = U.clamp(Math.round((st.music + d * 0.1) * 10) / 10, 0, 1); Game.applySettings(); });
    const sp = GAME_SPEEDS[st.speed] ? st.speed : 1;
    row('s_speed', 'GAME SPEED', GAME_SPEEDS[sp].name, d => { st.speed = (sp + d + 3) % 3; Game.applySettings(); });
    row('s_meter', 'SHOT METER', st.meter ? 'ON' : 'OFF', () => { st.meter = !st.meter; Game.applySettings(); });
    row('s_def', 'DEFENSE', st.defense === 'auto' ? 'AUTO (SIM)' : 'YOU CONTROL', () => { st.defense = st.defense === 'auto' ? 'manual' : 'auto'; Game.applySettings(); }, st.defense === 'auto' ? 'OPPONENT POSSESSIONS FAST-FORWARD' : null);
    row('s_subs', 'AUTO SUBSTITUTIONS', st.autoSubs ? 'ON' : 'OFF', () => { st.autoSubs = !st.autoSubs; Game.applySettings(); });
    row('s_hints', 'CONTROL HINTS', st.hints ? 'ON' : 'OFF', () => { st.hints = !st.hints; Game.applySettings(); });
    row('s_shake', 'SCREEN SHAKE', st.shake ? 'ON' : 'OFF', () => { st.shake = !st.shake; Game.applySettings(); });
    row('s_crt', 'CRT SCANLINES', st.scanlines ? 'ON' : 'OFF', () => { st.scanlines = !st.scanlines; Game.applySettings(); });
    row('s_touch', 'TOUCH BUTTON SIZE', Math.round(st.touchSize * 100) + '%', d => { st.touchSize = U.clamp(Math.round((st.touchSize + d * 0.1) * 10) / 10, 0.8, 1.4); Game.applySettings(); });
    if (L && L.settings) {
      row('s_diff', 'DIFFICULTY', DIFF[L.settings.difficulty].name, d => { L.settings.difficulty = (L.settings.difficulty + d + 4) % 4; Game.save(); });
      row('s_qlen', 'QUARTER LENGTH', L.settings.quarterLen + ' MIN', d => { L.settings.quarterLen = cycle(QUARTER_OPTS, L.settings.quarterLen, d); Game.save(); }, 'APPLIES TO FUTURE GAMES');
    }
    if (UI.button('s_backup', S.x + 112, S.y + 250, 100, 15, 'BACKUP SAVE', { disabled: !L && !Save.hasCareer() })) this.backup();
    if (UI.button('s_restore', S.x + 218, S.y + 250, 100, 15, 'RESTORE SAVE', {})) this.restore();
    if (L && UI.button('s_delete', S.x + 360, S.y + 250, 114, 15, 'DELETE CAREER', { style: 'danger' })) {
      UI.openModal({
        title: 'DELETE CAREER?', text: 'THIS PERMANENTLY ERASES YOUR SAVED CAREER. THIS CANNOT BE UNDONE.',
        buttons: [{ label: 'DELETE', style: 'danger', action: () => { Save.deleteCareer(); Game.league = null; Game.go('title'); } }, { label: 'CANCEL' }],
      });
    }
    if (Scr.backButton()) { Game.applySettings(); Game.go(this.p.from === 'title' ? 'title' : (this.p.back || Game.home())); }
  },
  // download the career as a file
  backup() {
    if (Game.league) Game.save();
    const data = Save.exportData(Game.settings);
    if (!data) { UI.toast('NO SAVED CAREER TO BACK UP', UI.C.bad); return; }
    try {
      const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = Save.exportName();
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      UI.toast('BACKUP SAVED TO YOUR DOWNLOADS', UI.C.good);
    } catch (e) { UI.toast('BACKUP FAILED', UI.C.bad); }
  },
  // pick a backup file and load it (after confirming)
  restore() {
    let inp;
    try { inp = document.createElement('input'); } catch (e) { inp = null; }
    if (!inp || typeof FileReader === 'undefined') { UI.toast('NOT SUPPORTED IN THIS BROWSER', UI.C.bad); return; }
    inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => this.confirmRestore(String(rd.result || ''));
      rd.onerror = () => UI.toast('COULD NOT READ THAT FILE', UI.C.bad);
      rd.readAsText(f);
    };
    inp.click();
  },
  confirmRestore(text) {
    const d = Save.parseImport(text);
    if (!d) { UI.toast('NOT A RETRO BASKETBALL SAVE FILE', UI.C.bad); Snd.error(); return; }
    const t = d.L.teams[d.L.user.teamId];
    const has = Save.hasCareer();
    UI.openModal({
      title: 'RESTORE SAVE?', titleColor: '#ffd23f',
      text: `LOAD ${(t.city + ' ' + t.name).toUpperCase()}, ${d.L.year}-${String(d.L.year + 1).slice(2)} (${t.w}-${t.l}), ${U.coachName(d.L.user.coach)}?` + (has ? ' THIS REPLACES YOUR CURRENT CAREER.' : ''),
      buttons: [{ label: 'RESTORE', style: has ? 'danger' : 'primary', action: () => this.applyRestore(d) }, { label: 'CANCEL' }],
      wrap: 44,
    });
  },
  applyRestore(d) {
    if (!Save.saveCareer(d.L)) { UI.toast('NOT ENOUGH STORAGE TO RESTORE', UI.C.bad); return; }
    // trophies are global: keep everything unlocked on either side
    const st = Game.settings;
    if (d.ach) { st.ach = st.ach || {}; for (const k in d.ach) if (!st.ach[k]) st.ach[k] = d.ach[k]; }
    if (d.best3pt && (!st.best3pt || d.best3pt.score > st.best3pt.score)) st.best3pt = d.best3pt;
    Game.applySettings();
    Game.league = null;
    Snd.fanfare();
    UI.toast('SAVE RESTORED', UI.C.good);
    Game.go('title');
  },
};

Screens.help = {
  enter(p) { this.p = p || {}; this.tab = 0; },
  draw() {
    const S = Gfx.safe;
    const L = Game.league;
    Scr.bg(L && L.user ? L.teams[L.user.teamId] : null);
    Scr.header('HOW TO PLAY', { noTeam: !L, noCC: !L });
    this.tab = UI.tabs('help_tabs', S.x + 6, S.y + 24, 360, 12, ['CONTROLS', 'OFFENSE', 'DEFENSE', 'CAREER'], this.tab);
    if (this.tab === 0) drawControlsHelp(S.x + 6, S.y + 40, 468, 204);
    else {
      const pages = {
        1: ['SCORING', [
          'HOLD SHOOT TO JUMP. LET GO AT THE TOP OF THE JUMP (THE GREEN BAND)',
          'FOR A PERFECT SHOT. A QUICK TAP SHOOTS RIGHT AWAY, WITH NO BONUS.',
          'NEAR THE RIM, SHOOT LAYS IT UP OR DUNKS IT.',
          'OPEN SHOTS GO IN FAR MORE OFTEN. DEFENDERS IN YOUR FACE HURT YOUR ODDS.',
          '',
          'PLAYMAKING',
          'PASS GOES TO THE TEAMMATE YOU AIM AT (THE RING SHOWS WHO).',
          'PASS TO A TEAMMATE CUTTING TO THE RIM FOR AN AUTOMATIC ALLEY-OOP.',
          'RUN ONE WAY TO SPRINT. CUT HARD NEXT TO A DEFENDER TO CROSS HIM OVER.',
          'THREE MAKES IN A ROW AND A PLAYER CATCHES FIRE!',
        ]],
        2: ['DEFENDING', [
          'YOU CONTROL THE DEFENDER MARKED WITH THE BLUE RING.',
          'STAY BETWEEN YOUR MAN AND THE BASKET.',
          'PASS NEXT TO THE DRIBBLER = STEAL. FROM FAR AWAY IT SWITCHES YOU TO',
          'THE DEFENDER CLOSEST TO THE BALL.',
          'SHOOT = JUMP. JUMP AS THE SHOOTER RISES TO BLOCK OR CONTEST IT.',
          'SET DEFENSE TO AUTO IN SETTINGS TO FAST-FORWARD OPPONENT POSSESSIONS.',
          '',
          'FOULS',
          'SHOOTING FOULS GIVE FREE THROWS. TIME THE FREE THROW METER IN THE CENTER.',
          'FIVE TEAM FOULS IN A QUARTER PUTS THE OTHER TEAM IN THE BONUS.',
          'SIX PERSONAL FOULS AND A PLAYER FOULS OUT.',
          'TRAILING LATE? SWIPE AT THE BALL TO FOUL AND STOP THE CLOCK.',
        ]],
        3: ['RUNNING THE TEAM', [
          'WIN GAMES TO EARN COACH CREDITS (CC). ROAD WINS AND UPSETS PAY MORE.',
          'SPEND CC TO TRAIN PLAYERS (3 SESSIONS EACH PER SEASON), HIRE STAFF AND',
          'UPGRADE FACILITIES. TRAINING CENTER = GROWTH, MEDICAL = SHORTER INJURIES.',
          'KEEP PLAYERS HAPPY WITH MINUTES AND WINS. DIVAS WANT TO START.',
          'THE OWNER SETS A GOAL EACH SEASON. MISS IT BADLY AND YOU GET FIRED.',
          'PRESS CONFERENCES AFFECT FANS, CHEMISTRY AND THE OWNER.',
          'TRADE BEFORE THE DEADLINE. SALARIES MUST MATCH IF YOU ARE OVER THE CAP.',
          'OFFSEASON: AWARDS, DEVELOPMENT, CONTRACTS, THE DRAFT, THEN FREE AGENCY.',
          'RIVALRY GAMES ARE LOUDER AND PAY BONUS CC. CHASE RECORDS AND TROPHIES!',
          '',
          'ALL-STAR WEEKEND',
          'MID-SEASON: THE 3-POINT CONTEST (YOU TAKE THE SHOTS), THEN EAST VS WEST.',
          'PRACTICE FOR IT ANY TIME WITH 3-POINT CONTEST ON THE TITLE SCREEN.',
        ]],
      };
      const [title, lines] = pages[this.tab];
      Gfx.panel(S.x + 6, S.y + 40, 468, 204, { title });
      lines.forEach((l, i) => Font.draw(l, S.x + 16, S.y + 60 + i * 13, l === l.toUpperCase() && l.length < 18 && l ? '#ffd23f' : '#c8cce0'));
    }
    if (UI.button('help_tut', S.x + 364, S.y + 250, 110, 15, 'START TUTORIAL', { style: 'primary' })) Game.go('tutorial', { back: 'help', backParams: this.p });
    if (Scr.backButton()) Game.go(this.p.from === 'title' ? 'title' : Game.home());
  },
};

Screens.inbox = {
  enter(p) { this.p = p || {}; },
  draw() {
    const L = Game.league, S = Gfx.safe;
    Scr.bg(L.teams[L.user.teamId]);
    Scr.header('INBOX', { sub: Career.unread(L) + ' UNREAD' });
    this.tab = UI.tabs('ib_tabs', S.x + 6, S.y + 24, 220, 12, ['MESSAGES', 'LEAGUE NEWS'], this.tab || 0);
    if (this.tab === 1) {
      const cols = [
        { label: 'WHEN', w: 70, get: n => n.year + ' D' + (n.day + 1), color: () => '#4a5280' },
        { label: 'HEADLINE', w: 390, get: n => n.text, color: n => /RECORD|CHAMPION|MVP|HALL OF FAME/.test(n.text) ? '#ffd23f' : /TRADE|SIGN/.test(n.text) ? '#4da3ff' : '#c8cce0' },
      ];
      Scr.table('news_tbl', S.x + 6, S.y + 40, 468, 204, cols, L.news, { rowH: 12, empty: 'NO NEWS YET' });
      if (Scr.backButton()) Game.go(this.p.back || 'hub');
      return;
    }
    const msgs = L.user.inbox;
    const typeCol = { owner: '#ffd23f', player: '#ff9f43', medical: '#ff4d5e', trade: '#4da3ff', league: '#b07cff', agent: '#3ddc84' };
    const cols = [
      { label: '', w: 10, draw: (m, x, y) => { if (!m.read) Gfx.rect(x + 2, y + 4, 4, 4, '#ffd23f'); } },
      { label: 'FROM', w: 60, get: m => m.type.toUpperCase(), color: m => typeCol[m.type] || '#8a92b8' },
      { label: 'SUBJECT', w: 300, get: m => m.title + (m.choices && !m.resolved ? '  (ACTION NEEDED)' : m.result ? '  - ' + m.result : ''), color: m => m.read ? '#8a92b8' : '#ffffff' },
      { label: 'WHEN', w: 90, align: 'right', get: m => m.year + ' DAY ' + (m.day + 1), color: () => '#4a5280' },
    ];
    const c = Scr.table('ib_tbl', S.x + 6, S.y + 40, 468, 204, cols, msgs, { rowH: 13, empty: 'NO MESSAGES' });
    if (c >= 0) this.open(L, msgs[c]);
    if (msgs.length && UI.button('ib_all', S.x + 374, S.y + 250, 100, 15, 'MARK ALL READ', {})) { msgs.forEach(m => { if (!m.choices || m.resolved) m.read = true; }); Game.save(); }
    if (Scr.backButton()) Game.go(this.p.back || 'hub');
  },
  open(L, m) {
    if (!m.choices || m.resolved) m.read = true;
    const buttons = m.choices && !m.resolved
      ? [{ label: 'ACCEPT', style: 'primary', action: () => {
        const ok = Career.resolveTrade(L, m, true);
        if (ok === 'full') UI.toast('ROSTER FULL: RELEASE A PLAYER FIRST', UI.C.bad);
        else UI.toast(ok ? 'TRADE COMPLETE' : 'OFFER EXPIRED', ok ? UI.C.good : UI.C.bad);
        Game.save();
      } },
        { label: 'DECLINE', action: () => { Career.resolveTrade(L, m, false); Game.save(); } }, { label: 'LATER' }]
      : [{ label: 'OK' }];
    UI.openModal({ title: m.title, text: m.text, buttons, wrap: 46 });
    Game.save();
  },
};

// developer sprite sheet viewer (?test=sprites)
Screens.spritetest = {
  enter() {
    this.L = League.create({ seasonGames: 12 });
    this.ps = [this.L.teams[20].lineup, this.L.teams[1].lineup].map(l => l.slice(0, 3).map(id => this.L.players[id])).flat();
  },
  draw() {
    const ctx = Gfx.ctx;
    Gfx.rect(0, 0, Gfx.W, Gfx.H, '#c99a62');
    const poses = [['stand', 0], ['run', 0], ['run', 2], ['run', 4], ['run', 6], ['drib', 1], ['dribst', 0], ['defend', 0], ['shoot0', 0], ['shoot1', 0], ['shoot2', 0], ['jump', 0], ['layup', 0], ['dunk', 0], ['pass', 0], ['reach', 0], ['cheer', 0], ['fall', 0], ['sit', 0], ['hold', 0]];
    const kits = [{ jersey: '#FDB927', trim: '#552583' }, { jersey: '#007A33', trim: '#FFFFFF' }];
    const sel = Math.floor(UI.time / 4) % this.ps.length;
    const p = this.ps[sel];
    const kit = kits[sel < 3 ? 0 : 1];
    poses.forEach(([pose, f], i) => {
      const img = Sprites.player(p, kit, pose, f, 1);
      ctx.drawImage(img, 2 + (i % 10) * 46, 4 + Math.floor(i / 10) * 96, img.width * 2, img.height * 2);
    });
    ctx.drawImage(Sprites.portrait(p, this.L.teams[sel < 3 ? 20 : 1]), Gfx.W - 100, 196, 96, 96);
    Font.draw(Players.fullName(p).toUpperCase() + ' ' + p.height + 'IN', 4, Gfx.H - 10, '#000');
  },
};
