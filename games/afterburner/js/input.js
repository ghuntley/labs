// Keyboard, mouse, gamepad and touch, folded into one action state.
import { T } from './tuning.js';

export const ACTIONS = [
  ['left', 'Steer left'], ['right', 'Steer right'], ['up', 'Climb'], ['down', 'Dive'],
  ['fire', 'Cannon'], ['missile', 'Missiles'], ['boost', 'Afterburner'],
  ['rollL', 'Roll left'], ['rollR', 'Roll right'], ['roll', 'Roll'], ['pause', 'Pause'],
];
export const DEFAULT_KEYS = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  fire: ['Space', 'KeyJ'], missile: ['KeyK', 'KeyF', 'Enter'], boost: ['ShiftLeft', 'ShiftRight', 'KeyL'],
  rollL: ['KeyQ'], rollR: ['KeyE'], roll: ['KeyR'], pause: ['Escape', 'KeyP'],
};

export function shapeStick(x, y, dz = T.stickDeadzone, curve = T.stickCurve) {
  const m = Math.hypot(x, y);
  if (m < dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** curve / m;
  return [x * k, y * k];
}

const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));

export class Input {
  constructor(surface, opts) {
    this.opts = opts; // { keys, invert, mouse, toggleBoost, doubleTap }
    this.held = new Map(); // action -> order
    this.order = 0;
    this.edges = { missile: false, roll: 0, fireTap: false };
    this.taps = {};
    this.touch = { x: 0, y: 0, held: new Set() };
    this.mouse = null; this.mouseFire = false;
    this.pad = { prev: [] };
    this.enabled = false;
    this.boostLatch = false;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.onPause = () => {}; this.onDevice = () => {}; this.onAny = () => {};
    this.capture = null;

    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());

