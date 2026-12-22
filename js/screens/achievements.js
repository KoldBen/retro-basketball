'use strict';
// =====================================================================
//  Achievements (global, persist across careers) + trophy room screen
// =====================================================================

const Ach = (() => {
  const LIST = [
    // on the court (games you play)
    ['bucket', 'FIRST BUCKET', 'SCORE A BASKET IN A GAME YOU PLAY'],
    ['dunk', 'BOOM!', 'THROW DOWN A DUNK'],
    ['three', 'SPLASH', 'HIT A THREE POINTER'],
    ['perfect', 'PURE FORM', 'HIT A PERFECT-RELEASE JUMPER'],
    ['ankles', 'ANKLE BREAKER', 'MAKE A DEFENDER FALL WITH A CROSSOVER'],
    ['block', 'REJECTED', 'BLOCK A SHOT WITH YOUR PLAYER'],
    ['steal', 'PICKPOCKET', 'STEAL THE BALL WITH YOUR PLAYER'],
    ['oop', 'LOB CITY', 'COMPLETE AN ALLEY-OOP'],
    ['buzzer', 'BUZZER BEATER', 'SCORE AS TIME EXPIRES'],
    ['fire', 'HEATING UP', 'GET ONE OF YOUR PLAYERS ON FIRE'],
    ['comeback', 'COMEBACK KIDS', 'WIN A GAME AFTER TRAILING BY 10+'],
    ['ot', 'OVERTIME THRILLER', 'WIN A GAME IN OVERTIME'],
    ['blowout', 'BLOWOUT', 'WIN A GAME BY 20+ POINTS'],
    ['sniper', 'SNIPER', 'SCORE 20+ IN A 3-POINT CONTEST ROUND'],
    ['clutch3', 'CLUTCH GENE', 'EARN 3 STARS IN A CLUTCH CHALLENGE'],
    ['iceveins', 'ICE IN THE VEINS', 'COMPLETE EVERY CLUTCH CHALLENGE'],
    // career
    ['firstwin', 'FIRST WIN', 'WIN YOUR FIRST CAREER GAME'],
    ['streak5', 'ROLLING', 'WIN 5 GAMES IN A ROW'],
    ['streak10', 'UNSTOPPABLE', 'WIN 10 GAMES IN A ROW'],
    ['rival', 'BRAGGING RIGHTS', 'BEAT A RIVAL'],
    ['playoffs', 'PLAYOFF BOUND', 'MAKE THE PLAYOFFS'],
    ['series', 'SERIES WIN', 'WIN A PLAYOFF SERIES'],
    ['title', 'CHAMPIONS', 'WIN THE CHAMPIONSHIP'],
    ['dynasty', 'DYNASTY', 'WIN 3 CHAMPIONSHIPS IN ONE CAREER'],
    ['mvp', 'MVP FACTORY', 'HAVE THE LEAGUE MVP ON YOUR TEAM'],
    ['allstar', 'ALL-STAR', 'HAVE A PLAYER PICKED FOR THE ALL-STAR GAME'],
    ['threeking', 'MONEY BALL', 'WIN THE ALL-STAR 3-POINT CONTEST'],
    ['scout', 'TALENT SCOUT', 'DEVELOP A DRAFT PICK INTO AN 85+ PLAYER'],
    ['facility', 'STATE OF THE ART', 'UPGRADE ANY FACILITY TO LEVEL 5'],
    ['staff', 'DREAM STAFF', 'HIRE A 5-STAR COACH'],
    ['grad', 'GRADUATE', 'COMPLETE THE TUTORIAL'],
  ];
  const BY = {};
  LIST.forEach(([id, name, desc]) => { BY[id] = { id, name, desc }; });

  function store() { return Game.settings.ach || (Game.settings.ach = {}); }
  function has(id) { return !!store()[id]; }
  function unlock(id) {
    if (!BY[id] || has(id)) return false;
    store()[id] = Date.now();
    Game.applySettings();
    UI.toast('★ TROPHY UNLOCKED: ' + BY[id].name, '#ffd23f');
    Snd.coin();
    return true;
  }
  function count() { return LIST.filter(a => has(a[0])).length; }

  // events from games the user plays
  function event(m, type, d) {
    if (m.demo || m.userSide < 0) return;
    const us = m.userSide;
    switch (type) {
      case 'score':
        if (d.s.shooter.side !== us || d.s.shooter !== m.user) return;
        unlock('bucket');
        if (d.s.kind === 'dunk') unlock('dunk');
        if (d.s.pts === 3) unlock('three');
        if (d.buzzer) unlock('buzzer');
        break;
      case 'perfect': unlock('perfect'); break;
      case 'ankles': if (d.p && d.p.side === us) unlock('ankles'); break;
      case 'block': if (d.blocker === m.user) unlock('block'); break;
      case 'possession': if (d.steal && d.p.side === us && d.p === m.user) unlock('steal'); break;
      case 'oop': if (d.p.side === us) unlock('oop'); break;
      case 'onfire': if (d.p.side === us) unlock('fire'); break;
    }
  }
  // when a played (not simulated) game ends
  function gameOver(m) {
    if (m.demo || m.userSide < 0 || m.practice || !m.result) return;
    const us = m.teams[m.userSide], them = m.teams[1 - m.userSide];
    if (us.score <= them.score) return;
    if ((m.maxDeficit || 0) >= 10) unlock('comeback');
    if (m.period > 4) unlock('ot');
    if (us.score - them.score >= 20) unlock('blowout');
  }
  // career milestones after each result (played or simmed)
  function career(L, won) {
    if (L.temp) return;
    const t = L.teams[L.user.teamId];
    if (won) unlock('firstwin');
    if (t.streak >= 5) unlock('streak5');
    if (t.streak >= 10) unlock('streak10');
    if (won && L.user.lastGame && L.user.lastGame.rival) unlock('rival');
  }
  function season(L) {
    if (L.temp) return;
    const P = L.playoffs;
    const uid = L.user.teamId;
    if (!P) return;
    if (L.user.madePlayoffs) unlock('playoffs');
    for (const r of P.rounds) for (const s of r) if (s.done && s.winner === uid) unlock('series');
    if (P.champion === uid) unlock('title');
    if (L.user.titles >= 3) unlock('dynasty');
    const A = L.history.awards[0];
    if (A && A.mvp && A.mvp.team === L.teams[uid].abbr) unlock('mvp');
  }
  function development(L) {
    if (L.temp) return;
    const uid = L.user.teamId;
    for (const p of League.roster(L, L.teams[uid])) if (p.draft && p.draft.team === L.teams[uid].abbr && p.ovr >= 85) unlock('scout');
  }
  return { LIST, BY, has, unlock, count, event, gameOver, career, season, development };
})();

