// Keyboard, mouse, gamepad and touch folded into the input the simulation reads.
import { T } from '../core/tuning.js';
import { IDLE } from '../core/game.js';

export const ACTIONS = [['up', 'Forward'], ['down', 'Back'], ['left', 'Left'], ['right', 'Right'], ['act', 'Act / hold / throw'], ['alt', 'Suspect (hold)'],
  ['dash', 'Dash / duck'], ['run', 'Run'], ['lookL', 'Turn left'], ['lookR', 'Turn right'], ['give', 'Send help'], ['skip', 'Skip dialogue'], ['journal', 'Dossier'], ['pause', 'Pause']];
export const DEFAULT_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  act: ['KeyE', 'Enter', 'KeyF'], alt: ['KeyQ', 'KeyR'], dash: ['Space'], run: ['ShiftLeft', 'ShiftRight'],
  lookL: ['KeyZ'], lookR: ['KeyC'], give: ['KeyG'], skip: ['KeyX'], journal: ['Tab', 'KeyJ'], pause: ['Escape', 'KeyP'],
};
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));
const MENU = new Set(['pause', 'journal', 'give', 'skip']);
const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const LANES = { KeyA: 0, KeyS: 1, KeyD: 2, KeyW: 1, KeyJ: 0, KeyK: 1, KeyL: 2, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 1, ArrowRight: 2, Digit1: 0, Digit2: 1, Digit3: 2 };

// How each task is driven.
//  walk: roam and look.  board: free cursor over clues.  point: click targets.  hold: hold or drag.  song, steer, fling.
export function schemeOf(t) {
  if (!t) return 'idle';
  return { link: 'board', grid: 'point', circuit: 'point', seance: 'hold', song: 'song', ride: 'steer', fling: 'fling' }[t.kind] || (t.d.look ? 'look' : 'walk');
}
const LOCKS = new Set(['walk', 'look', 'fling']), LOOKS = new Set(['walk', 'look', 'fling', 'board']);
const UI = new Set(['talk', 'choice', 'menu', 'idle', '']);

