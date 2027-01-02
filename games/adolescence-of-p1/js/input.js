// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from '../core/tuning.js';

export const ACTIONS = [['up', 'Forward / up'], ['down', 'Back / down'], ['left', 'Left'], ['right', 'Right'], ['a', 'Use / act / next line'], ['b', 'Burst / dodge / hear again'], ['run', 'Run'], ['lookL', 'Turn camera left'], ['lookR', 'Turn camera right'], ['skip', 'Skip dialogue (hold)'], ['signal', 'Signal other players'], ['pause', 'Pause']];
export const DEFAULT_KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], a: ['KeyE', 'Enter', 'KeyJ'], b: ['Space', 'KeyF', 'KeyK'], run: ['ShiftLeft', 'ShiftRight'], lookL: ['KeyQ'], lookR: ['KeyR'], skip: ['Tab', 'KeyX'], signal: ['KeyG'], pause: ['Escape', 'KeyP'] };
export const keyName = c => ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }[c] || String(c || '—').replace(/^(Key|Digit)/, ''));
const DIRS = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] };

export function shapeStick(x, y, dead = T.stickDead, curve = T.stickCurve) {
  const m = Math.hypot(x, y); if (m < dead) return [0, 0];
  const k = Math.min(1, (m - dead) / (1 - dead)) ** curve / m; return [x * k, y * k];
}

