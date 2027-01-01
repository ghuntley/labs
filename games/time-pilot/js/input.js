// Keyboard, mouse, touch and gamepad, folded into one intent per step.
import { T } from './tuning.js';

export const DEFAULT_KEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', fire: 'Space', roll: 'ShiftLeft' };
const ALT = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyJ: 'fire', KeyZ: 'fire', KeyK: 'roll', KeyX: 'roll', ShiftRight: 'roll' };
export const ACTIONS = { up: 'Up', down: 'Down', left: 'Left', right: 'Right', fire: 'Fire', roll: 'Roll' };

export function keyName(code) {
  return (code || '').replace(/^Key|^Digit/, '').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'R-Shift').replace('ControlLeft', 'Ctrl').replace('Arrow', '');
}

export class Input {
  constructor(surface, ui, prefs) {
    this.prefs = prefs;
    this.held = new Map(); // action -> order
    this.order = 0;
    this.mode = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.mouse = null; this.mouseFire = false;
    this.stick = null; this.touchFire = new Set();
    this.firePressed = false; this.rollPressed = false;
    this.enabled = false;
    this.out = { aim: null, turn: 0, fire: false, firePressed: false, roll: false, assist: false };
    this.ui = ui; this.surface = surface;
    this.padPrev = [];
    this.onMode = () => {};

    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());

