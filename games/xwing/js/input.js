// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from '../core/tuning.js';

export const ACTIONS = [
  ['left', 'Turn left'], ['right', 'Turn right'], ['up', 'Climb'], ['down', 'Dive'],
  ['fire', 'Laser cannons'], ['torpedo', 'Proton torpedo'], ['boost', 'Boost'], ['brake', 'Brake (tighter turns)'],
  ['evadeL', 'Evade left'], ['evadeR', 'Evade right'], ['target', 'Next target'], ['pause', 'Pause'],
];
export const DEFAULT_KEYS = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  fire: ['Space', 'KeyJ'], torpedo: ['KeyF', 'KeyK'], boost: ['ShiftLeft', 'ShiftRight'], brake: ['KeyC', 'KeyX'],
  evadeL: ['KeyQ'], evadeR: ['KeyE'], target: ['KeyT', 'Tab'], pause: ['Escape', 'KeyP'],
};
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));

export function shapeStick(x, y, dz = T.stickDeadzone, curve = T.stickCurve) {
  const m = Math.hypot(x, y);
  if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** curve / m;
  return [x * k, y * k];
}

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false;
    this.held = new Map(); this.order = 0; this.edge = {};
    this.kx = 0; this.ky = 0;
    this.touch = { x: 0, y: 0, held: new Set() };
    this.mouse = null; this.mouseOn = false; this.mouseFire = false; this.travel = 0;
    this.padPrev = []; this.latch = false;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.state = { x: 0, y: 0, fire: false, torpedo: false, boost: false, brake: false, evade: 0, cycle: false, touch: false };
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      if (this.mouse) this.travel += Math.hypot(e.clientX - this.mouse[0], e.clientY - this.mouse[1]);
      this.mouse = [e.clientX, e.clientY];
      if (this.enabled && this.opts.mouse && !this.mouseOn && this.travel > 60) { this.mouseOn = true; this.setDevice('mouse'); }
    });
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') { this.setDevice('touch'); return; }
      if (e.pointerType !== 'mouse' || !this.enabled) return;
      this.mouse = [e.clientX, e.clientY];
      if (this.opts.mouse) { this.mouseOn = true; this.setDevice('mouse'); }
      if (e.button === 0) { this.mouseFire = true; this.edge.tap = true; }
      if (e.button === 2) this.edge.torpedo = true;
      if (e.button === 1) { e.preventDefault(); this.edge.cycle = true; }
    });
    addEventListener('pointerup', e => { if (e.pointerType === 'mouse' && e.button === 0) this.mouseFire = false; });
  }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }

  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    const a = this.actionFor(e.code); if (!a) return;
    if (!this.enabled) { if (!down) this.held.delete(a); return; }
    if (e.target instanceof Element && e.target.closest('dialog,input,select,textarea')) return;
    e.preventDefault();
    if (!down) { this.held.delete(a); return; }
    if (e.repeat) return;
    if (['left', 'right', 'up', 'down'].includes(a)) { this.mouseOn = false; this.travel = 0; this.setDevice('keys'); }
    this.press(a);
  }
  press(a) {
    this.onAny?.();
    if (a === 'pause') { this.onPause?.(); return; }
    this.held.set(a, ++this.order);
    if (a === 'fire') this.edge.tap = true;
    if (a === 'torpedo') this.edge.torpedo = true;
    if (a === 'evadeL') this.edge.evade = -1;
    if (a === 'evadeR') this.edge.evade = 1;
    if (a === 'evade') this.edge.evade = this.state.x < -0.1 ? -1 : 1;
    if (a === 'target') this.edge.cycle = true;
    if (a === 'boost' && this.opts.toggleBoost) this.latch = !this.latch;
  }
  clear() {
    this.held.clear(); this.touch.held.clear(); this.touch.x = this.touch.y = 0; this.kx = this.ky = 0;
    this.mouseFire = false; this.latch = false; this.edge = {}; this.mouseOn = false; this.travel = 0;
    this.resetTouch?.();
  }
  axis(n, p) { const a = this.held.get(n) || 0, b = this.held.get(p) || 0; return a === b ? 0 : b > a ? 1 : -1; }

  pollPad() {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) return (this.pad = null);
    const b = i => !!gp.buttons[i]?.pressed;
    const [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0, 0.15);
    const map = { 0: 'boost', 7: 'fire', 5: 'torpedo', 2: 'torpedo', 1: 'evade', 3: 'target', 9: 'pause', 14: 'evadeL', 15: 'evadeR' };
    for (const i in map) {
      const on = b(+i);
      if (on && !this.padPrev[i]) { this.setDevice('pad'); if (this.enabled) { this.press(map[i]); this.held.delete(map[i]); } else this.onPadMenu?.(+i); }
      this.padPrev[i] = on;
    }
    if (x || y) { this.setDevice('pad'); this.mouseOn = false; }
    return (this.pad = { x, y: -y, fire: b(7), boost: b(0), brake: b(6) || b(4) });
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try {
      if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {});
      else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s));
    } catch { /* optional */ }
  }

  // Once per simulation step.
  read(dt) {
    const s = this.state, pad = this.pad, th = this.touch.held;
    const tx = this.axis('left', 'right'), ty = this.axis('down', 'up'), r = T.keyRampPerS * dt;
    const ramp = (v, t) => (t === 0 || Math.sign(t) === -Math.sign(v) ? v + Math.max(-r * 1.6, Math.min(r * 1.6, t - v)) : v + Math.max(-r, Math.min(r, t - v)));
    this.kx = ramp(this.kx, tx); this.ky = ramp(this.ky, ty);
    let x = this.kx, y = this.ky;
    if (this.mouseOn && this.mouse && this.opts.mouse) {
      const R = Math.min(innerWidth, innerHeight) * T.mouseRangeFrac / (this.opts.sens || 1);
      [x, y] = shapeStick((this.mouse[0] - innerWidth / 2) / R, (innerHeight / 2 - this.mouse[1]) / R, T.mouseDeadzone * 2, T.mouseCurve);
    }
    if (this.touch.x || this.touch.y) { x = this.touch.x; y = this.touch.y; }
    if (pad && (pad.x || pad.y)) { x = pad.x; y = pad.y; }
    s.x = x; s.y = this.opts.invert ? -y : y;
    s.fire = this.held.has('fire') || th.has('fire') || this.mouseFire || !!pad?.fire || !!this.edge.tap;
    const bh = this.held.has('boost') || th.has('boost') || !!pad?.boost;
    s.boost = this.opts.toggleBoost ? this.latch : bh;
    s.brake = this.held.has('brake') || th.has('brake') || !!pad?.brake;
    s.torpedo = !!this.edge.torpedo; s.evade = this.edge.evade || 0; s.cycle = !!this.edge.cycle;
    s.touch = this.device === 'touch';
    this.edge = {};
    return s;
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild;
    let id = null, cx = 0, cy = 0; const R = T.touchStickPx;
    const place = () => { stick.style.transform = `translate(${cx - stick.offsetLeft - stick.offsetWidth / 2}px,${cy - stick.offsetTop - stick.offsetHeight / 2}px)`; };
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
      if (d > R) { cx += dx * (1 - R / d); cy += dy * (1 - R / d); dx = e.clientX - cx; dy = e.clientY - cy; place(); }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.08, 1.3);
    };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return;
      e.preventDefault(); this.setDevice('touch'); this.onAny?.();
      id = e.pointerId; cx = e.clientX; cy = e.clientY;
      try { zone.setPointerCapture(id); } catch { /* synthetic */ }
      stick.classList.add('on'); place(); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
    const resets = [reset];
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null;
      const off = () => { pid = null; this.touch.held.delete(a); btn.setAttribute('aria-pressed', 'false'); };
      resets.push(off);
      btn.addEventListener('pointerdown', e => {
        e.preventDefault(); if (!this.enabled) return;
        this.setDevice('touch'); pid = e.pointerId;
        try { btn.setPointerCapture(pid); } catch { /* synthetic */ }
        btn.setAttribute('aria-pressed', 'true'); this.touch.held.add(a);
        this.press(a); this.held.delete(a);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) { this.press(a); this.held.delete(a); } });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
