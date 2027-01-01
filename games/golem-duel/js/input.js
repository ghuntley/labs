// Keyboard, mouse, touch and gamepad, folded into one step of input.
import { T } from './tuning.js';
import { bit } from './core.js';

const ALT = { ArrowUp: 'ahead', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right', KeyQ: 'lookLeft', KeyE: 'lookRight', ShiftLeft: 'roll', KeyF: 'strike' };
const DIRS = { ahead: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0] };

export function shapeStick(x, y, dead = T.stickDeadZone, curve = T.stickCurve) {
  const m = Math.hypot(x, y);
  if (m < dead) return [0, 0];
  const k = Math.min(1, (m - dead) / (1 - dead)) ** curve;
  return [(x / m) * k, (y / m) * k];
}

export class Input {
  constructor(surface, ui, prefs, on) {
    Object.assign(this, { surface, ui, prefs, on, active: false, down: new Set(), order: [], taps: new Set(), last: 0, lx: 0, ly: 0, stick: null, drag: null, touch: false, repeatAt: 0, padPrev: [], locked: false });
    addEventListener('keydown', (e) => this.key(e, true));
    addEventListener('keyup', (e) => this.key(e, false));
    addEventListener('blur', () => this.clear());
    surface.addEventListener('pointerdown', (e) => this.press(e));
    addEventListener('pointermove', (e) => this.move(e));
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => this.lift(e));
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === surface;
      document.body.classList.toggle('locked', this.locked);
      if (was && !this.locked && this.active) on.unlocked?.();
    });
    for (const [name, el] of [['roll', ui.roll], ['strike', ui.strike]]) {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        this.useTouch(true);
        try { el.setPointerCapture(e.pointerId); } catch { /* gone */ }
        el.classList.add('down');
        this.set(name, true, 'touch');
      });
      const up = () => { el.classList.remove('down'); this.set(name, false, 'touch'); };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, up);
      // keyboard or assistive activation
      el.addEventListener('click', (e) => { if (e.detail === 0 && this.active) this.taps.add(name); });
    }
  }
  useTouch(on) { if (this.touch !== on) { this.touch = on; this.on.mode?.(on); } }
  action(code) {
    for (const [a, c] of Object.entries(this.prefs.keys)) if (c === code) return a;
    return ALT[code];
  }
  set(name, on, src = 'key') {
    const id = `${src}:${name}`;
    if (on) {
      if (!this.down.has(id)) { this.down.add(id); this.taps.add(name); }
      if (DIRS[name]) { this.order = this.order.filter((d) => d !== name); this.order.push(name); }
    } else this.down.delete(id);
  }
  held(name) { for (const id of this.down) if (id.endsWith(`:${name}`)) return true; return false; }
  key(e, on) {
    if (!on) {
      const a = this.bound?.get(e.code);
      if (a) { this.bound.delete(e.code); this.set(a, false); }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.on.key?.(e)) { e.preventDefault(); return; }
    if (!this.active) return;
    const a = this.action(e.code);
    if (!a) return;
    e.preventDefault();
    if (e.repeat) return;
    this.useTouch(false);
    if (a === 'restart') { this.on.restart?.(); return; }
    (this.bound ??= new Map()).set(e.code, a);
    this.set(a, true);
  }
  capture() {
    if (this.touch || this.locked || !this.surface.requestPointerLock || this.noLock) return;
    try { this.surface.requestPointerLock()?.catch?.(() => {}); } catch { /* drag instead */ }
  }
  release() { if (document.pointerLockElement) document.exitPointerLock(); }
  press(e) {
    if (!this.active) return;
    if (e.pointerType === 'mouse') {
      this.useTouch(false);
      if (e.button === 0) { this.capture(); this.set('strike', true, 'mouse'); }
      else if (e.button === 2) this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      return;
    }
    e.preventDefault();
    this.useTouch(true);
    try { this.surface.setPointerCapture(e.pointerId); } catch { /* gone */ }
    if (!this.stick && e.clientX < innerWidth * 0.5) {
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      this.drawStick();
    } else if (!this.drag) this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  move(e) {
    if (!this.active) return;
    const s = this.prefs.look, inv = this.prefs.invert ? -1 : 1;
    if (this.locked && e.pointerType === 'mouse') {
      if (Math.abs(e.movementX) > T.mouseSpikePx || Math.abs(e.movementY) > T.mouseSpikePx) return;
      this.lx += e.movementX * T.mouseRadPerPx * s; this.ly -= e.movementY * T.mouseRadPerPx * s * inv;
      return;
    }
    if (this.stick?.id === e.pointerId) {
      let dx = e.clientX - this.stick.x, dy = e.clientY - this.stick.y;
      const m = Math.hypot(dx, dy), R = T.stickRadiusPx;
      if (m > R) {
        // the base follows a thumb that strays, so reversing is immediate
        this.stick.x += dx * (1 - R / m); this.stick.y += dy * (1 - R / m);
        dx *= R / m; dy *= R / m;
      }
      this.stick.dx = dx / R; this.stick.dy = dy / R;
      this.drawStick();
    } else if (this.drag?.id === e.pointerId) {
      const k = (e.pointerType === 'mouse' ? T.dragRadPerPx : T.touchRadPerPx) * s;
      this.lx += (e.clientX - this.drag.x) * k; this.ly -= (e.clientY - this.drag.y) * k * inv;
      this.drag.x = e.clientX; this.drag.y = e.clientY;
    }
  }
  lift(e) {
    if (e.pointerType === 'mouse' && e.button === 0) this.set('strike', false, 'mouse');
    if (this.stick?.id === e.pointerId) { this.stick = null; this.drawStick(); }
    if (this.drag?.id === e.pointerId) this.drag = null;
  }
  drawStick() {
    const { base, knob } = this.ui, s = this.stick;
    base.classList.toggle('on', !!s);
    if (!s) { base.style.transform = ''; knob.style.transform = ''; return; }
    base.style.transform = `translate(${s.x}px, ${s.y}px)`;
    knob.style.transform = `translate(${s.dx * T.stickRadiusPx}px, ${s.dy * T.stickRadiusPx}px)`;
  }
  clear() {
    this.down.clear(); this.taps.clear(); this.bound?.clear(); this.order = [];
    this.lx = this.ly = 0; this.stick = null; this.drag = null; this.last = 0;
    this.ui.roll.classList.remove('down'); this.ui.strike.classList.remove('down');
    this.drawStick();
  }
  enable(on) { this.active = on; this.clear(); if (!on) this.release(); }

  pollPad() {
    const pads = navigator.getGamepads?.() ?? [];
    let pad = null;
    for (const p of pads) if (p?.connected && p.mapping === 'standard') { pad = p; break; }
    this.pad = pad;
    if (!pad) return;
    const now = pad.buttons.map((b) => b.pressed);
    const hit = (i) => now[i] && !this.padPrev[i];
    if (hit(9)) this.on.pause?.();
    if (!this.active) { if (hit(0)) this.on.confirm?.(); }
    else {
      const map = { 0: 'roll', 1: 'roll', 2: 'strike', 5: 'strike', 7: 'strike', 12: 'ahead', 13: 'back', 14: 'left', 15: 'right' };
      const want = new Set(Object.entries(map).filter(([i]) => now[i]).map(([, a]) => a));
      for (const a of new Set(Object.values(map))) this.set(a, want.has(a), 'pad');
      if (hit(8)) this.on.restart?.();
    }
    this.padPrev = now;
  }

  /** Input for one fixed step. A tap shorter than a step still counts once. */
  sample(now) {
    let held = 0, x = 0, y = 0;
    for (const d of this.order) if (this.held(d) || this.taps.has(d)) { if (DIRS[d][0]) x = DIRS[d][0]; else y = DIRS[d][1]; }
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    let lx = this.lx, ly = this.ly;
    this.lx = this.ly = 0;
    if (this.stick) [x, y] = shapeStick(this.stick.dx, -this.stick.dy);
    if (this.pad) {
      const [ax, ay] = shapeStick(this.pad.axes[0], -this.pad.axes[1], T.padDeadZone);
      if (ax || ay) { x = ax; y = ay; }
      const [rx, ry] = shapeStick(this.pad.axes[2], this.pad.axes[3], T.padDeadZone);
      const k = (T.padLookRadPerSec / T.stepHz) * this.prefs.look;
      lx += rx * k; ly -= ry * k * 0.6 * (this.prefs.invert ? -1 : 1);
    }
    held |= bit('stick');
    for (const a of ['lookLeft', 'lookRight']) if (this.held(a)) held |= bit(a);
    for (const a of ['roll', 'strike']) {
      const b = bit(a);
      let want = this.taps.has(a);
      if (a === 'strike' && this.prefs.hold && this.held(a) && now - this.repeatAt > T.repeatStrikeMs) want = true;
      // a fresh press needs a released step before it
      if (want && !(this.last & b)) { held |= b; this.taps.delete(a); if (a === 'strike') this.repeatAt = now; }
    }
    for (const d of Object.keys(DIRS)) this.taps.delete(d);
    this.taps.delete('lookLeft'); this.taps.delete('lookRight');
    this.last = held;
    return [held, lx, ly, x, y];
  }
}
