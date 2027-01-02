// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from './tuning.js';
import { NO_INPUT } from './sim.js';

export const ACTIONS = [['up', 'Forward / climb'], ['down', 'Back / dive'], ['left', 'Left'], ['right', 'Right'], ['act', 'Act / attack / fire'], ['alt', 'Heavy attack / burst'],
  ['dodge', 'Dodge / evade'], ['use', 'Interact'], ['sprint', 'Sprint / boost'], ['special', 'Bend time'], ['rally', 'Rally pilgrims'], ['lookL', 'Turn camera left'], ['lookR', 'Turn camera right'], ['journal', 'Journal'], ['pause', 'Pause']];
export const DEFAULT_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  act: ['KeyJ', 'KeyF'], alt: ['KeyK', 'KeyR'], dodge: ['Space'], use: ['KeyE', 'Enter'], sprint: ['ShiftLeft', 'ShiftRight'], special: ['KeyQ'],
  rally: ['KeyG'], lookL: ['KeyZ'], lookR: ['KeyC'], journal: ['Tab', 'KeyL'], pause: ['Escape', 'KeyP'],
};
const LANES = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3, Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 };
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));

export function shapeStick(x, y, dz = T.stickDeadzone) {
  const m = Math.hypot(x, y); if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) / m; return [x * k, y * k];
}

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false; this.mode = '';
    this.held = new Set(); this.edge = new Set(); this.lanes = []; this.lx = 0; this.ly = 0;
    this.touch = { x: 0, y: 0, held: new Set() }; this.padPrev = []; this.drag = null;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    surface.addEventListener('contextmenu', e => e.preventDefault());
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') { this.setDevice('touch'); return; }
      if (!this.enabled) return;
      this.setDevice('keys'); this.usedMouse = true;
      if (this.mode === 'talk') { this.onMenu?.('next'); return; }
      if (this.mode === 'rhythm') { this.press('act'); this.held.delete('act'); return; }
      const a = e.button === 2 ? 'alt' : e.button === 0 ? 'act' : null; if (!a) return;
      try { surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      this.drag = { a, x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId };
      // in a fight the press lands at once; elsewhere a drag only turns the camera
      if (this.mode === 'fight') { this.press(a); this.drag.sent = true; }
    });
    surface.addEventListener('pointermove', e => {
      const d = this.drag; if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
      this.addLook(dx * T.mouseRadPerPx * 1.6, dy * T.mouseRadPerPx * 1.6);
    });
    const up = e => {
      const d = this.drag; if (!d || e.pointerId !== d.id) return; this.drag = null;
      if (d.sent) this.held.delete(d.a); else if (d.moved < 8 && e.type === 'pointerup' && this.enabled) { this.press(d.a === 'act' ? 'use' : d.a); this.held.delete(d.a); }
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
    if (!down) { if (a) this.held.delete(a); return; }
    if (e.target instanceof Element && e.target.closest('dialog,input,select,textarea')) return;
    if (!this.enabled) { if (a === 'pause' && !e.repeat) this.onMenu?.('back'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    this.setDevice('keys');
    if (this.mode === 'talk') {
      const n = /^Digit([1-4])$/.exec(e.code);
      if (n) { e.preventDefault(); if (!e.repeat) this.onMenu?.('pick', +n[1] - 1); return; }
      if (e.code === 'Space' || e.code === 'Enter' || a === 'use' || a === 'act') {
        if (e.target instanceof HTMLButtonElement && e.target.dataset.pick !== undefined && e.code === 'Enter') return;
        e.preventDefault(); if (!e.repeat) this.onMenu?.('next'); return;
      }
      if (e.code === 'KeyX') { e.preventDefault(); if (!e.repeat) this.onMenu?.('skip'); return; }
      if (e.code === 'KeyT' && !a) { e.preventDefault(); if (!e.repeat) this.onMenu?.('auto'); return; }
    }
    if (this.mode === 'rhythm' && LANES[e.code] !== undefined) { e.preventDefault(); if (!e.repeat) this.lanes.push(LANES[e.code]); return; }
    if (this.mode === 'rhythm' && e.code === 'Space') { e.preventDefault(); if (!e.repeat) this.lanes.push(-2); return; }
    if (!a) return;
    if (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space') && this.mode === 'menu') return;
    e.preventDefault();
    if (e.repeat) return;
    this.press(a);
  }
  press(a) {
    if (a === 'pause' || a === 'journal' || a === 'rally') { this.onMenu?.(a); return; }
    this.held.add(a); this.edge.add(a);
    if (a === 'act' && this.mode === 'rhythm') this.lanes.push(-2);
  }
  clear() { this.held.clear(); this.edge.clear(); this.lanes = []; this.lx = this.ly = 0; this.drag = null; this.touch.held.clear(); this.touch.x = this.touch.y = 0; this.resetTouch?.(); }
  isHeld(a) { return this.held.has(a) || this.touch.held.has(a) || !!this.pad?.held.has(a); }

  pollPad(dt) {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    const [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0), [rx, ry] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const map = this.mode === 'flight' ? { 0: 'dodge', 7: 'sprint', 5: 'sprint', 1: 'dodge', 3: 'rally', 9: 'pause', 8: 'journal' }
      : { 0: 'dodge', 2: 'act', 7: 'act', 3: 'alt', 5: 'alt', 1: 'use', 4: 'special', 6: 'sprint', 10: 'sprint', 12: 'rally', 9: 'pause', 8: 'journal' };
    const lanes = { 14: 0, 13: 1, 0: 2, 1: 3, 2: 1, 3: 2 };
    const held = new Set();
    for (let i = 0; i < 16; i++) {
      const on = b(i), hit = on && !this.padPrev[i]; this.padPrev[i] = on;
      if (!on) continue;
      if (hit) this.setDevice('pad');
      if (!this.enabled) { if (hit) this.onMenu?.('pad', i); continue; }
      if (this.mode === 'talk' || this.mode === 'menu') { if (hit) this.onMenu?.(i === 9 ? 'pause' : i === 0 ? 'next' : i === 3 ? 'skip' : 'pad', i); continue; }
      if (this.mode === 'rhythm' && lanes[i] !== undefined) { if (hit) this.lanes.push(lanes[i]); continue; }
      const a = i === 0 && this.mode === 'walk' ? 'use' : map[i]; if (!a) continue;
      held.add(a); if (hit) { this.press(a); this.held.delete(a); }
    }
    if (x || y || rx || ry) this.setDevice('pad');
    if (this.enabled) this.addLook(rx * T.stickRadPerS * dt, ry * T.stickRadPerS * 0.7 * dt);
    this.pad = { x, y: -y, held };
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try {
      if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {});
      else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s));
    } catch { /* optional */ }
  }
  takeLook(dt) {
    const k = (this.held.has('lookR') ? 1 : 0) - (this.held.has('lookL') ? 1 : 0);
    const o = [this.lx + k * T.keyLookRadPerS * dt, this.ly]; this.lx = this.ly = 0; return o;
  }
  // Once per simulation step.
  read(yaw) {
    let mx = (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0), mz = (this.held.has('up') ? 1 : 0) - (this.held.has('down') ? 1 : 0);
    let sprint = this.isHeld('sprint');
    if (this.touch.x || this.touch.y) { mx = this.touch.x; mz = this.touch.y; if (this.mode !== 'flight' && this.touch.far) sprint = true; }
    if (this.pad && (this.pad.x || this.pad.y)) { mx = this.pad.x; mz = this.pad.y; }
    if (this.mode === 'flight' && this.opts.invertFly) mz = -mz;
    const E = this.edge;
    const s = { ...NO_INPUT, mx, mz, yaw, act: this.isHeld('act') || E.has('act'), actP: E.has('act'), altP: E.has('alt'), dodgeP: E.has('dodge'), useP: E.has('use'), specialP: E.has('special'), sprint,
      assist: this.device !== 'keys' || !this.drag, lanes: this.lanes.length ? this.lanes : null, lane: -1 };
    if (this.mode === 'rhythm') s.actP = false;
    this.edge.clear(); this.lanes = [];
    return s;
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, lookZ = root.querySelector('#lookzone');
    let id = null, cx = 0, cy = 0; const R = T.touchStickPx;
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; this.touch.far = false; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
      this.touch.far = d > R * 1.5;
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.1);
    };
    const cap = (el, pid) => { try { el.setPointerCapture(pid); } catch { /* synthetic */ } };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return;
      e.preventDefault(); this.setDevice('touch'); id = e.pointerId; cx = e.clientX; cy = e.clientY; cap(zone, id);
      stick.style.transform = ''; const r = stick.getBoundingClientRect();
      stick.style.transform = `translate(${cx - r.left - r.width / 2}px,${cy - r.top - r.height / 2}px)`; stick.classList.add('on'); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
    let lid = null, lx = 0, ly = 0;
    const lreset = () => { lid = null; };
    const lmove = e => { if (e.pointerId !== lid) return; this.addLook((e.clientX - lx) * T.touchRadPerPx, (e.clientY - ly) * T.touchRadPerPx * 0.7); lx = e.clientX; ly = e.clientY; };
    lookZ.addEventListener('pointerdown', e => { if (lid !== null || !this.enabled) return; e.preventDefault(); lid = e.pointerId; lx = e.clientX; ly = e.clientY; cap(lookZ, lid); });
    lookZ.addEventListener('pointermove', lmove);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) lookZ.addEventListener(t, e => { if (e.pointerId === lid) lreset(); });
    const resets = [reset, lreset];
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null;
      const off = () => { if (pid !== null && pid === lid) lreset(); pid = null; this.touch.held.delete(a); btn.setAttribute('aria-pressed', 'false'); };
      resets.push(off);
      btn.addEventListener('pointerdown', e => {
        e.preventDefault(); if (!this.enabled) return;
        this.setDevice('touch'); pid = e.pointerId; cap(btn, pid);
        btn.setAttribute('aria-pressed', 'true'); this.touch.held.add(a); this.press(a); this.held.delete(a);
        if (a === 'act' && lid === null) { lid = pid; lx = e.clientX; ly = e.clientY; } // drag while firing to aim
      });
      btn.addEventListener('pointermove', lmove);
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) { this.press(a); this.held.delete(a); } });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
