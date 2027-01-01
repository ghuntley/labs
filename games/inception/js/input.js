// Keyboard, mouse, gamepad and touch folded into one action state.
import { noInput } from './hero.js';

export const ACTIONS = [
  ['left', 'Move left', ['KeyA', 'ArrowLeft']], ['right', 'Move right', ['KeyD', 'ArrowRight']],
  ['up', 'Up', ['KeyW', 'ArrowUp']], ['down', 'Down', ['KeyS', 'ArrowDown']],
  ['jump', 'Jump', ['Space', 'KeyK']], ['strike', 'Strike', ['KeyJ', 'KeyX']], ['dash', 'Dodge', ['ShiftLeft', 'KeyL']],
  ['skill', 'Role skill', ['KeyQ', 'KeyC']], ['use', 'Interact', ['KeyE', 'Enter']], ['totem', 'Spin totem', ['KeyR', 'KeyT']],
  ['call', 'Call the level above', ['KeyF', 'KeyG']], ['ping', 'Signal crew', ['KeyV']],
];
export const defaultKeys = () => Object.fromEntries(ACTIONS.map(([a, , k]) => [a, [...k]]));
const PRESS = { jump: 'jumpP', strike: 'strikeP', dash: 'dashP', skill: 'skillP', use: 'useP', totem: 'totemP', call: 'callP' };
const PAD = { 0: 'jump', 2: 'strike', 1: 'dash', 7: 'dash', 3: 'skill', 5: 'use', 4: 'totem', 6: 'call', 12: 'ping', 9: 'pause', 8: 'pause' };
export const PAD_NAMES = { move: 'L-stick', jump: 'A', strike: 'X', dash: 'B', skill: 'Y', use: 'RB', totem: 'LB', call: 'LT', ping: 'D-pad ↑', pause: 'Start' };
export function keyName(c) {
  if (!c) return '—';
  return ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'Alt', Enter: 'Enter', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Escape: 'Esc', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Tab: 'Tab', Backspace: 'Bksp', CapsLock: 'Caps' })[c] || c.replace(/^Key|^Digit|^Numpad/, '');
}

