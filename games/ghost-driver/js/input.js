// Keyboard, gamepad and touch folded into one driving state.
import { T } from './tuning.js';

export const ACTIONS = [['left', 'Steer left'], ['right', 'Steer right'], ['surge', 'Surge'], ['vanish', 'Vanish'], ['brake', 'Brake / feint'], ['camera', 'Change camera'], ['pause', 'Pause']];
export const DEFAULT_KEYS = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  surge: ['ShiftLeft', 'KeyW', 'ArrowUp', 'ShiftRight'], vanish: ['Space', 'KeyK', 'KeyJ'], brake: ['KeyS', 'ArrowDown'],
  camera: ['KeyC'], pause: ['Escape', 'KeyP'],
};
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', Escape: 'Esc', AltLeft: 'Alt' };
export const keyName = c => !c ? '—' : NAMES[c] || c.replace(/^(Key|Digit|Numpad)/, '');

export function shapeAxis(x, dz = T.stickDeadzone, curve = T.stickCurve) {
  const m = Math.abs(x);
  if (m < dz) return 0;
  return Math.sign(x) * Math.min(1, (m - dz) / (1 - dz)) ** curve;
}

export class Input {
  constructor(opts) {
    this.opts = opts;
    this.held = new Map(); this.order = 0;
    this.edge = false; this.tap = false; this.latch = false;
    this.touch = { x: 0, held: new Set() };
    this.padPrev = []; this.pad = null;
    this.enabled = false; this.capture = null;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.onPause = () => {}; this.onCamera = () => {}; this.onDevice = () => {}; this.onAny = () => {};
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.setDevice('touch'); }, true);
  }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }

  key(e, down) {
    if (this.capture && down) { e.preventDefault(); e.stopPropagation(); const c = this.capture; this.capture = null; c(e.code); return; }
    const a = this.actionFor(e.code);
    if (!a) return;
    if (!this.enabled) { if (!down) this.held.delete(a); return; }
    if (e.composedPath?.().some(n => n.matches?.('dialog,input,select,textarea'))) return;
    if (e.metaKey || (e.ctrlKey && !e.code.startsWith('Control'))) return;
    e.preventDefault();
    if (down) { if (e.repeat) return; this.setDevice('keys'); this.press(a); } else this.held.delete(a);
  }
  press(a, hold = true) {
    this.onAny(a);
    if (a === 'pause') return this.onPause();
    if (a === 'camera') return this.onCamera();
    if (hold) this.held.set(a, ++this.order);
    if (a === 'vanish') this.edge = true;
    if (a === 'surge') { this.tap = true; if (this.opts.toggleSurge) this.latch = !this.latch; }
  }
  clear() {
    this.held.clear(); this.touch.held.clear(); this.touch.x = 0;
    this.edge = this.tap = this.latch = false;
    this.resetTouch?.();
  }

  pollPad() {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    if (!gp) return (this.pad = null);
    this.gp = gp;
    const b = i => !!gp.buttons[i]?.pressed;
    let x = shapeAxis(gp.axes[0] || 0);
    if (this.enabled) { if (b(14)) x = -1; if (b(15)) x = 1; }
    const map = { 0: 'vanish', 5: 'vanish', 7: 'surge', 2: 'surge', 6: 'brake', 1: 'brake', 3: 'camera', 9: 'pause', 12: '', 13: '', 14: '', 15: '' };
    for (const i in map) {
      const now = b(+i);
      if (now && !this.padPrev[i]) {
        this.setDevice('pad');
        if (this.enabled) { if (map[i]) this.press(map[i], false); } else this.onPadMenu?.(+i);
      }
      this.padPrev[i] = now;
    }
    if (x) this.setDevice('pad');
    return (this.pad = { x, surge: b(7) || b(2), brake: b(6) || b(1) });
  }
  rumble(strong, weak, ms) {
    if (!this.opts.rumble) return;
    try {
      if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {});
      else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * (0.4 + strong)));
    } catch { /* optional */ }
  }

  // One simulation step's worth of input; presses are consumed once.
  read() {
    const l = this.held.get('left') || 0, r = this.held.get('right') || 0, th = this.touch.held;
    let steer = l === r ? 0 : r > l ? 1 : -1;
    if (this.touch.x) steer = this.touch.x;
    if (th.has('left') || th.has('right')) steer = (th.has('right') ? 1 : 0) - (th.has('left') ? 1 : 0);
    if (this.pad?.x) steer = this.pad.x;
    const surge = this.opts.toggleSurge ? this.latch : this.held.has('surge') || th.has('surge') || !!this.pad?.surge || this.tap;
    const s = { steer, surge, brake: this.held.has('brake') || th.has('brake') || !!this.pad?.brake, vanish: this.edge };
    this.edge = this.tap = false;
    return s;
  }

  bindTouch(root) {
    const zone = root.querySelector('#steerzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild;
    let id = null, cx = 0;
    const R = T.touchSteerPx;
    const home = () => { const z = zone.getBoundingClientRect(); return [z.left + stick.offsetLeft, z.top + stick.offsetTop]; };
    let ox = 0, oy = 0;
    const place = () => { stick.style.transform = `translate(${cx - ox}px,${oy}px)`; };
    const reset = () => { id = null; this.touch.x = 0; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx;
      if (Math.abs(dx) > R) { cx += dx - Math.sign(dx) * R; dx = Math.sign(dx) * R; place(); } // drag the centre along
      knob.style.transform = `translateX(${dx}px)`;
      this.touch.x = shapeAxis(dx / R, 0.06, 1.15) * (this.opts.sens || 1);
      this.touch.x = Math.max(-1, Math.min(1, this.touch.x));
    };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return;
      e.preventDefault(); this.setDevice('touch'); this.onAny('steer');
      id = e.pointerId; cx = e.clientX;
      const [hx, hy] = home(); ox = hx; oy = e.clientY - hy;
      try { zone.setPointerCapture(id); } catch { /* synthetic */ }
      stick.classList.add('on'); place(); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
    const resets = [reset];
    const btns = [...root.querySelectorAll('[data-act]')];
    // Steering arrows let a thumb slide from one to the other.
    const arrows = new Map();
    const setArrow = (pid, a) => {
      arrows.set(pid, a);
      for (const k of ['left', 'right']) { const on = [...arrows.values()].includes(k); on ? this.touch.held.add(k) : this.touch.held.delete(k); root.querySelector(`[data-act=${k}]`)?.setAttribute('aria-pressed', String(on)); }
    };
    for (const btn of btns) {
      const a = btn.dataset.act; let pid = null;
      const arrow = a === 'left' || a === 'right';
      const off = () => { if (arrow && pid !== null) { arrows.delete(pid); setArrow(-1, null); arrows.delete(-1); } pid = null; if (!arrow) { this.touch.held.delete(a); btn.setAttribute('aria-pressed', 'false'); } };
      resets.push(off);
      btn.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (!this.enabled) return;
        this.setDevice('touch');
        pid = e.pointerId;
        try { btn.setPointerCapture(pid); } catch { /* synthetic */ }
        if (arrow) setArrow(pid, a); else { btn.setAttribute('aria-pressed', 'true'); this.touch.held.add(a); }
        this.press(a, false);
      });
      if (arrow) btn.addEventListener('pointermove', e => {
        if (e.pointerId !== pid) return;
        const over = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-act=left],[data-act=right]');
        if (over && over.dataset.act !== arrows.get(pid)) setArrow(pid, over.dataset.act);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) this.press(a, false); });
      btn.addEventListener('contextmenu', e => e.preventDefault());
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
