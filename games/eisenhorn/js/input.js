// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from '../core/tuning.js';

export const ACTIONS = [
  ['up', 'Move forward'], ['down', 'Move back'], ['left', 'Move left'], ['right', 'Move right'],
  ['strike', 'Strike / examine'], ['shoot', 'Fire pistol'], ['dodge', 'Dodge'], ['will', 'The Will / psychic sight'],
  ['forbid', 'Forbidden power'], ['use', 'Interact'], ['walk', 'Move quietly / boost'], ['ping', 'Signal allies'], ['pause', 'Pause'],
];
export const DEFAULT_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  strike: ['KeyJ'], shoot: ['KeyK', 'KeyF'], dodge: ['Space', 'KeyL'], will: ['KeyQ'], forbid: ['KeyR'], use: ['KeyE', 'Enter'],
  walk: ['ShiftLeft', 'KeyC'], ping: ['KeyG'], pause: ['Escape', 'KeyP'],
};
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));
const DIRS = ['up', 'down', 'left', 'right'];
const STICK = 56;

export function shapeStick(x, y, dz = T.stickDeadzone, curve = 1.2) {
  const m = Math.hypot(x, y); if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** curve / m; return [x * k, y * k];
}

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false;
    this.held = new Map(); this.order = 0; this.touch = { x: 0, y: 0, held: new Set() };
    this.mouse = null; this.mouseHeld = new Set(); this.padPrev = []; this.rep = {}; this.latch = false;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse') this.mouse = [e.clientX, e.clientY]; });
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') { this.setDevice('touch'); return; }
      if (!this.enabled) return;
      this.mouse = [e.clientX, e.clientY]; this.setDevice('mouse');
      const a = e.button === 0 ? 'strike' : e.button === 2 ? 'shoot' : e.button === 1 ? 'will' : null;
      if (a) { e.preventDefault(); this.mouseHeld.add(a); this.press(a); }
    });
    addEventListener('pointerup', e => { if (e.pointerType === 'mouse') this.mouseHeld.delete(e.button === 0 ? 'strike' : e.button === 2 ? 'shoot' : 'will'); });
  }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }
  key(e, down) {
    if (this.capture && down) { e.preventDefault(); e.stopImmediatePropagation(); const c = this.capture; this.capture = null; c(e.code); return; }
    const a = this.actionFor(e.code); if (!a) return;
    if (!down) { this.held.delete(a); return; }
    if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof Element && e.target.closest('dialog,input,select,textarea')) return;
    e.preventDefault();
    if (e.repeat) return;
    if (this.device === 'touch' || this.device === 'pad' || (a === 'strike' || a === 'shoot')) this.setDevice('keys');
    this.held.set(a, ++this.order); this.press(a);
  }
  press(a) {
    if (DIRS.includes(a)) return;
    if (a === 'pause') return this.onPause?.();
    if (a === 'walk') { if (this.opts.toggle) this.latch = !this.latch; return; }
    this.rep[a] = 0.28; this.onAct?.(a);
  }
  isHeld(a) { return this.held.has(a) || this.touch.held.has(a) || this.mouseHeld.has(a) || !!this.padHeld?.has(a); }
  clear() { this.held.clear(); this.mouseHeld.clear(); this.touch.held.clear(); this.touch.x = this.touch.y = 0; this.latch = false; this.resetTouch?.(); }
  axis(n, p) { const a = this.held.get(n) || 0, b = this.held.get(p) || 0; return a === b ? 0 : b > a ? 1 : -1; }

  pollPad() {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    const [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0);
    const map = { 2: 'strike', 7: 'shoot', 0: 'dodge', 3: 'will', 5: 'forbid', 1: 'use', 4: 'walk', 8: 'ping', 9: 'pause', 12: null, 13: null };
    this.padHeld = new Set();
    for (const i in map) {
      const on = b(+i); if (on && map[i]) this.padHeld.add(map[i]);
      if (on && !this.padPrev[i]) { this.setDevice('pad'); if (this.enabled && map[i]) this.press(map[i]); else if (!this.enabled || +i === 9) this.onPadMenu?.(+i); }
      this.padPrev[i] = on;
    }
    if (x || y) this.setDevice('pad');
    this.pad = { x, y };
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try {
      if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {});
      else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s));
    } catch { /* optional */ }
  }
  // Screen-space stick: x right, y down.
  stick() {
    let x = this.axis('left', 'right'), y = this.axis('up', 'down');
    if (x && y) { x *= 0.7071; y *= 0.7071; }
    if (this.touch.x || this.touch.y) { x = this.touch.x; y = this.touch.y; }
    if (this.pad && (this.pad.x || this.pad.y)) { x = this.pad.x; y = this.pad.y; }
    return [x, y];
  }
  read(dt) {
    const [x, y] = this.stick();
    for (const a of ['strike', 'shoot']) if (this.isHeld(a) && this.repeat !== false) { this.rep[a] = (this.rep[a] ?? 0.28) - dt; if (this.rep[a] <= 0) { this.rep[a] = 0.2; this.onAct?.(a, true); } }
    const mod = this.opts.toggle ? this.latch : this.isHeld('walk');
    return { mx: x, mz: y, walk: mod, boost: mod, fire: this.isHeld('strike') || this.isHeld('shoot'), touch: this.device !== 'mouse' };
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild;
    let id = null, cx = 0, cy = 0;
    const place = () => { stick.style.left = cx + 'px'; stick.style.top = (cy - zone.offsetTop) + 'px'; };
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; knob.style.transform = ''; stick.style.left = stick.style.top = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
      if (d > STICK) { cx += dx * (1 - STICK / d); cy += dy * (1 - STICK / d); dx = e.clientX - cx; dy = e.clientY - cy; place(); }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      [this.touch.x, this.touch.y] = shapeStick(dx / STICK, dy / STICK, 0.1, 1);
      const m = Math.hypot(this.touch.x, this.touch.y); if (m > 0.6) { this.touch.x /= m; this.touch.y /= m; }
    };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return;
      e.preventDefault(); this.setDevice('touch');
      id = e.pointerId; cx = e.clientX; cy = e.clientY;
      try { zone.setPointerCapture(id); } catch { /* synthetic */ }
      stick.classList.add('on'); place(); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
    const resets = [reset];
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null;
      const off = () => { pid = null; this.touch.held.delete(a); btn.setAttribute('aria-pressed', 'false'); };
      resets.push(off);
      btn.addEventListener('pointerdown', e => {
        e.preventDefault(); if (!this.enabled) return;
        this.setDevice('touch'); pid = e.pointerId;
        try { btn.setPointerCapture(pid); } catch { /* synthetic */ }
        btn.setAttribute('aria-pressed', 'true'); this.touch.held.add(a); this.press(a);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) this.press(a); });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
