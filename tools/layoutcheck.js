// Layout checker, loaded into the uitest sandbox when run as
//   node tools/uitest.js --layout
// It records every text drawn on the main buffer each frame and reports
// text that overlaps other text or runs off the screen. Opaque fills drawn
// on top of text (panels, modals) hide it; scroll areas clip it.
(function () {
  const LC = { texts: [], clips: [], issues: new Map(), quiet: 0, frames: 0 };
  globalThis.__LC = LC;

  const where = () => {
    const s = Game.screen || {};
    let w = Game.screenName;
    if (s.tab != null) w += ':tab' + s.tab;
    if (s.view && typeof s.view === 'string') w += ':' + s.view;
    if (s.step != null && Game.screenName === 'setup') w += ':step' + s.step;
    if (UI.modalOpen) w += ':modal';
    return w;
  };

  const fdraw = Font.draw;
  Font.draw = function (text, x, y, color, opts) {
    const w = fdraw.apply(this, arguments);
    if (LC.quiet) return w;
    let scale = 1, align = 'left', octx = null;
    if (opts) {
      if (typeof opts === 'number') scale = opts;
      else { if (opts.scale) scale = opts.scale; if (opts.align) align = opts.align; if (opts.ctx) octx = opts.ctx; }
    }
    if (octx && octx !== Gfx.ctx) return w;          // drawn into an offscreen sprite
    const s = String(text);
    if (!s.trim()) return w;
    let px = Math.round(x);
    if (align === 'center') px = Math.round(x - w / 2); else if (align === 'right') px = Math.round(x - w);
    const st = Gfx.ctx.__st || { tx: 0, ty: 0, clip: null };
    let box = { x0: px + st.tx, y0: Math.round(y) + st.ty, x1: px + w + st.tx, y1: Math.round(y) + 7 * scale + st.ty };
    const top = LC.clips[LC.clips.length - 1];
    const c = st.clip;
    if (c) {
      const nb = { x0: Math.max(box.x0, c.x), y0: Math.max(box.y0, c.y), x1: Math.min(box.x1, c.x + c.w), y1: Math.min(box.y1, c.y + c.h) };
      if (nb.x1 <= nb.x0 || nb.y1 <= nb.y0) return w;
      nb.clipped = nb.x0 !== box.x0 || nb.x1 !== box.x1 || nb.y0 !== box.y0 || nb.y1 !== box.y1;
      box = nb;
    }
    const a = Gfx.ctx.globalAlpha;
    LC.texts.push(Object.assign(box, { s, alpha: a == null ? 1 : a, scroll: LC.clips.length > 0, decor: LC.decor > 0, slide: slidingIn() }));
    return w;
  };
  // the match intro slides the team badges and city names in from the screen
  // edges during its first 0.4 s (hud.js introOverlay: m.pt * 2.5): starting
  // off screen is the animation, not a layout bug (overlaps still count)
  const slidingIn = () => {
    const m = Game.screen && Game.screen.m;
    return !!(m && m.phase === 'intro' && m.pt < 0.4);
  };

  const bs = UI.beginScroll, es = UI.endScroll;
  UI.beginScroll = function () { LC.clips.push(1); return bs.apply(this, arguments); };
  UI.endScroll = function () { LC.clips.pop(); return es.apply(this, arguments); };

  // arena dressing (LED boards, floor lettering) is scenery, not layout
  LC.decor = 0;
  for (const k of ['drawBackground', 'drawScorerTable', 'drawFloor']) {
    const f = Court[k];
    if (f) Court[k] = function () { LC.decor++; try { return f.apply(this, arguments); } finally { LC.decor--; } };
  }

  const dt = UI.drawToasts;
  UI.drawToasts = function () { LC.quiet++; try { return dt.apply(this, arguments); } finally { LC.quiet--; } };

  // opaque fills hide text underneath
  const alphaOf = (c) => {
    if (typeof c !== 'string') return 1;
    if (/^#[0-9a-f]{8}$/i.test(c)) return parseInt(c.slice(7), 16) / 255;
    if (/^#[0-9a-f]{4}$/i.test(c)) return parseInt(c[4] + c[4], 16) / 255;
    const m = c.match(/rgba?\([^)]*,\s*([\d.]+)\s*\)/);
    if (m && c.startsWith('rgba')) return +m[1];
    return 1;
  };
  globalThis.__onFill = function (ctx, x, y, w, h) {
    if (ctx !== Gfx.ctx || w * h < 12 || !LC.texts.length) return;
    const a = (ctx.globalAlpha == null ? 1 : ctx.globalAlpha) * alphaOf(ctx.fillStyle);
    if (a < 0.6) return;
    const st = ctx.__st || { tx: 0, ty: 0, clip: null };
    let r = { x0: x + st.tx, y0: y + st.ty, x1: x + w + st.tx, y1: y + h + st.ty };
    const c = st.clip;
    if (c) {
      r = { x0: Math.max(r.x0, c.x), y0: Math.max(r.y0, c.y), x1: Math.min(r.x1, c.x + c.w), y1: Math.min(r.y1, c.y + c.h) };
      if (r.x1 <= r.x0 || r.y1 <= r.y0) return;
    }
    LC.texts = LC.texts.filter(t => {
      const ix = Math.min(t.x1, r.x1) - Math.max(t.x0, r.x0), iy = Math.min(t.y1, r.y1) - Math.max(t.y0, r.y0);
      if (ix <= 0 || iy <= 0) return true;
      return ix * iy < 0.5 * (t.x1 - t.x0) * (t.y1 - t.y0);
    });
  };

  // arena decorations scroll past the screen edges on purpose
  const decor = (t) => t.decor || /LET'S GO|●|^RB$|^[★☆◐]$/.test(t.s);
  const add = (kind, w, msg) => {
    const k = kind + ' ' + w + ' ' + msg;
    if (!LC.issues.has(k)) LC.issues.set(k, { kind, w, msg, n: 0 });
    LC.issues.get(k).n++;
  };

  const ub = UI.begin, ue = UI.end;
  UI.begin = function () { LC.texts = []; return ub.apply(this, arguments); };
  UI.end = function () {
    const r = ue.apply(this, arguments);
    LC.frames++;
    const W = Gfx.W, H = Gfx.H, w = where();
    // two buttons with one id share focus and clicks
    if (UI.widgets) {
      const seen = new Set();
      for (const wd of UI.widgets) { if (seen.has(wd.id)) add('DUP-ID', w, wd.id); seen.add(wd.id); }
    }
    const T = LC.texts.filter(t => t.alpha >= 0.35);
    for (const t of T) {
      if (decor(t) || t.slide) continue;
      if (t.x0 < 0 || t.x1 > W || t.y0 < 0 || t.y1 > H) add('OFFSCREEN', w, '"' + t.s + '"' + (t.x0 < 0 ? ' left' : '') + (t.x1 > W ? ' right' : '') + (t.y0 < 0 ? ' top' : '') + (t.y1 > H ? ' bottom' : ''));
    }
    for (let i = 0; i < T.length; i++) {
      for (let j = i + 1; j < T.length; j++) {
        const a = T[i], b = T[j];
        if (decor(a) || decor(b)) continue;
        if (a.s === b.s && Math.abs(a.x0 - b.x0) <= 4 && Math.abs(a.y0 - b.y0) <= 4) continue; // extrusion / shadow copies
        const ix = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), iy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        if (ix > 0 && iy > 0) add('OVERLAP', w, '"' + a.s + '" x "' + b.s + '" (' + ix + 'x' + iy + 'px)');
        else if (a.s.length < 2 || b.s.length < 2) continue;
        else if (ix > 0 && iy >= -1 && iy <= 0 && !a.clipped && !b.clipped) add('TOUCH', w, '"' + a.s + '" / "' + b.s + '" stacked with ' + (-iy) + 'px gap');
        else if (iy > 0 && ix >= -2 && ix <= 0 && !a.clipped && !b.clipped) add('TOUCH', w, '"' + a.s + '" | "' + b.s + '" side by side with ' + (-ix) + 'px gap');
      }
    }
    return r;
  };

  LC.report = function () {
    const list = [...LC.issues.values()];
    const order = { 'DUP-ID': 0, OVERLAP: 1, OFFSCREEN: 2, TOUCH: 3 };
    list.sort((a, b) => order[a.kind] - order[b.kind] || a.w.localeCompare(b.w));
    const lines = list.map(i => i.kind.padEnd(9) + ' ' + i.w.padEnd(24) + ' ' + i.msg + (i.n > 1 ? '  [' + i.n + ' frames]' : ''));
    return '--- LAYOUT (' + LC.frames + ' frames): ' + list.filter(i => i.kind === 'DUP-ID').length + ' duplicate button ids, ' + list.filter(i => i.kind === 'OVERLAP').length + ' overlaps, ' +
      list.filter(i => i.kind === 'OFFSCREEN').length + ' offscreen, ' + list.filter(i => i.kind === 'TOUCH').length + ' tight\n' + lines.join('\n');
  };
})();
