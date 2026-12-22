'use strict';
// =====================================================================
//  Input: keyboard, mouse, multi-touch (virtual stick + buttons), gamepad
// =====================================================================

const Input = (() => {
  const down = new Set();
  let qF = [], qS = [];
  const fP = new Set(), fR = new Set(), sP = new Set(), sR = new Set();
  let lastDevice = 'keyboard';

  const BIND = {
    up: ['ArrowUp', 'KeyW', 'GP_UP', 'GP_LU'],
    down: ['ArrowDown', 'KeyS', 'GP_DOWN', 'GP_LD'],
    left: ['ArrowLeft', 'KeyA', 'GP_LEFT', 'GP_LL'],
    right: ['ArrowRight', 'KeyD', 'GP_RIGHT', 'GP_LR'],
    shoot: ['Space', 'KeyJ', 'GP_A', 'T_SHOOT'],
    pass: ['KeyE', 'KeyK', 'GP_X', 'GP_B', 'T_PASS'],
    juke: ['KeyL', 'GP_B', 'T_JUKE'],
    lob: ['KeyI', 'GP_Y', 'T_LOB'],
    sprint: ['ShiftLeft', 'ShiftRight', 'GP_RT', 'GP_RB', 'GP_LT', 'T_SPRINT'],
    confirm: ['Enter', 'NumpadEnter', 'Space', 'GP_A'],
    back: ['Escape', 'Backspace', 'GP_B'],
    pause: ['Escape', 'KeyP', 'GP_START', 'T_PAUSE'],
    tabPrev: ['KeyQ', 'PageUp', 'GP_LB'],
    tabNext: ['KeyE', 'PageDown', 'GP_RB'],
    skip: ['Enter', 'NumpadEnter', 'GP_START'],
  };
  const GAME_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Backspace']);

  function press(code) {
    if (down.has(code)) return;
    down.add(code);
    qF.push(1, code); qS.push(1, code);
  }
  function release(code) {
    if (!down.has(code)) return;
    down.delete(code);
    qF.push(0, code); qS.push(0, code);
  }

  // ---------- keyboard ----------
  let textEl = null;
  function textFocused() { return textEl && document.activeElement === textEl; }

  function onKeyDown(e) {
    if (textFocused() && e.code !== 'Enter' && e.code !== 'Escape' && e.code !== 'NumpadEnter') return;
    lastDevice = 'keyboard';
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (typeof Snd !== 'undefined') Snd.unlock();
    press(e.code);
  }
  function onKeyUp(e) {
    release(e.code);
  }

  // ---------- pointer ----------
  const pointer = {
    x: -100, y: -100, down: false, pressed: false, released: false,
    sx: 0, sy: 0, drag: 0, moved: false, wheel: 0, type: 'mouse', dragY: 0, dragX: 0,
    vy: 0, cancelled: false,
  };
  let primaryId = null;
  let pDownQ = false, pUpQ = false, wheelQ = 0, movedQ = false;
  let lastMoveY = 0, lastMoveT = 0;
  const touches = new Map();
  let touchRoleFn = null;
  const stick = { active: false, id: null, ox: 0, oy: 0, cx: 0, cy: 0, x: 0, y: 0, radius: 24 };

  function setPrimary(e, p) {
    primaryId = e.pointerId;
    pointer.x = p.x; pointer.y = p.y;
    pointer.sx = p.x; pointer.sy = p.y;
    pointer.down = true; pointer.drag = 0; pointer.cancelled = false;
    pointer.type = e.pointerType || 'mouse';
    pointer.dragX = 0; pointer.dragY = 0; pointer.vy = 0;
    lastMoveY = p.y; lastMoveT = performance.now();
    pDownQ = true;
  }

  function onPointerDown(e) {
    if (typeof Snd !== 'undefined') Snd.unlock();
    const p = Gfx.toGame(e.clientX, e.clientY);
    if (e.pointerType === 'touch') {
      e.preventDefault();
      lastDevice = 'touch';
      let role = 'ui';
      if (touchRoleFn) role = touchRoleFn(p.x, p.y) || 'ui';
      const t = { id: e.pointerId, x: p.x, y: p.y, sx: p.x, sy: p.y, role };
      touches.set(e.pointerId, t);
      if (role === 'stick') {
        stick.active = true; stick.id = e.pointerId;
        stick.ox = p.x; stick.oy = p.y; stick.cx = p.x; stick.cy = p.y; stick.x = 0; stick.y = 0;
        return;
      }
      if (role.startsWith('btn:')) { press('T_' + role.slice(4)); return; }
      if (role === 'tap') { pointer.tapX = p.x; pointer.tapY = p.y; pointer.tapQ = true; return; }
      if (primaryId === null) setPrimary(e, p);
    } else {
      lastDevice = 'mouse';
      if (e.button !== 0) return;
      try { Gfx.G.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      setPrimary(e, p);
      if (touchRoleFn) {
        const role = touchRoleFn(p.x, p.y, true);
        if (role === 'tap') { pointer.tapX = p.x; pointer.tapY = p.y; pointer.tapQ = true; }
      }
    }
  }

  function onPointerMove(e) {
    const p = Gfx.toGame(e.clientX, e.clientY);
    if (e.pointerType === 'touch') {
      e.preventDefault();
      const t = touches.get(e.pointerId);
      if (t) {
        t.x = p.x; t.y = p.y;
        if (t.role === 'stick' && stick.id === e.pointerId) {
          let dx = p.x - stick.ox, dy = p.y - stick.oy;
          const l = Math.sqrt(dx * dx + dy * dy);
          if (l > stick.radius) {
            // drag the stick origin along so direction changes stay responsive
            stick.ox += dx * (1 - stick.radius / l); stick.oy += dy * (1 - stick.radius / l);
            dx = p.x - stick.ox; dy = p.y - stick.oy;
          }
          stick.cx = p.x; stick.cy = p.y;
          stick.x = U.clamp(dx / stick.radius, -1, 1);
          stick.y = U.clamp(dy / stick.radius, -1, 1);
          return;
        }
      }
    } else if (lastDevice !== 'mouse' && (Math.abs(p.x - pointer.x) > 1 || Math.abs(p.y - pointer.y) > 1)) {
      lastDevice = 'mouse';
    }
    if (e.pointerId === primaryId || (primaryId === null && e.pointerType !== 'touch')) {
      const now = performance.now();
      if (pointer.down) {
        const dt = Math.max(1, now - lastMoveT);
        pointer.vy = U.lerp(pointer.vy, (p.y - lastMoveY) / dt * 16.67, 0.5);
        lastMoveY = p.y; lastMoveT = now;
        pointer.drag = Math.max(pointer.drag, U.dist(pointer.sx, pointer.sy, p.x, p.y));
      }
      pointer.x = p.x; pointer.y = p.y;
      movedQ = true;
    }
  }

  function onPointerUp(e) {
    const p = Gfx.toGame(e.clientX, e.clientY);
    if (e.pointerType === 'touch') {
      e.preventDefault();
      if (typeof Snd !== 'undefined') Snd.unlock();
      // a tap on a text box must open the keyboard right here, inside the touch event
      if (typeof UI !== 'undefined' && UI.textFieldAt && !textFocused()) {
        const tf = UI.textFieldAt(p.x, p.y);
        if (tf) beginText(tf.value, tf.maxLen);
      }
      const t = touches.get(e.pointerId);
      touches.delete(e.pointerId);
      if (t) {
        if (t.role === 'stick' && stick.id === e.pointerId) { stick.active = false; stick.id = null; stick.x = 0; stick.y = 0; }
        else if (t.role.startsWith('btn:')) release('T_' + t.role.slice(4));
      }
    }
    if (e.pointerId === primaryId) {
      pointer.x = p.x; pointer.y = p.y;
      pointer.down = false;
      if (e.type === 'pointercancel') pointer.cancelled = true;
      pUpQ = true;
      primaryId = null;
    }
  }

  function onWheel(e) {
    e.preventDefault();
    wheelQ += e.deltaY > 0 ? 1 : e.deltaY < 0 ? -1 : 0;
  }

  // ---------- gamepad ----------
  const GP_BTN = { 0: 'GP_A', 1: 'GP_B', 2: 'GP_X', 3: 'GP_Y', 4: 'GP_LB', 5: 'GP_RB', 6: 'GP_LT', 7: 'GP_RT', 8: 'GP_BACK', 9: 'GP_START', 12: 'GP_UP', 13: 'GP_DOWN', 14: 'GP_LEFT', 15: 'GP_RIGHT' };
  const gpStick = { x: 0, y: 0 };
  function pollGamepads() {
    if (!navigator.getGamepads) return;
    let pads;
    try { pads = navigator.getGamepads(); } catch (e) { return; }
    let gp = null;
    for (const p of pads) if (p && p.connected) { gp = p; break; }
    if (!gp) { gpStick.x = 0; gpStick.y = 0; return; }
    for (const idx in GP_BTN) {
      const b = gp.buttons[idx];
      if (!b) continue;
      const pressed = b.pressed || b.value > 0.5;
      const code = GP_BTN[idx];
      if (pressed && !down.has(code)) { press(code); lastDevice = 'gamepad'; }
      else if (!pressed && down.has(code)) release(code);
    }
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    const mag = Math.sqrt(ax * ax + ay * ay);
    if (mag > 0.22) { gpStick.x = ax; gpStick.y = ay; lastDevice = 'gamepad'; } else { gpStick.x = 0; gpStick.y = 0; }
    const dirs = [['GP_LL', ax < -0.55, ax > -0.35], ['GP_LR', ax > 0.55, ax < 0.35], ['GP_LU', ay < -0.55, ay > -0.35], ['GP_LD', ay > 0.55, ay < 0.35]];
    for (const [code, on, off] of dirs) {
      if (on && !down.has(code)) press(code);
      else if (off && down.has(code)) release(code);
    }
  }

  // ---------- per-frame / per-step edges ----------
  function drain(q, P, R) {
    P.clear(); R.clear();
    for (let i = 0; i < q.length; i += 2) (q[i] ? P : R).add(q[i + 1]);
  }
  // pointer edges for game steps: on fast screens several frames pass between steps,
  // so a tap is kept until the next step has seen it
  const stepQ = { pressed: false, released: false, tap: false };
  function beginFrame() {
    pollGamepads();
    drain(qF, fP, fR); qF = [];
    pointer.pressed = pDownQ; pointer.released = pUpQ; pointer.moved = movedQ;
    pointer.wheel = wheelQ;
    pointer.tap = !!pointer.tapQ; pointer.tapQ = false;
    pDownQ = false; pUpQ = false; movedQ = false; wheelQ = 0;
    if (pointer.pressed) stepQ.pressed = true;
    if (pointer.released) stepQ.released = true;
    if (pointer.tap) stepQ.tap = true;
  }
  function beginStep() {
    drain(qS, sP, sR); qS = [];
    pointer.stepPressed = stepQ.pressed; pointer.stepReleased = stepQ.released; pointer.stepTap = stepQ.tap;
    stepQ.pressed = stepQ.released = stepQ.tap = false;
  }

  function any(set, action) {
    const codes = BIND[action];
    if (!codes) return set.has(action);
    for (let i = 0; i < codes.length; i++) if (set.has(codes[i])) return true;
    return false;
  }

  function move() {
    let x = 0, y = 0;
    if (isDown('left')) x -= 1;
    if (isDown('right')) x += 1;
    if (isDown('up')) y -= 1;
    if (isDown('down')) y += 1;
    if (gpStick.x || gpStick.y) { x = gpStick.x; y = gpStick.y; }
    if (stick.active && (Math.abs(stick.x) > 0.12 || Math.abs(stick.y) > 0.12)) { x = stick.x; y = stick.y; }
    const l = Math.sqrt(x * x + y * y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }

  function isDown(action) { return any(down, action); }
  function clearAll() {
    // forget presses that have not been read yet: the key that just resumed play or
    // closed a menu must not also act on the next game step (on 120-240Hz screens
    // several frames are drawn per step, so frame and step reads can disagree)
    qF = []; qS = [];
    fP.clear(); sP.clear();
    stepQ.pressed = stepQ.released = stepQ.tap = false;
    pointer.stepPressed = pointer.stepReleased = pointer.stepTap = false;
    for (const c of Array.from(down)) release(c);
    touches.clear(); stick.active = false; stick.x = stick.y = 0;
  }

  function init() {
    textEl = document.getElementById('textEntry');
    try { if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) lastDevice = 'touch'; } catch (e) { /* ignore */ }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    const cv = Gfx.G.canvas;
    cv.addEventListener('pointerdown', onPointerDown, { passive: false });
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp, { passive: false });
    window.addEventListener('pointercancel', onPointerUp, { passive: false });
    cv.addEventListener('wheel', onWheel, { passive: false });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', clearAll);
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearAll(); });
    window.addEventListener('gamepadconnected', () => { lastDevice = 'gamepad'; });
  }

  // ---------- text entry (hidden input to support mobile keyboards) ----------
  function beginText(value, maxLen = 16) {
    if (!textEl) return;
    textEl.maxLength = maxLen;
    textEl.value = value || '';
    textEl.style.pointerEvents = 'auto';
    textEl.focus();
    try { textEl.setSelectionRange(textEl.value.length, textEl.value.length); } catch (e) { /* ignore */ }
  }
  function endText() {
    if (!textEl) return;
    textEl.blur();
    textEl.style.pointerEvents = 'none';
  }
  function textValue() { return textEl ? textEl.value : ''; }

  return {
    init, beginFrame, beginStep, clearAll,
    pressed: (a) => any(fP, a),
    released: (a) => any(fR, a),
    stepPressed: (a) => any(sP, a),
    stepReleased: (a) => any(sR, a),
    isDown, move, pointer, stick, touches,
    setTouchRoles(fn) { touchRoleFn = fn; },
    get device() { return lastDevice; },
    set device(v) { lastDevice = v; },
    get touchMode() { return lastDevice === 'touch'; },
    beginText, endText, textValue, textFocused,
    BIND,
  };
})();
