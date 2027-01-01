// Keyboard, mouse, touch and gamepad, folded into actions.
import { T } from './tuning.js';

export const BINDINGS = {
  fwd: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  turnL: ['KeyQ'], turnR: ['KeyE'],
  tiltUp: ['KeyR', 'PageUp'], tiltDown: ['KeyF', 'PageDown'],
  in: ['KeyC', 'Equal', 'NumpadAdd'], out: ['Space', 'Minus', 'NumpadSubtract'],
  boost: ['ShiftLeft', 'ShiftRight'],
};
export const BIND_NAMES = { fwd: 'Forward / up', back: 'Back / down', left: 'Left', right: 'Right', turnL: 'Turn left', turnR: 'Turn right', tiltUp: 'Tilt up', tiltDown: 'Tilt down', in: 'Descend / steady', out: 'Climb', boost: 'Boost' };
const RESERVED = ['Escape', 'Enter', 'Tab', 'KeyG', 'KeyH', 'KeyO', 'KeyL', 'KeyT', 'KeyM', 'KeyP', 'KeyB', 'KeyN', 'KeyK', 'KeyV', 'KeyJ'];
const codeMap = new Map();
export const bindable = (code) => typeof code === 'string' && /^(Key[A-Z]|Digit\d|Arrow\w+|Shift(Left|Right)|Space|Comma|Period|Slash|Semicolon|Quote|Bracket(Left|Right)|Minus|Equal|Numpad\w+|Page(Up|Down))$/.test(code) && !RESERVED.includes(code);
// `custom` maps an action to the key that replaces its first default.
export function bindings(custom = {}) {
  const out = {}, mine = (a) => (bindable(custom?.[a]) ? custom[a] : null);
  const taken = new Set(Object.keys(BINDINGS).map(mine).filter(Boolean));
  for (const [a, codes] of Object.entries(BINDINGS)) out[a] = mine(a) ? [mine(a), ...codes.slice(1).filter((c) => !taken.has(c))] : codes.filter((c) => !taken.has(c));
  return out;
}
export function rebind(custom, action, code) {
  const now = bindings(custom), next = { ...custom };
  for (const a in now) if (a !== action && now[a][0] === code) { if (now[action][0]) next[a] = now[action][0]; else return custom; }
  next[action] = code;
  return next;
}
export function setBindings(custom) {
  codeMap.clear();
  for (const [a, codes] of Object.entries(bindings(custom))) for (const c of codes) codeMap.set(c, a);
}
setBindings({});
export const keyName = (c) => (c ? c.replace(/^(Key|Digit|Arrow)/, '').replace(/^Shift/, 'Shift ') : 'None');

export function shapeStick(x, y, dead = T.stickDeadRatio, power = T.stickPower) {
  const m = Math.hypot(x, y);
  if (m < dead) return [0, 0];
  const k = Math.pow(Math.min(1, (m - dead) / (1 - dead)), power) / m;
  return [x * k, y * k];
}

