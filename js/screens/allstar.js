'use strict';
// =====================================================================
//  All-Star Weekend: mid-season selections + East vs West exhibition
// =====================================================================

// team abbreviation for a player who may have been released since he was picked
function allStarAbbr(L, p) { const t = p && L.teams[p.teamId]; return t ? t.abbr : 'FA'; }

const AllStar = (() => {
  const TEAMS = [
    { abbr: 'EAST', city: 'EAST', name: 'All-Stars', pri: '#1f4fd8', sec: '#ffffff', alt: '#0d1b4a', home: ['#1f4fd8', '#ffffff'], away: ['#1f4fd8', '#ffffff'], conf: 'E' },
    { abbr: 'WEST', city: 'WEST', name: 'All-Stars', pri: '#c81d2c', sec: '#ffffff', alt: '#4a0d12', home: ['#f2f2f2', '#c81d2c'], away: ['#c81d2c', '#ffffff'], conf: 'W' },
  ];

  function day(L) { return Math.floor(L.schedule.length / 2); }

  // pick 10 per conference by MVP score, starters arranged by position
  function select(L) {
    const pick = (conf) => {
      const ps = Object.values(L.players).filter(p => p.teamId >= 0 && L.teams[p.teamId].conf === conf && !p.injury && p.stats.gp > 0);
      ps.sort((a, b) => (League.mvpScore(L, b) + b.ovr * 0.05) - (League.mvpScore(L, a) + a.ovr * 0.05));
      const chosen = ps.slice(0, 10);
      // starters: best fit for PG..C
      const starters = [], used = new Set();
      for (let s = 0; s < 5; s++) {
        let best = null, bv = -1;
        for (const p of chosen) {
          if (used.has(p.id)) continue;
          const v = p.ovr * (0.7 + 0.3 * Players.posFits(p.pos, s));
          if (v > bv) { bv = v; best = p; }
        }
        if (best) { starters.push(best); used.add(best.id); }
      }
      return starters.concat(chosen.filter(p => !used.has(p.id))).map(p => p.id);
    };
    L.allStar = { year: L.year, east: pick('E'), west: pick('W'), done: false, result: null };
    const uid = L.user.teamId;
    const mine = L.allStar.east.concat(L.allStar.west).map(id => L.players[id]).filter(p => p.teamId === uid);
    for (const p of mine) { p.morale = Math.min(100, p.morale + 8); p.awards.push(L.year + ' ALL-STAR'); }
    for (const id of L.allStar.east.concat(L.allStar.west)) { const p = L.players[id]; if (p.teamId !== uid) p.awards.push(L.year + ' ALL-STAR'); }
    L.user.fan = Math.min(100, L.user.fan + mine.length * 1.5);
    L.user.cc += mine.length;
    const names = mine.map(p => Players.fullName(p).toUpperCase()).join(', ');
    Career.message(L, 'league', 'ALL-STAR SELECTIONS', mine.length
      ? `CONGRATULATIONS! ${names} ${mine.length > 1 ? 'WERE' : 'WAS'} SELECTED TO THE ALL-STAR GAME. (+${mine.length} CC)`
      : 'NONE OF YOUR PLAYERS WERE SELECTED FOR THE ALL-STAR GAME THIS YEAR. KEEP WINNING.');
    League.addNews(L, 'ALL-STAR ROSTERS ANNOUNCED! EAST VS WEST THIS WEEKEND.');
    if (mine.length && !L.temp && typeof Ach !== 'undefined') Ach.unlock('allstar');
  }

  // a throwaway league holding the two all-star teams (player copies keep stats clean)
  function buildLeague(L) {
    const AS = L.allStar;
    const players = {};
    const teams = TEAMS.map((td, i) => {
      const ids = (i === 0 ? AS.east : AS.west).filter(id => L.players[id]);
      for (const id of ids) {
        const src = L.players[id];
        const c = JSON.parse(JSON.stringify(src));
        c.injury = null;
        c.homeTeam = allStarAbbr(L, src);
        players[id] = c;
      }
      return Object.assign({}, td, { id: i, lineup: ids.slice(), w: 0, l: 0, history: [], titles: 0, market: 3, tier: 5 });
    });
    return { temp: true, teams, players, history: { champions: [] }, settings: Object.assign({}, L.settings), year: L.year };
  }

  function record(L, ASL, res) {
    const AS = L.allStar;
    const east = res.home.score > res.away.score;
    let best = null, bv = -1;
    for (const side of [res.home, res.away]) {
      for (const pid in side.box) {
        const b = side.box[pid];
        const v = b.pts + (b.oreb + b.dreb) * 1.1 + b.ast * 1.4 + b.stl * 2 + b.blk * 2 + ((side === res.home) === east ? 5 : 0);
        if (v > bv) { bv = v; best = { pid: +pid, b }; }
      }
    }
    const mvp = best ? L.players[best.pid] : null;
    AS.done = true;
    AS.result = { east: res.home.score, west: res.away.score, mvp: mvp ? Players.fullName(mvp) : '', mvpTeam: mvp ? allStarAbbr(L, mvp) : '' };
    if (mvp) mvp.awards.push(L.year + ' ALL-STAR MVP');
    League.addNews(L, `ALL-STAR GAME: ${east ? 'EAST' : 'WEST'} WINS ${Math.max(res.home.score, res.away.score)}-${Math.min(res.home.score, res.away.score)}. MVP: ${AS.result.mvp.toUpperCase()} (${AS.result.mvpTeam})`);
    if (mvp && mvp.teamId === L.user.teamId) {
      mvp.morale = Math.min(100, mvp.morale + 10);
      L.user.cc += 3;
      Career.message(L, 'league', 'ALL-STAR MVP!', `${Players.fullName(mvp).toUpperCase()} WAS NAMED ALL-STAR GAME MVP! (+3 CC)`);
    }
  }

  function pending(L) { return L.phase === 'regular' && L.allStar && L.allStar.year === L.year && !L.allStar.done; }

  return { TEAMS, day, select, buildLeague, record, pending };
})();

