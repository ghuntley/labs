// Keyboard, mouse, touch and gamepad folded into one intent per frame.
import { T } from './tuning.js';
import { clamp } from './util.js';

export const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'hand', ShiftLeft: 'boost', ShiftRight: 'boost', KeyF: 'enter', Enter: 'enter', KeyE: 'use', KeyH: 'horn',
  KeyJ: 'attack', KeyK: 'attack', KeyQ: 'roll', KeyC: 'roll2', ControlLeft: 'roll',
  KeyR: 'radio', KeyB: 'track', KeyV: 'cam', KeyM: 'map', Tab: 'map', KeyT: 'shout', KeyG: 'call', Escape: 'pause', KeyP: 'pause', KeyN: 'mute',
};
const EDGE = { hand: 'jump', enter: 'enter', use: 'use', horn: 'horn', attack: 'attack', roll: 'roll', roll2: 'roll', call: 'call' };
const META = new Set(['radio', 'track', 'cam', 'map', 'shout', 'pause', 'mute']);

export function shapeStick(x, y) {
  const r = Math.hypot(x, y);
  if (r < T.stickDeadRatio) return { x: 0, y: 0, m: 0 };
  const m = Math.min(1, (r - T.stickDeadRatio) / (1 - T.stickDeadRatio));
  return { x: x / r, y: y / r, m };
}

