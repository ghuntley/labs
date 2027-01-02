// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from '../core/tuning.js';

export const ACTIONS = [
  ['up', 'Move forward'], ['down', 'Move back'], ['left', 'Move left'], ['right', 'Move right'],
  ['jump', 'Jump / fly'], ['sprint', 'Sprint'], ['use', 'Interact'], ['attack', 'Attack'], ['shoot', 'Ranged bolt'], ['dodge', 'Dodge'], ['heal', 'Heal'],
  ['a0', 'Ability 1'], ['a1', 'Ability 2'], ['a2', 'Ability 3'], ['a3', 'Ability 4'], ['a4', 'Ability 5'],
  ['target', 'Next target'], ['mount', 'Mount'], ['ultra', 'Beta Capsule'], ['follow', 'Travel to objective'], ['walk', 'Auto-walk'],
  ['map', 'Star map'], ['hero', 'Character'], ['journal', 'Journal'], ['social', 'Players'], ['emote', 'Emotes'],
  ['camL', 'Camera left'], ['camR', 'Camera right'], ['pause', 'Menu'],
];
export const DEFAULT_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA'], right: ['KeyD'], camL: ['ArrowLeft'], camR: ['ArrowRight'],
  jump: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'], use: ['KeyE', 'Enter'], attack: ['KeyJ'], shoot: ['KeyF', 'KeyK'], dodge: ['KeyQ', 'KeyC'], heal: ['KeyR'],
  a0: ['Digit1'], a1: ['Digit2'], a2: ['Digit3'], a3: ['Digit4'], a4: ['Digit5'], target: ['Tab'], mount: ['KeyG'], ultra: ['KeyU'], follow: ['KeyT'], walk: ['KeyZ'],
  map: ['KeyM'], hero: ['KeyI'], journal: ['KeyL'], social: ['KeyO'], emote: ['KeyB'], pause: ['Escape', 'KeyP'],
};
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', Escape: 'Esc', AltLeft: 'Alt' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));
/** Phones and tablets, including iPads that introduce themselves as Macs. */
export const isTouchDevice = () => matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 1 && /Mac|iP/.test(navigator.platform || '') && !matchMedia('(pointer: fine)').matches);
const SIM = new Set(['dodge', 'heal', 'mount', 'a0', 'a1', 'a2', 'a3', 'a4']);

export function shapeStick(x, y, dz = T.stickDeadzone, curve = T.stickCurve) {
  const m = Math.hypot(x, y);
  if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** curve / m;
  return [x * k, y * k];
}

