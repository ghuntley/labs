// Keyboard, gamepad and touch sticks folded into actions and pad axes.
import { T } from './tuning.js';

export const BINDINGS = [
  ['act', 'Act / toss / flip', 'Space'],
  ['down', 'Put down', 'KeyX'],
  ['pad', 'Controller', 'Digit1'],
  ['mug', 'Mug', 'Digit2'],
  ['ball', 'Ball', 'Digit3'],
  ['drawer', 'Drawer', 'Digit4'],
  ['lamp', 'Lamp', 'Digit5'],
  ['fwd', 'Fly forward', 'KeyW'],
  ['back', 'Fly back', 'KeyS'],
  ['left', 'Fly left', 'KeyA'],
  ['right', 'Fly right', 'KeyD'],
  ['up', 'Climb (right trigger)', 'KeyE'],
  ['sink', 'Descend (left trigger)', 'KeyQ'],
  ['aimUp', 'Beam up', 'ArrowUp'],
  ['aimDown', 'Beam down', 'ArrowDown'],
  ['aimLeft', 'Beam left', 'ArrowLeft'],
  ['aimRight', 'Beam right', 'ArrowRight'],
  ['pulse', 'Magnet pulse', 'KeyF'],
  ['spin', 'Spin trick', 'KeyR'],
  ['roll', 'Barrel roll', 'KeyC'],
  ['wave', 'Wave', 'KeyG'],
  ['cheer', 'Thumbs up', 'KeyH'],
  ['slow', 'Slow motion', 'KeyT'],
  ['mute', 'Mute', 'KeyM'],
];
export const DEFAULT_KEYS = Object.fromEntries(BINDINGS.map(([a, , k]) => [a, k]));
const ALT = { Enter: 'act', Backspace: 'down', KeyI: 'aimUp', KeyK: 'aimDown', KeyJ: 'aimLeft', KeyL: 'aimRight', ShiftLeft: 'up', ShiftRight: 'up' };

export function keyName(code) {
  if (!code) return '—';
  return ({ Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', ShiftLeft: 'Shift', ShiftRight: 'R Shift', Backspace: 'Bksp', Enter: 'Enter', Tab: 'Tab', ControlLeft: 'Ctrl' })[code]
    || code.replace(/^Key|^Digit/, '').replace('Numpad', 'Num ');
}

/** Radial dead zone and response curve. */
export function shapeStick(x, y, out = [0, 0], dead = T.stickDeadzone, curve = T.stickCurve) {
  const m = Math.hypot(x, y);
  if (m < dead) { out[0] = out[1] = 0; return out; }
  const k = Math.min(1, (m - dead) / (1 - dead)) ** curve / m;
  out[0] = x * k; out[1] = y * k; return out;
}

// standard mapping -> action
const PAD_FLY = { 0: 'act', 1: 'pulse', 2: 'roll', 3: 'spin', 8: 'down', 9: 'menu', 11: 'slow', 13: 'down' };
const PAD_IDLE = { 0: 'act', 1: 'down', 2: 'next', 3: 'prev', 9: 'menu', 11: 'slow', 12: 'wave', 13: 'cheer', 14: 'prev', 15: 'next', 4: 'prev', 5: 'next' };

export class Input {
  constructor(keys, onAction) {
    this.keys = { ...DEFAULT_KEYS, ...keys }; this.onAction = onAction;
    this.held = new Map(); // action -> order
    this.order = 0;
    this.touch = { l: [0, 0], r: [0, 0], up: 0, sink: 0 };
    this.axes = { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 };
    this.kb = [0, 0, 0, 0];
    this.padPrev = []; this.device = 'keys'; this.enabled = true; this.flying = false;
    this.tmp = [0, 0];
    this.rebind();
  }
  rebind(keys) {
    if (keys) this.keys = { ...DEFAULT_KEYS, ...keys };
    this.map = { ...ALT };
    for (const [a, k] of Object.entries(this.keys)) this.map[k] = a;
  }
  actionFor(code) { return this.map[code]; }
  press(a) { this.held.set(a, ++this.order); }
  lift(a) { this.held.delete(a); }
  clear() { this.held.clear(); this.touch.l = [0, 0]; this.touch.r = [0, 0]; this.touch.up = this.touch.sink = 0; this.kb.fill(0); for (const k in this.axes) this.axes[k] = 0; }
  axis(neg, pos) { // newest direction wins
    const n = this.held.get(neg) || 0, p = this.held.get(pos) || 0;
    return n === p ? 0 : p > n ? 1 : -1;
  }
  poll() {
    const pads = navigator.getGamepads?.() || [];
    let gp = null; for (const p of pads) if (p && p.connected && p.mapping === 'standard') { gp = p; break; }
    this.gp = gp;
    if (!gp) return null;
    const table = this.flying ? PAD_FLY : PAD_IDLE;
    gp.buttons.forEach((b, i) => {
      const on = b.pressed;
      if (on && !this.padPrev[i]) { this.device = 'gamepad'; if (table[i]) this.onAction(table[i], 'gamepad'); }
      this.padPrev[i] = on;
    });
    if (Math.hypot(gp.axes[0], gp.axes[1]) > 0.4) this.device = 'gamepad';
    return gp;
  }
  rumble(strength, ms) {
    try { this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength })?.catch?.(() => {}); } catch { /* unsupported */ }
  }
  sample(dt) {
    const A = this.axes;
    let kx = this.axis('left', 'right'), ky = this.axis('back', 'fwd'), rx = this.axis('aimLeft', 'aimRight'), ry = this.axis('aimDown', 'aimUp');
    const n1 = Math.hypot(kx, ky) || 1, n2 = Math.hypot(rx, ry) || 1;
    const want = [kx / n1, ky / n1, rx / n2, ry / n2], st = T.keyRampRate * dt;
    for (let i = 0; i < 4; i++) { const d = want[i] - this.kb[i]; this.kb[i] += Math.max(-st, Math.min(st, d)); }
    [A.lx, A.ly, A.rx, A.ry] = this.kb;
    A.rt = this.held.has('up') ? 1 : this.touch.up; A.lt = this.held.has('sink') ? 1 : this.touch.sink;
    const mixIn = (x, y, ax, ay) => { if (Math.hypot(x, y) > Math.hypot(A[ax], A[ay])) { A[ax] = x; A[ay] = y; } };
    mixIn(this.touch.l[0], this.touch.l[1], 'lx', 'ly'); mixIn(this.touch.r[0], this.touch.r[1], 'rx', 'ry');
    const gp = this.gp;
    if (gp && this.enabled) {
      let s = shapeStick(gp.axes[0], -gp.axes[1], this.tmp); mixIn(s[0], s[1], 'lx', 'ly');
      s = shapeStick(gp.axes[2], -gp.axes[3], this.tmp); mixIn(s[0], s[1], 'rx', 'ry');
      A.lt = Math.max(A.lt, gp.buttons[6]?.value || 0); A.rt = Math.max(A.rt, gp.buttons[7]?.value || 0);
    }
    return A;
  }
}

