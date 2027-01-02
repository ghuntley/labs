// Keys, mouse, touch and gamepad, turned into movement and named actions.
import { T } from './tuning.js';
import { shape } from './rig.js';
import { ACTIONS, keyFor } from './prefs.js';

const HELD = ['up', 'down', 'left', 'right', 'turnL', 'turnR', 'run'];
const ARROWS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', ShiftRight: 'run', NumpadEnter: 'end', Escape: 'menu' };
const PAD = { 0: 'confirm', 1: 'cancel', 2: 'spare', 3: 'next', 4: 'undo', 5: 'special', 8: 'hint', 9: 'menu', 12: 'view', 13: 'end', 14: 'approach', 15: 'threat' };

export class Input {
  constructor(el, stick, prefs, on) {
    this.el = el; this.prefs = prefs; this.on = on; this.held = []; this.ptrs = new Map(); this.stick = { x: 0, y: 0, id: null }; this.enabled = false; this.padPrev = []; this.runOn = false; this.touch = matchMedia('(pointer: coarse)').matches;
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    el.addEventListener('pointerdown', e => this.down(e)); el.addEventListener('pointermove', e => this.move(e));
    el.addEventListener('pointerup', e => this.up(e)); el.addEventListener('pointercancel', e => this.drop(e)); el.addEventListener('lostpointercapture', e => this.drop(e));
    el.addEventListener('pointerleave', () => on.hover?.(-1, -1));
    el.addEventListener('wheel', e => { if (!this.enabled) return; e.preventDefault(); on.zoom(Math.exp(Math.max(-100, Math.min(100, e.deltaY)) * 0.0015)); }, { passive: false });
    el.addEventListener('contextmenu', e => e.preventDefault());
    this.bindStick(stick);
  }
  clear() { this.held = []; this.ptrs.clear(); this.stick.x = this.stick.y = 0; this.stick.id = null; this.knob.style.transform = ''; }
  actionFor(code) { for (const a in ACTIONS) if (keyFor(this.prefs, a) === code) return a; return ARROWS[code] || (/^Digit[1-7]$/.test(code) ? 'card' + (code[5] - 1) : null); }
  key(e, down) {
    const t = e.target;
    if (this.capture) { if (down) { e.preventDefault(); const f = this.capture; this.capture = null; f(e.code); } return; }
    if (!down) { const a = this.actionFor(e.code); this.held = this.held.filter(h => h !== a); return; }
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) { if (e.code === 'Escape') t.blur(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const a = this.actionFor(e.code); if (!a) return;
    const onButton = t && t.closest && t.closest('button, summary, a');
    if (!this.enabled) { if (!e.repeat && (a === 'menu' || (!onButton && (a === 'confirm' || a === 'end')))) { if (this.on.menuKey?.(a)) e.preventDefault(); } return; }
    if (onButton && (e.code === 'Enter' || e.code === 'Space' || e.code === 'Tab')) return;
    e.preventDefault(); this.touch = false;
    if (HELD.includes(a)) { if (a === 'run' && this.prefs.runToggle) { if (!e.repeat) this.runOn = !this.runOn; return; } if (!this.held.includes(a)) this.held.push(a); return; }
    if (!e.repeat) this.on.action(a);
  }
  axis(neg, pos) { for (let i = this.held.length - 1; i >= 0; i--) { if (this.held[i] === neg) return -1; if (this.held[i] === pos) return 1; } return 0; }

  down(e) {
    if (!this.enabled) { this.on.idleTap?.(); return; }
    this.touch = e.pointerType !== 'mouse';
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur?.();
    try { this.el.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), b: e.button, drag: this.ptrs.size > 0, touch: this.touch, shift: e.shiftKey });
    if (this.ptrs.size > 1) for (const p of this.ptrs.values()) p.drag = true;
  }
  move(e) {
    const p = this.ptrs.get(e.pointerId);
    if (!p) { if (this.enabled && e.pointerType === 'mouse') this.on.hover?.(e.clientX, e.clientY); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!p.drag && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > T.tapSlopPx) p.drag = true;
    if (this.ptrs.size >= 2) {
      const [a, b] = [...this.ptrs.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y), a0 = Math.atan2(b.y - a.y, b.x - a.x);
      p.x = e.clientX; p.y = e.clientY;
      const d1 = Math.hypot(a.x - b.x, a.y - b.y), a1 = Math.atan2(b.y - a.y, b.x - a.x);
      if (d0 > 10 && d1 > 10) this.on.zoom(d0 / d1);
      this.on.twist(Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)), dx / 2, dy / 2);
      return;
    }
    p.x = e.clientX; p.y = e.clientY;
    if (p.drag) this.on.drag(dx, dy, { alt: p.b === 2 || p.b === 1 || p.shift, touch: p.touch, k: (p.touch ? T.touchLookRadPerPx : T.lookRadPerPx) * this.prefs.look, inv: this.prefs.invert ? -1 : 1 });
  }
  up(e) {
    const p = this.ptrs.get(e.pointerId); if (!p) return; this.ptrs.delete(e.pointerId);
    if (p.drag || !this.enabled) return;
    if (p.b === 2) this.on.action('cancel'); else if (p.b === 0) this.on.tap(e.clientX, e.clientY, p.touch);
  }
  drop(e) { this.ptrs.delete(e.pointerId); }

  bindStick(el) {
    this.knob = el.firstElementChild; const S = this.stick;
    const set = e => { const r = el.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } S.x = x; S.y = -y; this.knob.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`; };
    const end = e => { if (e.pointerId !== S.id) return; S.id = null; S.x = S.y = 0; this.knob.style.transform = ''; };
    el.addEventListener('pointerdown', e => { e.preventDefault(); this.touch = true; S.id = e.pointerId; try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } set(e); });
    el.addEventListener('pointermove', e => { if (e.pointerId === S.id) set(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, end);
  }

  poll(dt) {
    let x = this.axis('left', 'right'), y = this.axis('down', 'up'), turn = this.axis('turnL', 'turnR'), run = this.held.includes('run') || this.runOn;
    const sl = Math.hypot(this.stick.x, this.stick.y);
    if (sl > 0) { const m = shape(sl); x = (this.stick.x / sl) * m; y = (this.stick.y / sl) * m; run = run || sl > 0.97; }
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const g of pads) {
      if (!g || !g.connected) continue;
      g.buttons.forEach((b, i) => { const d = b.pressed; if (d && !this.padPrev[i] && PAD[i]) { if (this.enabled) this.on.action(PAD[i]); else this.on.menuKey?.(PAD[i]); } this.padPrev[i] = d; });
      if (!this.enabled) break;
      const ax = shape(g.axes[0] || 0), ay = shape(g.axes[1] || 0), lx = shape(g.axes[2] || 0), ly = shape(g.axes[3] || 0);
      if (ax || ay) { x = ax; y = -ay; }
      if (lx || ly) this.on.look(lx * 2.2 * dt, ly * 1.4 * dt * (this.prefs.invert ? -1 : 1));
      if (g.buttons[6]?.pressed) this.on.zoom(1 + dt); if (g.buttons[7]?.pressed) this.on.zoom(1 - dt * 0.8);
      if (g.buttons[10]?.pressed) run = true;
      break;
    }
    return this.enabled ? { x, y, turn, run } : {};
  }
}
