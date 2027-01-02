// Keyboard, mouse, touch and gamepad folded into one input record.
import { T } from '../core/tuning.js';

export const DEFAULT_KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], act: ['KeyE', 'Space', 'Enter'], echo: ['KeyQ', 'KeyF', 'Tab'], run: ['ShiftLeft', 'ShiftRight'], lookL: ['KeyZ'], lookR: ['KeyC'], name: ['KeyN'], signal: ['KeyG'], pause: ['Escape', 'KeyP'] };
export const ACTIONS = [['up', 'Forward'], ['down', 'Back'], ['left', 'Left'], ['right', 'Right'], ['act', 'Use / next line'], ['echo', 'Echo sight'], ['run', 'Run'], ['lookL', 'Look left'], ['lookR', 'Look right'], ['name', 'Accuse (Echoes)'], ['signal', 'Signal'], ['pause', 'Pause']];
export const keyName = c => ({ ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Shift', ShiftRight: 'R Shift', Escape: 'Esc', ControlLeft: 'Ctrl' }[c] || c.replace(/^(Key|Digit)/, ''));
export class Input {
  constructor(surface, stick, on, prefs = { keys: DEFAULT_KEYS }) {
    this.on = on; this.prefs = prefs; const is = (a, c) => this.prefs.keys[a].includes(c); this.keys = new Set(); this.q = {}; this.held = false; this.sx = 0; this.sy = 0; this.lx = 0; this.ly = 0; this.enabled = false; this.touch = matchMedia('(pointer: coarse)').matches;
    this.ptrs = new Map();
    addEventListener('keydown', e => {
      if (this.capture) { e.preventDefault(); const f = this.capture; this.capture = null; f(e.code); return; }
      if (e.target.closest?.('input, select, textarea')) return;
      if (on.key?.(e)) { e.preventDefault(); return; }
      if (!this.enabled) return;
      const c = e.code;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (is('act', c) || is('echo', c) || c.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(c); this.mode(false);
      if (is('act', c) || c === 'NumpadEnter') { this.q.act = (this.q.act || 0) + 1; this.q.key = true; }
      if (is('echo', c)) this.q.echo = true;
      const nav = d => on.nav?.(d); if (on.asking?.()) { if (is('up', c)) nav(-1); if (is('down', c)) nav(1); }
      const d = /^(Digit|Numpad)([1-4])$/.exec(c); if (d) this.q.pick = +d[2] - 1;
      if (on.sort?.()) { if (is('left', c)) this.q.pick = 0; if (is('right', c)) this.q.pick = 1; }
      else if (on.asking?.()) { if (is('left', c)) nav(-1); if (is('right', c)) nav(1); }
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.clear());

    // drag to look, tap to act
    surface.addEventListener('pointerdown', e => {
      if (!this.enabled) return; this.mode(e.pointerType !== 'mouse');
      try { surface.setPointerCapture?.(e.pointerId); } catch { /* synthetic */ } this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: 0, t: performance.now() });
      if (on.holding?.()) { this.held = true; this.q.act = (this.q.act || 0) + 1; }
    });
    surface.addEventListener('pointermove', e => {
      const p = this.ptrs.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.moved += Math.abs(dx) + Math.abs(dy);
      const k = e.pointerType === 'mouse' ? T.mouseRadPerPx : T.touchRadPerPx; this.lx += dx * k; this.ly += dy * k;
      if (on.drag) p.drag = [p.x - p.x0, p.y - p.y0];
    });
    const up = e => {
      const p = this.ptrs.get(e.pointerId); if (!p) return; this.ptrs.delete(e.pointerId); this.held = false;
      if (e.type === 'pointerup' && p.moved < 12 && performance.now() - p.t < 500 && !on.holding?.()) on.tap?.(e.clientX, e.clientY);
      else if (e.type === 'pointerup' && on.sort?.() && Math.abs(p.x - p.x0) > 60) this.q.pick = p.x > p.x0 ? 1 : 0;
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, up);

    // virtual stick
    const knob = stick.firstElementChild; let id = null, ox = 0, oy = 0;
    const move = e => { const R = 50; let x = (e.clientX - ox) / R, y = (e.clientY - oy) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.sx = x; this.sy = -y; knob.style.transform = `translate(${x * 36}px,${y * 36}px)`; };
    stick.addEventListener('pointerdown', e => { e.preventDefault(); this.mode(true); id = e.pointerId; try { stick.setPointerCapture?.(id); } catch { /* synthetic */ } const r = stick.getBoundingClientRect(); ox = r.left + r.width / 2; oy = r.top + r.height / 2; move(e); });
    stick.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    const end = e => { if (e.pointerId !== id) return; id = null; this.sx = this.sy = 0; knob.style.transform = ''; };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(t, end);
    this.dropStick = () => { id = null; this.sx = this.sy = 0; knob.style.transform = ''; };
  }
  mode(t) { if (t !== this.touch) { this.touch = t; this.on.mode?.(t); } }
  // A button that acts on press and can be held.
  bind(el, what) {
    el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture?.(e.pointerId); } catch { /* synthetic */ } el.classList.add('down'); if (what === 'act') { this.q.act = (this.q.act || 0) + 1; this.btn = true; } else this.q[what] = true; });
    const up = () => { el.classList.remove('down'); if (what === 'act') this.btn = false; };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, up);
    el.addEventListener('click', e => { if (e.detail === 0) this.q[what] = true; });
  }
  // Menu presses from a gamepad while play is off.
  padMenu() { const pad = navigator.getGamepads?.()?.find?.(g => g?.connected); if (!pad) return -1; const b = pad.buttons.map(b => b.pressed), was = this.pad || []; this.pad = b; return b.findIndex((v, i) => v && !was[i]); }
  press(k, v = true) { this.q[k] = v; }
  clear() { this.keys.clear(); this.q = {}; this.held = this.btn = false; this.ptrs.clear(); this.lx = this.ly = 0; this.dropStick(); }
  read(dt, yaw) {
    const K = (...c) => c.some(k => this.keys.has(k)) ? 1 : 0;
    const B = this.prefs.keys, H = a => K(...B[a]);
    let x = H('right') - H('left') + this.sx, y = H('up') - H('down') + this.sy;
    let hold = !!H('act') || this.held || !!this.btn, run = !!H('run') || Math.hypot(this.sx, this.sy) > 0.95;
    let lx = this.lx + (H('lookR') - H('lookL')) * T.keyLookRadS * dt, ly = this.ly; this.lx = this.ly = 0;
    // dragging steers directly in journeys
    if (this.on.drag?.()) for (const p of this.ptrs.values()) if (p.drag) { x += Math.max(-1, Math.min(1, p.drag[0] / 60)); y -= Math.max(-1, Math.min(1, p.drag[1] / 60)); }
    const pad = navigator.getGamepads?.()?.find?.(g => g?.connected);
    if (pad && this.enabled) {
      const ax = i => (Math.abs(pad.axes[i] || 0) > 0.15 ? pad.axes[i] : 0), b = pad.buttons.map(b => b.pressed), was = this.pad || [];
      x += ax(0); y -= ax(1); lx += ax(2) * 2.5 * dt; ly += ax(3) * 1.8 * dt;
      const hit = i => b[i] && !was[i];
      if (hit(0)) { this.q.act = (this.q.act || 0) + 1; this.q.key = true; } if (hit(2)) this.q.echo = true; if (hit(9)) this.on.pause?.(); if (hit(3)) this.on.name?.();
      if (this.on.sort?.()) { if (hit(14)) this.q.pick = 0; if (hit(15)) this.q.pick = 1; }
      else { if (hit(12) || hit(14)) this.q.dir = -1; if (hit(13) || hit(15)) this.q.dir = 1; }
      if (b[14]) x -= 1; if (b[15]) x += 1; if (b[12]) y += 1; if (b[13]) y -= 1;
      hold ||= b[0]; run ||= b[7]; this.pad = b;
    }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    const s = Math.sin(yaw), c = Math.cos(yaw);
    const out = { x, y, wx: s * y - c * x, wz: c * y + s * x, act: !!this.q.act, taps: this.q.act || 0, key: !!this.q.key, dir: this.q.dir || 0, echo: !!this.q.echo, pick: this.q.pick ?? -1, hold, run, lx, ly };
    this.q = {}; return out;
  }
}
