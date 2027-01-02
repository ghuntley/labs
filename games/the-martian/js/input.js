// Keyboard, mouse, touch and gamepad folded into one action state.
import { T } from '../core/tuning.js';
import { emptyInput } from '../core/sim.js';

export const ACTIONS = [['up', 'Forward'], ['down', 'Back'], ['left', 'Left'], ['right', 'Right'], ['act', 'Interact / thrust'], ['alt', 'Jump / secondary'], ['run', 'Run / boost'], ['down2', 'Descend (flight)'], ['aid', 'Send aid'], ['wave', 'Wave'], ['log', 'Mission log'], ['pause', 'Pause']];
export const DEFAULT_KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], act: ['KeyE', 'Enter'], alt: ['Space'], run: ['ShiftLeft', 'ShiftRight'], down2: ['KeyC', 'ControlLeft'], aid: ['KeyG'], wave: ['KeyH'], log: ['KeyJ', 'Tab'], pause: ['Escape', 'KeyP'] };
export const keyName = (c = '') => ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', Tab: 'Tab' }[c] || c.replace(/^(Key|Digit)/, ''));
const PAD = { 0: 'act', 1: 'alt', 2: 'act', 3: 'aid', 4: 'down2', 5: 'alt', 6: 'down2', 7: 'run', 8: 'log', 9: 'pause', 10: 'run', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

const grab = (e, id) => { try { e.setPointerCapture(id); } catch { /* the pointer is already gone */ } };
export const coarse = () => matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 1 && !matchMedia('(any-pointer: fine)').matches);

