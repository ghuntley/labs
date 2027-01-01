// Keyboard, mouse, touch and gamepad folded into one intent.
import { T } from './tuning.js';

export const ACTIONS = { up: 'Forward', down: 'Back', left: 'Left', right: 'Right', leap: 'Leap / glide', dash: 'Dash / sprint', act: 'Grab / hiss', cam: 'Camera view', lookL: 'Turn camera left', lookR: 'Turn camera right' };
export const DEFAULT_KEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', leap: 'Space', dash: 'ShiftLeft', act: 'KeyE', cam: 'KeyC', lookL: 'KeyQ', lookR: 'KeyR' };
const ALT = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', ShiftRight: 'dash', KeyF: 'act', KeyJ: 'act', KeyK: 'dash' };
export const keyName = c => ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R Shift', ControlLeft: 'Ctrl', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' })[c] || String(c).replace(/^(Key|Digit)/, '');

export function shape(x, y) {
  const m = Math.hypot(x, y);
  if (m < T.stickDeadZone) return [0, 0];
  const k = Math.min(1, (m - T.stickDeadZone) / (1 - T.stickDeadZone)) ** T.stickCurve;
  return [(x / m) * k, (y / m) * k];
}

export class Input {
  constructor(surface, ui, prefs) {
    this.ui = ui; this.prefs = prefs; this.enabled = false;
    this.mode = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.held = new Map(); this.pressed = new Set(); this.order = 0;
    this.look = [0, 0]; this.stick = null; this.drag = null; this.btn = new Map(); this.padPrev = []; this.toggleRun = false;

    addEventListener('keydown', e => {
      if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey) return;
      const a = this.actionFor(e.code); if (!a) return;
      e.preventDefault(); this.setMode('keys');
      if (!e.repeat) this.press(a, e.code);
    });
    addEventListener('keyup', e => { const a = this.actionFor(e.code); if (a) this.release(a, e.code); });
    addEventListener('blur', () => this.clear());

