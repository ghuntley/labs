// Keyboard, mouse, gamepad and touch, folded into one action state.
import { T } from './tuning.js';

export const ACTIONS = [
  ['up', 'Move up'], ['down', 'Move down'], ['left', 'Move left'], ['right', 'Move right'],
  ['slash', 'Slash'], ['dash', 'Flicker (dash)'], ['shoot', 'Fire'], ['heal', 'Repair'], ['use', 'Interact'],
  ['swap', 'Change sidearm'], ['burst', 'Chorus'], ['map', 'Chart'], ['regroup', 'Regroup'], ['pause', 'Pause'],
];
export const DEFAULT_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  slash: ['KeyJ', 'KeyZ'], dash: ['Space', 'ShiftLeft', 'KeyK'], shoot: ['KeyL', 'KeyX'], heal: ['KeyQ', 'KeyH'], use: ['KeyE', 'Enter'],
  swap: ['KeyR', 'KeyC'], burst: ['KeyF', 'KeyV'], map: ['Tab', 'KeyM'], regroup: ['KeyG'], pause: ['Escape', 'KeyP'],
};
const PAD = { 0: 'dash', 2: 'slash', 1: 'shoot', 3: 'use', 4: 'heal', 5: 'swap', 7: 'shoot', 6: 'burst', 8: 'map', 9: 'pause', 12: 'regroup', 13: 'heal' };
export const PAD_NAMES = { slash: 'X', dash: 'A', shoot: 'B', use: 'Y', heal: 'LB', swap: 'RB', burst: 'LT', map: 'BACK', regroup: '↑', pause: 'START', move: 'L' };

export function keyName(c) {
  if (!c) return '—';
  return ({ Space: 'SPACE', ShiftLeft: 'SHIFT', ShiftRight: 'R-SHIFT', ControlLeft: 'CTRL', Escape: 'ESC', Enter: 'ENTER', Tab: 'TAB', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backspace: 'BKSP' })[c]
    || c.replace(/^Key|^Digit/, '').replace('Numpad', 'NUM').toUpperCase();
}

