// Keyboard, mouse, touch and gamepad, folded into one set of actions.
import { T } from '../core/tuning.js';

export const ACTIONS = { fwd: 'Forward', back: 'Reverse', left: 'Turn left', right: 'Turn right', fire: 'Main gun', alt: 'Secondary', jink: 'Jink', sweep: 'Sensor sweep', arty: 'Fire mission', zoom: 'Gun sight', lock: 'Next target', signal: 'Signal', pause: 'Pause' };
export const DEFAULT_KEYS = { fwd: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA'], right: ['KeyD'], fire: ['KeyJ', 'Enter'], alt: ['KeyK', 'KeyF'], jink: ['Space'], sweep: ['KeyQ'], arty: ['KeyE'], zoom: ['ShiftLeft', 'KeyZ'], lock: ['Tab', 'KeyT'], signal: ['KeyG'], pause: ['Escape', 'KeyP'] };
export const keyName = c => !c ? '—' : c.replace(/^Key|^Digit/, '').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'R-Shift').replace('ControlLeft', 'Ctrl').replace('Arrow', '').replace('Escape', 'Esc');
const PAD = { 0: 'jink', 1: 'lock', 2: 'sweep', 3: 'arty', 4: 'zoom', 5: 'signal', 6: 'alt', 7: 'fire', 9: 'pause', 10: 'zoom' };

export function shape(x, y) {
  const m = Math.hypot(x, y); if (m < T.stickDeadZone) return [0, 0];
  const k = Math.min(1, (m - T.stickDeadZone) / (1 - T.stickDeadZone)) ** T.stickCurve;
  return [x / m * k, y / m * k];
}

