'use strict';
// =====================================================================
//  Persistence (localStorage) for settings and career saves
// =====================================================================

const Save = (() => {
  const KEY = 'retrobb_career_v1';
  const SKEY = 'retrobb_settings_v1';
  // speed: GAME SPEED, an index into GAME_SPEEDS (match.js): 0 slow, 1 normal, 2 fast
  const DEFAULTS = {
    sfx: 0.8, music: 0.5, shake: true, scanlines: false, meter: true,
    autoSubs: true, defense: 'manual', touchSize: 1, quarterLen: 3, speed: 1,
    hints: true, tipsSeen: {}, style: { off: 'balanced', def: 'balanced' },
  };
  let memStore = {};

  function get(k) {
    try { return window.localStorage.getItem(k); } catch (e) { return memStore[k] || null; }
  }
  function set(k, v) {
    try { window.localStorage.setItem(k, v); return true; }
    catch (e) { memStore[k] = v; return false; }
  }
  function del(k) {
    try { window.localStorage.removeItem(k); } catch (e) { /* ignore */ }
    delete memStore[k];
  }

  function loadSettings() {
    let s = {};
    try { s = JSON.parse(get(SKEY) || '{}') || {}; } catch (e) { s = {}; }
    return Object.assign({}, DEFAULTS, s);
  }
  function saveSettings(s) { set(SKEY, JSON.stringify(s)); }

  function hasCareer() { return !!get(KEY); }
  function loadCareer() {
    const raw = get(KEY);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }
  function saveCareer(league) {
    if (!league) return false;
    league.savedAt = Date.now();
    return set(KEY, JSON.stringify(league));
  }
  function deleteCareer() { del(KEY); }
  function careerSummary() {
    const raw = get(KEY);
    if (!raw) return null;
    try {
      const L = JSON.parse(raw);
      const t = L.teams[L.user.teamId];
      return { team: t.city + ' ' + t.name, season: L.year, w: t.w, l: t.l, coach: L.user.coach, phase: L.phase };
    } catch (e) { return null; }
  }

  // ---------- backup files ----------
  // a backup holds the career plus the global trophies and contest best
  function exportData(settings) {
    const raw = get(KEY);
    if (!raw) return null;
    let career;
    try { career = JSON.parse(raw); } catch (e) { return null; }
    return JSON.stringify({ game: 'retro-basketball', version: 1, exported: Date.now(), career, ach: (settings && settings.ach) || {}, best3pt: (settings && settings.best3pt) || null });
  }
  function exportName() {
    const s = careerSummary();
    const team = s ? s.team.split(' ').pop().toLowerCase().replace(/[^a-z0-9]/g, '') : 'career';
    return 'retro-basketball-' + team + '-' + (s ? s.season : 'save') + '.json';
  }
  // returns { L, ach, best3pt } or null when the file isn't a valid save
  function parseImport(text) {
    let d;
    try { d = JSON.parse(text); } catch (e) { return null; }
    const L = d && d.game === 'retro-basketball' ? d.career : d;
    if (!L || !Array.isArray(L.teams) || L.teams.length !== 30 || !L.players || typeof L.players !== 'object') return null;
    if (!L.user || !L.teams[L.user.teamId] || !Array.isArray(L.schedule) || !L.history) return null;
    return { L, ach: d && d.ach && typeof d.ach === 'object' ? d.ach : null, best3pt: d && d.best3pt && typeof d.best3pt.score === 'number' ? d.best3pt : null };
  }

  return { loadSettings, saveSettings, hasCareer, loadCareer, saveCareer, deleteCareer, careerSummary, exportData, exportName, parseImport, DEFAULTS };
})();
