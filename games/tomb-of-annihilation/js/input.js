// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from './tuning.js';
import { NO_INPUT } from './game.js';

export const ACTIONS = [['up', 'Up'], ['down', 'Down'], ['left', 'Left'], ['right', 'Right'], ['act', 'Interact / continue / jump'], ['run', 'Run'], ['skip', 'Skip dialogue'],
  ['map', 'Map'], ['camp', 'Make camp'], ['party', 'Company and journal'], ['end', 'End turn'], ['undo', 'Take back a move'], ['fast', 'Speed up battles'], ['aid', 'Send aid'],
  ['lookL', 'Turn camera left'], ['lookR', 'Turn camera right'], ['pause', 'Pause']];
export const DEFAULT_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  act: ['Space', 'KeyE', 'Enter'], run: ['ShiftLeft', 'ShiftRight'], skip: ['KeyX'], map: ['KeyM'], camp: ['KeyC'], party: ['KeyJ', 'KeyI'],
  end: ['KeyF', 'Backspace'], undo: ['KeyZ', 'KeyU'], fast: ['KeyT'], aid: ['KeyG'], lookL: ['KeyQ'], lookR: ['KeyR'], pause: ['Escape', 'KeyP'],
};
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));
const DIR = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] };
const MENU = new Set(['pause', 'skip', 'map', 'camp', 'party', 'end', 'undo', 'fast', 'aid']);

export function shapeStick(x, y, dz = T.stickDeadzone) {
  const m = Math.hypot(x, y); if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** T.stickCurve / m; return [x * k, y * k];
}