export function shape(x, y, dz = T.stickDeadzone) {
  const m = Math.hypot(x, y);
  if (m < dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** T.stickCurve;
  // games like this want brisk starts: keep a floor under the curve
  const s = (0.35 + 0.65 * k) / m;
  return [x * s, y * s];
}

export class Input {
  constructor(surface, prefs) {
    this.prefs = prefs; this.surface = surface;
    this.down = new Map(); // code -> order
    this.order = 0;
    this.press = {}; this.held = new Set();
    this.mouse = { x: 0, y: 0, on: false, l: false, r: false, t: 0 };
    this.touch = { id: null, ox: 0, oy: 0, x: 0, y: 0, held: new Map() };
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.enabled = false; this.capture = null; this.padPrev = []; this.padAim = null; this.padMove = [0, 0];
    this.onAction = null; this.onDevice = null; this.onPadMenu = null;

    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    surface.addEventListener('mousemove', e => { if (e.movementX || e.movementY || !this.mouse.on) { this.mouse.x = e.clientX; this.mouse.y = e.clientY; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) { this.mouse.on = true; this.setDevice('keys'); } } });
    surface.addEventListener('mousedown', e => {
      if (!this.enabled || e.target.closest?.('button')) return;
      if (performance.now() - (this.lastTouch || 0) < 800) return;
      this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.on = true; this.setDevice('keys');
      if (e.button === 0) { this.mouse.l = true; this.fire('slash'); }
      if (e.button === 2) { this.mouse.r = true; this.fire('shoot'); }
      if (e.button === 1) { e.preventDefault(); this.fire('dash'); }
    });
    addEventListener('mouseup', e => { if (e.button === 0) this.mouse.l = false; if (e.button === 2) this.mouse.r = false; });
    surface.addEventListener('wheel', e => { if (this.enabled && Math.abs(e.deltaY) > 20 && performance.now() - (this.wheelT || 0) > 250) { this.wheelT = performance.now(); this.fire('swap'); } }, { passive: true });
    surface.addEventListener('contextmenu', e => e.preventDefault());
  }
  setDevice(d) { if (d !== this.device) { this.device = d; if (d !== 'keys') this.mouse.on = false; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.prefs.keys) if (this.prefs.keys[a].includes(code)) return a; return null; }
  key(e, down) {
    if (this.capture) { if (down) { e.preventDefault(); e.stopPropagation(); const c = this.capture; this.capture = null; c(e.code); } return; }
    if (!down) { this.down.delete(e.code); return; }
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
    if (document.querySelector('dialog[open]')) return;
    const a = this.actionFor(e.code);
    if (e.ctrlKey || e.metaKey || e.altKey) { if (!(a && this.enabled)) return; }
    this.setDevice('keys');
    if (!this.enabled) { if (a && !e.repeat) this.onAction?.(a, e); return; }
    if (!a) { if (/^Digit[1-3]$/.test(e.code)) this.press['gun' + (e.code[5] - 1)] = true; return; }
    if (e.code === 'Enter' && e.target instanceof HTMLButtonElement) return;
    e.preventDefault();
    if (e.repeat) return;
    this.down.set(e.code, ++this.order);
    if (['slash', 'shoot'].includes(a)) this.mouse.on = false; // keyboard attacks aim where you walk
    this.fire(a);
  }
  fire(a) {
    if (a === 'pause' || a === 'map' || a === 'regroup') { this.onAction?.(a); return; }
    if (['up', 'down', 'left', 'right'].includes(a)) return;
    this.press[a] = true;
  }
  isDown(a) { let best = 0; for (const c of this.prefs.keys[a] || []) { const o = this.down.get(c); if (o > best) best = o; } return best; }
  clear() {
    this.down.clear(); this.press = {}; this.mouse.l = this.mouse.r = false; this.held.clear();
    this.touch.id = null; this.touch.x = this.touch.y = 0;
    for (const el of this.touch.held.values()) el.classList.remove('on');
    this.touch.held.clear(); this.stickEl?.classList.remove('on');
  }

  bindTouch(root, stick) {
    this.stickEl = stick; const knob = stick.firstElementChild, t = this.touch, R = 52;
    const setStick = (x, y) => {
      let dx = x - t.ox, dy = y - t.oy; const m = Math.hypot(dx, dy);
      if (m > R) { // drag the base along so reversing is instant
        const pull = m - R; t.ox += (dx / m) * pull; t.oy += (dy / m) * pull; dx *= R / m; dy *= R / m;
        stick.style.transform = `translate(${t.ox}px,${t.oy}px)`;
      }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      [t.x, t.y] = shape(dx / R, dy / R, 0.12);
    };
    root.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' || !this.enabled) return;
      this.lastTouch = performance.now(); this.setDevice('touch');
      const btn = e.composedPath().find(n => n.dataset?.act);
      e.preventDefault();
      try { root.setPointerCapture(e.pointerId); } catch {}
      if (btn) { t.held.set(e.pointerId, btn); btn.classList.add('on'); this.fire(btn.dataset.act); return; }
      if (t.id === null) { t.id = e.pointerId; t.ox = e.clientX; t.oy = e.clientY; t.x = t.y = 0; stick.style.transform = `translate(${t.ox}px,${t.oy}px)`; knob.style.transform = ''; stick.classList.add('on'); }
    });
    root.addEventListener('pointermove', e => { if (e.pointerId === t.id) { e.preventDefault(); setStick(e.clientX, e.clientY); } });
    const up = e => {
      if (e.pointerId === t.id) { t.id = null; t.x = t.y = 0; stick.classList.remove('on'); }
      const b = t.held.get(e.pointerId); if (b) { b.classList.remove('on'); t.held.delete(e.pointerId); }
      if (e.pointerType !== 'mouse') this.lastTouch = performance.now();
    };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(ev, up);
  }

  pollPad() {
    const pads = navigator.getGamepads?.() || [];
    let gp = null; for (const p of pads) if (p && p.connected && p.mapping === 'standard') { gp = p; break; }
    if (!gp) for (const p of pads) if (p && p.connected) { gp = p; break; }
    this.held.clear(); this.padMove = [0, 0]; this.padAim = null;
    if (!gp) return;
    const mv = shape(gp.axes[0] || 0, gp.axes[1] || 0), ax = gp.axes[2] || 0, ay = gp.axes[3] || 0;
    if (mv[0] || mv[1] || Math.hypot(ax, ay) > 0.5) this.setDevice('pad');
    this.padMove = mv;
    if (Math.hypot(ax, ay) > 0.4) this.padAim = Math.atan2(ay, ax);
    gp.buttons.forEach((b, i) => {
      const on = b.pressed || b.value > 0.5, was = this.padPrev[i];
      this.padPrev[i] = on;
      if (on && !was) {
        this.setDevice('pad');
        if (!this.enabled || document.querySelector('dialog[open]')) { this.onPadMenu?.(i); return; }
        if (PAD[i]) this.fire(PAD[i]);
      }
      if (on && PAD[i] && this.enabled) this.held.add(PAD[i]);
    });
    // stick navigation in menus
    const nav = mv[1] > 0.6 ? 13 : mv[1] < -0.6 ? 12 : mv[0] > 0.6 ? 15 : mv[0] < -0.6 ? 14 : 0;
    if (!this.enabled && nav && nav !== this.navPrev) this.onPadMenu?.(nav);
    this.navPrev = nav;
  }

  // aimAt(x, y) -> world angle from the player to a screen point
  read(aimAt) {
    const u = this.isDown('up'), d = this.isDown('down'), l = this.isDown('left'), r = this.isDown('right');
    let mx = (r > l ? 1 : 0) - (l > r ? 1 : 0), mz = (d > u ? 1 : 0) - (u > d ? 1 : 0);
    if (mx && mz) { mx *= Math.SQRT1_2; mz *= Math.SQRT1_2; }
    if (this.padMove[0] || this.padMove[1]) [mx, mz] = this.padMove;
    if (this.touch.id !== null) { mx = this.touch.x; mz = this.touch.y; }
    const held = {};
    for (const a of ['slash', 'shoot', 'dash', 'heal', 'use']) held[a] = !!this.isDown(a) || this.held.has(a);
    if (this.mouse.l) held.slash = true;
    if (this.mouse.r) held.shoot = true;
    for (const b of this.touch.held.values()) held[b.dataset.act] = true;
    let aim = null, assist = true;
    if (this.device === 'keys' && this.mouse.on && this.prefs.mouseAim !== false) { aim = aimAt(this.mouse.x, this.mouse.y); assist = false; }
    else if (this.device === 'pad' && this.padAim !== null) aim = this.padAim;
    const inp = { mx, mz, aim, aimAssist: assist, touch: this.device === 'touch' || (this.device !== 'keys' && aim === null) || (this.device === 'keys' && aim === null), press: this.press, held };
    this.press = {};
    return inp;
  }
  rumble(k, ms) {
    if (!this.prefs.rumble) return;
    try {
      if (this.device === 'touch') navigator.vibrate?.(ms);
      else if (this.device === 'pad') for (const p of navigator.getGamepads?.() || []) p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k }).catch?.(() => {});
    } catch {}
  }
}
