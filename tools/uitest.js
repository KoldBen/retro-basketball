// Headless UI smoke test: boots the full game with a stubbed canvas and
// drives every screen through a whole career. node tools/uitest.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"?]+)[^"]*"><\/script>/g)].map(m => m[1]);

function makeCtx() {
  // tracks translate + clip so the layout checker knows where text really lands
  const st = { clip: null, tx: 0, ty: 0, path: null, stack: [] };
  const target = {
    __st: st,
    save() { st.stack.push({ clip: st.clip, tx: st.tx, ty: st.ty }); },
    restore() { const o = st.stack.pop(); if (o) { st.clip = o.clip; st.tx = o.tx; st.ty = o.ty; } },
    translate(x, y) { st.tx += x; st.ty += y; },
    setTransform(a, b, c, d, e, f) { st.tx = e || 0; st.ty = f || 0; },
    beginPath() { st.path = null; },
    rect(x, y, w, h) { st.path = { x: x + st.tx, y: y + st.ty, w, h }; },
    clip() {
      const p = st.path; if (!p) return;
      if (!st.clip) { st.clip = p; return; }
      const c = st.clip, x0 = Math.max(c.x, p.x), y0 = Math.max(c.y, p.y);
      st.clip = { x: x0, y: y0, w: Math.max(0, Math.min(c.x + c.w, p.x + p.w) - x0), h: Math.max(0, Math.min(c.y + c.h, p.y + p.h) - y0) };
    },
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
    putImageData() {}, measureText: () => ({ width: 10 }),
    createPeriodicWave() { return {}; },
    fillRect(x, y, w, h) { if (sandbox.__onFill) sandbox.__onFill(this, x, y, w, h); },
  };
  return new Proxy(target, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
}
function makeCanvas() { return { width: 300, height: 150, getContext: () => makeCtx(), addEventListener() {}, setPointerCapture() {}, style: {} }; }
const store = {};
const listeners = {};
const sandbox = {
  console, Math, JSON, Date, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  performance: { now: () => Date.now() },
  requestAnimationFrame: () => 0,
  navigator: { getGamepads: () => [] },
  location: { search: '' },
  URLSearchParams,
  document: {
    getElementById: (id) => id === 'screen' ? sandbox.__screen : id === 'loading' ? { remove() {} } : { value: '', style: {}, focus() {}, blur() {}, setSelectionRange() {} },
    createElement: () => makeCanvas(),
    addEventListener() {}, hidden: false, activeElement: null,
  },
  window: null,
};
sandbox.__screen = makeCanvas();
// --size WxH: pretend the window is that big (1024x768 = iPad, 1102x540 = a wide window)
const SIZE = (() => { const i = process.argv.indexOf('--size'); const m = i >= 0 && String(process.argv[i + 1]).match(/^(\d+)x(\d+)$/); return m ? [+m[1], +m[2]] : [1280, 720]; })();
sandbox.window = {
  devicePixelRatio: 1, innerWidth: SIZE[0], innerHeight: SIZE[1],
  addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); }, removeEventListener() {},
  localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
  AudioContext: undefined,
};
const ctx = vm.createContext(sandbox);
for (const f of scripts) {
  try { vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f }); }
  catch (e) { console.log('LOAD ERROR in ' + f + ': ' + e.stack); process.exit(1); }
}

const LAYOUT = process.argv.includes('--layout');
if (LAYOUT) vm.runInContext(fs.readFileSync(path.join(__dirname, 'layoutcheck.js'), 'utf8'), ctx, { filename: 'layoutcheck.js' });

