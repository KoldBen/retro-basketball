'use strict';
// =====================================================================
//  Immediate-mode pixel UI: buttons, spatial focus navigation,
//  scroll areas, tabs, modals, toasts, text fields
// =====================================================================

const UI = (() => {
  const C = {
    bg: '#0b0e1a', panel: '#161c38', panel2: '#1e2650', hi: '#2e3a72', lo: '#0a0d1c',
    text: '#f4f4f4', dim: '#8a92b8', dark: '#4a5280', accent: '#ffb000', accent2: '#ff7a1a',
    good: '#3ddc84', bad: '#ff4d5e', gold: '#ffd23f', blue: '#4da3ff', purple: '#b07cff',
  };

  let widgets = [], prev = [];
  let focusId = null;
  let blockBase = false, inModal = false;
  let navHold = { dir: null, t: 0, next: 0 };
  let scrollStack = [];
  const scrolls = {};
  let pressId = null;        // widget id where pointer press began
  let consumedBack = false;
  let frameT = 0;
  let showFocus = false;
  let lastFocusId = null;

  // ---------- frame lifecycle ----------
  function begin(dt) {
    frameT += dt;
    prev = widgets;
    widgets = [];
    textBoxes = textBoxesNext; textBoxesNext = [];
    consumedBack = false;
    showFocus = Input.device === 'keyboard' || Input.device === 'gamepad';
    blockBase = !!modal;

    // pointer press target
    const P = Input.pointer;
    if (P.pressed) {
      pressId = null;
      for (let i = prev.length - 1; i >= 0; i--) {
        const w = prev[i];
        if (w.interactive && inside(P.x, P.y, w)) { pressId = w.id; break; }
      }
    }
    // keyboard/gamepad navigation
    const dirs = ['up', 'down', 'left', 'right'];
    let dir = null;
    for (const d of dirs) if (Input.isDown(d)) { dir = d; break; }
    for (const d of dirs) if (Input.pressed(d)) { dir = d; navHold = { dir: d, t: 0, next: 0.38 }; moveFocus(d); break; }
    if (dir && navHold.dir === dir) {
      navHold.t += dt;
      if (navHold.t >= navHold.next) { navHold.next += 0.085; moveFocus(dir); }
    } else if (!dir) navHold.dir = null;

    const ints = prev.filter(w => w.interactive && w.nav !== false);
    if (ints.length && (!focusId || !ints.find(w => w.id === focusId))) {
      // keep focus near previous position if possible
      const pref = ints.find(w => w.autofocus) || ints[0];
      focusId = pref.id;
    }
    if (focusId !== lastFocusId) { lastFocusId = focusId; }
  }

  function end() {
    if (Input.pointer.released) pressId = null;
  }

  function inside(x, y, w) {
    if (x < w.sx || y < w.sy || x >= w.sx + w.w || y >= w.sy + w.h) return false;
    if (w.clip) { const c = w.clip; if (x < c.x || y < c.y || x >= c.x + c.w || y >= c.y + c.h) return false; }
    return true;
  }

  function moveFocus(dir) {
    const ints = prev.filter(w => w.interactive && w.nav !== false);
    if (!ints.length) return;
    const cur = ints.find(w => w.id === focusId);
    if (!cur) { focusId = ints[0].id; return; }
    const cx = cur.vx + cur.w / 2, cy = cur.vy + cur.h / 2;
    let best = null, bestScore = Infinity;
    for (const w of ints) {
      if (w === cur) continue;
      const wx = w.vx + w.w / 2, wy = w.vy + w.h / 2;
      const dx = wx - cx, dy = wy - cy;
      let primary, secondary;
      if (dir === 'up') { if (dy >= -1) continue; primary = -dy; secondary = Math.abs(dx); }
      else if (dir === 'down') { if (dy <= 1) continue; primary = dy; secondary = Math.abs(dx); }
      else if (dir === 'left') { if (dx >= -1) continue; primary = -dx; secondary = Math.abs(dy); }
      else { if (dx <= 1) continue; primary = dx; secondary = Math.abs(dy); }
      // overlap bonus: prefer widgets aligned on the cross axis
      let overlap = 0;
      if (dir === 'up' || dir === 'down') overlap = Math.min(cur.vx + cur.w, w.vx + w.w) - Math.max(cur.vx, w.vx);
      else overlap = Math.min(cur.vy + cur.h, w.vy + w.h) - Math.max(cur.vy, w.vy);
      const score = primary + secondary * (overlap > 0 ? 0.3 : 2.2);
      if (score < bestScore) { bestScore = score; best = w; }
    }
    if (best) { focusId = best.id; Snd.move(); }
  }

  // ---------- widgets ----------
  // register a focusable/clickable rect; returns {hover, focus, down, clicked}
  function hit(id, x, y, w, h, opts = {}) {
    const sc = scrollStack[scrollStack.length - 1];
    const sx = x, sy = y - (sc ? sc.y : 0);
    const interactive = !opts.disabled && !(blockBase && !inModal);
    const wd = { id, sx, sy, vx: x, vy: sc ? (y - sc.y) : y, w, h, interactive, nav: opts.nav, clip: sc ? sc.rect : null, scroll: sc ? sc.id : null, cy: y, autofocus: opts.autofocus };
    // for spatial nav inside a scroll area use virtual (content) coords mapped to screen
    if (sc) { wd.vx = x; wd.vy = sc.rect.y + (y - sc.contentY) - sc.y; }
    widgets.push(wd);
    const P = Input.pointer;
    const over = interactive && inside(P.x, P.y, wd) && Input.device !== 'keyboard' && Input.device !== 'gamepad';
    if (over && P.moved && Input.device === 'mouse' && focusId !== id) { focusId = id; }
    const focus = focusId === id;
    let clicked = false;
    if (interactive) {
      if (P.released && pressId === id && inside(P.x, P.y, wd) && P.drag < 6 && !P.cancelled) clicked = true;
      if (focus && Input.pressed('confirm') && !opts.noKey && !Input.textFocused()) clicked = true;
    }
    const down = interactive && P.down && pressId === id && inside(P.x, P.y, wd);
    if (clicked) { focusId = id; }
    return { hover: over, focus: focus && (showFocus || over), down, clicked, interactive };
  }

  function button(id, x, y, w, h, label, opts = {}) {
    const st = hit(id, x, y, w, h, opts);
    if (opts.draw) opts.draw(x, y, w, h, st);
    else drawButton(x, y, w, h, label, st, opts);
    if (st.clicked && !opts.silent) (opts.sound ? opts.sound() : Snd.click());
    return st.clicked;
  }

  function drawButton(x, y, w, h, label, st, opts = {}) {
    const style = opts.style || 'normal';
    let fill = C.panel2, hi = C.hi, lo = C.lo, txt = C.text;
    if (style === 'primary') { fill = '#d96a00'; hi = '#ffa040'; lo = '#7a3500'; txt = '#fff'; }
    else if (style === 'good') { fill = '#1d8a4c'; hi = '#4fd48a'; lo = '#0b4626'; }
    else if (style === 'danger') { fill = '#a3243a'; hi = '#ff5a72'; lo = '#55101e'; }
    else if (style === 'ghost') { fill = '#111630'; hi = '#1f2850'; lo = '#080a16'; txt = C.dim; }
    else if (style === 'team' && opts.color) { fill = opts.color; hi = U.shade(opts.color, 0.3); lo = U.shade(opts.color, -0.5); txt = U.textOn(opts.color); }
    if (opts.selected) { fill = U.shade(fill, 0.18); }
    if (!st.interactive && opts.disabled) { fill = '#151a30'; hi = '#1c2242'; lo = '#0a0d1c'; txt = '#4a5280'; }
    const oy = st.down ? 1 : 0;
    Gfx.rect(x, y + 1, w, h, '#03040a');
    Gfx.rect(x, y + oy, w, h - 1, '#05060d');
    Gfx.rect(x + 1, y + 1 + oy, w - 2, h - 3, fill);
    Gfx.hline(x + 1, y + 1 + oy, w - 2, hi);
    Gfx.hline(x + 1, y + h - 3 + oy, w - 2, lo);
    if (st.focus || st.hover || opts.selected) {
      const fc = opts.selected && !(st.focus || st.hover) ? '#ffffff55' : C.accent;
      Gfx.frame(x - 1, y - 1 + oy, w + 2, h + 1, fc);
      if (st.focus && showFocus) {
        const blink = Math.floor(frameT * 3) % 2 === 0;
        if (blink) Font.draw('▶', x - 6, y + Math.floor((h - 7) / 2) + oy, C.accent);
      }
    }
    if (label != null) {
      const scale = opts.scale || 1;
      const tw = Font.measure(label, scale);
      let tx;
      if (opts.align === 'left') tx = x + 6;
      else tx = x + Math.floor((w - tw) / 2);
      const ty = y + Math.floor((h - 1 - 7 * scale) / 2) + oy;
      Font.draw(label, tx, ty, opts.textColor || txt, { scale, shadow: style === 'primary' ? '#7a3500' : '#05060d' });
    }
    if (opts.badge) {
      Gfx.circle(x + w - 3, y + 2 + oy, 4, C.bad);
      Font.draw(String(opts.badge), x + w - 3, y - 1 + oy, '#fff', { align: 'center' });
    }
  }

  // ---------- scroll areas ----------
  function beginScroll(id, x, y, w, h, contentH) {
    let s = scrolls[id];
    if (!s) s = scrolls[id] = { y: 0, vy: 0, drag: false, lastY: 0 };
    const maxY = Math.max(0, contentH - h);
    const P = Input.pointer;
    const over = P.x >= x && P.x < x + w && P.y >= y && P.y < y + h && !(blockBase && !inModal);
    if (over && P.wheel) { s.y += P.wheel * 24; s.vy = 0; }
    if (over && P.pressed) { s.drag = true; s.lastY = P.y; s.vy = 0; s.startY = P.y; }
    if (s.drag) {
      if (P.down) {
        if (P.drag > 6) { const dy = P.y - s.lastY; s.y -= dy; s.vy = -dy; }
        s.lastY = P.y;
      } else {
        s.drag = false;
        if (P.drag <= 6) s.vy = 0;
      }
    } else if (Math.abs(s.vy) > 0.1) {
      s.y += s.vy; s.vy *= 0.9;
    }
    // follow keyboard focus
    if (focusId && (Input.device === 'keyboard' || Input.device === 'gamepad')) {
      const fw = prev.find(w2 => w2.id === focusId && w2.scroll === id);
      if (fw) {
        const top = fw.cy - y; // content-relative
        if (top < s.y + 2) s.y = top - 2;
        else if (top + fw.h > s.y + h - 2) s.y = top + fw.h - h + 2;
      }
    }
    s.y = U.clamp(s.y, 0, maxY);
    const ctx = Gfx.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const entry = { id, y: Math.round(s.y), rect: { x, y, w, h }, contentY: y, maxY };
    scrollStack.push(entry);
    ctx.translate(0, -entry.y);
    return entry.y;
  }
  function endScroll() {
    const e = scrollStack.pop();
    const ctx = Gfx.ctx;
    ctx.restore();
    if (e && e.maxY > 0) {
      // scrollbar
      const r = e.rect;
      const barH = Math.max(10, Math.round(r.h * r.h / (r.h + e.maxY)));
      const by = r.y + Math.round((r.h - barH) * (e.y / e.maxY));
      Gfx.rect(r.x + r.w - 3, r.y, 2, r.h, '#0a0d1c');
      Gfx.rect(r.x + r.w - 3, by, 2, barH, C.dark);
    }
  }
  function scrollTo(id, y) { if (scrolls[id]) scrolls[id].y = y; else scrolls[id] = { y, vy: 0 }; }
  function resetScroll(id) { delete scrolls[id]; }

  // ---------- tabs ----------
  function tabs(id, x, y, w, h, labels, current, opts = {}) {
    const n = labels.length;
    const tw = Math.floor(w / n);
    let sel = current;
    for (let i = 0; i < n; i++) {
      const bx = x + i * tw;
      const st = hit(id + '_' + i, bx, y, tw - 1, h, { nav: opts.nav });
      const active = i === current;
      const fill = active ? (opts.color || '#d96a00') : (st.hover || st.focus ? '#26306a' : '#141a36');
      Gfx.rect(bx, y, tw - 1, h, fill);
      if (active) Gfx.hline(bx, y + h - 1, tw - 1, U.shade(opts.color || '#d96a00', 0.4));
      if (st.focus && showFocus) Gfx.frame(bx, y, tw - 1, h, C.accent);
      Font.draw(Font.fit(labels[i], tw - 4), bx + Math.floor(tw / 2), y + Math.floor((h - 7) / 2), active ? '#fff' : C.dim, { align: 'center' });
      if (st.clicked) { sel = i; Snd.click(); }
    }
    if (!blockBase || inModal) {
      if (Input.pressed('tabPrev')) { sel = (current + n - 1) % n; Snd.move(); }
      if (Input.pressed('tabNext')) { sel = (current + 1) % n; Snd.move(); }
    }
    return sel;
  }

  // ---------- back ----------
  function back() {
    if (consumedBack || (blockBase && !inModal)) return false;
    if (Input.textFocused()) return false;
    let b = Input.pressed('back');
    if (b) { consumedBack = true; Snd.back(); }
    return b;
  }

  // ---------- modal dialogs ----------
  let modal = null;
  function openModal(opts) {
    modal = Object.assign({ t: 0, buttons: [{ label: 'OK' }] }, opts);
    modal.lines = U.wrapText(modal.text || '', modal.wrap || 44);
  }
  function closeModal() { modal = null; }
  function drawModal(dt) {
    if (!modal) return;
    modal.t += dt;
    inModal = true;
    const W = Gfx.W, H = Gfx.H;
    const ctx = Gfx.ctx;
    ctx.globalAlpha = 0.65; Gfx.rect(0, 0, W, H, '#000'); ctx.globalAlpha = 1;
    const lines = modal.lines;
    const extraH = modal.extraH || 0;
    const mw = modal.width || Math.min(300, W - 20);
    const nb = modal.buttons.length;
    const vertical = nb > 3 || modal.vertical;
    const btnArea = vertical ? nb * 18 + 4 : 22;
    const mh = 24 + lines.length * 9 + extraH + btnArea + 10;
    const mx = Math.floor((W - mw) / 2);
    const appear = U.easeOutBack(Math.min(1, modal.t * 5));
    const my = Math.floor((H - mh) / 2 + (1 - appear) * 20);
    Gfx.panel(mx, my, mw, mh, { title: modal.title || '', titleColor: modal.titleColor || C.accent });
    let ty = my + 20;
    for (const l of lines) { Font.draw(l, mx + 10, ty, C.text); ty += 9; }
    if (modal.drawExtra) modal.drawExtra(mx + 10, ty, mw - 20, extraH);
    ty += extraH + 6;
    let chosen = null;
    if (vertical) {
      modal.buttons.forEach((b, i) => {
        if (button('modal_b' + i, mx + 10, ty + i * 18, mw - 20, 15, b.label, { style: b.style, disabled: b.disabled, autofocus: i === 0 })) chosen = b;
      });
    } else {
      const bw = Math.min(90, Math.floor((mw - 20 - (nb - 1) * 6) / nb));
      const total = nb * bw + (nb - 1) * 6;
      let bx = mx + Math.floor((mw - total) / 2);
      modal.buttons.forEach((b, i) => {
        if (button('modal_b' + i, bx, ty, bw, 16, b.label, { style: b.style || (i === 0 ? 'primary' : 'normal'), disabled: b.disabled, autofocus: i === 0 })) chosen = b;
        bx += bw + 6;
      });
    }
    const m = modal;
    if (!chosen && m.cancel !== false && Input.pressed('back')) { chosen = m.buttons[m.buttons.length - 1]; Snd.back(); consumedBack = true; }
    inModal = false;
    if (chosen) {
      if (modal === m) modal = null;
      if (chosen.action) chosen.action();
    }
  }

  // ---------- toasts ----------
  const toasts = [];
  function toast(text, color = C.good) { toasts.push({ text, color, t: 0 }); if (toasts.length > 4) toasts.shift(); }
  function drawToasts(dt) {
    let y = Gfx.H - 22;
    for (let i = toasts.length - 1; i >= 0; i--) {
      const t = toasts[i];
      t.t += dt;
      if (t.t > 2.6) { toasts.splice(i, 1); continue; }
      const a = t.t < 0.15 ? t.t / 0.15 : t.t > 2.2 ? (2.6 - t.t) / 0.4 : 1;
      const w = Font.measure(t.text) + 14;
      const x = Math.floor((Gfx.W - w) / 2);
      const ctx = Gfx.ctx;
      ctx.globalAlpha = a;
      Gfx.rect(x, y, w, 13, '#05060d');
      Gfx.rect(x + 1, y + 1, w - 2, 11, '#1a2148');
      Gfx.rect(x + 1, y + 1, 2, 11, t.color);
      Font.draw(t.text, x + 8, y + 3, '#fff');
      ctx.globalAlpha = 1;
      y -= 16;
    }
  }

  // ---------- text field ----------
  let editing = null;
  // text boxes drawn last frame, so a touch handler can open the keyboard during the tap
  let textBoxes = [], textBoxesNext = [];
  function textFieldAt(px, py) {
    return textBoxes.find(b => px >= b.x && px < b.x + b.w && py >= b.y && py < b.y + b.h) || null;
  }
  function textField(id, x, y, w, h, value, maxLen = 16) {
    textBoxesNext.push({ x, y, w, h, value, maxLen });
    const st = hit(id, x, y, w, h);
    const active = editing === id;
    if (st.clicked && !active) { editing = id; Input.beginText(value, maxLen); }
    let v = value;
    if (active) {
      v = Input.textValue().toUpperCase().replace(/[^A-Z0-9 .'\-]/g, '').slice(0, maxLen);
      if (Input.pressed('confirm') || Input.pressed('back') || (Input.pointer.pressed && !inside(Input.pointer.x, Input.pointer.y, { sx: x, sy: y, w, h }))) {
        editing = null; Input.endText();
      }
    }
    Gfx.rect(x, y, w, h, '#05060d');
    Gfx.rect(x + 1, y + 1, w - 2, h - 2, active ? '#202a5c' : '#10152e');
    if (st.focus || active) Gfx.frame(x - 1, y - 1, w + 2, h + 2, C.accent);
    Font.draw(v, x + 5, y + Math.floor((h - 7) / 2), '#fff');
    if (active && Math.floor(frameT * 2.5) % 2 === 0) Gfx.rect(x + 6 + Font.measure(v), y + 3, 4, h - 6, C.accent);
    return v;
  }
  function stopEditing() { if (editing) { editing = null; Input.endText(); } }

  // ---------- misc drawing helpers ----------
  function bar(x, y, w, h, frac, color, bg = '#0a0d1c') {
    frac = U.clamp(frac, 0, 1);
    Gfx.rect(x, y, w, h, bg);
    Gfx.rect(x, y, Math.round(w * frac), h, color);
    if (h > 2) Gfx.hline(x, y, Math.round(w * frac), U.shade(color, 0.3));
  }
  function stars(x, y, n, color = C.gold, dimColor = '#3a4170', max = 5) {
    for (let i = 0; i < max; i++) {
      Font.draw('★', x + i * 8, y, dimColor);
      if (n >= i + 1) Font.draw('★', x + i * 8, y, color);
      else if (n >= i + 0.5) Font.draw('◐', x + i * 8, y, color);
    }
    return max * 8;
  }
  function ratingColor(r) {
    if (r >= 90) return '#b07cff';
    if (r >= 80) return '#3ddc84';
    if (r >= 70) return '#a8e05f';
    if (r >= 60) return '#ffd23f';
    if (r >= 50) return '#ff9f43';
    return '#ff4d5e';
  }

  return {
    C, begin, end, hit, button, drawButton, beginScroll, endScroll, scrollTo, resetScroll, tabs, back,
    openModal, closeModal, drawModal, toast, drawToasts, textField, stopEditing, bar, stars, ratingColor,
    get modalOpen() { return !!modal; },
    get widgets() { return prev; },
    textFieldAt,       // last frame's widgets (used by the test tools)
    get focusId() { return focusId; },
    set focusId(v) { focusId = v; },
    get time() { return frameT; },
  };
})();