export class Input {
  constructor(canvas, prefs) {
    this.c = canvas; this.prefs = prefs; this.down = {}; this.order = {}; this.n = 0; this.taps = new Set();
    this.look = [0, 0]; this.stick = [0, 0]; this.mouse = [0, 0]; this.enabled = false; this.locked = false; this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.ptrs = new Map(); this.padPrev = {}; this.padLook = [0, 0]; this.padMove = [0, 0];
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    canvas.addEventListener('mousedown', e => this.mouseDown(e));
    addEventListener('mouseup', e => { if (e.button === 0) this.set('fire', false, 'm'); if (e.button === 2) this.set('alt', false, 'm'); });
    addEventListener('mousemove', e => {
      if (!this.enabled) return;
      if (this.locked) { const k = T.lookRadPerPx * prefs.sens; if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) { this.look[0] -= e.movementX * k; this.look[1] -= e.movementY * k * (prefs.invert ? -1 : 1); } }
      else { this.mouse = [e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1]; this.mouseIn = true; }
    });
    document.addEventListener('mouseleave', () => { this.mouseIn = false; });
    canvas.addEventListener('wheel', e => { if (this.enabled) { e.preventDefault(); this.wheel = (this.wheel || 0) + Math.sign(e.deltaY); } }, { passive: false });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === canvas; if (was && !this.locked) { this.clear(); if (this.enabled) this.onUnlock?.(); } });
    document.addEventListener('pointerlockerror', () => { this.noLock = true; });
    // dragging on the open view turns the camera on touch screens; a tap picks a target
    canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { this.use('touch'); this.drag(e, canvas); } });
  }
  use(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.prefs.keys) if (this.prefs.keys[a].includes(code)) return a; return null; }
  key(e, on) {
    if (this.capture) { if (on) { e.preventDefault(); this.capture(e.code); } return; }
    if (e.composedPath?.().some(n => n.matches?.('input,textarea,select'))) return;
    const a = this.actionFor(e.code);
    if (on && !e.repeat) { if (this.onKey?.(e, a)) { e.preventDefault(); return; } }
    if (!this.enabled) return;
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { this.turnKey = on ? (e.code === 'ArrowLeft' ? 1 : -1) : 0; if (!a) { e.preventDefault(); return; } }
    if (!a) return;
    e.preventDefault(); this.use('keys');
    if (on && e.repeat) return;
    this.set(a, on, 'k');
  }
  set(a, on, src = 'x') {
    const s = this.down[a] ||= new Set();
    if (on) { if (!s.size) { this.taps.add(a); this.order[a] = ++this.n; this.onPress?.(a); } s.add(src); } else s.delete(src);
  }
  held(a) { return !!this.down[a]?.size; }
  // true while held, and once for a tap that fell between frames
  get(a) { return this.held(a) || this.taps.has(a); }
  axis(neg, pos) { const n = this.held(neg), p = this.held(pos); return n && p ? (this.order[pos] > this.order[neg] ? 1 : -1) : (p ? 1 : 0) - (n ? 1 : 0); }
  endFrame() { this.taps.clear(); this.look[0] = this.look[1] = 0; this.wheel = 0; this.tapAt = null; }
  clear() { this.down = {}; this.taps.clear(); this.stick = [0, 0]; this.look = [0, 0]; this.turnKey = 0; this.ptrs.clear(); this.padMove = [0, 0]; this.padLook = [0, 0]; this.resetTouch?.(); }

  get wantLock() { return this.prefs.mouseLook && !this.noLock && !!this.c.requestPointerLock && this.device === 'keys'; }
  lock() { if (!this.wantLock || this.locked) return; try { const p = this.c.requestPointerLock(); p?.catch?.(() => { this.noLock = true; setTimeout(() => { this.noLock = false; }, 1500); }); } catch { this.noLock = true; } }
  unlock() { if (document.pointerLockElement) { this.locked = false; document.exitPointerLock(); } }
  mouseDown(e) {
    if (!this.enabled) return;
    if (performance.now() - (this.touchAt || -1e9) < 800) return;
    this.use('keys');
    if (this.wantLock && !this.locked) { this.lock(); return; }
    this.mouse = [e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1]; this.mouseIn = true;
    if (e.button === 0) this.set('fire', true, 'm'); else if (e.button === 2) this.set('alt', true, 'm'); else if (e.button === 1) { e.preventDefault(); this.taps.add('zoom'); }
  }

  drag(e, el, act) {
    this.touchAt = performance.now();
    if (!this.enabled) return;
    try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    const p = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: 0 };
    this.ptrs.set(e.pointerId, p);
    if (act) { this.set(act, true, 't' + e.pointerId); el.classList.add('on'); }
    const mv = ev => { if (ev.pointerId !== e.pointerId || !this.ptrs.has(e.pointerId)) return; const dx = ev.clientX - p.x, dy = ev.clientY - p.y; p.x = ev.clientX; p.y = ev.clientY; p.moved += Math.abs(dx) + Math.abs(dy);
      if (!act || act === 'fire' || act === 'alt') { const k = 0.0055 * this.prefs.sens; this.look[0] -= dx * k; this.look[1] -= dy * k * 0.7 * (this.prefs.invert ? -1 : 1); this.lookAt = performance.now(); } };
    const up = ev => { if (ev.pointerId !== e.pointerId) return; el.removeEventListener('pointermove', mv); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.removeEventListener(n, up);
      this.touchAt = performance.now();
      if (act) { this.set(act, false, 't' + e.pointerId); el.classList.remove('on'); }
      else if (ev.type === 'pointerup' && p.moved < 12 && performance.now() - p.t < 350 && this.ptrs.has(e.pointerId)) this.tapAt = [ev.clientX, ev.clientY];
      this.ptrs.delete(e.pointerId); };
    el.addEventListener('pointermove', mv); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, up);
  }
  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), base = root.querySelector('#stick'), knob = base.firstElementChild; let id = null, ox = 0, oy = 0;
    const R = 52;
    const move = e => { let x = (e.clientX - ox) / R, y = (e.clientY - oy) / R; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } knob.style.transform = `translate(${x * R * 0.7}px,${y * R * 0.7}px)`; const s = shape(x, y); this.stick = [s[0], -s[1]]; };
    const end = e => { if (e && e.pointerId !== id) return; id = null; this.stick = [0, 0]; knob.style.transform = ''; base.style.transform = ''; base.classList.remove('on'); };
    zone.addEventListener('pointerdown', e => { this.touchAt = performance.now(); this.use('touch'); if (!this.enabled || id !== null) return; id = e.pointerId; try { zone.setPointerCapture(id); } catch { /* synthetic */ }
      const r = base.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; ox = e.clientX; oy = e.clientY; base.style.transform = `translate(${ox - cx}px,${oy - cy}px)`; base.classList.add('on'); move(e); });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(n, end);
    for (const b of root.querySelectorAll('[data-act]')) b.addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType !== 'mouse') this.use('touch'); this.drag(e, b, b.dataset.act); });
    this.resetTouch = () => { end(); for (const b of root.querySelectorAll('.on')) b.classList.remove('on'); };
  }
  poll() {
    const pads = navigator.getGamepads?.() || []; let g = null; for (const p of pads) if (p?.connected && p.mapping === 'standard') { g = p; break; }
    if (!g) return;
    const mv = shape(g.axes[0], g.axes[1]), lk = shape(g.axes[2], g.axes[3]);
    if (mv[0] || mv[1] || lk[0] || lk[1]) this.use('pad');
    this.padMove = this.enabled ? [mv[0], -mv[1]] : [0, 0]; this.padLook = this.enabled ? lk : [0, 0];
    g.buttons.forEach((b, i) => {
      const on = b.pressed || b.value > 0.4; if (on === !!this.padPrev[i]) return; this.padPrev[i] = on;
      if (on) { this.use('pad'); if (this.onPad?.(i)) return; }
      const a = PAD[i]; if (a && (this.enabled || !on)) this.set(a, on, 'p');
    });
  }
  rumble(k, ms) {
    if (!this.prefs.rumble) return;
    if (this.device === 'pad') { for (const p of navigator.getGamepads?.() || []) p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k * 0.6 })?.catch?.(() => {}); }
    else if (this.device === 'touch' && k > 0.3) navigator.vibrate?.(Math.round(ms * 0.3));
  }
}
