// Keyboard, mouse, gamepad and touch folded into the input the simulation reads.
import { T } from '../core/tuning.js';

export const ACTIONS = [
  ['fwd', 'Forward'], ['back', 'Back'], ['left', 'Strafe left'], ['right', 'Strafe right'], ['up', 'Rise'], ['down', 'Sink'],
  ['rollL', 'Roll left'], ['rollR', 'Roll right'], ['level', 'Level out'],
  ['turnL', 'Turn left'], ['turnR', 'Turn right'], ['turnU', 'Look up'], ['turnD', 'Look down'],
  ['fire', 'Fire'], ['line', 'Grapnel (hold)'], ['jet', 'Jet (hold)'], ['dash', 'Dash'], ['drift', 'Drift (hold)'], ['melee', 'Strike'], ['zoom', 'Zoom'],
  ['use', 'Use / board'], ['swap', 'Next weapon'], ['w1', 'Weapon 1'], ['w2', 'Weapon 2'], ['w3', 'Weapon 3'],
  ['cam', 'Change view'], ['skip', 'Skip line'],
  ['c0', 'Call: attack'], ['c1', 'Call: defend'], ['c2', 'Call: help'], ['c3', 'Call: on my way'], ['c4', 'Call: nice shot'], ['pause', 'Pause'],
];
export const DEFAULT_KEYS = {
  fwd: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'], up: ['Space'], down: ['KeyC'],
  rollL: ['KeyQ'], rollR: ['KeyE'], level: ['KeyL'],
  turnL: ['ArrowLeft'], turnR: ['ArrowRight'], turnU: ['ArrowUp'], turnD: ['ArrowDown'],
  fire: ['KeyJ'], line: ['KeyR'], jet: ['ShiftLeft', 'ShiftRight'], dash: ['KeyV'], drift: ['KeyX'], melee: ['KeyG'], zoom: ['KeyZ'],
  use: ['KeyF'], swap: ['KeyK'], w1: ['Digit1'], w2: ['Digit2'], w3: ['Digit3'],
  cam: ['KeyT'], skip: ['Enter', 'NumpadEnter'],
  c0: ['Digit4'], c1: ['Digit5'], c2: ['Digit6'], c3: ['Digit7'], c4: ['Digit8'], pause: ['Escape', 'KeyP'],
};
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', Escape: 'Esc', NumpadEnter: 'Enter', AltLeft: 'Alt' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));
const EDGES = new Set(['dash', 'melee', 'use', 'swap', 'w1', 'w2', 'w3', 'cam', 'skip', 'c0', 'c1', 'c2', 'c3', 'c4', 'fire']);

export function shapeStick(x, y, dz = T.stickDead, curve = T.stickCurve) {
  const m = Math.hypot(x, y);
  if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** curve / m;
  return [x * k, y * k];
}

