'use strict';
// =====================================================================
//  Low-resolution pixel renderer with crisp "sharp bilinear" upscale
// =====================================================================

const Gfx = (() => {
  const REF_W = 480, REF_H = 270;
  const G = {
    canvas: null, screen: null,   // visible canvas + ctx
    buf: null, ctx: null,         // low-res buffer
    mid: null, mctx: null,        // integer prescale buffer
    W: REF_W, H: REF_H,
    scale: 1, k: 1, dx: 0, dy: 0, dw: 0, dh: 0, dpr: 1, cw: 0, ch: 0,
    safe: { x: 0, y: 0, w: REF_W, h: REF_H },
    shakeT: 0, shakeMag: 0, shakeX: 0, shakeY: 0,
    onResize: [],
  };

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    return [c, x];
  }

  function init() {
    G.canvas = document.getElementById('screen');
    G.screen = G.canvas.getContext('2d');
    [G.buf, G.ctx] = makeCanvas(REF_W, REF_H);
    [G.mid, G.mctx] = makeCanvas(REF_W, REF_H);
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  }

  function resize() {
    G.dpr = Math.min(window.devicePixelRatio || 1, 3);
    G.cw = Math.max(1, Math.round(window.innerWidth * G.dpr));
    G.ch = Math.max(1, Math.round(window.innerHeight * G.dpr));
    G.canvas.width = G.cw; G.canvas.height = G.ch;
    const aspect = G.cw / G.ch;
    let W, H;
    if (aspect >= REF_W / REF_H) { H = REF_H; W = Math.round(REF_H * aspect); }
    else { W = REF_W; H = Math.round(REF_W / aspect); }
    W = Math.min(W, 640); H = Math.min(H, 380);
    G.W = W; G.H = H;
    G.buf.width = W; G.buf.height = H;
    G.ctx.imageSmoothingEnabled = false;
    G.scale = Math.min(G.cw / W, G.ch / H);
    G.dw = Math.round(W * G.scale); G.dh = Math.round(H * G.scale);
    G.dx = Math.floor((G.cw - G.dw) / 2); G.dy = Math.floor((G.ch - G.dh) / 2);
    G.k = Math.max(1, Math.ceil(G.scale - 0.02));
    G.mid.width = W * G.k; G.mid.height = H * G.k;
    G.mctx.imageSmoothingEnabled = false;
    G.safe.x = Math.floor((W - REF_W) / 2);
    G.safe.y = Math.floor((H - REF_H) / 2);
    for (const fn of G.onResize) fn();
  }

  function present() {
    const s = G.screen;
    s.fillStyle = '#000';
    s.fillRect(0, 0, G.cw, G.ch);
    const near = Math.abs(G.scale - Math.round(G.scale)) < 0.02;
    if (near) {
      s.imageSmoothingEnabled = false;
      s.drawImage(G.buf, G.dx, G.dy, G.dw, G.dh);
    } else {
      G.mctx.imageSmoothingEnabled = false;
      G.mctx.drawImage(G.buf, 0, 0, G.W * G.k, G.H * G.k);
      s.imageSmoothingEnabled = true;
      s.imageSmoothingQuality = 'high';
      s.drawImage(G.mid, G.dx, G.dy, G.dw, G.dh);
    }
  }

  function toGame(clientX, clientY) {
    return {
      x: (clientX * G.dpr - G.dx) / G.scale,
      y: (clientY * G.dpr - G.dy) / G.scale,
    };
  }

  // ---------- primitives (on low-res buffer unless ctx passed) ----------
  function rect(x, y, w, h, c, ctx = G.ctx) {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  function frame(x, y, w, h, c, ctx = G.ctx) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
  }
  function hline(x, y, w, c, ctx = G.ctx) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), 1); }
  function vline(x, y, h, c, ctx = G.ctx) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), 1, Math.round(h)); }
  function px(x, y, c, ctx = G.ctx) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }

  function line(x0, y0, x1, y1, c, ctx = G.ctx) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    ctx.fillStyle = c;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy, n = 0;
    while (n++ < 4000) {
      ctx.fillRect(x0, y0, 1, 1);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  // filled pixel ellipse
  function ellipse(cx, cy, rx, ry, c, ctx = G.ctx) {
    ctx.fillStyle = c;
    if (rx <= 0 || ry <= 0) return;
    const top = Math.ceil(cy - ry), bot = Math.floor(cy + ry);
    for (let y = top; y <= bot; y++) {
      const dy = (y + 0.5 - cy) / ry;
      if (Math.abs(dy) > 1) continue;
      const hw = rx * Math.sqrt(1 - dy * dy);
      const x0 = Math.round(cx - hw), x1 = Math.round(cx + hw);
      if (x1 > x0) ctx.fillRect(x0, y, x1 - x0, 1);
    }
  }
  function circle(cx, cy, r, c, ctx = G.ctx) { ellipse(cx, cy, r, r, c, ctx); }

  // outline ellipse (1px), optionally only an angular range (radians; 0 = +x, PI/2 = +y/down)
  function ellipseLine(cx, cy, rx, ry, c, ctx = G.ctx, a0 = 0, a1 = Math.PI * 2, thick = 1) {
    ctx.fillStyle = c;
    const steps = Math.max(24, Math.ceil((rx + ry) * 4 * Math.abs(a1 - a0) / (Math.PI * 2)));
    let lx = null, ly = null;
    for (let i = 0; i <= steps; i++) {
      const a = a0 + (a1 - a0) * (i / steps);
      const x = Math.round(cx + Math.cos(a) * rx), y = Math.round(cy + Math.sin(a) * ry);
      if (x !== lx || y !== ly) {
        ctx.fillRect(x, y, thick, thick);
        lx = x; ly = y;
      }
    }
  }

  // Retro panel with bevel
  function panel(x, y, w, h, opts = {}) {
    const ctx = opts.ctx || G.ctx;
    const fill = opts.fill || '#161c38';
    const hi = opts.hi || '#2e3a72';
    const lo = opts.lo || '#0a0d1c';
    const border = opts.border || '#05060d';
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    rect(x, y, w, h, border, ctx);
    rect(x + 1, y + 1, w - 2, h - 2, fill, ctx);
    hline(x + 1, y + 1, w - 2, hi, ctx);
    vline(x + 1, y + 1, h - 2, hi, ctx);
    hline(x + 1, y + h - 2, w - 2, lo, ctx);
    vline(x + w - 2, y + 1, h - 2, lo, ctx);
    if (opts.title) {
      const tc = opts.titleColor || '#ffb000';
      rect(x + 2, y + 2, w - 4, 11, opts.titleFill || '#0d1126', ctx);
      Font.draw(opts.title, x + 6, y + 4, tc);
    }
  }

  // dithered rectangle (checkerboard of 2 colors)
  function dither(x, y, w, h, c1, c2, ctx = G.ctx) {
    rect(x, y, w, h, c1, ctx);
    ctx.fillStyle = c2;
    for (let yy = 0; yy < h; yy++) for (let xx = (yy & 1); xx < w; xx += 2) ctx.fillRect(x + xx, y + yy, 1, 1);
  }

  // vertical gradient in bands (retro posterized)
  function gradient(x, y, w, h, cTop, cBot, bands = 8, ctx = G.ctx) {
    const bh = h / bands;
    for (let i = 0; i < bands; i++) {
      rect(x, y + Math.floor(i * bh), w, Math.ceil(bh) + 1, U.mix(cTop, cBot, i / (bands - 1)), ctx);
    }
  }

  function shake(mag, t) {
    if (Game && Game.settings && !Game.settings.shake) return;
    G.shakeMag = Math.max(G.shakeMag, mag);
    G.shakeT = Math.max(G.shakeT, t);
  }
  function updateShake(dt) {
    if (G.shakeT > 0) {
      G.shakeT -= dt;
      G.shakeX = Math.round(U.rand(-1, 1) * G.shakeMag);
      G.shakeY = Math.round(U.rand(-1, 1) * G.shakeMag);
      if (G.shakeT <= 0) { G.shakeMag = 0; G.shakeX = 0; G.shakeY = 0; }
    }
  }

  // CRT scanline overlay drawn on the visible canvas (optional)
  let scanCanvas = null, scanKey = '';
  function scanlines(alpha) {
    const key = G.cw + 'x' + G.ch + ':' + G.dh;
    if (key !== scanKey) {
      scanKey = key;
      const [c, x] = makeCanvas(G.cw, G.ch);
      const step = G.dh / G.H;
      x.fillStyle = '#000';
      for (let i = 0; i < G.H; i++) {
        const yy = Math.round(G.dy + i * step + step * 0.6);
        x.fillRect(G.dx, yy, G.dw, Math.max(1, Math.round(step * 0.35)));
      }
      scanCanvas = c;
    }
    G.screen.globalAlpha = alpha;
    G.screen.drawImage(scanCanvas, 0, 0);
    G.screen.globalAlpha = 1;
  }

  return {
    G, init, resize, present, toGame, makeCanvas,
    rect, frame, hline, vline, px, line, ellipse, circle, ellipseLine, panel, dither, gradient,
    shake, updateShake, scanlines,
    get ctx() { return G.ctx; },
    get W() { return G.W; },
    get H() { return G.H; },
    get safe() { return G.safe; },
  };
})();
