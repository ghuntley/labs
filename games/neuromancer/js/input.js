// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from '../core/tuning.js';

export const ACTIONS = [['up', 'Forward / up'], ['down', 'Back / down'], ['left', 'Left'], ['right', 'Right'], ['act', 'Use / strike / fire'], ['alt', 'Shoot / cloak'], ['dash', 'Dodge / roll'], ['run', 'Run / boost'], ['walk', 'Walk / brake'], ['lookL', 'Turn camera left'], ['lookR', 'Turn camera right'], ['skip', 'Skip dialogue (hold)'], ['signal', 'Signal other players'], ['pause', 'Pause']];
export const DEFAULT_KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], act: ['KeyE', 'Enter', 'KeyJ'], alt: ['KeyF', 'KeyK'], dash: ['Space'], run: ['ShiftLeft', 'ShiftRight'], walk: ['KeyC', 'ControlLeft'], lookL: ['KeyQ'], lookR: ['KeyR'], skip: ['Tab', 'KeyX'], signal: ['KeyG'], pause: ['Escape', 'KeyP'] };
export const keyName = c => ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }[c] || String(c || '—').replace(/^(Key|Digit)/, ''));

export function shapeStick(x, y, dead = 0.18, curve = 1.5) {
  const m = Math.hypot(x, y); if (m < dead) return [0, 0];
  const k = Math.min(1, (m - dead) / (1 - dead)) ** curve / m; return [x * k, y * k];
}

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.held = new Map(); this.order = 0; this.edge = {}; this.look = [0, 0];
    this.touch = { x: 0, y: 0, held: new Set() }; this.mouseHeld = false; this.padPrev = {}; this.enabled = false; this.latch = false;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    // tablets with a keyboard attached report a fine pointer until touched
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.setDevice('touch'); }, true);
    this.bindSurface(surface);
  }
  bindSurface(surface) {
    let drag = null;
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') this.setDevice('touch');
      if (!this.enabled) return;
      if (e.pointerType === 'mouse' && e.button === 2) { this.press('alt'); this.held.delete('alt'); this.edge.click = true; return; }
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, touch: e.pointerType !== 'mouse' };
      try { surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      if (!drag.touch) { this.mouseHeld = true; if (this.ctx === 'run' || this.ctx === 'fight') { this.press('act'); this.held.delete('act'); drag.used = true; } }
    });
    surface.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      const k = T.mouseRadPerPx * (this.opts.sens || 1) * (drag.touch ? 2 : 1.6);
      this.look[0] += dx * k; this.look[1] += dy * k * (this.opts.invert ? -1 : 1);
    });
    const up = e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (e.type === 'pointerup' && !drag.used && drag.moved < 10 && this.enabled) { this.press('act'); this.held.delete('act'); this.edge.click = true; }
      drag = null; this.mouseHeld = false;
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, up);
    surface.addEventListener('contextmenu', e => e.preventDefault());
  }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }
  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    if (!this.enabled) { if (!down) { const a = this.actionFor(e.code); if (a) this.held.delete(a); } return; }
    if (e.composedPath().some(n => n instanceof Element && n.matches('dialog,input,select,textarea'))) return;
    if (down && !e.repeat) {
      const n = /^(Digit|Numpad)([1-4])$/.exec(e.code);
      if (n) { this.edge.pick = +n[2] - 1; e.preventDefault(); return; }
    }
    let a = this.actionFor(e.code); if (!a) return;
    if (e.code === 'Enter' && e.target instanceof HTMLButtonElement) return;
    e.preventDefault();
    if (a === 'dash' && ['say', 'task', 'failed', 'choose'].includes(this.ctx)) a = 'act';
    if (!down) { this.held.delete(a); if (this.actionFor(e.code) === 'dash') this.held.delete('act'); return; }
    if (e.repeat) return;
    this.setDevice('keys'); this.press(a);
  }
  press(a) {
    if (a === 'pause') { this.onPause?.(); return; }
    if (a === 'signal') { this.onSignal?.(); return; }
    this.held.set(a, ++this.order); this.edge[a] = true;
    const dir = { up: 0, right: 1, down: 2, left: 3 }[a];
    if (dir !== undefined) this.edge.dir = dir;
    if (a === 'run' && this.opts.toggleRun) this.latch = !this.latch;
  }
  clear() { this.held.clear(); this.touch.held.clear(); this.touch.x = this.touch.y = 0; this.mouseHeld = false; this.edge = {}; this.look = [0, 0]; this.latch = false; this.resetTouch?.(); }
  axis(n, p) { const a = this.held.get(n) || 0, b = this.held.get(p) || 0; return a === b ? 0 : b > a ? 1 : -1; }
  down(a) { return this.held.has(a) || this.touch.held.has(a) || !!this.pad?.b[a] || (a === 'act' && this.mouseHeld); }

  pollPad() {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    const [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0), [lx, ly] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const map = { 0: 'act', 2: 'alt', 1: 'dash', 7: 'act', 5: 'run', 9: 'pause', 3: 'skip', 8: 'signal', 12: 'up', 15: 'right', 13: 'down', 14: 'left' };
    const st = {};
    for (const i in map) {
      const on = b(+i); if (on) st[map[i]] = true;
      if (on && !this.padPrev[i]) { this.setDevice('pad'); if (this.enabled) { this.press(map[i]); this.held.delete(map[i]); } else this.onPadMenu?.(+i); }
      this.padPrev[i] = on;
    }
    if (b(6)) st.walk = true; if (b(10)) st.run = true;
    if (x || y || lx || ly) this.setDevice('pad');
    this.pad = { x, y: -y, lx, ly, b: st };
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try { if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {}); else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s)); } catch { /* optional */ }
  }
  takeLook(dt) {
    let [x, y] = this.look; this.look = [0, 0];
    x += this.axis('lookL', 'lookR') * T.stickLookRadS * dt;
    if (this.pad) { x += this.pad.lx * T.stickLookRadS * 1.2 * dt; y += this.pad.ly * T.stickLookRadS * 0.7 * dt * (this.opts.invert ? -1 : 1); }
    return [x, y];
  }
  // Once per simulation step; edges are consumed.
  read() {
    let mx = this.axis('left', 'right'), my = this.axis('down', 'up');
    if (mx && my) { mx *= Math.SQRT1_2 * 1.2; my *= Math.SQRT1_2 * 1.2; }
    if (this.touch.x || this.touch.y) { mx = this.touch.x; my = this.touch.y; }
    if (this.pad && (this.pad.x || this.pad.y)) { mx = this.pad.x; my = this.pad.y; }
    const e = this.edge; this.edge = {};
    const run = this.opts.toggleRun ? this.latch : this.down('run');
    return { mx, my, press: !!e.act, click: !!e.click, held: this.down('act'), alt: !!e.alt, dash: !!e.dash, run, walk: this.down('walk'), pick: e.pick ?? -1, dir: e.dir ?? -1,
      fire: this.down('act') || !!e.act, firePressed: !!e.act, boost: run, brake: this.down('walk'), roll: !!e.dash || !!e.alt, skip: this.down('skip') };
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, R = 56;
    let id = null, cx = 0, cy = 0;
    const place = () => { stick.style.transform = `translate(${cx - stick.offsetLeft - stick.offsetWidth / 2}px,${cy - stick.offsetTop - stick.offsetHeight / 2}px)`; };
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
      if (d > R) { cx += dx * (1 - R / d); cy += dy * (1 - R / d); dx = e.clientX - cx; dy = e.clientY - cy; place(); }
      knob.style.transform = `translate(${dx}px,${dy}px)`; [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.1, 1.2);
    };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return; e.preventDefault(); this.setDevice('touch');
      id = e.pointerId; cx = e.clientX; cy = e.clientY; try { zone.setPointerCapture(id); } catch { /* synthetic */ }
      stick.classList.add('on'); place(); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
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
