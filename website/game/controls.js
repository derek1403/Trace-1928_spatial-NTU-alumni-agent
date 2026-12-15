// Keyboard, mouse and touch, turned into one small state object the player reads every frame.
//   keyboard: WASD / arrows move, Shift runs, the rest go to onKey
//   mouse:    drag (either button) turns the view, the wheel zooms; in first person the mouse
//             is locked to the view (Pointer Lock) and holding Ctrl lets the cursor out
//   touch:    a floating stick on the left 45% of the screen, drag on the right turns the view
export const MOVE_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);

// Physical keys, not characters: with a Chinese input method on, or a non-QWERTY layout,
// e.key can be "Process" or another letter, while e.code is still the key under the finger.
function keyName(e) {
  const code = e.code || '';
  if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (code.startsWith('Arrow')) return code.toLowerCase();
  if (code.startsWith('Shift')) return 'shift';
  if (code.startsWith('Control')) return 'control';
  if (code === 'Space') return ' ';
  if (code === 'Escape') return 'escape';
  if (code === 'Enter' || code === 'NumpadEnter') return 'enter';
  if (code === 'BracketRight') return ']';
  return (e.key || '').toLowerCase();
}

export function createControls(canvas, { stickEl, knobEl } = {}) {
  const keys = new Set();
  const c = {
    keys,
    look: { dx: 0, dy: 0 },   // pixels turned since the last frame
    zoom: 0,                  // wheel delta since the last frame
    stick: { x: 0, y: 0, mag: 0, on: false },
    touch: matchMedia('(pointer: coarse)').matches,
    enabled: true,
    onKey: null,              // (key, event) => void, for everything that is not movement
    locked: false,            // the mouse is held by the view (first person)
    lostAt: -1e9,             // when the browser took the lock back (Esc), performance.now()
    onLockLost: null,         // () => void, the player pressed Esc (or left the window) while locked
  };
  const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable;

  window.addEventListener('keydown', e => {
    if (typing(e)) return;
    const k = keyName(e);
    if (MOVE_KEYS.has(k) || k === ' ') e.preventDefault();
    // Ctrl + a key is the browser's (Ctrl+S, Ctrl+D...) unless we are playing; Ctrl+W cannot be stopped
    if (k !== 'control' && e.ctrlKey && wantLook && (MOVE_KEYS.has(k) || k === 'shift')) e.preventDefault();
    if (c.enabled) keys.add(k);
    if (k === 'control') ctrl = true;
    c.onKey?.(k, e);
  });
  window.addEventListener('keyup', e => { const k = keyName(e); keys.delete(k); if (k === 'control') ctrl = false; });
  window.addEventListener('blur', () => { keys.clear(); stickOff(); ctrl = false; });

  // ---------- mouse look (first person) ----------
  // Like a mouse in an FPS: main.js says each frame whether the view wants the mouse
  // (setMouseLook); holding Ctrl lets the cursor out for the buttons, letting go takes it back.
  // Esc is the browser's own way out of the lock: that is reported as onLockLost (main pauses).
  let ctrl = false, wantLook = false, ours = false, pending = false, retryAt = 0;
  const hint = document.createElement('div');
  hint.id = 'lookHint'; hint.hidden = true;
  hint.textContent = '點一下畫面，用滑鼠轉視角（按住 Ctrl 叫出游標）';
  const cross = document.createElement('div');
  cross.id = 'crosshair'; cross.hidden = true;
  document.body.append(hint, cross);
  const lockable = !!canvas.requestPointerLock;
  document.addEventListener('pointerlockchange', () => {
    const now = document.pointerLockElement === canvas;
    pending = false;
    if (c.locked && !now && !ours) { c.lostAt = performance.now(); c.onLockLost?.(); }
    c.locked = now; ours = false;
    // A request issued just before P can complete after the pause menu opens.
    if(now && !wantLook){ours=true;document.exitPointerLock();}
    if (now) { drag = null; canvas.classList.remove('dragging'); }
    show();
  });
  document.addEventListener('pointerlockerror', () => { pending = false; retryAt = performance.now() + 1000; show(); });
  function show() {
    const want = wantLook && !ctrl && !c.touch && lockable;
    hint.hidden = !(want && !c.locked && !pending);
    cross.hidden = !(wantLook && c.locked);
    document.body.classList.toggle('mouselook', wantLook && !c.touch);
  }
  function lock() {
    if (pending || performance.now() < retryAt) return;
    pending = true;
    try {
      const p = canvas.requestPointerLock({ unadjustedMovement: false });
      p?.catch?.(() => { pending = false; retryAt = performance.now() + 1000; show(); });
    } catch { pending = false; retryAt = performance.now() + 1000; }
  }
  c.setMouseLook = on => {
    wantLook = !!on;
    const want = wantLook && !ctrl && !c.touch && lockable && document.hasFocus();
    if (want && !c.locked) lock();
    else if (!want && document.pointerLockElement===canvas) { ours = true; document.exitPointerLock(); }
    show();
  };

  // ---------- mouse ----------
  let drag = null;
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse') return;
    if (c.locked) return;
    if (wantLook && !ctrl) { retryAt = 0; lock(); return; }   // a click on the scene takes the mouse back
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* still follows the pointer */ }
    canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove', e => {
    if (c.locked) {
      if (c.enabled) { c.look.dx += e.movementX; c.look.dy += e.movementY; }
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    if (c.enabled) { c.look.dx += e.clientX - drag.x; c.look.dy += e.clientY - drag.y; }
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const endDrag = e => { if (drag && e.pointerId === drag.id) { drag = null; canvas.classList.remove('dragging'); } };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (c.enabled) c.zoom += e.deltaY; }, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  // ---------- touch ----------
  // The stick floats: it centres wherever the thumb lands on the left side, so a big phone
  // need not reach for one fixed spot. Past 90% of its rim the player runs.
  let stickId = null, centre = null, lookId = null, lookAt = null;
  const R = 56;
  function stickAt(e) {
    let dx = (e.clientX - centre.x) / R, dy = (centre.y - e.clientY) / R;
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    Object.assign(c.stick, { x: dx, y: dy, mag: Math.min(1, m), on: true });
    if (knobEl) knobEl.style.transform = `translate(${dx * R * 0.62}px, ${-dy * R * 0.62}px)`;
    stickEl?.classList.toggle('run', c.stick.mag > 0.9);
  }
  function stickOff() {
    stickId = null;
    Object.assign(c.stick, { x: 0, y: 0, mag: 0, on: false });
    if (stickEl) { stickEl.classList.remove('on', 'run'); }
    if (knobEl) knobEl.style.transform = '';
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || !c.enabled) return;
    c.touch = true;
    document.body.classList.add('touch');
    e.preventDefault();
    if (e.clientX < innerWidth * 0.45 && stickId === null) {
      stickId = e.pointerId;
      centre = { x: Math.max(R + 8, e.clientX), y: Math.min(innerHeight - R - 8, e.clientY) };
      if (stickEl) {
        stickEl.style.left = `${centre.x - R}px`;
        stickEl.style.top = `${centre.y - R}px`;
        stickEl.classList.add('on');
      }
      stickAt(e);
    } else if (lookId === null) {
      lookId = e.pointerId; lookAt = { x: e.clientX, y: e.clientY };
    }
    try { canvas.setPointerCapture(e.pointerId); } catch { /* fine */ }
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') return;
    if (e.pointerId === stickId) stickAt(e);
    else if (e.pointerId === lookId) {
      c.look.dx += (e.clientX - lookAt.x) * 1.2; c.look.dy += (e.clientY - lookAt.y) * 1.2;
      lookAt = { x: e.clientX, y: e.clientY };
    }
  });
  const endTouch = e => {
    if (e.pointerId === stickId) stickOff();
    if (e.pointerId === lookId) { lookId = null; lookAt = null; }
  };
  canvas.addEventListener('pointerup', endTouch);
  canvas.addEventListener('pointercancel', endTouch);
  canvas.addEventListener('lostpointercapture', endTouch);

  c.clear = () => { keys.clear(); stickOff(); c.look.dx = c.look.dy = 0; c.zoom = 0; drag = null; };
  return c;
}
