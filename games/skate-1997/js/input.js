// Keyboard, gamepad and touch, merged into one intent per frame.
import { noInput } from './skater.js';
import { T } from './tuning.js';

export const ACTIONS = [
  ['up', 'Push'], ['down', 'Brake / slide'], ['left', 'Steer left'], ['right', 'Steer right'],
  ['jump', 'Ollie'], ['flip', 'Flip trick'], ['grab', 'Grab'], ['boost', 'Fizz boost'], ['act', 'Action / skitch'],
  ['manual', 'Manual'], ['pose', 'Pose / taunt'], ['join', 'Join event'], ['radio', 'Change station'], ['map', 'Map'], ['pause', 'Pause'],
];
export const DEFAULT_KEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', flip: 'KeyJ', grab: 'KeyK', boost: 'ShiftLeft', act: 'KeyE', manual: 'KeyL', pose: 'KeyQ', join: 'KeyG', radio: 'KeyR', map: 'KeyM', pause: 'Escape' };
const ALT = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyF: 'act', ShiftRight: 'boost', Enter: 'act', KeyP: 'pause', Tab: 'map' };
const EDGE = { jump: 'jumpP', flip: 'flipP', grab: 'grabP', boost: 'boostP', act: 'actP', manual: 'manualP', pose: 'poseP' };
const HELD = ['jump', 'grab', 'boost', 'act'];

export const keyName = c => !c ? '—' : c.replace(/^Key|^Digit/, '').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'R-Shift').replace('ControlLeft', 'Ctrl').replace('Escape', 'Esc').replace('Arrow', '');

export function shape(v, dead = T.stickDead, curve = T.stickCurve) {
  const a = Math.abs(v); if (a < dead) return 0;
  return Math.sign(v) * Math.min(1, (a - dead) / (1 - dead)) ** curve;
}

export class Input {
  constructor(keys, onAction) {
    this.keys = { ...DEFAULT_KEYS, ...(keys || {}) };
    this.onAction = onAction; this.state = noInput();
    this.held = new Set(); this.order = []; this.touch = { x: 0, y: 0, held: new Set() };
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.enabled = false; this.pad = []; this.toggleBoost = false; this.boostOn = false; this.capture = null;
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
  }
  actionFor(code) { for (const k in this.keys) if (this.keys[k] === code) return k; return ALT[code]; }
  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const f = this.capture; this.capture = null; f(e.code); return; }
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (document.querySelector('dialog[open]')) return;
    const a = this.actionFor(e.code);
    if (down && /^Digit[1-6]$/.test(e.code) && this.enabled && !a) { this.onAction('emote' + (e.code[5] - 1)); return; }
    if (!a) return;
    if (down) this.setDevice('keys');
    if (!this.enabled) {
      if (!down || e.repeat) return;
      if ((tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') && (e.code === 'Enter' || e.code === 'Space')) return;
      if ((a === 'pause' || a === 'map' || a === 'jump' || a === 'act') && this.onAction(a, e)) e.preventDefault();
      return;
    }
    if (tag === 'BUTTON') e.target.blur();
    e.preventDefault();
    if (down) { if (!e.repeat) this.press(a); } else this.release(a);
  }
  setDevice(d) { if (this.device !== d) { this.device = d; this.onDevice?.(d); } }
  press(a) {
    if (EDGE[a]) this.state[EDGE[a]] = true;
    if (a === 'boost' && this.toggleBoost) this.boostOn = !this.boostOn;
    if (['left', 'right', 'up', 'down'].includes(a)) { this.order = this.order.filter(k => k !== a); this.order.push(a); }
    this.held.add(a);
    if (!EDGE[a] && !['left', 'right', 'up', 'down'].includes(a)) this.onAction(a);
  }
  release(a) { this.held.delete(a); this.order = this.order.filter(k => k !== a); }
  axis(neg, pos) { for (let i = this.order.length - 1; i >= 0; i--) { if (this.order[i] === neg) return -1; if (this.order[i] === pos) return 1; } return 0; }
  clear() { this.held.clear(); this.order = []; this.touch.held.clear(); this.touch.x = this.touch.y = 0; this.boostOn = false; Object.assign(this.state, noInput()); this.onClear?.(); }
  consume() { for (const k in EDGE) this.state[EDGE[k]] = false; }

  poll() {
    const s = this.state;
    let x = this.axis('left', 'right'), y = this.axis('down', 'up');
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && [...pads].find(p => p && p.connected && p.mapping === 'standard');
    const ph = {};
    if (gp) {
      const map = { 0: 'jump', 2: 'flip', 1: 'grab', 3: 'act', 7: 'boost', 5: 'boost', 4: 'manual', 6: 'pose', 9: 'pause', 8: 'map', 12: 'join', 13: 'radio' };
      for (const b in map) { const on = !!gp.buttons[b]?.pressed; if (on && !this.pad[b]) { this.setDevice('pad'); if (this.enabled) this.press(map[b]); else this.onAction(map[b]); this.release(map[b]); } this.pad[b] = on; if (on) ph[map[b]] = true; }
      const gx = shape(gp.axes[0] || 0), gy = -shape(gp.axes[1] || 0);
      if (gx || gy) { x = gx; y = gy; this.setDevice('pad'); }
      if (gp.buttons[14]?.pressed) x = -1; if (gp.buttons[15]?.pressed) x = 1;
    }
    if (this.touch.x || this.touch.y) { x = this.touch.x; y = this.touch.y; }
    s.x = x; s.y = y;
    for (const k of HELD) s[k] = this.held.has(k) || this.touch.held.has(k) || !!ph[k];
    if (this.toggleBoost) s.boost = this.boostOn;
    return s;
  }

  // ----- touch -----
  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild;
    let id = null, ox = 0, oy = 0; const R = 52;
    const home = () => { stick.style.transform = ''; knob.style.transform = ''; stick.setAttribute('aria-pressed', 'false'); };
    const move = e => {
      let dx = e.clientX - ox, dy = e.clientY - oy; const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      this.touch.x = shape(dx / R, 0.12, 1.3); this.touch.y = -shape(dy / R, 0.2, 1);
    };
    zone.addEventListener('pointerdown', e => {
      if (id !== null) return; e.preventDefault(); this.setDevice('touch');
      id = e.pointerId; zone.setPointerCapture(id); ox = e.clientX; oy = e.clientY;
      stick.style.transform = ''; const r = stick.getBoundingClientRect();
      stick.style.transform = `translate(${ox - (r.left + r.width / 2)}px,${oy - (r.top + r.height / 2)}px)`;
      stick.setAttribute('aria-pressed', 'true'); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    const end = e => { if (e.pointerId !== id) return; id = null; this.touch.x = this.touch.y = 0; home(); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, end);
    const resets = [() => { id = null; home(); }];
    for (const b of root.querySelectorAll('[data-act]')) {
      const a = b.dataset.act; let pid = null;
      const off = () => { pid = null; this.touch.held.delete(a); b.setAttribute('aria-pressed', 'false'); };
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); this.setDevice('touch'); pid = e.pointerId;
        try { b.setPointerCapture(pid); } catch { /* synthetic */ }
        b.setAttribute('aria-pressed', 'true'); this.touch.held.add(a);
        if (EDGE[a]) this.state[EDGE[a]] = true; else this.onAction(a);
        if (a === 'boost' && this.toggleBoost) this.boostOn = !this.boostOn;
        if (navigator.vibrate && this.rumble) navigator.vibrate(12);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      resets.push(off);
    }
    this.onClear = () => resets.forEach(f => f());
  }
}