export class Input {
  constructor(opts) {
    this.opts = opts; this.held = new Map(); this.order = 0; this.edge = {}; this.look = [0, 0];
    this.touch = { x: 0, y: 0, held: new Set() }; this.padPrev = {}; this.enabled = false; this.ctx = ''; this.spaceActs = true; this.ptr = null; this.navPrev = '';
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.setDevice('touch'); }, true);
  }
  // ctx: 'look' drags the camera, 'tap' presses at once, 'pick' picks on release, 'point' steers toward the pointer, 'fight' swings on click.
  bindSurface(surface) {
    let drag = null;
    surface.addEventListener('pointerdown', e => {
      if (!this.enabled || drag) return;
      const mouse = e.pointerType === 'mouse';
      if (mouse && e.button === 2) { this.press('b'); this.held.delete('b'); return; }
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, mouse };
      try { surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      this.ptr = [e.clientX, e.clientY];
      if (this.ctx === 'tap' || (this.ctx === 'fight' && mouse)) { this.press('a'); this.held.delete('a'); drag.used = true; this.mouseHeld = true; }
      if (this.ctx === 'point') { drag.used = true; this.pointing = true; }
    });
    surface.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse') this.hover = [e.clientX, e.clientY];
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy); this.ptr = [e.clientX, e.clientY];
      if (this.ctx === 'look') { const k = T.mouseRadPerPx * (this.opts.sens || 1) * (drag.mouse ? 1.6 : 2); this.look[0] += dx * k; this.look[1] += dy * k * (this.opts.invert ? -1 : 1); }
    });
    const up = e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (e.type === 'pointerup' && !drag.used && drag.moved < 14 && this.enabled) {
        if (this.ctx === 'pick') this.edge.tap = [e.clientX, e.clientY];
        else if (this.ctx !== 'fight' && this.ctx !== 'move') { this.edge.a = true; this.edge.click = true; }
      }
      drag = null; this.mouseHeld = false; this.pointing = false;
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, up);
    surface.addEventListener('contextmenu', e => e.preventDefault());
  }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }
  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    let a = this.actionFor(e.code);
    if (!down) { if (a) { this.held.delete(a); if (e.code === 'Space') { this.held.delete('a'); this.held.delete('b'); } } return; }
    if (!this.enabled) return;
    if (e.composedPath().some(n => n instanceof Element && n.matches('dialog,input,select,textarea'))) return;
    const n = /^(Digit|Numpad)([1-6])$/.exec(e.code);
    if (n) { if (!e.repeat) this.edge.pick = +n[2] - 1; e.preventDefault(); return; }
    if (!a) return;
    if (e.code === 'Enter' && e.target instanceof HTMLButtonElement) return;
    e.preventDefault();
    if (e.code === 'Space' && a === 'b' && this.spaceActs) a = 'a';
    if (e.repeat) { if (DIRS[a] && this.ctx === 'pick') this.edge.nav = DIRS[a]; return; }
    this.setDevice('keys'); this.press(a);
  }
  press(a) {
    if (a === 'pause') { this.onPause?.(); return; }
    if (a === 'signal') { this.onSignal?.(); return; }
    this.held.set(a, ++this.order); this.edge[a] = true;
    if (DIRS[a]) this.edge.nav = DIRS[a];
  }
  clear() { this.held.clear(); this.touch.held.clear(); this.touch.x = this.touch.y = 0; this.mouseHeld = false; this.pointing = false; this.edge = {}; this.look = [0, 0]; this.resetTouch?.(); }
  axis(n, p) { const a = this.held.get(n) || 0, b = this.held.get(p) || 0; return a === b ? 0 : b > a ? 1 : -1; }
  down(a) { return this.held.has(a) || this.touch.held.has(a) || !!this.pad?.b[a] || (a === 'a' && !!this.mouseHeld); }

  pollPad() {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    const [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0), [lx, ly] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const map = { 0: 'a', 1: 'b', 2: 'b', 7: 'a', 5: 'run', 9: 'pause', 3: 'skip', 8: 'signal', 12: 'up', 15: 'right', 13: 'down', 14: 'left' }, st = {};
    for (const i in map) {
      const on = b(+i); if (on) st[map[i]] = true;
      if (on && !this.padPrev[i]) { this.setDevice('pad'); if (this.enabled) { this.press(map[i]); this.held.delete(map[i]); } else this.onPadMenu?.(+i); }
      this.padPrev[i] = on;
    }
    if (b(10)) st.run = true;
    const nav = Math.hypot(x, y) > 0.5 ? (Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up')) : '';
    if (nav && nav !== this.navPrev && this.enabled) this.edge.nav = DIRS[nav]; this.navPrev = nav;
    if (x || y || lx || ly) this.setDevice('pad');
    this.pad = { x, y: -y, lx, ly, b: st };
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try { if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {}); else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s)); } catch { /* optional */ }
  }
  takeLook(dt) {
    let [x, y] = this.look; this.look = [0, 0];
    x += this.axis('lookL', 'lookR') * T.keyLookRadS * dt;
    if (this.pad) { x += this.pad.lx * T.keyLookRadS * 1.2 * dt; y += this.pad.ly * T.keyLookRadS * 0.7 * dt * (this.opts.invert ? -1 : 1); }
    return [x, y];
  }
  // Once per simulation step; edges are consumed.
  read() {
    let mx = this.axis('left', 'right'), my = this.axis('down', 'up');
    if (mx && my) { mx *= Math.SQRT1_2; my *= Math.SQRT1_2; }
    let run = this.down('run');
    if (this.touch.x || this.touch.y) { mx = this.touch.x; my = this.touch.y; if (this.touch.far) run = true; }
    if (this.pad && (this.pad.x || this.pad.y)) { mx = this.pad.x; my = this.pad.y; }
    const e = this.edge; this.edge = {};
    return { mx, my, a: this.down('a'), b: this.down('b'), aP: !!e.a, bP: !!e.b, pick: e.pick ?? -1, nav: e.nav || null, at: null, run, click: !!e.click, tap: e.tap || null, skip: this.down('skip') };
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, R = 56;
    let id = null, cx = 0, cy = 0, t0 = 0, moved = 0;
    const place = () => { stick.style.left = cx + 'px'; stick.style.top = cy + 'px'; };
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; this.touch.far = false; knob.style.transform = ''; stick.style.left = stick.style.top = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); moved = Math.max(moved, d);
      this.touch.far = d > R * 1.5;
      if (d > R * 1.8) { cx += dx * (1 - R * 1.8 / d); cy += dy * (1 - R * 1.8 / d); place(); }
      const k = d > R ? R / d : 1; dx = (e.clientX - cx) * k; dy = (e.clientY - cy) * k;
      knob.style.transform = `translate(${dx}px,${dy}px)`; [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.1, 1.2);
    };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return; e.preventDefault(); this.setDevice('touch');
      id = e.pointerId; cx = e.clientX; cy = e.clientY; t0 = performance.now(); moved = 0; try { zone.setPointerCapture(id); } catch { /* synthetic */ }
      stick.classList.add('on'); place(); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId !== id) return; if (t === 'pointerup' && moved < 10 && performance.now() - t0 < 300 && this.ctx === 'look') { this.edge.a = true; this.edge.click = true; } reset(); });
    const resets = [reset];
    for (const btn of document.querySelectorAll('[data-act]')) {
      let a = btn.dataset.act, pid = null;
      const off = () => { pid = null; this.touch.held.delete(a); btn.classList.remove('on'); };
      resets.push(off);
      btn.addEventListener('pointerdown', e => {
        e.preventDefault(); if (!this.enabled) return; if (e.pointerType === 'touch') this.setDevice('touch');
        a = btn.dataset.act; pid = e.pointerId; try { btn.setPointerCapture(pid); } catch { /* synthetic */ }
        btn.classList.add('on'); this.touch.held.add(a); this.press(a); this.held.delete(a);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) { this.press(btn.dataset.act); this.held.delete(btn.dataset.act); } });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