export function shapeStick(x, y, dz = T.stickDead) {
  const m = Math.hypot(x, y); if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** T.stickCurve / m; return [x * k, y * k];
}

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false; this.mode = ''; this.surface = surface; this.ctl = {};
    this.held = new Set(); this.edge = new Set(); this.latch = new Set(); this.lx = this.ly = 0; this.pick = null; this.picks = []; this.lane = -1; this.dir = null; this.aim = null; this.aimY = null; this.hover = null;
    this.touch = { x: 0, y: 0, held: new Set() }; this.padPrev = []; this.drag = null; this.resets = [];
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked; this.locked = document.pointerLockElement === surface;
      if (this.locked && (!this.enabled || !LOCKS.has(this.mode))) { this.release(); return; }
      if (was && !this.locked) { this.held.delete('act'); this.held.delete('alt'); if (!this.freeing && this.enabled && LOCKS.has(this.mode)) this.onMenu?.('pause'); }
      this.freeing = false;
    });
    this.bindSurface(surface);
  }
  get live() { return this.enabled && !UI.has(this.mode); }

  // The canvas (and the touch layer over it) take drags, taps and holds.
  bindSurface(el) {
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => {
      const touch = e.pointerType === 'touch';
      this.setDevice(touch ? 'touch' : 'keys');
      if (!this.enabled) return;
      if (this.mode === 'talk') { if (touch || e.button === 0) this.onMenu?.('next'); return; }
      if (!this.live || this.drag) return;
      if (!touch && e.button === 2) { this.press(this.mode === 'fling' ? 'dash' : 'alt'); return; }
      if (!touch && e.button !== 0) return;
      if (touch) e.preventDefault();
      this.capture_(el, e);
      const d = this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: 0, t: performance.now(), touch, used: false };
      const m = this.mode;
      if (m === 'song') { this.lane = Math.min(2, Math.max(0, Math.floor(e.clientX / innerWidth * 3))); d.used = true; }
      else if (m === 'hold') { this.aimY = this.yOf(e); d.used = true; }
      else if (m === 'point') { this.tapAt(e); d.used = true; }
      else if (this.locked) { this.press('act'); d.hold = true; }
      else if (!touch && LOCKS.has(m) && this.opts.lock) this.grab();
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerType !== 'touch') {
        this.hover = { x: e.clientX, y: e.clientY };
        if (this.locked) { if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) this.addLook(e.movementX * T.lookRadPerPx, e.movementY * T.lookRadPerPx); return; }
      }
      const d = this.drag; if (!d || d.hold || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
      if (this.mode === 'hold') { this.aimY = this.yOf(e); return; }
      if (this.mode === 'steer') {
        const sx = e.clientX - d.x0, sy = e.clientY - d.y0;
        if (Math.max(Math.abs(sx), Math.abs(sy)) > 28) { this.dir = Math.abs(sx) > Math.abs(sy) ? [Math.sign(sx), 0] : [0, Math.sign(sy)]; d.x0 = e.clientX; d.y0 = e.clientY; d.used = true; }
        return;
      }
      if (LOOKS.has(this.mode)) { const k = d.touch ? T.touchLookRadPerPx : T.lookRadPerPx * 1.6; this.addLook(dx * k, dy * k * (d.touch ? 0.8 : 1)); }
    });
    const up = e => {
      if (e.pointerType !== 'touch' && e.button === 2) { this.held.delete('alt'); this.held.delete('dash'); }
      const d = this.drag; if (!d || e.pointerId !== d.id) return; this.drag = null; this.aimY = null;
      if (d.hold) { this.held.delete('act'); return; }
      if (e.type !== 'pointerup' || d.used || !this.live || d.moved > T.tapPx) return;
      if (this.mode === 'steer') { const u = e.clientX / innerWidth; if (u < 0.33) this.dir = [-1, 0]; else if (u > 0.67) this.dir = [1, 0]; else this.edge.add('act'); return; }
      this.tapAt(e);
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, up);
    addEventListener('pointerup', e => { if (e.button === 2) { this.held.delete('alt'); this.held.delete('dash'); } });
  }
  yOf(e) { return this.toY ? this.toY(e.clientY) : 1 - e.clientY / innerHeight; }
  tapAt(e) {
    if (this.mode === 'fling') { this.aim = this.toAim?.(e.clientX, e.clientY) || null; this.edge.add('act'); return; }
    if (this.mode === 'walk' && this.ctl.hold) return;
    const id = this.toPick?.(e.clientX, e.clientY);
    if (id != null) { this.choose(id); return; }
    if (this.mode === 'point') { if (this.ctl.tapAny) this.edge.add('act'); return; }
    if (this.mode !== 'board' && this.ctl.act) this.edge.add('act');
  }
  setMode(m, ctl = {}) {
    this.ctl = ctl;
    if (m === this.mode) return;
    this.mode = m; this.clear();
    if (!LOCKS.has(m)) this.release();
  }
  grab() {
    const s = this.surface; if (!s.requestPointerLock || this.noLock || this.locked || !this.enabled || !LOCKS.has(this.mode)) return;
    const no = () => { this.noLock = true; setTimeout(() => { this.noLock = false; }, 2000); };
    try { s.requestPointerLock()?.catch?.(no); } catch { no(); }
  }
  release() { if (this.locked && document.pointerLockElement) { this.freeing = true; document.exitPointerLock(); } }
  capture_(el, e) { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } }
  addLook(x, y) { const s = this.opts.sens || 1; this.lx += x * s; this.ly += y * s * (this.opts.invert ? -1 : 1); }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }
  // Space dashes where there is a dash and acts everywhere else.
  resolve(a) { return a === 'dash' && !this.ctl.dash ? 'act' : a; }

  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    let a = this.actionFor(e.code);
    if (!down) { if (a) { this.held.delete(a); this.held.delete(this.resolve(a)); } return; }
    if (e.target instanceof Element && e.target.closest('dialog,input,select,textarea')) return;
    if (!this.enabled) { if (a === 'pause' && !e.repeat) this.onMenu?.('back'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    this.setDevice('keys');
    if (this.mode === 'song' && e.code in LANES) { e.preventDefault(); if (!e.repeat) this.lane = LANES[e.code]; return; }
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (n && this.mode === 'choice') { e.preventDefault(); if (!e.repeat) this.onMenu?.('pick', +n[1] - 1); return; }
    if (!a) return;
    if (UI.has(this.mode)) {
      a = this.resolve(a);
      if ((this.mode === 'menu' || this.mode === 'choice') && e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return;
      if (this.mode === 'menu' && a !== 'pause' && a !== 'act') return;
      if (DIRS[a]) { if (this.mode === 'choice' || e.code.startsWith('Arrow')) { e.preventDefault(); this.onMenu?.('focus', DIRS[a][0] + DIRS[a][1]); } return; }
      e.preventDefault(); if (e.repeat) return;
      if (a === 'act') this.onMenu?.('next'); else if (MENU.has(a)) this.onMenu?.(a);
      return;
    }
    e.preventDefault();
    if (e.repeat) return;
    this.press(this.resolve(a));
  }
  press(a) {
    if (MENU.has(a)) { this.onMenu?.(a); return; }
    if (DIRS[a]) this.dir = DIRS[a];
    if (this.toggles(a)) { if (this.latch.has(a)) this.latch.delete(a); else this.latch.add(a); }
    if (a === 'act' && this.mode === 'song') this.anyLane = true;
    this.held.add(a); this.edge.add(a);
  }
  toggles(a) { return (a === 'act' && this.ctl.sticky && this.device === 'touch') || this.opts.toggleHold && ((a === 'act' && this.ctl.hold && this.mode !== 'hold') || (a === 'alt' && this.ctl.alt === 'Suspect')); }
  clear() {
    this.held.clear(); this.edge.clear(); this.latch.clear(); this.lx = this.ly = 0; this.drag = null; this.pick = null; this.picks = []; this.lane = -1; this.dir = null; this.aim = null; this.aimY = null; this.anyLane = false;
    this.touch.held.clear(); this.touch.x = this.touch.y = 0; for (const f of this.resets) f();
  }
  isHeld(a) { return this.toggles(a) ? this.latch.has(a) : this.held.has(a) || this.touch.held.has(a) || !!this.pad?.held.has(a); }

  pollPad(dt) {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    let [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0); const [rx, ry] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const map = { 0: 'act', 7: 'act', 6: 'alt', 2: 'alt', 1: 'dash', 5: 'dash', 10: 'run', 4: 'run', 3: 'give', 9: 'pause', 8: 'journal', 14: 'left', 15: 'right', 12: 'up', 13: 'down' };
    const held = new Set();
    for (let i = 0; i < 16; i++) {
      const on = b(i), hit = on && !this.padPrev[i]; this.padPrev[i] = on;
      if (!on) continue;
      if (hit) this.setDevice('pad');
      if (!this.enabled) { if (hit) this.onMenu?.('pad', i); continue; }
      if (!this.live) { if (hit) this.onMenu?.(i === 9 ? 'pause' : i === 0 ? 'next' : i === 3 && this.mode === 'talk' ? 'skip' : i === 2 ? 'give' : 'pad', i); continue; }
      if (this.mode === 'song' && hit && i !== 9) { const l = { 14: 0, 2: 0, 4: 0, 12: 1, 13: 1, 0: 1, 3: 1, 15: 2, 1: 2, 5: 2 }[i]; if (l != null) this.lane = l; continue; }
      const a = map[i] && this.resolve(map[i]); if (!a) continue;
      held.add(a); if (hit) { this.press(a); this.held.delete(a); }
    }
    if (x || y || rx || ry) this.setDevice('pad');
    if (this.live) {
      const f = Math.abs(x) > 0.6 ? (x > 0 ? 'right' : 'left') : Math.abs(y) > 0.6 ? (y > 0 ? 'down' : 'up') : null;
      if (f && f !== this.flick) this.dir = DIRS[f];
      this.flick = f;
      if (held.has('left')) x = -1; if (held.has('right')) x = 1; if (held.has('up')) y = -1; if (held.has('down')) y = 1;
      if (LOOKS.has(this.mode)) this.addLook(rx * T.padTurnRadS * dt, ry * T.padTurnRadS * 0.7 * dt);
    }
    this.pad = { x, y: -y, held };
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try {
      if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {});
      else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s));
    } catch { /* optional */ }
  }

  // Once per simulation step.
  read(dt) {
    let mx = (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0), my = (this.held.has('up') ? 1 : 0) - (this.held.has('down') ? 1 : 0);
    let run = this.isHeld('run');
    if (this.touch.x || this.touch.y) { mx = this.touch.x; my = this.touch.y; if (this.touch.far) run = true; }
    if (this.pad && (this.pad.x || this.pad.y)) { mx = this.pad.x; my = this.pad.y; }
    let lx = this.lx + ((this.held.has('lookR') ? 1 : 0) - (this.held.has('lookL') ? 1 : 0)) * T.keyTurnRadS * dt, ly = this.ly;
    if (this.mode === 'look' || this.mode === 'fling') { lx += mx * T.keyTurnRadS * 0.7 * dt; ly -= my * T.keyTurnRadS * 0.5 * dt; mx = my = 0; }
    const E = this.edge;
    const s = { ...IDLE, mx, my, lookX: lx, lookY: ly, act: E.has('act'), actHeld: this.isHeld('act') || E.has('act'), alt: E.has('alt'), altHeld: this.isHeld('alt') || E.has('alt'),
      dash: E.has('dash'), run, pick: this.pick, lane: this.lane, dir: this.dir, aim: this.aim, aimY: this.aimY,
      assist: this.device !== 'keys' || !!this.aim, mouse: this.device === 'keys' && !this.aim, anyLane: this.anyLane, keysCycle: this.mode === 'board' };
    if (this.mode === 'board') { s.mx = s.my = 0; if (this.dir) s.lookX = s.lookY = 0; }
    E.clear(); this.lx = this.ly = 0; this.pick = this.picks.length ? this.picks.shift() : null; this.lane = -1; this.dir = null; this.aim = null; this.anyLane = false;
    return s;
  }
  tap(a) { this.edge.add(a); }
  // Picks made within one frame are taken one per step.
  choose(i) { if (this.pick == null) this.pick = i; else if (this.picks.length < 4) this.picks.push(i); }

  bindButton(btn, a) {
    let pid = null;
    const off = () => { pid = null; this.touch.held.delete(a); btn.classList.remove('down'); };
    btn.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); if (!this.live) return;
      if (e.pointerType === 'touch') this.setDevice('touch');
      pid = e.pointerId; this.capture_(btn, e); btn.classList.add('down');
      if (a.startsWith('lane')) { this.lane = +a[4]; return; }
      if (a === 'left' || a === 'right') { this.dir = DIRS[a]; return; }
      this.touch.held.add(a); this.press(a); this.held.delete(a);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
    btn.addEventListener('click', e => { if (e.detail === 0 && this.live) { if (a.startsWith('lane')) this.lane = +a[4]; else { this.press(a); this.held.delete(a); } } });
    this.resets.push(off);
  }
  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild;
    let id = null, cx = 0, cy = 0, moved = 0, t0 = 0; const R = T.touchStickPx;
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; this.touch.far = false; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); moved = Math.max(moved, d);
      this.touch.far = d > R * 1.5;
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.1);
    };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.live) return;
      e.preventDefault(); this.setDevice('touch'); id = e.pointerId; cx = e.clientX; cy = e.clientY; moved = 0; t0 = performance.now(); this.capture_(zone, e);
      stick.style.transform = ''; const r = stick.getBoundingClientRect();
      stick.style.transform = `translate(${cx - r.left - r.width / 2}px,${cy - r.top - r.height / 2}px)`; stick.classList.add('on'); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => {
      if (e.pointerId !== id) return;
      if (t === 'pointerup' && moved < T.tapPx && performance.now() - t0 < T.tapS * 1000 && this.live) { const p = this.toPick?.(e.clientX, e.clientY); if (p != null) this.pick = p; }
      reset();
    });
    this.resets.push(reset);
    this.bindSurface(root.querySelector('#lookzone'));
    for (const btn of root.querySelectorAll('[data-act]')) this.bindButton(btn, btn.dataset.act);
  }
}
