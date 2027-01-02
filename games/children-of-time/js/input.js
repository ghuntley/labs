// Keyboard, mouse, gamepad and touch, folded into one input record per step.
import { T } from './tuning.js';
import { blankInput } from './sim.js';

export const KEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', act: 'KeyJ', alt: 'KeyK', jump: 'Space', dash: 'ShiftLeft', sneak: 'KeyC', camL: 'KeyQ', camR: 'KeyE', signal: 'KeyR' };
export const LABELS = { up: 'Forward', down: 'Back', left: 'Left', right: 'Right', act: 'Act / attack', alt: 'Special', jump: 'Jump', dash: 'Dodge', sneak: 'Sneak', camL: 'Turn camera left', camR: 'Turn camera right', signal: 'Answer the signal' };
const ALT = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyF: 'act', Enter: 'act' };

export function shape(x, y) {
  const m = Math.hypot(x, y); if (m < T.stickDeadzone) return [0, 0];
  const k = Math.min(1, (m - T.stickDeadzone) / (1 - T.stickDeadzone)) ** T.stickCurve;
  return [x / m * k, y / m * k];
}

export class Input {
  constructor(touchEl, prefs) {
    this.prefs = prefs; this.enabled = false; this.held = new Set(); this.pressed = new Set(); this.order = [];
    this.touch = { x: 0, y: 0, id: null, held: new Map() }; this.look = { x: 0, y: 0 }; this.usingTouch = matchMedia('(pointer: coarse)').matches; this.sneakOn = false;
    addEventListener('keydown', e => {
      if (e.target.closest?.('input, select, textarea')) return;
      const a = this.action(e.code); if (!a || !this.enabled) return;
      if (e.code === 'Enter' && e.target.closest?.('button')) return;
      e.preventDefault(); this.usingTouch = false;
      if (!e.repeat) { if (a === 'act' || a === 'alt') this.mouseAct = false; this.down(a); }
    });
    addEventListener('keyup', e => { const a = this.action(e.code); if (a) this.up(a); });
    addEventListener('blur', () => this.reset());
    // mouse: left acts, right or drag looks
    let drag = null;
    const isC = e => e.target?.id === 'scene';
    addEventListener('pointerdown', e => {
      if (!isC(e) || e.pointerType !== 'mouse' || !this.enabled) return; this.usingTouch = false;
      if (e.button === 0) { this.down('act'); this.mouse = { x: e.clientX, y: e.clientY }; this.mouseAct = true; }
      else if (e.button === 2) { drag = { x: e.clientX, y: e.clientY, moved: 0 }; e.target.setPointerCapture(e.pointerId); }
      else if (e.button === 1) { e.preventDefault(); this.down('alt'); this.up('alt'); }
    });
    addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return; this.mouse = { x: e.clientX, y: e.clientY };
      if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); this.look.x += dx * T.mouseSens * 1.5; this.look.y += dy * T.mouseSens; drag.x = e.clientX; drag.y = e.clientY; }
    });
    addEventListener('pointerup', e => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 0) this.up('act');
      if (e.button === 2 && drag) { if (drag.moved < 8 && this.enabled) { this.pressed.add('alt'); this.mouseAct = true; } drag = null; }
    });
    addEventListener('wheel', e => { if (this.enabled && isC(e)) this.onZoom?.(Math.sign(e.deltaY) * 0.1); }, { passive: true });
    this.bindTouch(touchEl);
  }
  action(code) { const k = this.prefs.keys; for (const a in KEYS) if ((k[a] ?? KEYS[a]) === code) return a; return ALT[code]; }
  down(a) {
    if (a === 'sneak' && this.prefs.toggle) this.sneakOn = !this.sneakOn;
    this.held.add(a); this.pressed.add(a); this.order = this.order.filter(o => o !== a); this.order.push(a);
    if (a === 'signal') this.onSignal?.();
  }
  up(a) { this.held.delete(a); this.order = this.order.filter(o => o !== a); }
  reset() { this.held.clear(); this.pressed.clear(); this.order = []; this.touch.x = this.touch.y = 0; this.touch.id = null; this.lookId = null; for (const b of this.touch.held.values()) b.setAttribute('aria-pressed', 'false'); this.touch.held.clear(); this.stick?.classList.remove('on'); this.look.x = this.look.y = 0; }
  enable(on) { this.enabled = on; this.reset(); }

  bindTouch(el) {
    const zone = el.querySelector('#stickzone'), look = el.querySelector('#lookzone'), stick = this.stick = el.querySelector('#stick'), knob = stick.firstElementChild, t = this.touch;
    let ox = 0, oy = 0, lx = 0, ly = 0; const R = 52;
    const cap = (n, e) => { try { n.setPointerCapture(e.pointerId); } catch { /* synthetic */ } };
    zone.addEventListener('pointerdown', e => {
      if (t.id !== null) return; e.preventDefault(); this.usingTouch = true; t.id = e.pointerId; cap(zone, e); ox = e.clientX; oy = e.clientY;
      stick.style.left = ox + 'px'; stick.style.top = oy + 'px'; knob.style.transform = ''; stick.classList.add('on');
    });
    zone.addEventListener('pointermove', e => {
      if (e.pointerId !== t.id) return; let dx = e.clientX - ox, dy = e.clientY - oy; const m = Math.hypot(dx, dy); if (m > R) { dx *= R / m; dy *= R / m; }
      [t.x, t.y] = shape(dx / R, dy / R); knob.style.transform = `translate(${dx}px,${dy}px)`;
    });
    const endS = e => { if (e.pointerId !== t.id) return; t.id = null; t.x = t.y = 0; stick.classList.remove('on'); };
    look.addEventListener('pointerdown', e => { if (this.lookId != null) return; e.preventDefault(); this.lookId = e.pointerId; cap(look, e); lx = e.clientX; ly = e.clientY; });
    look.addEventListener('pointermove', e => { if (e.pointerId !== this.lookId) return; this.look.x += (e.clientX - lx) * 0.008; this.look.y += (e.clientY - ly) * 0.005; lx = e.clientX; ly = e.clientY; });
    const endL = e => { if (e.pointerId === this.lookId) this.lookId = null; };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) { zone.addEventListener(n, endS); look.addEventListener(n, endL); }
    for (const b of el.querySelectorAll('[data-act]')) {
      const a = b.dataset.act;
      b.addEventListener('pointerdown', e => { e.preventDefault(); this.usingTouch = true; cap(b, e); if (a === 'sneak') { this.sneakOn = !this.sneakOn; b.setAttribute('aria-pressed', this.sneakOn); return; } t.held.set(e.pointerId, b); b.setAttribute('aria-pressed', 'true'); this.down(a); });
      const end = e => { if (!t.held.has(e.pointerId)) return; t.held.delete(e.pointerId); b.setAttribute('aria-pressed', 'false'); this.up(a); };
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, end);
      b.addEventListener('contextmenu', e => e.preventDefault());
    }
  }
  pad() {
    const g = navigator.getGamepads?.()[0]; if (!g || !g.connected) return null;
    const map = { 0: 'jump', 1: 'dash', 2: 'act', 3: 'alt', 7: 'act', 5: 'alt', 6: 'dash', 4: 'sneak', 12: 'signal', 9: 'pause' };
    this.padPrev ??= {};
    for (const i in map) { const on = !!g.buttons[i]?.pressed; if (on !== !!this.padPrev[i]) { this.padPrev[i] = on; if (map[i] === 'pause') { if (on) this.onPause?.(); } else if (this.enabled) on ? this.down(map[i]) : this.up(map[i]); } }
    const [x, y] = shape(g.axes[0] ?? 0, g.axes[1] ?? 0), [rx, ry] = shape(g.axes[2] ?? 0, g.axes[3] ?? 0);
    return { x, y, rx, ry };
  }
  // newest opposing key wins
  axis(neg, pos) { for (let i = this.order.length - 1; i >= 0; i--) { if (this.order[i] === neg) return -1; if (this.order[i] === pos) return 1; } return 0; }
  frame(dt) {
    const g = this.g = this.pad();
    let lx = this.look.x + this.axis('camL', 'camR') * T.camTurnPerS * dt, ly = this.look.y;
    if (g) { lx += g.rx * T.camTurnPerS * 1.3 * dt; ly += g.ry * 1.5 * dt; }
    this.look.x = this.look.y = 0; return [lx * this.prefs.sens, ly * this.prefs.sens];
  }
  // yaw: camera yaw for camera-relative movement, or null for screen-space (flight)
  read(yaw) {
    const I = blankInput(); if (!this.enabled) return I;
    let x = this.axis('left', 'right'), y = this.axis('up', 'down');
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    if (this.touch.x || this.touch.y) { x = this.touch.x; y = this.touch.y; } else if (this.g && (this.g.x || this.g.y)) { x = this.g.x; y = this.g.y; }
    if (yaw === null) { I.mx = x; I.mz = this.prefs.invert ? -y : y; }
    else { const c = Math.cos(yaw), s = Math.sin(yaw); I.mx = x * c + y * s; I.mz = -x * s + y * c; }
    const P = this.pressed;
    I.act = this.held.has('act'); I.actP = P.has('act'); I.altP = P.has('alt'); I.jump = this.held.has('jump'); I.jumpP = P.has('jump'); I.dashP = P.has('dash');
    I.sneak = this.prefs.toggle || this.usingTouch ? this.sneakOn : this.held.has('sneak');
    P.clear(); return I;
  }
}
