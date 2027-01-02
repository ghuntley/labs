// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from '../core/tuning.js';
import { shapeStick } from '../core/body.js';

export const ACTIONS = [['up', 'Forward'], ['down', 'Back'], ['left', 'Left'], ['right', 'Right'], ['act', 'Action'], ['alt', 'Second action'], ['run', 'Run'],
  ['lookL', 'Turn camera left'], ['lookR', 'Turn camera right'], ['skip', 'Skip conversation'], ['aid', 'Give the crew a hand'], ['pause', 'Pause']];
export const DEFAULT_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  act: ['KeyE', 'Space', 'Enter'], alt: ['KeyQ', 'KeyF'], run: ['ShiftLeft', 'ShiftRight'], lookL: ['KeyZ'], lookR: ['KeyC'], skip: ['KeyX'], aid: ['KeyG'], pause: ['Escape', 'KeyP'],
};
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));
const MENU = new Set(['pause', 'aid', 'skip']), MOVES = new Set(['up', 'down', 'left', 'right', 'run']);

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false; this.mode = '';
    this.held = new Set(); this.edge = new Set(); this.order = []; this.lx = 0; this.ly = 0;
    this.touch = { x: 0, y: 0, held: new Set(), far: false }; this.padPrev = []; this.drag = null; this.runLock = false; this.wasHeld = false;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false)); addEventListener('blur', () => this.clear());
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.setDevice('touch'); }, true);
    this.attach(surface);
  }
  attach(surface) {
    surface.addEventListener('pointerdown', e => {
      if (!this.enabled) return;
      if (this.mode === 'talk') { this.edge.add('next'); return; }
      if (e.pointerType !== 'mouse' || this.mode !== 'play') return;
      this.setDevice('keys');
      try { surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      this.drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId, b: e.button };
      if (this.mouseActs) { const a = e.button === 2 ? 'alt' : 'act'; this.press(a); this.drag.sent = a; }
    });
    surface.addEventListener('pointermove', e => {
      if (this.freeAim && e.pointerType === 'mouse' && this.enabled && this.mode === 'play') { this.addLook((e.movementX || 0) * T.lookRadPerPx * 0.5, (e.movementY || 0) * T.lookRadPerPx * 0.5); return; }
      const d = this.drag; if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
      this.addLook(dx * T.lookRadPerPx, dy * T.lookRadPerPx);
    });
    const up = e => { const d = this.drag; if (!d || e.pointerId !== d.id) return; this.drag = null; if (d.sent) this.held.delete(d.sent); else if (d.moved < 8 && e.type === 'pointerup' && this.enabled && d.b === 0) this.tap('act'); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, up);
    surface.addEventListener('wheel', e => { if (this.enabled) this.zoom = (this.zoom || 0) + Math.sign(e.deltaY) * 0.1; }, { passive: true });
  }
  addLook(x, y) { const s = this.opts.sens || 1; this.lx += x * s; this.ly += y * s * (this.opts.invert ? -1 : 1); }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }
  label(a) { return this.device === 'pad' ? { act: 'A', alt: 'X', run: 'RT', skip: 'Y', aid: '↑', pause: '☰' }[a] || '' : keyName(this.opts.keys[a]?.[0]); }

  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    const a = this.actionFor(e.code);
    if (!down) { if (a) { this.held.delete(a); this.order = this.order.filter(o => o !== a); } return; }
    if (e.composedPath().some(n => n.matches?.('dialog,input,select,textarea'))) return;
    if (!this.enabled) { if (a === 'pause' && !e.repeat) this.onMenu?.('back'); return; }
    if (e.metaKey || e.altKey || e.ctrlKey) return;
    this.setDevice('keys');
    if (this.mode === 'choose' || this.mode === 'menu') {
      const n = /^(?:Digit|Numpad)([1-6])$/.exec(e.code);
      if (n) { e.preventDefault(); if (!e.repeat) this.onMenu?.('pick', +n[1] - 1); return; }
      if (a === 'up' || a === 'down' || a === 'left' || a === 'right') { e.preventDefault(); this.onMenu?.('nav', a === 'up' || a === 'left' ? -1 : 1); return; }
      if (a === 'act') { e.preventDefault(); if (!e.repeat) this.onMenu?.('ok'); return; }
    }
    if (!a) return;
    e.preventDefault(); if (e.repeat) return;
    this.press(a);
  }
  press(a) {
    if (MENU.has(a)) { this.onMenu?.(a); return; }
    if (a === 'run' && this.opts.toggleRun) { this.runLock = !this.runLock; return; }
    this.held.add(a); this.edge.add(a); this.order = this.order.filter(o => o !== a); this.order.push(a);
  }
  // A press on something specific in the HUD: { lane }, { key } or { cell, act }.
  send(o) { if (this.enabled && this.mode === 'play') this.direct = o; }
  tap(a) { if (MENU.has(a)) return this.onMenu?.(a); this.edge.add(a); }
  clear() { this.direct = null; this.held.clear(); this.edge.clear(); this.order = []; this.lx = this.ly = 0; this.drag = null; this.touch.held.clear(); this.touch.x = this.touch.y = 0; this.resetTouch?.(); }
  // Between walking, talking and choosing, movement keys still held down carry over.
  settle() {
    const keep = this.order.filter(a => MOVES.has(a));
    this.clear(); for (const a of keep) { this.held.add(a); this.order.push(a); }
  }
  isHeld(a) { return this.held.has(a) || this.touch.held.has(a) || !!this.pad?.held.has(a); }

  pollPad(dt) {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0), [rx, ry] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const map = { 0: 'act', 2: 'alt', 1: 'alt', 7: 'run', 10: 'run', 5: 'run', 6: 'alt', 12: 'aid', 9: 'pause' }, held = new Set();
    for (let i = 0; i < 16; i++) {
      const on = !!gp.buttons[i]?.pressed, hit = on && !this.padPrev[i]; this.padPrev[i] = on; if (!on) continue;
      if (hit) this.setDevice('pad');
      if (!this.enabled || this.mode === 'choose' || this.mode === 'menu') {
        if (hit) this.onMenu?.(i === 9 && this.enabled ? 'pause' : i === 0 ? 'ok' : i === 1 ? 'back' : 'nav', i === 12 || i === 14 ? -1 : i === 13 || i === 15 ? 1 : 0);
        continue;
      }
      if (this.mode === 'talk') { if (hit) { if (i === 0) this.edge.add('next'); else if (i === 3) this.onMenu?.('skip'); else if (i === 9) this.onMenu?.('pause'); } continue; }
      const a = map[i]; if (!a) continue; held.add(a); if (hit) this.tap(a);
    }
    if (x || y || rx || ry) this.setDevice('pad');
    if (this.enabled) this.addLook(rx * 2.6 * dt, ry * 1.8 * dt);
    this.pad = { x, y: -y, held };
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try { if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {}); else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s)); } catch { /* optional */ }
  }
  takeLook(dt) { const k = (this.held.has('lookR') ? 1 : 0) - (this.held.has('lookL') ? 1 : 0); const o = [this.lx + k * 2.2 * dt, this.ly]; this.lx = this.ly = 0; return o; }
  axis(neg, pos) { for (let i = this.order.length - 1; i >= 0; i--) { if (this.order[i] === neg) return -1; if (this.order[i] === pos) return 1; } return 0; }
  // Once per simulation step.
  read() {
    let x = this.axis('left', 'right'), y = this.axis('down', 'up');
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    let run = this.isHeld('run') || (this.opts.toggleRun && this.runLock);
    if (this.touch.x || this.touch.y) { x = this.touch.x; y = this.touch.y; if (this.touch.far) run = true; const g = Math.min(T.touchWalkGain, 1 / Math.hypot(x, y)); x *= g; y *= g; }
    if (this.pad && (this.pad.x || this.pad.y)) { x = this.pad.x; y = this.pad.y; }
    const E = this.edge, held = this.isHeld('act');
    const s = { x, y, act: E.has('act'), held: held || E.has('act'), up: this.wasHeld && !held, alt: E.has('alt'), altHeld: this.isHeld('alt'), run, next: E.has('next'), touch: this.device === 'touch' };
    if (this.direct) { Object.assign(s, this.direct); this.direct = null; }
    this.wasHeld = held; E.clear(); return s;
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, lookZ = root.querySelector('#lookzone');
    const cap = (el, id) => { try { el.setPointerCapture(id); } catch { /* synthetic */ } };
    let id = null, cx = 0, cy = 0; const R = 54;
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; this.touch.far = false; knob.style.transform = ''; stick.classList.remove('on'); stick.style.left = stick.style.top = ''; };
    zone.addEventListener('pointerdown', e => { if (id !== null || !this.enabled) return; e.preventDefault(); id = e.pointerId; cap(zone, id); cx = e.clientX; cy = e.clientY; stick.style.left = cx + 'px'; stick.style.top = cy + 'px'; stick.classList.add('on'); });
    zone.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return; let dx = e.clientX - cx, dy = e.clientY - cy; const l = Math.hypot(dx, dy);
      this.touch.far = l > R * 1.5; if (l > R) { dx *= R / l; dy *= R / l; }
      knob.style.transform = `translate(${dx}px,${dy}px)`; const [x, y] = shapeStick(dx / R, dy / R); this.touch.x = x; this.touch.y = -y;
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
    let lid = null, lx = 0, ly = 0, moved = 0, sent = false;
    const lreset = () => { lid = null; if (sent) { this.touch.held.delete('act'); sent = false; } };
    lookZ.addEventListener('pointerdown', e => {
      if (lid !== null || !this.enabled) return; e.preventDefault(); lid = e.pointerId; lx = e.clientX; ly = e.clientY; moved = 0; cap(lookZ, lid);
      if (this.tapActs) { sent = true; this.touch.held.add('act'); this.tap('act'); }
    });
    lookZ.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; const dx = e.clientX - lx, dy = e.clientY - ly; moved += Math.abs(dx) + Math.abs(dy); lx = e.clientX; ly = e.clientY; this.addLook(dx * T.touchLookRadPerPx, dy * T.touchLookRadPerPx * 0.7); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) lookZ.addEventListener(t, e => { if (e.pointerId !== lid) return; const was = sent; lreset(); if (!was && t === 'pointerup' && moved < 10) this.tap('act'); });
    const resets = [reset, lreset];
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null;
      const off = () => { pid = null; this.touch.held.delete(a); btn.classList.remove('on'); }; resets.push(off);
      btn.addEventListener('pointerdown', e => { e.preventDefault(); if (!this.enabled) return; pid = e.pointerId; cap(btn, pid); btn.classList.add('on'); this.touch.held.add(a); this.tap(a); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) this.tap(a); });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
