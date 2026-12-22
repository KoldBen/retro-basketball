'use strict';
// =====================================================================
//  RETRO BASKETBALL - utility helpers
// =====================================================================

const U = {
  clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
  lerp(a, b, t) { return a + (b - a) * t; },
  invLerp(a, b, v) { return a === b ? 0 : (v - a) / (b - a); },
  remap(v, a, b, c, d) { return c + (d - c) * U.clamp((v - a) / (b - a), 0, 1); },
  approach(v, t, s) { return v < t ? Math.min(v + s, t) : Math.max(v - s, t); },
  dist(x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1; return Math.sqrt(dx * dx + dy * dy); },
  len(x, y) { return Math.sqrt(x * x + y * y); },
  sign(v) { return v < 0 ? -1 : v > 0 ? 1 : 0; },
  smooth(t) { t = U.clamp(t, 0, 1); return t * t * (3 - 2 * t); },
  easeOut(t) { return 1 - (1 - t) * (1 - t); },
  easeIn(t) { return t * t; },
  easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); },
  easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; },
  easeOutBack(t) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  angleDiff(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; },

  // ---------- random ----------
  rand(a = 0, b = 1) { return a + Math.random() * (b - a); },
  randi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); },
  chance(p) { return Math.random() < p; },
  pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; },
  wpick(arr, wfn) {
    let tot = 0;
    const w = new Array(arr.length);
    for (let i = 0; i < arr.length; i++) { const v = Math.max(0, wfn(arr[i], i)); w[i] = v; tot += v; }
    if (tot <= 0) return arr[Math.floor(Math.random() * arr.length)];
    let r = Math.random() * tot;
    for (let i = 0; i < arr.length; i++) { r -= w[i]; if (r <= 0) return arr[i]; }
    return arr[arr.length - 1];
  },
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  },
  gauss(m = 0, sd = 1) {
    let u = 0, v = 0;
    while (!u) u = Math.random();
    while (!v) v = Math.random();
    return m + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  },
  // deterministic hash-based random (for stable visuals)
  hash(n) {
    n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4);
    n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15);
    return (n >>> 0) / 4294967296;
  },
  seeded(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },

  // ---------- formatting ----------
  pad(n, w, ch = ' ') { let s = String(n); while (s.length < w) s = ch + s; return s; },
  padR(n, w, ch = ' ') { let s = String(n); while (s.length < w) s = s + ch; return s; },
  money(m) {
    if (m >= 100) return '$' + Math.round(m) + 'M';
    if (m < 1 && m > 0) return '$' + Math.round(m * 1000) + 'K';
    return '$' + (Math.round(m * 10) / 10).toFixed(1) + 'M';
  },
  pct(made, att) { return att > 0 ? (made / att * 100).toFixed(1) : '-'; },
  avg(total, gp) { return gp > 0 ? (total / gp).toFixed(1) : '0.0'; },
  // real time since the last drawn frame, for effects animated while drawing (any refresh rate)
  fdt() { const d = typeof Game !== 'undefined' && Game.dt; return d > 0 ? Math.min(d, 0.1) : 1 / 60; },
  // 'COACH SMITH' stays as is; a bare 'SMITH' becomes 'COACH SMITH'
  coachName(n) { n = String(n || 'COACH').toUpperCase(); return /^COACH\b/.test(n) ? n : 'COACH ' + n; },
  ordinal(n) {
    const s = ['TH', 'ST', 'ND', 'RD'], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  },
  clock(sec) {
    sec = Math.max(0, sec);
    if (sec < 60) {
      const t = Math.floor(sec * 10) / 10;
      return t.toFixed(1);
    }
    const s = Math.ceil(sec);
    const m = Math.floor(s / 60), r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  },
  height(inches) { return Math.floor(inches / 12) + "'" + (inches % 12) + '"'; },
  plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 'S'); },
  signed(n) { return (n > 0 ? '+' : '') + n; },

  // ---------- color ----------
  rgb(hex) {
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    const n = parseInt(hex, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  },
  hex(r, g, b) {
    const h = (v) => { v = U.clamp(Math.round(v), 0, 255).toString(16); return v.length < 2 ? '0' + v : v; };
    return '#' + h(r) + h(g) + h(b);
  },
  shade(hex, amt) { // amt -1..1 : darken / lighten
    const [r, g, b] = U.rgb(hex);
    if (amt < 0) return U.hex(r * (1 + amt), g * (1 + amt), b * (1 + amt));
    return U.hex(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt);
  },
  mix(h1, h2, t) {
    const a = U.rgb(h1), b = U.rgb(h2);
    return U.hex(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
  },
  lum(hex) { const [r, g, b] = U.rgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; },
  textOn(hex) { return U.lum(hex) > 0.6 ? '#10131f' : '#ffffff'; },
  colorDist(h1, h2) {
    const a = U.rgb(h1), b = U.rgb(h2);
    return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2) / 441;
  },
  rgba(hex, a) { const [r, g, b] = U.rgb(hex); return `rgba(${r},${g},${b},${a})`; },

  // ---------- misc ----------
  clone(o) { return JSON.parse(JSON.stringify(o)); },
  sum(arr, fn) { let s = 0; for (let i = 0; i < arr.length; i++) s += fn ? fn(arr[i]) : arr[i]; return s; },
  maxBy(arr, fn) { let best = null, bv = -Infinity; for (const x of arr) { const v = fn(x); if (v > bv) { bv = v; best = x; } } return best; },
  minBy(arr, fn) { let best = null, bv = Infinity; for (const x of arr) { const v = fn(x); if (v < bv) { bv = v; best = x; } } return best; },
  range(n) { const a = []; for (let i = 0; i < n; i++) a.push(i); return a; },
  wrapText(text, maxChars) {
    const words = String(text).split(/\s+/);
    const lines = [];
    let cur = '';
    for (const w of words) {
      if (w === '\n') { lines.push(cur); cur = ''; continue; }
      if (!cur.length) cur = w;
      else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
      else { lines.push(cur); cur = w; }
    }
    if (cur.length) lines.push(cur);
    return lines;
  },
};
