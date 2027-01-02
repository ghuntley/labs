// Keyboard, mouse, touch and gamepad folded into one intent.
import { T } from '../core/tuning.js';

export const ACTIONS = { up: 'Forward', down: 'Back', left: 'Left', right: 'Right', use: 'Interact', fire: 'Attack', roll: 'Dodge roll', alt: 'Special', sprint: 'Sprint', sneak: 'Sneak', reload: 'Reload', guide: 'Guide me', ping: 'Signal' };
export const DEFAULT_KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], use: ['KeyE', 'Enter'], fire: ['KeyF', 'KeyJ'], roll: ['Space'], alt: ['KeyQ', 'KeyK'], sprint: ['ShiftLeft', 'ShiftRight'], sneak: ['KeyC', 'ControlLeft'], reload: ['KeyR'], guide: ['KeyG'], ping: ['KeyT'] };
export const keyName = c => (c || '—').replace(/^Key|^Digit/, '').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'R-Shift').replace('ControlLeft', 'Ctrl').replace('Arrow', '');

const LEGACY = { 8: 'Backspace', 9: 'Tab', 13: 'Enter', 16: 'ShiftLeft', 17: 'ControlLeft', 27: 'Escape', 32: 'Space', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown' };
// Some remote desktops and automation send key events with no physical code.
export const codeOf = e => {
  if (e.code) return e.code;
  const k = e.keyCode || 0;
  return LEGACY[k] || (k >= 65 && k <= 90 ? 'Key' + String.fromCharCode(k) : k >= 48 && k <= 57 ? 'Digit' + (k - 48) : /^[a-z]$/i.test(e.key || '') ? 'Key' + e.key.toUpperCase() : e.key === ' ' ? 'Space' : e.key || '');
};

export function shape(x, y, dz = T.stickDeadZone) {
  const l = Math.hypot(x, y); if (l < dz) return [0, 0];
  const k = Math.pow(Math.min(1, (l - dz) / (1 - dz)), T.stickCurve) / l; return [x * k, y * k];
}

export class Input {
  constructor(surface, prefs) {
    this.prefs = prefs; this.down = new Set(); this.order = []; this.pressed = new Set(); this.held = new Set();
    this.dx = 0; this.dy = 0; this.stick = { x: 0, y: 0, id: null }; this.enabled = false; this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.onKey = null; this.onTap = null; this.combat = false; this.toggle = {};
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false)); addEventListener('blur', () => this.clear());
    this.bindLook(surface);
  }
  actionFor(code) { for (const a in this.prefs.keys) if (this.prefs.keys[a].includes(code)) return a; return null; }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  key(e, on) {
    if (e.target?.matches?.('input, textarea, select')) return;
    if (!e.code) Object.defineProperty(e, 'code', { value: codeOf(e) });
    if (on) this.setDevice('keys');
    if (this.capture) { if (on) { e.preventDefault(); this.capture(e.code); } return; }
    const a = this.actionFor(e.code);
    if (!on) { this.down.delete(e.code); this.order = this.order.filter(c => c !== e.code); return; }
    if (e.ctrlKey && a !== 'sneak' || e.metaKey || e.altKey) return;
    if (this.onKey?.(e, a)) { e.preventDefault(); return; }
    if (!this.enabled || !a) return;
    if (e.target?.closest?.('button') && (e.code === 'Enter' || e.code === 'Space')) e.target.blur();
    e.preventDefault();
    if (!e.repeat) { this.press(a); this.order.push(e.code); }
    this.down.add(e.code);
  }
  press(a) { this.pressed.add(a); if ((a === 'sneak' || a === 'sprint') && this.prefs.toggleHold) this.toggle[a] = !this.toggle[a]; }
  isDown(a) {
    if (this.toggle[a] && this.prefs.toggleHold) return true;
    if (this.held.has(a)) return true;
    return (this.prefs.keys[a] || []).some(c => this.down.has(c));
  }
  axis(neg, pos) { // newest key wins
    const n = this.isDown(neg), p = this.isDown(pos); if (n && p) { for (let i = this.order.length - 1; i >= 0; i--) { const a = this.actionFor(this.order[i]); if (a === neg) return -1; if (a === pos) return 1; } }
    return (p ? 1 : 0) - (n ? 1 : 0);
  }
  bindLook(el) {
    const ptrs = new Map();
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => {
      if (!this.enabled) return; this.setDevice(e.pointerType === 'mouse' ? 'keys' : 'touch');
      el.setPointerCapture?.(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), b: e.button, moved: 0 });
      if (e.pointerType === 'mouse' && this.combat) { if (e.button === 0) { this.held.add('fire'); this.press('fire'); } if (e.button === 2) this.press('alt'); }
    });
    el.addEventListener('pointermove', e => {
      if (document.pointerLockElement === el) { this.dx += e.movementX; this.dy += e.movementY; return; }
      const p = ptrs.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.moved += Math.abs(dx) + Math.abs(dy);
      const k = e.pointerType === 'mouse' ? 1 : 1.4; this.dx += dx * k; this.dy += dy * k;
    });
    const up = e => {
      const p = ptrs.get(e.pointerId); if (!p) return; ptrs.delete(e.pointerId);
      if (e.pointerType === 'mouse' && p.b === 0) this.held.delete('fire');
      if (e.type === 'pointerup' && p.moved < 10 && performance.now() - p.t < 400 && !(this.combat && e.pointerType === 'mouse')) this.onTap?.(e.clientX, e.clientY);
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, up);
  }
  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, R = 52;
    const move = e => { let x = (e.clientX - this.stick.cx) / R, y = (e.clientY - this.stick.cy) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.stick.x = x; this.stick.y = y; knob.style.transform = `translate(${x * R * 0.7}px,${y * R * 0.7}px)`; };
    const end = e => { if (e.pointerId !== this.stick.id) return; Object.assign(this.stick, { id: null, x: 0, y: 0 }); stick.classList.remove('on'); stick.style.transform = ''; knob.style.transform = ''; };
    zone.addEventListener('pointerdown', e => {
      if (this.stick.id !== null || !this.enabled) return; e.preventDefault(); this.setDevice('touch'); zone.setPointerCapture?.(e.pointerId);
      const r = zone.getBoundingClientRect(); Object.assign(this.stick, { id: e.pointerId, cx: e.clientX, cy: e.clientY, x: 0, y: 0 });
      stick.style.transform = `translate(${e.clientX - r.left - stick.offsetLeft - stick.offsetWidth / 2}px,${e.clientY - r.top - stick.offsetTop - stick.offsetHeight / 2}px)`; stick.classList.add('on');
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === this.stick.id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, end);
    this.endStick = () => end({ pointerId: this.stick.id });
    for (const b of root.querySelectorAll('[data-act]')) {
      const a = b.dataset.act; let last = null;
      b.addEventListener('pointerdown', e => { e.preventDefault(); this.setDevice('touch'); b.setPointerCapture?.(e.pointerId); this.held.add(a); this.press(a); b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); last = [e.clientX, e.clientY]; if (this.prefs.rumble) navigator.vibrate?.(12); });
      b.addEventListener('pointermove', e => { if (last && a === 'fire') { this.dx += (e.clientX - last[0]) * 1.4; this.dy += (e.clientY - last[1]) * 1.4; last = [e.clientX, e.clientY]; } });
      const off = () => { last = null; this.held.delete(a); b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, off);
      b.addEventListener('click', e => { if (e.detail === 0) this.press(a); }); // keyboard or assistive activation
    }
    this.touchRoot = root;
  }
  pad() {
    const g = navigator.getGamepads?.()[0]; if (!g || !g.connected) return null;
    const map = { 0: 'use', 1: 'roll', 2: 'reload', 3: 'guide', 5: 'alt', 7: 'fire', 6: 'sneak', 10: 'sprint', 4: 'sneak', 9: 'pause' };
    this.padPrev ||= {};
    for (const i in map) { const on = !!g.buttons[i]?.pressed; if (on && !this.padPrev[i]) { this.setDevice('pad'); if (map[i] === 'pause') this.onPause?.(); else if (this.onPad?.(map[i])) { /* consumed */ } else this.press(map[i]); } if (on) this.held.add(map[i]); else if (this.padPrev[i]) this.held.delete(map[i]); this.padPrev[i] = on; }
    return g;
  }
  // One frame of intent. yaw is the camera heading.
  read(yaw, dt) {
    let x = this.axis('left', 'right'), y = this.axis('up', 'down');
    if (this.stick.id !== null) [x, y] = shape(this.stick.x, this.stick.y, 0.1);
    const g = this.pad();
    if (g) { const [gx, gy] = shape(g.axes[0], g.axes[1]); if (gx || gy) { x = gx; y = gy; this.setDevice('pad'); } const [rx, ry] = shape(g.axes[2] || 0, g.axes[3] || 0); this.dx += rx * 500 * dt; this.dy += ry * 350 * dt; }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    const s = Math.sin(yaw), c = Math.cos(yaw), k = T.camOrbitRadPerPx * this.prefs.sens;
    const o = {
      x, y, mx: -s * y - c * x, mz: -c * y + s * x, look: [this.dx * k, this.dy * k * (this.prefs.invert ? -1 : 1)],
      fire: this.isDown('fire'), use: this.isDown('use'), alt: this.isDown('alt'), sprint: this.isDown('sprint'), sneak: this.isDown('sneak'),
      fireP: this.pressed.has('fire'), rollP: this.pressed.has('roll'), useP: this.pressed.has('use'), altP: this.pressed.has('alt'), reloadP: this.pressed.has('reload'), guideP: this.pressed.has('guide'), pingP: this.pressed.has('ping'),
      assist: this.device !== 'keys',
    };
    this.dx = this.dy = 0; this.pressed.clear();
    return o;
  }
  clear() {
    this.down.clear(); this.order = []; this.pressed.clear(); this.held.clear(); this.dx = this.dy = 0; this.toggle = {}; this.endStick?.();
    this.touchRoot?.querySelectorAll('.on').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); });
  }
}
