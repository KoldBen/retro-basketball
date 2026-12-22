'use strict';
// =====================================================================
//  Procedural pixel art: players (skeletal poses), portraits, badges
// =====================================================================

const Sprites = (() => {
  const SKIN = ['#f3cfae', '#e2b084', '#c88b5a', '#a2683f', '#7c4c2c', '#58351f'];
  const SKIN_SH = ['#d9a982', '#c48d60', '#a66d42', '#83502e', '#5f381f', '#3f2414'];
  const HAIR = ['#17110e', '#3b2414', '#6b4423', '#d1a24f', '#8c3b1e'];
  const SHOES = ['#f4f4f4', '#141414', '#d63a3a', '#2a62d6', '#f0c020'];
  const OUTLINE = [12, 12, 22, 235];

  const CW = 26, CH = 46, AX = 13, AY = 43; // sprite canvas & anchor (feet)
  const cache = new Map();

  // ---------------------------------------------------------------
  //  poses (reference height 26px, facing right, y up negative)
  // ---------------------------------------------------------------
  function P(o) { return o; }
  const BASE = {
    hip: [0, -12], sh: [0, -19], head: [0.5, -23],
    kF: [1, -6], fF: [1.5, 0], kB: [-1, -6], fB: [-1.5, 0],
    eF: [1.5, -15], hF: [2, -11], eB: [-1.5, -15], hB: [-1.5, -11],
  };
  function rawPose(name, f) {
    switch (name) {
      case 'stand': {
        const b = f % 2 ? 0.4 : 0;
        return P({ hip: [0, -12 + b], sh: [0, -19 + b], head: [0.5, -23 + b], kF: [1.5, -6], fF: [2, 0], kB: [-1, -6], fB: [-1.5, 0], eF: [1.5, -15 + b], hF: [2, -11 + b], eB: [-1.5, -15 + b], hB: [-1.8, -11 + b] });
      }
      case 'dribst': {
        const b = (f % 4) * 0.25;
        return P({ hip: [0, -11.5], sh: [0.5, -18.5], head: [1, -22.5], kF: [2, -5.5], fF: [2.5, 0], kB: [-1.5, -5.5], fB: [-2, 0], eF: [3, -14], hF: [4.6, -10.5 + b], eB: [-1.5, -14.5], hB: [-1, -11] });
      }
      case 'hold':
        return P({ hip: [0, -11.5], sh: [0.5, -18.5], head: [1, -22.5], kF: [2, -5.5], fF: [2.5, 0], kB: [-1.5, -5.5], fB: [-2, 0], eF: [2.5, -14.5], hF: [4, -15.5], eB: [1, -14.5], hB: [3, -16], ball: [5, -16] });
      case 'run':
      case 'drib': {
        const ph = (f / 8) * Math.PI * 2;
        const c = Math.cos(ph), s = Math.sin(ph);
        const bob = Math.abs(Math.sin(ph)) * 0.7;
        const hip = [0.5, -12 + bob];
        const fF = [3.6 * c + 0.5, -Math.max(0, s) * 2.6];
        const fB = [-3.6 * c + 0.5, -Math.max(0, -s) * 2.6];
        const kF = [(hip[0] + fF[0]) / 2 + 1.6, (hip[1] + fF[1]) / 2 - 0.3];
        const kB = [(hip[0] + fB[0]) / 2 + 1.6, (hip[1] + fB[1]) / 2 - 0.3];
        const sh = [1.5, -19 + bob], head = [2.2, -23 + bob];
        let hF = [-2.6 * c + 1, -11.5 + bob - Math.abs(c) * 0.8];
        let hB = [2.6 * c + 0.5, -11.5 + bob - Math.abs(c) * 0.8];
        let eF = [(sh[0] + hF[0]) / 2 - 0.8, -15 + bob];
        let eB = [(sh[0] + hB[0]) / 2 - 0.8, -15 + bob];
        if (name === 'drib') { eF = [3, -14 + bob]; hF = [4.6, -10.5 + bob]; }
        return P({ hip, sh, head, kF, fF, kB, fB, eF, hF, eB, hB });
      }
      case 'defend': {
        const w = f % 2 ? 0.8 : 0;
        return P({ hip: [0, -10], sh: [0.8, -17], head: [1.3, -21], kF: [3 - w, -5], fF: [4 - w, 0], kB: [-3 + w, -5], fB: [-4 + w, 0], eF: [3.5, -17.5], hF: [6.5, -16.5 - w], eB: [-2.5, -17.5], hB: [-5.5, -16.5 + w] });
      }
      case 'shoot0':
        return P({ hip: [0, -10.5], sh: [0.5, -17.5], head: [1, -21.5], kF: [2.2, -5], fF: [1.5, 0], kB: [-0.8, -5], fB: [-1.2, 0], eF: [2.5, -14.5], hF: [3.5, -17.5], eB: [1, -14.5], hB: [2.5, -18], ball: [4, -18.5] });
      case 'shoot1':
        return P({ hip: [0, -12.5], sh: [0, -19.5], head: [0.6, -23.5], kF: [0.8, -6.5], fF: [0.8, -0.5], kB: [-0.6, -6.5], fB: [-0.8, -0.5], eF: [2, -23], hF: [2.2, -27.5], eB: [0.8, -23], hB: [1, -27.5], ball: [2.2, -29.5] });
      case 'shoot2':
        return P({ hip: [0, -12.5], sh: [0, -19.5], head: [0.6, -23.5], kF: [0.8, -6.5], fF: [0.8, -0.5], kB: [-0.6, -6.5], fB: [-0.8, -0.5], eF: [2.2, -23], hF: [4, -26.5], eB: [0.8, -22.5], hB: [1.5, -25.5] });
      case 'jump':
        return P({ hip: [0, -12.5], sh: [0, -19.5], head: [0.4, -23.5], kF: [1.6, -7], fF: [0.6, -1], kB: [-1.2, -7], fB: [-1.6, -1], eF: [1.2, -24], hF: [1.4, -28.5], eB: [-1, -24], hB: [-1, -28.5] });
      case 'layup':
        return P({ hip: [0, -12.5], sh: [0.6, -19.5], head: [1.2, -23.5], kF: [3.2, -12], fF: [2.2, -8], kB: [-1, -6.5], fB: [-1.6, -0.5], eF: [2.8, -24], hF: [4.2, -28], eB: [-1.5, -16], hB: [-2, -12.5], ball: [4.8, -29.5] });
      case 'dunk':
        return P({ hip: [0, -12.5], sh: [0.8, -19.5], head: [1.4, -23.5], kF: [2.2, -8], fF: [1.2, -3.5], kB: [-2, -8], fB: [-4, -4.5], eF: [3, -23.5], hF: [5, -27.5], eB: [-2, -17], hB: [-3, -14], ball: [5.8, -28.5] });
      case 'dunk2':
        return P({ hip: [0, -12.5], sh: [0.8, -19.5], head: [1.4, -23.5], kF: [2.2, -8], fF: [1.2, -3.5], kB: [-2, -8], fB: [-4, -4.5], eF: [3.4, -22.5], hF: [5.5, -24], eB: [-2, -17], hB: [-3, -14] });
      case 'pass':
        return P({ hip: [0, -12], sh: [1, -18.5], head: [1.6, -22.5], kF: [2.5, -6], fF: [3.5, 0], kB: [-1.5, -6], fB: [-2.5, 0], eF: [3.5, -17], hF: [6.5, -17], eB: [2.5, -16.5], hB: [5.5, -16.5] });
      case 'reach':
        return P({ hip: [0, -11], sh: [2, -17.5], head: [3, -21], kF: [3, -5], fF: [4.5, 0], kB: [-2, -5], fB: [-4, 0], eF: [4.5, -14], hF: [7.5, -11], eB: [-0.5, -15], hB: [-1.5, -12] });
      case 'cheer':
        return f % 2
          ? P({ hip: [0, -12], sh: [0, -19], head: [0.5, -23], kF: [1.5, -6], fF: [2, 0], kB: [-1, -6], fB: [-1.5, 0], eF: [2.5, -23], hF: [3.5, -27.5], eB: [-1.5, -16], hB: [0.5, -18] })
          : P({ hip: [0, -12.5], sh: [0, -19.5], head: [0.5, -23.5], kF: [1.5, -6.5], fF: [2, -0.5], kB: [-1, -6.5], fB: [-1.5, -0.5], eF: [2.5, -23.5], hF: [4, -27.5], eB: [-2.5, -23.5], hB: [-4, -27.5] });
      case 'fall':
        return P({ hip: [-1, -3], sh: [-7, -4], head: [-10.5, -4.5], kF: [3, -4.5], fF: [6, -1.5], kB: [2, -3], fB: [5, -0.5], eF: [-5, -7.5], hF: [-2.5, -9], eB: [-7, -2], hB: [-9.5, -1] });
      case 'stumble':
        return P({ hip: [-0.5, -11.5], sh: [-2.5, -18], head: [-3.5, -22], kF: [2, -6], fF: [3.5, 0], kB: [-2, -5.5], fB: [-3, 0], eF: [0, -20], hF: [2, -23], eB: [-4, -18], hB: [-6.5, -20] });
      case 'sit':
        return P({ hip: [0, -6], sh: [0, -13], head: [0.6, -17], kF: [3.2, -6], fF: [3.4, 0], kB: [2.4, -6], fB: [2.6, 0], eF: [1.6, -9], hF: [3.2, -7], eB: [0.6, -9], hB: [2.4, -7.2] });
      case 'catch':
        return P({ hip: [0, -11.5], sh: [0.5, -18.5], head: [1, -22.5], kF: [2, -5.5], fF: [2.5, 0], kB: [-1.5, -5.5], fB: [-2, 0], eF: [3, -16], hF: [5, -17], eB: [2, -16], hB: [4, -17.5], ball: [5.5, -17.5] });
      default:
        return BASE;
    }
  }

  // legs are stretched ~9% (longer legs), upper body shifted up to match
  const LEG = 1.09;
  const poseCache = new Map();
  function pose(name, f) {
    const key = name + f;
    let J = poseCache.get(key);
    if (J) return J;
    const J0 = rawPose(name, f);
    const hipShift = J0.hip[1] * LEG - J0.hip[1];
    J = {};
    for (const k in J0) {
      const j = J0[k];
      if (k === 'kF' || k === 'fF' || k === 'kB' || k === 'fB') J[k] = [j[0], j[1] * LEG];
      else J[k] = [j[0], j[1] + hipShift];
    }
    poseCache.set(key, J);
    return J;
  }

  // ---------------------------------------------------------------
  //  drawing helpers
  // ---------------------------------------------------------------
  function thick(ctx, x0, y0, x1, y1, t, color) {
    ctx.fillStyle = color;
    const dx = x1 - x0, dy = y1 - y0;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 2));
    const h = t / 2;
    for (let i = 0; i <= n; i++) {
      const x = x0 + dx * i / n, y = y0 + dy * i / n;
      ctx.fillRect(Math.round(x - h), Math.round(y - h), t, t);
    }
  }

  function outline(ctx, w, h) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const solid = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) solid[i] = d[i * 4 + 3] > 100 ? 1 : 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (solid[i]) continue;
        if ((x > 0 && solid[i - 1]) || (x < w - 1 && solid[i + 1]) || (y > 0 && solid[i - w]) || (y < h - 1 && solid[i + w])) {
          d[i * 4] = OUTLINE[0]; d[i * 4 + 1] = OUTLINE[1]; d[i * 4 + 2] = OUTLINE[2]; d[i * 4 + 3] = OUTLINE[3];
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  // fill a convex polygon (array of [x,y]) with crisp pixels
  function poly(ctx, pts, color) {
    ctx.fillStyle = color;
    let minY = Infinity, maxY = -Infinity;
    for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      const yy = y + 0.5;
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= yy && b[1] > yy) || (b[1] <= yy && a[1] > yy)) {
          const x = a[0] + (yy - a[1]) / (b[1] - a[1]) * (b[0] - a[0]);
          lo = Math.min(lo, x); hi = Math.max(hi, x);
        }
      }
      if (hi > lo) { const x0 = Math.round(lo), x1 = Math.round(hi); if (x1 > x0) ctx.fillRect(x0, y, x1 - x0, 1); }
    }
  }

  // kit: { jersey, trim, shorts } colors
  function drawBody(ctx, look, kit, hPx, poseName, frame) {
    const s = hPx / 26;
    const J = pose(poseName, frame);
    const X = (j) => AX + j[0];
    const Y = (j) => AY + j[1] * s;
    const skin = SKIN[look.skin] || SKIN[3];
    const skinSh = SKIN_SH[look.skin] || SKIN_SH[3];
    const hair = HAIR[look.hairColor] || HAIR[0];
    const jersey = kit.jersey, trim = kit.trim;
    const jerseySh = U.shade(jersey, -0.3);
    const jerseyHi = U.shade(jersey, 0.18);
    const shorts = kit.shorts || jersey;
    const shortsSh = U.shade(shorts, -0.32);
    const shoe = SHOES[look.shoe] || SHOES[0];
    const sockC = '#f2f2f2';

    const hip = [X(J.hip), Y(J.hip)];
    const sh = [X(J.sh), Y(J.sh)];
    // spine direction (hip -> shoulder) and perpendicular
    let sx = sh[0] - hip[0], sy = sh[1] - hip[1];
    const sl = Math.hypot(sx, sy) || 1; sx /= sl; sy /= sl;
    const px = -sy, py = sx; // perpendicular (points to the right when upright)
    const shortsLen = 3.6 * s;
    const shortsBot = [hip[0] - sx * shortsLen, hip[1] - sy * shortsLen];

    const leg = (k, f, front) => {
      const hx = hip[0] + px * (front ? 1.4 : -1.4) - sx * 1.5, hy = hip[1] + py * (front ? 1.4 : -1.4) - sy * 1.5;
      const kx = X(k), ky = Y(k), fx = X(f), fy = Y(f);
      const cS = front ? skin : skinSh;
      thick(ctx, hx, hy, kx, ky, 2, cS);
      const ax = kx + (fx - kx) * 0.7, ay = ky + (fy - ky) * 0.7;
      thick(ctx, kx, ky, ax, ay, 2, cS);
      thick(ctx, ax, ay, fx, fy - 1.5, 2, front ? sockC : '#bdbdbd');
      // shoe (toe points forward)
      ctx.fillStyle = front ? shoe : U.shade(shoe, -0.4);
      ctx.fillRect(Math.round(fx - 1), Math.round(fy - 2), 4, 2);
      ctx.fillStyle = front ? '#ffffff' : '#8a8a8a';
      ctx.fillRect(Math.round(fx - 1), Math.round(fy - 1), 4, 1);
    };
    const arm = (e, h, front) => {
      const ox = front ? 1.6 : -1.6;
      const ax0 = sh[0] + px * ox * 1.4 - sx * 1.2, ay0 = sh[1] + py * ox * 1.4 - sy * 1.2;
      const ex = X(e), ey = Y(e), hx = X(h), hy = Y(h);
      const c = front ? skin : skinSh;
      thick(ctx, ax0, ay0, ex, ey, 2, look.sleeve && front ? '#1b1b1b' : c);
      thick(ctx, ex, ey, hx, hy, 2, c);
      ctx.fillStyle = front ? U.shade(skin, -0.08) : skinSh;
      ctx.fillRect(Math.round(hx - 1), Math.round(hy - 1), 2, 2);
    };

    // back limbs
    arm(J.eB, J.hB, false);
    leg(J.kB, J.fB, false);
    // shorts
    const hwS = 3.6;
    poly(ctx, [
      [hip[0] - px * hwS + sx * 0.5, hip[1] - py * hwS + sy * 0.5],
      [hip[0] + px * hwS + sx * 0.5, hip[1] + py * hwS + sy * 0.5],
      [shortsBot[0] + px * (hwS + 0.4), shortsBot[1] + py * (hwS + 0.4)],
      [shortsBot[0] - px * (hwS + 0.4), shortsBot[1] - py * (hwS + 0.4)],
    ], shorts);
    poly(ctx, [
      [hip[0] - px * hwS + sx * 0.5, hip[1] - py * hwS + sy * 0.5],
      [hip[0] - px * (hwS - 1.6) + sx * 0.5, hip[1] - py * (hwS - 1.6) + sy * 0.5],
      [shortsBot[0] - px * (hwS - 1.2), shortsBot[1] - py * (hwS - 1.2)],
      [shortsBot[0] - px * (hwS + 0.4), shortsBot[1] - py * (hwS + 0.4)],
    ], shortsSh);
    // shorts side stripe
    thick(ctx, hip[0] + px * (hwS - 0.6), hip[1] + py * (hwS - 0.6), shortsBot[0] + px * (hwS - 0.2), shortsBot[1] + py * (hwS - 0.2), 1, trim);
    // torso (jersey)
    const hwH = 3.0, hwT = 3.4;
    const top = [sh[0] + sx * 0.2, sh[1] + sy * 0.2];
    const torso = [
      [hip[0] - px * hwH, hip[1] - py * hwH],
      [hip[0] + px * hwH, hip[1] + py * hwH],
      [top[0] + px * hwT, top[1] + py * hwT],
      [top[0] - px * hwT, top[1] - py * hwT],
    ];
    poly(ctx, torso, jersey);
    poly(ctx, [torso[0], [hip[0] - px * (hwH - 1.6), hip[1] - py * (hwH - 1.6)], [top[0] - px * (hwT - 1.6), top[1] - py * (hwT - 1.6)], torso[3]], jerseySh);
    thick(ctx, hip[0] + px * (hwH - 0.5), hip[1] + py * (hwH - 0.5), top[0] + px * (hwT - 0.5), top[1] + py * (hwT - 0.5), 1, jerseyHi);
    // trim: collar + arm holes
    ctx.fillStyle = trim;
    thick(ctx, top[0] - px * 1.2, top[1] - py * 1.2, top[0] + px * 1.2, top[1] + py * 1.2, 1, trim);
    thick(ctx, top[0] + px * (hwT - 0.3) - sx * 0.2, top[1] + py * (hwT - 0.3) - sy * 0.2, top[0] + px * (hwT - 0.3) - sx * 2.2, top[1] + py * (hwT - 0.3) - sy * 2.2, 1, trim);
    // waistband
    thick(ctx, hip[0] - px * hwS + sx * 0.6, hip[1] - py * hwS + sy * 0.6, hip[0] + px * hwS + sx * 0.6, hip[1] + py * hwS + sy * 0.6, 1, U.shade(shorts, 0.2));
    // front leg
    leg(J.kF, J.fF, true);
    // neck + head
    const hd = [X(J.head), Y(J.head)];
    ctx.fillStyle = skinSh;
    ctx.fillRect(Math.round(top[0] + (hd[0] - top[0]) * 0.4 - 1), Math.round(top[1] + (hd[1] - top[1]) * 0.5 - 1), 2, 2);
    drawHead(ctx, Math.round(hd[0] - 3), Math.round(hd[1] - 2.5), look, skin, skinSh, hair, trim);
    // front arm
    arm(J.eF, J.hF, true);
  }

  // 6x5 head facing right (col 0 = back of head, col 5 = face)
  function drawHead(ctx, x, y, look, skin, skinSh, hair, trim) {
    const px = (cx, cy, c) => { ctx.fillStyle = c; ctx.fillRect(x + cx, y + cy, 1, 1); };
    ctx.fillStyle = skin;
    ctx.fillRect(x + 1, y, 4, 1);
    ctx.fillRect(x, y + 1, 6, 3);
    ctx.fillRect(x + 1, y + 4, 4, 1);
    px(0, 1, skinSh); px(0, 2, skinSh); px(0, 3, skinSh); px(1, 2, skinSh); px(1, 4, skinSh);
    px(4, 2, '#141420');       // eye
    px(5, 3, skinSh);          // nose
    px(4, 4, U.shade(skin, -0.25)); // mouth corner
    switch (look.beard) {
      case 1: px(2, 4, skinSh); px(3, 4, skinSh); break;
      case 2: px(3, 4, hair); px(4, 4, hair); break;
      case 3: px(1, 3, hair); px(1, 4, hair); px(2, 4, hair); px(3, 4, hair); px(4, 4, hair); px(5, 4, hair); break;
      case 4: px(4, 3, hair); px(5, 3, hair); break;
    }
    const H = (cx, cy) => px(cx, cy, hair);
    switch (look.hair) {
      case 0: for (let i = 0; i < 5; i++) H(i, 0); H(0, 1); break;                                              // buzz
      case 1: for (let i = 1; i < 5; i++) H(i, -1); for (let i = 0; i < 6; i++) H(i, 0); H(0, 1); H(0, 2); break; // short
      case 2: for (let i = 0; i < 6; i++) H(i, -2); for (let i = -1; i < 7; i++) { H(i, -1); H(i, 0); } H(-1, 1); H(0, 1); H(-1, 2); H(0, 2); break; // afro
      case 3: for (let i = 0; i < 6; i++) { H(i, -2); H(i, -1); H(i, 0); } H(0, 1); break;                    // flat top
      case 4: px(2, 0, U.shade(skin, 0.25)); break;                                                            // bald
      case 5: for (let i = 0; i < 6; i++) px(i, 0, i % 2 ? U.shade(hair, 0.3) : hair); H(1, -1); H(3, -1); H(0, 1); break; // cornrows
      case 6: for (let i = 0; i < 6; i++) { H(i, -1); H(i, 0); } H(0, 1); H(0, 2); H(-1, 1); H(-1, 2); H(-1, 3); H(-1, 4); H(0, 3); break; // dreads
      case 7: H(2, -2); H(3, -2); H(2, -1); H(3, -1); H(1, 0); H(2, 0); H(3, 0); break;                     // mohawk
      case 8: H(0, -1); H(2, -1); H(4, -1); for (let i = 0; i < 6; i++) H(i, 0); H(0, 1); break;              // curly
      case 9: for (let i = 0; i < 6; i++) H(i, 0); H(0, 1); H(-1, -1); H(0, -1); H(-1, -2); H(0, -2); break;   // bun
      default: for (let i = 0; i < 5; i++) H(i, 0); break;
    }
    if (look.headband) { ctx.fillStyle = trim === '#FFFFFF' || trim === '#ffffff' ? '#f4f4f4' : trim; ctx.fillRect(x, y + 1, 6, 1); }
  }

  // ---------------------------------------------------------------
  //  public: get player frame canvas
  // ---------------------------------------------------------------
  // who: { id, looks, height(in) }, kit {jersey, trim}
  function player(who, kit, poseName, frame, face) {
    const hPx = Math.round(U.clamp(who.height / 12 * Court.PX_H, 20, 34));
    const key = who.id + '|' + kit.jersey + kit.trim + '|' + poseName + frame + '|' + face + '|' + hPx;
    let c = cache.get(key);
    if (c) return c;
    const [cv, ctx] = Gfx.makeCanvas(CW, CH);
    drawBody(ctx, who.looks, kit, hPx, poseName, frame);
    outline(ctx, CW, CH);
    if (face < 0) {
      const [m, mctx] = Gfx.makeCanvas(CW, CH);
      mctx.translate(CW, 0); mctx.scale(-1, 1);
      mctx.drawImage(cv, 0, 0);
      c = m;
    } else c = cv;
    cache.set(key, c);
    if (cache.size > 4000) {
      // drop oldest entries
      let n = 0;
      for (const k of cache.keys()) { cache.delete(k); if (++n > 1500) break; }
    }
    return c;
  }
  // world position of a pose's ball/hand point (in screen px offset from feet)
  function handPoint(poseName, frame, hPx, face) {
    const s = hPx / 26;
    const J = pose(poseName, frame);
    const b = J.ball || J.hF;
    return [b[0] * face, b[1] * s];
  }

  // ---------------------------------------------------------------
  //  ball
  // ---------------------------------------------------------------
  let ballCv = null, ballFlame = null;
  function ball() {
    if (ballCv) return ballCv;
    const [c, x] = Gfx.makeCanvas(6, 6);
    x.fillStyle = '#1a0d06';
    x.fillRect(1, 0, 4, 6); x.fillRect(0, 1, 6, 4);
    x.fillStyle = '#e8761c';
    x.fillRect(1, 1, 4, 4);
    x.fillStyle = '#ff9b3d'; x.fillRect(1, 1, 2, 1); x.fillRect(1, 2, 1, 1);
    x.fillStyle = '#8a3e0b'; x.fillRect(3, 2, 1, 3); x.fillRect(1, 3, 4, 1);
    ballCv = c;
    return c;
  }

  // big round ball for logos and menus (15x15, lit from the upper left)
  let bigBallCv = null;
  function bigBall() {
    if (bigBallCv) return bigBallCv;
    const N = 15, R = N / 2;
    const [c, x] = Gfx.makeCanvas(N, N);
    for (let py = 0; py < N; py++) {
      for (let px = 0; px < N; px++) {
        const dx = px + 0.5 - R, dy = py + 0.5 - R, r = Math.sqrt(dx * dx + dy * dy);
        if (r > R) continue;
        let col;
        if (r > R - 1.05) col = '#1a0d06';
        else {
          const seam = Math.abs(dx) < 0.5 || Math.abs(dy) < 0.5 ||
            Math.abs(Math.hypot(dx + 9.6, dy) - 6.9) < 0.5 || Math.abs(Math.hypot(dx - 9.6, dy) - 6.9) < 0.5;
          const lit = (dx + dy) / (2 * R);           // -1 upper left .. 1 lower right
          if (seam) col = lit > 0.2 ? '#4a2206' : '#6a3008';
          else if (lit < -0.45 && r < R - 2) col = '#ffb45e';
          else if (lit < -0.1) col = '#ff9233';
          else if (lit < 0.4) col = '#e8761c';
          else col = '#b8560f';
        }
        x.fillStyle = col;
        x.fillRect(px, py, 1, 1);
      }
    }
    bigBallCv = c;
    return c;
  }

  // ---------------------------------------------------------------
  //  portraits (32x32)
  // ---------------------------------------------------------------
  const pcache = new Map();
  function portrait(p, team) {
    const pri = team ? team.pri : '#3a4170', sec = team ? team.sec : '#888888';
    const key = p.id + '|' + pri + '|' + JSON.stringify(p.looks);
    let c = pcache.get(key);
    if (c) return c;
    const [cv, ctx] = Gfx.makeCanvas(32, 32);
    const L = p.looks;
    const skin = SKIN[L.skin], skinSh = SKIN_SH[L.skin], hair = HAIR[L.hairColor];
    const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
    // background
    R(0, 0, 32, 32, U.shade(pri, -0.35));
    for (let i = 0; i < 32; i += 4) R(0, i, 32, 2, U.shade(pri, -0.28));
    R(0, 0, 32, 1, U.shade(pri, 0.2));
    // shoulders / jersey
    const jc = pri;
    R(3, 26, 26, 6, jc); R(1, 28, 30, 4, jc);
    R(3, 26, 26, 1, U.shade(jc, 0.2));
    // neck
    R(12, 21, 8, 6, skinSh); R(13, 21, 6, 5, skin);
    // jersey collar V
    R(11, 26, 2, 1, sec); R(19, 26, 2, 1, sec); R(12, 27, 2, 1, sec); R(18, 27, 2, 1, sec); R(13, 28, 2, 1, sec); R(17, 28, 2, 1, sec); R(15, 29, 2, 1, sec);
    R(13, 26, 6, 1, skinSh); R(14, 27, 4, 1, skinSh); R(15, 28, 2, 1, skinSh);
    // head oval
    const cx = 16, cy = 13;
    for (let y = 4; y <= 22; y++) {
      const dy = (y + 0.5 - cy) / 8.6;
      if (Math.abs(dy) > 1) continue;
      const hw = 6.6 * Math.sqrt(1 - dy * dy);
      const x0 = Math.round(cx - hw), x1 = Math.round(cx + hw);
      R(x0, y, x1 - x0, 1, skin);
      R(x0, y, 1, 1, skinSh); R(x1 - 1, y, 1, 1, skinSh);
    }
    // jaw shading
    R(11, 19, 10, 1, skinSh); R(12, 20, 8, 1, skinSh);
    R(12, 19, 8, 1, skin);
    // ears
    R(8, 12, 2, 4, skinSh); R(22, 12, 2, 4, skinSh);
    // eyes
    R(11, 13, 3, 2, '#f4f4f4'); R(18, 13, 3, 2, '#f4f4f4');
    R(12, 13, 2, 2, '#1d1410'); R(19, 13, 2, 2, '#1d1410');
    // brows
    R(11, 11, 3, 1, hair === HAIR[3] ? '#8a6a30' : hair); R(18, 11, 3, 1, hair === HAIR[3] ? '#8a6a30' : hair);
    // nose & mouth
    R(15, 14, 2, 3, skinSh); R(14, 17, 4, 1, skinSh);
    R(14, 19, 4, 1, '#6a2e22');
    // beard
    switch (L.beard) {
      case 1: for (let x = 11; x < 21; x += 2) R(x, 20, 1, 1, skinSh); R(12, 18, 1, 1, skinSh); R(19, 18, 1, 1, skinSh); break;
      case 2: R(14, 20, 4, 2, hair); R(15, 22, 2, 1, hair); R(13, 18, 6, 1, hair); break;
      case 3: R(10, 16, 1, 4, hair); R(21, 16, 1, 4, hair); R(11, 18, 2, 3, hair); R(19, 18, 2, 3, hair); R(12, 20, 8, 2, hair); R(13, 18, 6, 1, hair); R(13, 22, 6, 1, hair); R(14, 19, 4, 1, '#6a2e22'); break;
      case 4: R(13, 18, 6, 1, hair); break;
    }
    // hair
    const Hr = (x, y, w, h) => R(x, y, w, h, hair);
    switch (L.hair) {
      case 0: Hr(10, 4, 12, 3); Hr(9, 6, 2, 4); Hr(21, 6, 2, 4); break;
      case 1: Hr(10, 3, 12, 4); Hr(9, 5, 2, 6); Hr(21, 5, 2, 6); Hr(11, 2, 10, 1); break;
      case 2: Hr(7, 1, 18, 7); Hr(6, 3, 20, 4); Hr(6, 7, 3, 7); Hr(23, 7, 3, 7); Hr(9, 0, 14, 1); break;
      case 3: Hr(9, 0, 14, 7); Hr(9, 7, 2, 3); Hr(21, 7, 2, 3); R(9, 0, 14, 1, U.shade(hair, 0.2)); break;
      case 4: R(13, 5, 4, 1, U.shade(skin, 0.3)); break;
      case 5: Hr(10, 3, 12, 4); Hr(9, 5, 2, 5); Hr(21, 5, 2, 5); for (let x = 10; x < 22; x += 3) R(x, 3, 1, 4, U.shade(hair, 0.3)); break;
      case 6: Hr(9, 2, 14, 5); Hr(7, 5, 3, 16); Hr(22, 5, 3, 16); for (let y = 6; y < 21; y += 3) { R(7, y, 3, 1, U.shade(hair, 0.25)); R(22, y, 3, 1, U.shade(hair, 0.25)); } break;
      case 7: Hr(14, 0, 4, 7); R(13, 6, 6, 1, U.shade(hair, 0.15)); break;
      case 8: Hr(9, 3, 14, 4); for (let x = 9; x < 23; x += 3) Hr(x, 1, 2, 2); Hr(8, 5, 2, 5); Hr(22, 5, 2, 5); break;
      case 9: Hr(10, 3, 12, 4); Hr(9, 5, 2, 5); Hr(21, 5, 2, 5); Hr(13, 0, 6, 3); break;
    }
    if (L.headband) { R(9, 7, 14, 2, sec === '#FFFFFF' ? '#ffffff' : sec); }
    // frame
    ctx.fillStyle = '#05060d';
    ctx.fillRect(0, 31, 32, 1); ctx.fillRect(31, 0, 1, 32);
    pcache.set(key, cv);
    if (pcache.size > 400) pcache.delete(pcache.keys().next().value);
    return cv;
  }

  // ---------------------------------------------------------------
  //  team badge
  // ---------------------------------------------------------------
  const bcache = new Map();
  function badge(team, scale = 1) {
    const key = team.abbr + scale;
    let c = bcache.get(key);
    if (c) return c;
    const tw = Font.measure(team.abbr, scale);
    const w = tw + 8 * scale, h = 7 * scale + 7 * scale;
    const [cv, ctx] = Gfx.makeCanvas(w + 2, h + 2);
    const pri = team.pri, sec = team.sec;
    const r = 2 * scale;
    const R = (x, y, ww, hh, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, ww, hh); };
    // shape: shield-ish rounded rect
    R(r, 0, w + 2 - 2 * r, h + 2, '#05060d');
    R(0, r, w + 2, h + 2 - 2 * r, '#05060d');
    R(1 + r - 1, 1, w - 2 * r + 2, h, sec);
    R(1, r, w, h - 2 * r + 1, sec);
    const inset = Math.max(1, scale);
    R(1 + inset + r - 1, 1 + inset, w - 2 * inset - 2 * r + 2, h - 2 * inset, pri);
    R(1 + inset, 1 + inset + r - 1, w - 2 * inset, h - 2 * inset - 2 * r + 2, pri);
    // stripe
    R(1 + inset, Math.round(1 + h * 0.72), w - 2 * inset, Math.max(1, scale), U.shade(pri, -0.3));
    const tc = U.colorDist(pri, '#ffffff') < 0.25 ? '#10131f' : '#ffffff';
    Font.draw(team.abbr, 1 + Math.round((w - tw) / 2), 1 + Math.round((h - 7 * scale) / 2), tc, { scale, ctx, shadow: U.shade(pri, -0.5) });
    bcache.set(key, cv);
    return cv;
  }

  // small coach portrait (generic silhouette in suit)
  function coachIcon(color = '#3a4170') {
    const key = 'coach' + color;
    let c = pcache.get(key);
    if (c) return c;
    const [cv, ctx] = Gfx.makeCanvas(32, 32);
    const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
    R(0, 0, 32, 32, U.shade(color, -0.4));
    R(4, 24, 24, 8, '#1f2433'); R(13, 24, 6, 6, '#f4f4f4'); R(15, 25, 2, 6, '#c0262f');
    R(11, 6, 10, 14, '#c88b5a'); R(10, 9, 12, 8, '#c88b5a');
    R(10, 4, 12, 4, '#2a1d14'); R(9, 6, 2, 5, '#2a1d14');
    R(12, 11, 2, 2, '#1d1410'); R(18, 11, 2, 2, '#1d1410');
    R(14, 16, 4, 1, '#6a2e22');
    R(14, 20, 4, 4, '#a66d42');
    pcache.set(key, cv);
    return cv;
  }

  return { player, handPoint, ball, bigBall, portrait, badge, coachIcon, pose, SKIN, HAIR, CW, CH, AX, AY };
})();
