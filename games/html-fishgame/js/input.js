// Keyboard, mouse, touch and gamepad folded into one set of actions.
import { T } from './tuning.js';
import { clamp } from './util.js';

export const BINDS = {
  forward: ['KeyW', 'Walk forward'], back: ['KeyS', 'Walk back'], left: ['KeyA', 'Step / lean left'], right: ['KeyD', 'Step / lean right'],
  fire: ['KeyJ', 'Cast, hook, reel, fire'], aim: ['KeyK', 'Aim down sights'], jump: ['Space', 'Jump'], dash: ['ShiftLeft', 'Dodge'],
  use: ['KeyE', 'Interact'], reload: ['KeyR', 'Reload / reel in'], swap: ['KeyQ', 'Swap rod and gun'], next: ['KeyX', 'Next gun'],
  frenzy: ['KeyF', 'Feeding frenzy'], log: ['Tab', 'Catch log and map'], emote: ['KeyG', 'Wave'], mute: ['KeyM', 'Mute'],
};
const ALIAS = { ShiftRight: 'dash', KeyC: 'dash', KeyL: 'log', Enter: 'fire', NumpadEnter: 'fire', Digit1: 'rod', Digit2: 'g0', Digit3: 'g1', Digit4: 'g2', Digit5: 'g3', Digit6: 'g4', ArrowLeft: 'turnL', ArrowRight: 'turnR', ArrowUp: 'turnU', ArrowDown: 'turnD' };
export const defaultKeys = () => Object.fromEntries(Object.entries(BINDS).map(([k, v]) => [k, v[0]]));

const PAD = { 0: 'jump', 1: 'dash', 2: 'reload', 3: 'swap', 4: 'use', 5: 'frenzy', 6: 'aim', 7: 'fire', 8: 'log', 9: 'pause', 10: 'dash', 12: 'emote', 13: 'use', 14: 'next', 15: 'next' };
export const PAD_NAMES = { move: 'L-stick', look: 'R-stick', fire: 'RT', aim: 'LT', jump: 'A', dash: 'B', reload: 'X', swap: 'Y', use: 'LB', frenzy: 'RB', log: 'View', emote: 'D↑', next: 'D→', pause: 'Menu', left: 'L←', right: 'L→' };
export const TOUCH_NAMES = { move: 'Left thumb', look: 'Drag', fire: 'Big button', aim: 'Aim', jump: 'Jump', dash: 'Dodge', reload: 'Reload', swap: 'Swap', use: 'Tap', frenzy: 'Frenzy', log: 'Log', emote: 'Wave', next: 'Gun', pause: 'II', left: '◀', right: '▶' };

