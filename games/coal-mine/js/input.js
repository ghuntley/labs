// Keyboard, mouse, touch and gamepad, folded into one set of actions.
import { T, clamp } from './tuning.js';

export const BINDS = {
  forward: ['KeyW', 'Walk forward'], back: ['KeyS', 'Walk back'], left: ['KeyA', 'Step left'], right: ['KeyD', 'Step right'],
  work: ['Space', 'Work (hold, release to strike)'], use: ['KeyF', 'Use / step back'], alt: ['KeyR', 'Split or knap a lump'],
  braceL: ['KeyQ', 'Brace left'], braceR: ['KeyE', 'Brace right'], steady: ['ShiftLeft', 'Grip both straps'],
  pack: ['Tab', 'Pack frame'], frame: ['KeyC', 'Set frame down / rest'], tea: ['KeyT', 'Drink tea'], signal: ['KeyG', 'Call out'],
  next: ['KeyX', 'Next lump in the face'],
};
export const defaultKeys = () => Object.fromEntries(Object.entries(BINDS).map(([k, v]) => [k, v[0]]));
const ALIAS = { ArrowUp: 'forward', ArrowDown: 'back', KeyI: 'pack', Enter: 'use', NumpadEnter: 'use', ShiftRight: 'steady', KeyB: 'pack' };

export function keyName(code) {
  if (!code) return '—';
  const map = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'Alt', Tab: 'Tab', Enter: 'Enter', Backquote: '`', CapsLock: 'Caps', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', Backspace: 'Bksp' };
  return map[code] || code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
}
// Bombadil and some virtual keyboards send only key or keyCode.
export function codeOf(e) {
  if (e.code) return e.code;
  const k = e.key || '';
  if (/^[a-z]$/i.test(k)) return 'Key' + k.toUpperCase();
  if (/^[0-9]$/.test(k)) return 'Digit' + k;
  if (k === ' ' || k === 'Spacebar') return 'Space';
  if (k === 'Shift') return 'ShiftLeft';
  if (k) return k;
  const c = e.keyCode;
  return c >= 65 && c <= 90 ? 'Key' + String.fromCharCode(c) : c === 32 ? 'Space' : c === 27 ? 'Escape' : c === 13 ? 'Enter' : c === 9 ? 'Tab' : '';
}

export function shape(x, y) {
  const r = Math.hypot(x, y);
  if (r < T.stickDeadRatio) return [0, 0];
  const m = Math.min(1, (r - T.stickDeadRatio) / (1 - T.stickDeadRatio)) ** T.stickPower;
  return [(x / r) * m, (y / r) * m];
}

const $ = (id) => document.getElementById(id);

export class Input {
  // h: { playing(), mode(), press(a), look(dx,dy), aimAt(x,y), aimBy(dx,dy), pause(), mute(), key(e) -> handled, device(kind), locked(bool) }
  constructor(settings, h) {
    this.s = settings; this.h = h;
    this.down = new Map(); // code -> action
    this.held = {}; this.order = 0; this.stamp = {};
    this.taps = {}; // actions pressed and released between frames still count once
    this.stick = [0, 0]; this.ptr = new Map();
    this.state = { mx: 0, mz: 0, work: false, use: false, alt: false, braceL: false, braceR: false, steady: false };
    this.locked = false; this.lockFailed = false; this.wantLock = false;
    this.canvas = $('scene');
    this.padPrev = []; this.padMove = [0, 0];
    this.device = 'keys';
    this.bindKeys(); this.bindMouse(); this.bindTouch();
    addEventListener('blur', () => this.clear());
  }
  setDevice(d) { if (d !== this.device) { this.device = d; this.h.device?.(d); } }
  actionFor(code) {
    for (const k in this.s.keys) if (this.s.keys[k] === code) return k;
    return ALIAS[code] || null;
  }
  set(a, on, src = 'k') {
    const set = (this.held[a] ||= new Set());
    const was = set.size > 0;
    if (on) set.add(src); else set.delete(src);
    if (on && !was) { this.stamp[a] = ++this.order; this.taps[a] = true; this.h.press(a); }
  }
  isDown(a) { return !!(this.held[a] && this.held[a].size); }
  clear() {
    this.down.clear(); this.held = {}; this.taps = {}; this.stick = [0, 0]; this.drag = null;
    for (const [id, p] of this.ptr) { try { p.el.releasePointerCapture(id); } catch { /* gone */ } }
    this.ptr.clear();
    for (const b of document.querySelectorAll('#touch [aria-pressed="true"]')) b.setAttribute('aria-pressed', 'false');
    this.restStick();
  }