export class Input {
  constructor(el, h) {
    this.el = el; this.h = h;
    this.down = new Map(); // action -> order pressed
    this.order = 0;
    this.held = new Set(); // virtual buttons
    this.stick = [0, 0];
    this.ptrs = new Map();
    this.mode = null;
    this.enabled = true;
    this.lastTap = { t: -1e9, x: 0, y: 0 };
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
    this.invertY = false;

    addEventListener('keydown', (e) => this.key(e, true));
    addEventListener('keyup', (e) => this.key(e, false));
    addEventListener('blur', () => this.clear());
    el.addEventListener('pointerdown', (e) => this.pdown(e));
    el.addEventListener('pointermove', (e) => this.pmove(e));
    el.addEventListener('pointerup', (e) => this.pup(e, false));
    el.addEventListener('pointercancel', (e) => this.pup(e, true));
    el.addEventListener('lostpointercapture', (e) => this.pup(e, true));
    el.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  setDevice(d) { if (d !== this.device) { this.device = d; this.h.device?.(d); } }
  clear() { this.down.clear(); this.held.clear(); this.latched = false; this.stick = [0, 0]; if (this.ptrs.size) { this.ptrs.clear(); this.endGesture(); } this.h.cleared?.(); }

  key(e, on) {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) { if (!on) this.down.delete(codeMap.get(e.code)); return; }
    const a = codeMap.get(e.code);
    if (!on) { if (a) this.down.delete(a); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!this.enabled) return;
    this.setDevice('keys');
    const onButton = t && (t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'SUMMARY');
    if (onButton && (e.code === 'Space' || e.code === 'Enter')) return;
    if (a) { e.preventDefault(); if (!this.down.has(a)) { this.down.set(a, ++this.order); if (a === 'boost') this.latched = !this.latched; this.h.press?.(a); } return; }
    if (!e.repeat && this.h.action?.(e.code, e)) e.preventDefault();
  }
  // While a menu is up, only the pad's menu buttons are watched.
  pollPad() {
    for (const p of navigator.getGamepads ? navigator.getGamepads() : []) {
      if (!p || !p.connected || p.mapping !== 'standard') continue;
      for (const i of [9, 1]) { const k = 'pad' + i, on = (p.buttons[i]?.value || 0) > 0.5; if (on && !this[k]) { this[k] = on; this.setDevice('pad'); this.h.action?.('Escape'); return; } this[k] = on; }
      this.pad3 = (p.buttons[3]?.value || 0) > 0.5; this.pad2 = (p.buttons[2]?.value || 0) > 0.5;
    }
  }
  isDown(a) { return this.down.has(a) || this.held.has(a); }
  axis(neg, pos) {
    const n = this.isDown(neg), p = this.isDown(pos);
    if (n && p) return (this.down.get(pos) || 0) > (this.down.get(neg) || 0) ? 1 : -1; // newest wins
    return (p ? 1 : 0) - (n ? 1 : 0);
  }
  poll() {
    let x = this.axis('left', 'right'), y = this.axis('back', 'fwd');
    let turn = this.axis('turnL', 'turnR'), pitch = this.axis('tiltDown', 'tiltUp'), zoom = this.axis('in', 'out');
    let boost = this.toggleBoost ? !!this.latched : this.isDown('boost'), brake = false;
    if (this.stick[0] || this.stick[1]) { x = this.stick[0]; y = this.stick[1]; }
    if (this.vdrag) { x = this.vdrag[0]; y = this.vdrag[1]; }
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected || p.mapping !== 'standard') continue;
      const [lx, ly] = shapeStick(p.axes[0], -p.axes[1]), [rx, ry] = shapeStick(p.axes[2], -p.axes[3]);
      const b = (i) => p.buttons[i]?.value || 0;
      if (lx || ly || rx || ry || b(7) || b(6) || b(0)) this.setDevice('pad');
      if (lx || ly) { x = lx; y = ly; }
      if (rx || ry) { turn = rx; pitch = ry; }
      const z = b(6) - b(7); if (Math.abs(z) > 0.05) zoom = z;
      if (b(0) > 0.5 || b(7) > 0.5 && this.flightMode) boost = true;
      if (b(1) > 0.5 || b(6) > 0.5) brake = true;
      this.pad1 = b(1) > 0.5;
      const edge = (i, code) => { const k = 'pad' + i, on = b(i) > 0.5, hit = on && !this[k]; this[k] = on; if (hit) { this.setDevice('pad'); this.h.action?.(code); } };
      edge(9, 'Escape'); edge(3, 'KeyG'); edge(2, 'KeyP');
      break;
    }
    if (this.isDown('brake')) brake = true;
    if (this.flightMode && this.isDown('out')) boost = true;
    if (this.flightMode && this.isDown('in')) brake = true;
    return { x, y: this.invertY && this.flightMode ? -y : y, turn, pitch, zoom, boost, brake };
  }

  ndc(e) { const r = this.el.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2]; }

  wheel(e) {
    e.preventDefault();
    if (!this.enabled) return;
    let d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
    // ctrlKey marks a trackpad pinch, whose deltas are much smaller
    const notches = e.ctrlKey ? d / 12 : d / 100;
    this.h.wheel?.(Math.max(-3, Math.min(3, notches)) * T.wheelZoomPerNotch, ...this.ndc(e));
  }
  pdown(e) {
    if (!this.enabled) return;
    this.setDevice(e.pointerType === 'mouse' ? 'mouse' : 'touch');
    try { this.el.setPointerCapture(e.pointerId); } catch {}
    this.el.focus?.({ preventScroll: true });
    const p = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, t: e.timeStamp, moved: false, btn: e.button };
    this.ptrs.set(e.pointerId, p);
    if (this.flightMode) { if (this.ptrs.size === 1) { this.mode = 'steer'; this.vdrag = [0, 0]; this.h.steerStart?.(p.x, p.y); } return; }
    if (this.ptrs.size === 1) {
      this.mode = e.button === 2 || e.button === 1 || e.shiftKey || e.ctrlKey ? 'look' : 'pan';
    } else if (this.ptrs.size === 2) {
      this.endGesture();
      this.mode = 'pinch'; this.pinch = this.measure(); this.pinchKind = null; this.pinch0 = { ...this.pinch };
      for (const q of this.ptrs.values()) q.moved = true;
    }
  }
  measure() {
    const [a, b] = [...this.ptrs.values()];
    return { d: Math.hypot(b.x - a.x, b.y - a.y) || 1, ang: Math.atan2(b.y - a.y, b.x - a.x), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }
  pmove(e) {
    const p = this.ptrs.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse' && this.enabled) this.h.hover?.(...this.ndc(e)); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y, dt = (e.timeStamp - p.t) / 1000;
    p.x = e.clientX; p.y = e.clientY;
    if (this.mode === 'steer') {
      const R = T.stickRadiusPx * 1.3;
      let ox = p.x - p.x0, oy = p.y - p.y0; const m = Math.hypot(ox, oy);
      if (m > R) { p.x0 = p.x - (ox / m) * R; p.y0 = p.y - (oy / m) * R; ox *= R / m; oy *= R / m; } // drag the origin along
      this.vdrag = shapeStick(ox / R, -oy / R, 0.08, 1.3);
      this.h.steerMove?.(p.x0, p.y0, p.x, p.y);
      return;
    }
    if (this.mode === 'pinch' && this.ptrs.size >= 2) {
      const m = this.measure(), o = this.pinch, o0 = this.pinch0;
      let da = m.ang - o.ang; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (!this.pinchKind) {
        const zd = Math.abs(Math.log(m.d / o0.d)), mv = Math.abs(m.cy - o0.cy), ra = Math.abs(Math.atan2(Math.sin(m.ang - o0.ang), Math.cos(m.ang - o0.ang)));
        const flat = Math.abs(Math.sin(o0.ang)) < 0.6;
        if (zd > 0.06 || ra > 0.12) this.pinchKind = 'zoom';
        else if (mv > 14) this.pinchKind = flat ? 'tilt' : 'zoom';
        if (!this.pinchKind) return;
      }
      if (this.pinchKind === 'tilt') this.h.look?.((m.cx - o.cx) * 0.5, m.cy - o.cy);
      else {
        const [sx, sy] = this.ndc({ clientX: m.cx, clientY: m.cy });
        this.h.wheel?.(-Math.log(m.d / o.d) * T.pinchZoomGain, sx, sy, true);
        this.h.twist?.(-da);
      }
      this.pinch = m;
      return;
    }
    if (!p.moved) {
      if (Math.hypot(p.x - p.x0, p.y - p.y0) < (e.pointerType === 'mouse' ? 3 : T.tapSlopPx)) return;
      p.moved = true;
      if (this.mode === 'pan') this.h.grab?.(...this.ndc({ clientX: p.x0, clientY: p.y0 }));
    }
    p.t = e.timeStamp; this.lastMove = e.timeStamp;
    if (this.mode === 'pan') this.h.drag?.(...this.ndc(e), dt);
    else if (this.mode === 'look') this.h.look?.(dx, dy);
  }
  pup(e, cancelled) {
    const p = this.ptrs.get(e.pointerId); if (!p) return;
    this.ptrs.delete(e.pointerId);
    if (this.mode === 'steer') { if (!this.ptrs.size) this.endGesture(); return; }
    if (this.mode === 'pinch') {
      if (this.ptrs.size < 2) { this.mode = null; this.h.release?.(1); }
      return;
    }
    if (this.mode === 'pan' && p.moved) this.h.release?.(cancelled ? 1 : (e.timeStamp - (this.lastMove || 0)) / 1000);
    if (!cancelled && !p.moved && p.btn === 0 && e.timeStamp - p.t0 < 500) {
      const L = this.lastTap, [sx, sy] = this.ndc(e);
      if (e.timeStamp - L.t < T.doubleTapMs && Math.hypot(p.x - L.x, p.y - L.y) < 40) { L.t = -1e9; this.h.dbl?.(sx, sy); }
      else { this.lastTap = { t: e.timeStamp, x: p.x, y: p.y }; this.h.tap?.(sx, sy); }
    }
    this.mode = null;
  }
  endGesture() {
    if (this.mode === 'pan') this.h.release?.(1);
    if (this.mode === 'steer') { this.vdrag = null; this.h.steerEnd?.(); }
    this.mode = null;
  }

  // On-screen stick and hold buttons.
  bindStick(zone, knob) {
    let id = null, cx = 0, cy = 0;
    const set = (e) => {
      let x = (e.clientX - cx) / T.stickRadiusPx, y = (e.clientY - cy) / T.stickRadiusPx; const m = Math.hypot(x, y);
      if (m > 1) { x /= m; y /= m; }
      knob.style.transform = `translate(${x * T.stickRadiusPx * 0.7}px, ${y * T.stickRadiusPx * 0.7}px)`;
      this.stick = shapeStick(x, -y);
    };
    const end = (e) => { if (e.pointerId !== id) return; id = null; this.stick = [0, 0]; knob.style.transform = ''; zone.classList.remove('on'); };
    zone.addEventListener('pointerdown', (e) => {
      if (id !== null) return; id = e.pointerId; this.setDevice('touch');
      try { zone.setPointerCapture(id); } catch {}
      const r = zone.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      zone.classList.add('on'); set(e); e.preventDefault();
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, end);
  }
  bindHold(btn, action) {
    let id = null;
    const end = (e) => { if (e.pointerId !== id) return; id = null; this.held.delete(action); btn.classList.remove('on'); };
    btn.addEventListener('pointerdown', (e) => {
      if (id !== null) return; id = e.pointerId;
      try { btn.setPointerCapture(id); } catch {}
      this.held.add(action); if (action === 'boost') this.latched = !this.latched; btn.classList.add('on'); this.h.press?.(action); e.preventDefault();
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, end);
    // keyboard activation of the same button gives a short pulse
    btn.addEventListener('click', (e) => { if (e.detail === 0) { this.held.add(action); setTimeout(() => this.held.delete(action), 350); } });
  }
}
