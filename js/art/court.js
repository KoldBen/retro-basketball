'use strict';
// =====================================================================
//  Court geometry, projection and arena rendering
//  World units are feet. x: 0..94 (baseline to baseline), y: 0..50
//  (far sideline to near sideline), z: height.
// =====================================================================

const Court = (() => {
  const LEN = 94, WID = 50;
  const HOOP_X = [5.25, 88.75], HOOP_Y = 25, RIM_Z = 10, RIM_R = 0.75;
  const BOARD_X = [4, 90], BOARD_Z0 = 9.4, BOARD_Z1 = 13, BOARD_HALF = 3;
  const THREE_R = 23.75, CORNER_Y = 3, CORNER_X = 14;
  const KEY_Y0 = 17, KEY_Y1 = 33, FT_X = 19;
  const S = { ppf: 4.8, dep: 0.55, hz: 0.85, camX: 47, oy: 112 };

  function layout() {
    S.oy = 114 + Math.max(0, Math.floor((Gfx.H - 270) / 2));
  }
  function sx(x) { return Math.round((x - S.camX) * S.ppf + Gfx.W / 2); }
  function sy(y, z = 0) { return Math.round(S.oy + y * S.ppf * S.dep - z * S.ppf * S.hz); }
  function sxf(x) { return (x - S.camX) * S.ppf + Gfx.W / 2; }
  function syf(y, z = 0) { return S.oy + y * S.ppf * S.dep - z * S.ppf * S.hz; }
  // screen -> world floor point
  function toWorld(px, py) {
    return { x: (px - Gfx.W / 2) / S.ppf + S.camX, y: (py - S.oy) / (S.ppf * S.dep) };
  }

  function isThree(x, y, hoopIdx) {
    const hx = HOOP_X[hoopIdx];
    const u = hoopIdx === 0 ? x : LEN - x;
    if (u <= CORNER_X) return y < CORNER_Y || y > WID - CORNER_Y;
    return U.dist(x, y, hx, HOOP_Y) > THREE_R;
  }
  function inBounds(x, y) { return x >= 0 && x <= LEN && y >= 0 && y <= WID; }

  // ---------------------------------------------------------------
  //  pre-rendered layers
  // ---------------------------------------------------------------
  const FX0 = -9, FY0 = -5, FX1 = 103, FY1 = 55;
  let floor = null, stands = null, home = null, standsW = 0;
  const ROWS = 11, ROW_H = 7, STANDS_H = ROWS * ROW_H + 6;

  function build(homeTeam, opts = {}) {
    home = homeTeam;
    layout();
    buildFloor(homeTeam);
    buildStands(homeTeam, opts.occupancy == null ? 0.9 : opts.occupancy);
  }

  function woodPalette(kind) {
    if (kind === 'dark') return ['#7a604a', '#725843', '#816652', '#6c533f', '#786049'];
    return ['#dfaa6c', '#d9a365', '#e3b073', '#d49d60', '#dca76a'];
  }

  function buildFloor(t) {
    const ppf = S.ppf, dep = S.dep;
    const W = Math.ceil((FX1 - FX0) * ppf), H = Math.ceil((FY1 - FY0) * ppf * dep);
    const [c, x] = Gfx.makeCanvas(W, H);
    const PX = (wx) => Math.round((wx - FX0) * ppf);
    const PY = (wy) => Math.round((wy - FY0) * ppf * dep);
    const rand = U.seeded(t.id * 977 + 13);
    // apron
    const apron = U.shade(t.pri, -0.42);
    x.fillStyle = apron; x.fillRect(0, 0, W, H);
    // subtle apron texture
    x.fillStyle = U.shade(apron, -0.12);
    for (let yy = 0; yy < H; yy += 2) x.fillRect(0, yy, W, 1);
    // hardwood
    const cx0 = PX(0), cy0 = PY(0), cx1 = PX(LEN), cy1 = PY(WID);
    const pal = woodPalette(t.floor);
    if (t.floor === 'parquet') {
      const A = '#cf9a5e', B = '#bf8a50', A2 = '#c79257', B2 = '#b7834a';
      const bw = 12, bh = 7;
      for (let by = cy0; by < cy1; by += bh) {
        for (let bx = cx0; bx < cx1; bx += bw) {
          const alt = (((bx - cx0) / bw) + ((by - cy0) / bh)) % 2 === 0;
          const w = Math.min(bw, cx1 - bx), h = Math.min(bh, cy1 - by);
          x.fillStyle = alt ? A : B; x.fillRect(bx, by, w, h);
          x.fillStyle = alt ? A2 : B2;
          if (alt) { for (let k = 1; k < h; k += 2) x.fillRect(bx, by + k, w, 1); }
          else { for (let k = 2; k < w; k += 3) x.fillRect(bx + k, by, 1, h); }
        }
      }
    } else {
      for (let yy = cy0; yy < cy1; yy += 2) {
        let xx = cx0;
        while (xx < cx1) {
          const len = 14 + Math.floor(rand() * 40);
          const col = pal[Math.floor(rand() * pal.length)];
          const w = Math.min(len, cx1 - xx);
          x.fillStyle = col; x.fillRect(xx, yy, w, Math.min(2, cy1 - yy));
          x.fillStyle = U.shade(col, -0.1); x.fillRect(xx, yy + 1, w, 1);
          x.fillStyle = U.shade(col, -0.22); x.fillRect(xx + w - 1, yy, 1, 2);
          xx += len;
        }
      }
      // sheen band
      x.globalAlpha = 0.08; x.fillStyle = '#ffffff';
      x.fillRect(cx0, PY(8), cx1 - cx0, PY(14) - PY(8));
      x.globalAlpha = 1;
    }
    // three-point area slightly darker
    // paint (keys)
    const paint = t.pri;
    for (const side of [0, 1]) {
      const kx0 = side === 0 ? PX(0) : PX(LEN - FT_X);
      const kx1 = side === 0 ? PX(FT_X) : PX(LEN);
      x.fillStyle = paint;
      x.fillRect(kx0, PY(KEY_Y0), kx1 - kx0, PY(KEY_Y1) - PY(KEY_Y0));
      x.fillStyle = U.shade(paint, -0.12);
      for (let yy = PY(KEY_Y0); yy < PY(KEY_Y1); yy += 2) x.fillRect(kx0, yy, kx1 - kx0, 1);
    }
    // center circle logo
    const ccx = PX(47), ccy = PY(25);
    Gfx.ellipse(ccx, ccy, 6 * ppf, 6 * ppf * dep, U.shade(t.pri, 0.05), x);
    Gfx.ellipse(ccx, ccy, 4.2 * ppf, 4.2 * ppf * dep, t.sec === '#FFFFFF' ? U.shade(t.pri, -0.25) : t.sec, x);
    Gfx.ellipse(ccx, ccy, 3.6 * ppf, 3.6 * ppf * dep, t.pri, x);
    const logoC = U.colorDist(t.pri, '#ffffff') < 0.25 ? '#10131f' : '#ffffff';
    Font.draw(t.abbr, ccx, ccy - 7, logoC, { scale: 2, align: 'center', ctx: x, shadow: U.shade(t.pri, -0.5) });

    // lines
    const LC = '#f3efe4';
    const L = (x0, y0, x1, y1) => Gfx.line(PX(x0), PY(y0), PX(x1), PY(y1), LC, x);
    L(0, 0, LEN, 0); L(0, WID, LEN, WID); L(0, 0, 0, WID); L(LEN, 0, LEN, WID);
    L(47, 0, 47, WID);
    Gfx.ellipseLine(ccx, ccy, 6 * ppf, 6 * ppf * dep, LC, x);
    Gfx.ellipseLine(ccx, ccy, 2 * ppf, 2 * ppf * dep, LC, x);
    for (const side of [0, 1]) {
      const hx = HOOP_X[side];
      const dirS = side === 0 ? 1 : -1;
      const ftx = side === 0 ? FT_X : LEN - FT_X;
      const bx = side === 0 ? 0 : LEN;
      // key outline
      L(bx, KEY_Y0, ftx, KEY_Y0); L(bx, KEY_Y1, ftx, KEY_Y1); L(ftx, KEY_Y0, ftx, KEY_Y1);
      // free throw circle: solid outer half, dashed inner half
      const fcx = PX(ftx), fcy = PY(25);
      if (side === 0) {
        Gfx.ellipseLine(fcx, fcy, 6 * ppf, 6 * ppf * dep, LC, x, -Math.PI / 2, Math.PI / 2);
        dashedArc(x, fcx, fcy, 6 * ppf, 6 * ppf * dep, Math.PI / 2, Math.PI * 1.5, LC);
      } else {
        Gfx.ellipseLine(fcx, fcy, 6 * ppf, 6 * ppf * dep, LC, x, Math.PI / 2, Math.PI * 1.5);
        dashedArc(x, fcx, fcy, 6 * ppf, 6 * ppf * dep, -Math.PI / 2, Math.PI / 2, LC);
      }
      // restricted area
      const hcx = PX(hx), hcy = PY(HOOP_Y);
      if (side === 0) Gfx.ellipseLine(hcx, hcy, 4 * ppf, 4 * ppf * dep, LC, x, -Math.PI / 2, Math.PI / 2);
      else Gfx.ellipseLine(hcx, hcy, 4 * ppf, 4 * ppf * dep, LC, x, Math.PI / 2, Math.PI * 1.5);
      // three point line
      const a = Math.asin((25 - CORNER_Y) / THREE_R);
      const cxEnd = side === 0 ? CORNER_X : LEN - CORNER_X;
      L(bx, CORNER_Y, cxEnd, CORNER_Y); L(bx, WID - CORNER_Y, cxEnd, WID - CORNER_Y);
      if (side === 0) Gfx.ellipseLine(hcx, hcy, THREE_R * ppf, THREE_R * ppf * dep, LC, x, -a, a);
      else Gfx.ellipseLine(hcx, hcy, THREE_R * ppf, THREE_R * ppf * dep, LC, x, Math.PI - a, Math.PI + a);
      // lane hash marks
      for (const hm of [7, 8, 11, 14]) {
        const mx = side === 0 ? hm : LEN - hm;
        x.fillStyle = LC;
        x.fillRect(PX(mx), PY(KEY_Y0) - 2, 1, 2);
        x.fillRect(PX(mx), PY(KEY_Y1) + 1, 1, 2);
      }
      // baseline under-hoop marking
      x.fillStyle = LC; x.fillRect(PX(side === 0 ? 4 : 90), PY(22), 1, PY(28) - PY(22));
    }
    // apron text
    const name = t.name.toUpperCase();
    const textC = U.colorDist(apron, t.sec) > 0.2 ? t.sec : '#ffffff';
    Font.draw(name, PX(47), PY(WID) + 3, textC, { align: 'center', ctx: x });
    Font.draw(t.city.toUpperCase(), PX(20), PY(WID) + 3, U.shade(textC, -0.2), { align: 'center', ctx: x });
    Font.draw(t.city.toUpperCase(), PX(74), PY(WID) + 3, U.shade(textC, -0.2), { align: 'center', ctx: x });
    Font.draw(t.name.toUpperCase(), PX(12), PY(FY0) + 2, U.shade(textC, -0.3), { align: 'center', ctx: x });
    Font.draw(t.name.toUpperCase(), PX(82), PY(FY0) + 2, U.shade(textC, -0.3), { align: 'center', ctx: x });
    floor = c;
  }

  function dashedArc(ctx, cx, cy, rx, ry, a0, a1, c) {
    const n = 18;
    for (let i = 0; i < n; i += 2) {
      Gfx.ellipseLine(cx, cy, rx, ry, c, ctx, a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n);
    }
  }

  const SHIRTS = ['#e8e8e8', '#2a2a2a', '#3a5bd6', '#d63a3a', '#2fa35a', '#e0c030', '#8a5ad6', '#d6782a', '#4a4a5a', '#6a7a8a'];
  function buildStands(t, occupancy = 0.9) {
    standsW = Math.ceil((LEN + 70) * S.ppf);
    const [c, x] = Gfx.makeCanvas(standsW, STANDS_H);
    const rand = U.seeded(t.id * 31 + 7);
    x.fillStyle = '#0b0d18'; x.fillRect(0, 0, standsW, STANDS_H);
    for (let r = 0; r < ROWS; r++) {
      const f = 0.42 + 0.58 * (r / (ROWS - 1));
      const y0 = r * ROW_H + 4;
      // riser + seat backs
      x.fillStyle = U.shade(U.mix('#1a1e30', t.pri, 0.35), -(1 - f) * 0.6);
      x.fillRect(0, y0 + 3, standsW, ROW_H - 2);
      x.fillStyle = U.shade('#0e1120', -(1 - f) * 0.4);
      x.fillRect(0, y0 + ROW_H + 1, standsW, 1);
      // aisles
      for (let ax = 60 + (r % 2) * 3; ax < standsW; ax += 120) {
        x.fillStyle = U.shade('#2a2e40', -(1 - f) * 0.6);
        x.fillRect(ax, y0, 5, ROW_H + 1);
      }
      // fans
      for (let px = (r % 2) * 3; px < standsW - 5; px += 5 + (rand() < 0.3 ? 1 : 0)) {
        if (((px - 60 - (r % 2) * 3) % 120 + 120) % 120 < 6) continue;
        if (rand() > occupancy) continue;
        const shirt = rand() < 0.45 ? t.pri : rand() < 0.3 ? t.sec : SHIRTS[Math.floor(rand() * SHIRTS.length)];
        const skin = Sprites.SKIN[Math.floor(rand() * 6)];
        const hair = Sprites.HAIR[Math.floor(rand() * 5)];
        const sh = (col) => U.shade(col, -(1 - f) * 0.7);
        x.fillStyle = sh(shirt); x.fillRect(px, y0 + 3, 4, 3);
        x.fillStyle = sh(skin); x.fillRect(px + 1, y0, 2, 3);
        x.fillStyle = sh(hair); x.fillRect(px + 1, y0, 2, 1);
        if (rand() < 0.06) { x.fillStyle = sh('#f4f4f4'); x.fillRect(px - 1, y0 - 2, 5, 3); x.fillStyle = sh(t.pri); x.fillRect(px, y0 - 1, 3, 1); }
      }
    }
    stands = c;
  }

  // ---------------------------------------------------------------
  //  per-frame drawing
  // ---------------------------------------------------------------
  const flashes = [];
  function drawBackground(time, excite, banners, jerseys) {
    const ctx = Gfx.ctx;
    const W = Gfx.W;
    // arena darkness
    const topY = sy(-5) - STANDS_H - 2;
    Gfx.rect(0, 0, W, Gfx.H, '#07080f');
    if (topY > 0) Gfx.gradient(0, 0, W, topY + 1, '#06070d', '#10142a', 6);
    // light rig
    for (let i = 0; i < 9; i++) {
      const lx = Math.round(W * (i + 0.5) / 9);
      Gfx.rect(lx - 3, Math.max(2, topY - 22), 7, 2, '#2a2f45');
      Gfx.rect(lx - 2, Math.max(4, topY - 20), 5, 1, '#fff6c8');
    }
    // stands with bobbing chunks
    const baseX = sx(47) - Math.round(standsW / 2);
    const chunk = 40;
    for (let r = 0; r < ROWS; r++) {
      const ry = r * ROW_H + 3;
      for (let cxp = 0; cxp < standsW; cxp += chunk) {
        const dx = baseX + cxp;
        if (dx > W || dx + chunk < 0) continue;
        const ph = U.hash(r * 131 + cxp * 7) * 6.28;
        const speed = 6 + excite * 10;
        let off = 0;
        const amp = excite > 0.75 ? 2 : excite > 0.35 ? 1 : 0;
        if (amp) off = -Math.round((Math.sin(time * speed + ph) * 0.5 + 0.5) * amp);
        else if (Math.sin(time * 1.3 + ph) > 0.97) off = -1;
        ctx.drawImage(stands, cxp, ry, chunk, ROW_H + 1, dx, topY + ry + off, chunk, ROW_H + 1);
      }
    }
    // camera flashes
    const fdt = U.fdt();
    if (Math.random() < (0.02 + excite * 0.25) * fdt * 60) flashes.push({ x: U.randi(0, W), y: topY + U.randi(2, STANDS_H - 6), t: 0.08 });
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      f.t -= fdt;
      if (f.t <= 0) { flashes.splice(i, 1); continue; }
      Gfx.rect(f.x, f.y, 2, 2, '#ffffff');
      Gfx.px(f.x - 1, f.y, '#fffbd0'); Gfx.px(f.x + 2, f.y + 1, '#fffbd0');
    }
    // championship banners and retired numbers hang from the rafters in front of the upper deck:
    // titles over one end of the arena, jerseys over the other, clear of the scoreboard
    const titles = banners ? banners.slice(0, 8) : [];
    const nums = jerseys ? jerseys.slice(0, 6) : [];
    const by = Math.max(3, topY - 16);
    const trim = home.sec === '#FFFFFF' ? '#f0f0f0' : home.sec;
    const wire = (x) => { ctx.globalAlpha = 0.6; Gfx.vline(x, 0, by, '#8a92b8'); ctx.globalAlpha = 1; };
    let bx = Math.round(sx(10) - titles.length * 7);
    for (const yr of titles) {
      wire(bx + 5);
      Gfx.rect(bx - 1, by - 1, 13, 17, '#05060d');
      Gfx.rect(bx, by, 11, 15, trim);
      Gfx.rect(bx + 1, by + 1, 9, 12, home.pri);
      Gfx.rect(bx + 1, by + 13, 4, 2, home.pri); Gfx.rect(bx + 6, by + 13, 4, 2, home.pri);
      Font.draw(String(yr).slice(2), bx + 6, by + 4, '#ffffff', { align: 'center' });
      bx += 14;
    }
    // retired jerseys: inverted colors with a little collar
    const body = U.colorDist(trim, home.pri) < 0.2 ? '#f0f0f0' : trim;
    const dark = U.shade(home.pri, -0.35);
    bx = Math.round(sx(84) - nums.length * 7);
    for (const j of nums) {
      wire(bx + 6);
      Gfx.rect(bx - 1, by - 1, 14, 18, '#05060d');
      Gfx.rect(bx, by, 12, 16, dark);
      Gfx.rect(bx + 1, by + 1, 10, 14, body);
      Gfx.rect(bx + 4, by + 1, 4, 2, dark);
      Font.draw(String(j.num), bx + 6, by + 5, home.pri, { align: 'center' });
      bx += 14;
    }
    // ribbon board
    const rbY = topY + STANDS_H - 1;
    Gfx.rect(0, rbY, W, 7, '#05060c');
    Gfx.rect(0, rbY + 1, W, 5, U.shade(home.pri, -0.5));
    const msg = excite > 0.7 ? '  ** MAKE SOME NOISE ** ' : `  LET'S GO ${home.name.toUpperCase()}  ★  ${home.city.toUpperCase()}  ★ `;
    const mw = Font.measure(msg) + 6;
    const scroll = Math.floor(time * 30) % mw;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, rbY + 1, W, 5); ctx.clip();
    for (let xx = -scroll; xx < W; xx += mw) Font.draw(msg, xx, rbY, U.colorDist(home.pri, '#000') < 0.15 ? '#ffd23f' : U.shade(home.sec, 0.2));
    ctx.restore();
  }

  function drawScorerTable(time, homeScore, awayScore) {
    // table on far apron, centered
    const x0 = sx(37), x1 = sx(57);
    const yTop = sy(-3.2, 2.6), yBot = sy(-3.2, 0);
    Gfx.rect(x0, yTop, x1 - x0, yBot - yTop, '#11131f');
    Gfx.rect(x0, yTop, x1 - x0, 2, '#3a3f58');
    Gfx.rect(x0 + 2, yTop + 3, x1 - x0 - 4, yBot - yTop - 4, U.shade(home.pri, -0.35));
    const txt = home.abbr + ' ' + homeScore + '  ●  ' + awayScore;
    const ctx = Gfx.ctx;
    ctx.save(); ctx.beginPath(); ctx.rect(x0 + 2, yTop + 3, x1 - x0 - 4, yBot - yTop - 4); ctx.clip();
    const tw = Font.measure(txt) + 20;
    const off = Math.floor(time * 18) % tw;
    for (let xx = x0 + 2 - off; xx < x1; xx += tw) Font.draw(txt, xx, yTop + 3, '#ffd23f');
    ctx.restore();
  }

  function drawFloor() {
    Gfx.ctx.drawImage(floor, sx(FX0), sy(FY0));
  }

  // hoop pieces. side 0 = left, 1 = right
  function drawStanchion(side, team) {
    const xb = side === 0 ? -4.5 : LEN + 4.5;
    const pad = team ? team.pri : '#2a3a7a';
    // base box
    const x0 = sx(xb - 1.6), x1 = sx(xb + 1.6);
    const topY = sy(22.5, 3.6), frontTop = sy(27.5, 3.6), frontBot = sy(27.5, 0);
    Gfx.rect(x0, topY, x1 - x0, frontTop - topY, U.shade(pad, 0.15));
    Gfx.rect(x0, frontTop, x1 - x0, frontBot - frontTop, pad);
    Gfx.rect(x0, frontTop, x1 - x0, 1, U.shade(pad, 0.35));
    Gfx.rect(x0, frontBot - 1, x1 - x0, 1, U.shade(pad, -0.4));
    Font.draw('RB', Math.round((x0 + x1) / 2), frontTop + 2, '#ffffff', { align: 'center' });
  }

  function drawHoopBack(side, shake = 0, team) {
    const dir = side === 0 ? 1 : -1;
    const xb = side === 0 ? -4.5 : LEN + 4.5;
    const bxw = BOARD_X[side];
    const oy = shake ? Math.round(Math.sin(shake * 60) * 1.5) : 0;
    // pole
    const poleX = sx(xb);
    const poleTop = sy(25, 12.8), poleBot = sy(25, 3.6);
    Gfx.rect(poleX - 1, poleTop, 3, poleBot - poleTop, '#3c4258');
    Gfx.rect(poleX - 1, poleTop, 1, poleBot - poleTop, '#5a6078');
    // arm
    Gfx.line(poleX, poleTop, sx(bxw - dir * 0.6), sy(25, 11.6) + oy, '#4a5068');
    Gfx.line(poleX, poleTop + 1, sx(bxw - dir * 0.6), sy(25, 11.6) + 1 + oy, '#2e3346');
    Gfx.line(poleX, poleTop + 4, sx(bxw - dir * 0.6), sy(25, 10.4) + oy, '#2e3346');
    // backboard (parallelogram faked with skew)
    const k = 2.2 * -dir; // near edge offset
    const bx = sx(bxw);
    const yNT = sy(25 + BOARD_HALF, BOARD_Z1) + oy, yNB = sy(25 + BOARD_HALF, BOARD_Z0) + oy;
    const yFT = sy(25 - BOARD_HALF, BOARD_Z1) + oy, yFB = sy(25 - BOARD_HALF, BOARD_Z0) + oy;
    // fill glass
    const ctx = Gfx.ctx;
    const top = Math.min(yFT, yNT), bot = Math.max(yFB, yNB);
    for (let yy = top; yy <= bot; yy++) {
      // horizontal span between far edge and near edge at this row
      const tFar = U.clamp((yy - yFT) / Math.max(1, yFB - yFT), 0, 1);
      const tNear = U.clamp((yy - yNT) / Math.max(1, yNB - yNT), 0, 1);
      const inFar = yy >= yFT && yy <= yFB, inNear = yy >= yNT && yy <= yNB;
      const xa = bx - k, xbb = bx + k;
      if (inFar || inNear) {
        const lo = Math.min(xa, xbb), hi = Math.max(xa, xbb);
        ctx.globalAlpha = 0.55;
        Gfx.rect(lo, yy, hi - lo + 1, 1, '#d9ecff');
        ctx.globalAlpha = 1;
      }
    }
    // board outline
    Gfx.line(bx - k, yFT, bx + k, yNT, '#ffffff');
    Gfx.line(bx - k, yFB, bx + k, yNB, '#ffffff');
    Gfx.line(bx - k, yFT, bx - k, yFB, '#ffffff');
    Gfx.line(bx + k, yNT, bx + k, yNB, '#ffffff');
    // shooter's square
    const sqT = sy(25, 11.4) + oy, sqB = sy(25, 10.1) + oy;
    Gfx.rect(bx - 1, sqT, 3, 1, '#ff6a3d'); Gfx.rect(bx - 1, sqB, 3, 1, '#ff6a3d');
    Gfx.rect(bx - 1, sqT, 1, sqB - sqT, '#ff6a3d'); Gfx.rect(bx + 1, sqT, 1, sqB - sqT, '#ff6a3d');
    // rim back half
    const hx = sx(HOOP_X[side]), hy = sy(HOOP_Y, RIM_Z) + oy;
    const rx = Math.round(RIM_R * S.ppf), ry = Math.max(1, Math.round(RIM_R * S.ppf * S.dep));
    Gfx.ellipseLine(hx, hy, rx, ry, '#c2410c', ctx, Math.PI, Math.PI * 2);
    // bracket
    Gfx.rect(Math.min(bx, hx - dir * rx), hy, Math.abs(hx - dir * rx - bx) + 1, 1, '#9a3410');
  }

  function drawHoopFront(side, shake = 0, netT = 0) {
    const oy = shake ? Math.round(Math.sin(shake * 60) * 1.5) : 0;
    const hx = sx(HOOP_X[side]), hy = sy(HOOP_Y, RIM_Z) + oy;
    const rx = Math.round(RIM_R * S.ppf), ry = Math.max(1, Math.round(RIM_R * S.ppf * S.dep));
    const ctx = Gfx.ctx;
    // net
    const stretch = netT > 0 ? Math.round(Math.sin(netT * Math.PI) * 3) : 0;
    const nh = 7 + stretch;
    const sway = netT > 0 ? Math.round(Math.sin(netT * 20) * 1) : 0;
    for (let i = 0; i <= nh; i++) {
      const w = Math.round(rx - (i / nh) * (rx * 0.45));
      const yy = hy + i;
      const o = Math.round(sway * i / nh);
      ctx.fillStyle = i % 2 ? '#d8d8d8' : '#ffffff';
      for (let xx = -w; xx <= w; xx += 2) ctx.fillRect(hx + xx + ((i % 2) ? 1 : 0) + o, yy, 1, 1);
    }
    Gfx.px(hx - rx, hy + 1, '#eeeeee'); Gfx.px(hx + rx, hy + 1, '#eeeeee');
    // rim front half
    Gfx.ellipseLine(hx, hy, rx, ry, '#ff6a1a', ctx, 0, Math.PI);
    Gfx.px(hx - rx, hy, '#ff6a1a'); Gfx.px(hx + rx, hy, '#ff6a1a');
  }

  return {
    LEN, WID, HOOP_X, HOOP_Y, RIM_Z, RIM_R, BOARD_X, BOARD_Z0, BOARD_Z1, BOARD_HALF, THREE_R, CORNER_Y, CORNER_X, KEY_Y0, KEY_Y1, FT_X,
    S, layout, sx, sy, sxf, syf, toWorld, isThree, inBounds, build, drawBackground, drawScorerTable, drawFloor,
    drawStanchion, drawHoopBack, drawHoopFront,
    get PX_H() { return S.ppf * S.hz; },
    get PPF() { return S.ppf; },
  };
})();