    surface.addEventListener('pointerdown', e => {
      if (!this.enabled) return;
      if (e.pointerType === 'touch') {
        this.setMode('touch');
        if (e.clientX < innerWidth * 0.45 && !this.stick) {
          this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
          ui.stick.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; ui.stick.classList.add('on'); ui.knob.style.transform = '';
        } else if (!this.drag) this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, k: 1.5 };
        else return;
      } else {
        this.setMode('keys');
        if (e.button === 2) { this.press('dash', 'mouse2'); }
        this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, k: 1 };
      }
      try { surface.setPointerCapture(e.pointerId); } catch {}
      e.preventDefault();
    });
    surface.addEventListener('pointermove', e => {
      if (this.stick?.id === e.pointerId) {
        let dx = e.clientX - this.stick.x, dy = e.clientY - this.stick.y; const d = Math.hypot(dx, dy), R = T.stickRadiusPx;
        if (d > R) { // drag the base along so reversing stays quick
          const ex = (d - R) / d; this.stick.x += dx * ex; this.stick.y += dy * ex; dx -= dx * ex; dy -= dy * ex;
          ui.stick.style.transform = `translate(${this.stick.x}px, ${this.stick.y}px)`;
        }
        this.stick.dx = dx / R; this.stick.dy = dy / R;
        ui.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      } else if (this.drag?.id === e.pointerId) {
        this.look[0] += (e.clientX - this.drag.x) * this.drag.k; this.look[1] += (e.clientY - this.drag.y) * this.drag.k;
        this.drag.x = e.clientX; this.drag.y = e.clientY;
      }
    });
    const end = e => {
      if (this.stick?.id === e.pointerId) this.dropStick();
      if (this.drag?.id === e.pointerId) { this.drag = null; this.release('dash', 'mouse2'); }
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, end);
    surface.addEventListener('wheel', e => { if (this.enabled && Math.abs(e.deltaY) > 20) this.onZoom?.(e.deltaY > 0 ? 1 : 0); }, { passive: true });

    for (const a of ['leap', 'dash', 'act']) {
      const b = ui[a];
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation(); if (!this.enabled) return;
        this.setMode(e.pointerType === 'mouse' ? this.mode : 'touch');
        try { b.setPointerCapture(e.pointerId); } catch {}
        this.btn.set(e.pointerId, { a, x: e.clientX, y: e.clientY }); b.classList.add('on'); this.press(a, 'b' + e.pointerId);
      });
      // Sliding off a held button still steers the camera.
      b.addEventListener('pointermove', e => { const q = this.btn.get(e.pointerId); if (!q) return; this.look[0] += (e.clientX - q.x) * 1.2; q.x = e.clientX; q.y = e.clientY; });
      const up = e => { if (!this.btn.delete(e.pointerId)) return; b.classList.remove('on'); this.release(a, 'b' + e.pointerId); };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
      b.addEventListener('click', e => { if (e.detail === 0 && this.enabled) this.pressed.add(a); }); // keyboard activation
    }
  }
  setMode(m) { if (m !== this.mode) { this.mode = m; this.onMode?.(m); } }
  actionFor(code) { for (const a in this.prefs.keys) if (this.prefs.keys[a] === code) return a; return ALT[code]; }
  press(a, src) {
    if (a === 'cam') { this.onCam?.(); return; }
    if (a === 'dash' && this.prefs.toggleRun) this.toggleRun = !this.toggleRun;
    this.held.set(src, { a, n: ++this.order }); this.pressed.add(a);
  }
  release(a, src) { this.held.delete(src); }
  isHeld(a) { for (const h of this.held.values()) if (h.a === a) return true; return false; }
  axis(neg, pos) { let best = null; for (const h of this.held.values()) if ((h.a === neg || h.a === pos) && (!best || h.n > best.n)) best = h; return best ? (best.a === pos ? 1 : -1) : 0; }
  dropStick() { this.stick = null; this.ui.stick.classList.remove('on'); this.ui.stick.style.transform = ''; this.ui.knob.style.transform = ''; }
  clear() {
    this.held.clear(); this.pressed.clear(); this.btn.clear(); this.drag = null; this.look = [0, 0]; this.toggleRun = false; this.dropStick();
    for (const a of ['leap', 'dash', 'act']) this.ui[a].classList.remove('on');
  }

  pollPad(onPress) {
    const pads = navigator.getGamepads?.() || [];
    let pad = null; for (const p of pads) if (p && p.connected && p.mapping === 'standard') { pad = p; break; }
    this.pad = null; if (!pad) return;
    const down = i => !!pad.buttons[i]?.pressed;
    pad.buttons.forEach((b, i) => { if (b.pressed && !this.padPrev[i]) { this.setMode('pad'); onPress(i); } this.padPrev[i] = b.pressed; });
    const [x, y] = shape(pad.axes[0] || 0, pad.axes[1] || 0), [rx, ry] = shape(pad.axes[2] || 0, pad.axes[3] || 0);
    this.pad = { x: x || (down(15) - down(14)), y: y || (down(13) - down(12)), rx, ry, leap: down(0), dash: down(1) || down(7) || down(5), act: down(2) || down(6) };
    if (x || y) this.setMode('pad');
  }
  takeLook(dt) {
    let [x, y] = this.look; this.look = [0, 0];
    x += this.axis('lookL', 'lookR') * 420 * dt;
    if (this.pad) { x += this.pad.rx * 520 * dt; y += this.pad.ry * 300 * dt; }
    return [x, this.prefs.invertY ? -y : y];
  }
  // Camera-relative intent -> world intent.
  read(yaw) {
    let x = this.axis('left', 'right'), y = this.axis('down', 'up');
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    if (this.stick) [x, y] = shape(this.stick.dx, -this.stick.dy);
    else if (this.pad && (this.pad.x || this.pad.y)) { x = this.pad.x; y = -this.pad.y; }
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const P = this.pressed, pad = this.pad || {};
    const run = this.prefs.toggleRun ? this.toggleRun : this.isHeld('dash') || !!pad.dash;
    if (this.toggleRun && !x && !y && !P.has('dash')) this.idle = (this.idle || 0) + 1; else this.idle = 0;
    if (this.idle > 30) this.toggleRun = false;
    const out = { mx: fx * y - fz * x, mz: fz * y + fx * x, cx: x, cy: y,
      leap: P.has('leap'), leapHeld: this.isHeld('leap') || !!pad.leap || P.has('leap'),
      dash: P.has('dash'), dashHeld: run, act: P.has('act'), actHeld: this.isHeld('act') || !!pad.act };
    P.clear();
    return out;
  }
}