export function keyName(code) {
  if (!code) return '—';
  const map = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'Alt', AltRight: 'R-Alt', Tab: 'Tab', Enter: 'Enter', Backquote: '`', CapsLock: 'Caps', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', Backspace: 'Bksp' };
  return map[code] || code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
}
// Some virtual keyboards send only key or keyCode.
export function codeOf(e) {
  if (e.code) return e.code;
  const k = e.key || '';
  if (/^[a-z]$/i.test(k)) return 'Key' + k.toUpperCase();
  if (/^[0-9]$/.test(k)) return 'Digit' + k;
  if (k === ' ' || k === 'Spacebar') return 'Space';
  if (k === 'Shift') return 'ShiftLeft';
  if (k === 'Esc') return 'Escape';
  if (k && k !== 'Unidentified') return k;
  const c = e.keyCode;
  return c >= 65 && c <= 90 ? 'Key' + String.fromCharCode(c) : c >= 48 && c <= 57 ? 'Digit' + (c - 48) : { 32: 'Space', 27: 'Escape', 13: 'Enter', 9: 'Tab', 16: 'ShiftLeft', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown' }[c] || '';
}

export function shape(x, y, curve = T.stickCurve) {
  const r = Math.hypot(x, y);
  if (r < T.stickDeadK) return [0, 0];
  const m = Math.min(1, (r - T.stickDeadK) / (1 - T.stickDeadK)) ** curve;
  return [(x / r) * m, (y / r) * m];
}

const $ = id => document.getElementById(id);

export class Input {
  // h: playing(), press(a), look(dx, dy, soft), key(code, e) -> handled, device(d), lostLock(), padMenu(i), padNav(x, y, dt)
  constructor(prefs, h) {
    this.s = prefs; this.h = h; this.canvas = $('scene');
    this.down = new Map(); this.held = {}; this.taps = {}; this.stamp = {}; this.order = 0;
    this.ptr = new Map(); this.stick = [0, 0]; this.padMove = [0, 0]; this.padPrev = [];
    this.state = { mx: 0, mz: 0, fire: false, aim: false, jump: false };
    this.locked = false; this.lockFailed = false; this.aimLatch = false; this.fireLatch = false; this.touchedAt = -1e9;
    this.device = matchMedia?.('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches ? 'touch' : 'keys';
    this.bindKeys(); this.bindMouse(); this.bindTouch();
    addEventListener('blur', () => this.clear());
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { this.touchedAt = performance.now(); this.setDevice('touch'); } }, true);
  }
  setDevice(d) { if (d !== this.device) { this.device = d; this.h.device?.(d); } }
  actionFor(code) { for (const k in this.s.keys) if (this.s.keys[k] === code) return k; return ALIAS[code] || null; }
  label(a) {
    if (this.device === 'touch') return TOUCH_NAMES[a] || a;
    if (this.device === 'pad') return PAD_NAMES[a] || a;
    const k = c => keyName(this.s.keys[c]);
    if (a === 'move') return ['forward', 'left', 'back', 'right'].map(k).join(' ');
    if (a === 'look') return this.canLock ? 'Mouse' : 'Drag / ← →';
    if (a === 'fire') return 'Click';
    if (a === 'aim') return 'Right click';
    if (a === 'pause') return 'Esc';
    return k(a);
  }

  set(a, on, src = 'k') {
    const set = (this.held[a] ||= new Set()), was = set.size > 0;
    if (on) set.add(src); else set.delete(src);
    if (on && !was) {
      this.stamp[a] = ++this.order; this.taps[a] = true;
      if (a === 'aim' && (this.s.toggleAim || src[0] === 't')) this.aimLatch = !this.aimLatch;
      if (a === 'fire' && this.s.toggleHold && this.h.canLatch?.()) this.fireLatch = !this.fireLatch;
      this.h.press(a);
    }
  }
  isDown(a) { return !!(this.held[a] && this.held[a].size); }
  clear() {
    this.down.clear(); this.held = {}; this.taps = {}; this.stick = [0, 0]; this.drag = null; this.aimLatch = false; this.fireLatch = false;
    const ps = [...this.ptr]; this.ptr.clear();
    for (const [id, p] of ps) { try { p.el.releasePointerCapture(id); } catch { /* gone */ } }
    for (const b of document.querySelectorAll('#touch .on')) b.classList.remove('on');
    this.restStick();
  }

  bindKeys() {
    addEventListener('keydown', e => {
      const code = codeOf(e);
      if (this.capture) { e.preventDefault(); e.stopPropagation(); const c = this.capture; this.capture = null; c(code === 'Escape' ? null : code); return; }
      if (e.metaKey || ((e.ctrlKey || e.altKey) && !Object.values(this.s.keys).includes(code))) return;
      const field = e.composedPath().some(n => n.matches?.('input:not([type=range]):not([type=checkbox]), select, textarea'));
      if (field && code !== 'Escape') return;
      if (this.h.playing() || !['Enter', 'Space', 'Tab'].includes(code)) { if (this.device !== 'touch' || this.h.playing()) this.setDevice('keys'); }
      if (!e.repeat && this.h.key(code, e, this.actionFor(code))) { e.preventDefault(); return; }
      if (!this.h.playing()) return;
      const a = this.actionFor(code); if (!a) return;
      e.preventDefault();
      if (e.repeat || this.down.has(code)) return;
      this.down.set(code, a); this.set(a, true, code);
    });
    addEventListener('keyup', e => {
      const code = codeOf(e), a = this.down.get(code);
      if (a) { this.down.delete(code); this.set(a, false, code); if (this.h.playing()) e.preventDefault(); }
    });
  }

  // ---- mouse
  get canLock() { return this.s.mouseLock && !this.lockFailed && !!this.canvas.requestPointerLock && this.device !== 'touch'; }
  lock() {
    if (!this.canLock || this.locked || !this.h.playing()) return;
    try {
      const r = this.canvas.requestPointerLock();
      if (r && r.catch) r.catch(err => { if (err && err.name !== 'SecurityError') this.lockFailed = true; else this.softFail(); });
    } catch { this.softFail(); }
  }
  softFail() { if (this.everLocked) return; this.fails = (this.fails || 0) + 1; if (this.fails > 2) { this.lockFailed = true; this.h.device?.(this.device); } }
  unlock() { if (document.pointerLockElement) { this.releasing = true; document.exitPointerLock(); } }
  bindMouse() {
    const c = this.canvas;
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked; this.locked = document.pointerLockElement === c;
      if (this.locked) { this.everLocked = true; this.fails = 0; this.lockAt = performance.now(); if (!this.h.playing()) this.unlock(); }
      if (was && !this.locked) { const ours = this.releasing; this.releasing = false; this.clear(); if (!ours) this.h.lostLock?.(); }
      document.body.classList.toggle('locked', this.locked);
    });
    document.addEventListener('pointerlockerror', () => this.softFail());
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('mousedown', e => {
      if (!this.h.playing() || performance.now() - this.touchedAt < 800) return;
      this.setDevice('keys'); e.preventDefault(); document.activeElement?.blur?.();
      if (!this.locked) {
        this.drag = { x: e.clientX, y: e.clientY };
        if (this.canLock && e.button === 0) {
          this.lock();
          // the click that captures the mouse only captures it, unless capture keeps failing
          if (this.everLocked && !this.grabbed) { this.grabbed = true; return; }
        }
        if (e.button === 2) return; // right-drag looks around without capture
      }
      if (e.button === 0) this.set('fire', true, 'm0'); else if (e.button === 2) this.set('aim', true, 'm2');
    });
    addEventListener('mousemove', e => {
      if (!this.h.playing()) return;
      const k = this.s.sens * T.lookRadPerPx, iy = this.s.invert ? -1 : 1;
      if (this.locked) {
        if (Math.abs(e.movementX) > 600 || Math.abs(e.movementY) > 600) return; // spurious spike some browsers emit
        this.h.look(e.movementX * k, e.movementY * k * iy, false);
      } else if (this.drag) {
        const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y; this.drag.x = e.clientX; this.drag.y = e.clientY;
        this.h.look(dx * k * 1.8, dy * k * 1.8 * iy, false);
      }
    });
    addEventListener('mouseup', e => {
      if (e.button === 0) { this.set('fire', false, 'm0'); this.grabbed = false; }
      if (e.button === 2) this.set('aim', false, 'm2');
      if (!e.buttons) this.drag = null;
    });
    c.addEventListener('wheel', e => {
      if (!this.h.playing()) return; e.preventDefault();
      const now = performance.now(); if (Math.abs(e.deltaY) < 4 || now - (this.wheelAt || 0) < 180) return;
      this.wheelAt = now; this.h.press('next', e.deltaY > 0 ? 1 : -1);
    }, { passive: false });
  }

  // ---- touch
  restStick() { const s = $('stick'); s.classList.remove('on'); s.style.transform = ''; s.firstElementChild.style.transform = ''; }
  bindTouch() {
    const zone = $('stickzone'), stick = $('stick'), knob = stick.firstElementChild, look = $('lookzone');
    const cap = (el, e, d) => { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } this.ptr.set(e.pointerId, { el, ...d }); };
    const seen = e => { if (e.pointerType !== 'mouse') { this.touchedAt = performance.now(); this.setDevice('touch'); } e.preventDefault(); };
    const move = e => {
      const p = this.ptr.get(e.pointerId); if (!p) return;
      if (p.k === 'stick') {
        let dx = e.clientX - p.ox, dy = e.clientY - p.oy; const R = T.stickRadiusPx, l = Math.hypot(dx, dy);
        if (l > R) { dx *= R / l; dy *= R / l; }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.stick = shape(dx / R, -dy / R, 1.1);
      } else if (p.k === 'look' || p.k === 'btnlook') {
        const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.moved += Math.abs(dx) + Math.abs(dy);
        if (p.k === 'look' || p.moved > 12) { const k = T.touchLookRadPerPx * this.s.sens; this.h.look(dx * k, dy * k * 0.8 * (this.s.invert ? -1 : 1), true); }
      }
    };
    const end = e => {
      const p = this.ptr.get(e.pointerId); if (!p) return;
      this.ptr.delete(e.pointerId);
      if (p.k === 'stick') { this.stick = [0, 0]; this.restStick(); }
      if (p.a) { p.el.classList.remove('on'); this.set(p.a, false, 't' + e.pointerId); }
    };
    zone.addEventListener('pointerdown', e => {
      seen(e); if (!this.h.playing() || [...this.ptr.values()].some(p => p.k === 'stick')) return;
      this.restStick();
      const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let ox = e.clientX, oy = e.clientY;
      if (Math.hypot(ox - cx, oy - cy) < r.width * 0.4) { ox = cx; oy = cy; }
      stick.style.transform = `translate(${ox - cx}px, ${oy - cy}px)`; stick.classList.add('on');
      cap(zone, e, { k: 'stick', ox, oy }); move(e);
    });
    look.addEventListener('pointerdown', e => { seen(e); if (this.h.playing()) cap(look, e, { k: 'look', x: e.clientX, y: e.clientY, moved: 0 }); });
    for (const el of [zone, look]) { el.addEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, end); }
    for (const b of document.querySelectorAll('#touch [data-a]')) {
      b.addEventListener('pointerdown', e => {
        seen(e); if (!this.h.playing()) return;
        const a = b.dataset.a;
        cap(b, e, { k: a === 'fire' ? 'btnlook' : 'btn', a, x: e.clientX, y: e.clientY, moved: 0 });
        b.classList.add('on'); this.set(a, true, 't' + e.pointerId);
      });
      b.addEventListener('pointermove', move);
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, end);
      b.addEventListener('click', e => { if (e.detail === 0 && this.h.playing()) { this.set(b.dataset.a, true, 'tc'); this.set(b.dataset.a, false, 'tc'); } });
    }
  }

  // ---- gamepad
  pollPad(dt) {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp;
    if (!gp) { this.padMove = [0, 0]; return; }
    this.padMove = shape(gp.axes[0], -gp.axes[1], 1.2);
    const [lx, ly] = shape(gp.axes[2], gp.axes[3]);
    if (this.padMove[0] || this.padMove[1] || lx || ly) this.setDevice('pad');
    const playing = this.h.playing();
    if (playing && (lx || ly)) this.h.look(lx * dt * T.padTurnRadPerS * this.s.sens, ly * dt * T.padTurnRadPerS * 0.7 * this.s.sens * (this.s.invert ? -1 : 1), true);
    if (!playing) this.h.padNav?.(this.padMove[0], this.padMove[1], dt);
    gp.buttons.forEach((b, i) => {
      const on = b.pressed || b.value > 0.4, was = !!this.padPrev[i];
      if (on === was) return;
      this.padPrev[i] = on;
      if (on) this.setDevice('pad');
      if (!this.h.playing()) { if (on) this.h.padMenu?.(i); else if (PAD[i]) this.set(PAD[i], false, 'p' + i); return; }
      if (PAD[i]) this.set(PAD[i], on, 'p' + i);
    });
  }
  rumble(k, ms) {
    k *= this.s.rumble; if (k <= 0.02) return;
    try {
      if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(k, 0, 1), weakMagnitude: clamp(k * 0.7, 0, 1) })?.catch?.(() => {});
      else if (this.device === 'touch' && k > 0.3) navigator.vibrate?.(Math.round(ms * 0.4 * k));
    } catch { /* unsupported */ }
  }

  read(dt) {
    const s = this.state;
    const ax = (n, p) => { const a = this.isDown(n), b = this.isDown(p); return a && b ? (this.stamp[p] > this.stamp[n] ? 1 : -1) : (b ? 1 : 0) - (a ? 1 : 0); };
    let x = ax('left', 'right'), y = ax('back', 'forward');
    const tx = ax('turnL', 'turnR'), ty = ax('turnU', 'turnD');
    if (tx || ty) this.h.look(tx * T.keyTurnRadPerS * dt, ty * T.keyTurnRadPerS * 0.6 * dt, true);
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    if (!x && !y) [x, y] = this.stick[0] || this.stick[1] ? this.stick : this.padMove;
    s.mx = x; s.mz = y;
    if (this.fireLatch && !this.h.canLatch?.()) this.fireLatch = false;
    s.fire = this.isDown('fire') || !!this.taps.fire || this.fireLatch;
    s.jump = this.isDown('jump') || !!this.taps.jump;
    s.aim = this.aimLatch || (!this.s.toggleAim && this.isDown('aim') && !this.held.aim.has([...this.held.aim].find(q => q[0] === 't')));
    return s;
  }
  consumed() { this.taps = {}; }
}
