// Keyboard, mouse, gamepad and touch.
import { T } from './tuning.js';

export const ACTIONS = [
  ['up', 'Move forward', ['KeyW', 'ArrowUp']], ['down', 'Move back', ['KeyS', 'ArrowDown']], ['left', 'Move left', ['KeyA', 'ArrowLeft']], ['right', 'Move right', ['KeyD', 'ArrowRight']],
  ['strike', 'Strike', ['KeyJ', 'KeyF']], ['dodge', 'Dodge', ['Space', 'KeyK']], ['flash', 'Flash', ['KeyQ', 'KeyL']], ['call', 'Call out', ['KeyR', 'KeyC']],
  ['flare', 'Throw flare', ['KeyG', 'KeyX']], ['use', 'Interact', ['KeyE', 'Enter']], ['sprint', 'Sprint', ['ShiftLeft', 'ShiftRight']],
  ['turnL', 'Turn camera left', ['KeyZ']], ['turnR', 'Turn camera right', ['KeyV']], ['ping', 'Signal expedition', ['KeyT']], ['join', 'Join a teammate', ['KeyY']], ['journal', 'Journal', ['Tab', 'KeyI']],
];
export const defaultKeys = () => Object.fromEntries(ACTIONS.map(([a, , k]) => [a, [...k]]));
const PAD = { 0: 'use', 2: 'strike', 1: 'dodge', 3: 'flash', 5: 'call', 4: 'flare', 7: 'strike', 6: 'flash', 10: 'sprint', 12: 'ping', 13: 'join', 8: 'journal', 9: 'pause' };
export const PAD_NAMES = { move: 'L stick', look: 'R stick', strike: 'X', dodge: 'B', flash: 'Y', call: 'RB', flare: 'LB', use: 'A', sprint: 'L3', ping: 'D-pad ↑', join: 'D-pad ↓', journal: 'Back' };
const META = new Set(['ping', 'join', 'journal', 'pause']);
export const keyName = c => !c ? '—' : ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', AltLeft: 'Alt', Enter: 'Enter', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Escape: 'Esc', Tab: 'Tab', Backspace: 'Bksp' })[c] || c.replace(/^Key|^Digit|^Numpad/, '');

