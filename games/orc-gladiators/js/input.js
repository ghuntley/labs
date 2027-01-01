// Keyboard, mouse, touch and gamepad, turned into actions.
import { T } from './tuning.js';

export const BINDS = [
  ['fwd', 'Move forward', 'KeyW', 'ArrowUp'], ['back', 'Move back', 'KeyS', 'ArrowDown'], ['left', 'Strafe left', 'KeyA'], ['right', 'Strafe right', 'KeyD'],
  ['turnL', 'Turn left', 'ArrowLeft'], ['turnR', 'Turn right', 'ArrowRight'], ['jump', 'Jump', 'Space'], ['tab', 'Next target', 'Tab'],
  ['a0', 'Ability 1', 'Digit1'], ['a1', 'Ability 2', 'Digit2'], ['a2', 'Ability 3', 'Digit3'], ['a3', 'Ability 4', 'Digit4'], ['a4', 'Ability 5', 'Digit5'], ['a5', 'Ability 6', 'Digit6'],
  ['a6', 'Chain Lash (interrupt)', 'KeyQ'], ['a7', 'Evade', 'ShiftLeft', 'ShiftRight'], ['a8', 'Draught', 'KeyE'], ['a9', 'War scroll', 'KeyR'],
  ['use', 'Ready up / trade', 'KeyF', 'Enter'], ['shop', 'Quartermaster', 'KeyB'], ['talents', 'Talents', 'KeyN'], ['autorun', 'Auto-run', 'KeyT'], ['emote', 'Cheer', 'KeyG'],
  ['p1', 'Target self', 'F1'], ['p2', 'Target ally 1', 'F2'], ['p3', 'Target ally 2', 'F3'], ['p4', 'Target ally 3', 'F4'], ['p5', 'Target ally 4', 'F5'],
];
export const defaultKeys = () => Object.fromEntries(BINDS.map(b => [b[0], b[2]]));
const ALT = Object.fromEntries(BINDS.filter(b => b[3]).map(b => [b[3], b[0]]));
export function keyName(c) {
  if (!c) return '—';
  return c.replace(/^Key|^Digit/, '').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'RShift').replace('ControlLeft', 'Ctrl').replace('AltLeft', 'Alt').replace('Arrow', '').replace('Numpad', 'Num').replace('Backquote', '`').replace('Minus', '-').replace('Equal', '=');
}
export const PAD = { a0: 'X', a1: 'Y', a2: 'B', a3: 'LT+X', a4: 'LT+Y', a5: 'LT+B', a6: 'RB', a7: 'RT', a8: '↓', a9: '↑', jump: 'A', tab: 'LB', use: '→', shop: '←', talents: 'Back', emote: 'L3' };

export function shapeStick(x, y) {
  const m = Math.hypot(x, y);
  if (m < T.stickDeadZone) return [0, 0];
  const k = Math.min(1, (m - T.stickDeadZone) / (1 - T.stickDeadZone)) ** T.stickCurve;
  return [x / m * k, y / m * k];
}

