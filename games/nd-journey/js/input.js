// Keyboard, touch stick, on-screen buttons and gamepad, folded into actions.
import { T } from './tuning.js';

export const ACTIONS = {
  up: ['Walk up', 'KeyW'], down: ['Walk down', 'KeyS'], left: ['Walk left', 'KeyA'], right: ['Walk right', 'KeyD'],
  rip: ['Bong rip (hold)', 'Space'], plus: ['Shift +', 'KeyE'], minus: ['Shift −', 'KeyQ'],
  next: ['Next dimension', 'KeyR'], prev: ['Previous dimension', 'KeyF'],
};
const ALT = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyJ: 'rip', KeyL: 'plus', KeyK: 'minus', ShiftLeft: 'plus', KeyC: 'next', KeyZ: 'prev' };

export function keyName(code) {
  if (!code) return '?';
  const map = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', AltLeft: 'Alt', Enter: 'Enter', Tab: 'Tab', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: '`', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'" };
  return map[code] ?? code.replace(/^Key|^Digit/, '').replace('Numpad', 'Num');
}

// Some virtual keyboards and automation leave `code` empty.
export function codeOf(e) {
  if (e.code) return e.code;
  const k = e.keyCode || e.which, key = e.key ?? '';
  if (k >= 65 && k <= 90) return 'Key' + String.fromCharCode(k);
  if (k >= 48 && k <= 57) return 'Digit' + (k - 48);
  return { 32: 'Space', 13: 'Enter', 27: 'Escape', 16: 'ShiftLeft', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 9: 'Tab' }[k] ?? (key === ' ' ? 'Space' : key);
}

export function shape(x, y, dead = 0.18) {
  const m = Math.hypot(x, y); if (m < dead) return [0, 0];
  const k = Math.min(1, (m - dead) / (1 - dead)) ** 1.3 / m; return [x * k, y * k];
}

export class Input {
  constructor(keys, on) {
    this.keys = keys; this.on = on; this.held = new Map(); this.order = 0;
    this.stick = { x: 0, y: 0, id: null }; this.ripLatch = false;
    this.enabled = false; this.padPrev = []; this.repeat = null; this.device = 'keys';
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
  }
  actionFor(code) {
    for (const a in this.keys) if (this.keys[a] === code) return a;
    return ALT[code];
  }
  key(e, down) {
    const code = codeOf(e);
    if (!down) { this.release(code); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || e.target?.closest?.('input, select, textarea')) return;
    if (this.on.global?.(code, e)) { e.preventDefault(); return; }
    if (!this.enabled || e.target?.closest?.('dialog')) return;
    const a = this.actionFor(code);
    if (/^Digit[1-9]$/.test(code) && !a) { this.on.pick?.(+code[5] + 1); e.preventDefault(); return; }
    if (!a) return;
    e.preventDefault(); this.setDevice('keys');
    if (e.repeat) return;
    this.press(a, code);
    // Very short taps on a direction still take a step.
    if (!e.code && ['up', 'down', 'left', 'right'].includes(a)) { this.held.set('tap' + code, { a, o: ++this.order }); setTimeout(() => this.held.delete('tap' + code), 180); }
  }
  setDevice(d) { if (d !== this.device) { this.device = d; this.on.device?.(d); } }
  press(a, src) {
    this.held.set(src, { a, o: ++this.order });
    if (a === 'rip') this.ripLatch = true;
    else if (a === 'plus' || a === 'minus') { this.on.act(a); this.repeat = { a, src, t: T.shiftHoldSec }; }
    else if (a === 'next' || a === 'prev') this.on.act(a);
  }
  release(src) { this.held.delete(src); if (this.repeat?.src === src) this.repeat = null; }
  clear() { this.held.clear(); this.repeat = null; this.ripLatch = false; this.stick.x = this.stick.y = 0; this.stick.id = null; this.on.stickEnd?.(); }
  isDown(a) { for (const h of this.held.values()) if (h.a === a) return true; return false; }
  latest(a, b) { let best = null; for (const h of this.held.values()) if ((h.a === a || h.a === b) && (!best || h.o > best.o)) best = h; return best ? (best.a === a ? -1 : 1) : 0; }

  // Called once per sim step.
  read(dt) {
    let x = this.latest('left', 'right'), y = this.latest('down', 'up');
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    if (this.stick.id !== null) { x = this.stick.x; y = this.stick.y; }
    let rip = this.isDown('rip') || this.ripLatch; this.ripLatch = false;
    const pad = this.pad;
    if (pad) { if (pad.x || pad.y) { x = pad.x; y = pad.y; } rip ||= pad.rip; }
    if (this.repeat && (this.repeat.t -= dt) <= 0) { this.repeat.t = T.shiftRepeatSec; if (this.held.has(this.repeat.src)) this.on.act(this.repeat.a, true); else this.repeat = null; }
    return { x, y, rip };
  }
  poll() {
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.connected && g.mapping === 'standard') : null;
    if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    const hit = i => { const d = b(i), was = this.padPrev[i]; this.padPrev[i] = d; if (d && !was) { this.setDevice('pad'); return true; } return false; };
    let [x, y] = shape(gp.axes[0] ?? 0, -(gp.axes[1] ?? 0));
    if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = 1; if (b(13)) y = -1;
    if (x || y) this.setDevice('pad');
    if (hit(9)) this.on.act('pause');
    if (this.enabled) {
      if (hit(5)) this.on.act('plus'); if (hit(4)) this.on.act('minus'); if (hit(3)) this.on.act('next'); if (hit(2)) this.on.act('prev');
      if (hit(0)) this.ripLatch = true;
    } else if (hit(0)) this.on.act('confirm');
    this.pad = { x, y, rip: this.enabled && (b(0) || b(7)) };
  }

  // Floating stick on the left of the screen.
  bindStick(zone, base, knob) {
    let ox = 0, oy = 0; const R = 56;
    const move = e => {
      let dx = e.clientX - ox, dy = e.clientY - oy; const m = Math.hypot(dx, dy);
      if (m > R * 1.5) { ox += dx / m * (m - R * 1.5); oy += dy / m * (m - R * 1.5); dx = e.clientX - ox; dy = e.clientY - oy; base.style.transform = `translate(${ox}px,${oy}px)`; }
      const l = Math.min(1, R / (Math.hypot(dx, dy) || 1));
      knob.style.transform = `translate(${dx * l}px,${dy * l}px)`;
      [this.stick.x, this.stick.y] = shape(dx / R, -dy / R, 0.12);
    };
    const end = e => { if (e && e.pointerId !== this.stick.id) return; this.stick.id = null; this.stick.x = this.stick.y = 0; base.classList.remove('on'); base.style.transform = ''; knob.style.transform = ''; };
    this.on.stickEnd = () => end();
    zone.addEventListener('pointerdown', e => {
      if (!this.enabled || this.stick.id !== null) return;
      if (e.pointerType === 'mouse') return;
      e.preventDefault(); this.setDevice('touch');
      this.stick.id = e.pointerId; ox = e.clientX; oy = e.clientY;
      try { zone.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      base.classList.add('on'); base.style.transform = `translate(${ox}px,${oy}px)`; move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === this.stick.id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, end);
  }
  // Hold-capable button; works for touch and mouse, and for keyboard activation.
  bindButton(el, a) {
    const src = e => 'p' + e.pointerId + a;
    let viaPointer = 0;
    el.addEventListener('pointerdown', e => {
      if (!this.enabled || e.button > 0) return;
      e.preventDefault(); viaPointer = performance.now();
      if (e.pointerType !== 'mouse') this.setDevice('touch');
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      el.classList.add('down'); this.press(a, src(e));
    });
    const end = e => { el.classList.remove('down'); this.release(src(e)); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, end);
    el.addEventListener('click', e => { if (e.detail === 0 && performance.now() - viaPointer > 400 && this.enabled) { this.press(a, 'kb'); this.release('kb'); } });
  }
}