// Modes: walk, talk, menu, fight, lanes, flight, balance, rhythm, board.
export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false; this.mode = '';
    this.held = new Set(); this.edge = new Set(); this.lx = this.ly = 0; this.zoom = 0; this.dx = this.dy = 0;
    this.touch = { x: 0, y: 0, held: new Set() }; this.padPrev = []; this.drag = null; this.resets = []; this.latch = false;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    surface.addEventListener('contextmenu', e => e.preventDefault());
    surface.addEventListener('pointerdown', e => {
      if (!this.enabled) return;
      this.setDevice(e.pointerType === 'touch' ? 'touch' : 'keys');
      if (e.button === 2) { this.onMenu?.('cancel'); return; }
      if (this.drag) return;
      this.grab(surface, e);
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: 0 };
      if (this.mode === 'rhythm' || this.mode === 'flight') { this.drag.hold = true; this.touch.held.add('act'); this.press('act'); this.held.delete('act'); }
    });
    surface.addEventListener('pointermove', e => {
      const d = this.drag;
      if (!d) { if (e.pointerType === 'mouse' && this.enabled) this.onHover?.(e.clientX, e.clientY); return; }
      if (e.pointerId !== d.id) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
      const ox = d.x - d.x0, oy = d.y - d.y0;
      if (this.mode === 'lanes') {
        if (!d.swiped && Math.hypot(ox, oy) > 28) { d.swiped = true; if (Math.abs(ox) > Math.abs(oy)) this.dx = Math.sign(ox); else if (oy < 0) this.edge.add('act'); }
      } else if (this.mode === 'flight' || this.mode === 'balance') {
        if (d.moved > T.tapSlopPx) { d.steer = true; if (d.hold) this.touch.held.delete('act'); [this.touch.x, this.touch.y] = shapeStick(ox / 60, -oy / 60, 0.05); }
      } else if (!d.hold && d.moved > T.tapSlopPx) this.addLook(dx * T.lookRadPerPx, dy * T.lookRadPerPx);
    });
    const up = e => {
      const d = this.drag; if (!d || e.pointerId !== d.id) return; this.drag = null;
      if (d.hold) this.touch.held.delete('act');
      if (d.steer) this.touch.x = this.touch.y = 0;
      if (e.type !== 'pointerup' || !this.enabled || d.hold || d.moved > T.tapSlopPx) return;
      if (this.mode === 'lanes') { if (!d.swiped) this.edge.add('act'); return; }
      if (this.mode === 'balance') return;
      this.onTap?.(e.clientX, e.clientY, e.pointerType);
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, up);
    surface.addEventListener('pointerleave', () => this.onHover?.(-1, -1));
    surface.addEventListener('wheel', e => { if (this.enabled) this.zoom += Math.sign(e.deltaY) * 0.1; }, { passive: true });
  }
  grab(el, e) { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } }
  addLook(x, y) { const s = this.opts.sens || 1; this.lx += x * s; this.ly += y * s; }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }

  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    const a = this.actionFor(e.code);
    if (!down) { if (a) this.held.delete(a); return; }
    const gone = e.target instanceof Element && !!e.target.closest('[hidden]');
    if (!gone && e.target instanceof Element && e.target.closest('dialog,input,select,textarea')) return;
    if (!this.enabled) { if (a === 'pause' && !e.repeat) this.onMenu?.('back'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    this.setDevice('keys');
    const n = /^(?:Digit|Numpad)([0-9])$/.exec(e.code);
    if (n && ['talk', 'fight', 'board'].includes(this.mode)) { e.preventDefault(); if (!e.repeat) this.onMenu?.('pick', (+n[1] + 9) % 10); return; }
    if (!a) return;
    const onButton = !gone && e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter');
    const ui = this.mode === 'menu' || this.mode === 'talk' || this.mode === 'board';
    if (onButton && (ui || (this.mode === 'fight' && e.target.matches(':focus-visible')))) return;
    if (ui && DIR[a]) {
      if (this.mode === 'board' && this.maze) { e.preventDefault(); this.dx = DIR[a][0]; this.dy = -DIR[a][1]; return; }
      if (e.code.startsWith('Arrow')) { e.preventDefault(); this.onMenu?.('focus', a); }
      return;
    }
    if (this.mode === 'menu' && !['pause', 'map', 'party'].includes(a)) return;
    e.preventDefault();
    if (this.mode === 'fight' && DIR[a]) { this.onMenu?.('cursor', DIR[a]); return; }
    if (e.repeat) return;
    if (a === 'act' && (ui || this.mode === 'fight')) { this.onMenu?.('next'); return; }
    if (this.mode === 'talk' && a === 'end') return;
    this.press(a);
  }
  press(a) {
    if (MENU.has(a)) { this.onMenu?.(a); return; }
    if (DIR[a]) { this.dx = DIR[a][0]; this.dy = -DIR[a][1]; }
    if (a === 'run' && this.opts.toggleRun) this.latch = !this.latch;
    this.held.add(a); this.edge.add(a);
  }
  clear() { this.held.clear(); this.edge.clear(); this.lx = this.ly = this.dx = this.dy = this.zoom = 0; this.drag = null; this.touch.held.clear(); this.touch.x = this.touch.y = 0; this.touch.far = false; for (const f of this.resets) f(); }
  isHeld(a) { return this.held.has(a) || this.touch.held.has(a) || !!this.pad?.held.has(a); }

  pollPad(dt) {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    const [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0), [rx, ry] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const held = new Set(), m = this.mode, ui = !this.enabled || ['talk', 'menu', 'board', 'fight'].includes(m);
    const dirs = { 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
    // the stick steps through menus too
    const sd = Math.abs(x) > 0.6 ? (x > 0 ? 'right' : 'left') : Math.abs(y) > 0.6 ? (y > 0 ? 'down' : 'up') : null;
    const fire = d => { if (m === 'fight' && this.enabled) this.onMenu?.('cursor', DIR[d]); else if (m === 'board' && this.maze && this.enabled) { this.dx = DIR[d][0]; this.dy = -DIR[d][1]; } else this.onMenu?.('focus', d); };
    if (ui) { this.rep = (this.rep || 0) - dt; if (sd && (sd !== this.sd || this.rep <= 0)) { this.setDevice('pad'); fire(sd); this.rep = sd !== this.sd ? 0.35 : 0.15; } }
    this.sd = sd;
    for (let i = 0; i < 16; i++) {
      const on = b(i), hit = on && !this.padPrev[i]; this.padPrev[i] = on;
      if (!on) continue;
      if (hit) this.setDevice('pad');
      if (!this.enabled) { if (hit) { if (dirs[i]) fire(dirs[i]); else if (i === 0) this.onMenu?.('padA'); else if (i === 1 || i === 9) this.onMenu?.('back'); } continue; }
      if (i === 9) { if (hit) this.onMenu?.('pause'); continue; }
      if (ui) {
        if (!hit) continue;
        if (dirs[i]) fire(dirs[i]);
        else if (i === 0) this.onMenu?.(m === 'menu' || m === 'board' ? 'padA' : 'next');
        else if (i === 1) this.onMenu?.('cancel');
        else if (i === 2) this.onMenu?.(m === 'fight' ? 'cycle' : 'undo');
        else if (i === 3) this.onMenu?.(m === 'fight' ? 'end' : m === 'talk' ? 'skip' : m === 'board' ? 'hint' : 'aid');
        else if (i === 4 && m === 'fight') this.onMenu?.('undo');
        else if (i === 5 && m === 'fight') this.onMenu?.('fast');
        continue;
      }
      if (dirs[i]) { if (hit) { this.dx = DIR[dirs[i]][0]; this.dy = -DIR[dirs[i]][1]; } held.add(dirs[i]); continue; }
      const a = { 0: 'act', 7: 'act', 2: 'run', 6: 'run', 3: 'map', 1: 'camp', 8: 'party', 5: 'aid' }[i]; if (!a) continue;
      held.add(a); if (hit) { this.press(a); this.held.delete(a); }
    }
    if (x || y || rx || ry) this.setDevice('pad');
    if (this.enabled && (rx || ry)) this.addLook(rx * T.lookRadPerS * dt, ry * T.lookRadPerS * 0.6 * dt);
    let px = x, py = -y;
    if (!ui) { px += (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0); py += (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0); }
    this.pad = ui ? null : { x: px, y: py, held };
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
    const o = [this.lx + k * T.lookRadPerS * dt, this.ly]; this.lx = this.ly = 0; return o;
  }
  // Once per simulation step.
  read() {
    let x = (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0), y = (this.held.has('up') ? 1 : 0) - (this.held.has('down') ? 1 : 0);
    let run = this.opts.toggleRun ? this.latch : this.isHeld('run');
    if (this.touch.x || this.touch.y) { x = this.touch.x; y = this.touch.y; if (this.touch.far) run = true; }
    if (this.pad && (this.pad.x || this.pad.y)) { x = this.pad.x; y = this.pad.y; }
    if (this.mode === 'flight' && this.opts.invertFly) y = -y;
    const s = { ...NO_INPUT, x, y, run, act: this.isHeld('act') || this.edge.has('act'), actP: this.edge.has('act'), dx: this.dx, dy: this.dy };
    this.edge.clear(); this.dx = this.dy = 0;
    return s;
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild;
    let id = null, cx = 0, cy = 0, far = 0; const R = T.touchStickPx;
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; this.touch.far = false; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); far = Math.max(far, d);
      this.touch.far = d > R * 1.5;
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.08);
    };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return;
      e.preventDefault(); this.setDevice('touch'); id = e.pointerId; cx = e.clientX; cy = e.clientY; far = 0; this.grab(zone, e);
      stick.style.transform = ''; const r = stick.getBoundingClientRect();
      stick.style.transform = `translate(${cx - r.left - r.width / 2}px,${cy - r.top - r.height / 2}px)`; stick.classList.add('on'); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId !== id) return; reset(); if (t === 'pointerup' && far < T.tapSlopPx && this.enabled && this.mode === 'walk') this.onTap?.(cx, cy, 'touch'); });
    this.resets.push(reset);
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null;
      const off = () => { pid = null; this.touch.held.delete(a); btn.setAttribute('aria-pressed', 'false'); };
      this.resets.push(off);
      btn.addEventListener('pointerdown', e => {
        e.preventDefault(); if (!this.enabled) return;
        this.setDevice('touch'); pid = e.pointerId; this.grab(btn, e);
        btn.setAttribute('aria-pressed', 'true'); this.touch.held.add(a); this.press(a); this.held.delete(a);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) { this.press(a); this.held.delete(a); } });
    }
  }
}
