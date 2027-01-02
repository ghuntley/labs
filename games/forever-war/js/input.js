// Keyboard, mouse, touch and gamepad folded into one input record.
import { T } from './tuning.js';
import { blankInput } from './sim.js';

export const BINDS = { fwd: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sprint: 'ShiftLeft', dodge: 'KeyQ', use: 'KeyE', fire: 'KeyF', alt: 'KeyG', crouch: 'KeyC', reload: 'KeyR', rally: 'KeyX', turnL: 'ArrowLeft', turnR: 'ArrowRight' };
export const LABELS = { fwd: 'Forward', back: 'Back', left: 'Left', right: 'Right', jump: 'Jump', sprint: 'Sprint', dodge: 'Dodge', use: 'Interact', fire: 'Fire / strike', alt: 'Grenade / block', crouch: 'Crouch', reload: 'Reload / swap', rally: 'Rally', turnL: 'Turn left', turnR: 'Turn right' };
const ALT = { ArrowUp: 'fwd', ArrowDown: 'back', ShiftRight: 'sprint', ControlLeft: 'crouch', Enter: 'use' };
export const keyName = c => (c || '').replace(/^Key|^Digit/, '').replace('ShiftLeft', 'Shift').replace('ControlLeft', 'Ctrl').replace('Arrow', '←').replace('←Left', '←').replace('←Right', '→').replace('←Up', '↑').replace('←Down', '↓');

