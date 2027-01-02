// Keyboard, mouse, gamepad and touch folded into the one input every mission reads.
import { T } from './tuning.js';
import { IDLE } from './sim/base.js';
import { approach } from './util.js';

export const ACTIONS = [['up', 'Up / climb'], ['down', 'Down / dive'], ['left', 'Left'], ['right', 'Right'], ['a', 'Main action'], ['b', 'Second action'], ['c', 'Boost while armed'],
  ['give', 'Send supplies'], ['tab', 'Next tab'], ['skip', 'Skip dialogue'], ['journal', 'Log'], ['pause', 'Pause']];
export const DEFAULT_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  a: ['Space', 'Enter'], b: ['KeyE', 'KeyF'], c: ['ShiftLeft', 'ShiftRight'],
  give: ['KeyG'], tab: ['Tab', 'KeyQ'], skip: ['KeyX'], journal: ['KeyJ'], pause: ['Escape', 'KeyP'],
};
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));
const MENU = new Set(['pause', 'journal', 'give', 'skip', 'tab']);
const DIRS = ['up', 'down', 'left', 'right'];

export function shapeStick(x, y, dz = T.stickDeadzone) {
  const m = Math.hypot(x, y); if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** T.stickCurve / m; return [x * k, y * k];
}

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false; this.mode = ''; this.ctl = null;
    this.held = new Set(); this.edge = new Set(); this.th = new Set(); this.tx = this.ty = 0; this.kx = this.ky = 0;
    this.ptr = null; this.drag = null; this.aiming = false; this.look = [0, 0]; this.zoom = 0; this.padPrev = []; this.latch = false; this.resets = [];
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false)); addEventListener('blur', () => this.clear());
    surface.addEventListener('pointerdown', e => this.down(surface, e));
    surface.addEventListener('pointermove', e => this.move(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, e => this.up(e));
    surface.addEventListener('wheel', e => { if (this.enabled) this.zoom += Math.sign(e.deltaY) * 0.08; }, { passive: true });
  }
  cap(el, e) { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  set(mode, ctl = null) { if (mode !== this.mode || ctl !== this.ctl) { this.mode = mode; this.ctl = ctl; this.clear(); } }
  get holdable() { const c = this.ctl; return !!c && ((c.aim && !c.click) || c.drag === true || c.hold2 || (c.fly && c.a === 'Fire')); }

  down(el, e) {
    const touch = e.pointerType === 'touch'; this.setDevice(touch ? 'touch' : 'keys');
    if (!this.enabled || this.drag || (!touch && e.button > 2)) return;
    if (this.mode === 'talk') { this.onMenu?.('next'); return; }
    if (this.mode !== 'play') return;
    const c = this.ctl; this.cap(el, e);
    const d = this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: 0, touch };
    this.ptr = { x: e.clientX, y: e.clientY };
    if (!c) return;
    if (e.button === 2) { this.press('b'); this.held.delete('b'); d.kind = 'none'; return; }
    if (c.aim) { this.aiming = true; d.kind = c.click ? 'click' : 'aim'; if (!c.click) { this.edge.add('press'); if (this.opts.toggleHold) this.latch = !this.latch; } }
    else if (c.paint) { d.kind = 'paint'; d.last = this.onPick?.(e.clientX, e.clientY, false); }
    else if (c.drag) d.kind = 'drag';
    else if (c.fly) d.kind = 'fly';
    else { d.kind = 'hold'; this.press('a'); this.held.delete('a'); this.th.add('pa'); }
  }
  move(e) {
    const d = this.drag;
    if (!d) { if (e.pointerType === 'mouse' && this.ctl?.aim && this.mode === 'play') { this.ptr = { x: e.clientX, y: e.clientY }; this.aiming = true; } return; }
    if (e.pointerId !== d.id) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved = Math.max(d.moved, Math.hypot(d.x - d.x0, d.y - d.y0));
    this.ptr = { x: d.x, y: d.y };
    if (d.kind === 'paint') { const k = this.onPick?.(d.x, d.y, true, d.last); if (k !== null && k !== undefined) d.last = k; }
    else if (!d.kind && d.moved > T.tapSlopPx) { this.look[0] -= dx * 0.005; this.look[1] += dy * 0.004; }
    else if (d.kind === 'drag' || d.kind === 'fly') { const R = T.touchStickPx * 1.3; let x = (d.x - d.x0) / R, y = (d.y0 - d.y) / R; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } [d.sx, d.sy] = shapeStick(x, y, 0.06); }
  }
  up(e) {
    const d = this.drag; if (!d || e.pointerId !== d.id) return;
    this.drag = null; this.th.delete('pa');
    if (e.type !== 'pointerup' || !this.enabled || this.mode !== 'play') return;
    const tap = d.moved <= T.tapSlopPx;
    if (!d.kind && tap) this.onPick?.(d.x, d.y, false);
    else if (d.kind === 'click' && (tap || !d.touch)) this.edge.add('press');
    else if (d.kind === 'drag' && tap) this.onPick?.(d.x, d.y, false);
  }

  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }
  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    const a = this.actionFor(e.code);
    if (!down) { if (a) this.held.delete(a); return; }
    if (e.target instanceof Element && e.target.closest('dialog,input,select,textarea')) return;
    if (!this.enabled) { if (a === 'pause' && !e.repeat) this.onMenu?.('back'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    this.setDevice('keys');
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (n) { e.preventDefault(); if (!e.repeat) this.onMenu?.('pick', +n[1] - 1); return; }
    const ui = this.mode !== 'play' || !this.ctl;
    if (!a) return;
    // Focused buttons keep their native activation wherever the interface is a menu.
    if (ui && e.target instanceof HTMLButtonElement && e.target.getClientRects().length && (e.code === 'Enter' || e.code === 'Space')) return;
    if (ui && a === 'tab' && e.code === 'Tab' && (this.mode !== 'play' || e.shiftKey)) return;
    if (ui && DIRS.includes(a)) { if (e.code.startsWith('Arrow')) { e.preventDefault(); this.onMenu?.('focus', a === 'up' || a === 'left' ? -1 : 1); } return; }
    if (this.mode !== 'play' && !['a', 'pause', 'skip', 'journal', 'give'].includes(a)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (a === 'a' && this.mode !== 'play') { this.onMenu?.('next'); return; }
    if (a === 'a' && !this.ctl) { this.onMenu?.('main'); return; }
    if (DIRS.includes(a)) this.aiming = false;
    this.press(a);
  }
  press(a) {
    if (MENU.has(a)) { this.onMenu?.(a); return; }
    if (a === 'a' && this.opts.toggleHold && this.holdable) this.latch = !this.latch;
    this.held.add(a); this.edge.add(a);
  }
  clear() { this.held.clear(); this.edge.clear(); this.th.clear(); this.tx = this.ty = this.kx = this.ky = 0; this.drag = null; this.aiming = false; this.latch = false; this.look = [0, 0]; for (const f of this.resets) f(); }
  is(a) { return this.held.has(a) || this.th.has(a) || !!this.pad?.held.has(a) || (a === 'a' && this.th.has('pa')); }

  pollPad() {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    let [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0);
    const ui = !this.enabled || this.mode !== 'play' || !this.ctl, held = new Set();
    const map = { 0: 'a', 7: 'a', 1: 'b', 2: 'b', 6: 'c', 5: 'c', 3: 'give', 9: 'pause', 8: 'journal', 4: 'tab' };
    if (!ui) { if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = -1; if (b(13)) y = 1; }
    for (let i = 0; i < 16; i++) {
      const on = b(i), hit = on && !this.padPrev[i]; this.padPrev[i] = on;
      if (!on) continue;
      if (hit) this.setDevice('pad');
      if (!this.enabled) { if (hit) this.onMenu?.('pad', i); continue; }
      if (ui) { if (hit) this.onMenu?.(i === 9 ? 'pause' : i === 0 ? (this.mode === 'play' ? 'main' : 'next') : i === 3 && this.mode === 'talk' ? 'skip' : i === 2 ? 'give' : i === 4 || i === 5 ? 'tab' : 'pad', i); continue; }
      const a = map[i]; if (!a) continue;
      held.add(a); if (hit) { this.press(a); this.held.delete(a); }
    }
    if (x || y) { this.setDevice('pad'); this.aiming = false; }
    this.pad = { x, y: -y, held };
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try {
      if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {});
      else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s));
    } catch { /* optional */ }
  }

  // Once per simulation step. aim(x, y) turns a screen point into mission coordinates.
  read(dt, aim) {
    const c = this.ctl; if (!c) return IDLE;
    const kx = (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0), ky = (this.held.has('up') ? 1 : 0) - (this.held.has('down') ? 1 : 0);
    if (c.paint) { this.kx = kx; this.ky = ky; } else { this.kx = approach(this.kx, kx, T.keyRampPerS * dt * (kx ? 1 : 1.5)); this.ky = approach(this.ky, ky, T.keyRampPerS * dt * (ky ? 1 : 1.5)); }
    let x = this.kx, y = this.ky; const d = this.drag;
    if (this.tx || this.ty) { x = this.tx; y = this.ty; }
    if (d && (d.sx || d.sy)) { x = d.sx; y = d.sy; }
    if (this.pad && (this.pad.x || this.pad.y)) { x = this.pad.x; y = this.pad.y; }
    if (c.fly && this.opts.invertFly) y = -y;
    if (c.stick === 'x') y = 0;
    const E = this.edge, toggle = this.opts.toggleHold && this.holdable;
    const b = this.is('b') || E.has('b'), cc = this.is('c');
    const a = toggle ? this.latch : this.is('a') || E.has('a') || (c.fly && c.a !== 'Fire' && cc);
    const s = { x, y, a, b, c: cc, aP: E.has('a'), bP: E.has('b'), aim: c.aim && this.aiming && this.ptr ? aim(this.ptr.x, this.ptr.y) : null,
      down: !toggle && d?.kind === 'aim', press: E.has('press'), touch: this.device === 'touch', auto: this.device !== 'keys' };
    E.clear(); return s;
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild;
    let id = null, cx = 0, cy = 0; const R = T.touchStickPx;
    const reset = () => { id = null; this.tx = this.ty = 0; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`; [this.tx, this.ty] = shapeStick(dx / R, -dy / R, 0.08);
    };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return;
      e.preventDefault(); this.setDevice('touch'); id = e.pointerId; cx = e.clientX; cy = e.clientY; this.cap(zone, e);
      stick.style.transform = ''; const r = stick.getBoundingClientRect();
      stick.style.transform = `translate(${cx - r.left - r.width / 2}px,${cy - r.top - r.height / 2}px)`; stick.classList.add('on'); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
    this.resets.push(reset);
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null;
      const off = () => { pid = null; this.th.delete(a); btn.setAttribute('aria-pressed', 'false'); };
      this.resets.push(off);
      btn.addEventListener('pointerdown', e => { e.preventDefault(); if (!this.enabled) return; pid = e.pointerId; this.cap(btn, e); btn.setAttribute('aria-pressed', 'true'); this.th.add(a); this.press(a); this.held.delete(a); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) { this.press(a); this.held.delete(a); } });
    }
  }
}
