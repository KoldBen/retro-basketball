'use strict';
// =====================================================================
//  Match HUD: scoreboard, clocks, meters, callouts, overlays, touch UI
// =====================================================================

const HUD = (() => {
  const C = { panel: '#0b0e1a', edge: '#2e3a72', clock: '#ffd23f', shot: '#ff4d5e', dim: '#8a92b8' };

  // scores light up for a moment when they change
  const scoreFx = { m: null, last: [0, 0], t: [-9, -9] };
  function scoreFlash(m, side) {
    if (scoreFx.m !== m) { scoreFx.m = m; scoreFx.last = [m.teams[0].score, m.teams[1].score]; scoreFx.t = [-9, -9]; }
    const s = m.teams[side].score;
    if (s !== scoreFx.last[side]) { if (s > scoreFx.last[side]) scoreFx.t[side] = m.time; scoreFx.last[side] = s; }
    return U.clamp(1 - (m.time - scoreFx.t[side]) / 1.1, 0, 1);
  }

  function teamBox(x, y, w, T, score, hasBall, right, flash = 0) {
    const t = T.t;
    Gfx.rect(x, y, w, 15, '#05060d');
    Gfx.rect(x + 1, y + 1, w - 2, 13, t.pri);
    Gfx.rect(x + 1, y + 1, w - 2, 1, U.shade(t.pri, 0.25));
    Gfx.rect(x + 1, y + 12, w - 2, 2, U.shade(t.pri, -0.35));
    if (flash > 0) {
      // pulse twice, fading out
      Gfx.ctx.globalAlpha = flash * (0.35 + 0.25 * Math.abs(Math.sin(flash * 9)));
      Gfx.rect(x + 1, y + 1, w - 2, 13, '#ffffff');
      Gfx.ctx.globalAlpha = 1;
    }
    const tc = U.colorDist(t.pri, '#ffffff') < 0.25 ? '#10131f' : '#ffffff';
    const sc = flash > 0.15 ? '#ffd23f' : '#ffffff';
    if (!right) {
      Font.draw(t.abbr, x + 5, y + 4, tc, { shadow: U.shade(t.pri, -0.6) });
      Font.draw(String(score), x + w - 5, y + 4, sc, { align: 'right', outline: '#05060d' });
      if (hasBall) Font.draw('◀', x + w + 2, y + 4, C.clock);
    } else {
      Font.draw(t.abbr, x + w - 5, y + 4, tc, { align: 'right', shadow: U.shade(t.pri, -0.6) });
      Font.draw(String(score), x + 5, y + 4, sc, { outline: '#05060d' });
      if (hasBall) Font.draw('▶', x - 6, y + 4, C.clock);
    }
    if (T.fouls >= 5) {
      const bx = right ? x + w - 24 : x + 2;
      Gfx.rect(bx, y + 15, 22, 7, '#05060d');
      Font.draw('BONUS', bx + 11, y + 15, '#ffd23f', { align: 'center' });
    }
  }

  function scoreboard(m) {
    const W = Gfx.W;
    const cx = Math.floor(W / 2);
    const away = m.teams[1], home = m.teams[0];
    const y = 3;
    const bw = 56;
    const hasA = m.offense === 1 && (m.phase === 'live' || m.phase === 'inbound');
    const hasH = m.offense === 0 && (m.phase === 'live' || m.phase === 'inbound');
    teamBox(cx - 34 - bw, y, bw, away, away.score, hasA, false, scoreFlash(m, 1));
    teamBox(cx + 34, y, bw, home, home.score, hasH, true, scoreFlash(m, 0));
    // center clock
    Gfx.rect(cx - 33, y, 66, 15, '#05060d');
    Gfx.rect(cx - 32, y + 1, 64, 13, '#10142a');
    const clk = U.clock(m.clock);
    Font.draw(m.periodName, cx - 28, y + 4, C.dim);
    Font.draw(clk, cx + 28, y + 4, m.clock < 60 ? '#ff7a5a' : C.clock, { align: 'right' });
    // shot clock
    if (m.phase === 'live' || m.phase === 'inbound') {
      const sc = m.shotClock;
      const off = m.clock < sc;
      Gfx.rect(cx - 11, y + 15, 22, 10, '#05060d');
      Gfx.rect(cx - 10, y + 16, 20, 8, '#1a0a0e');
      if (!off) Font.draw(sc < 5 ? sc.toFixed(1) : String(Math.ceil(sc)), cx, y + 16, sc < 5 ? '#ff2a3a' : C.shot, { align: 'center' });
    }
  }

  function userCard(m) {
    const u = m.user;
    if (!u || m.demo) return;
    const w = 100, h = 21, x = 4, y = Gfx.H - h - 3;
    Gfx.rect(x, y, w, h, '#05060d');
    Gfx.rect(x + 1, y + 1, w - 2, h - 2, '#10142a');
    Gfx.rect(x + 1, y + 1, 2, h - 2, m.teams[u.side].t.pri);
    Font.draw('#' + u.d.num + ' ' + Font.fit(u.name, 62), x + 6, y + 3, '#ffffff');
    Font.draw(u.d.pos, x + w - 4, y + 3, C.dim, { align: 'right' });
    UI.bar(x + 6, y + 14, 50, 3, u.energy, u.energy > 0.6 ? '#3ddc84' : u.energy > 0.35 ? '#ffd23f' : '#ff4d5e');
    const b = u.box;
    Font.draw(b.pts + 'P', x + w - 4, y + 12, u.onFire ? '#ff7a1a' : '#ffffff', { align: 'right' });
    if (u.onFire) Font.draw('HOT', x + 60, y + 12, '#ff7a1a');
  }

  function meter(m) {
    const u = m.user;
    if (!m.settings.meter && !m.ft) return;
    if (u && u.state === 'shoot' && u.shot && u.shot.user && !u.shot.released) {
      const s = u.shot;
      const px = Court.sx(u.x) + 9, py = Court.sy(u.y, u.z) - u.hPx - 2;
      const h = 22;
      Gfx.rect(px - 1, py - 1, 6, h + 2, '#05060d');
      Gfx.rect(px, py, 4, h, '#1a1f3a');
      if (s.phase === 'rise') {
        const ideal = s.ideal || 0.7, w = s.window;
        const zy0 = py + h - Math.round((ideal + w) * h), zy1 = py + h - Math.round((ideal - w) * h);
        Gfx.rect(px, zy0, 4, Math.max(1, zy1 - zy0), '#2f9f5f');
        const fh = Math.round(s.meter * h);
        const col = Math.abs(s.meter - ideal) <= w ? '#3ddc84' : s.meter > ideal ? '#ff4d5e' : '#ffffff';
        Gfx.rect(px, py + h - fh, 4, fh, col);
        Gfx.rect(px - 1, zy0, 6, 1, '#7dffb0');
      }
    }
    if (m.meterFlash && !m.meterFlash.ft && u) {
      const f = m.meterFlash;
      const px = Court.sx(u.x), py = Court.sy(u.y, u.z) - u.hPx - 16 - Math.round(f.t * 8);
      Gfx.ctx.globalAlpha = f.t > 0.7 ? (1 - f.t) / 0.3 : 1;
      Font.draw(f.label, px, py, f.color, { align: 'center', outline: '#05060d' });
      if (f.sub) Font.draw(f.sub, px, py + 9, f.subColor, { align: 'center', outline: '#05060d' });
      Gfx.ctx.globalAlpha = 1;
    }
    // free throw meter
    const F = m.ft;
    if (F && F.st === 'aim' && F.shooter.side === m.userSide && !m.demo) {
      const s = F.shooter;
      const cx = Court.sx(s.x), cy = Court.sy(s.y, 0) - s.hPx - 16;
      const w = 50;
      const zone = 0.07 * m.diff.window;
      Gfx.rect(cx - w / 2 - 1, cy - 1, w + 2, 7, '#05060d');
      Gfx.rect(cx - w / 2, cy, w, 5, '#1a1f3a');
      Gfx.rect(Math.round(cx - zone * w), cy, Math.max(2, Math.round(zone * 2 * w)), 5, '#2f9f5f');
      Gfx.rect(Math.round(cx - w / 2 + F.meter * w) - 1, cy - 2, 2, 9, '#ffffff');
      Font.draw(Input.touchMode ? 'TAP SHOOT' : 'PRESS SHOOT', cx, cy + 8, '#ffffff', { align: 'center', outline: '#05060d' });
    }
    if (m.meterFlash && m.meterFlash.ft && F) {
      const s = F.shooter;
      const f = m.meterFlash;
      Font.draw(f.label, Court.sx(s.x), Court.sy(s.y, 0) - s.hPx - 26 - Math.round(f.t * 6), f.color, { align: 'center', outline: '#05060d' });
    }
  }

  function messages(m) {
    const W = Gfx.W;
    let bigY = Court.sy(0) - 30;
    let smallY = m.practice ? 50 : 34;
    for (const msg of m.msgs) {
      const a = msg.t < 0.12 ? msg.t / 0.12 : msg.t > msg.dur - 0.3 ? (msg.dur - msg.t) / 0.3 : 1;
      Gfx.ctx.globalAlpha = U.clamp(a, 0, 1);
      if (msg.big) {
        const pop = msg.t < 0.15 ? 3 : 2;
        const y = bigY + (msg.t < 0.15 ? -3 : 0);
        Font.draw(msg.text, Math.floor(W / 2), y, msg.color, { align: 'center', scale: pop, outline: '#05060d' });
        bigY += 22;
      } else {
        Font.draw(msg.text, Math.floor(W / 2), smallY, msg.color, { align: 'center', outline: '#05060d' });
        smallY += 10;
      }
      Gfx.ctx.globalAlpha = 1;
    }
  }

  function introOverlay(m) {
    if (m.phase !== 'intro' || m.demo) return;
    const W = Gfx.W, H = Gfx.H;
    const k = U.easeOutCubic(Math.min(1, m.pt * 2.5));
    const y = Math.round(H * 0.36);
    const away = m.teams[1].t, home = m.teams[0].t;
    const bA = Sprites.badge(away, 2), bH = Sprites.badge(home, 2);
    const ny = y + bA.height + 3;
    Gfx.ctx.globalAlpha = 0.85;
    Gfx.rect(0, y - 5, W, ny + 12 - (y - 5), '#05060d');
    Gfx.ctx.globalAlpha = 1;
    const off = Math.round((1 - k) * W * 0.5);
    Gfx.ctx.drawImage(bA, Math.floor(W / 2) - 70 - bA.width - off, y);
    Gfx.ctx.drawImage(bH, Math.floor(W / 2) + 70 + off, y);
    Font.draw('@', Math.floor(W / 2), y + 8, '#ffffff', { align: 'center', scale: 2 });
    Font.draw(away.city.toUpperCase(), Math.floor(W / 2) - 70 - Math.round(bA.width / 2) - off, ny, '#8a92b8', { align: 'center' });
    Font.draw(home.city.toUpperCase(), Math.floor(W / 2) + 70 + Math.round(bH.width / 2) + off, ny, '#8a92b8', { align: 'center' });
    if (m.o.label) Font.draw(m.o.label, Math.floor(W / 2), y - 14, '#ffd23f', { align: 'center', outline: '#05060d' });
  }

  function breakOverlay(m) {
    if (m.phase !== 'break' || m.demo) return;
    const W = Gfx.W, H = Gfx.H;
    const pw = 270, ph = 132;
    const x = Math.floor((W - pw) / 2), y = Math.floor((H - ph) / 2) - 10;
    Gfx.ctx.globalAlpha = 0.5; Gfx.rect(0, 0, W, H, '#000'); Gfx.ctx.globalAlpha = 1;
    Gfx.panel(x, y, pw, ph, { title: m.breakTitle });
    // line score
    const periods = Math.max(4, m.period);
    const colW = 22;
    const lx = x + 46;
    let ty = y + 18;
    for (let i = 0; i < periods; i++) Font.draw(i < 4 ? String(i + 1) : (i === 4 ? 'OT' : (i - 3) + 'OT'), lx + i * colW + 8, ty, '#8a92b8', { align: 'center' });
    Font.draw('T', lx + periods * colW + 8, ty, '#ffd23f', { align: 'center' });
    ty += 10;
    for (const side of [1, 0]) {
      const T = m.teams[side];
      Font.draw(T.t.abbr, x + 10, ty, T.t.pri === '#1C1C1C' ? '#ffffff' : U.shade(T.t.pri, 0.35));
      for (let i = 0; i < periods; i++) Font.draw(i < m.period ? String(T.q[i] || 0) : '-', lx + i * colW + 8, ty, '#ffffff', { align: 'center' });
      Font.draw(String(T.score), lx + periods * colW + 8, ty, '#ffd23f', { align: 'center' });
      ty += 10;
    }
    // leaders
    ty += 4;
    Gfx.hline(x + 8, ty, pw - 16, '#2e3a72');
    ty += 5;
    for (const side of [1, 0]) {
      const T = m.teams[side];
      const ps = T.roster.slice().sort((a, b) => m.box[b.id].pts - m.box[a.id].pts).slice(0, 2);
      Font.draw(T.t.abbr, x + 10, ty, '#8a92b8');
      ps.forEach((p, i) => {
        const bx = m.box[p.id];
        Font.draw(Font.fit(p.last.toUpperCase(), 64) + ' ' + bx.pts + 'P ' + (bx.oreb + bx.dreb) + 'R ' + bx.ast + 'A', x + 40 + i * 116, ty, '#ffffff');
      });
      ty += 11;
    }
    // team shooting
    ty += 2;
    for (const side of [1, 0]) {
      const T = m.teams[side];
      let fgm = 0, fga = 0, tpm = 0, tpa = 0;
      for (const p of T.roster) { const b = m.box[p.id]; fgm += b.fgm; fga += b.fga; tpm += b.tpm; tpa += b.tpa; }
      Font.draw(`${T.t.abbr} FG ${fgm}/${fga}  3PT ${tpm}/${tpa}`, x + 10, ty, '#8a92b8');
      ty += 9;
    }
    if (m.pt > 0.6) {
      const blink = Math.floor(m.time * 2) % 2 === 0;
      if (blink) Font.draw(Input.touchMode ? 'TAP TO CONTINUE' : 'PRESS SHOOT TO CONTINUE', W / 2, y + ph - 11, '#ffd23f', { align: 'center' });
    }
  }

  // ---------------------------------------------------------------
  //  touch controls
  // ---------------------------------------------------------------
  function layout() {
    const W = Gfx.W, H = Gfx.H;
    const s = (Game.settings.touchSize || 1);
    return {
      SHOOT: { x: W - 38, y: H - 42, r: Math.round(22 * s) },
      PASS: { x: W - 94, y: H - 28, r: Math.round(17 * s) },
      PAUSE: { x: 14, y: 30, r: 9 },
    };
  }
  function touchRole(x, y, mouse) {
    if (mouse) return 'tap';
    const L = layout();
    for (const k in L) {
      const b = L[k];
      if (U.dist(x, y, b.x, b.y) < b.r + 6) return 'btn:' + k;
    }
    if (x < Gfx.W * 0.5 && y > 40) return 'stick';
    return 'tap';
  }
  function touchControls(m, only) {
    if (!Input.touchMode || m.demo) return;
    const L = layout();
    const ctx = Gfx.ctx;
    const off = m.offense === m.userSide || m.phase === 'ft' || m.phase === 'tipoff';
    const labels = off ? { SHOOT: 'SHOOT', PASS: 'PASS' } : { SHOOT: 'BLOCK', PASS: 'STEAL' };
    const cols = { SHOOT: '#ff7a1a', PASS: '#4da3ff' };
    for (const k of only || ['SHOOT', 'PASS']) {
      const b = L[k];
      const held = Input.isDown(k === 'SHOOT' ? 'shoot' : k.toLowerCase());
      ctx.globalAlpha = held ? 0.75 : 0.42;
      Gfx.circle(b.x, b.y, b.r, '#05060d');
      Gfx.circle(b.x, b.y, b.r - 1, held ? U.shade(cols[k], 0.2) : U.shade(cols[k], -0.35));
      ctx.globalAlpha = held ? 1 : 0.85;
      Gfx.ellipseLine(b.x, b.y, b.r - 1, b.r - 1, cols[k]);
      Font.draw(labels[k], b.x, b.y - 3, '#ffffff', { align: 'center' });
    }
    // pause
    const p = L.PAUSE;
    ctx.globalAlpha = 0.6;
    Gfx.circle(p.x, p.y, p.r, '#05060d');
    Gfx.rect(p.x - 3, p.y - 3, 2, 7, '#ffffff'); Gfx.rect(p.x + 1, p.y - 3, 2, 7, '#ffffff');
    // stick
    const st = Input.stick;
    if (only) { ctx.globalAlpha = 1; return; }
    if (st.active) {
      ctx.globalAlpha = 0.35;
      Gfx.circle(st.ox, st.oy, st.radius, '#05060d');
      Gfx.ellipseLine(st.ox, st.oy, st.radius, st.radius, '#ffffff');
      ctx.globalAlpha = 0.7;
      Gfx.circle(st.ox + st.x * st.radius, st.oy + st.y * st.radius, 9, '#ffffff');
    } else {
      ctx.globalAlpha = 0.18;
      Gfx.ellipseLine(46, Gfx.H - 50, 24, 24, '#ffffff');
      Font.draw('MOVE', 46, Gfx.H - 53, '#ffffff', { align: 'center' });
    }
    ctx.globalAlpha = 1;
  }

  function controlsHint(m) {
    if (Input.touchMode || m.demo || !m.settings.hints || m.userSide < 0) return;
    if (m.phase !== 'live' && m.phase !== 'inbound') return;
    const pad = Input.device === 'gamepad';
    const off = m.offense === m.userSide;
    let txt;
    if (off) txt = pad ? 'A SHOOT   X PASS' : 'WASD MOVE   SPACE SHOOT   E PASS';
    else txt = pad ? 'A BLOCK   X STEAL' : 'WASD MOVE   SPACE BLOCK   E STEAL';
    Gfx.ctx.globalAlpha = 0.6;
    Font.draw(txt, Gfx.W - 4, Gfx.H - 9, '#ffffff', { align: 'right', outline: '#05060d' });
    Gfx.ctx.globalAlpha = 1;
  }

  function tipBanner(m) {
    const tp = m.tip;
    if (!tp) return;
    const a = tp.t < 0.25 ? tp.t / 0.25 : tp.t > tp.dur - 0.5 ? (tp.dur - tp.t) / 0.5 : 1;
    const lines = U.wrapText(tp.text, 58);
    const w = 360, h = 14 + lines.length * 9;
    const x = Math.floor((Gfx.W - w) / 2), y = 32;
    Gfx.ctx.globalAlpha = U.clamp(a, 0, 1);
    Gfx.rect(x, y, w, h, '#05060d');
    Gfx.rect(x + 1, y + 1, w - 2, h - 2, '#141a3a');
    Gfx.rect(x + 1, y + 1, 3, h - 2, '#ffd23f');
    Font.draw('COACH TIP', x + 9, y + 4, '#ffd23f');
    lines.forEach((l, i) => Font.draw(l, x + 9, y + 13 + i * 9, '#ffffff'));
    Gfx.ctx.globalAlpha = 1;
  }

  function draw(m) {
    if (m.demo) return;
    if (m.practice) {
      // lite: one-button drills (3-point contest) draw their own panel
      const lite = m.practice.lite;
      meter(m); messages(m);
      if (!lite) { userCard(m); controlsHint(m); }
      touchControls(m, lite ? ['SHOOT'] : null);
      return;
    }
    scoreboard(m);
    meter(m);
    messages(m);
    userCard(m);
    controlsHint(m);
    introOverlay(m);
    breakOverlay(m);
    touchControls(m);
    tipBanner(m);
    if (m.phase === 'tipoff' && m.userSide >= 0 && m.ball.state === 'toss') {
      const blink = Math.floor(m.time * 4) % 2 === 0;
      if (blink) Font.draw('JUMP BALL! PRESS ' + (Input.touchMode ? 'SHOOT' : m.btn('SHOOT')) + ' AT THE TOP', Gfx.W / 2, Court.sy(0) - 9, '#ffd23f', { align: 'center', outline: '#05060d' });
    }
    if (m.fastForward()) {
      Font.draw('▶▶ SIMULATING DEFENSE', Gfx.W / 2, 34, '#8a92b8', { align: 'center', outline: '#05060d' });
    }
  }

  return { draw, touchRole, layout };
})();
