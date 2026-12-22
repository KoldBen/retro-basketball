'use strict';
// One command for every check, with a PASS/FAIL table at the end.
//   node tools/runall.js           full run   (about 2-4 min here, must stay under ~6)
//   node tools/runall.js --quick   shorter version of every check (under ~2 min)
// Options:
//   --only uitest,matchtest   run only these checks (a prefix works: --only career)
//   --seed N                  other random games (default 1)
//   --jobs N                  how many node processes at once (default: cores - 2, max 10)
//   --json FILE               also save the results as JSON
//   --rules                   print the pass rules and exit
// Each check runs as its own node process, several at once. Math.random is seeded
// through tools/seedrandom.js, so the same code always gives the same numbers.
// Exit code 1 if any check fails. Full output of every check goes to a temp folder
// (printed at the end). Owner: Quality Boss.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');

const ROOT = path.join(__dirname, '..');
const SEED_JS = path.join(__dirname, 'seedrandom.js');

// ---------------------------------------------------------------- baseline
// Measured with these exact seeds on the clean code (git 25a466f, 2026-12-22), see
// team/QA_BASELINE.md. Change only when the Team Lead approves a balance change.
const BASE = {
  matchPts: { full: 62.4, quick: 61.2 },   // AI vs AI points per team, 12-minute games (48 / first 12 seeds)
};
const RULE = {
  matchBand: { full: 4, quick: 6 },        // matchtest pts/team allowed away from BASE
  paceGap: { full: 0.05, quick: 0.10 },    // simtest pts/team vs matchtest pts/team
  passMin: 90,                             // % of passes caught, every pass style
};

// ---------------------------------------------------------------- options
const argv = process.argv.slice(2);
const KNOWN = new Set(['--quick', '--only', '--seed', '--jobs', '--json', '--rules', '--help', '-h']);
const TAKES = new Set(['--only', '--seed', '--jobs', '--json']);
for (let i = 0; i < argv.length; i++) {
  if (!KNOWN.has(argv[i])) { console.log('unknown option ' + argv[i] + ' (try --help)'); process.exit(2); }
  if (TAKES.has(argv[i])) i++;
}
const opt = (name, def) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] != null ? argv[i + 1] : def; };
if (argv.includes('--help') || argv.includes('-h')) {
  const head = [];
  for (const l of fs.readFileSync(__filename, 'utf8').split(/\r?\n/).slice(1)) { if (!l.startsWith('//')) break; head.push(l.replace(/^\/\/ ?/, '')); }
  console.log(head.join('\n'));
  process.exit(0);
}
const QUICK = argv.includes('--quick');
const MODE = QUICK ? 'quick' : 'full';
const SEED = String(opt('--seed', '1'));
const SEEDN = (parseInt(SEED, 10) || 1) >>> 0;
const JOBS = Math.max(1, +opt('--jobs', Math.max(2, Math.min(os.cpus().length - 2, 10))) || 1);
const ONLY = String(opt('--only', '')).split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const JSON_OUT = opt('--json', '');
const LIMIT = QUICK ? 150 : 300;          // seconds before a check counts as hung

// ---------------------------------------------------------------- helpers
const num = (re, s) => { const m = String(s).match(re); return m ? +m[1] : NaN; };
const all = (re, s) => [...String(s).matchAll(re)];
const fmt = (v, d = 1) => (isFinite(v) ? v.toFixed(d) : '?');
const pctOf = (a, b) => (b ? Math.round(a / b * 100) : 0);
// lines that look like a crash report ("ERROR ...", "TypeError: ...") in a tool's output
const crash = (o) => String(o).split('\n').filter(l => /^(ERROR\b|LOAD ERROR|\w*Error\b)/.test(l.trim())).slice(0, 3).map(l => '  ' + l.trim().slice(0, 220));
// the lines a tool prints after its "--- ERRORS: n" style marker
function after(out, marker, max = 6) {
  const lines = String(out).split(/\r?\n/);
  const i = lines.findIndex(l => l.startsWith(marker));
  if (i < 0) return [];
  return lines.slice(i + 1).filter(l => l.trim() && !l.startsWith('---')).slice(0, max).map(l => '  ' + l.slice(0, 220));
}
const tool = (file, ...args) => [path.join(__dirname, file), ...args.map(String)];