    surface.addEventListener('pointerdown', e => this.down(e));
    addEventListener('pointermove', e => this.move(e));
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => this.up(e));
    surface.addEventListener('lostpointercapture', e => this.up(e));
    for (const [el, act] of [[ui.fire, 'fire'], [ui.roll, 'roll']]) {
      el.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation();
        this.setMode('touch');
        try { el.setPointerCapture(e.pointerId); } catch {}
        el.classList.add('on');
        if (act === 'fire') { this.touchFire.add(e.pointerId); this.firePressed = true; } else this.rollPressed = true;
      });
      const off = e => { this.touchFire.delete(e.pointerId); el.classList.remove('on'); };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, off);
    }
  }

  setMode(m) { if (m !== this.mode) { this.mode = m; this.onMode(m); } }
  actionFor(code) {
    for (const a in this.prefs.keys) if (this.prefs.keys[a] === code) return a;
    return ALT[code];
  }
  key(e, down) {
    if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey) { if (!down) this.release(e.code); return; }
    const a = this.actionFor(e.code);
    if (!a) return;
    e.preventDefault();
    if (down) {
      this.setMode('keys'); this.travel = 0;
      if (e.repeat) return;
      this.held.set(a, ++this.order);
      (this.codes ||= new Map()).set(e.code, a);
      if (a === 'fire') this.firePressed = true;
      if (a === 'roll') this.rollPressed = true;
    } else this.release(e.code);
  }
  release(code) {
    const a = this.codes?.get(code);
    if (!a) return;
    this.codes.delete(code);
    if (![...this.codes.values()].includes(a)) this.held.delete(a);
  }
  clear() {
    this.held.clear(); this.codes?.clear(); this.mouseFire = false; this.touchFire.clear();
    this.firePressed = this.rollPressed = false; this.endStick();
    this.ui.fire.classList.remove('on'); this.ui.roll.classList.remove('on');
  }

  down(e) {
    if (!this.enabled) return;
    if (e.pointerType === 'mouse') {
      this.setMode('mouse'); this.mouse = { x: e.clientX, y: e.clientY };
      if (e.button === 0) { this.mouseFire = true; this.firePressed = true; }
      if (e.button === 2) this.rollPressed = true;
      return;
    }
    e.preventDefault();
    this.setMode('touch');
    // A second finger anywhere else rolls, or fires when autofire is off.
    if (this.stick) { if (this.auto) this.rollPressed = true; else { this.touchFire.add(e.pointerId); this.firePressed = true; } return; }
    try { this.surface.setPointerCapture(e.pointerId); } catch {}
    this.stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
    this.drawStick();
  }
  move(e) {
    if (e.pointerType === 'mouse') {
      if (!this.enabled) return;
      if (this.mode === 'mouse') { this.mouse = { x: e.clientX, y: e.clientY }; return; }
      // Only a deliberate sweep takes steering away from the keyboard.
      if (!this.prefs.mouseAim || this.held.size) return;
      this.travel = (this.travel || 0) + Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0);
      if (this.travel > 160) { this.travel = 0; this.mouse = { x: e.clientX, y: e.clientY }; this.setMode('mouse'); }
      return;
    }
    const s = this.stick;
    if (!s || s.id !== e.pointerId) return;
    s.x = e.clientX; s.y = e.clientY;
    // Drag the origin along so reversing direction is immediate.
    const dx = s.x - s.ox, dy = s.y - s.oy, d = Math.hypot(dx, dy), R = T.stickRadiusPx;
    if (d > R) { s.ox = s.x - (dx / d) * R; s.oy = s.y - (dy / d) * R; }
    this.drawStick();
  }
  up(e) {
    if (e.pointerType === 'mouse') { if (e.button === 0 || e.type !== 'pointerup') this.mouseFire = false; return; }
    this.touchFire.delete(e.pointerId);
    if (this.stick?.id === e.pointerId) this.endStick();
  }
  endStick() { this.stick = null; this.ui.stick.classList.remove('on'); this.ui.stick.style.transform = ''; this.ui.knob.style.transform = ''; }
  drawStick() {
    const s = this.stick;
    this.ui.stick.classList.add('on');
    this.ui.stick.style.transform = `translate(${s.ox}px, ${s.oy}px)`;
    this.ui.knob.style.transform = `translate(${s.x - s.ox}px, ${s.y - s.oy}px)`;
  }

  axis(neg, pos) {
    const a = this.held.get(neg) || 0, b = this.held.get(pos) || 0;
    return a === b ? 0 : a > b ? -1 : 1; // newest press wins
  }

  pad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) if (p && p.connected && p.mapping === 'standard') return p;
    return null;
  }
  pollPad(onPress) {
    const p = this.pad();
    if (!p) return null;
    const now = p.buttons.map(b => b.pressed);
    now.forEach((b, i) => { if (b && !this.padPrev[i]) { this.setMode('pad'); onPress(i); } });
    this.padPrev = now;
    return p;
  }

  read() {
    const o = this.out;
    o.aim = null; o.turn = 0; o.assist = this.prefs.assist;
    let fire = this.held.has('fire') || this.mouseFire || this.touchFire.size > 0;
    const x = this.axis('left', 'right'), y = this.axis('up', 'down');
    if (this.prefs.steer === 'rotate') o.turn = x;
    else if (x || y) o.aim = Math.atan2(y, x);

    if (this.stick) {
      const dx = this.stick.x - this.stick.ox, dy = this.stick.y - this.stick.oy;
      if (Math.hypot(dx, dy) > T.stickRadiusPx * T.stickDeadZone) o.aim = Math.atan2(dy, dx);
    }
    if (this.mode === 'mouse' && this.mouse && !x && !y) {
      const dx = this.mouse.x - innerWidth / 2, dy = this.mouse.y - innerHeight / 2;
      if (Math.hypot(dx, dy) > T.mouseDeadZonePx) { o.aim = Math.atan2(dy, dx); o.assist = false; }
    }
    const p = this.padState;
    if (p) {
      const ax = p.axes[0], ay = p.axes[1];
      if (Math.hypot(ax, ay) > 0.3) { o.aim = Math.atan2(ay, ax); this.setMode('pad'); }
      const b = i => p.buttons[i]?.pressed;
      const px = (b(15) ? 1 : 0) - (b(14) ? 1 : 0), py = (b(13) ? 1 : 0) - (b(12) ? 1 : 0);
      if (px || py) o.aim = Math.atan2(py, px);
      if (b(0) || b(7) || b(5)) fire = true;
    }
    if (this.prefs.autofire === 'on' || (this.prefs.autofire === 'auto' && this.mode === 'touch')) fire = true;
    o.fire = fire; o.firePressed = this.firePressed; o.roll = this.rollPressed;
    this.firePressed = this.rollPressed = false;
    return o;
  }
  get auto() { return this.prefs.autofire === 'on' || (this.prefs.autofire === 'auto' && this.mode === 'touch'); }
}