/** A virtual stick bound to an element. */
export function touchStick(el, onMove) {
  const knob = el.querySelector('i');
  let id = null, cx = 0, cy = 0;
  const set = (x, y) => {
    const R = T.touchStickPx, m = Math.hypot(x, y); if (m > R) { x *= R / m; y *= R / m; }
    knob.style.transform = `translate(${x}px, ${y}px)`;
    onMove(shapeStick(x / R, -y / R, [0, 0], 0.1, 1.2));
  };
  const end = () => { if (id === null) return; const i = id; id = null; if (el.hasPointerCapture?.(i)) el.releasePointerCapture(i); el.setAttribute('aria-pressed', 'false'); set(0, 0); };
  el.addEventListener('pointerdown', e => {
    if (id !== null) return;
    e.preventDefault(); id = e.pointerId; el.setPointerCapture(id); el.setAttribute('aria-pressed', 'true');
    const r = el.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    set(e.clientX - cx, e.clientY - cy);
  });
  el.addEventListener('pointermove', e => { if (e.pointerId === id) set(e.clientX - cx, e.clientY - cy); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, e => { if (e.pointerId === id) end(); });
  return end;
}

/** A tap button that doesn't depend on the synthesized click, which browsers may drop right after a swipe. */
export function tapButton(el, fn) {
  let id = null, at = -1e9;
  el.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') id = e.pointerId; });
  el.addEventListener('pointercancel', e => { if (e.pointerId === id) id = null; });
  el.addEventListener('pointerup', e => {
    if (e.pointerId !== id) return;
    id = null;
    const r = el.getBoundingClientRect(), s = 12;
    if (e.clientX < r.left - s || e.clientX > r.right + s || e.clientY < r.top - s || e.clientY > r.bottom + s) return;
    at = performance.now(); fn();
  });
  el.addEventListener('click', e => {
    if (e.detail) el.blur();
    if (performance.now() - at < 600) { at = -1e9; return; }
    fn();
  });
}

/** A hold button that answers on pointer down and also works from the keyboard. */
export function holdButton(el, down, up = () => {}) {
  let id = null, lastUp = -1e9;
  const end = () => { if (id === null) return; const i = id; id = null; lastUp = performance.now(); if (el.hasPointerCapture?.(i)) el.releasePointerCapture(i); el.setAttribute('aria-pressed', 'false'); up(); };
  el.addEventListener('pointerdown', e => {
    if (id !== null || e.button > 0) return;
    e.preventDefault(); id = e.pointerId;
    try { el.setPointerCapture(id); } catch { /* synthetic */ }
    el.setAttribute('aria-pressed', 'true'); down(e);
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, e => { if (e.pointerId === id) end(); });
  el.addEventListener('click', e => { if (e.detail === 0 && performance.now() - lastUp > 400) { down(e); up(); } }); // keyboard / assistive activation
  return end;
}