// ---------------------------------------------------------------- checks
// Each check: name, rule (plain words), jobs (node processes), parse(outputs, ctx) -> { ok, key, why[] }
const checks = [];

checks.push({
  name: 'globals', inline: true,
  rule: 'no top-level name (const/let/var/function/class at the start of a line) declared in two game scripts; no top-level window/document/location/top',
  run() {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const files = [...html.matchAll(/<script src="([^"?]+)[^"]*"><\/script>/g)].map(m => m[1]);
    const where = new Map(), why = [];
    for (const f of files) {
      let src;
      try { src = fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) { why.push('index.html lists ' + f + ' but it cannot be read'); continue; }
      for (const m of src.matchAll(/^(?:const|let|var|class|function\*?|async\s+function)\s+([A-Za-z_$][\w$]*)/gm)) {
        if (!where.has(m[1])) where.set(m[1], []);
        where.get(m[1]).push(f);
      }
    }
    for (const [n, fs2] of where) {
      if (fs2.length > 1) why.push('"' + n + '" is declared at the top of ' + fs2.join(' and '));
      if (['window', 'document', 'location', 'top'].includes(n)) why.push('"' + n + '" is a browser global (' + fs2[0] + ')');
    }
    return { ok: !why.length, key: where.size + ' top-level names in ' + files.length + ' scripts, ' + why.length + ' clashes', why, metrics: { names: where.size, scripts: files.length } };
  },
});

// every screen at three window shapes: 16:9 (480x270), iPad 1024x768 (480x360), wide 1102x540 (551x270)
for (const [name, size] of [['uitest', ''], ['uitest ipad', '1024x768'], ['uitest wide', '1102x540']]) checks.push({
  name,
  rule: 'uitest --layout' + (size ? ' --size ' + size : '') + ': 0 screen errors; layout 0 duplicate button ids, 0 overlaps, 0 offscreen, 0 tight',
  // same seed for all three, so they play the same career
  jobs: [{ args: tool('uitest.js', '--layout', ...(size ? ['--size', size] : [])), seed: SEED + '-uitest-0', est: 14 }],
  parse([o]) {
    const why = [];
    const errs = num(/--- ERRORS: (\d+)/, o);
    const lay = o.match(/--- LAYOUT \((\d+) frames\): (\d+) duplicate button ids, (\d+) overlaps, (\d+) offscreen, (\d+) tight/);
    if (/LOAD ERROR/.test(o)) why.push('a game script failed to load:', ...o.split(/\r?\n/).filter(l => /LOAD ERROR/.test(l)).slice(0, 3));
    if (!isFinite(errs)) why.push('no "--- ERRORS" line (the test crashed?)');
    else if (errs) why.push(errs + ' screen error(s):', ...after(o, '--- ERRORS:'));
    let dup = NaN, ov = NaN, off = NaN, tight = NaN;
    if (!lay) why.push('no "--- LAYOUT" line');
    else {
      [dup, ov, off, tight] = lay.slice(2).map(Number);
      if (dup + ov + off + tight) why.push('layout issues:', ...after(o, '--- LAYOUT', 10));
    }
    const scr = (o.match(/-> game screen (\d+x\d+)/) || [])[1];
    return { ok: !why.length, key: 'errors ' + errs + ' | layout: overlaps ' + ov + ', offscreen ' + off + ', tight ' + tight + ', dup ids ' + dup + (scr ? ' | ' + scr : ''), why, metrics: { errors: errs, dup, overlaps: ov, offscreen: off, tight, frames: lay ? +lay[1] : NaN, screen: scr } };
  },
});