// A touch already answered on release is followed by a click, which the browser
// aims at whatever that touch just opened. Drop that one click.
let answered = -Infinity, guarding = false;
export function answeredTouch() {
  if (!guarding) {
    guarding = true;
    addEventListener('pointerdown', () => { answered = -Infinity; }, true);
    addEventListener('click', e => {
      if (!e.detail || performance.now() - answered > T.tapClickMs) return;
      answered = -Infinity; e.preventDefault(); e.stopImmediatePropagation();
    }, true);
  }
  answered = performance.now();
}

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false; this.held = new Map(); this.order = 0; this.edge = {}; this.look = [0, 0]; this.zoom = 0;
    this.touch = { x: 0, y: 0, held: new Set() }; this.padPrev = []; this.latch = false; this.raw = new Set();
    this.device = isTouchDevice() ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    // Drag to orbit; a click without dragging attacks (left) or shoots (right).
    let drag = null;
    surface.addEventListener('contextmenu', e => e.preventDefault());
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') { this.setDevice('touch'); return; }
      if (!this.enabled) return;
      drag = { x: e.clientX, y: e.clientY, b: e.button, moved: 0 };
      try { surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    });
    surface.addEventListener('pointermove', e => {
      if (!drag || e.pointerType === 'touch') return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.moved > 6) this.turn(dx, dy, T.mouseSensRadPx);
    });
    const up = e => {
      if (!drag || e.pointerType === 'touch') return;
      const d = drag; drag = null;
      if (e.type === 'pointerup' && d.moved <= 6 && this.enabled) { if (d.b === 0) this.press('attack', true); else if (d.b === 2) this.press('shoot', true); }
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, up);
    surface.addEventListener('wheel', e => { if (this.enabled) { e.preventDefault(); this.zoom += Math.sign(e.deltaY) * 0.1; } }, { passive: false });
  }
  turn(dx, dy, s) { const k = s * (this.opts.sens || 1); this.look[0] += dx * k; this.look[1] += dy * k * (this.opts.invert ? -1 : 1); }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }

  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    if (e.composedPath().some(n => n instanceof Element && n.matches('dialog,input,select,textarea'))) return;
    const a = this.actionFor(e.code);
    if (!down) { this.raw.delete(e.code); if (a) this.held.delete(a); this.onKey?.(e.code, false, a); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.onKey?.(e.code, true, a, e)) { e.preventDefault(); return; }
    if (!a || !this.enabled) return;
    if ((e.code === 'Enter' || e.code === 'Space') && e.target instanceof HTMLButtonElement) return;
    e.preventDefault();
    if (e.repeat) return;
    this.setDevice('keys'); this.press(a);
  }
  press(a, tap) {
    this.onAny?.(a);
    if (a === 'jump') this.edge.jump = true;
    else if (a === 'use') this.edge.use = true;
    else if (a === 'attack') this.edge.attack = true;
    else if (a === 'shoot') this.edge.shoot = true;
    else if (SIM.has(a)) this.edge.press = a;
    else if (a === 'sprint') { if (this.opts.toggleSprint) this.latch = !this.latch; }
    else if (!['up', 'down', 'left', 'right', 'camL', 'camR'].includes(a)) { this.onAction?.(a); return; }
    if (!tap) this.held.set(a, ++this.order);
  }
  clear() {
    this.held.clear(); this.raw.clear(); this.touch.held.clear(); this.touch.x = this.touch.y = 0; this.latch = false; this.edge = {}; this.look = [0, 0]; this.zoom = 0;
    this.resetTouch?.();
  }
  axis(n, p) { const a = this.held.get(n) || 0, b = this.held.get(p) || 0; return a === b ? 0 : b > a ? 1 : -1; }
  down(a) { return this.held.has(a) || this.touch.held.has(a) || !!this.pad?.held[a]; }

  pollPad() {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) return (this.pad = null);
    const b = i => !!gp.buttons[i]?.pressed;
    const [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0), [cx, cy] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const mod = b(6);
    const map = mod ? { 2: 'a0', 3: 'a1', 1: 'a2', 0: 'a3', 5: 'a4' } : { 0: 'jump', 2: 'attack', 3: 'use', 1: 'dodge', 7: 'shoot', 5: 'a0', 4: 'heal', 10: 'sprint', 11: 'target', 12: 'follow', 13: 'mount', 14: 'map', 15: 'emote', 9: 'pause', 8: 'hero' };
    const held = {};
    for (let i = 0; i < 17; i++) {
      const on = b(i), a = map[i];
      if (on && a) held[a] = true;
      if (on && !this.padPrev[i]) { this.setDevice('pad'); if (this.enabled) { if (a) this.press(a, true); } else this.onPadMenu?.(i); }
      this.padPrev[i] = on;
    }
    if (x || y || cx || cy) this.setDevice('pad');
    return (this.pad = { x, y: -y, cx, cy, held });
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try {
      if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {});
      else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s));
    } catch { /* optional */ }
  }
  /** Stick in screen space: x right, y forward. */
  move() {
    let x = this.axis('left', 'right'), y = this.axis('down', 'up');
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    if (this.touch.x || this.touch.y) { x = this.touch.x; y = this.touch.y; }
    if (this.pad && (this.pad.x || this.pad.y)) { x = this.pad.x; y = this.pad.y; }
    return [x, y];
  }
  /** Once per frame. */
  camera(dt) {
    let dx = this.look[0] + this.axis('camL', 'camR') * T.keyTurnRadS * dt, dy = this.look[1];
    if (this.pad) { dx += this.pad.cx * 3 * dt; dy += this.pad.cy * 2 * dt * (this.opts.invert ? -1 : 1); }
    const z = this.zoom; this.look = [0, 0]; this.zoom = 0; return [dx, dy, z];
  }
  /** Once per simulation step, relative to the camera yaw. */
  read(yaw) {
    const [x, y] = this.move(), s = Math.sin(yaw), c = Math.cos(yaw), E = this.edge;
    const out = {
      mx: s * y - c * x, mz: c * y + s * x, aim: yaw,
      sprint: this.device === 'touch' ? !!this.touchRun : this.opts.toggleSprint ? this.latch : this.down('sprint'),
      jump: !!E.jump, jumpHeld: this.down('jump') || !!E.jump, use: !!E.use,
      fire: this.down('attack') || !!E.attack, shoot: this.down('shoot') || !!E.shoot, tap: E.attack ? 'attack' : E.shoot ? 'shoot' : null, press: E.press || null,
    };
    this.edge = {};
    return out;
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, lookz = root.querySelector('#lookzone');
    let id = null, cx = 0, cy = 0, t0 = 0, far = 0; const R = T.touchStickPx;
    const place = () => { stick.style.transform = `translate(${cx - stick.offsetLeft - stick.offsetWidth / 2}px,${cy - stick.offsetTop - stick.offsetHeight / 2}px)`; };
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; this.touchRun = false; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on', 'run'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); far = Math.max(far, d);
      this.touchRun = d > R * 1.25 && dy < 0 || (this.touchRun && d > R * 0.9);
      stick.classList.toggle('run', !!this.touchRun);
      if (d > R) { const m = R * 1.6; if (d > m) { cx += dx * (1 - m / d); cy += dy * (1 - m / d); place(); } dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.1, 1.1);
    };
    const tapped = (e, t, d) => { if (e.type === 'pointerup' && d < 10 && e.timeStamp - t < T.tapMaxMs && this.enabled) this.onTap?.(e.clientX, e.clientY); };
    const cap = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return;
      e.preventDefault(); this.setDevice('touch'); this.onAny?.('move');
      id = e.pointerId; cx = e.clientX; cy = e.clientY; t0 = e.timeStamp; far = 0; cap(zone, e); stick.classList.add('on'); place(); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) { tapped(e, t0, far); reset(); } });
    // one finger looks, two pinch the camera in and out, a tap picks a target
    const F = new Map(); let span = 0;
    const gap = () => { const [a, b] = F.values(); return Math.hypot(a.x - b.x, a.y - b.y); };
    lookz.addEventListener('pointerdown', e => {
      if (F.size > 1 || !this.enabled) return; e.preventDefault(); cap(lookz, e);
      F.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, d: 0 });
      if (F.size === 2) { span = gap(); for (const f of F.values()) f.d = 99; }
    });
    lookz.addEventListener('pointermove', e => {
      const f = F.get(e.pointerId); if (!f) return;
      const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; f.d += Math.abs(dx) + Math.abs(dy);
      if (F.size === 2) { const s = gap(); if (span > 20 && s > 20) this.zoom += (span - s) / span; span = s; }
      else this.turn(dx, dy, T.touchSensRadPx);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) lookz.addEventListener(t, e => { const f = F.get(e.pointerId); if (f) { F.delete(e.pointerId); tapped(e, f.t, f.d); } });
    const resets = [reset, () => F.clear()];
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null, bx = 0, by = 0, bd = 0;
      const off = () => { pid = null; this.touch.held.delete(a); btn.setAttribute('aria-pressed', 'false'); };
      resets.push(off);
      btn.addEventListener('pointerdown', e => {
        e.preventDefault(); if (!this.enabled) return;
        this.setDevice('touch'); pid = e.pointerId; bx = e.clientX; by = e.clientY; bd = 0; cap(btn, e);
        btn.setAttribute('aria-pressed', 'true'); this.touch.held.add(a); this.press(a, true);
      });
      // holding attack or jump and sliding also steers the camera
      if (a === 'attack' || a === 'shoot' || a === 'jump') btn.addEventListener('pointermove', e => {
        if (e.pointerId !== pid) return; const dx = e.clientX - bx, dy = e.clientY - by; bd += Math.abs(dx) + Math.abs(dy); bx = e.clientX; by = e.clientY;
        if (bd > 12) this.turn(dx, dy, T.touchSensRadPx);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) { off(); if (t === 'pointerup') answeredTouch(); } });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) this.press(a, true); });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
