// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { BTN, ST, STAGE } from '../engine/js/consts.js';
import { FEEL } from '../engine/js/tuning.js';
import { ACTIONS, keysFor, keyName } from './records.js';

const BUTTONS = ['strike', 'heavy', 'counter', 'evade', 'ki', 'special', 'charge'];
const MOUSE = { 0: 'strike', 1: 'heavy', 2: 'counter' };
// standard gamepad mapping
const PAD = { 2: 'strike', 3: 'counter', 1: 'heavy', 0: 'evade', 7: 'ki', 5: 'special', 4: 'charge', 6: 'rise', 13: 'sink', 11: 'lock', 12: 'rise' };
export const GLYPH = {
  pad: { strike: 'X', counter: 'Y', heavy: 'B', evade: 'A', ki: 'RT', special: 'RB', charge: 'LB', rise: 'LT', sink: 'D-pad ↓', lock: 'R3', move: 'Left stick', pause: 'Start' },
  touch: { strike: 'Strike', counter: 'Counter', heavy: 'Heavy', evade: 'Evade', ki: 'Ki', special: 'Special', charge: 'Charge', rise: '▲', sink: '▼', lock: 'Lock', move: 'Left stick', pause: 'II' },
  key: { strike: 'Click', counter: 'R-click' },
};