const FUZZ_GAMES = QUICK ? 2 : 6;
checks.push({
  name: 'fuzztest',
  rule: 'fuzztest: 0 problems (crash, stuck phase, NaN, player far off the court), every mashed game finishes',
  jobs: [{ args: tool('fuzztest.js', FUZZ_GAMES, 1), est: QUICK ? 30 : 55 }],
  parse([o]) {
    const why = [];
    const probs = num(/--- PROBLEMS: (\d+)/, o);
    const games = all(/^game \d+ \(/gm, o).length;
    const oops = o.match(/alley-oops with a self-jumping receiver: (\d+)\/(\d+)/);
    if (!isFinite(probs)) why.push('no "--- PROBLEMS" line (the test crashed?)', ...crash(o));
    else if (probs) why.push(probs + ' problem(s):', ...after(o, '--- PROBLEMS:'));
    if (games !== FUZZ_GAMES) why.push('only ' + games + ' of ' + FUZZ_GAMES + ' games reported');
    return { ok: !why.length, key: 'problems ' + probs + ' | ' + games + ' mashed games, alley-oops ' + (oops ? oops[1] + '/' + oops[2] : '?') + ', tutorial/contest/clutch mashed', why, metrics: { problems: probs, games } };
  },
});

const CF_FRAMES = QUICK ? 7000 : 20000;
for (const [label, touch] of [['careerfuzz kb', false], ['careerfuzz touch', true]]) {
  const seed = SEEDN * 2 - (touch ? 0 : 1);   // seed 1 -> 1 and 2: both reach 14+ screens
  checks.push({
    name: label,
    rule: label + ': random buttons and keys through careers (' + CF_FRAMES + ' frames' + (touch ? ', touch HUD' : ', keyboard') + '): 0 errors (crashes or broken league data)',
    jobs: [{ args: tool('careerfuzz.js', CF_FRAMES, seed, ...(touch ? ['touch'] : [])), est: QUICK ? 15 : 40 }],
    parse([o]) {
      const why = [];
      const errs = num(/--- ERRORS: (\d+)/, o);
      const fr = o.match(/frames (\d+), match frames (\d+), seasons advanced (\d+), distinct buttons pressed (\d+)/);
      const scr = (o.match(/^screens: (.*)$/m) || ['', ''])[1].split(', ').filter(Boolean).length;
      if (!isFinite(errs)) why.push('no "--- ERRORS" line (the test crashed?)');
      else if (errs) why.push(errs + ' error(s) (seed ' + seed + '):', ...after(o, '--- ERRORS:'));
      if (!fr) why.push('no frames line');
      return { ok: !why.length, key: 'errors ' + errs + ' | ' + (fr ? fr[1] + ' frames, ' + fr[4] + ' buttons, ' + scr + ' screens' : '?') + ', seed ' + seed, why, metrics: { errors: errs, buttons: fr ? +fr[4] : NaN, screens: scr, seed } };
    },
  });
}

checks.push({
  name: 'inputtest',
  rule: 'inputtest: 0 problems at 60/120/144/240 Hz (pause/resume, no leaked presses, E passes, SPACE shoots)',
  jobs: [{ args: tool('inputtest.js'), est: 30 }],
  parse([o]) {
    const why = [];
    const probs = num(/--- PROBLEMS: (\d+)/, o);
    const hz = all(/^(\d+)Hz\s/gm, o).map(m => m[1]);
    if (!isFinite(probs)) why.push('no "--- PROBLEMS" line (the test crashed?)');
    else if (probs) why.push(probs + ' problem(s):', ...after(o, '--- PROBLEMS:'));
    if (hz.length !== 4) why.push('expected 4 refresh rates, got ' + hz.length);
    return { ok: !why.length, key: 'problems ' + probs + ' | ' + (hz.join('/') || '?') + ' Hz', why, metrics: { problems: probs } };
  },
});

checks.push({
  name: 'tuttest',
  rule: 'tuttest: exactly 4 lessons (the user wants 4 short ones), each completes, tutorial finishes',
  jobs: [{ args: tool('tuttest.js'), est: 3 }],
  parse([o]) {
    const why = [];
    const ls = all(/^(\d+)\.\s+(.+?)\s+(OK|TIMEOUT[^\n]*?)\s+([\d.]+)s\s*$/gm, o);
    const fin = /finished: true/.test(o);
    if (crash(o).length) why.push('crashed:', ...crash(o));
    if (ls.length !== 4) why.push('tutorial has ' + ls.length + ' lessons (must stay 4)');
    for (const m of ls) if (m[3] !== 'OK') why.push('lesson ' + m[1] + ' ' + m[2] + ': ' + m[3]);
    if (!fin) why.push('tutorial did not finish');
    return { ok: !why.length, key: ls.filter(m => m[3] === 'OK').length + '/' + ls.length + ' lessons OK (' + ls.map(m => m[4] + 's').join(' ') + ')' + (fin ? ', finished' : ''), why, metrics: { lessons: ls.length } };
  },
});

const BOT_GAMES = QUICK ? 1 : 3;
checks.push({
  name: 'bottest',
  rule: 'bottest: every bot game (real user controls) finishes, none stuck',
  jobs: [{ args: tool('bottest.js', BOT_GAMES, 2), est: QUICK ? 9 : 26 }],
  parse([o]) {
    const why = [];
    const games = all(/^game (\d+): BOT\((\w+)\) (\d+) - (\d+) (\w+)/gm, o);
    const tot = o.match(/bot totals over (\d+): wins (\d+), pts\/g ([\d.]+), FG (\d+)\/(\d+), 3P (\d+)\/(\d+)/);
    const perf = o.match(/perfect releases (\d+)\/(\d+)/);
    if (crash(o).length) why.push('crashed:', ...crash(o));
    for (const l of o.split(/\r?\n/)) if (/^STUCK|did not finish/.test(l)) why.push(l);
    if (games.length !== BOT_GAMES) why.push(games.length + ' of ' + BOT_GAMES + ' games finished');
    const key = games.length + '/' + BOT_GAMES + ' games' + (tot ? ' | bot ' + tot[3] + ' pts/g, wins ' + tot[2] + ', FG ' + pctOf(+tot[4], +tot[5]) + '%, 3P ' + tot[6] + '/' + tot[7] : '') + (perf ? ', perfect releases ' + perf[1] + '/' + perf[2] : '');
    return { ok: !why.length, key, why, metrics: { games: games.length, ptsPerGame: tot ? +tot[3] : NaN } };
  },
});

const CONTEST_N = QUICK ? 3 : 6;
checks.push({
  name: 'contesttest',
  rule: 'contesttest: every 3-point round finishes (none stuck)',
  jobs: [{ args: tool('contesttest.js', CONTEST_N), est: QUICK ? 3 : 5 }],
  parse([o]) {
    const why = [];
    const sk = all(/^(perfect|good|average|sloppy)\s+avg ([\d.]+)[^\n]*?finished (\d+)\/(\d+)[^\n]*$/gm, o);
    const ai = o.match(/AI round averages by 3PT rating: ([^\n]*)/);
    const ai99 = ai ? num(/99:([\d.]+)/, ai[1]) : NaN;
    if (crash(o).length) why.push('crashed:', ...crash(o));
    for (const m of sk) if (/STUCK/.test(m[0])) why.push(m[0].trim());
    if (sk.length !== 4) why.push('expected 4 bot skill lines, got ' + sk.length);
    if (!ai) why.push('no AI averages line');
    const by = Object.fromEntries(sk.map(m => [m[1], +m[2]]));
    return { ok: !why.length, key: 'bot avg score: perfect ' + fmt(by.perfect) + ', sloppy ' + fmt(by.sloppy) + ' | AI 99-rated shooter ' + fmt(ai99), why, metrics: { perfect: by.perfect, sloppy: by.sloppy, ai99 } };
  },
});

const CLUTCH_N = QUICK ? 2 : 4;
checks.push({
  name: 'clutchtest',
  rule: 'clutchtest: every clutch challenge plays to the end (none stuck)',
  jobs: [{ args: tool('clutchtest.js', CLUTCH_N), est: QUICK ? 8 : 16 }],
  parse([o]) {
    const why = [];
    const ch = all(/^\d+\. .+?stars 0\/1\/2\/3: (\d+)\/(\d+)\/(\d+)\/(\d+)[^\n]*$/gm, o);
    if (crash(o).length) why.push('crashed:', ...crash(o));
    for (const m of ch) if (/STUCK/.test(m[0])) why.push(m[0].trim());
    if (!ch.length) why.push('no challenge lines');
    const st = [0, 0, 0, 0];
    for (const m of ch) for (let i = 0; i < 4; i++) st[i] += +m[i + 1];
    return { ok: !why.length, key: ch.length + ' challenges x ' + CLUTCH_N + ' | bot stars 0/1/2/3: ' + st.join('/'), why, metrics: { challenges: ch.length, stars: st } };
  },
});

// matchtest: one 12-minute game per process, each with its own seed, so the set of
// matchups stays the same from run to run (fair before/after comparisons)
const MATCH_GAMES = QUICK ? 12 : 48;
checks.push({
  name: 'matchtest',
  rule: 'matchtest (' + MATCH_GAMES + ' AI-vs-AI 12-minute games): none stuck or unfinished, box score points = score, points per team within ' +
    RULE.matchBand[MODE] + ' of the baseline ' + BASE.matchPts[MODE],
  jobs: Array.from({ length: MATCH_GAMES }, (_, i) => ({ args: tool('matchtest.js', 1, 3), seed: SEED + '-match-' + (i + 1), est: 7.5 })),
  parse(outs, ctx) {
    const why = [];
    let pts = 0, teams = 0, fga = 0, tpa = 0, poss = 0, n = 0, fgPct = 0;
    outs.forEach((o, i) => {
      for (const l of o.split(/\r?\n/)) if (/^STUCK|did not finish|POINTS MISMATCH/.test(l)) why.push('game ' + (i + 1) + ': ' + l);
      const g = o.match(/^game \d+: (\w+) (\d+) @ (\w+) (\d+)/m);
      if (!g) { if (!why.some(w => w.startsWith('game ' + (i + 1) + ':'))) why.push('game ' + (i + 1) + ': no result line'); return; }
      pts += +g[2] + +g[4]; teams += 2;
      const a = o.match(/avg per team: PTS \S+\s+FG (\S+)% \(([\d.]+) FGA\)\s+3P \S+% \(([\d.]+) 3PA\)/);
      const p = num(/possessions\/team ([\d.]+)/, o);
      if (a && isFinite(+a[1]) && isFinite(p)) { fgPct += +a[1]; fga += +a[2]; tpa += +a[3]; poss += p; n++; }
    });
    const avg = teams ? pts / teams : NaN;
    ctx.matchPts = avg;
    const base = BASE.matchPts[MODE], band = RULE.matchBand[MODE];
    if (!isFinite(avg)) why.push('no games finished');
    else if (Math.abs(avg - base) > band) why.push('points per team ' + fmt(avg) + ' is more than ' + band + ' away from the baseline ' + base + ' (balance changed: approved?)');
    const key = fmt(avg) + ' pts/team (base ' + base + ' +-' + band + ') | FG ' + fmt(fgPct / n) + '%, 3PA ' + fmt(tpa / n) + ', poss ' + fmt(poss / n) + ' | ' + teams / 2 + ' games';
    return { ok: !why.length, key, why: why.slice(0, 8), metrics: { pts: avg, fgPct: fgPct / n, tpa: tpa / n, fga: fga / n, poss: poss / n, games: teams / 2 } };
  },
});

checks.push({
  name: 'simtest',
  rule: 'simtest: no NaN scores, 5 seasons complete; season-sim points per team within ' + Math.round(RULE.paceGap[MODE] * 100) +
    '% of matchtest (keep PACE in js/league/sim.js matched)',
  jobs: [{ args: tool('simtest.js'), seed: SEED + '-sim', est: 10 }],
  parse([o], ctx) {
    const why = [];
    const nan = num(/NaN: (\d+)/, o);
    const pts = num(/per team per game: PTS ([\d.]+)/, o);
    const tpa = num(/ 3PA ([\d.]+)/, o);
    if (crash(o).length) why.push('crashed:', ...crash(o));
    if (!isFinite(nan)) why.push('no season line');
    else if (nan) why.push(nan + ' games with NaN scores');
    if (!/after 5 seasons/.test(o)) why.push('the 5-season run did not complete');
    const ref = isFinite(ctx.matchPts) ? ctx.matchPts : BASE.matchPts[MODE];
    const refName = isFinite(ctx.matchPts) ? 'matchtest' : 'matchtest baseline';
    const gap = (pts - ref) / ref;
    const tol = RULE.paceGap[MODE];
    if (!isFinite(pts)) why.push('no points line');
    else if (Math.abs(gap) > tol) why.push('season sim scores ' + fmt(pts) + ' pts/team but real games (' + refName + ') ' + fmt(ref) + ': ' + (gap > 0 ? '+' : '') + fmt(gap * 100) + '%, allowed +-' + Math.round(tol * 100) + '% (re-match PACE in js/league/sim.js)');
    return { ok: !why.length, key: fmt(pts) + ' pts/team, 3PA ' + fmt(tpa) + ' | vs ' + refName + ' ' + fmt(ref) + ': ' + (gap > 0 ? '+' : '') + fmt(gap * 100) + '% (max +-' + Math.round(tol * 100) + '%)', why, metrics: { pts, tpa, gapPct: gap * 100 } };
  },
});

const PASS_GAMES = QUICK ? 1 : 3;
checks.push({
  name: 'passtest',
  rule: 'passtest: every pass style (stick held, stick let go, no aim) caught at least ' + RULE.passMin + '% of the time; every game finishes',
  jobs: [{ args: tool('passtest.js', PASS_GAMES, 0), seed: SEED + '-pass', est: QUICK ? 15 : 40 }],
  parse([o]) {
    const why = [];
    const st = all(/^(hold|release|none)\s+passes\s+(\d+)\s+caught\s+(\d+)%[^\n]*?computer passes caught (\d+)% of (\d+)/gm, o);
    if (crash(o).length) why.push('crashed:', ...crash(o));
    if (st.length !== 3) why.push('expected 3 pass styles, got ' + st.length);
    for (const m of st) if (+m[3] < RULE.passMin) why.push(m[1] + ': only ' + m[3] + '% of ' + m[2] + ' passes caught');
    if (/unfinished/.test(o)) why.push('a game did not finish:', ...o.split(/\r?\n/).filter(l => /unfinished/.test(l)).slice(0, 2).map(l => l.trim()));
    const by = Object.fromEntries(st.map(m => [m[1], +m[3]]));
    let ai = 0, aiN = 0; for (const m of st) { ai += +m[4] * +m[5] / 100; aiN += +m[5]; }
    return { ok: !why.length, key: 'caught: hold ' + by.hold + '%, release ' + by.release + '%, no aim ' + by.none + '% (min ' + RULE.passMin + '%) | computer ' + pctOf(ai, aiN) + '%', why, metrics: { hold: by.hold, release: by.release, none: by.none, ai: pctOf(ai, aiN) } };
  },
});

// ---------------------------------------------------------------- --rules
if (argv.includes('--rules')) {
  console.log('Pass rules (' + MODE + ' run):');
  for (const c of checks) console.log('- ' + c.name.padEnd(17) + c.rule);
  console.log('- every check:      exit code 0, nothing printed to stderr, done within ' + LIMIT + 's, prints its result line');
  process.exit(0);
}

// ---------------------------------------------------------------- run
const selected = checks.filter(c => !ONLY.length || ONLY.some(o => c.name.toLowerCase().startsWith(o)));
if (!selected.length) { console.log('no check matches --only ' + ONLY.join(',') + '. Checks: ' + checks.map(c => c.name).join(', ')); process.exit(2); }

function gitInfo() {
  try {
    const opts = { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 10000 };
    const rev = spawnSync('git', ['rev-parse', '--short', 'HEAD'], opts);
    if (rev.status !== 0) return 'no git';
    // --no-optional-locks: never take index.lock (the Release Boss may be committing)
    const st = spawnSync('git', ['--no-optional-locks', 'status', '--porcelain'], opts);
    const n = st.status === 0 ? st.stdout.split('\n').filter(Boolean).length : -1;
    return 'git ' + rev.stdout.trim() + (n > 0 ? ' + ' + n + ' changed file' + (n > 1 ? 's' : '') : n === 0 ? ' (clean)' : '');
  } catch (e) { return 'no git'; }
}

function logDir() {
  const base = path.join(os.tmpdir(), 'retrobb-runall');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const dir = path.join(base, stamp + '-' + MODE + '-' + process.pid);
  fs.mkdirSync(dir, { recursive: true });
  try {   // keep the newest 12 runs
    const old = fs.readdirSync(base).filter(d => /^\d{8}-\d{6}-/.test(d)).sort().reverse().slice(12);
    for (const d of old) fs.rmSync(path.join(base, d), { recursive: true, force: true });
  } catch (e) { /* not important */ }
  return dir;
}

const LOGS = logDir();
const queue = [];
for (const c of selected) {
  c.results = [];
  if (c.inline) continue;
  c.jobs.forEach((j, i) => queue.push({ c, i, j }));
}
queue.sort((a, b) => b.j.est - a.j.est);
const children = new Set();
const t0 = Date.now();
const fmtT = (s) => (s >= 60 ? Math.floor(s / 60) + 'm' + String(Math.round(s % 60)).padStart(2, '0') + 's' : Math.round(s) + 's');
console.log('Retro Basketball checks - ' + MODE + ' run, seed ' + SEED + ', ' + JOBS + ' at once - ' + gitInfo());

function runJob({ c, i, j }) {
  return new Promise((resolve) => {
    const start = Date.now();
    const env = Object.assign({}, process.env, { RB_SEED: j.seed || (SEED + '-' + c.name + '-' + i) });
    let out = '', err = '', timedOut = false, spawnErr = null;
    const ch = spawn(process.execPath, ['-r', SEED_JS, ...j.args], { cwd: ROOT, env, windowsHide: true });
    children.add(ch);
    const timer = setTimeout(() => { timedOut = true; try { ch.kill(); } catch (e) { /* gone */ } }, LIMIT * 1000);
    ch.stdout.on('data', d => { out += d; });
    ch.stderr.on('data', d => { err += d; });
    ch.on('error', e => { spawnErr = e; });
    ch.on('close', (code) => {
      clearTimeout(timer); children.delete(ch);
      out = out.replace(/\r\n/g, '\n'); err = err.replace(/\r\n/g, '\n');
      const r = { out, err, code, timedOut, spawnErr, start, end: Date.now() };
      c.results[i] = r;
      const name = c.name.replace(/\s+/g, '-') + (c.jobs.length > 1 ? '-' + String(i + 1).padStart(2, '0') : '');
      try { fs.writeFileSync(path.join(LOGS, name + '.txt'), 'node ' + j.args.map(a => path.relative(ROOT, a) || a).join(' ') + '   (RB_SEED=' + env.RB_SEED + ')\n' + out + (err ? '\n--- STDERR\n' + err : '')); } catch (e) { /* not important */ }
      if (process.stdout.isTTY) process.stdout.write('\r  ' + (++doneJobs) + '/' + queue.length + ' processes done   ');
      resolve();
    });
  });
}
let doneJobs = 0;

process.on('SIGINT', () => { for (const ch of children) { try { ch.kill(); } catch (e) { /* gone */ } } console.log('\nstopped'); process.exit(130); });

async function main() {
  let next = 0;
  const worker = async () => { while (next < queue.length) await runJob(queue[next++]); };
  await Promise.all(Array.from({ length: Math.min(JOBS, queue.length) }, worker));
  if (process.stdout.isTTY) process.stdout.write('\r' + ' '.repeat(40) + '\r');

  // verdicts (matchtest before simtest: simtest compares with it)
  const ctx = {};
  const rows = [];
  for (const c of selected) {
    let v;
    const t1 = Date.now();
    if (c.inline) {
      try { v = c.run(); } catch (e) { v = { ok: false, key: 'crashed', why: [String(e.stack || e).split('\n')[0]] }; }
      v.secs = (Date.now() - t1) / 1000;
    } else {
      const rs = c.results;
      const pre = [];
      rs.forEach((r, i) => {
        const tag = rs.length > 1 ? 'process ' + (i + 1) + ': ' : '';
        if (r.spawnErr) pre.push(tag + 'could not start node: ' + r.spawnErr.message);
        if (r.timedOut) pre.push(tag + 'still running after ' + LIMIT + 's, stopped (hung?)');
        else if (r.code !== 0) pre.push(tag + 'exit code ' + r.code);
        const errLines = r.err.split(/\r?\n/).filter(l => l.trim() && !/^\(node:\d+\) \w*Warning|--trace-(warnings|deprecation)/.test(l));
        if (errLines.length) pre.push(tag + 'printed to stderr: ' + errLines.slice(0, 3).join(' | ').slice(0, 300));
      });
      try { v = c.parse(rs.map(r => r.out), ctx); } catch (e) { v = { ok: false, key: 'could not read the output', why: [String(e.stack || e).split('\n').slice(0, 2).join(' | ')] }; }
      v.why = pre.concat(v.why || []);
      v.ok = v.ok && !pre.length;
      v.secs = (Math.max(...rs.map(r => r.end)) - Math.min(...rs.map(r => r.start))) / 1000;
    }
    rows.push({ name: c.name, ok: v.ok, secs: v.secs, key: v.key, why: v.why || [], metrics: v.metrics || {}, rule: c.rule });
  }

  // table
  console.log('');
  console.log('CHECK             RESULT   TIME  KEY NUMBERS');
  for (const r of rows) console.log(r.name.padEnd(17) + ' ' + (r.ok ? 'PASS' : 'FAIL') + '  ' + fmtT(r.secs).padStart(6) + '  ' + r.key);
  const failed = rows.filter(r => !r.ok);
  const wall = (Date.now() - t0) / 1000;
  console.log('');
  console.log('RESULT: ' + (failed.length ? 'FAIL - ' + failed.length + ' of ' + rows.length + ' checks failed (' + failed.map(r => r.name).join(', ') + ')' : 'PASS - all ' + rows.length + ' checks') + '   wall ' + fmtT(wall));
  for (const r of failed) {
    console.log('');
    console.log(r.name + ' FAILED - rule: ' + r.rule);
    for (const w of r.why.slice(0, 14)) console.log('  ' + w);
  }
  console.log('');
  console.log('full output of every check: ' + LOGS);
  if (JSON_OUT) {
    const data = { mode: MODE, seed: SEED, git: gitInfo(), when: new Date().toISOString(), wallSecs: wall, pass: !failed.length, base: BASE, rules: RULE, checks: rows };
    fs.writeFileSync(path.resolve(JSON_OUT), JSON.stringify(data, null, 1));
  }
  process.exitCode = failed.length ? 1 : 0;
}
main().catch(e => { console.log('runall crashed: ' + (e.stack || e)); process.exitCode = 1; });