function test() {
  const errors = [];
  const log = [];
  const frame = (n = 2) => {
    for (let i = 0; i < n; i++) {
      Input.beginFrame(); UI.begin(1 / 60);
      Input.beginStep();
      if (Game.screen.update) Game.screen.update(1 / 60);
      Game.screen.draw(1 / 60);
      UI.drawModal(1 / 60); UI.drawToasts(1 / 60); UI.end();
    }
  };
  const visit = (name, params, n = 3) => {
    try { Game.switchTo(name, params || {}); frame(n); log.push('ok ' + name); }
    catch (e) { errors.push(name + ': ' + (e.stack || e).toString().split('\n').slice(0, 4).join(' | ')); }
  };
  // title & quick game
  visit('title', {}, 30);
  visit('quickgame', {});
  visit('help', { from: 'title' });
  for (let t = 0; t < 4; t++) { Screens.help.tab = t; try { frame(1); } catch (e) { errors.push('help tab ' + t + ': ' + e.message); } }
  visit('settings', { from: 'title' });
  // new career wizard
  visit('setup', {});
  try { Screens.setup.step = 1; frame(); Screens.setup.makeLeague(); Screens.setup.step = 2; frame(); Screens.setup.step = 3; frame(); Screens.setup.start(); log.push('career started'); }
  catch (e) { errors.push('setup: ' + e.stack.split('\n').slice(0, 4).join(' | ')); }
  const L = Game.league;
  const screens = ['hub', 'roster', 'standings', 'schedule', 'leaders', 'inbox', 'office', 'trade', 'freeagents', 'draftscout', 'history', 'settings', 'pregame', 'bracket', 'help'];
  for (const s of screens) visit(s, { back: 'hub' });
  try { Game.switchTo('pregame', {}); frame(2); Screens.pregame.plan = true; frame(3); Screens.pregame.plan = false; frame(1); log.push('pregame game plan ok'); } catch (e) { errors.push('pregame plan: ' + e.message); }
  for (let t = 0; t < 3; t++) { Game.switchTo('roster', {}); Screens.roster.tab = t; try { frame(); } catch (e) { errors.push('roster tab ' + t + ': ' + e.message); } }
  for (let t = 0; t < 4; t++) { Game.switchTo('office', {}); Screens.office.tab = t; try { frame(); } catch (e) { errors.push('office tab ' + t + ': ' + e.message); } }
  for (let t = 0; t < 8; t++) { Game.switchTo('leaders', {}); Screens.leaders.tab = t; try { frame(); } catch (e) { errors.push('leaders tab ' + t + ': ' + e.message); } }
  for (let t = 0; t < 5; t++) { Game.switchTo('history', {}); Screens.history.tab = t; try { frame(); } catch (e) { errors.push('history tab ' + t + ': ' + e.message); } }
  for (let t = 0; t < 4; t++) { Game.switchTo('standings', {}); Screens.standings.tab = t; try { frame(); } catch (e) { errors.push('standings tab ' + t + ': ' + e.message); } }
  try { const before = Ach.count(); Ach.unlock('dunk'); Ach.unlock('dunk'); visit('achievements', { back: 'title' }); log.push('achievements ' + before + ' -> ' + Ach.count()); } catch (e) { errors.push('achievements: ' + e.message); }
  try { Game.switchTo('tutorial', { back: 'title', start: 0 }); UI.closeModal(); Screens.tutorial.paused = false; frame(30); Screens.tutorial.paused = true; frame(2); log.push('tutorial ok'); } catch (e) { errors.push('tutorial: ' + e.stack.split(String.fromCharCode(10)).slice(0, 4).join(' | ')); }
  // 3-point contest (solo): select -> money rack -> countdown -> a few seconds of shooting -> buzzer -> results
  try {
    const realUnlock = Ach.unlock; Ach.unlock = () => false;
    Game.switchTo('contest', { mode: 'solo', back: 'title' }); frame(3);
    const C = Screens.contest;
    const poolA = C.pool.length; C.useLeague(!C.leagueStars); frame(2); C.useLeague(!C.leagueStars); frame(2);
    C.pickShooter(C.pool[0]); frame(3);
    C.startCount(); frame(60 * 3);
    for (let i = 0; i < 60 * 4; i++) {
      const u = C.m.user;
      if (u.hasBall && (u.state === 'move' || u.state === 'catch')) C.m.startJumper(u, true);
      frame(1);
    }
    C.paused = true; frame(2); C.paused = false;
    C.clock = 0.02; frame(60 * 4);
    log.push('contest solo: pool ' + poolA + ', stage ' + C.stage + ', score ' + C.score + ', shots ' + C.att);
    if (C.stage !== 'end') errors.push('contest solo did not finish (stage ' + C.stage + ')');
    delete Game.settings.best3pt;
    Ach.unlock = realUnlock;
  } catch (e) { errors.push('contest solo: ' + e.stack.split(String.fromCharCode(10)).slice(0, 4).join(' | ')); }
  // clutch challenges: every scenario sets up, plays a moment, and a tie ends without overtime
  try {
    Game.switchTo('clutch', { back: 'title' }); frame(3);
    const K = Screens.clutch;
    for (let i = 0; i < CLUTCH.length; i++) { K.start(i); frame(2); K.intro = false; frame(45); if (K.m.phase !== 'live' && K.m.phase !== 'inbound' && K.m.phase !== 'ft' && K.m.phase !== 'dead') errors.push('clutch ' + CLUTCH[i].id + ' phase ' + K.m.phase); }
    K.start(1); K.intro = false; frame(2); K.m.teams[0].score = K.m.teams[1].score; K.m.clock = 0.05; frame(60 * 3);
    log.push('clutch: ' + CLUTCH.length + ' challenges (career team ' + K.career + '), tie at buzzer -> ' + K.m.phase + ' period ' + K.m.period + ' ' + JSON.stringify(K.recorded));
    if (!K.recorded || K.recorded.stars !== 1 || K.m.period !== 4) errors.push('clutch tie handling');
    K.paused = true; frame(2); K.paused = false; K.toList(); frame(2);
    delete Game.settings.clutch;
  } catch (e) { errors.push('clutch: ' + e.stack.split(String.fromCharCode(10)).slice(0, 4).join(' | ')); }
  const pid = L.teams[L.user.teamId].lineup[0];
  visit('player', { pid, list: L.teams[L.user.teamId].lineup, back: 'roster' });
  visit('playercareer', { pid, back: 'roster' });
  try { Screens.playercareer.po = true; frame(); } catch (e) { errors.push('playercareer po: ' + e.message); }
  visit('inbox', {}); try { Screens.inbox.tab = 1; frame(); } catch (e) { errors.push('inbox news: ' + e.message); }
  try { Screens.player.train = true; frame(); Screens.player.view = 1; frame(); } catch (e) { errors.push('player modes: ' + e.message); }
  visit('player', { pid: L.prospects[0], back: 'draftscout' });
  visit('player', { pid: L.freeAgents[0], back: 'freeagents' });
  visit('teamview', { tid: (L.user.teamId + 1) % 30, back: 'standings' });
  visit('trade', { tid: (L.user.teamId + 3) % 30 });
  try { Screens.trade.give = [L.teams[L.user.teamId].lineup[6]]; Screens.trade.get = [L.teams[(L.user.teamId + 3) % 30].lineup[6]]; frame(); } catch (e) { errors.push('trade eval: ' + e.message); }
  // play a real match quickly (sim to end) and go through postgame/press
  try {
    const g = League.userGameToday(L);
    Game.switchTo('match', { L, homeId: g.h, awayId: g.a, userSide: g.h === L.user.teamId ? 0 : 1, quarterLen: 1, difficulty: 1 });
    frame(400);
    Screens.match.pause(); frame(2);
    for (const v of ['subs', 'plan', 'box', 'opts', 'controls']) { Screens.match.view = v; frame(2); }
    log.push('styles: ' + Screens.match.m.teams.map(T => T.t.abbr + ' ' + T.style.off + '/' + T.style.def).join(' vs '));
    Screens.match.resume();
    Screens.match.m.simToEnd();
    Screens.match.finish();
    Game.switchTo(Game.fade.next || 'postgame', Game.fade.params || {});
    frame(3);
    log.push('match + postgame ok');
    if (L.user.pressQueue) { visit('press', {}); Screens.press.answered = { i: 0, out: Career.answerPress(L, Screens.press.q, 0) }; frame(2); }
  } catch (e) { errors.push('match flow: ' + e.stack.split('\n').slice(0, 5).join(' | ')); }
  // box score from schedule
  try {
    const b = L.userBoxes[0];
    if (b) visit('boxscore', { result: { home: { id: b.h, score: b.hs, box: League.expandBox(b.hb) }, away: { id: b.a, score: b.as, box: League.expandBox(b.ab) }, ot: 0 }, back: 'schedule' });
  } catch (e) { errors.push('boxscore: ' + e.message); }
  // sim rest of season via hub buttons logic
  try {
    let asSeen = false;
    while (L.phase === 'regular') {
      if (AllStar.pending(L)) {
        asSeen = true;
        // put one of our players in the 3-point field and shoot his round
        const T3 = Contest.ensure(L);
        const best = L.teams[L.user.teamId].lineup.map(id => L.players[id]).sort((a, b) => b.r.thr - a.r.thr)[0];
        if (!T3.field.includes(best.id)) T3.field[5] = best.id;
        // an All-Star and a 3-point shooter get released before the weekend: screens must cope
        const gone = [L.allStar.west.concat(L.allStar.east).find(id => L.players[id].teamId !== L.user.teamId), T3.field.find(id => id !== best.id && L.players[id].teamId !== L.user.teamId)];
        for (const id of gone) if (id != null && L.players[id].teamId >= 0) League.releasePlayer(L, id);
        log.push('released before All-Star weekend: ' + gone.map(id => id != null && L.players[id].last + ' (' + L.players[id].teamId + ')').join(', '));
        visit('allstar', {});
        const pend = Contest.pending(L);
        if (pend.length) {
          visit('contest', { mode: 'allstar', pid: pend[0] });
          const C = Screens.contest;
          C.startCount(); frame(60 * 3);
          C.clock = 0.02; frame(60 * 4);
          log.push('all-star 3pt round: stage ' + C.stage + ', stage after ' + T3.stage);
          visit('allstar', {});
        } else errors.push('all-star 3pt: no pending user shooter');
        Screens.allstar.view = 'contest'; frame(2);
        Screens.allstar.sim(); frame(2);
        log.push('3pt contest done ' + T3.done + ', champion ' + (T3.champ != null && L.players[T3.champ].last));
        continue;
      }
      Screens.hub.simMany(5);
    }
    log.push('all-star weekend: ' + (asSeen ? 'played (' + JSON.stringify(L.allStar.result) + ')' : 'not triggered'));
    log.push('regular season done, phase ' + L.phase);
    visit('hub', {}); visit('bracket', {});
    let guard = 0;
    while (L.phase === 'playoffs' && guard++ < 300) {
      const g = League.userGameToday(L);
      if (g) recordUserGame(L, null); else Screens.hub.simPlayoffs(true);
    }
    log.push('playoffs done, champion ' + (L.history.champions[0] && L.history.champions[0].team));
  } catch (e) { errors.push('season sim: ' + e.stack.split('\n').slice(0, 5).join(' | ')); }
  // offseason flow
  try {
    const home = Game.home();
    visit(home, {}); // awards (or fired)
    if (home === 'awards') { Screens.awards.update(0.5); frame(2); }
    log.push('offseason starts at: ' + home);
    if (L.user.fired) { visit('fired', {}); Career.takeJob(L, L.user.offers[0]); L.offStep = 'progress'; L.devReport = null; L.user.offers = null; }
    L.offStep = 'progress';
    visit('progress', {});
    visit('resign', {});
    League.finishResign(L);
    visit('draft', {});
    for (let i = 0; i < 200 && L.draft.pick < L.draft.order.length; i++) { Screens.draft.update(0.3); frame(1); if (League.draftOnTheClock(L) === L.user.teamId) { League.makePick(L, League.aiPickFor(L, L.user.teamId)); } }
    League.finishDraft(L);
    visit('freeagents', {});
    League.startNewSeason(L);
    L.contractsDone = false; L.devReport = null;
    visit('hub', {});
    log.push('season 2 started: year ' + L.year + ', phase ' + L.phase);
  } catch (e) { errors.push('offseason: ' + e.stack.split('\n').slice(0, 5).join(' | ')); }
  // save/load roundtrip
  try {
    Game.save();
    const loaded = Save.loadCareer();
    log.push('save size ' + (JSON.stringify(loaded).length / 1024).toFixed(0) + 'KB, teams ' + loaded.teams.length);
  } catch (e) { errors.push('save: ' + e.message); }
  // backup file round trip + restore flow
  try {
    Game.save();
    const data = Save.exportData(Game.settings);
    const d = Save.parseImport(data);
    const bad = Save.parseImport('{"x":1}') === null && Save.parseImport('not json') === null && Save.parseImport('{"game":"retro-basketball","career":{"teams":[]}}') === null;
    const legacy = Save.parseImport(JSON.stringify(Save.loadCareer()));
    log.push('backup ' + (data.length / 1024).toFixed(0) + 'KB as ' + Save.exportName() + ', parses ' + !!d + ', legacy ' + !!legacy + ', rejects junk ' + bad);
    if (!d || !bad || !legacy) errors.push('backup parse failed');
    visit('settings', { from: 'title' });
    Screens.settings.confirmRestore(data); frame(2);
    if (!UI.modalOpen) errors.push('restore: no confirm modal');
    UI.closeModal();
    const year = d.L.year;
    Screens.settings.applyRestore(d);
    const back = Save.careerSummary();
    log.push('restored: ' + (back && back.team + ' ' + back.season) + (back && back.season === year ? ' ok' : ' MISMATCH'));
    Game.league = L;
  } catch (e) { errors.push('backup/restore: ' + e.stack.split(String.fromCharCode(10)).slice(0, 4).join(' | ')); }
  return log.join('\n') + '\n--- ERRORS: ' + errors.length + '\n' + errors.join('\n');
}
console.log(vm.runInContext('(' + test.toString() + ')()', ctx));
if (LAYOUT) console.log('window ' + SIZE.join('x') + ' -> game screen ' + vm.runInContext('Gfx.W + "x" + Gfx.H', ctx) + '\n' + vm.runInContext('__LC.report()', ctx));