export class Input {
  constructor(surface, prefs) {
    this.prefs = prefs; this.held = new Set(); this.hit = new Set(); this.enabled = false; this.lookX = 0; this.lookY = 0; this.zoom = 0;
    this.stick = { x: 0, y: 0 }; this.pad = { x: 0, y: 0, b: [] }; this.order = [];
    this.device = coarse() ? 'touch' : 'keys';
    addEventListener('keydown', (e) => this.key(e, true)); addEventListener('keyup', (e) => this.key(e, false));
    addEventListener('blur', () => this.clear());
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' || e.pointerType === 'pen') this.setDevice('touch'); else if (e.pointerType === 'mouse' && this.device !== 'pad') this.setDevice('keys'); }, true);
    // drag to look
    const drags = new Map();
    surface.addEventListener('pointerdown', (e) => { if (!this.enabled) return; grab(surface, e.pointerId); drags.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() }); });
    surface.addEventListener('pointermove', (e) => {
      const d = drags.get(e.pointerId); if (!d) return;
      const k = (e.pointerType === 'touch' ? T.touchRadPerPx : T.mouseRadPerPx) * this.prefs.sens;
      this.lookX += (e.clientX - d.x) * k; this.lookY += (e.clientY - d.y) * k * (this.prefs.invert ? -1 : 1); d.x = e.clientX; d.y = e.clientY;
    });
    const end = (e) => { const d = drags.get(e.pointerId); drags.delete(e.pointerId); if (d && e.type === 'pointerup' && performance.now() - d.t < T.tapMaxMs && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < T.tapMaxPx) this.onTap?.(e.clientX, e.clientY); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, end);
    surface.addEventListener('wheel', (e) => { this.zoom += Math.sign(e.deltaY) * 0.1; }, { passive: true });
  }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.prefs.keys) if (this.prefs.keys[a].includes(code)) return a; return null; }
  key(e, down) {
    if (this.capture) { if (down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); } return; }
    if (down && this.actionFor(e.code)) this.setDevice('keys');
    const a = this.actionFor(e.code);
    if (!down) { if (a) this.release(a); return; }
    if (e.target.closest?.('input[type=text], textarea, select') || document.querySelector('dialog[open]')) return;
    if (a === 'pause' || a === 'log') { if (!e.repeat && this.onMenu?.(a)) e.preventDefault(); return; }
    if (!this.enabled) { if (!e.repeat) this.onKey?.(e); return; }
    if (!a) return;
    if (e.target.closest?.('button') && !e.target.closest('[hidden]') && (e.code === 'Enter' || e.code === 'Space')) return;
    e.preventDefault(); if (!e.repeat) this.press(a);
  }
  press(a) { if (!this.held.has(a)) { this.hit.add(a); this.order.push(a); } this.held.add(a); if (a === 'aid' || a === 'wave') this.onMenu?.(a); }
  release(a) { this.held.delete(a); this.order = this.order.filter((x) => x !== a); }
  clear() { this.held.clear(); this.hit.clear(); this.order = []; this.stick.x = this.stick.y = 0; this.lookX = this.lookY = 0; this.resetTouch?.(); }
  axis(neg, pos) { // newest direction wins
    const n = this.held.has(neg), p = this.held.has(pos);
    if (n && p) return this.order.lastIndexOf(pos) > this.order.lastIndexOf(neg) ? 1 : -1;
    return (p ? 1 : 0) - (n ? 1 : 0);
  }
  read() {
    const I = emptyInput();
    let x = this.axis('left', 'right') + this.stick.x + this.pad.x, y = this.axis('down', 'up') + this.stick.y + this.pad.y;
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    I.mx = x; I.my = y;
    I.act = this.held.has('act') || this.hit.has('act'); I.actP = this.hit.has('act');
    I.alt = this.held.has('alt') || this.hit.has('alt'); I.altP = this.hit.has('alt');
    I.run = this.held.has('run'); I.lift = (I.alt ? 1 : 0) - (this.held.has('down2') ? 1 : 0);
    this.hit.clear();
    return I;
  }
  takeLook() { const l = [this.lookX, this.lookY, this.zoom]; this.lookX = this.lookY = this.zoom = 0; return l; }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), knob = root.querySelector('#stick'), dot = knob.firstElementChild;
    let id = null, ox = 0, oy = 0, t0 = 0, far = 0;
    // a dragging thumb must not scroll or bounce the page
    root.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    const active = new Map();
    const home = () => { knob.style.transform = ''; dot.style.transform = ''; knob.classList.remove('on'); };
    zone.addEventListener('pointerdown', (e) => {
      if (id !== null) return; id = e.pointerId; grab(zone, id); ox = e.clientX; oy = e.clientY; t0 = performance.now(); far = 0;
      const r = knob.getBoundingClientRect(); knob.style.transform = `translate(${ox - (r.left + r.width / 2)}px, ${oy - (r.top + r.height / 2)}px)`; knob.classList.add('on'); e.preventDefault();
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - ox, dy = e.clientY - oy; const d = Math.hypot(dx, dy), R = T.stickRadiusPx; far = Math.max(far, d);
      if (d > R) { dx *= R / d; dy *= R / d; }
      dot.style.transform = `translate(${dx}px, ${dy}px)`;
      const m = Math.min(1, d / R), k = m < T.stickDead ? 0 : ((m - T.stickDead) / (1 - T.stickDead)) ** 1.2;
      this.stick.x = d ? (dx / Math.hypot(dx, dy)) * k : 0; this.stick.y = d ? (-dy / Math.hypot(dx, dy)) * k : 0;
    });
    const up = (e) => {
      if (e.pointerId !== id) return; id = null; this.stick.x = this.stick.y = 0; home();
      if (e.type === 'pointerup' && far < T.tapMaxPx && performance.now() - t0 < T.tapMaxMs) this.onTap?.(e.clientX, e.clientY);
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, up);
    for (const b of root.querySelectorAll('[data-act]')) {
      const a = b.dataset.act;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); grab(b, e.pointerId); active.set(e.pointerId, b); b.classList.add('on'); this.press(a); });
      const off = (e) => { if (active.get(e.pointerId) !== b) return; active.delete(e.pointerId); b.classList.remove('on'); this.release(a); };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, off);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    this.resetTouch = () => { id = null; home(); for (const b of active.values()) b.classList.remove('on'); active.clear(); };
  }
  pollPad(dt) {
    let gp = null; try { gp = navigator.getGamepads ? Array.from(navigator.getGamepads()).find((g) => g && g.connected) : null; } catch { /* blocked */ }
    if (!gp) { if (this.pad.x || this.pad.y) this.pad.x = this.pad.y = 0; return; }
    const sh = (v) => (Math.abs(v) < T.stickDead ? 0 : Math.sign(v) * ((Math.abs(v) - T.stickDead) / (1 - T.stickDead)) ** T.stickCurve);
    this.pad.x = this.enabled ? sh(gp.axes[0] || 0) : 0; this.pad.y = this.enabled ? -sh(gp.axes[1] || 0) : 0;
    if (this.enabled) { this.lookX += sh(gp.axes[2] || 0) * T.camOrbitPerS * dt; this.lookY += sh(gp.axes[3] || 0) * T.camOrbitPerS * 0.6 * dt * (this.prefs.invert ? -1 : 1); }
    Array.from(gp.buttons).forEach((b, i) => {
      const on = b.pressed, was = this.pad.b[i]; this.pad.b[i] = on; if (on === !!was) return;
      if (on) this.setDevice('pad');
      const a = PAD[i];
      if (a === 'pause' || a === 'log') { if (on) this.onMenu?.(a); return; }
      if (!this.enabled) { if (on) this.onPad?.(i); return; }
      if (a) on ? this.press(a) : this.release(a);
    });
  }
  rumble(s, ms) {
    if (!this.prefs.rumble) return;
    try { if (this.device === 'touch') navigator.vibrate?.(ms * 0.5); else if (this.device === 'pad') navigator.getGamepads()[0]?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s }); } catch { /* unsupported */ }
  }
}
