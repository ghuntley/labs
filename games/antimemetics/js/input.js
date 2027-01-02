// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from './tuning.js';
import { NO_INPUT } from './sim.js';
import { clamp } from './util.js';

export const ACTIONS = [['up', 'Forward'], ['down', 'Back'], ['left', 'Left'], ['right', 'Right'], ['act', 'Act / continue'], ['alt', 'Mnestic / dodge / shut eyes'],
  ['run', 'Hurry'], ['jot', 'Write it down'], ['remind', 'Remind colleagues'], ['lookL', 'Turn camera left'], ['lookR', 'Turn camera right'], ['skip', 'Skip conversation'], ['journal', 'Case file'], ['pause', 'Pause']];
export const DEFAULT_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  act: ['KeyE', 'Space', 'Enter'], alt: ['KeyQ', 'KeyC'], run: ['ShiftLeft', 'ShiftRight'], jot: ['KeyF'], remind: ['KeyR'],
  lookL: ['KeyZ'], lookR: ['KeyX'], skip: ['KeyK'], journal: ['Tab', 'KeyJ'], pause: ['Escape', 'KeyP'],
};
const LANES = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3, Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 };
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));
const GLOBAL = new Set(['pause', 'journal', 'remind', 'jot', 'skip']);
const WALKS = new Set(['walk', 'run', 'fight']);
const STICKS = new Set(['walk', 'run', 'fight', 'drive', 'fly']);