// Some virtual keyboards and test drivers send only key or keyCode.
const NAMED = { 9: 'Tab', 13: 'Enter', 16: 'ShiftLeft', 17: 'ControlLeft', 27: 'Escape', 32: 'Space', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown' };
export function codeOf(e) {
  if (e.code) return e.code;
  const c = e.keyCode, k = e.key || '';
  if (c >= 65 && c <= 90) return 'Key' + String.fromCharCode(c);
  if (c >= 48 && c <= 57) return 'Digit' + (c - 48);
  if (NAMED[c]) return NAMED[c];
  if (/^[a-z]$/i.test(k)) return 'Key' + k.toUpperCase();
  return k === ' ' ? 'Space' : k === 'Shift' ? 'ShiftLeft' : k;
}

export function shape(x, y, dead = FEEL.stickDeadzone, curve = FEEL.stickCurve) {
  const m = Math.hypot(x, y); if (m < dead) return [0, 0];
  const k = Math.pow(Math.min(1, (m - dead) / (1 - dead)), curve) / m; return [x * k, y * k];
}

export class Input {
  constructor(app, surface) {
    this.app = app; this.surface = surface; this.held = new Set(); this.src = new Map(); this.pressed = 0; this.lookX = 0; this.lookY = 0;
    this.stick = [0, 0]; this.pad = [0, 0]; this.device = app.touch ? 'touch' : 'key'; this.enabled = false; this.toggled = false; this.repeat = 0; this.order = []; this.padPrev = []; this.any = 0; this.locked = false;
    this.rebind();
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    surface.addEventListener('mousedown', e => {
      if (!this.enabled || this.device === 'touch' && performance.now() - (this.touchAt ?? 0) < 800) return;
      const a = MOUSE[e.button]; if (!a) return;
      this.use('key');
      if (!this.locked && app.prefs.mouseLook && surface.requestPointerLock && !app.noLock) { try { surface.requestPointerLock()?.catch?.(() => {}); } catch { /* unsupported */ } }
      this.set('m' + e.button, a, true);
    });
    addEventListener('mouseup', e => { const a = MOUSE[e.button]; if (a) this.set('m' + e.button, a, false); });
    addEventListener('mousemove', e => { if (this.locked && this.enabled && Math.abs(e.movementX) < FEEL.mouseLookMaxPx && Math.abs(e.movementY) < FEEL.mouseLookMaxPx) { const k = FEEL.mouseLookRadPerPx * app.prefs.sens; this.look(e.movementX * k, e.movementY * k); } });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === surface; if (was && !this.locked && this.enabled) app.pause?.(); });
    surface.addEventListener('contextmenu', e => e.preventDefault());
  }
  rebind() { this.map = {}; for (const a in ACTIONS) for (const k of keysFor(this.app.prefs, a)) this.map[k] = a; }
  use(d) { if (this.device !== d) { this.device = d; this.app.deviceChanged?.(d); } }
  label(a) {
    if (this.device !== 'key') return GLYPH[this.device][a] ?? a;
    if (a === 'move') return ['up', 'left', 'down', 'right'].map(k => keyName(keysFor(this.app.prefs, k)[0])).join(this.app.prefs.keys.up ? ' ' : '');
    if (a === 'pause') return 'Esc';
    const k = keyName(keysFor(this.app.prefs, a)[0]);
    return (a === 'strike' || a === 'counter') && !this.app.prefs.keys[a] ? `${GLYPH.key[a]} / ${k}` : k;
  }
  look(x, y) { this.lookX += x; this.lookY += this.app.prefs.invertY ? -y : y; }
  /** Hand the look gathered since the last frame to a camera. */
  steer(cam) { cam.look(this.lookX, this.lookY); this.lookX = this.lookY = 0; }

  key(e, down) {
    const code = codeOf(e); if (!code) return;
    if (this.capture) { if (down) { e.preventDefault(); const c = this.capture; this.capture = null; c(code); } return; }
    const t = e.composedPath?.()[0] ?? e.target;
    if (t?.matches?.('input, textarea, select') && !(t.type === 'range' || t.type === 'checkbox')) return;
    if (down && (code === 'Escape' || code === 'KeyP' && this.enabled)) { if (!e.repeat && this.app.escape?.()) e.preventDefault(); return; }
    if (!this.enabled) { if (!down) this.set(code, this.map[code], false); return; }
    if (e.metaKey || e.altKey) return;
    const a = this.map[code]; if (!a) return;
    e.preventDefault();
    if (e.repeat) return;
    this.use('key'); this.set(code, a, down);
  }
  set(src, a, down) {
    if (!a) return;
    if (down) {
      if (!this.enabled) return;
      const was = this.held.has(a); this.src.set(src, a); this.held.add(a); this.any = performance.now();
      if (was) return;
      if (a === 'lock') { this.app.toggleLock?.(); return; }
      if (a === 'charge' && this.app.prefs.toggleCharge) this.toggled = !this.toggled;
      else if (a !== 'charge') this.toggled = false;
      if (BTN[a]) this.pressed |= BTN[a];
      if (['up', 'down', 'left', 'right'].includes(a)) this.order = [...this.order.filter(o => o !== a), a];
      this.onPress?.(a);
    } else {
      const b = this.src.get(src); if (!b) return; this.src.delete(src);
      if (![...this.src.values()].includes(b)) this.held.delete(b);
    }
  }
  clear() { this.src.clear(); this.held.clear(); this.pressed = 0; this.stick = [0, 0]; this.pad = [0, 0]; this.lookX = this.lookY = 0; this.toggled = false; this.order = []; this.onClear?.(); }
  enable(on) { this.enabled = on; this.clear(); if (!on && this.locked) document.exitPointerLock?.(); }

  axis() {
    // newest key wins on each axis
    const pick = (neg, pos) => { const n = this.held.has(neg), p = this.held.has(pos); if (n && p) return this.order.lastIndexOf(pos) > this.order.lastIndexOf(neg) ? 1 : -1; return (p ? 1 : 0) - (n ? 1 : 0); };
    let x = pick('left', 'right') + this.stick[0] + this.pad[0], y = pick('down', 'up') + this.stick[1] + this.pad[1];
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    return [x, y];
  }

  poll(dt) {
    const pads = navigator.getGamepads?.() ?? []; let gp = null;
    for (const p of pads) if (p && p.connected && p.mapping === 'standard') { gp = p; break; }
    this.gp = gp; if (!gp) { this.pad = [0, 0]; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    const edge = i => b(i) && !this.padPrev[i];
    if (edge(9)) { this.use('pad'); this.app.escape?.(); }
    if (!this.enabled) {
      for (const [i, k] of [[0, 'ok'], [1, 'back'], [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']]) if (edge(i)) { this.use('pad'); this.app.menuNav?.(k); }
    } else {
      for (const i in PAD) if (b(i) !== !!this.padPrev[i]) { this.use('pad'); this.set('p' + i, PAD[i], b(i)); }
      this.pad = shape(gp.axes[0] ?? 0, -(gp.axes[1] ?? 0));
      const [lx, ly] = shape(gp.axes[2] ?? 0, gp.axes[3] ?? 0);
      if (this.pad[0] || this.pad[1] || lx || ly) { this.use('pad'); this.any = performance.now(); }
      const k = FEEL.padLookRadPerSec * this.app.prefs.sens * dt; this.look(lx * k, ly * k * 0.7);
    }
    this.padPrev = gp.buttons.map(x => x.pressed);
  }
  rumble(ms, k = 0.5) {
    if (!this.app.prefs.haptics || !FEEL.on.haptics) return;
    try {
      if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k * 0.6 })?.catch?.(() => {});
      else if (this.device === 'touch') navigator.vibrate?.(ms);
    } catch { /* no haptics */ }
  }

  /** Build the core input for one step. */
  sample(S) {
    const f = S.core.fighters[S.me], cam = S.cam, w = S.core.world;
    const [x, y] = this.axis();
    const fw = cam.forward, rt = cam.right;
    let mx = fw[0] * y + rt[0] * x, mz = fw[2] * y + rt[2] * x, my = (this.held.has('rise') ? 1 : 0) - (this.held.has('sink') ? 1 : 0);
    const lock = S.lockTarget ?? -1, T = lock >= 0 ? S.core.fighters[lock] : null;
    const chasing = w.stage_kind === STAGE.pursuit;
    let held = 0; for (const a of BUTTONS) if (this.held.has(a)) held |= BTN[a];
    if (this.toggled) held |= BTN.charge;
    let pressed = this.pressed; this.pressed = 0;
    // Holding strike presses once per blow, after it lands, so the rhythm still counts.
    if (this.app.prefs.holdStrike && held & BTN.strike && !(f.flags & 16)) {
      const ready = f.state === ST.free || (f.state === ST.strike && f.clock > (f.beat ? 0.1 : 0.25) && !(f.pair && f.pair_u < 1.2));
      if ((this.repeat -= S.core.dt) <= 0 && ready) { pressed |= BTN.strike; this.repeat = 0.2; }
    } else this.repeat = 0.2;

    const tgt = chasing && f.target >= 0 ? S.core.fighters[f.target] : T;
    if (tgt && (f.flying || chasing) && !my) {
      // Flying at a locked target follows its height.
      const dx = tgt.x - f.x, dy = tgt.y - f.y, dz = tgt.z - f.z, L = Math.hypot(dx, dy, dz) || 1, h = Math.hypot(dx, dz) || 1;
      if (chasing) {
        const push = Math.max(y, held & (BTN.strike | BTN.evade | BTN.ki) ? 1 : 0, 0.6);
        const sx = -dz / h, sz = dx / h;
        mx = dx / L * push + sx * x * 0.6; my = dy / L * push; mz = dz / L * push + sz * x * 0.6;
        if (my < 0.35 && !f.flying) my = 0.5;
      } else if (y > 0.2) {
        // steer relative to the target rather than the offset camera
        const ux = dx / h, uz = dz / h, k = Math.min(1, L / 6);
        mx = (ux * y * (h / L) - uz * x); mz = (uz * y * (h / L) + ux * x); my = dy / L * y * k;
      }
    } else if (f.flying && !my && y > 0.3 && cam.manual > 0) {
      const p = cam.pitch + FEEL.camAirPitchDeg * Math.PI / 180; if (Math.abs(p) > 0.25) my = Math.sin(p) * y;
    }
    if (pressed || held || x || y || my) this.idle = 0; else this.idle = (this.idle ?? 0) + S.core.dt;
    const a = cam.aim;
    return { mx, my, mz, cx: a[0], cy: a[1], cz: a[2], pressed, held, aim: lock };
  }
}
