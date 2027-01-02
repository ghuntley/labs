// Keyboard, mouse, touch and gamepad folded into one input record per step.
import { blankInput } from '../core/sim.js';
import { T } from '../core/tuning.js';
import { clamp } from '../core/util.js';

const BIND = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', Space: 'a', Enter: 'a', KeyJ: 'a', KeyE: 'b', KeyF: 'b', KeyK: 'b', KeyQ: 'c', KeyL: 'c', ShiftLeft: 'c', ShiftRight: 'c', Digit1: 'k1', Digit2: 'k2' };
export const typing = e => e.composedPath().some(n => n.matches?.('input, textarea, select, [contenteditable="true"]'));

export class Input {
  constructor(surface, pad, hooks) {
    this.surface = surface; this.pad = pad; this.h = hooks; this.ctl = {}; this.on = false; this.touch = matchMedia('(pointer: coarse)').matches;
    this.keys = new Set(); this.held = { a: 0, b: 0, c: 0 }; this.q = []; this.ptr = { px: 0, py: 0, down: false, rdown: false, on: false, gx: 0, gy: 0, gz: 0, has: false };
    this.lx = this.ly = this.wheel = 0; this.stick = { id: null, x: 0, y: 0 }; this.drag = null; this.gp = {};
    this.knob = pad.querySelector('#stick'); this.btns = [...pad.querySelectorAll('[data-act]')];
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.reset());
    surface.addEventListener('pointerdown', e => this.down(e)); surface.addEventListener('pointermove', e => this.move(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, e => this.up(e));
    surface.addEventListener('wheel', e => { if (this.on) { this.wheel += e.deltaY; e.preventDefault(); } }, { passive: false });
    surface.addEventListener('contextmenu', e => e.preventDefault());
    for (const b of this.btns) {
      const k = b.dataset.act; let id = null;
      b.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; try { b.setPointerCapture(id); } catch { /* synthetic */ } this.press(k); b.classList.add('on'); });
      const end = e => { if (e.pointerId !== id) return; id = null; this.release(k); b.classList.remove('on'); };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, end);
    }
    addEventListener('pointerdown', e => { const t = e.pointerType === 'touch'; if (t !== this.touch && e.pointerType !== 'pen') { this.touch = t; this.layout(); } }, true);
  }
  setCtl(c) { this.ctl = c || {}; this.layout(); }
  layout() {
    const c = this.ctl, sig = [this.touch, this.on, c.stick, c.a, c.b, c.c, c.pointer].join('|'); if (sig === this.sig) return; this.sig = sig;
    this.pad.hidden = !(this.touch && this.on); document.body.classList.toggle('touch', this.touch); document.body.classList.toggle('ctl', !this.pad.hidden && !!(this.useStick() || c.a || c.b || c.c));
    for (const b of this.btns) { const l = c[b.dataset.act]; b.hidden = !l; if (l) b.textContent = l; }
    this.knob.hidden = !this.useStick();
  }
  useStick() { return !!this.ctl.stick && (!this.ctl.pointer || this.ctl.both); }
  enable(on) { if (on !== this.on) { this.on = on; this.reset(); this.layout(); } }
  reset() { this.keys.clear(); this.held = { a: 0, b: 0, c: 0 }; this.q.length = 0; Object.assign(this.ptr, { down: false, rdown: false }); this.lx = this.ly = this.wheel = 0; this.drag = null; this.dropStick(); this.moved = false; for (const b of this.btns) b.classList.remove('on'); }
  press(k) { this.held[k] = 1; this.q.push({ ['p' + k]: true }); }
  release(k) { if (this.held[k] && k === 'a') this.q.push({ ra: true }); this.held[k] = 0; }
  cmd(c) { this.q.push({ cmd: String(c) }); }
  key(e, down) {
    const k = BIND[e.code];
    if (!down) { if (k) { this.keys.delete(e.code); if ('abc'.includes(k) && ![...this.keys].some(c => BIND[c] === k)) this.release(k); } return; }
    if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.h.key?.(e)) { e.preventDefault(); return; }
    if (!this.on) return;
    if (e.composedPath().some(n => n.matches?.('button, a, summary')) && (e.code === 'Enter' || e.code === 'Space') && document.activeElement?.matches(':focus-visible')) return;
    if (this.touch && k) { this.touch = false; this.layout(); }
    if (k) e.preventDefault();
    if (e.repeat) return;
    if (k) { this.keys.add(e.code); if ('abc'.includes(k)) this.press(k); }
    if (e.key.length === 1 && e.key !== ' ') this.q.push({ key: e.key.toLowerCase() });
  }
  at(e) { const r = this.surface.getBoundingClientRect(); this.ptr.px = (e.clientX - r.left) / r.width * 2 - 1; this.ptr.py = 1 - (e.clientY - r.top) / r.height * 2; this.ptr.on = true; this.moved = true; }
  down(e) {
    if (!this.on) return; document.activeElement?.blur?.();
    try { this.surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    const touch = e.pointerType === 'touch';
    if (touch && this.useStick() && this.stick.id === null && e.clientX < innerWidth * .45 && e.clientY > innerHeight * .3) {
      Object.assign(this.stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
      this.knob.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; this.knob.classList.add('on'); return;
    }
    if (this.drag) return;
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, d: 0, b: e.button };
    this.at(e);
    if (this.ctl.look) return; // decided on release
    if (this.ctl.clickA) { this.press('a'); this.drag.a = true; return; }
    if (e.button === 2) { this.ptr.rdown = true; this.q.push({ rclick: true }); } else { this.ptr.down = true; this.q.push({ click: true }); }
  }
  move(e) {
    if (!this.on) return;
    if (e.pointerId === this.stick.id) {
      const R = T.touchStickRadiusPx; let x = (e.clientX - this.stick.ox) / R, y = (e.clientY - this.stick.oy) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      this.knob.firstElementChild.style.transform = `translate(${x * R * .7}px,${y * R * .7}px)`;
      const m = Math.min(1, l), s = m < T.stickDeadZone ? 0 : ((m - T.stickDeadZone) / (1 - T.stickDeadZone)) ** (T.stickCurve * .7) / (m || 1);
      this.stick.x = x * s; this.stick.y = -y * s; return;
    }
    if (this.drag && e.pointerId === this.drag.id) {
      const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y; this.drag.x = e.clientX; this.drag.y = e.clientY; this.drag.d += Math.abs(dx) + Math.abs(dy);
      if (this.ctl.look) { const k = e.pointerType === 'touch' ? T.touchLookRadPerPx : T.mouseLookRadPerPx * 1.6; this.lx += dx * k; this.ly += dy * k; return; }
      this.at(e);
    } else if (e.pointerType === 'mouse' && !this.ctl.look) this.at(e);
  }
  dropStick() { Object.assign(this.stick, { id: null, x: 0, y: 0 }); this.knob.classList.remove('on'); this.knob.style.transform = ''; this.knob.firstElementChild.style.transform = ''; }
  up(e) {
    if (e.pointerId === this.stick.id) return this.dropStick();
    const d = this.drag; if (!d || e.pointerId !== d.id) return; this.drag = null;
    if (this.ctl.look) { if (d.d < 8 && e.type === 'pointerup') this.q.push({ click: true, tap: true }); return; }
    if (d.a) return this.release('a');
    if (this.ptr.down) this.q.push({ up: true });
    this.ptr.down = this.ptr.rdown = false;
  }
  gamepad(dt) {
    const g = navigator.getGamepads?.()[0]; if (!g || !g.connected) return null;
    const ax = v => (Math.abs(v) < T.stickDeadZone ? 0 : v), b = i => !!g.buttons[i]?.pressed;
    for (const [i, k] of [[0, 'a'], [1, 'b'], [2, 'c']]) { const on = b(i); if (on !== !!this.gp[k]) { this.gp[k] = on; on ? this.press(k) : this.release(k); } }
    this.lx += ax(g.axes[2] || 0) * 2.5 * dt; this.ly += ax(g.axes[3] || 0) * 1.5 * dt;
    return { x: ax(g.axes[0]) || (b(15) - b(14)), y: -ax(g.axes[1]) || (b(12) - b(13)) };
  }
  /** Build the record for one simulation step. */
  read(dt, view) {
    const I = blankInput(), has = k => [...this.keys].some(c => BIND[c] === k) ? 1 : 0, gp = this.gamepad(dt);
    const axis = (p, n) => { let v = 0; for (const c of this.keys) { if (BIND[c] === p) v = 1; else if (BIND[c] === n) v = -1; } return v; }; // newest key wins
    I.x = clamp(axis('r', 'l') + this.stick.x + (gp?.x || 0), -1, 1); I.y = clamp(axis('u', 'd') + this.stick.y + (gp?.y || 0), -1, 1);
    if (this.ctl.fps) { // A and D strafe, arrows turn
      const k = c => (this.keys.has(c) ? 1 : 0); I.strafe = clamp(k('KeyD') - k('KeyA') + this.stick.x * .8, -1, 1); I.x = clamp(k('ArrowRight') - k('ArrowLeft') + this.stick.x * .5 + (gp?.x || 0), -1, 1);
    }
    I.a = !!this.held.a; I.b = !!this.held.b; I.c = !!this.held.c; I.k1 = !!has('k1'); I.k2 = !!has('k2');
    I.lx = this.lx; I.ly = this.ly; I.wheel = this.wheel; this.lx = this.ly = this.wheel = 0;
    const P = this.ptr; I.px = P.px; I.py = P.py; I.down = P.down; I.rdown = P.rdown; I.moved = !!this.moved; this.moved = false; I.touch = this.touch;
    if (P.on && view) P.has = view.pick(P.px, P.py, P);
    I.has = P.has; I.gx = P.gx; I.gy = P.gy; I.gz = P.gz;
    // one command or key per step; presses merge
    const rest = [];
    for (const ev of this.q) {
      if ((ev.cmd && I.cmd) || (ev.key && I.key) || (ev.up && I.click) || (ev.ra && I.pa)) { rest.push(ev); continue; }
      Object.assign(I, ev);
    }
    this.q = rest;
    if (I.click) I.down = true; if (I.rclick) I.rdown = true; if (I.pa) I.a = true; if (I.pb) I.b = true; if (I.pc) I.c = true;
    return I;
  }
}