export function shapeStick(x, y, dz = T.stickDeadzone) {
  const m = Math.hypot(x, y); if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) / m; return [x * k, y * k];
}

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false; this.mode = '';
    this.held = new Set(); this.edge = new Set(); this.lanes = []; this.lx = 0; this.ly = 0;
    this.touch = { x: 0, y: 0, held: new Set() }; this.padPrev = []; this.ptrs = new Map(); this.ptr = null; this.aiming = false; this.mouse = new Set();
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    surface.addEventListener('contextmenu', e => e.preventDefault());
    surface.addEventListener('pointerdown', e => this.down(surface, e));
    surface.addEventListener('pointermove', e => this.move(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, e => this.up(e));
    surface.addEventListener('wheel', e => { if (this.enabled) this.zoom = (this.zoom || 0) + Math.sign(e.deltaY) * 0.1; }, { passive: true });
  }
  addLook(x, y) { const s = this.opts.sens || 1; this.lx += x * s; this.ly += y * s * (this.opts.invert ? -1 : 1); }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }

  // ---------------------------------------------------------------- pointers on the world
  down(surface, e) {
    const touch = e.pointerType === 'touch';
    this.setDevice(touch ? 'touch' : 'keys');
    if (!this.enabled) return;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    e.preventDefault();
    try { surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    const m = this.mode, p = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: 0, touch, kind: 'tap', a: e.button === 2 ? 'alt' : 'act' };
    this.ptrs.set(p.id, p); this.ptr = { x: p.x, y: p.y, touch };
    const hold = a => { p.kind = 'hold'; p.a = a; this.mouse.add(a); this.edge.add(a); };
    if (m === 'aim') { this.aiming = true; hold('act'); }
    else if (m === 'act') { if (p.a === 'act') hold('act'); }
    else if (m === 'hold') { p.kind = 'steer'; this.steer = p; }
    else if (m === 'rhythm') this.lanes.push(-2);
    else if (m === 'fight' && !touch) hold(p.a);
    else if (touch && STICKS.has(m) && ![...this.ptrs.values()].some(q => q.kind === 'stick') && (m === 'drive' || m === 'fly' || (p.x < innerWidth * 0.45 && p.y > innerHeight * 0.35))) { p.kind = 'stick'; this.stickAt?.(p.x, p.y, 0, 0); }
    else if (!touch && (m === 'drive' || m === 'fly')) { p.kind = 'steer'; this.steer = p; }
    else if (!touch && m === 'run' && p.a === 'alt') hold('alt');
    else if (WALKS.has(m) || m === 'look') p.kind = 'look';
  }
  move(e) {
    const p = this.ptrs.get(e.pointerId);
    if (!p) { if (e.pointerType !== 'touch' && this.enabled) { this.ptr = { x: e.clientX, y: e.clientY, touch: false }; if (this.mode === 'aim') this.aiming = true; } return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.moved += Math.abs(dx) + Math.abs(dy);
    this.ptr = { x: p.x, y: p.y, touch: p.touch };
    if (p.kind === 'look' || (p.kind === 'hold' && this.mode === 'fight')) { const k = p.touch ? T.touchRadPerPx : T.mouseRadPerPx * 1.4; if (p.moved > 6) this.addLook(dx * k, dy * k * 0.7); }
    if (p.kind === 'stick') {
      const R = T.touchStickPx; let sx = p.x - p.x0, sy = p.y - p.y0; const d = Math.hypot(sx, sy);
      this.touch.far = d > R * 1.5; if (d > R) { sx *= R / d; sy *= R / d; }
      [this.touch.x, this.touch.y] = shapeStick(sx / R, -sy / R, 0.12); this.stickAt?.(p.x0, p.y0, sx, sy);
    }
  }
  up(e) {
    const p = this.ptrs.get(e.pointerId); if (!p) return;
    this.ptrs.delete(p.id);
    if (p.kind === 'hold') this.mouse.delete(p.a);
    if (p.kind === 'stick') this.dropStick();
    if (this.steer === p) this.steer = null;
    if (e.type === 'pointerup' && this.enabled && (p.kind === 'tap' || p.kind === 'look' || p.kind === 'stick') && p.moved < (p.touch ? 14 : 8)) {
      if (this.mode === 'talk') this.onMenu?.('next');
      else if (p.a === 'alt') this.edge.add('alt');
      else this.onTap?.(p.x, p.y, p.touch);
    }
    if (p.touch && !this.ptrs.size && this.mode !== 'aim') this.ptr = null;
  }
  dropStick() { this.touch.x = this.touch.y = 0; this.touch.far = false; this.stickAt?.(null); }

  // ---------------------------------------------------------------- keys
  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    const a = this.actionFor(e.code);
    if (!down) { if (a) this.held.delete(a); return; }
    if (e.target instanceof Element && e.target.closest('dialog,input,select,textarea')) return;
    if (!this.enabled) { if (a === 'pause' && !e.repeat) this.onMenu?.('back'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    this.setDevice('keys');
    const m = this.mode, once = (k, i) => { e.preventDefault(); if (!e.repeat) this.onMenu?.(k, i); };
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
    if (m === 'code') {
      if (digit) return once('digit', +digit[1]);
      if (e.code === 'Backspace') return once('digit', -1);
    } else if (m === 'rhythm') {
      if (LANES[e.code] !== undefined) { e.preventDefault(); if (!e.repeat) this.lanes.push(LANES[e.code]); return; }
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!e.repeat) this.lanes.push(-2); return; }
    } else if (digit && +digit[1] >= 1 && +digit[1] <= 6) return once('pick', +digit[1] - 1);
    if (m === 'menu' || m === 'over') {
      if (a === 'left' || a === 'up') return once('focus', -1);
      if (a === 'right' || a === 'down') return once('focus', 1);
      if (e.code === 'Enter' || e.code === 'Space' || a === 'act') { if (e.target instanceof HTMLButtonElement && e.code !== 'KeyE') return; return once('confirm'); }
    }
    if (!a) return;
    e.preventDefault();
    if (e.repeat) return;
    if (m === 'talk' && a === 'act') return once('next');
    if (a === 'up' || a === 'down' || a === 'left' || a === 'right') { if (m === 'aim') this.aiming = false; }
    this.press(a);
  }
  press(a) {
    if (GLOBAL.has(a)) { this.onMenu?.(a); return; }
    this.held.add(a); this.edge.add(a);
  }
  tap(a) { this.edge.add(a); }
  clear() { this.held.clear(); this.edge.clear(); this.mouse.clear(); this.lanes = []; this.lx = this.ly = 0; this.ptrs.clear(); this.steer = null; this.aiming = false; this.touch.held.clear(); this.dropStick(); this.resetPads?.(); }
  isHeld(a) { return this.held.has(a) || this.mouse.has(a) || this.touch.held.has(a) || !!this.pad?.held.has(a); }

  pollPad() {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    const [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0), [rx, ry] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const map = { 0: 'act', 7: 'act', 2: 'alt', 1: 'alt', 3: 'jot', 5: 'run', 6: 'run', 10: 'run', 12: 'remind', 9: 'pause', 8: 'journal' };
    const lanes = { 14: 0, 13: 1, 0: 2, 1: 3, 2: 1, 3: 2 };
    const held = new Set(), m = this.mode;
    for (let i = 0; i < 16; i++) {
      const on = b(i), hit = on && !this.padPrev[i]; this.padPrev[i] = on;
      if (!on) continue;
      if (hit) this.setDevice('pad');
      if (!this.enabled) { if (hit) this.onMenu?.('pad', i); continue; }
      if (m === 'menu' || m === 'over' || m === 'code' || m === 'talk' || m === 'look') {
        if (!hit) continue;
        if (i === 9) this.onMenu?.('pause'); else if (i === 8) this.onMenu?.('journal');
        else if (m === 'talk') { if (i === 0) this.onMenu?.('next'); else if (i === 3) this.onMenu?.('skip'); }
        else if (i === 0) this.onMenu?.('confirm'); else if (i === 12 || i === 14) this.onMenu?.('focus', -1); else if (i === 13 || i === 15) this.onMenu?.('focus', 1);
        else if (i === 2 && m === 'look') this.edge.add('alt');
        else if (i === 3 && m === 'look') this.onMenu?.('jot');
        continue;
      }
      if (m === 'rhythm' && lanes[i] !== undefined) { if (hit) this.lanes.push(lanes[i]); continue; }
      const a = map[i]; if (!a) continue;
      held.add(a); if (hit) { this.press(a); this.held.delete(a); }
    }
    if (x || y || rx || ry) { this.setDevice('pad'); if (m === 'aim') this.aiming = false; }
    this.pad = { x, y: -y, rx, ry, held };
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
    if (this.pad && this.enabled) this.addLook(this.pad.rx * T.stickRadPerS * dt, this.pad.ry * T.stickRadPerS * 0.7 * dt);
    const o = [this.lx + k * T.keyLookRadPerS * dt, this.ly]; this.lx = this.ly = 0; return o;
  }
  // Once per simulation step.
  read(yaw, aim) {
    let mx = (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0), mz = (this.held.has('up') ? 1 : 0) - (this.held.has('down') ? 1 : 0);
    let run = this.isHeld('run');
    if (this.touch.x || this.touch.y) { mx = this.touch.x; mz = this.touch.y; if (this.touch.far) run = true; }
    if (this.pad && (this.pad.x || this.pad.y)) { mx = this.pad.x; mz = this.pad.y; }
    const s = this.steer;
    if (s && (this.mode === 'drive' || this.mode === 'fly')) { mx = clamp((s.x / innerWidth - 0.5) * 4, -1, 1); mz = this.mode === 'fly' ? clamp((0.5 - s.y / innerHeight) * 4, -1, 1) : 0; }
    if (this.mode === 'fly' && this.opts.invertFly) mz = -mz;
    const E = this.edge;
    const out = { ...NO_INPUT, mx, mz, yaw, act: this.isHeld('act') || E.has('act'), actP: E.has('act'), alt: this.isHeld('alt') || E.has('alt'), altP: E.has('alt'), run,
      assist: this.device !== 'keys', lanes: this.lanes.length ? this.lanes : null, aim: aim || null };
    this.edge.clear(); this.lanes = [];
    return out;
  }

  // On-screen buttons that can be held.
  bindPads(root) {
    const resets = [];
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null;
      const off = () => { pid = null; this.touch.held.delete(a); btn.setAttribute('aria-pressed', 'false'); };
      resets.push(off);
      btn.addEventListener('pointerdown', e => {
        e.preventDefault(); if (!this.enabled) return;
        if (e.pointerType === 'touch') this.setDevice('touch');
        pid = e.pointerId; try { btn.setPointerCapture(pid); } catch { /* synthetic */ }
        btn.setAttribute('aria-pressed', 'true'); this.touch.held.add(a); this.edge.add(a);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) this.edge.add(a); });
    }
    this.resetPads = () => resets.forEach(f => f());
  }
}
