// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { noInput } from './sim.js';
import { T } from './tuning.js';

export const ACTIONS = [
  ['up', 'Walk forward', ['KeyW', 'ArrowUp']], ['down', 'Walk back', ['KeyS', 'ArrowDown']],
  ['left', 'Walk left', ['KeyA', 'ArrowLeft']], ['right', 'Walk right', ['KeyD', 'ArrowRight']],
  ['use', 'Interact / continue', ['KeyE', 'Enter']], ['dodge', 'Sidestep', ['Space']], ['run', 'Hurry', ['ShiftLeft', 'ShiftRight']],
  ['scan', 'Scan', ['KeyQ', 'KeyF']], ['skip', 'Skip scene', ['KeyX', 'Tab']], ['emote', 'Gesture', ['KeyG']],
  ['camL', 'Turn camera left', ['KeyJ', 'KeyZ']], ['camR', 'Turn camera right', ['KeyL', 'KeyC']],
  ['log', 'Task log', ['KeyI']], ['mute', 'Mute', ['KeyM']], ['pause', 'Pause', ['Escape', 'KeyP']],
];
export const defaultKeys = () => Object.fromEntries(ACTIONS.map(([a, , k]) => [a, [...k]]));
export function keyName(c) {
  if (!c) return '—';
  return ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R Shift', ControlLeft: 'Ctrl', ControlRight: 'R Ctrl', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backspace: 'Bksp' })[c] || c.replace(/^(Key|Digit)/, '');
}
const PAD = { 0: 'use', 1: 'dodge', 2: 'scan', 3: 'emote', 4: 'run', 5: 'skip', 7: 'run', 10: 'run', 8: 'log', 9: 'pause', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
export const PAD_NAMES = { move: 'Left stick', use: 'A', dodge: 'B', scan: 'X', emote: 'Y', run: 'RT', skip: 'RB', log: 'Back', pause: 'Menu', cam: 'Right stick' };
const MENU = new Set(['pause', 'mute', 'log']);

export class Input {
  constructor(root, prefs) {
    this.prefs = prefs; this.enabled = false; this.held = new Map(); this.pressed = new Set(); this.look = [0, 0]; this.pick = -1; this.emote = -1; this.emoteN = 0;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'; this.runOn = false; this.skipT = 0; this.tapped = false;
    this.stick = { id: null, x: 0, y: 0 }; this.drag = { id: null }; this.pad = { x: 0, y: 0, cx: 0, cy: 0, prev: {} }; this.btns = new Map();
    this.onAction = () => {}; this.onDevice = () => {}; this.onMenu = () => {};
    this.bind();
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    // dragging the view turns the camera; a tap continues dialogue
    root.addEventListener('pointerdown', e => {
      if (!this.enabled || !e.target.closest?.('#scene, #lookzone')) return;
      if (e.pointerType === 'touch') this.setDevice('touch'); else if (this.device === 'touch' && e.pointerType === 'mouse') this.setDevice('keys');
      if (this.drag.id !== null) return;
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, d: 0, t: performance.now(), touch: e.pointerType === 'touch' };
      try { e.target.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    });
    root.addEventListener('pointermove', e => {
      const D = this.drag; if (e.pointerId !== D.id) return;
      const dx = e.clientX - D.x, dy = e.clientY - D.y; D.x = e.clientX; D.y = e.clientY; D.d += Math.abs(dx) + Math.abs(dy);
      const k = T.camMouseK * (D.touch ? 1.8 : 1.4) * this.prefs.sens;
      this.look[0] += dx * k; this.look[1] += dy * k * (this.prefs.invert ? -1 : 1);
    });
    const end = e => {
      const D = this.drag; if (e.pointerId !== D.id) return; D.id = null;
      if (e.type === 'pointerup' && D.d < 12 && performance.now() - D.t < 500 && this.talking) this.pressed.add('use');
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(t, end);
  }
  bind() { this.map = new Map(); for (const [a, ks] of Object.entries(this.prefs.keys)) for (const k of ks) this.map.set(k, a); }
  label(a) { return this.device === 'pad' ? PAD_NAMES[a] || '' : a === 'move' ? ['up', 'left', 'down', 'right'].map(k => keyName(this.prefs.keys[k][0])).join('') : keyName(this.prefs.keys[a]?.[0]); }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice(d); } }
  clear() { this.held.clear(); this.pressed.clear(); this.look = [0, 0]; this.pick = -1; this.emote = -1; this.skipT = 0; this.drag.id = null; this.releaseStick(); for (const b of this.btns.values()) b.classList.remove('on'); this.btns.clear(); }
  // of two opposite keys the newer one wins
  axis(neg, pos) { let v = 0; for (const a of this.held.values()) { if (a === neg) v = -1; else if (a === pos) v = 1; } return v; }
  isHeld(a) { for (const v of this.held.values()) if (v === a) return true; return false; }
  down(a, src) {
    if (MENU.has(a)) { this.onAction(a); return; }
    if (a === 'run' && this.prefs.runMode === 'toggle') this.runOn = !this.runOn;
    if (a === 'emote') this.emote = this.emoteN++ % 6;
    this.held.set(src, a); this.pressed.add(a);
  }
  up(src) { this.held.delete(src); }

  key(e, on) {
    if (!on) { this.up(e.code); return; }
    if (e.target.closest?.('input, textarea, select, [contenteditable="true"]') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (this.capture) { e.preventDefault(); this.capture(e.code); return; }
    const a = this.map.get(e.code);
    if (!this.enabled) { if (a === 'pause' || a === 'mute' || a === 'log') { if (!e.repeat) this.onAction(a, e); } return; }
    this.setDevice('keys');
    const n = /^(Digit|Numpad)([1-9])$/.exec(e.code);
    if (n && this.asking) { e.preventDefault(); if (!e.repeat) this.pick = +n[2] - 1; return; }
    if (!a) return;
    if (this.asking && (a === 'up' || a === 'down' || a === 'use' || a === 'dodge')) { e.preventDefault(); if (!e.repeat) this.onAction(a === 'up' ? 'prev' : a === 'down' ? 'next' : 'choose'); return; }
    e.preventDefault();
    if (!e.repeat) this.down(a, e.code);
  }

  releaseStick() { const S = this.stick; S.id = null; S.x = S.y = 0; S.run = false; if (this.stickEl) { this.stickEl.classList.remove('on'); this.stickEl.style.transform = ''; this.stickEl.firstElementChild.style.transform = ''; } }
  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), el = this.stickEl = root.querySelector('#stick'), knob = el.firstElementChild, S = this.stick;
    zone.addEventListener('pointerdown', e => {
      if (S.id !== null || !this.enabled) return;
      e.preventDefault(); this.setDevice('touch');
      try { zone.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      const r = el.getBoundingClientRect();
      S.id = e.pointerId; S.ox = e.clientX; S.oy = e.clientY; S.R = r.width / 2;
      el.style.transform = `translate(${e.clientX - (r.left + r.width / 2)}px, ${e.clientY - (r.top + r.height / 2)}px)`; el.classList.add('on');
    });
    zone.addEventListener('pointermove', e => {
      if (e.pointerId !== S.id) return;
      const dx = e.clientX - S.ox, dy = e.clientY - S.oy, d = Math.hypot(dx, dy), m = Math.min(1, d / S.R);
      knob.style.transform = `translate(${d ? dx / d * m * S.R * 0.7 : 0}px, ${d ? dy / d * m * S.R * 0.7 : 0}px)`;
      if (m < T.stickDeadzone) { S.x = S.y = 0; S.run = false; return; }
      const v = ((m - T.stickDeadzone) / (1 - T.stickDeadzone)) ** (T.stickCurve * 0.8);
      S.x = dx / d * v; S.y = -dy / d * v; S.run = d > S.R * 1.25;
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === S.id) this.releaseStick(); });
    for (const b of root.querySelectorAll('[data-act]')) {
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); if (!this.enabled) return; this.setDevice('touch');
        try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
        this.btns.set(e.pointerId, b); b.classList.add('on'); this.down(b.dataset.act, 't' + e.pointerId);
      });
      const end = e => { if (this.btns.get(e.pointerId) !== b) return; this.btns.delete(e.pointerId); b.classList.remove('on'); this.up('t' + e.pointerId); };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, end);
      b.addEventListener('click', e => { if (e.detail === 0 && this.enabled) this.pressed.add(b.dataset.act); });
    }
  }

  poll() {
    let p = null; for (const q of navigator.getGamepads?.() || []) if (q && q.connected && q.mapping === 'standard') { p = q; break; }
    const P = this.pad; if (!p) { P.x = P.y = P.cx = P.cy = 0; return; }
    const shape = (x, y) => { const m = Math.hypot(x, y); if (m < T.stickDeadzone) return [0, 0]; const s = Math.min(1, (m - T.stickDeadzone) / (1 - T.stickDeadzone)) ** T.stickCurve; return [x / m * s, y / m * s]; };
    [P.x, P.y] = shape(p.axes[0] || 0, -(p.axes[1] || 0)); [P.cx, P.cy] = shape(p.axes[2] || 0, p.axes[3] || 0);
    if (P.x || P.y || P.cx || P.cy) this.setDevice('pad');
    for (const i in PAD) {
      const on = !!p.buttons[i]?.pressed, a = PAD[i];
      if (on === !!P.prev[i]) continue; P.prev[i] = on;
      if (!on) { this.up('p' + i); continue; }
      this.setDevice('pad');
      if (!this.enabled) { this.onMenu(a); continue; }
      if (this.asking && (a === 'up' || a === 'down' || a === 'use')) { this.onAction(a === 'up' ? 'prev' : a === 'down' ? 'next' : 'choose'); continue; }
      this.down(a, 'p' + i);
    }
    if (this.asking || !this.enabled) {
      const d = P.y > 0.6 ? 'up' : P.y < -0.6 ? 'down' : '';
      if (d && d !== P.flick) { if (this.enabled) this.onAction(d === 'up' ? 'prev' : 'next'); else this.onMenu(d); }
      P.flick = d;
    }
  }
  rumble(k, ms) {
    if (!this.prefs.rumble) return;
    if (this.device === 'touch') navigator.vibrate?.(Math.min(ms, 60));
    else if (this.device === 'pad') for (const q of navigator.getGamepads?.() || []) q?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k })?.catch?.(() => {});
  }

  read(dt) {
    const I = noInput();
    if (!this.enabled) { this.pressed.clear(); return I; }
    I.x = this.axis('left', 'right'); I.y = this.axis('down', 'up');
    if (this.stick.x || this.stick.y) { I.x = this.stick.x; I.y = this.stick.y; } else if (this.pad.x || this.pad.y) { I.x = this.pad.x; I.y = this.pad.y; }
    const mode = this.prefs.runMode;
    I.run = mode === 'always' ? !this.isHeld('run') : mode === 'toggle' ? this.runOn : this.isHeld('run') || !!this.stick.run;
    I.use = this.isHeld('use'); I.useP = this.pressed.has('use') || (this.talking && this.pressed.has('dodge'));
    I.dodgeP = this.pressed.has('dodge') && !this.talking; I.scanP = this.pressed.has('scan');
    if (this.pressed.has('skip')) I.skip = true;
    // holding the continue button skips the scene
    if (this.talking && I.use) { this.skipT += dt; if (this.skipT > T.skipHoldS + 0.3) { I.skip = true; this.skipT = -1; } } else this.skipT = 0;
    I.pick = this.pick; I.emote = this.emote; this.pick = -1; this.emote = -1;
    this.look[0] += ((this.isHeld('camR') ? 1 : 0) - (this.isHeld('camL') ? 1 : 0) + this.pad.cx * this.prefs.sens) * T.camKeyRate * dt;
    this.look[1] += this.pad.cy * T.camKeyRate * 0.6 * dt * (this.prefs.invert ? -1 : 1);
    this.pressed.clear();
    return I;
  }
  takeLook() { const l = this.look; this.look = [0, 0]; return l; }
}
