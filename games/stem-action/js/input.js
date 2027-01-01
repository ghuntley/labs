// Keyboard, mouse, touch and gamepad, folded into game intents.
import { T } from './tuning.js';

export const ACTIONS = [
  ['up', 'Move up', 'KeyW', 'ArrowUp'], ['down', 'Move down', 'KeyS', 'ArrowDown'], ['left', 'Move left', 'KeyA', 'ArrowLeft'], ['right', 'Move right', 'KeyD', 'ArrowRight'],
  ['dash', 'Dash', 'Space', 'ShiftLeft'], ['r1', 'Fire answer 1', 'Digit1', 'KeyJ'], ['r2', 'Fire answer 2', 'Digit2', 'KeyK'], ['r3', 'Fire answer 3', 'Digit3', 'KeyL'],
  ['s1', 'Science power 1', 'KeyE', 'KeyU'], ['s2', 'Science power 2', 'KeyQ', 'KeyI'], ['target', 'Switch target', 'KeyF', 'Tab'],
  ['code', "Edit Bit's code", 'KeyC', 'KeyB'], ['zap', 'Manual zap', 'KeyZ', ''], ['pause', 'Pause', 'KeyP', 'Escape'], ['mute', 'Mute', 'KeyM', ''],
];
export const keyName = c => !c ? '—' : c.replace(/^Key|^Digit/, '').replace('Arrow', '').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'R-Shift').replace('ControlLeft', 'Ctrl').replace('Escape', 'Esc').replace('Numpad', 'Num ');

export function shapeStick(x, y, dz = T.stickDeadZone) {
  const m = Math.hypot(x, y); if (m < dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** T.stickCurve; return [(x / m) * k, (y / m) * k];
}

export class Input {
  constructor(surface, prefs, hooks) {
    this.prefs = prefs; this.hooks = hooks; this.held = new Map(); this.order = 0; this.mouse = null; this.mouseDown = false; this.touch = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'; this.padPrev = []; this.enabled = false;
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.reset());
    surface.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { this.mouse = [e.clientX, e.clientY]; this.mouseT = performance.now(); } });
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse') { this.setDevice('touch'); if (this.enabled) hooks.tap(e.clientX, e.clientY, true); return; }
      this.setDevice('keys'); this.mouse = [e.clientX, e.clientY]; this.mouseT = performance.now();
      if (!this.enabled) return;
      if (e.button === 0) { this.mouseDown = true; hooks.tap(e.clientX, e.clientY, false); }
      if (e.button === 2) hooks.act('s1'); if (e.button === 1) { e.preventDefault(); hooks.act('s2'); }
    });
    addEventListener('pointerup', e => { if (e.pointerType === 'mouse' && e.button === 0) this.mouseDown = false; });
    surface.addEventListener('contextmenu', e => e.preventDefault());
  }
  setDevice(d) { if (d !== this.device) { this.device = d; this.hooks.device(d); } }
  codeFor(a) { const d = ACTIONS.find(x => x[0] === a); return this.prefs.keys[a] || d[2]; }
  actionFor(code) {
    for (const [a, , k1] of ACTIONS) if ((this.prefs.keys[a] || k1) === code) return a;
    for (const [a, , , k2] of ACTIONS) if (k2 && k2 === code) return a;
    return null;
  }
  key(e, down) {
    if (!down) { const a = this.actionFor(e.code); if (a) this.held.delete(e.code); return; }
    if (this.hooks.capture?.(e)) return;
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const a = this.actionFor(e.code); if (!a) return;
    if (!this.enabled) { if (!e.repeat && (a === 'mute' || a === 'pause' || a === 'code')) this.hooks.global(a, e); return; }
    if (document.querySelector('dialog[open]')) return;
    e.preventDefault(); this.setDevice('keys');
    if (['up', 'down', 'left', 'right', 'zap'].includes(a)) { if (!this.held.has(e.code)) this.held.set(e.code, { a, o: ++this.order }); return; }
    if (!e.repeat) this.hooks.act(a);
  }
  axis(neg, pos) { let n = 0, p = 0; for (const h of this.held.values()) { if (h.a === neg) n = Math.max(n, h.o); if (h.a === pos) p = Math.max(p, h.o); } return n === p ? 0 : p > n ? 1 : -1; }
  reset() { this.held.clear(); this.mouseDown = false; this.endStick(); }

  bindTouch(zone, stick) {
    this.stick = stick; const knob = stick.firstElementChild, R = T.touchStickPx;
    const move = e => { let dx = e.clientX - this.touch.ox, dy = e.clientY - this.touch.oy; const m = Math.hypot(dx, dy); if (m > R) { // drag the base along so reversing is instant
        const ex = m - R; this.touch.ox += (dx / m) * ex; this.touch.oy += (dy / m) * ex; dx *= R / m; dy *= R / m; this.place(); }
      [this.touch.x, this.touch.y] = shapeStick(dx / R, dy / R, 0.12); const l = Math.hypot(this.touch.x, this.touch.y); if (l > 0) { const k = Math.min(1, 0.45 + l) / l; this.touch.x *= k; this.touch.y *= k; }
      knob.style.transform = `translate(${dx}px,${dy}px)`; };
    zone.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' || !this.enabled) return;
      this.setDevice('touch');
      if (this.hooks.tap(e.clientX, e.clientY, true)) return;
      if (this.touch.id !== null) return;
      e.preventDefault(); this.touch.id = e.pointerId; this.touch.ox = e.clientX; this.touch.oy = e.clientY;
      try { zone.setPointerCapture(e.pointerId); } catch {}
      stick.classList.add('on'); this.place(); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === this.touch.id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === this.touch.id) this.endStick(); });
  }
  place() { this.stick.style.transform = `translate(${this.touch.ox}px,${this.touch.oy}px)`; }
  endStick() { const t = this.touch; t.id = null; t.x = t.y = 0; if (this.stick) { this.stick.classList.remove('on'); this.stick.style.transform = ''; this.stick.firstElementChild.style.transform = ''; } }

  poll(game, view) {
    let x = this.axis('left', 'right'), y = this.axis('up', 'down');
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    if (this.touch.id !== null) { x = this.touch.x; y = this.touch.y; }
    let zap = this.mouseDown || [...this.held.values()].some(h => h.a === 'zap');
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected || p.buttons.length < 10) continue;
      const [px, py] = shapeStick(p.axes[0], p.axes[1]); if (px || py) { x = px; y = py; this.setDevice('pad'); }
      const map = { 0: 'dash', 2: 'r1', 3: 'r2', 1: 'r3', 5: 's1', 4: 's2', 6: 'target', 9: 'pause', 8: 'code', 12: 'r1', 13: 'r3', 14: 'target', 15: 'r2' };
      p.buttons.forEach((b, i) => { const on = b.pressed; if (on && !this.padPrev[i] && map[i]) { this.setDevice('pad'); this.hooks.act(map[i]); } this.padPrev[i] = on; });
      if (p.buttons[7]?.pressed) zap = true;
      break;
    }
    const inp = game.input; inp.mx = x; inp.mz = y; inp.fire = zap;
    inp.aim = this.device === 'keys' && this.mouse && performance.now() - this.mouseT < 4000 && game.world.sci === 'light' ? view.unproject(this.mouse[0], this.mouse[1], 1.2) : null;
  }
  // menu-time gamepad start
  pollIdle() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) { if (!p || !p.connected) continue; [0, 9, 1].forEach(i => { const on = !!p.buttons[i]?.pressed; if (on && !this.padPrev[i]) { this.setDevice('pad'); this.hooks.padMenu(i); } this.padPrev[i] = on; }); break; }
  }
}
