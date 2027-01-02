// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from './tuning.js';
import { NO_INPUT } from './sim.js';

export const ACTIONS = [['up', 'Forward / up'], ['down', 'Back / down'], ['left', 'Left'], ['right', 'Right'], ['act', 'Act'], ['alt', 'Shift dimension / dash'], ['sprint', 'Rush'], ['help', 'Hint'], ['undo', 'Step back'],
  ['give', 'Send momentum'], ['lookL', 'Turn camera left'], ['lookR', 'Turn camera right'], ['skip', 'Skip dialogue'], ['journal', 'Journal'], ['pause', 'Pause']];
export const DEFAULT_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  act: ['Space', 'KeyE', 'Enter'], alt: ['KeyF', 'KeyQ'], sprint: ['ShiftLeft', 'ShiftRight'], help: ['KeyH'], undo: ['Backspace', 'KeyU'],
  give: ['KeyG'], lookL: ['KeyZ'], lookR: ['KeyC'], skip: ['KeyX'], journal: ['Tab', 'KeyJ'], pause: ['Escape', 'KeyP'],
};
const DIRECT = new Set(['tune', 'bridge']);
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));
const MENU = new Set(['pause', 'journal', 'give', 'skip']);

export function shapeStick(x, y, dz = T.stickDeadzone) {
  const m = Math.hypot(x, y); if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** T.stickCurve / m; return [x * k, y * k];
}

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false; this.mode = '';
    this.held = new Set(); this.edge = new Set(); this.lx = this.ly = 0; this.pick = -1; this.tile = -1; this.ptr = null; this.latch = false;
    this.touch = { x: 0, y: 0, held: new Set() }; this.padPrev = []; this.drag = null;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    surface.addEventListener('contextmenu', e => e.preventDefault());
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') this.setDevice('touch');
      if (!this.enabled) return;
      if (DIRECT.has(this.mode)) { // pointing straight at the figure
        e.preventDefault(); if (e.pointerType !== 'touch') this.setDevice('keys');
        this.capture_(surface, e); this.drag = { id: e.pointerId, direct: true }; this.ptr = { x: e.clientX, y: e.clientY, fresh: true }; return;
      }
      if (e.pointerType === 'touch') return;
      this.setDevice('keys');
      if (e.button === 2) { this.tap('alt'); return; }
      if (e.button !== 0) return;
      if (this.mode === 'talk') { this.onMenu?.('next'); return; }
      if (this.mode === 'orbit') { this.tap('act'); return; }
      if (this.mode !== 'walk' && this.mode !== 'pursuit') return;
      this.capture_(surface, e);
      this.drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId };
    });
    surface.addEventListener('pointermove', e => {
      const d = this.drag; if (!d || e.pointerId !== d.id) return;
      if (d.direct) { this.ptr = { x: e.clientX, y: e.clientY, fresh: this.ptr?.fresh }; return; }
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
      this.addLook(dx * T.mouseRadPerPx, dy * T.mouseRadPerPx);
    });
    const up = e => {
      const d = this.drag; if (!d || e.pointerId !== d.id) return; this.drag = null;
      if (d.direct) { if (this.ptr?.fresh) this.ptr.gone = true; else this.ptr = null; return; }
      if (d.moved < 8 && e.type === 'pointerup' && this.enabled) this.tap('act');
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, up);
    surface.addEventListener('wheel', e => { if (this.enabled) this.zoom = (this.zoom || 0) + Math.sign(e.deltaY) * 0.1; }, { passive: true });
  }
  capture_(el, e) { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } }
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
    const n = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
    if (n && (this.mode === 'talk' || this.mode === 'tiles')) { e.preventDefault(); if (!e.repeat) this.onMenu?.('pick', +n[1] - 1); return; }
    if (!a) return;
    // buttons keep their native activation where the interface is a menu
    if ((this.mode === 'menu' || (this.mode === 'talk' && e.target?.dataset?.pick !== undefined)) && e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return;
    if (this.mode === 'menu' && a !== 'pause' && a !== 'act') return;
    if (this.mode === 'talk' && ['up', 'down', 'left', 'right'].includes(a)) { if (e.code.startsWith('Arrow')) { e.preventDefault(); this.onMenu?.('focus', a === 'up' || a === 'left' ? -1 : 1); } return; }
    e.preventDefault();
    if (e.repeat) return;
    if (a === 'act' && (this.mode === 'talk' || this.mode === 'menu')) { this.onMenu?.('next'); return; }
    this.press(a);
  }
  press(a) {
    if (MENU.has(a)) { this.onMenu?.(a); return; }
    if (a === 'sprint' && this.opts.toggleHold) this.latch = !this.latch;
    this.held.add(a); this.edge.add(a);
  }
  clear() { this.held.clear(); this.edge.clear(); this.lx = this.ly = 0; this.drag = null; this.pick = this.tile = -1; this.ptr = null; this.latch = false; this.touch.held.clear(); this.touch.x = this.touch.y = 0; this.resetTouch?.(); }
  isHeld(a) { return this.held.has(a) || this.touch.held.has(a) || !!this.pad?.held.has(a); }

  pollPad(dt) {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    let [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0); const [rx, ry] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const puzzle = ['tune', 'bridge', 'tiles'].includes(this.mode);
    const map = { 0: 'act', 7: 'sprint', 1: 'alt', 5: 'alt', 4: 'undo', 2: puzzle ? 'undo' : 'sprint', 6: 'sprint', 3: puzzle ? 'help' : 'give', 9: 'pause', 8: 'journal' };
    const held = new Set(), ui = !this.enabled || ['talk', 'menu'].includes(this.mode);
    if (!ui) { if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = -1; if (b(13)) y = 1; }
    for (let i = 0; i < 16; i++) {
      const on = b(i), hit = on && !this.padPrev[i]; this.padPrev[i] = on;
      if (!on) continue;
      if (hit) this.setDevice('pad');
      if (!this.enabled) { if (hit) this.onMenu?.('pad', i); continue; }
      if (ui) { if (hit) this.onMenu?.(i === 9 ? 'pause' : i === 0 ? 'next' : i === 3 && this.mode === 'talk' ? 'skip' : i === 2 ? 'give' : 'pad', i); continue; }
      const a = map[i]; if (!a) continue;
      held.add(a); if (hit) { this.press(a); this.held.delete(a); }
    }
    if (x || y || rx || ry) this.setDevice('pad');
    if (this.enabled && !ui) this.addLook(rx * T.stickRadPerS * dt, ry * T.stickRadPerS * 0.7 * dt);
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
    let sprint = this.opts.toggleHold ? this.latch : this.isHeld('sprint');
    if (this.touch.x || this.touch.y) { mx = this.touch.x; mz = this.touch.y; if (this.touch.far && this.mode === 'walk') sprint = true; }
    if (this.pad && (this.pad.x || this.pad.y)) { mx = this.pad.x; mz = this.pad.y; }
    if (this.mode === 'fly' && this.opts.invertFly) mz = -mz;
    const E = this.edge;
    const s = { ...NO_INPUT, mx, mz, yaw, act: this.isHeld('act') || E.has('act'), actP: E.has('act'), altP: E.has('alt'), helpP: E.has('help'), undoP: E.has('undo'), sprint, assist: this.device !== 'keys', pick: this.pick, tile: this.tile };
    if (this.ptr) { s.ptr = this.ptr; if (this.ptr.gone) this.ptr = null; else this.ptr = { ...this.ptr, fresh: false }; }
    this.edge.clear(); this.pick = this.tile = -1;
    return s;
  }
  tap(a) { this.edge.add(a); }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, lookZ = root.querySelector('#lookzone');
    let id = null, cx = 0, cy = 0; const R = T.touchStickPx;
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; this.touch.far = false; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
      this.touch.far = d > R * 1.4;
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.08);
    };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return;
      e.preventDefault(); this.setDevice('touch'); id = e.pointerId; cx = e.clientX; cy = e.clientY; this.capture_(zone, e);
      stick.style.transform = ''; const r = stick.getBoundingClientRect();
      stick.style.transform = `translate(${cx - r.left - r.width / 2}px,${cy - r.top - r.height / 2}px)`; stick.classList.add('on'); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
    let lid = null, lx = 0, ly = 0;
    const lreset = () => { lid = null; };
    lookZ.addEventListener('pointerdown', e => { if (lid !== null || !this.enabled) return; e.preventDefault(); lid = e.pointerId; lx = e.clientX; ly = e.clientY; this.capture_(lookZ, e); });
    lookZ.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; const dx = e.clientX - lx, dy = e.clientY - ly; this.addLook(dx * T.touchRadPerPx, dy * T.touchRadPerPx * 0.7); lx = e.clientX; ly = e.clientY; });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) lookZ.addEventListener(t, e => { if (e.pointerId === lid) lreset(); });
    const resets = (this.resets ||= []); resets.push(reset, lreset);
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null;
      const off = () => { pid = null; this.touch.held.delete(a); btn.setAttribute('aria-pressed', 'false'); };
      resets.push(off);
      btn.addEventListener('pointerdown', e => {
        e.preventDefault(); if (!this.enabled) return;
        this.setDevice('touch'); pid = e.pointerId; this.capture_(btn, e);
        btn.setAttribute('aria-pressed', 'true'); this.touch.held.add(a); this.press(a); this.held.delete(a);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) { this.press(a); this.held.delete(a); } });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