export class Input {
  constructor(surface, prefs) {
    this.surface = surface; this.prefs = prefs; this.enabled = false;
    this.down = new Map(); this.order = 0; this.mouse = { l: false, r: false, drag: false, x: 0, y: 0, sx: 0, sy: 0 };
    this.look = { x: 0, y: 0, zoom: 1 }; this.stick = { id: null, x: 0, y: 0 }; this.touches = new Map(); this.autorun = false;
    this.pad = { x: 0, y: 0, prev: [] }; this.held = new Set();
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.rebind();
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    surface.addEventListener('pointerdown', e => this.pdown(e));
    addEventListener('pointermove', e => this.pmove(e));
    addEventListener('pointerup', e => this.pup(e));
    addEventListener('pointercancel', e => this.pup(e, true));
    surface.addEventListener('mousedown', e => { if (this.enabled) e.preventDefault(); });
    surface.addEventListener('contextmenu', e => e.preventDefault());
    surface.addEventListener('wheel', e => { if (!this.enabled) return; e.preventDefault(); this.look.zoom *= Math.exp(Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 100 + 0.3) * 0.12); }, { passive: false });
  }
  rebind() { this.map = new Map(); for (const [c, a] of Object.entries(ALT)) this.map.set(c, a); for (const [a, c] of Object.entries(this.prefs.keys)) if (c) this.map.set(c, a); }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  clear() { this.down.clear(); this.held.clear(); Object.assign(this.mouse, { l: false, r: false, drag: false }); this.stick.id = null; this.stick.x = this.stick.y = 0; this.touches.clear(); this.autorun = false; this.look.x = this.look.y = 0; this.look.zoom = 1; this.drawStick?.(); }

  key(e, down) {
    if (this.capture && down) { e.preventDefault(); e.stopPropagation(); const f = this.capture; this.capture = null; f(e.code); return; }
    const t = e.target;
    if (t instanceof HTMLInputElement && t.type !== 'range' && t.type !== 'checkbox' || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return;
    if (document.querySelector('dialog[open]')) return;
    const a = e.code === 'Escape' ? 'esc' : this.map.get(e.code);
    if (!down) { this.down.delete(e.code); if (a) this.held.delete(a); return; }
    if (!a) return;
    if (!this.enabled) { if (!e.repeat) this.onMenuKey?.(a, e); return; }
    // let a focused HUD button keep Enter only when reached by keyboard navigation
    e.preventDefault();
    this.setDevice('keys');
    if (e.repeat) return;
    this.down.set(e.code, { a, n: ++this.order });
    this.press(a);
  }
  press(a) {
    if (a === 'autorun') { this.autorun = !this.autorun; return; }
    if (a === 'fwd' || a === 'back') this.autorun = false;
    if (/^a\d$/.test(a)) this.held.add(a);
    this.onAction?.(a);
  }
  axis(pos, neg) {
    let p = 0, n = 0;
    for (const d of this.down.values()) { if (d.a === pos) p = Math.max(p, d.n); if (d.a === neg) n = Math.max(n, d.n); }
    return p > n ? 1 : n > p ? -1 : 0;
  }

  pdown(e) {
    if (!this.enabled) return;
    if (e.pointerType === 'touch') {
      this.setDevice('touch');
      const left = e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.3;
      if (left && this.stick.id === null) { Object.assign(this.stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0, moved: false, t: performance.now() }); this.drawStick?.(); }
      else this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, drag: false });
      try { this.surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      return;
    }
    this.setDevice('keys');
    const m = this.mouse;
    if (!m.l && !m.r) Object.assign(m, { drag: false, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY });
    if (e.button === 0) m.l = true; else if (e.button === 2) m.r = true; else if (e.button === 1) this.autorun = !this.autorun;
    else if (e.button > 2) this.press(e.button === 3 ? 'a6' : 'a7');
    if (m.l && m.r) { m.drag = true; this.autorun = false; }
    try { this.surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    document.activeElement?.blur?.();
  }
  pmove(e) {
    if (!this.enabled) return;
    const sens = this.prefs.sens, inv = this.prefs.invert ? -1 : 1;
    if (e.pointerType === 'touch') {
      if (e.pointerId === this.stick.id) {
        const R = 56; let dx = e.clientX - this.stick.ox, dy = e.clientY - this.stick.oy; const d = Math.hypot(dx, dy);
        if (d > 10) this.stick.moved = true;
        if (d > R) { dx *= R / d; dy *= R / d; }
        [this.stick.x, this.stick.y] = shapeStick(dx / R, dy / R); this.stick.kx = dx; this.stick.ky = dy; this.drawStick?.();
        return;
      }
      const t = this.touches.get(e.pointerId); if (!t) return;
      if (!t.drag && Math.hypot(e.clientX - t.sx, e.clientY - t.sy) > 10) t.drag = true;
      if (this.touches.size === 2) {
        const o = [...this.touches.values()].find(q => q !== t), before = Math.hypot(o.x - t.x, o.y - t.y), after = Math.hypot(o.x - e.clientX, o.y - e.clientY);
        if (before > 10 && after > 10) this.look.zoom *= before / after; t.drag = o.drag = true;
      } else if (t.drag) { this.look.x += (e.clientX - t.x) * T.touchRadPerPx * sens; this.look.y += (e.clientY - t.y) * T.touchRadPerPx * sens * inv; }
      t.x = e.clientX; t.y = e.clientY; return;
    }
    const m = this.mouse;
    // chorded buttons arrive as pointermove
    if ((m.l || m.r) && e.pointerType === 'mouse') { const l = !!(e.buttons & 1), r = !!(e.buttons & 2); if ((l || r) && (l !== m.l || r !== m.r)) { m.l = l; m.r = r; if (l && r) { m.drag = true; this.autorun = false; } } }
    if (!m.l && !m.r) { this.hover = { x: e.clientX, y: e.clientY }; return; }
    if (!m.drag && Math.hypot(e.clientX - m.sx, e.clientY - m.sy) > T.clickSlopPx) m.drag = true;
    if (m.drag) { this.look.x += (e.clientX - m.x) * T.mouseRadPerPx * sens; this.look.y += (e.clientY - m.y) * T.mouseRadPerPx * sens * inv; m.x = e.clientX; m.y = e.clientY; }
  }
  pup(e, cancel = false) {
    if (e.pointerType === 'touch') {
      if (e.pointerId === this.stick.id) {
        const s = this.stick; s.id = null; s.x = s.y = 0; s.kx = s.ky = 0; this.drawStick?.();
        if (!cancel && !s.moved && this.enabled) this.onClick?.(e.clientX, e.clientY, 'tap');
        return;
      }
      const t = this.touches.get(e.pointerId); if (!t) return;
      this.touches.delete(e.pointerId);
      if (!cancel && !t.drag && this.enabled) this.onClick?.(e.clientX, e.clientY, 'tap');
      return;
    }
    const m = this.mouse;
    if (!m.l && !m.r) return;
    if (!cancel && !m.drag && this.enabled) this.onClick?.(e.clientX, e.clientY, m.r ? 'right' : 'left');
    m.l = m.r = m.drag = false;
  }

  pollPad(dt) {
    const pads = navigator.getGamepads?.() || [];
    const p = [...pads].find(q => q && q.connected && q.mapping === 'standard');
    if (!p) { this.pad.x = this.pad.y = 0; return; }
    this.gamepad = p;
    const b = i => !!p.buttons[i]?.pressed, hit = i => b(i) && !this.pad.prev[i];
    const [x, y] = shapeStick(p.axes[0] || 0, p.axes[1] || 0), [rx, ry] = shapeStick(p.axes[2] || 0, p.axes[3] || 0);
    if (x || y || rx || ry || p.buttons.some(q => q.pressed)) this.setDevice('pad');
    if (this.enabled) {
      this.pad.x = x; this.pad.y = y;
      this.look.x += rx * 3 * dt * this.prefs.sens; this.look.y += ry * 1.8 * dt * (this.prefs.invert ? -1 : 1);
      const alt = b(6) ? 3 : 0;
      const M = { 0: 'jump', 2: 'a' + alt, 3: 'a' + (1 + alt), 1: 'a' + (2 + alt), 4: 'tab', 5: 'a6', 7: 'a7', 12: 'a9', 13: 'a8', 14: 'shop', 15: 'use', 8: 'talents', 9: 'pause', 10: 'emote' };
      for (const i in M) if (hit(+i)) this.press(M[i]);
    } else { this.pad.x = this.pad.y = 0; for (let i = 0; i < 16; i++) if (hit(i)) this.onPadMenu?.(i); }
    this.pad.prev = p.buttons.map(q => q.pressed);
  }
  rumble(k, ms) {
    if (!this.prefs.rumble) return;
    try {
      if (this.device === 'pad') this.gamepad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k })?.catch?.(() => {});
      else if (this.device === 'touch') navigator.vibrate?.(Math.min(ms, 60));
    } catch { /* unsupported */ }
  }

  read() {
    const m = this.mouse;
    let x = this.axis('right', 'left'), z = this.axis('fwd', 'back'), turn = this.axis('turnL', 'turnR'), free = false;
    if (m.l && m.r) z = 1;
    if (this.autorun && !z) z = 1;
    if (m.r && m.drag && turn) { x = -turn; turn = 0; }
    if (this.stick.x || this.stick.y) { x = this.stick.x; z = -this.stick.y; free = true; const k = Math.hypot(x, z); if (k > 0.5) { x /= k; z /= k; } }
    else if (this.pad.x || this.pad.y) { x = this.pad.x; z = -this.pad.y; free = true; const k = Math.hypot(x, z); if (k > 0.6) { x /= k; z /= k; } }
    return { x, z, turn, steer: m.r && m.drag, free, jump: false };
  }
  takeLook() { const l = { ...this.look }; this.look.x = this.look.y = 0; this.look.zoom = 1; return l; }
}