export class Input {
  constructor(canvas, hooks) {
    this.h = hooks; this.keys = new Map(); this.order = 0; this.held = new Set(); this.stick = { x: 0, y: 0, m: 0 };
    this.lookX = 0; this.lookY = 0; this.ptrs = new Map(); this.enabled = false; this.padPrev = []; this.usingPad = false;
    this.state = { x: 0, y: 0, gas: 0, steer: 0, camYaw: 0, hand: false, boost: false, jump: false, run: false };

    addEventListener('keydown', (e) => this.key(e, true));
    addEventListener('keyup', (e) => this.key(e, false));
    addEventListener('blur', () => this.clear());

    // mouse look + click to swing; touch drag on the right side looks around
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      if (e.pointerType === 'touch') this.h.touch();
      canvas.setPointerCapture?.(e.pointerId);
      this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, d: 0, kind: 'look', mouse: e.pointerType === 'mouse', b: e.button });
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = this.ptrs.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.d += Math.abs(dx) + Math.abs(dy);
      const k = T.orbitRadPerPx * (p.mouse ? 0.8 : 1.15) * (this.h.sens?.() || 1);
      this.lookX += dx * k; this.lookY += dy * k * 0.7;
    });
    const up = (e) => {
      const p = this.ptrs.get(e.pointerId); if (!p) return;
      this.ptrs.delete(e.pointerId);
      if (e.type === 'pointerup' && p.mouse && p.d < 8 && this.enabled) this.h.press(p.b === 2 ? 'roll' : this.h.mode() === 'drive' ? 'horn' : 'attack');
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, up);

    // floating stick
    const zone = document.getElementById('stickZone'), stick = (this.stickEl = document.getElementById('stick')), nub = (this.nub = document.getElementById('nub'));
    zone.addEventListener('pointerdown', (e) => {
      if (!this.enabled || this.stickId != null) return;
      e.preventDefault(); this.h.touch();
      zone.setPointerCapture?.(e.pointerId);
      this.stickId = e.pointerId;
      const zr = zone.getBoundingClientRect();
      this.sx = e.clientX; this.sy = e.clientY;
      stick.style.left = `${e.clientX - zr.left - 64}px`; stick.style.top = `${e.clientY - zr.top - 64}px`; stick.style.bottom = 'auto';
      stick.classList.add('on');
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickId) return;
      let dx = (e.clientX - this.sx) / T.stickRadiusPx, dy = (e.clientY - this.sy) / T.stickRadiusPx;
      const r = Math.hypot(dx, dy); if (r > 1) { dx /= r; dy /= r; }
      nub.style.transform = `translate(${dx * T.stickRadiusPx}px,${dy * T.stickRadiusPx}px)`;
      this.stick = shapeStick(dx, -dy);
    });
    const end = (e) => { if (e.pointerId === this.stickId) this.dropStick(); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, end);

    for (const b of document.querySelectorAll('#pad .tb')) {
      const act = b.dataset.act;
      b.addEventListener('pointerdown', (e) => {
        if (!this.enabled) return;
        e.preventDefault(); this.h.touch();
        try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
        b.classList.add('on'); b.setAttribute('aria-pressed', 'true');
        this.held.add(act); this.ptrs.set(e.pointerId, { kind: 'btn', b, act });
        this.fire(act);
      });
      const rel = (e) => { if (this.ptrs.get(e.pointerId)?.b === b) { this.ptrs.delete(e.pointerId); this.release(b, act); } };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, rel);
      b.addEventListener('click', (e) => { if (e.detail === 0 && this.enabled) this.fire(act); }); // keyboard / assistive activation
    }
  }
  release(b, act) { b.classList.remove('on'); b.removeAttribute('aria-pressed'); this.held.delete(act); }
  dropStick() {
    this.stickId = null; this.stick = { x: 0, y: 0, m: 0 };
    const s = this.stickEl; s.classList.remove('on'); s.style.left = s.style.top = s.style.bottom = ''; this.nub.style.transform = '';
  }
  fire(act) { if (act === 'roll2' && this.h.mode() !== 'foot') return this.h.meta('cam'); const a = EDGE[act]; if (a) this.h.press(a); }

  key(e, down) {
    const code = e.code || (e.key === ' ' ? 'Space' : e.key?.length === 1 ? 'Key' + e.key.toUpperCase() : e.key);
    if (!down) { this.keys.delete(code); return; }
    if (e.ctrlKey && code !== 'ControlLeft' || e.metaKey || e.altKey) return;
    const act = KEYMAP[code];
    if (/^Digit[1-6]$/.test(code) && this.enabled && this.h.digit(+code[5] - 1)) { e.preventDefault(); return; }
    if (!act) return;
    if (!this.enabled && code === 'Enter' && !e.repeat && this.h.meta('start', code)) { e.preventDefault(); return; }
    if (act === 'pause' || act === 'mute' || (act === 'map' && !this.enabled)) { if (!e.repeat && this.h.meta(act, code) !== false) e.preventDefault(); return; }
    if (!this.enabled) return;
    if ((code === 'Enter' || code === 'Space') && e.target instanceof HTMLElement && e.target.matches('#shouts button, #topbar button:focus-visible')) return;
    e.preventDefault();
    if (e.repeat) return;
    this.usingPad = false;
    this.keys.set(code, { act, o: ++this.order });
    if (META.has(act)) this.h.meta(act, code); else this.fire(act);
  }
  axis(act) { let o = 0; for (const k of this.keys.values()) if (k.act === act && k.o > o) o = k.o; return o; }
  down(act) { return this.axis(act) > 0 || this.held.has(act); }
  clear() {
    this.keys.clear(); this.held.clear(); this.dropStick();
    for (const p of this.ptrs.values()) if (p.b?.classList) this.release(p.b, p.act);
    this.ptrs.clear(); this.lookX = this.lookY = 0;
  }
  takeLook() { const l = [this.lookX, this.lookY]; this.lookX = this.lookY = 0; return l; }

  poll(dt) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null; for (const p of pads) if (p && p.connected && p.mapping === 'standard') { gp = p; break; }
    this.gp = null; if (!gp) return;
    const b = (i) => !!gp.buttons[i]?.pressed, v = (i) => gp.buttons[i]?.value || 0;
    const st = shapeStick(gp.axes[0], -gp.axes[1]), lk = shapeStick(gp.axes[2], gp.axes[3]);
    const foot = this.h.mode() === 'foot';
    const map = foot ? { 0: 'hand', 1: 'roll', 2: 'attack', 3: 'enter', 12: 'use', 5: 'use', 10: 'boost', 11: 'horn', 4: 'attack' } : { 2: 'hand', 0: 'boost', 1: 'boost', 3: 'enter', 12: 'use', 5: 'horn', 10: 'horn', 11: 'horn' };
    const meta = { 9: 'pause', 8: 'map', 14: 'radio', 15: 'shout', 13: 'cam', ...(foot ? {} : { 4: 'track' }) };
    for (let i = 0; i < 17; i++) {
      const on = b(i);
      if (on && !this.padPrev[i]) {
        this.usingPad = true;
        if (meta[i] && (this.enabled || i === 9 || i === 8)) this.h.meta(meta[i]);
        else if (!this.enabled && i === 0) this.h.meta('confirm');
        else if (this.enabled && map[i]) this.fire(map[i]);
      }
      this.padPrev[i] = on;
    }
    if (!this.enabled) return;
    if (st.m || v(7) > 0.1 || v(6) > 0.1) this.usingPad = true;
    this.lookX += lk.x * lk.m * 3 * dt; this.lookY += lk.y * lk.m * 1.8 * dt;
    this.gp = { st, gas: v(7) - v(6), hand: foot ? b(0) : b(2), boost: foot ? b(10) || v(7) > 0.5 : b(0) || b(1) };
  }

  read(mode, camYaw, autoGas) {
    const s = this.state;
    const kx = Math.sign(this.axis('right') - this.axis('left')), ky = Math.sign(this.axis('up') - this.axis('down'));
    let x = kx, y = ky, mag = kx || ky ? 1 : 0;
    if (kx && ky) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    let gas = ky, steer = kx, run = false;
    const st = this.stick.m ? this.stick : this.gp?.st.m ? this.gp.st : null;
    if (st) {
      x = st.x * st.m; y = st.y * st.m; mag = st.m;
      const rx = st.x * st.m, ry = st.y * st.m;
      steer = Math.sign(rx) * Math.min(1, Math.abs(rx) * 1.25) ** 1.3;
      if (st === this.stick) {
        // one thumb drives: any push but backwards means go
        gas = ry < -0.45 ? -1 : clamp(0.35 + st.m, 0, 1) * (ry < -0.2 ? 0 : 1);
        run = st.m > 0.93;
      }
    }
    if (this.gp && Math.abs(this.gp.gas) > 0.05) gas = this.gp.gas;
    if (autoGas && mode === 'drive' && gas === 0 && !this.down('hand')) gas = 1;
    s.x = x; s.y = y; s.gas = mode === 'drive' ? gas : 0; s.steer = mode === 'drive' ? steer : 0;
    s.camYaw = camYaw;
    s.hand = s.jump = this.down('hand') || !!this.gp?.hand;
    s.boost = this.down('boost') || !!this.gp?.boost;
    s.run = run || s.boost;
    if (mode !== 'drive' && mag === 0) s.x = s.y = 0;
    return s;
  }
}