export class Input {
  constructor(canvas, touch) {
    this.canvas = canvas; this.touchEl = touch; this.held = {}; this.tap = {}; this.binds = { ...BINDS };
    this.inp = blankInput(); this.dx = 0; this.dy = 0; this.enabled = false; this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.stick = { x: 0, y: 0, id: null }; this.lookId = null; this.sens = 1; this.invert = false; this.onKey = null; this.wantLock = true; this.order = [];
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    canvas.addEventListener('mousedown', e => {
      if (!this.enabled) return; this.setDevice('keys');
      if (this.wantLock && !this.locked && canvas.requestPointerLock) { try { const r = canvas.requestPointerLock(); r?.catch?.(() => {}); } catch { /* drag to look instead */ } this.drag = true; if (!this.noLock) return; }
      this.drag = true; this.press(e.button === 2 ? 'alt' : 'fire', true);
    });
    addEventListener('mouseup', e => { this.drag = false; this.press(e.button === 2 ? 'alt' : 'fire', false); });
    addEventListener('mousemove', e => { if (!this.enabled || !(this.locked || this.drag)) return; const mx = e.movementX || 0, my = e.movementY || 0; if (Math.abs(mx) > 400 || Math.abs(my) > 400) return; this.dx += mx * T.mouseRadPerPx * this.sens; this.dy += my * T.mouseRadPerPx * this.sens; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === canvas; if (was && !this.locked) { this.clear(); this.onUnlock?.(); } });
    document.addEventListener('pointerlockerror', () => { this.noLock = true; });
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.setDevice('touch'); }, true);
    this.bindTouch(touch);
  }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  unlock() { if (document.pointerLockElement) { this.quiet = true; document.exitPointerLock(); } }
  action(code) { for (const a in this.binds) if (this.binds[a] === code) return a; return ALT[code]; }
  press(a, on) { if (on && !this.held[a]) { this.tap[a] = true; if (['fwd', 'back', 'left', 'right'].includes(a)) this.order = [a, ...this.order.filter(o => o !== a)]; } this.held[a] = on; }
  key(e, down) {
    if (e.target?.closest?.('input, textarea, select')) return;
    if (down && this.capture) { e.preventDefault(); const f = this.capture; this.capture = null; f(e.code); return; }
    if (down && this.onKey?.(e)) { e.preventDefault(); return; }
    const a = this.action(e.code); if (!a) return;
    if (!this.enabled) { if (!down) this.held[a] = false; return; }
    if (e.target?.closest?.('button') && (e.code === 'Enter' || e.code === 'Space')) return;
    e.preventDefault(); if (e.repeat) return;
    this.setDevice('keys'); this.press(a, down);
  }
  clear() { this.held = {}; this.tap = {}; this.dx = this.dy = 0; this.drag = false; this.stick.x = this.stick.y = 0; this.stick.id = null; this.lookId = null; this.order = []; this.touchEl?.querySelectorAll('.on').forEach(b => b.classList.remove('on')); this.knob?.(0, 0); }

  bindTouch(root) {
    if (!root) return;
    const zone = root.querySelector('#stickzone'), base = root.querySelector('#stick'), knob = base.firstElementChild, look = root.querySelector('#lookzone');
    this.knob = (x, y) => { knob.style.transform = `translate(${x}px,${y}px)`; if (!x && !y && this.stick.id === null) { base.classList.remove('live'); } };
    const R = 52;
    const cap = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } };
    zone.addEventListener('pointerdown', e => {
      if (this.stick.id !== null) return; e.preventDefault(); cap(zone, e);
      const r = zone.getBoundingClientRect(); Object.assign(this.stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
      base.style.left = e.clientX - r.left + 'px'; base.style.top = e.clientY - r.top + 'px'; base.classList.add('live');
    });
    zone.addEventListener('pointermove', e => {
      if (e.pointerId !== this.stick.id) return;
      let x = e.clientX - this.stick.ox, y = e.clientY - this.stick.oy; const l = Math.hypot(x, y); if (l > R) { x *= R / l; y *= R / l; }
      this.stick.x = x / R; this.stick.y = y / R; this.stick.far = l > R * 1.5; knob.style.transform = `translate(${x}px,${y}px)`;
    });
    const endS = e => { if (e.pointerId !== this.stick.id) return; Object.assign(this.stick, { id: null, x: 0, y: 0, far: false }); base.style.left = base.style.top = ''; this.knob(0, 0); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, endS);
    const lookMove = e => { const k = T.touchRadPerPx * this.sens; if (Math.abs(e.clientX - this.lx) + Math.abs(e.clientY - this.ly) > 1) this.lookAt = performance.now(); this.dx += (e.clientX - this.lx) * k; this.dy += (e.clientY - this.ly) * k; this.lx = e.clientX; this.ly = e.clientY; };
    const lookStart = e => { if (this.lookId !== null) return; this.lookId = e.pointerId; this.lx = e.clientX; this.ly = e.clientY; };
    const lookEnd = e => { if (e.pointerId === this.lookId) this.lookId = null; };
    look.addEventListener('pointerdown', e => { e.preventDefault(); cap(look, e); lookStart(e); });
    look.addEventListener('pointermove', e => { if (e.pointerId === this.lookId) lookMove(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) look.addEventListener(t, lookEnd);
    for (const b of root.querySelectorAll('[data-act]')) {
      const a = b.dataset.act; let id = null;
      b.addEventListener('pointerdown', e => { e.preventDefault(); cap(b, e); id = e.pointerId; b.classList.add('on'); this.press(a, true); if (a === 'fire') lookStart(e); });
      b.addEventListener('pointermove', e => { if (e.pointerId === this.lookId) lookMove(e); });
      const up = e => { if (e.pointerId !== id) return; id = null; b.classList.remove('on'); this.press(a, false); lookEnd(e); };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
      b.addEventListener('contextmenu', e => e.preventDefault());
    }
  }

  pad(dt) {
    const gp = navigator.getGamepads?.() && [...navigator.getGamepads()].find(g => g && g.connected && g.mapping === 'standard');
    if (!gp) return null;
    const dz = v => (Math.abs(v) < T.stickDeadzone ? 0 : Math.sign(v) * ((Math.abs(v) - T.stickDeadzone) / (1 - T.stickDeadzone)) ** T.stickCurve);
    const b = i => !!gp.buttons[i]?.pressed;
    const s = { x: dz(gp.axes[0]), y: dz(gp.axes[1]), jump: b(0), dodge: b(1), use: b(2), reload: b(3), rally: b(4), crouch: b(5) || b(11), alt: b(6), fire: b(7), sprint: b(10), start: b(9), up: b(12), down: b(13) };
    const rx = dz(gp.axes[2]), ry = dz(gp.axes[3]);
    if (s.x || s.y || rx || ry || gp.buttons.some(q => q.pressed)) this.setDevice('pad');
    if (this.enabled) { this.dx += rx * T.stickRadPerS * dt * this.sens; this.dy += ry * T.stickRadPerS * 0.7 * dt * this.sens; }
    const prev = this.padPrev || {}; this.padPrev = s; this.padEdge = k => s[k] && !prev[k];
    return s;
  }

  // Fill and return the input record. Taps shorter than a frame still register.
  read(dt) {
    const i = this.inp, h = this.held, gp = this.gp;
    const ax = (neg, pos) => { if (h[neg] && h[pos]) return this.order.indexOf(pos) < this.order.indexOf(neg) ? 1 : -1; return (h[pos] ? 1 : 0) - (h[neg] ? 1 : 0); };
    i.mx = ax('left', 'right'); i.mz = ax('back', 'fwd');
    if (this.stick.id !== null) { i.mx = this.stick.x; i.mz = -this.stick.y; }
    if (gp && (gp.x || gp.y)) { i.mx = gp.x; i.mz = -gp.y; }
    for (const a of ['fire', 'alt', 'use', 'sprint', 'jump', 'dodge', 'crouch', 'rally', 'reload']) i[a] = !!(h[a] || this.tap[a] || gp?.[a]);
    if (this.stick.far && this.stick.y < -0.5) i.sprint = true;
    const touch = this.device === 'touch';
    i.assist = touch ? T.touchAssistDeg : this.device === 'pad' ? 11 : T.aimAssistDeg * 0.6;
    i.autoRepeat = touch || this.device === 'pad'; i.tapUse = touch || !!this.tapToggle;
    const turn = ax('turnL', 'turnR');
    if (turn) { if (this.strafe) i.mx = turn; else this.dx += turn * T.keyTurnRadPerS * dt; }
    return i;
  }
  consume() { this.tap = {}; }
  look() { const r = [this.dx, this.invert ? -this.dy : this.dy]; this.dx = this.dy = 0; return r; }
}