export class Input {
  constructor(surface, prefs) {
    this.surface = surface; this.prefs = prefs; this.enabled = false; this.src = new Map(); this.pressed = new Set();
    this.lookX = 0; this.lookY = 0; this.stick = { x: 0, y: 0, id: null }; this.drag = null; this.pad = { x: 0, y: 0, lx: 0, ly: 0 }; this.padPrev = {}; this.touchHeld = new Map();
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.onAction = () => false; this.onDevice = () => {}; this.capture = null; this.choosing = false;
    this.rebind();
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false)); addEventListener('blur', () => this.clear());
    surface.addEventListener('contextmenu', e => e.preventDefault());
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') { this.setDevice('touch'); return; }
      if (!this.enabled || this.choosing) return;
      this.setDevice('keys');
      if (document.pointerLockElement === surface) { this.press(e.button === 2 ? 'flash' : e.button === 1 ? 'call' : 'strike', 'm' + e.button); return; }
      if (this.prefs.lock && surface.requestPointerLock && !this.noLock) {
        try { const r = surface.requestPointerLock(); r?.catch?.(() => { this.noLock = true; }); } catch { this.noLock = true; }
      }
      this.drag = { x: e.clientX, y: e.clientY, moved: 0, b: e.button };
    });
    document.addEventListener('pointerlockerror', () => { this.noLock = true; });
    addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || !this.enabled) return;
      if (document.pointerLockElement === surface) { this.lookX += Math.max(-300, Math.min(300, e.movementX)); this.lookY += Math.max(-300, Math.min(300, e.movementY)); }
      else if (this.drag) { const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y; this.drag.x = e.clientX; this.drag.y = e.clientY; this.drag.moved += Math.abs(dx) + Math.abs(dy); if (this.drag.moved > 6) { this.lookX += dx * 1.6; this.lookY += dy * 1.6; } }
    });
    addEventListener('pointerup', e => {
      if (e.pointerType !== 'mouse') return;
      this.src.delete('m' + e.button);
      if (this.drag) { if (this.drag.moved <= 6 && this.enabled && document.pointerLockElement !== surface && (this.noLock || !this.prefs.lock)) this.pressed.add(this.drag.b === 2 ? 'flash' : 'strike'); this.drag = null; }
    });
  }
  get locked() { return document.pointerLockElement === this.surface; }
  unlock() { if (this.locked) { this.releasing = true; document.exitPointerLock(); } }
  rebind() { this.map = new Map(); for (const [a, ks] of Object.entries(this.prefs.keys)) for (const k of ks) if (k) this.map.set(k, a); }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice(d); } }
  key(e, down) {
    if (this.capture) { if (down) { e.preventDefault(); e.stopPropagation(); const c = this.capture; this.capture = null; c(e.code); } return; }
    if (!down) { this.src.delete(e.code); return; }
    if (document.querySelector('dialog[open]')) return;
    if (e.code === 'Escape' || (e.code === 'KeyP' && !this.map.has('KeyP'))) { if (!e.repeat && this.onAction('pause')) e.preventDefault(); return; }
    const a = this.map.get(e.code);
    if (e.code === 'KeyM' && !a) { if (!e.repeat) this.onAction('mute'); return; }
    if (!this.enabled || e.metaKey || e.ctrlKey) return;
    this.setDevice('keys');
    if (this.choosing) { const n = /^(Digit|Numpad)([1-4])$/.exec(e.code); if (n) { this.pick = +n[2] - 1; e.preventDefault(); } return; }
    if (a) { e.preventDefault(); if (!e.repeat) this.press(a, e.code); }
  }
  press(a, src) { if (META.has(a)) { this.onAction(a); return; } if (a === 'sprint') this.runOn = !this.runOn; this.src.set(src, a); this.pressed.add(a); }
  held(a) { for (const v of this.src.values()) if (v === a) return true; return false; }
  clear() { this.src.clear(); this.pressed.clear(); this.lookX = this.lookY = 0; this.drag = null; this.pick = -1; this.releaseStick?.(); this.lookId = null; for (const b of this.touchHeld.values()) b.classList.remove('on'); this.touchHeld.clear(); }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, look = root.querySelector('#lookzone'), S = this.stick, R = 50;
    let ox = 0, oy = 0;
    const cap = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } };
    const place = () => { const r = zone.getBoundingClientRect(); stick.style.transform = `translate(${ox - r.left}px,${oy - r.top}px)`; };
    this.releaseStick = () => { S.id = null; S.x = S.y = 0; stick.classList.remove('on'); stick.style.transform = ''; knob.style.transform = ''; };
    zone.addEventListener('pointerdown', e => { if (S.id !== null) return; e.preventDefault(); this.setDevice('touch'); S.id = e.pointerId; cap(zone, e); ox = e.clientX; oy = e.clientY; place(); stick.classList.add('on'); });
    zone.addEventListener('pointermove', e => {
      if (e.pointerId !== S.id) return;
      let dx = e.clientX - ox, dy = e.clientY - oy, d = Math.hypot(dx, dy);
      if (d > R * 1.5) { ox += dx * (1 - R * 1.5 / d); oy += dy * (1 - R * 1.5 / d); dx = e.clientX - ox; dy = e.clientY - oy; d = R * 1.5; place(); }
      const k = d > R ? R / d : 1; knob.style.transform = `translate(${dx * k}px,${dy * k}px)`;
      const n = Math.min(1, d / R); if (n < T.stickDeadzone) { S.x = S.y = 0; return; }
      const m = Math.min(1, ((n - T.stickDeadzone) / (1 - T.stickDeadzone)) * 1.25); S.x = dx / d * m; S.y = -dy / d * m; S.run = d > R * 1.3;
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === S.id) this.releaseStick(); });
    let lx = 0, ly = 0;
    look.addEventListener('pointerdown', e => { if (this.lookId != null) return; e.preventDefault(); this.setDevice('touch'); this.lookId = e.pointerId; cap(look, e); lx = e.clientX; ly = e.clientY; });
    look.addEventListener('pointermove', e => { if (e.pointerId !== this.lookId) return; this.lookX += (e.clientX - lx) * 2.2; this.lookY += (e.clientY - ly) * 1.8; lx = e.clientX; ly = e.clientY; });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) look.addEventListener(t, e => { if (e.pointerId === this.lookId) this.lookId = null; });
    for (const b of root.querySelectorAll('[data-act]')) {
      b.addEventListener('pointerdown', e => { e.preventDefault(); this.setDevice('touch'); cap(b, e); this.touchHeld.set(e.pointerId, b); b.classList.add('on'); this.press(b.dataset.act, 't' + e.pointerId); });
      const end = e => { if (this.touchHeld.get(e.pointerId) !== b) return; this.touchHeld.delete(e.pointerId); b.classList.remove('on'); this.src.delete('t' + e.pointerId); };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, end);
      b.addEventListener('click', e => { if (e.detail === 0 && this.enabled) this.pressed.add(b.dataset.act); });
    }
  }
  poll() {
    let p = null; for (const q of navigator.getGamepads?.() || []) if (q?.connected && q.mapping === 'standard') { p = q; break; }
    const P = this.pad; P.x = P.y = P.lx = P.ly = 0; if (!p) return;
    const ax = (i) => { const x = p.axes[i] || 0, y = p.axes[i + 1] || 0, m = Math.hypot(x, y); if (m < 0.2) return [0, 0]; const s = Math.min(1, (m - 0.2) / 0.75) ** T.stickCurve; return [x / m * s, y / m * s]; };
    [P.x, P.y] = ax(0); P.y = -P.y; [P.lx, P.ly] = ax(2);
    if (P.x || P.y || P.lx || P.ly) this.setDevice('pad');
    // in menus the pad walks from one control to the next
    const b = i => !!p.buttons[i]?.pressed, nav = b(12) || P.y > 0.6 ? 'up' : b(13) || P.y < -0.6 ? 'down' : b(14) || P.x < -0.6 ? 'left' : b(15) || P.x > 0.6 ? 'right' : '';
    if (nav !== this.nav) { this.nav = nav; if (nav && (!this.enabled || this.choosing)) { this.setDevice('pad'); this.onAction('nav-' + nav); } }
    for (const i in PAD) {
      const on = !!p.buttons[i]?.pressed, a = PAD[i]; if (on === !!this.padPrev[i]) continue; this.padPrev[i] = on;
      if (!on) { this.src.delete('p' + i); continue; }
      this.setDevice('pad');
      if (a === 'pause') this.onAction('pause');
      else if (!this.enabled || this.choosing) this.onAction(a === 'use' ? 'confirm' : a === 'dodge' ? 'back' : '');
      else this.press(a, 'p' + i);
    }
  }
  // returns camera-relative intent
  read(dt) {
    const h = a => (this.held(a) ? 1 : 0);
    let x = h('right') - h('left'), y = h('up') - h('down');
    // opposite keys: the newer one wins
    if ((!x && h('left')) || (!y && h('up'))) for (const a of this.src.values()) { if (a === 'left') x = -1; else if (a === 'right') x = 1; else if (a === 'up') y = 1; else if (a === 'down') y = -1; }
    if (this.stick.x || this.stick.y) { x = this.stick.x; y = this.stick.y; } else if (this.pad.x || this.pad.y) { x = this.pad.x; y = this.pad.y; }
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    const lx = this.lookX + (h('turnR') - h('turnL')) * 900 * dt + this.pad.lx * 1100 * dt, ly = this.lookY + this.pad.ly * 700 * dt;
    this.lookX = this.lookY = 0;
    const o = { x, y, lx, ly, sprint: (this.prefs.runToggle ? !!this.runOn : this.held('sprint')) || (!!this.stick.run && m > 0.9), strikeHeld: this.held('strike'), pick: this.pick ?? -1 };
    for (const a of ['strike', 'dodge', 'flash', 'call', 'flare', 'use']) o[a] = this.pressed.has(a);
    this.pressed.clear(); this.pick = -1;
    return o;
  }
}