Screens.allstar = {
  enter() {
    Snd.playMusic('theme');
    this.t = 0;
    const L = Game.league;
    this.view = 'game';
    if (L && L.allStar && !L.allStar.done) {
      const T = Contest.ensure(L);
      // computer shooters take their turns before yours
      if (T && !T.done && Contest.pending(L).length) { Contest.advance(L, false); Game.save(); }
      if (T && !T.done) this.view = 'contest';
    }
  },
  update(dt) { this.t += dt; },
  draw() {
    const L = Game.league, S = Gfx.safe;
    if (!L || !L.allStar) { Game.goHome(); return; }
    const AS = L.allStar;
    const ut = L.teams[L.user.teamId];
    Gfx.gradient(0, 0, Gfx.W, Gfx.H, '#0a1240', '#3a0a14', 12);
    // starfield
    for (let i = 0; i < 40; i++) {
      const x = U.hash(i * 7) * Gfx.W, y = U.hash(i * 13) * Gfx.H;
      if (Math.sin(this.t * 3 + i) > 0.2) Gfx.px(x, y, '#ffffff');
    }
    Scr.header('ALL-STAR WEEKEND', { sub: L.year + '-' + String(L.year + 1).slice(2) });
    if (this.view === 'contest' && AS.three) { this.drawContest(L, AS.three); return; }
    Font.draw('★ ALL-STAR GAME ★', S.x + 240, S.y + 26, '#ffd23f', { align: 'center', scale: 2, outline: '#05060d' });
    const col = (ids, x, title, color) => {
      Gfx.panel(x, S.y + 46, 224, 168, { title, titleColor: color });
      ids.forEach((id, i) => {
        const p = L.players[id];
        if (!p) return;
        const y = S.y + 64 + i * 15;
        const mine = p.teamId === ut.id;
        if (i === 5) Gfx.hline(x + 6, y - 3, 212, '#2e3a72');
        Font.draw(i < 5 ? ['PG', 'SG', 'SF', 'PF', 'C'][i] : 'RES', x + 8, y, '#8a92b8');
        Font.draw(Font.fit(Players.fullName(p).toUpperCase(), 120), x + 34, y, mine ? '#ffd23f' : '#ffffff');
        const pt = L.teams[p.teamId];
        Font.draw(pt ? pt.abbr : 'FA', x + 170, y, pt ? Scr.teamColorText(pt) : '#8a92b8');
        Scr.ovrBox(x + 198, y - 1, p.ovr);
      });
    };
    col(AS.west, S.x + 6, 'WEST ALL-STARS', '#ff6a6a');
    col(AS.east, S.x + 250, 'EAST ALL-STARS', '#6a9aff');
    const T3 = AS.three;
    if (T3 && T3.done && L.players[T3.champ]) {
      const c = L.players[T3.champ];
      Font.draw(`3-POINT CHAMPION: ${Players.fullName(c).toUpperCase()} (${allStarAbbr(L, c)}) - ${T3.r2[T3.champ]} PTS`, S.x + 240, S.y + 235, '#8a92b8', { align: 'center' });
    }
    if (AS.done && AS.result) {
      const r = AS.result;
      Font.draw(`FINAL: EAST ${r.east} - ${r.west} WEST   MVP: ${r.mvp.toUpperCase()}`, S.x + 240, S.y + 222, '#ffd23f', { align: 'center' });
      if (UI.button('as_done', S.x + 374, S.y + 250, 100, 15, 'CONTINUE', { style: 'primary', autofocus: true })) Game.go('hub');
      return;
    }
    const conf = ut.conf === 'E' ? 'EAST' : 'WEST';
    Font.draw('YOU COACH THE ' + conf + ' ALL-STARS', S.x + 240, S.y + 222, '#c8cce0', { align: 'center' });
    if (UI.button('as_play', S.x + 334, S.y + 250, 140, 15, 'PLAY THE GAME ▶', { style: 'primary', autofocus: true })) this.play();
    if (UI.button('as_sim', S.x + 256, S.y + 250, 72, 15, 'SIM IT', {})) this.sim();
    if (T3 && UI.button('as_3pt', S.x + 6, S.y + 250, 100, 15, '3PT CONTEST', { style: 'ghost' })) this.view = 'contest';
  },
  drawContest(L, T) {
    const S = Gfx.safe, uid = L.user.teamId;
    Font.draw('★ 3-POINT CONTEST ★', S.x + 240, S.y + 26, '#ffd23f', { align: 'center', scale: 2, outline: '#05060d' });
    const px = S.x + 30, py = S.y + 46, pw = 420, ph = 152;
    Gfx.panel(px, py, pw, ph, { title: T.done ? 'FINAL RESULTS' : T.stage === 'r1' ? 'FIRST ROUND' : 'FINAL ROUND', titleColor: '#ffd23f' });
    const hy = py + 16;
    Font.draw('SHOOTER', px + 24, hy, '#8a92b8');
    Font.draw('TEAM', px + 190, hy, '#8a92b8');
    Font.draw('3PT', px + 250, hy, '#8a92b8', { align: 'center' });
    Font.draw('ROUND 1', px + 310, hy, '#8a92b8', { align: 'center' });
    Font.draw('FINAL', px + 375, hy, '#8a92b8', { align: 'center' });
    Gfx.hline(px + 8, hy + 10, pw - 16, '#2e3a72');
    // order: champion, finalists, then by first-round score
    const ids = T.field.slice();
    const r2 = (id) => (T.r2[id] != null ? T.r2[id] : -1), r1 = (id) => (T.r1[id] != null ? T.r1[id] : -1);
    const fin = (id) => (T.finalists && T.finalists.includes(id) ? 1 : 0);
    ids.sort((a, b) => ((b === T.champ) - (a === T.champ)) || (fin(b) - fin(a)) || (r2(b) - r2(a)) || (r1(b) - r1(a)));
    const pend = Contest.pending(L);
    const blink = Math.floor(this.t * 3) % 2 === 0;
    ids.forEach((id, i) => {
      const p = L.players[id];
      if (!p) return;
      const y = hy + 16 + i * 20;
      const mine = p.teamId === uid;
      const champ = T.done && id === T.champ;
      if (champ) Gfx.rect(px + 6, y - 4, pw - 12, 16, '#2a2410');
      Font.draw(champ ? '★' : String(i + 1), px + 12, y, champ ? '#ffd23f' : '#4a5280', { align: 'center' });
      Font.draw(Font.fit(Players.fullName(p).toUpperCase(), 150), px + 24, y, mine ? '#ffd23f' : '#ffffff');
      const pt = L.teams[p.teamId];
      Font.draw(pt ? pt.abbr : 'FA', px + 190, y, pt ? Scr.teamColorText(pt) : '#8a92b8');
      Font.draw(String(p.r.thr), px + 250, y, UI.ratingColor(p.r.thr), { align: 'center' });
      const cell = (sc, x, active) => {
        if (sc != null) Font.draw(String(sc), x, y, '#ffffff', { align: 'center' });
        else if (active && pend.includes(id)) { if (blink) Font.draw('YOU', x, y, '#3ddc84', { align: 'center' }); }
        else Font.draw('-', x, y, '#4a5280', { align: 'center' });
      };
      cell(T.r1[id], px + 310, T.stage === 'r1');
      if (T.finalists && T.finalists.includes(id)) cell(T.r2[id], px + 375, T.stage === 'r2');
      else if (T.finalists) Font.draw('OUT', px + 375, y, '#4a5280', { align: 'center' });
    });
    // status + actions
    let status;
    if (T.done) {
      const c = L.players[T.champ];
      status = c.teamId === uid ? `YOUR ${Players.fullName(c).toUpperCase()} WINS THE 3-POINT CONTEST!` : `CHAMPION: ${Players.fullName(c).toUpperCase()} (${allStarAbbr(L, c)})`;
    } else if (pend.length) {
      status = `${L.players[pend[0]].last.toUpperCase()} IS UP${T.stage === 'r2' ? ' IN THE FINAL ROUND' : ''} - YOU TAKE THE SHOTS!`;
    } else status = T.field.some(id => L.players[id] && L.players[id].teamId === uid) ? 'WAITING ON THE OTHER SHOOTERS' : 'NONE OF YOUR PLAYERS MADE THE FIELD THIS YEAR';
    Font.draw(status, S.x + 240, S.y + 206, T.done ? '#3ddc84' : '#c8cce0', { align: 'center' });
    if (T.done) {
      if (UI.button('as3_next', S.x + 324, S.y + 250, 150, 15, 'ALL-STAR GAME ▶', { style: 'primary', autofocus: true })) this.view = 'game';
    } else if (pend.length) {
      if (UI.button('as3_shoot', S.x + 354, S.y + 250, 120, 15, 'SHOOT ▶', { style: 'primary', autofocus: true })) Game.go('contest', { mode: 'allstar', pid: pend[0] });
      if (UI.button('as3_sim', S.x + 256, S.y + 250, 92, 15, 'SIM CONTEST', {})) { Contest.advance(L, true); Game.save(); }
    } else if (UI.button('as3_sim', S.x + 334, S.y + 250, 140, 15, 'SIM CONTEST ▶', { style: 'primary', autofocus: true })) { Contest.advance(L, true); Game.save(); Snd.coin(); }
    if (!T.done && UI.button('as3_skip', S.x + 6, S.y + 250, 70, 15, 'SKIP', { style: 'ghost' })) {
      Contest.advance(L, true); Game.save();
      this.view = 'game';
    }
  },
  // the contest must be finished before the game is played or simmed
  finishContest() {
    const L = Game.league;
    if (L.allStar.three && !L.allStar.three.done) Contest.advance(L, true);
  },
  play() {
    const L = Game.league;
    this.finishContest();
    const ASL = AllStar.buildLeague(L);
    const userSide = L.teams[L.user.teamId].conf === 'E' ? 0 : 1;
    Game.go('match', { L: ASL, homeId: 0, awayId: 1, userSide, quarterLen: L.settings.quarterLen, difficulty: L.settings.difficulty, label: 'ALL-STAR GAME', allStar: true });
  },
  sim() {
    const L = Game.league;
    this.finishContest();
    const ASL = AllStar.buildLeague(L);
    const res = Sim.simGame(ASL, 0, 1, { quarterLen: L.settings.quarterLen });
    AllStar.record(L, ASL, res);
    Game.save();
  },
};