export class Input {
  constructor(surface, opts) {
    this.surface = surface; this.opts = opts; this.enabled = false;
    this.held = new Set(); this.edge = new Set(); this.mouse = new Set();
    this.dx = 0; this.dy = 0; this.wheel = 0;
    this.touch = { x: 0, y: 0, held: new Set() };
    this.padPrev = []; this.pad = null; this.latch = {};
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.locked = false; this.noLock = !surface.requestPointerLock;
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked; this.locked = document.pointerLockElement === surface;
      if (was && !this.locked) { this.mouse.clear(); if (this.enabled && !this.releasing) this.onUnlock?.(); }
      this.releasing = false; this.onLock?.(this.locked);
    });
    document.addEventListener('pointerlockerror', () => { this.fails = (this.fails || 0) + 1; if (this.fails > 2) this.noLock = true; });
    surface.addEventListener('mousedown', e => {
      if (!this.enabled) return;
      this.setDevice('keys');
      if (!this.locked && !this.noLock) { this.lock(); return; }
      this.mouse.add(e.button);
      if (e.button === 0) this.edge.add('fire');
      if (e.button === 1) { e.preventDefault(); this.edge.add('swap'); }
    });
    addEventListener('mouseup', e => this.mouse.delete(e.button));
    addEventListener('mousemove', e => {
      if (!this.enabled) return;
      if (this.locked || (this.noLock && this.mouse.size)) {
        const x = e.movementX || 0, y = e.movementY || 0;
        if (Math.abs(x) < 600 && Math.abs(y) < 600) { this.dx += x * T.mouseRad; this.dy += y * T.mouseRad; }
      }
    });
    surface.addEventListener('wheel', e => { if (!this.enabled) return; e.preventDefault(); const now = performance.now(); if (now - this.wheel > 120 && Math.abs(e.deltaY) > 2) { this.wheel = now; this.edge.add(e.deltaY > 0 ? 'swap' : 'swapB'); } }, { passive: false });
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.setDevice('touch'); }, true);
  }
  lock() {
    if (this.noLock || this.locked || this.device === 'touch') return;
    try { const p = this.surface.requestPointerLock(); p?.catch?.(() => {}); } catch { this.noLock = true; }
  }
  unlock() { if (document.pointerLockElement) { this.releasing = true; document.exitPointerLock(); } }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }

  key(e, down) {
    if (this.capture && down) { e.preventDefault(); e.stopPropagation(); const c = this.capture; this.capture = null; c(e.code); return; }
    const a = this.actionFor(e.code); if (!a) return;
    if (!down) { this.held.delete(a); return; }
    if (!this.enabled) return;
    if (e.composedPath?.().some(n => n.matches?.('dialog,input,select,textarea'))) return;
    if (e.metaKey) return;
    e.preventDefault();
    if (e.repeat) return;
    if (this.device !== 'keys') this.setDevice('keys');
    this.press(a);
  }
  press(a) {
    if (a === 'pause') { this.onPause?.(); return; }
    this.held.add(a);
    if (EDGES.has(a)) this.edge.add(a);
    if ((a === 'jet' || a === 'drift') && this.opts.toggle) this.latch[a] = !this.latch[a];
  }
  clear() {
    this.held.clear(); this.edge.clear(); this.mouse.clear(); this.touch.held.clear(); this.touch.x = this.touch.y = 0;
    this.dx = this.dy = 0; this.latch = {}; this.resetTouch?.();
  }
  on(a) { return this.held.has(a) || this.touch.held.has(a) || !!this.pad?.held.has(a); }
  take(a) { return this.edge.delete(a); }
  axis(n, p) { return (this.on(p) ? 1 : 0) - (this.on(n) ? 1 : 0); }

  pollPad() {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) return (this.pad = null);
    const b = i => !!gp.buttons[i]?.pressed;
    const [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0, T.stickDead, 1.2);
    const [lx, ly] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const map = { 0: 'up', 1: 'down', 2: 'use', 3: 'swap', 4: 'rollL', 5: 'rollR', 6: 'line', 7: 'fire', 8: 'skip', 9: 'pause', 10: 'jet', 11: 'dash', 12: 'cam', 13: 'drift', 14: 'c0', 15: 'c1' };
    const held = new Set();
    for (const i in map) {
      const on = b(+i), a = map[i];
      if (on) held.add(a);
      if (on && !this.padPrev[i]) {
        this.setDevice('pad');
        if (this.enabled) { if (a === 'pause') this.onPause?.(); else { if (EDGES.has(a)) this.edge.add(a); if (a === 'jet' || a === 'drift') this.latch[a] = !this.latch[a]; } }
        else this.onPadMenu?.(+i);
      }
      this.padPrev[i] = on;
    }
    if (x || y || lx || ly) this.setDevice('pad');
    return (this.pad = { x, y: -y, lx, ly, held });
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try {
      if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {});
      else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s));
    } catch { /* optional */ }
  }

  /** Look movement since the last call, in radians: [yaw left, pitch up, roll left]. */
  look(dt, slow = 1) {
    const k = (this.opts.sens || 1) * slow;
    let yaw = -this.dx * k, pitch = -this.dy * k; this.dx = this.dy = 0;
    yaw += this.axis('turnR', 'turnL') * T.turnRate * 0.8 * dt * slow; pitch += this.axis('turnD', 'turnU') * T.turnRate * 0.7 * dt * slow;
    if (this.pad) { yaw -= this.pad.lx * T.turnRate * 1.2 * dt * k; pitch -= this.pad.ly * T.turnRate * dt * k; }
    if (this.opts.invert) pitch = -pitch;
    return [yaw, pitch, this.axis('rollR', 'rollL') * T.rollRate * dt];
  }

  /** Write movement and buttons into a body's input, once per simulation step. */
  write(I) {
    let mx = this.axis('left', 'right'), mz = this.axis('back', 'fwd'); const my = this.axis('down', 'up');
    if (this.touch.x || this.touch.y) { mx = this.touch.x; mz = this.touch.y; }
    if (this.pad && (this.pad.x || this.pad.y)) { mx = this.pad.x; mz = this.pad.y; }
    I.mx = mx; I.my = my; I.mz = mz;
    const tog = a => (this.opts.toggle || (this.device === 'pad') ? !!this.latch[a] : this.on(a));
    I.jet = tog('jet'); I.drift = tog('drift');
    I.fire = this.on('fire') || this.mouse.has(0) || this.take('fire');
    I.line = this.on('line') || this.mouse.has(2);
    I.useHeld = this.on('use');
    if (this.take('dash')) I.dash = true;
    if (this.take('melee')) I.melee = true;
    if (this.take('use')) I.use = true;
    if (this.take('swap')) I.swap = 99;
    if (this.take('swapB')) I.swap = 98;
    for (let i = 0; i < 3; i++) if (this.take('w' + (i + 1))) I.swap = i;
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, lookz = root.querySelector('#lookzone');
    let id = null, cx = 0, cy = 0; const R = 56;
    const place = () => { stick.style.transform = `translate(${cx - stick.offsetLeft - stick.offsetWidth / 2}px,${cy - stick.offsetTop - stick.offsetHeight / 2}px)`; };
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
      if (d > R) { cx += dx * (1 - R / d); cy += dy * (1 - R / d); dx = e.clientX - cx; dy = e.clientY - cy; place(); }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.1, 1.1);
    };
    const grab = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return;
      e.preventDefault(); this.setDevice('touch');
      id = e.pointerId; cx = e.clientX; cy = e.clientY; grab(zone, e);
      stick.classList.add('on'); place(); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
    const resets = [reset];
    const drag = (el, onDown, onUp) => {
      let pid = null, px = 0, py = 0;
      const off = () => { if (pid === null) return; pid = null; onUp?.(); };
      resets.push(off);
      el.addEventListener('pointerdown', e => { if (pid !== null || !this.enabled) return; e.preventDefault(); this.setDevice('touch'); pid = e.pointerId; px = e.clientX; py = e.clientY; grab(el, e); onDown?.(); });
      el.addEventListener('pointermove', e => { if (e.pointerId !== pid) return; this.dx += (e.clientX - px) * T.touchRad; this.dy += (e.clientY - py) * T.touchRad; px = e.clientX; py = e.clientY; });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, e => { if (e.pointerId === pid) off(); });
    };
    drag(lookz);
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act;
      drag(btn, () => {
        this.touch.held.add(a); btn.setAttribute('aria-pressed', 'true');
        if (EDGES.has(a)) this.edge.add(a);
        if ((a === 'jet' || a === 'drift') && this.opts.toggle) this.latch[a] = !this.latch[a];
      }, () => { this.touch.held.delete(a); btn.setAttribute('aria-pressed', 'false'); });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
