// Not a test by itself: a preload that makes Math.random repeatable, so a tool
// gives the same numbers every time on the same code (good for A/B checks).
//   RB_SEED=7 node -r ./tools/seedrandom.js tools/matchtest.js 12 3
// PowerShell: $env:RB_SEED=7; node -r ./tools/seedrandom.js tools/matchtest.js 12 3
// The tools hand the real Math object to their sandbox, so the game's own
// randomness follows the seed too (careerfuzz.js already has its own seed).
// tools/runall.js runs every check this way. Without RB_SEED it does nothing.
(function () {
  const raw = process.env.RB_SEED;
  if (raw == null || raw === '') return;
  let a = 0;
  if (/^\d+$/.test(raw)) a = Number(raw) >>> 0;
  else for (let i = 0; i < raw.length; i++) a = (Math.imul(a, 31) + raw.charCodeAt(i)) >>> 0;
  a = (a ^ 0x9e3779b9) >>> 0;
  // mulberry32
  Math.random = function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();