export class Input {
  constructor(surface, prefs) {
    this.prefs = prefs; this.enabled = false; this.held = new Set(); this.order = []; this.pressed = new Set();
    this.touch = { x: 0, y: 0, id: null, held: new Map() }; this.padPrev = {}; this.pad = { x: 0, y: 0 };
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.onAction = () => {}; this.onDevice = () => {}; this.capture = null;
    this.rebind();
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') { this.setDevice('touch'); return; }
      if (!this.enabled || e.target.closest?.('button')) return;
      this.setDevice('keys');
      if (e.button === 0) this.down('strike', 'm0'); else if (e.button === 2) this.down('dash', 'm2');
    });
    addEventListener('pointerup', e => { if (e.pointerType === 'mouse') { this.up('m0'); this.up('m2'); } });
    this.src = new Map();
  }
  rebind() { this.map = new Map(); for (const [a, ks] of Object.entries(this.prefs.keys)) for (const k of ks) if (k) this.map.set(k, a); }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice(d); } }
  key(e, down) {
    if (this.capture) { if (down) { e.preventDefault(); e.stopPropagation(); const c = this.capture; this.capture = null; c(e.code); } return; }
    if (document.querySelector('dialog[open]')) return;
    const a = this.map.get(e.code);
    if (!down) { this.up(e.code); return; }
    if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat && this.onAction('pause')) e.preventDefault(); return; }
    if (e.code === 'KeyM' && !a) { if (!e.repeat) this.onAction('mute'); return; }
    if (!this.enabled) return;
    if (e.metaKey || e.ctrlKey && !a) return;
    this.setDevice('keys');
    if (a) { e.preventDefault(); if (!e.repeat) this.down(a, e.code); }
    else if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  }
  down(a, src) {
    if (a === 'ping') { this.onAction('ping'); return; }
    this.src.set(src, a);
    // W also jumps for those who expect it, unless it was rebound elsewhere
    this.pressed.add(a);
    if (a === 'left' || a === 'right') { this.order = this.order.filter(o => o !== a); this.order.push(a); }
    if (a === 'up' && this.upJumps) this.pressed.add('jump');
  }
  up(src) { this.src.delete(src); }
  isHeld(a) { for (const v of this.src.values()) if (v === a) return true; return false; }
  clear() { this.src?.clear(); this.pressed.clear(); this.order = []; this.releaseStick?.(); for (const b of this.touch.held.values()) b.classList.remove('on'); this.touch.held.clear(); }

  bindTouch(root, stick) {
    const zone = root.querySelector('#stickzone'), knob = stick.firstElementChild;
    let ox = 0, oy = 0; const R = 52;
    const T = this.touch;
    this.releaseStick = () => { T.id = null; T.x = T.y = 0; stick.classList.remove('on'); stick.style.transform = ''; knob.style.transform = ''; };
    zone.addEventListener('pointerdown', e => {
      if (T.id !== null) return;
      e.preventDefault(); this.setDevice('touch');
      T.id = e.pointerId; try { zone.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      ox = e.clientX; oy = e.clientY;
      const r = zone.getBoundingClientRect();
      stick.style.transform = `translate(${ox - r.left}px, ${oy - r.top}px)`; stick.classList.add('on');
    });
    zone.addEventListener('pointermove', e => {
      if (e.pointerId !== T.id) return;
      let dx = e.clientX - ox, dy = e.clientY - oy; const d = Math.hypot(dx, dy);
      if (d > R * 1.4) { ox += dx * (1 - R * 1.4 / d); oy += dy * (1 - R * 1.4 / d); dx = e.clientX - ox; dy = e.clientY - oy; const r = zone.getBoundingClientRect(); stick.style.transform = `translate(${ox - r.left}px, ${oy - r.top}px)`; }
      const m = Math.hypot(dx, dy), k = m > R ? R / m : 1;
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      const n = Math.min(1, m / R), dz = 0.18;
      if (n < dz) { T.x = T.y = 0; return; }
      const s = (n - dz) / (1 - dz);
      T.x = Math.max(-1, Math.min(1, (dx / m) * s * 1.5)); T.y = Math.abs(dy / m) > 0.6 ? -(dy / m) * s : 0;
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === T.id) this.releaseStick(); });
    for (const b of root.querySelectorAll('[data-act]')) {
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); this.setDevice('touch');
        try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
        T.held.set(e.pointerId, b); b.classList.add('on'); this.down(b.dataset.act, 't' + e.pointerId);
      });
      const end = e => { if (T.held.get(e.pointerId) !== b) return; T.held.delete(e.pointerId); b.classList.remove('on'); this.up('t' + e.pointerId); };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, end);
      b.addEventListener('click', e => { if (e.detail === 0 && this.enabled) this.pressed.add(b.dataset.act); }); // keyboard activation
    }
  }

  poll() {
    const pads = navigator.getGamepads?.() || [];
    let p = null; for (const q of pads) if (q && q.connected && q.mapping === 'standard') { p = q; break; }
    if (!p) { this.pad.x = this.pad.y = 0; return; }
    let x = p.axes[0] || 0, y = p.axes[1] || 0; const m = Math.hypot(x, y);
    if (m < 0.2) x = y = 0; else { const s = Math.min(1, (m - 0.2) / 0.7); x = x / m * s; y = y / m * s; }
    if (p.buttons[14]?.pressed) x = -1; if (p.buttons[15]?.pressed) x = 1; if (p.buttons[13]?.pressed) y = 1;
    if (x || y) this.setDevice('pad');
    this.pad.x = Math.max(-1, Math.min(1, x * 1.2)); this.pad.y = -y;
    for (const i in PAD) {
      const on = !!p.buttons[i]?.pressed, a = PAD[i];
      if (on === !!this.padPrev[i]) continue;
      this.padPrev[i] = on;
      if (on) this.setDevice('pad');
      if (a === 'pause') { if (on) this.onAction('pause'); continue; }
      if (!this.enabled) { if (on) this.onAction(a === 'jump' ? 'confirm' : a === 'dash' ? 'back' : ''); if (!on) this.up('p' + i); continue; }
      if (on) this.down(a, 'p' + i); else this.up('p' + i);
    }
  }

  read() {
    const I = noInput();
    if (!this.enabled) { this.pressed.clear(); return I; }
    const l = this.isHeld('left'), r = this.isHeld('right');
    // newest direction wins
    I.x = l && r ? (this.order[this.order.length - 1] === 'left' ? -1 : 1) : l ? -1 : r ? 1 : 0;
    I.y = (this.isHeld('up') ? 1 : 0) - (this.isHeld('down') ? 1 : 0);
    if (this.touch.x || this.touch.y) { I.x = this.touch.x; I.y = this.touch.y; }
    else if (this.pad.x || this.pad.y) { I.x = this.pad.x; I.y = this.pad.y; }
    I.jump = this.isHeld('jump') || (this.upJumps && this.isHeld('up'));
    I.strike = this.isHeld('strike'); I.use = this.isHeld('use');
    for (const a of this.pressed) if (PRESS[a]) I[PRESS[a]] = true;
    if (I.jumpP) I.jump = true;
    this.pressed.clear();
    return I;
  }
}
