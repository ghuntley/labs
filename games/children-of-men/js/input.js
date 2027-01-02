// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from './core/tuning.js';
import { shapeStick, Buffer } from './core/sim.js';

export const ACTIONS = [['up', 'Forward'], ['down', 'Back'], ['left', 'Left'], ['right', 'Right'], ['act', 'Act / continue'], ['alt', 'Distract / steady aim'], ['run', 'Hurry'],
  ['sneak', 'Move quietly'], ['aid', 'Lend a hand'], ['lookL', 'Turn camera left'], ['lookR', 'Turn camera right'], ['skip', 'Skip conversation'], ['journal', 'Diary'], ['pause', 'Pause']];
export const DEFAULT_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  act: ['KeyE', 'Space', 'Enter'], alt: ['KeyQ', 'KeyF'], run: ['ShiftLeft', 'ShiftRight'], sneak: ['KeyC'], aid: ['KeyG'],
  lookL: ['KeyZ'], lookR: ['KeyV'], skip: ['KeyX'], journal: ['Tab', 'KeyJ'], pause: ['Escape', 'KeyP'],
};
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false; this.mode = '';
    this.held = new Set(); this.edge = new Set(); this.buf = new Buffer(); this.lx = 0; this.ly = 0; this.ax = 0; this.ay = 0; this.now = 0;
    this.touch = { x: 0, y: 0, held: new Set(), far: false }; this.padPrev = []; this.drag = null; this.runLock = false;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.setDevice('touch'); }, true);
    this.attach(surface);
  }
  attach(surface) {
    surface.addEventListener('contextmenu', e => e.preventDefault());
    surface.addEventListener('pointerdown', e => {
      if (!this.enabled) return;
      if (e.pointerType === 'touch' || e.pointerType === 'pen') { this.setDevice('touch'); if (this.mode === 'talk') this.onMenu?.('next'); return; }
      this.setDevice('keys');
      if (this.mode === 'talk') { this.onMenu?.('next'); return; }
      if (this.mode === 'menu' || this.mode === 'choose') return;
      try { surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      this.drag = { x: e.clientX, y: e.clientY, x0: e.clientX, moved: 0, id: e.pointerId, b: e.button };
      if (this.mode === 'act' || this.mode === 'aim') { const a = e.button === 2 ? 'alt' : 'act'; this.press(a); this.drag.sent = a; }
    });
    surface.addEventListener('pointermove', e => {
      if (this.mode === 'aim' && e.pointerType === 'mouse' && this.enabled && (this.drag || this.freeAim)) { this.ax += (e.movementX || 0) * T.lookRadPerPx * 0.35 * this.opts.sens; this.ay += (e.movementY || 0) * T.lookRadPerPx * 0.35 * this.opts.sens * (this.opts.invert ? -1 : 1); return; }
      const d = this.drag; if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
      this.addLook(dx * T.lookRadPerPx, dy * T.lookRadPerPx);
    });
    const up = e => {
      const d = this.drag; if (!d || e.pointerId !== d.id) return; this.drag = null;
      if (d.sent) this.held.delete(d.sent); else if (d.moved < 8 && e.type === 'pointerup' && this.enabled && d.b === 0) this.tap('act');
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
    if (e.metaKey || e.altKey || (e.ctrlKey && a !== 'sneak')) return;
    this.setDevice('keys');
    if (this.mode === 'choose') {
      const n = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
      if (n) { e.preventDefault(); if (!e.repeat) this.onMenu?.('pick', +n[1] - 1); return; }
      if (a === 'up' || a === 'down') { e.preventDefault(); this.onMenu?.('pad', a === 'up' ? 12 : 13); return; }
      if (a === 'act') { e.preventDefault(); if (!e.repeat) this.onMenu?.('pad', 0); return; }
    }
    if (!a) return;
    e.preventDefault();
    if (e.repeat) return;
    if (this.mode === 'talk' || this.mode === 'menu') {
      if (a === 'act') { this.onMenu?.('next'); return; }
      if (a === 'skip') { this.onMenu?.('skip'); return; }
    }
    this.press(a);
  }
  press(a) {
    if (a === 'pause' || a === 'journal' || a === 'aid') { this.onMenu?.(a); return; }
    if (a === 'run' && this.opts.toggleRun) { this.runLock = !this.runLock; return; }
    this.held.add(a); this.edge.add(a);
    if (a === 'act') this.buf.press(this.now);
  }
  tap(a) { this.press(a); this.held.delete(a); }
  clear() { this.held.clear(); this.edge.clear(); this.buf.clear(); this.lx = this.ly = this.ax = this.ay = 0; this.drag = null; this.touch.held.clear(); this.touch.x = this.touch.y = 0; this.resetTouch?.(); }
  isHeld(a) { return this.held.has(a) || this.touch.held.has(a) || !!this.pad?.held.has(a); }

  pollPad(dt) {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    const [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0), [rx, ry] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const map = { 0: 'act', 2: 'alt', 1: 'sneak', 7: 'run', 10: 'run', 5: 'run', 6: 'alt', 12: 'aid', 9: 'pause', 8: 'journal' };
    const held = new Set();
    for (let i = 0; i < 16; i++) {
      const on = b(i), hit = on && !this.padPrev[i]; this.padPrev[i] = on;
      if (!on) continue;
      if (hit) this.setDevice('pad');
      if (!this.enabled) { if (hit) this.onMenu?.('pad', i); continue; }
      if (['talk', 'menu', 'choose'].includes(this.mode)) {
        if (hit) this.onMenu?.(i === 9 ? 'pause' : i === 8 ? 'journal' : i === 12 && this.mode === 'talk' ? 'aid' : i === 0 && this.mode !== 'choose' ? 'next' : i === 3 ? 'skip' : 'pad', i);
        continue;
      }
      const a = this.mode === 'aim' && i === 7 ? 'act' : map[i]; if (!a) continue;
      held.add(a); if (hit) this.tap(a);
    }
    if (x || y || rx || ry) this.setDevice('pad');
    let py = -y;
    if (this.mode === 'drive') { const tr = (gp.buttons[7]?.value || 0) - (gp.buttons[6]?.value || 0); if (tr) py = tr; }
    if (this.enabled) { if (this.mode === 'aim') { this.ax += rx * 0.8 * dt; this.ay += ry * 0.6 * dt; } else this.addLook(rx * 2.6 * dt, ry * 1.8 * dt); }
    this.pad = { x, y: py, held };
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
    const o = [this.lx + k * 2.2 * dt, this.ly]; this.lx = this.ly = 0; return o;
  }
  // Once per simulation step.
  read(dt) {
    this.now += dt * 1000;
    let x = (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0), y = (this.held.has('up') ? 1 : 0) - (this.held.has('down') ? 1 : 0);
    let run = this.isHeld('run') || (this.opts.toggleRun && this.runLock);
    if (this.touch.x || this.touch.y) {
      x = this.touch.x; y = this.touch.y; if (this.touch.far && this.mode === 'walk') run = true;
      // a thumb seldom reaches the rim, so a moderate push is a full stride
      if (this.mode === 'walk') { const g = Math.min(T.touchWalkGain, 1 / Math.hypot(x, y)); x *= g; y *= g; }
      // one thumb both drives and steers: leaning sideways keeps the foot down
      if (this.mode === 'drive') { const m = Math.hypot(x, y); y = y < -0.3 && -y > Math.abs(x) ? Math.max(-1, y * 1.6) : Math.min(1, 0.3 + m * 1.8); x = Math.max(-1, Math.min(1, x * 1.5)); }
      if (this.mode === 'balance') x = Math.max(-1, Math.min(1, x * 1.6));
    }
    if (this.mode === 'balance' && this.drag) x = Math.max(-1, Math.min(1, (this.drag.x - this.drag.x0) / 80));
    if (this.pad && (this.pad.x || this.pad.y)) { x = this.pad.x; y = this.pad.y; }
    const E = this.edge;
    const s = { x, y, press: E.has('act'), held: this.isHeld('act'), alt: E.has('alt'), steady: this.isHeld('alt') || this.isHeld('run'), run, sneakToggle: E.has('sneak'), dx: this.ax, dy: this.ay, thumb: this.device !== 'keys' };
    this.ax = this.ay = 0; this.edge.clear();
    return s;
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, lookZ = root.querySelector('#lookzone');
    let id = null, cx = 0, cy = 0; const R = 56;
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; this.touch.far = false; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
      this.touch.far = d > R * 1.5;
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R);
    };
    const cap = (el, pid) => { try { el.setPointerCapture(pid); } catch { /* synthetic */ } };
    zone.addEventListener('pointerdown', e => {
      if (this.mode === 'act') { e.preventDefault(); this.setDevice('touch'); this.touch.held.add('act'); this.tap('act'); cap(zone, e.pointerId); id = e.pointerId; return; }
      if (id !== null || !this.enabled) return;
      e.preventDefault(); this.setDevice('touch'); id = e.pointerId; cx = e.clientX; cy = e.clientY; cap(zone, id);
      stick.style.transform = ''; const r = stick.getBoundingClientRect();
      stick.style.transform = `translate(${cx - r.left - r.width / 2}px,${cy - r.top - r.height / 2}px)`; stick.classList.add('on'); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id && this.mode !== 'act') move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) { if (this.mode === 'act') this.touch.held.delete('act'); reset(); } });
    let lid = null, lx = 0, lx0 = 0, ly = 0, moved = 0;
    const lreset = () => { lid = null; };
    const lmove = e => {
      if (e.pointerId !== lid) return; const dx = e.clientX - lx, dy = e.clientY - ly; moved += Math.abs(dx) + Math.abs(dy); lx = e.clientX; ly = e.clientY;
      if (this.mode === 'aim') { this.ax += dx * 0.0025 * this.opts.sens; this.ay += dy * 0.0025 * this.opts.sens * (this.opts.invert ? -1 : 1); }
      else if (this.mode === 'balance') this.touch.x = Math.max(-1, Math.min(1, (lx - lx0) / 60)); else this.addLook(dx * T.touchLookRadPerPx, dy * T.touchLookRadPerPx * 0.7);
    };
    lookZ.addEventListener('pointerdown', e => {
      if (lid !== null || !this.enabled) return; e.preventDefault(); this.setDevice('touch'); lid = e.pointerId; lx = lx0 = e.clientX; ly = e.clientY; moved = 0; cap(lookZ, lid);
      if (this.mode === 'act') { this.touch.held.add('act'); this.tap('act'); }
    });
    lookZ.addEventListener('pointermove', lmove);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) lookZ.addEventListener(t, e => {
      if (e.pointerId !== lid) return; lreset();
      if (this.mode === 'act') this.touch.held.delete('act'); else if (this.mode === 'balance') this.touch.x = 0; else if (t === 'pointerup' && moved < 10 && this.mode === 'walk') this.tap('act');
    });
    const resets = [reset, lreset];
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null;
      const off = () => { pid = null; this.touch.held.delete(a); btn.setAttribute('aria-pressed', 'false'); };
      resets.push(off);
      btn.addEventListener('pointerdown', e => { e.preventDefault(); if (!this.enabled) return; this.setDevice('touch'); pid = e.pointerId; cap(btn, pid); btn.setAttribute('aria-pressed', 'true'); this.touch.held.add(a); this.tap(a); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) this.tap(a); });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