  bindKeys() {
    addEventListener('keydown', (e) => {
      const code = codeOf(e);
      if (e.metaKey || ((e.ctrlKey || e.altKey) && !Object.values(this.s.keys).includes(code))) return;
      if (e.composedPath().some((n) => n.matches?.('input, select, textarea'))) { if (code === 'Escape') this.h.key(e, code); return; }
      this.setDevice('keys');
      if (this.h.key(e, code)) { e.preventDefault(); return; }
      if (!this.h.playing()) return;
      if (code === 'ArrowLeft' || code === 'ArrowRight') { if (!this.actionFor(code)) { e.preventDefault(); this.down.set(code, code === 'ArrowLeft' ? 'turnL' : 'turnR'); return; } }
      const a = this.actionFor(code);
      if (!a) return;
      e.preventDefault();
      if (e.repeat || this.down.has(code)) return;
      this.down.set(code, a);
      this.set(a, true, code);
    });
    addEventListener('keyup', (e) => {
      const code = codeOf(e), a = this.down.get(code);
      if (a) { this.down.delete(code); this.set(a, false, code); if (this.h.playing()) e.preventDefault(); }
    });
  }

  // ---- mouse look
  get canLock() { return this.s.mouseLock && !this.lockFailed && !!this.canvas.requestPointerLock && this.device !== 'touch'; }
  lock() {
    if (!this.canLock || this.locked || !this.h.playing()) return;
    this.wantLock = true;
    try {
      const r = this.canvas.requestPointerLock();
      if (r && r.catch) r.catch((err) => { this.wantLock = false; if (err && err.name !== 'SecurityError') this.lockFailed = true; else this.softFail(); });
    } catch { this.wantLock = false; this.softFail(); }
  }
  softFail() { this.fails = (this.fails || 0) + 1; if (this.fails > 2) this.lockFailed = true; }
  unlock() { this.wantLock = false; if (document.pointerLockElement) { this.releasing = true; document.exitPointerLock(); } }
  bindMouse() {
    const c = this.canvas;
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === c;
      if (this.locked) { this.fails = 0; if (!this.h.playing()) this.unlock(); }
      if (was && !this.locked) { const ours = this.releasing; this.releasing = false; this.clear(); if (!ours) this.h.lostLock?.(); }
      this.wantLock = false;
    });
    document.addEventListener('pointerlockerror', () => { this.wantLock = false; this.softFail(); });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('mousedown', (e) => {
      if (!this.h.playing() || performance.now() - (this.touchedAt || -1e9) < 800) return;
      this.setDevice('keys');
      e.preventDefault();
      const hew = this.h.mode() === 'hew';
      if (this.locked) {
        if (e.button === 0) this.set('work', true, 'm0');
        else if (e.button === 2) this.set(hew ? 'use' : 'steady', true, hew ? 'm2u' : 'm2');
        return;
      }
      if (hew) {
        if (e.button === 0) { this.h.aimAt(e.clientX, e.clientY, true); this.set('work', true, 'm0'); }
        else if (e.button === 2) this.set('use', true, 'm2u');
        return;
      }
      if (this.canLock && e.button === 0) { this.lock(); this.drag = { x: e.clientX, y: e.clientY, moved: 0, b: 0, pendingLock: true }; return; }
      this.drag = { x: e.clientX, y: e.clientY, moved: 0, b: e.button };
    });
    addEventListener('mousemove', (e) => {
      if (!this.h.playing()) return;
      const sens = this.s.sens * T.lookRadPerPx, iy = this.s.invert ? -1 : 1;
      if (this.locked) {
        const dx = clamp(e.movementX, -300, 300), dy = clamp(e.movementY, -300, 300);
        if (this.h.mode() === 'hew') this.h.aimBy(dx * 0.0028 * this.s.sens, -dy * 0.0028 * this.s.sens);
        else this.h.look(dx * sens * 0.6, dy * sens * 0.6 * iy);
        return;
      }
      if (this.h.mode() === 'hew') { if (e.target === c && performance.now() - (this.touchedAt || -1e9) > 800) this.h.aimAt(e.clientX, e.clientY, false); return; }
      if (this.drag) {
        const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
        this.drag.x = e.clientX; this.drag.y = e.clientY; this.drag.moved += Math.abs(dx) + Math.abs(dy);
        this.h.look(dx * sens * 1.3, dy * sens * 1.3 * iy);
      }
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.set('work', false, 'm0');
        // an unmoving click without capture is a plain "work"
        if (this.drag && this.drag.b === 0 && this.drag.moved < 6 && !this.drag.pendingLock && this.h.playing()) { this.set('work', true, 'mc'); this.set('work', false, 'mc'); }
      }
      if (e.button === 2) { this.set('steady', false, 'm2'); this.set('use', false, 'm2u'); }
      this.drag = null;
    });
  }

  // ---- touch
  restStick() { const s = $('stick'); s.classList.remove('on'); s.style.transform = ''; s.firstElementChild.style.transform = ''; }
  bindTouch() {
    const zone = $('stickzone'), stick = $('stick'), knob = stick.firstElementChild, look = $('look');
    const cap = (el, e, d) => { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } this.ptr.set(e.pointerId, { el, ...d }); };
    const seen = (e) => { this.touchedAt = performance.now(); if (e.pointerType !== 'mouse') this.setDevice('touch'); };
    zone.addEventListener('pointerdown', (e) => {
      seen(e); e.preventDefault();
      if ([...this.ptr.values()].some((p) => p.k === 'stick')) return;
      const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      // the stick comes to the thumb
      let ox = e.clientX, oy = e.clientY;
      if (Math.hypot(ox - cx, oy - cy) < r.width * 0.5) { ox = cx; oy = cy; }
      stick.style.transform = `translate(${ox - cx}px, ${oy - cy}px)`; stick.classList.add('on');
      cap(zone, e, { k: 'stick', ox, oy });
      move(e);
    });
    const move = (e) => {
      const p = this.ptr.get(e.pointerId); if (!p) return;
      if (p.k === 'stick') {
        let dx = e.clientX - p.ox, dy = e.clientY - p.oy; const R = T.stickRadiusPx, l = Math.hypot(dx, dy);
        if (l > R) { dx *= R / l; dy *= R / l; }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.stick = shape(dx / R, -dy / R);
      } else if (p.k === 'look' || p.k === 'btnlook') {
        const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.moved += Math.abs(dx) + Math.abs(dy);
        if (this.h.mode() === 'hew') { if (p.k === 'look') this.h.aimBy(dx * 0.006, -dy * 0.006); }
        else if (p.k === 'look' || p.moved > 14) this.h.look(dx * T.touchLookRadPerPx * this.s.sens, dy * T.touchLookRadPerPx * this.s.sens * (this.s.invert ? -1 : 1));
      }
    };
    const end = (e) => {
      const p = this.ptr.get(e.pointerId); if (!p) return;
      this.ptr.delete(e.pointerId);
      if (p.k === 'stick') { this.stick = [0, 0]; this.restStick(); }
      if (p.k === 'look' && e.type === 'pointerup' && p.moved < 12 && this.h.mode() === 'hew') this.h.aimAt(e.clientX, e.clientY, true);
      if (p.a) { p.el.setAttribute('aria-pressed', 'false'); this.set(p.a, false, 't' + e.pointerId); }
    };
    look.addEventListener('pointerdown', (e) => { seen(e); e.preventDefault(); cap(look, e, { k: 'look', x: e.clientX, y: e.clientY, moved: 0 }); });
    for (const el of [zone, look]) { el.addEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, end); }
    for (const b of document.querySelectorAll('#touch [data-a]')) {
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('pointerdown', (e) => {
        seen(e); e.preventDefault();
        if (!this.h.playing()) return;
        const a = b.dataset.a;
        cap(b, e, { k: a === 'work' ? 'btnlook' : 'btn', a, x: e.clientX, y: e.clientY, moved: 0 });
        b.setAttribute('aria-pressed', 'true');
        this.set(a, true, 't' + e.pointerId);
      });
      b.addEventListener('pointermove', move);
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, end);
      // keyboard / assistive activation
      b.addEventListener('click', (e) => { if (e.detail === 0 && this.h.playing()) { this.set(b.dataset.a, true, 'c'); this.set(b.dataset.a, false, 'c'); } });
    }
  }

  // ---- gamepad
  pollPad(dt) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null; for (const p of pads) if (p && p.connected && p.mapping === 'standard') { gp = p; break; }
    if (!gp) { this.padMove = [0, 0]; return; }
    const map = { 0: 'work', 1: 'use', 2: 'alt', 3: 'pack', 4: 'braceL', 5: 'braceR', 6: 'braceL', 7: 'work', 12: 'tea', 13: 'frame', 14: 'signal', 15: 'next', 9: 'pause', 8: 'pack' };
    this.padMove = shape(gp.axes[0], -gp.axes[1]);
    const [lx, ly] = shape(gp.axes[2], gp.axes[3]);
    if (this.padMove[0] || this.padMove[1] || lx || ly) this.setDevice('pad');
    if (this.h.playing()) {
      if (this.h.mode() === 'hew') { if (lx || ly) this.h.aimBy(lx * dt * 1.6, -ly * dt * 1.6); }
      else if (lx || ly) this.h.look(lx * dt * 2.6 * this.s.sens, ly * dt * 1.8 * this.s.sens * (this.s.invert ? -1 : 1));
    }
    gp.buttons.forEach((b, i) => {
      const on = b.pressed || b.value > 0.4, was = !!this.padPrev[i];
      if (on === was) return;
      this.padPrev[i] = on;
      if (on) this.setDevice('pad');
      const a = map[i]; if (!a) return;
      if (on && this.h.pad?.(a, i)) return;
      if (a === 'pause') return;
      if (on && !this.h.playing()) return;
      this.set(a, on, 'p' + i);
    });
    if (!this.h.playing()) this.h.padNav?.(this.padMove, gp, dt);
  }

  read(dt) {
    this.pollPad(dt);
    const s = this.state;
    const ax = (neg, pos) => { const n = this.isDown(neg), p = this.isDown(pos); return n && p ? (this.stamp[pos] > this.stamp[neg] ? 1 : -1) : (p ? 1 : 0) - (n ? 1 : 0); };
    let x = ax('left', 'right'), y = ax('back', 'forward');
    let tl = 0; for (const a of this.down.values()) { if (a === 'turnL') tl -= 1; if (a === 'turnR') tl += 1; }
    if (tl) { if (this.h.mode() === 'hew') x = x || tl; else this.h.look(tl * T.keyTurnRadPerSec * dt, 0); }
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    if (!x && !y) [x, y] = this.stick[0] || this.stick[1] ? this.stick : this.padMove;
    s.mx = x; s.mz = y;
    for (const a of ['work', 'use', 'alt', 'braceL', 'braceR', 'steady']) s[a] = this.isDown(a) || !!this.taps[a];
    s.touch = this.device === 'touch';
    return s;
  }
  consumed() { this.taps = {}; }
}