    surface.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || !this.enabled || !this.opts.mouse) return;
      this.mouse = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2];
      this.useMouse = true; this.setDevice('mouse');
    });
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || !this.enabled) return;
      if (e.button === 0) { this.mouseFire = true; this.edges.fireTap = true; }
      if (e.button === 2) this.edges.missile = true;
      if (e.button === 1) { e.preventDefault(); this.edges.roll = 2; }
    });
    addEventListener('pointerup', e => { if (e.pointerType === 'mouse' && e.button === 0) this.mouseFire = false; });
    surface.addEventListener('contextmenu', e => e.preventDefault());
  }

  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }

  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    const a = this.actionFor(e.code);
    if (!a) return;
    if (!this.enabled) { if (!down) this.held.delete(a); return; }
    if (e.target instanceof HTMLElement && e.target.closest?.('dialog,input,select,textarea')) return;
    e.preventDefault();
    if (down) {
      if (e.repeat) return;
      this.setDevice('keys');
      this.press(a);
    } else this.release(a);
  }

  press(a) {
    this.onAny();
    if (a === 'pause') { this.onPause(); return; }
    this.held.set(a, ++this.order);
    const now = performance.now() / 1000;
    if (a === 'left' || a === 'right' || a === 'up' || a === 'down') {
      this.useMouse = false;
      if (this.opts.doubleTap && (a === 'left' || a === 'right')) {
        if (now - (this.taps[a] || -9) < T.doubleTapSec) { this.edges.roll = a === 'left' ? -1 : 1; this.taps[a] = -9; }
        else this.taps[a] = now;
      }
    }
    if (a === 'fire') this.edges.fireTap = true;
    if (a === 'missile') this.edges.missile = true;
    if (a === 'rollL') this.edges.roll = -1;
    if (a === 'rollR') this.edges.roll = 1;
    if (a === 'roll') this.edges.roll = 2;
    if (a === 'boost' && this.opts.toggleBoost) this.boostLatch = !this.boostLatch;
  }
  release(a) { this.held.delete(a); }

  clear() {
    this.held.clear(); this.touch.held.clear(); this.touch.x = this.touch.y = 0;
    this.mouseFire = false; this.boostLatch = false;
    this.edges = { missile: false, roll: 0, fireTap: false };
    this.resetTouch?.();
  }

  axis(neg, pos) {
    const a = this.held.get(neg) || 0, b = this.held.get(pos) || 0;
    return a === b ? 0 : b > a ? 1 : -1; // newest press wins
  }

  pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const p of pads) if (p && p.connected && p.mapping === 'standard') { gp = p; break; }
    if (!gp) return null;
    this.gp = gp;
    const b = i => !!gp.buttons[i]?.pressed;
    const [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0);
    const map = { 0: 'fire', 7: 'fire', 1: 'missile', 2: 'missile', 5: 'missile', 6: 'boost', 3: 'boost', 4: 'roll', 9: 'pause', 14: 'rollL', 15: 'rollR' };
    const now = [];
    for (const i in map) {
      now[i] = b(+i);
      if (now[i] && !this.pad.prev[i]) {
        this.setDevice('pad');
        if (this.enabled) { this.press(map[i]); this.held.delete(map[i]); } else this.onPadMenu?.(+i);
      }
    }
    this.pad.prev = now;
    if (x || y) { this.setDevice('pad'); this.useMouse = false; }
    return { x, y: -y, fire: b(0) || b(7), boost: b(6) || b(3) };
  }

  rumble(strong, weak, ms) {
    if (!this.opts.rumble) return;
    try {
      if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {});
      else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * (0.4 + strong)));
    } catch { /* optional */ }
  }

  // Snapshot for one simulation step; edges are consumed.
  read() {
    const pad = this.padState;
    let mx = this.axis('left', 'right'), my = this.axis('down', 'up');
    if (mx && my) { mx *= 0.8; my *= 0.8; }
    if (this.touch.x || this.touch.y) { mx = this.touch.x; my = this.touch.y; }
    if (pad && (pad.x || pad.y)) { mx = pad.x; my = pad.y; }
    if (this.opts.invert) my = -my;
    const th = this.touch.held;
    const boostHeld = this.held.has('boost') || th.has('boost') || !!pad?.boost;
    const s = {
      mx, my, fire: this.held.has('fire') || th.has('fire') || this.mouseFire || !!pad?.fire,
      boost: this.opts.toggleBoost ? this.boostLatch : boostHeld,
      missile: this.edges.missile, roll: this.edges.roll, fireTap: this.edges.fireTap,
    };
    if (this.useMouse && this.mouse && this.opts.mouse) { s.tx = Math.max(-1, Math.min(1, this.mouse[0] * 1.25)); s.ty = Math.max(-1, Math.min(1, this.mouse[1] * 1.25)); }
    this.edges.missile = false; this.edges.roll = 0; this.edges.fireTap = false;
    return s;
  }

  // ------------------------------------------------------------ touch
  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild;
    let id = null, cx = 0, cy = 0;
    const R = 56;
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; knob.style.transform = ''; stick.classList.remove('on'); stick.style.transform = ''; stick.setAttribute('aria-pressed', 'false'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
      if (d > R) { // drag the base along so reversing is immediate
        cx += dx * (1 - R / d); cy += dy * (1 - R / d); dx = e.clientX - cx; dy = e.clientY - cy; place();
      }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.08, 1.2);
    };
    const place = () => { const r = stick.parentElement.getBoundingClientRect(); stick.style.transform = `translate(${cx - r.left - stick.offsetLeft - stick.offsetWidth / 2}px,${cy - r.top - stick.offsetTop - stick.offsetHeight / 2}px)`; };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return;
      e.preventDefault();
      this.setDevice('touch'); this.onAny();
      id = e.pointerId; cx = e.clientX; cy = e.clientY;
      try { zone.setPointerCapture(id); } catch { /* synthetic */ }
      stick.classList.add('on'); stick.setAttribute('aria-pressed', 'true'); place(); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });

    const resets = [reset];
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null;
      const off = () => { pid = null; this.touch.held.delete(a); btn.setAttribute('aria-pressed', 'false'); };
      resets.push(off);
      btn.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (!this.enabled) return;
        this.setDevice('touch');
        pid = e.pointerId;
        try { btn.setPointerCapture(pid); } catch { /* synthetic */ }
        btn.setAttribute('aria-pressed', 'true');
        this.touch.held.add(a);
        this.press(a); this.held.delete(a);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      // keyboard / assistive activation
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) { this.press(a); this.held.delete(a); } });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
