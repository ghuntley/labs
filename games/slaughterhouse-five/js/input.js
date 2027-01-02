// Keyboard, mouse, gamepad and touch folded into a few actions.
import { T } from '../core/tuning.js';

export const ACTIONS = [['up', 'Forward'], ['down', 'Back'], ['left', 'Left'], ['right', 'Right'], ['act', 'Act / continue / hold to come unstuck'], ['sight', 'Tralfamadorian sight'],
  ['run', 'Hurry'], ['lookL', 'Turn camera left'], ['lookR', 'Turn camera right'], ['light', 'Send a light'], ['emote', 'Greet travellers'], ['pause', 'Pause']];
export const DEFAULT_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  act: ['Space', 'KeyE', 'Enter'], sight: ['KeyQ', 'KeyF'], run: ['ShiftLeft', 'ShiftRight'], lookL: ['KeyZ', 'KeyJ'], lookR: ['KeyC', 'KeyL'], light: ['KeyG'], emote: ['KeyT'], pause: ['Escape', 'KeyP'],
};
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));
const DIRS = ['left', 'up', 'right', 'down'];
const cap = (el, id) => { try { el.setPointerCapture(id); } catch { /* synthetic */ } };

export function shapeStick(x, y, dz = T.stickDeadzone, curve = T.stickCurve) {
  const m = Math.hypot(x, y); if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** curve / m; return [x * k, y * k];
}

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false; this.mode = ''; this.order = []; this.held = new Set(); this.edge = new Set(); this.q = {}; this.lx = this.ly = 0;
    this.touch = { x: 0, y: 0 }; this.padPrev = []; this.drag = null; this.latch = false;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false)); addEventListener('blur', () => this.clear());
    surface.addEventListener('contextmenu', e => e.preventDefault());
    surface.addEventListener('pointerdown', e => {
      if (!this.enabled || this.drag) return;
      this.setDevice(e.pointerType === 'touch' ? 'touch' : 'keys');
      if (e.button === 2) { this.press('sight'); this.rdrag = true; return; }
      cap(surface, e.pointerId);
      this.drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId, k: e.pointerType === 'touch' ? T.camTouch : T.camMouse };
      if (this.mode === 'act') { this.press('act'); this.drag.sent = true; } // timing presses land at once
    });
    surface.addEventListener('pointermove', e => {
      const d = this.drag; if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
      if (!d.sent && d.moved > 3) this.addLook(dx * d.k, dy * d.k * 0.8);
    });
    const up = e => {
      if (this.rdrag && e.button === 2) { this.rdrag = false; this.held.delete('sight'); }
      const d = this.drag; if (!d || e.pointerId !== d.id) return; this.drag = null;
      if (d.sent) this.held.delete('act'); else if (d.moved < T.tapSlopPx && e.type === 'pointerup' && this.enabled) this.onTap?.(e.clientX, e.clientY);
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, up);
    surface.addEventListener('wheel', e => { if (this.enabled) this.zoom = (this.zoom || 0) + Math.sign(e.deltaY) * 0.1; }, { passive: true });
  }
  addLook(x, y) { const s = this.opts.sens || 1; this.lx += x * s; this.ly += y * s * (this.opts.invert ? -1 : 1); }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }
  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    const a = this.actionFor(e.code);
    if (!down) { if (a) this.release(a); return; }
    if (e.target instanceof Element && e.target.closest('dialog,input,select,textarea')) return;
    if (!this.enabled) { if (a === 'pause' && !e.repeat) this.onMenu?.('back'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    this.setDevice('keys');
    const n = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
    if (n) { e.preventDefault(); if (!e.repeat) this.q.pick = +n[1] - 1; return; }
    if (!a) return;
    if (e.target instanceof HTMLButtonElement && e.target.closest('#choices,#result') && (e.code === 'Enter' || e.code === 'Space')) return;
    e.preventDefault(); if (e.repeat) return;
    if (this.mode === 'memory' && DIRS.includes(a)) { this.q.pick = DIRS.indexOf(a); return; }
    this.press(a);
  }
  press(a) {
    if (a === 'pause' || a === 'light' || a === 'emote') { this.onMenu?.(a); return; }
    if (a === 'sight' && this.opts.toggle) this.latch = !this.latch;
    this.held.add(a); this.edge.add(a); this.order = this.order.filter(x => x !== a); this.order.push(a);
  }
  release(a) { this.held.delete(a); this.order = this.order.filter(x => x !== a); }
  tap(a = 'act') { this.edge.add(a); }
  clear() { this.held.clear(); this.edge.clear(); this.order = []; this.q = {}; this.lx = this.ly = 0; this.drag = null; this.latch = false; this.touch.x = this.touch.y = 0; this.resetTouch?.(); }
  isHeld(a) { return this.held.has(a) || !!this.pad?.held.has(a); }
  axis(neg, pos) { // the newest of two opposite keys wins
    for (let i = this.order.length - 1; i >= 0; i--) { if (this.order[i] === neg) return -1; if (this.order[i] === pos) return 1; }
    return (this.isHeld(pos) ? 1 : 0) - (this.isHeld(neg) ? 1 : 0);
  }
  pollPad(dt) {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0), [rx, ry] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const map = { 0: 'act', 7: 'act', 2: 'sight', 6: 'sight', 5: 'run', 1: 'run', 10: 'run', 3: 'light', 4: 'emote', 9: 'pause', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
    const held = new Set();
    for (let i = 0; i < 16; i++) {
      const on = !!gp.buttons[i]?.pressed, hit = on && !this.padPrev[i]; this.padPrev[i] = on; if (!on) continue;
      if (hit) this.setDevice('pad');
      if (!this.enabled) { if (hit) this.onMenu?.('pad', i); continue; }
      if ((this.mode === 'choice' || this.mode === 'menu') && i !== 9) { if (hit) this.onMenu?.('pad', i); continue; }
      const a = map[i]; if (!a) continue;
      if (this.mode === 'memory') { const p = { 14: 0, 12: 1, 15: 2, 13: 3, 2: 0, 3: 1, 1: 2, 0: 3 }[i]; if (p !== undefined) { if (hit) this.q.pick = p; continue; } }
      held.add(a); if (hit) { this.press(a); this.release(a); }
    }
    if (x || y || rx || ry) this.setDevice('pad');
    if (this.enabled) this.addLook(rx * T.camTurnPerSec * dt, ry * T.camTurnPerSec * 0.7 * dt);
    this.pad = { x, y: -y, held };
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try { if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {}); else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s)); } catch { /* optional */ }
  }
  takeLook(dt) { const k = this.axis('lookL', 'lookR'); const o = [this.lx + k * T.camTurnPerSec * dt, this.ly]; this.lx = this.ly = 0; return o; }
  read(yaw) {
    let x = this.axis('left', 'right'), y = this.axis('down', 'up'), run = this.isHeld('run');
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    if (this.touch.x || this.touch.y) { x = this.touch.x; y = this.touch.y; if (this.touch.far) run = true; }
    if (this.pad && (this.pad.x || this.pad.y)) { x = this.pad.x; y = this.pad.y; }
    const s = { x, y, yaw, run, act: this.edge.has('act'), hold: this.isHeld('act') || !!this.uiHold, sight: this.opts.toggle ? this.latch : this.isHeld('sight'), pick: -1, ...this.q };
    this.edge.clear(); this.q = {}; return s;
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, lookZ = root.querySelector('#lookzone');
    let id = null, cx = 0, cy = 0, moved = 0; const R = T.touchStickPx;
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; this.touch.far = false; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); moved = Math.max(moved, d); this.touch.far = d > R * 1.4;
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`; [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.12, 1.2);
    };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return;
      e.preventDefault(); this.setDevice('touch'); id = e.pointerId; cx = e.clientX; cy = e.clientY; moved = 0; cap(zone, id);
      stick.style.transform = ''; const r = stick.getBoundingClientRect();
      stick.style.transform = `translate(${cx - r.left - r.width / 2}px,${cy - r.top - r.height / 2}px)`; stick.classList.add('on'); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId !== id) return; const tap = t === 'pointerup' && moved < T.tapSlopPx; reset(); if (tap && this.enabled) this.onTap?.(e.clientX, e.clientY); });
    let lid = null, lx = 0, ly = 0, lm = 0;
    const lreset = () => { lid = null; };
    lookZ.addEventListener('pointerdown', e => { if (lid !== null || !this.enabled) return; e.preventDefault(); this.setDevice('touch'); lid = e.pointerId; lx = e.clientX; ly = e.clientY; lm = 0; cap(lookZ, lid); });
    lookZ.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; const dx = e.clientX - lx, dy = e.clientY - ly; lm += Math.abs(dx) + Math.abs(dy); this.addLook(dx * T.camTouch, dy * T.camTouch * 0.7); lx = e.clientX; ly = e.clientY; });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) lookZ.addEventListener(t, e => { if (e.pointerId !== lid) return; lreset(); if (t === 'pointerup' && lm < T.tapSlopPx && this.enabled) this.onTap?.(e.clientX, e.clientY); });
    const resets = [reset, lreset];
    for (const btn of root.querySelectorAll('[data-act]')) {
      let a = btn.dataset.act, pid = null;
      const off = () => { if (pid !== null) this.release(a); pid = null; btn.classList.remove('on'); }; resets.push(off);
      btn.addEventListener('pointerdown', e => { e.preventDefault(); if (!this.enabled) return; this.setDevice('touch'); if (btn.dataset.act === 'act') a = this.actIs || 'act'; pid = e.pointerId; cap(btn, pid); btn.classList.add('on'); this.press(a); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) { this.press(a); this.release(a); } });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
