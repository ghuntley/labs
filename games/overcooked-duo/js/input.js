// Keyboard, gamepads and touch for one or two local chefs.
import { T } from '../core/tuning.js';

export const ACTIONS = { up: 'Up', down: 'Down', left: 'Left', right: 'Right', grab: 'Grab / drop', use: 'Chop / wash / throw', dash: 'Dash', swap: 'Switch chef', emote: 'Call out' };
export const KEYS1 = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', grab: 'Space', use: 'KeyE', dash: 'ShiftLeft', swap: 'KeyQ', emote: 'KeyF' };
export const KEYS2 = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', grab: 'Enter', use: 'ShiftRight', dash: 'Slash', emote: 'Period' };
// Extra keys when one person has the whole keyboard.
const SOLO_ALT = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyJ: 'grab', Enter: 'grab', KeyK: 'use', KeyC: 'use', KeyL: 'dash', ShiftRight: 'dash', Tab: 'swap', KeyR: 'swap', KeyG: 'emote' };
const DUO_ALT = [{}, { NumpadEnter: 'grab', Numpad0: 'grab', Numpad1: 'use', Numpad2: 'dash', Comma: 'dash' }];
const MOVE = new Set(['up', 'down', 'left', 'right']);

export function keyLabel(code = '') {
  const map = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', Enter: 'Enter', NumpadEnter: 'Enter', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Tab: 'Tab', Slash: '/', Period: '.', Comma: ',', Semicolon: ';', Quote: "'", Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=' };
  return map[code] ?? code.replace(/^Key|^Digit/, '').replace('Numpad', 'Num ').slice(0, 7);
}
export const PAD_LABEL = { grab: 'A', use: 'X', dash: 'B', swap: 'Y', emote: 'RB' };

export function shape(x, y, dz = T.stickDeadZone) {
  const m = Math.hypot(x, y);
  if (m < dz) return [0, 0];
  const k = 0.3 + 0.7 * Math.min(1, (m - dz) / (1 - dz)) ** T.stickCurve;
  return [x / m * k, y / m * k];
}

const slot = () => ({ held: [], sx: 0, sy: 0, gx: 0, gy: 0, stick: null, pad: [], using: new Set() });

