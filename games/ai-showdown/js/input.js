// Keyboard, mouse, touch and gamepad, folded into one move vector plus actions.
import { T } from './tuning.js';

export const ACTIONS = { up: 'Up', down: 'Down', left: 'Left', right: 'Right', boost: 'Boost', post: 'Post' };
export const DEFAULT_KEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', boost: 'Space', post: 'KeyE' };
const ALT = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', ShiftLeft: 'boost', ShiftRight: 'boost', KeyK: 'boost', KeyJ: 'post', KeyF: 'post', Enter: 'post' };

export function keyLabel(code = '') {
  const map = { Space: 'SPACE', ShiftLeft: 'SHIFT', ShiftRight: 'RSHIFT', ControlLeft: 'CTRL', Enter: 'ENTER', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Tab: 'TAB' };
  return map[code] ?? code.replace(/^Key|^Digit/, '').replace('Numpad', 'NUM').slice(0, 6).toUpperCase();
}

export function shape(x, y, dz = T.stickDeadZone) {
  const m = Math.hypot(x, y);
  if (m < dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** T.stickCurve;
  // Keep a floor so small tilts still walk.
  const o = 0.25 + 0.75 * k;
  return [x / m * o, y / m * o];
}

export class Input {
  constructor({ keys, onPress, onKey, active, onTouch }) {
    Object.assign(this, { keys, onPress, onKey, active, onTouch });
    this.held = []; // movement actions, newest last
    this.stick = null; this.sx = this.sy = 0;
    this.padPrev = []; this.mouse = null;
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    this.bindTouch();
    const stage = document.getElementById('game');
    stage.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') { this.onTouch(); return; }
      if (!this.active()) return;
      this.mouse = { x: e.clientX, y: e.clientY };
      if (e.button === 2) this.onPress('boost');
      else if (e.button === 0) this.onPress('post', this.mouse);
    });
    stage.addEventListener('contextmenu', e => e.preventDefault());
  }
  actionFor(code) {
    for (const a in this.keys) if (this.keys[a] === code) return a;
    return ALT[code];
  }
  key(e, down) {
    if (e.composedPath?.().some(n => n.matches?.('input, textarea, select'))) { if (!down) this.held = []; return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const a = this.actionFor(e.code);
    if (!down) { this.held = this.held.filter(h => h !== a); return; }
    if (this.onKey(e, a)) { e.preventDefault(); return; }
    if (!a || !this.active()) return;
    e.preventDefault();
    if (a === 'boost' || a === 'post') { if (!e.repeat) this.onPress(a); return; }
    this.held = this.held.filter(h => h !== a); this.held.push(a);
  }
  clear() {
    this.held = []; this.stick = null; this.sx = this.sy = 0;
    const st = document.getElementById('stick');
    if (st) { st.classList.remove('on'); st.style.left = st.style.top = ''; document.getElementById('knob').style.transform = ''; }
    document.querySelectorAll('.tbtn.down').forEach(b => b.classList.remove('down'));
  }
  bindTouch() {
    const zone = document.getElementById('stickZone'), st = document.getElementById('stick'), knob = document.getElementById('knob');
    const R = 52;
    zone.addEventListener('pointerdown', e => {
      if (this.stick || !this.active()) return;
      e.preventDefault();
      try { zone.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      const r = zone.getBoundingClientRect();
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, r };
      st.style.left = e.clientX - r.left + 'px'; st.style.top = e.clientY - r.top + 'px';
      st.classList.add('on'); knob.style.transform = '';
    });
    zone.addEventListener('pointermove', e => {
      const s = this.stick;
      if (!s || s.id !== e.pointerId) return;
      let dx = e.clientX - s.x, dy = e.clientY - s.y;
      const d = Math.hypot(dx, dy);
      if (d > R * 1.5) { // drag the base along so reversing stays quick
        s.x += dx / d * (d - R * 1.5); s.y += dy / d * (d - R * 1.5);
        dx = e.clientX - s.x; dy = e.clientY - s.y;
        st.style.left = s.x - s.r.left + 'px'; st.style.top = s.y - s.r.top + 'px';
      }
      const l = Math.hypot(dx, dy), k = l > R ? R / l : 1;
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      [this.sx, this.sy] = shape(dx / R, dy / R, 0.12);
      const m = Math.hypot(this.sx, this.sy);
      if (m > 0) { const g = Math.min(1, m * 1.5) / m; this.sx *= g; this.sy *= g; }
    });
    const end = e => {
      if (!this.stick || this.stick.id !== e.pointerId) return;
      this.stick = null; this.sx = this.sy = 0;
      st.classList.remove('on'); st.style.left = st.style.top = ''; knob.style.transform = '';
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, end);
    for (const [id, act] of [['tBoost', 'boost'], ['tPost', 'post']]) {
      const b = document.getElementById(id);
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (!this.active()) return;
        try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
        b.classList.add('down');
        this.onPress(act);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => b.classList.remove('down'));
    }
  }
  poll() {
    const pads = navigator.getGamepads?.() ?? [];
    this.gx = this.gy = 0;
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const btn = i => !!p.buttons[i]?.pressed;
      let [x, y] = shape(p.axes[0] ?? 0, p.axes[1] ?? 0, 0.2);
      if (btn(14)) x = -1; if (btn(15)) x = 1; if (btn(12)) y = -1; if (btn(13)) y = 1;
      this.gx = x; this.gy = y;
      const now = [btn(0) || btn(7) || btn(5), btn(2) || btn(1) || btn(6) || btn(4), btn(9)];
      now.forEach((v, i) => {
        if (v && !this.padPrev[i]) {
          if (i === 2) this.onKey({ code: 'Escape', pad: true });
          else if (this.active()) this.onPress(i ? 'post' : 'boost');
          else if (i === 0) this.onKey({ code: 'Enter', pad: true });
        }
      });
      this.padPrev = now;
      break;
    }
  }
  // Screen-space vector. The newest of two opposite keys wins.
  vector() {
    if (this.stick) return [this.sx, this.sy];
    if (this.gx || this.gy) return [this.gx, this.gy];
    let x = 0, y = 0;
    for (const a of this.held) { if (a === 'left') x = -1; else if (a === 'right') x = 1; else if (a === 'up') y = -1; else y = 1; }
    const l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  }
}
