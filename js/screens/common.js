'use strict';
// =====================================================================
//  Screen registry + shared screen drawing helpers
// =====================================================================

const Screens = {};

const Scr = (() => {
  const C = UI.C;

  function bg(team, t = UI.time) {
    const W = Gfx.W, H = Gfx.H;
    Gfx.gradient(0, 0, W, H, '#0c1024', '#06070f', 10);
    const ctx = Gfx.ctx;
    // faint court lines
    ctx.globalAlpha = 0.05;
    const cx = W / 2, cy = H / 2 + 10;
    Gfx.ellipseLine(cx, cy, 120, 60, '#ffffff');
    Gfx.ellipseLine(cx, cy, 40, 20, '#ffffff');
    Gfx.vline(cx, 0, H, '#ffffff');
    ctx.globalAlpha = 1;
    // diagonal moving stripes in team color
    const col = team ? team.pri : '#2e3a72';
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = col;
    const off = Math.floor(t * 12) % 24;
    for (let x = -H + off; x < W; x += 24) {
      for (let y = 0; y < H; y += 2) ctx.fillRect(x + y, y, 6, 2);
    }
    ctx.globalAlpha = 1;
  }

  // header bar. returns content top y
  function header(title, opts = {}) {
    const S = Gfx.safe, W = Gfx.W;
    const L = Game.league;
    const team = opts.team || (L && L.user && !opts.noTeam ? L.teams[L.user.teamId] : null);
    Gfx.rect(0, 0, W, 21, '#05060d');
    Gfx.rect(0, 0, W, 20, '#10142a');
    if (team) {
      Gfx.rect(0, 18, W, 2, team.pri);
      Gfx.rect(0, 20, W, 1, U.shade(team.sec, -0.2));
    } else Gfx.rect(0, 18, W, 2, C.accent2);
    let x = S.x + 6;
    if (team && !opts.noBadge) {
      const b = Sprites.badge(team, 1);
      Gfx.ctx.drawImage(b, x, 2);
      x += b.width + 5;
    }
    Font.draw(title, x, 6, '#ffffff', { shadow: '#000' });
    if (opts.sub) Font.draw(opts.sub, x + Font.measure(title) + 8, 6, C.dim);
    if (L && L.user && !opts.noCC) {
      const cc = L.user.cc + ' CC';
      const rx = S.x + 474;
      Font.draw(cc, rx, 6, C.gold, { align: 'right', shadow: '#000' });
      Font.draw('★', rx - Font.measure(cc) - 9, 6, C.gold);
    }
    return 26;
  }

  function backButton(label = 'BACK') {
    const S = Gfx.safe;
    const clicked = UI.button('back_btn', S.x + 6, S.y + 250, 60, 15, '◀ ' + label, { style: 'ghost', sound: Snd.back, nav: true });
    return clicked || UI.back();
  }

  function ovrBox(x, y, ovr, w = 18) {
    const c = UI.ratingColor(ovr);
    Gfx.rect(x, y, w, 9, '#05060d');
    Gfx.rect(x + 1, y + 1, w - 2, 7, U.shade(c, -0.55));
    Font.draw(String(ovr), x + w / 2, y + 1, c, { align: 'center' });
  }

  function meter(x, y, w, label, v, color) {
    Font.draw(label, x, y, C.dim);
    const bx = x + 66;
    const bw = w - 66 - 18;
    UI.bar(bx, y + 1, bw, 5, v / 100, color || (v >= 66 ? C.good : v >= 40 ? C.gold : C.bad));
    Font.draw(String(Math.round(v)), x + w, y, '#ffffff', { align: 'right' });
  }

  // small team colour bar for tables; dark colours get a stripe of the second colour so they still show
  function swatch(x, y, t) {
    Gfx.rect(x, y, 3, 7, t.pri);
    if (U.lum(t.pri) < 0.18) Gfx.rect(x, y, 1, 7, U.lum(t.sec) < 0.18 ? U.shade(t.pri, 0.55) : t.sec);
  }
  function teamColorText(t) {
    return U.lum(t.pri) < 0.18 ? U.shade(t.pri, 0.55) : U.lum(t.pri) > 0.75 ? U.shade(t.pri, -0.3) : U.shade(t.pri, 0.25);
  }

  // generic scrollable table. cols: [{label, w, align, get(row,i), color(row,i)}]
  function table(id, x, y, w, h, cols, rows, opts = {}) {
    const rowH = opts.rowH || 11;
    let clicked = -1;
    // header
    Gfx.rect(x, y, w, 10, '#0d1126');
    // a left-aligned column right after a right-aligned one gets a little air
    const pad = cols.map((c, i) => (!c.align || c.align === 'left') && i > 0 && cols[i - 1].align === 'right' ? 6 : 0);
    let cx = x + 3;
    cols.forEach((c, i) => {
      const tx = c.align === 'right' ? cx + c.w - 2 : c.align === 'center' ? cx + c.w / 2 : cx + pad[i];
      Font.draw(c.label, tx, y + 2, C.dim, { align: c.align || 'left' });
      cx += c.w;
    });
    const bodyY = y + 11, bodyH = h - 11;
    const contentH = rows.length * rowH;
    UI.beginScroll(id, x, bodyY, w, bodyH, contentH);
    rows.forEach((row, i) => {
      const ry = bodyY + i * rowH;
      const sel = opts.selected ? opts.selected(row, i) : false;
      const st = UI.hit(id + '_r' + i, x, ry, w - 4, rowH, { nav: opts.nav });
      let fill = i % 2 ? '#121733' : '#0f1329';
      const hl = opts.highlight ? opts.highlight(row, i) : null;
      if (hl) fill = hl;
      if (sel) fill = '#2a3570';
      if (st.hover || st.focus) fill = U.shade(fill, 0.15);
      Gfx.rect(x, ry, w - 4, rowH, fill);
      if (st.focus || sel) Gfx.rect(x, ry, 2, rowH, C.accent);
      let ccx = x + 3;
      cols.forEach((c, ci) => {
        if (c.draw) c.draw(row, ccx + pad[ci], ry, c.w - pad[ci], i);
        else {
          const v = c.get(row, i);
          const tx = c.align === 'right' ? ccx + c.w - 2 : c.align === 'center' ? ccx + c.w / 2 : ccx + pad[ci];
          const col = c.color ? c.color(row, i) : '#ffffff';
          Font.draw(Font.fit(String(v), c.w - 2 - pad[ci]), tx, ry + Math.floor((rowH - 7) / 2), col, { align: c.align || 'left' });
        }
        ccx += c.w;
      });
      if (st.clicked) { clicked = i; Snd.click(); }
    });
    UI.endScroll();
    if (!rows.length && opts.empty) Font.draw(opts.empty, x + w / 2, bodyY + 12, C.dim, { align: 'center' });
    return clicked;
  }

  function playerLine(p) {
    const s = p.stats, g = Math.max(1, s.gp);
    return `${(s.pts / g).toFixed(1)}P ${((s.oreb + s.dreb) / g).toFixed(1)}R ${(s.ast / g).toFixed(1)}A`;
  }

  function potGrade(p, fog) {
    const v = p.pot;
    const g = v >= 92 ? 'A+' : v >= 87 ? 'A' : v >= 83 ? 'A-' : v >= 79 ? 'B+' : v >= 75 ? 'B' : v >= 71 ? 'B-' : v >= 67 ? 'C+' : v >= 63 ? 'C' : v >= 58 ? 'C-' : 'D';
    return g;
  }

  // scouted (fogged) range for prospects
  function scoutRange(p, key) {
    const L = Game.league;
    const lvl = L && L.user ? L.user.facilities.scouting : 2;
    const amp = [9, 7, 5, 3, 1][lvl - 1] || 5;
    const err = p.scout ? (key === 'ovr' ? p.scout.o : p.scout.p) : 0;
    const base = key === 'ovr' ? p.ovr : p.pot;
    const mid = Math.round(base + err * amp * 0.6);
    const lo = U.clamp(mid - amp, 30, 99), hi = U.clamp(mid + amp, 30, 99);
    return lo === hi ? String(lo) : lo + '-' + hi;
  }

  function panelTitle(x, y, w, h, title, color) {
    Gfx.panel(x, y, w, h, { title, titleColor: color || C.accent });
  }

  function pageButtons(prevId, nextId, x, y) {
    let r = 0;
    if (UI.button(prevId, x, y, 18, 14, '◀', { silent: false })) r = -1;
    if (UI.button(nextId, x + 22, y, 18, 14, '▶')) r = 1;
    return r;
  }

  return { bg, header, backButton, ovrBox, meter, swatch, teamColorText, table, playerLine, potGrade, scoutRange, panelTitle, pageButtons, C };
})();