// ---------------------------------------------------------------
//  Trophy room
// ---------------------------------------------------------------
Screens.achievements = {
  enter(p) { this.p = p || {}; },
  draw() {
    const S = Gfx.safe;
    const L = Game.league;
    Scr.bg(L && L.user ? L.teams[L.user.teamId] : null);
    Scr.header('TROPHY ROOM', { noTeam: !L, noCC: !L, sub: Ach.count() + ' / ' + Ach.LIST.length + ' UNLOCKED' });
    const cols = 2, cw = 232, ch = 21;
    const rows = Math.ceil(Ach.LIST.length / cols);
    const top = S.y + 26;
    const contentH = rows * (ch + 2);
    UI.beginScroll('ach_scroll', S.x + 6, top, 468, 220, contentH);
    Ach.LIST.forEach(([id, name, desc], i) => {
      const x = S.x + 6 + (i % cols) * (cw + 4), y = top + Math.floor(i / cols) * (ch + 2);
      const got = Ach.has(id);
      Gfx.rect(x, y, cw, ch, '#05060d');
      Gfx.rect(x + 1, y + 1, cw - 2, ch - 2, got ? '#1d2a14' : '#111530');
      Font.draw(got ? '★' : '○', x + 5, y + 7, got ? '#ffd23f' : '#3a4170');
      Font.draw(name, x + 16, y + 3, got ? '#ffd23f' : '#c8cce0');
      Font.draw(Font.fit(desc, cw - 20), x + 16, y + 12, got ? '#c8cce0' : '#5a6290');
    });
    UI.endScroll();
    if (Scr.backButton()) Game.go(this.p.back || 'title', this.p.backParams);
  },
};