export class Input {
  constructor(o) {
    Object.assign(this, o); // keys, onPress, onRelease, onKey, active, onDevice
    this.p = [slot(), slot()]; this.duo = false; this.device = 'keys';
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    document.querySelectorAll('[data-pad]').forEach(el => this.bindTouch(el, +el.dataset.pad));
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.setDevice('touch'); }, true);
  }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  lookup(code) {
    const k1 = this.keys[0];
    for (const a in k1) if (k1[a] === code) return [0, a];
    if (!this.duo) return SOLO_ALT[code] ? [0, SOLO_ALT[code]] : null;
    const k2 = this.keys[1];
    for (const a in k2) if (k2[a] === code) return [1, a];
    return DUO_ALT[1][code] ? [1, DUO_ALT[1][code]] : null;
  }
  key(e, down) {
    if (e.composedPath?.().some(n => n.matches?.('input, textarea, select'))) { if (!down) this.clear(); return; }
    const hit = this.lookup(e.code);
    if (!down) { if (hit) this.up(hit[0], hit[1], e.code); return; }
    if (e.metaKey || e.altKey || (e.ctrlKey && !e.code.startsWith('Control'))) return;
    if (this.onKey(e, hit?.[1])) { e.preventDefault(); return; }
    if (!hit || !this.active()) return;
    e.preventDefault();
    this.setDevice('keys');
    if (!e.repeat) this.down(hit[0], hit[1], e.code);
  }
  down(i, a, src) {
    const s = this.p[i];
    if (MOVE.has(a)) { s.held = s.held.filter(h => h !== a); s.held.push(a); return; }
    if (a === 'use') s.using.add(src);
    this.onPress(i, a);
  }
  up(i, a, src) {
    const s = this.p[i];
    if (MOVE.has(a)) { s.held = s.held.filter(h => h !== a); return; }
    if (a === 'use' && s.using.delete(src) && !s.using.size) this.onRelease(i, a);
  }
  clear() {
    for (const s of this.p) Object.assign(s, { held: [], sx: 0, sy: 0, stick: null, using: new Set() });
    document.querySelectorAll('.stick').forEach(st => { st.classList.remove('on'); st.style.left = st.style.top = ''; st.firstElementChild.style.transform = ''; });
    document.querySelectorAll('.tbtn.down').forEach(b => b.classList.remove('down'));
  }
  bindTouch(el, i) {
    const zone = el.querySelector('.zone'), st = el.querySelector('.stick'), knob = st.firstElementChild, R = 50;
    const place = s => { st.style.left = s.x - s.r.left + 'px'; st.style.top = s.y - s.r.top + 'px'; };
    zone.addEventListener('pointerdown', e => {
      const s = this.p[i];
      if (s.stick || !this.active()) return;
      e.preventDefault();
      try { zone.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      s.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, r: zone.getBoundingClientRect() };
      place(s.stick); st.classList.add('on'); knob.style.transform = '';
    });
    zone.addEventListener('pointermove', e => {
      const s = this.p[i], k = s.stick;
      if (!k || k.id !== e.pointerId) return;
      let dx = e.clientX - k.x, dy = e.clientY - k.y; const d = Math.hypot(dx, dy);
      if (d > R * 1.4) { k.x += dx / d * (d - R * 1.4); k.y += dy / d * (d - R * 1.4); dx = e.clientX - k.x; dy = e.clientY - k.y; place(k); }
      const l = Math.hypot(dx, dy), f = l > R ? R / l : 1;
      knob.style.transform = `translate(${dx * f}px, ${dy * f}px)`;
      [s.sx, s.sy] = shape(dx / R, dy / R, 0.12);
      const m = Math.hypot(s.sx, s.sy); if (m > 0) { const g = Math.min(1, m * 1.6) / m; s.sx *= g; s.sy *= g; }
    });
    const end = e => {
      const s = this.p[i];
      if (!s.stick || s.stick.id !== e.pointerId) return;
      s.stick = null; s.sx = s.sy = 0; st.classList.remove('on'); st.style.left = st.style.top = ''; knob.style.transform = '';
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, end);
    for (const b of el.querySelectorAll('[data-act]')) {
      const a = b.dataset.act; let id = null;
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (!this.active()) return;
        id = e.pointerId;
        try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
        b.classList.add('down'); this.down(i, a, 't' + i);
      });
      const rel = e => { if (id !== e.pointerId) return; id = null; b.classList.remove('down'); this.up(i, a, 't' + i); };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, rel);
    }
  }
  poll() {
    const pads = [...(navigator.getGamepads?.() ?? [])].filter(p => p && p.connected);
    this.p.forEach(s => { s.gx = s.gy = 0; });
    pads.slice(0, 2).forEach((p, n) => {
      // With one pad in local co-op, the pad is player two and the keyboard player one.
      const i = this.duo ? (pads.length === 1 ? 1 : n) : 0;
      if (!this.duo && n > 0) return;
      const s = this.p[i], btn = j => !!p.buttons[j]?.pressed;
      let [x, y] = shape(p.axes[0] ?? 0, p.axes[1] ?? 0);
      if (btn(14)) x = -1; if (btn(15)) x = 1; if (btn(12)) y = -1; if (btn(13)) y = 1;
      s.gx = x; s.gy = y;
      const now = { grab: btn(0), use: btn(2) || btn(7), dash: btn(1) || btn(6), swap: btn(3) || btn(4), emote: btn(5), start: btn(9), up: y < -0.6, down: y > 0.6, left: x < -0.6, right: x > 0.6 };
      const prev = s.pad;
      for (const a in now) {
        if (now[a] === !!prev[a]) continue;
        if (now[a]) this.setDevice('pad');
        if (a === 'start') { if (now[a]) this.onKey({ code: 'Escape', pad: true }); continue; }
        if (this.active()) { if (!MOVE.has(a)) now[a] ? this.down(i, a, 'pad') : this.up(i, a, 'pad'); }
        else if (now[a]) this.onKey({ code: { grab: 'Enter', dash: 'Escape', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }[a] ?? '', pad: true, nav: true });
      }
      s.pad = now;
    });
  }
  // Screen-space vector; the newest of two opposite keys wins.
  vector(i) {
    const s = this.p[i];
    if (s.stick) return [s.sx, s.sy];
    if (s.gx || s.gy) return [s.gx, s.gy];
    let x = 0, y = 0;
    for (const a of s.held) { if (a === 'left') x = -1; else if (a === 'right') x = 1; else if (a === 'up') y = -1; else y = 1; }
    const l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  }
}
