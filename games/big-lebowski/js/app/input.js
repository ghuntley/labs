// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from '../core/tuning.js';
import { shapeStick } from '../core/sim.js';

export const ACTIONS = [['up', 'Forward / up'], ['down', 'Back / down'], ['left', 'Left'], ['right', 'Right'], ['act', 'Act / continue'], ['alt', 'Second action'], ['run', 'Hurry'],
  ['aid', 'Buy a round'], ['lookL', 'Turn camera left'], ['lookR', 'Turn camera right'], ['skip', 'Skip conversation'], ['pause', 'Pause']];
export const DEFAULT_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  act: ['Space', 'KeyE', 'Enter'], alt: ['KeyQ', 'KeyF'], run: ['ShiftLeft', 'ShiftRight'], aid: ['KeyG'],
  lookL: ['KeyZ'], lookR: ['KeyC'], skip: ['KeyX'], pause: ['Escape', 'KeyP'],
};
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));
const DIRS = ['left', 'right', 'up', 'down'];
const cap = (el, id) => { try { el.setPointerCapture(id); } catch { /* synthetic */ } };

export class Input {
  constructor(opts) {
    this.opts = opts; this.enabled = false; this.mode = '';
    this.held = new Set(); this.order = []; this.edge = new Set(); this.lx = this.ly = 0; this.wasHeld = false;
    this.touch = { x: 0, y: 0, held: new Set(), far: false }; this.padPrev = []; this.ptr = { x: 0.5, y: 0.5, down: false, dx: 0, dy: 0, id: null };
    this.pick = -1; this.lane = -1; this.stickDir = null; this.runLock = false;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.setDevice('touch'); }, true);
  }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }
  addLook(x, y) { const s = this.opts.sens || 1; this.lx += x * s; this.ly += y * s * (this.opts.invert ? -1 : 1); }

  // The play surface: mouse drags look around, clicks act, and in 'drag' mode every pointer draws.
  attach(el) {
    const P = this.ptr, norm = e => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    el.addEventListener('pointerdown', e => {
      if (!this.enabled) return;
      if (e.pointerType !== 'touch') this.setDevice('keys');
      if (this.mode === 'choose' || P.id !== null) return;
      cap(el, e.pointerId); const [x, y] = norm(e);
      Object.assign(P, { id: e.pointerId, x, y, x0: e.clientX, y0: e.clientY, cx: e.clientX, cy: e.clientY, down: true, moved: 0, sent: null, swiped: false });
      const m = this.mode;
      if (m === 'talk' || m === 'read' || m === 'tap' || m === 'hold') { P.sent = e.button === 2 ? 'alt' : 'act'; this.press(P.sent); }
      else if (m === 'drag') this.edge.add('pdown');
    });
    el.addEventListener('pointermove', e => {
      const [x, y] = norm(e);
      if (P.id === null) { if (e.pointerType === 'mouse') { P.x = x; P.y = y; } return; }
      if (e.pointerId !== P.id) return;
      const dx = e.clientX - P.cx, dy = e.clientY - P.cy; P.cx = e.clientX; P.cy = e.clientY; P.moved += Math.abs(dx) + Math.abs(dy);
      P.dx += x - P.x; P.dy += y - P.y; P.x = x; P.y = y;
      if (this.mode === 'walk') { const k = e.pointerType === 'touch' ? T.touchLookRadPerPx : T.lookRadPerPx; this.addLook(dx * k, dy * k); }
      if (this.mode === 'move' && !P.swiped) { const sx = e.clientX - P.x0, sy = e.clientY - P.y0; if (Math.hypot(sx, sy) > 28) { P.swiped = true; this.edge.add(Math.abs(sx) > Math.abs(sy) ? (sx > 0 ? 'right' : 'left') : sy > 0 ? 'down' : 'up'); } }
    });
    const up = e => {
      if (e.pointerId !== P.id) return;
      P.id = null; P.down = false; if (P.sent) this.held.delete(P.sent);
      if (this.mode === 'drag') this.edge.add('pup');
      else if (!P.sent && P.moved < 10 && e.type === 'pointerup' && this.enabled) this.tap('act');
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, up);
    el.addEventListener('wheel', e => { if (this.enabled) this.zoom = (this.zoom || 0) + Math.sign(e.deltaY) * 0.1; }, { passive: true });
  }

  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    const a = this.actionFor(e.code);
    if (!down) { if (a) { this.held.delete(a); this.order = this.order.filter(d => d !== a); } return; }
    if (e.target instanceof Element && e.target.closest('dialog,input,select,textarea')) return;
    if (!this.enabled) { if (a === 'pause' && !e.repeat) this.onMenu?.('back'); return; }
    if (e.metaKey || e.altKey || e.ctrlKey) return;
    this.setDevice('keys');
    if (this.mode === 'choose') {
      const n = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
      if (n) { e.preventDefault(); if (!e.repeat) this.pick = +n[1] - 1; return; }
      if (a === 'up' || a === 'down') { e.preventDefault(); this.onMenu?.('pad', a === 'up' ? 12 : 13); return; }
      if (a === 'act') { e.preventDefault(); if (!e.repeat) this.onMenu?.('pad', 0); return; }
    }
    if (!a) return;
    e.preventDefault(); if (e.repeat) return;
    this.press(a);
  }
  press(a) {
    if (a === 'pause' || a === 'aid' || a === 'skip') { this.onMenu?.(a); return; }
    if (a === 'run' && this.opts.toggleRun) { this.runLock = !this.runLock; return; }
    this.held.add(a); this.edge.add(a);
    if (DIRS.includes(a)) { this.order = this.order.filter(d => d !== a); this.order.push(a); }
  }
  tap(a) { this.press(a); this.held.delete(a); this.order = this.order.filter(d => d !== a); }
  clear() { this.held.clear(); this.order = []; this.edge.clear(); this.lx = this.ly = 0; this.pick = this.lane = -1; this.wasHeld = false; Object.assign(this.ptr, { id: null, down: false, dx: 0, dy: 0 }); this.touch.held.clear(); this.touch.x = this.touch.y = 0; this.stickDir = null; this.resetTouch?.(); }
  isHeld(a) { return this.held.has(a) || this.touch.held.has(a) || !!this.pad?.held.has(a); }

  pollPad(dt) {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    let [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0); const [rx, ry] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const map = { 0: 'act', 2: 'alt', 1: 'alt', 7: 'run', 10: 'run', 5: 'run', 3: 'skip', 4: 'aid', 9: 'pause', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
    const held = new Set();
    for (let i = 0; i < 16; i++) {
      const on = b(i), hit = on && !this.padPrev[i]; this.padPrev[i] = on; if (!on) continue;
      if (hit) this.setDevice('pad');
      if (!this.enabled || (this.mode === 'choose' && i !== 9)) { if (hit) this.onMenu?.('pad', i); continue; }
      const a = map[i]; if (!a) continue; held.add(a); if (hit) this.tap(a);
    }
    if (x || y || rx || ry) this.setDevice('pad');
    x += (b(15) ? 1 : 0) - (b(14) ? 1 : 0); let py = -y + (b(12) ? 1 : 0) - (b(13) ? 1 : 0);
    if (this.mode === 'drive') { const tr = (gp.buttons[7]?.value || 0) - (gp.buttons[6]?.value || 0); if (tr) py = tr; }
    if (this.enabled) this.addLook(rx * 2.6 * dt, ry * 1.8 * dt);
    this.pad = { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, py)), held };
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try { if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {}); else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s)); } catch { /* optional */ }
  }
  takeLook(dt) { const k = (this.held.has('lookR') ? 1 : 0) - (this.held.has('lookL') ? 1 : 0); const o = [this.lx + k * 2.2 * dt, this.ly]; this.lx = this.ly = 0; return o; }

  // Once per simulation step.
  read() {
    const ax = (p, n) => { for (let i = this.order.length - 1; i >= 0; i--) { if (this.order[i] === p) return 1; if (this.order[i] === n) return -1; } return 0; };
    let x = ax('right', 'left'), y = ax('up', 'down'), run = this.isHeld('run') || (this.opts.toggleRun && this.runLock), sx = 0, sy = 0;
    const P = this.ptr, m = this.mode;
    if (this.touch.x || this.touch.y) {
      x = sx = this.touch.x; y = sy = this.touch.y;
      if (m === 'walk') { if (this.touch.far) run = true; const g = Math.min(T.touchWalkGain, 1 / Math.hypot(x, y)); x *= g; y *= g; }
      if (m === 'drive') { const l = Math.hypot(x, y); y = y < -0.3 && -y > Math.abs(x) ? Math.max(-1, y * 1.6) : Math.min(1, 0.3 + l * 1.8); x = Math.max(-1, Math.min(1, x * 1.5)); }
    } else if (m === 'move' && P.down && P.moved > 10) { x = Math.max(-1, Math.min(1, (P.cx - P.x0) / 70)); y = Math.max(-1, Math.min(1, (P.y0 - P.cy) / 70)); }
    if (this.pad && (this.pad.x || this.pad.y)) x = sx = this.pad.x, y = sy = this.pad.y;
    const E = this.edge; let dir = DIRS.find(d => E.has(d)) || null;
    const sd = Math.hypot(sx, sy) > 0.6 ? (Math.abs(sx) > Math.abs(sy) ? (sx > 0 ? 'right' : 'left') : sy > 0 ? 'up' : 'down') : Math.hypot(sx, sy) < 0.3 ? null : this.stickDir;
    if (sd && sd !== this.stickDir && !dir) dir = sd; this.stickDir = sd;
    const held = this.isHeld('act');
    const s = { x, y, press: E.has('act'), held, release: this.wasHeld && !held, alt: E.has('alt'), altHeld: this.isHeld('alt'), run, dir, thumb: this.device !== 'keys',
      px: P.x, py: P.y, pdown: P.down, pdx: P.dx, pdy: P.dy, ppress: E.has('pdown'), prelease: E.has('pup') };
    if (this.pick >= 0) s.pick = this.pick; if (this.lane >= 0) s.lane = this.lane;
    this.wasHeld = held; this.pick = this.lane = -1; P.dx = P.dy = 0; E.clear();
    return s;
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, R = 56; let id = null, cx = 0, cy = 0;
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; this.touch.far = false; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => { let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); this.touch.far = d > R * 1.5; if (d > R) { dx *= R / d; dy *= R / d; } knob.style.transform = `translate(${dx}px,${dy}px)`; [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R); };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return; e.preventDefault(); this.setDevice('touch'); id = e.pointerId; cx = e.clientX; cy = e.clientY; cap(zone, id);
      stick.style.transform = ''; const r = stick.getBoundingClientRect(); stick.style.transform = `translate(${cx - r.left - r.width / 2}px,${cy - r.top - r.height / 2}px)`; stick.classList.add('on'); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
    const resets = [reset];
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null;
      const off = () => { pid = null; this.touch.held.delete(a); btn.setAttribute('aria-pressed', 'false'); }; resets.push(off);
      btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (!this.enabled) return; this.setDevice('touch'); pid = e.pointerId; cap(btn, pid); btn.setAttribute('aria-pressed', 'true'); this.touch.held.add(a); this.edge.add(a); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) this.tap(a); });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
