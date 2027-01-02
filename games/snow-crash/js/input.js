// Keyboard, mouse, gamepad and touch folded into the simulation's three verbs.
import { T } from '../core/tuning.js';
import { emptyInput } from '../core/sim.js';

export const ACTIONS = [['left', 'Left'], ['right', 'Right'], ['up', 'Forward / up'], ['down', 'Back / down'], ['act', 'Act (strike, poon, fire, next)'], ['jump', 'Jump / dodge / boost'], ['alt', 'Special (parry, reel, flash, skip)'], ['camL', 'Camera left'], ['camR', 'Camera right'], ['emote', 'Signal others'], ['pause', 'Pause']];
export const DEFAULT_KEYS = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  act: ['KeyE', 'KeyJ', 'Enter'], jump: ['Space', 'KeyK'], alt: ['ShiftLeft', 'KeyF', 'KeyL'], camL: ['KeyQ'], camR: ['KeyR'], emote: ['KeyG'], pause: ['Escape', 'KeyP'],
};
// Which simulation verb each physical action drives, per kind of play.
export const MAPS = {
  drive: { jump: 'a', act: 'b', alt: 'a' }, skate: { act: 'a', jump: 'b', alt: 'c' }, walk: { act: 'a', jump: 'b', alt: 'c' },
  shoot: { act: 'a', jump: 'a', alt: 'b' }, talk: { act: 'a', jump: 'a', alt: 'c' }, puzzle: { act: 'a', jump: 'a', alt: 'b' }, memo: { act: 'a', jump: 'b', alt: 'c' },
};
export const mapFor = g => !g ? 'talk' : g.kind === 'skate' ? 'skate' : g.track ? 'drive' : g.mode === 'shoot' ? 'shoot' : g.camYaw !== undefined ? 'walk' : g.mode === 'puzzle' ? (g.type === 'memo' ? 'memo' : 'puzzle') : 'talk';
const MOUSE = { drive: ['a', 'b'], skate: ['a', 'c'], walk: ['a', 'c'], shoot: ['a', 'b'], talk: ['a', 'a'], puzzle: ['a', 'b'], memo: [null, null] };
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', Escape: 'Esc', Enter: 'Enter' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));

export function shapeStick(x, y, dz = T.stickDeadZone, curve = T.stickCurve) {
  const m = Math.hypot(x, y); if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** curve / m; return [x * k, y * k];
}

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false; this.map = 'talk'; this.typing = false; this.lookMode = '';
    this.held = new Map(); this.order = 0; this.edge = {}; this.latch = {}; this.pick = -1; this.typed = null;
    this.look = { x: 0, y: 0 }; this.touch = { x: 0, y: 0 }; this.padPrev = []; this.padHeld = new Set();
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    let drag = null;
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') { this.setDevice('touch'); if (this.enabled && this.map === 'talk') { this.down('a', 'tap'); this.up('tap'); } return; }
      if (!this.enabled || e.pointerType !== 'mouse') return;
      this.setDevice('keys');
      drag = { x: e.clientX, y: e.clientY, moved: 0, b: e.button };
      const v = MOUSE[this.map][e.button === 2 ? 1 : 0];
      // where dragging turns the view, a click only counts if it stays put
      if (v && (this.lookMode !== 'drag' || e.button !== 0)) { this.down(v, 'm' + e.button); drag.fired = true; }
      try { surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    });
    surface.addEventListener('pointermove', e => {
      if (!drag || e.pointerType !== 'mouse') return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      if (this.lookMode) { const s = 0.005 * (this.opts.sens || 1); this.look.x += dx * s; this.look.y -= dy * s; }
    });
    const end = e => {
      if (!drag || e.pointerType !== 'mouse') return;
      if (!drag.fired && drag.moved < 8 && e.type === 'pointerup') { const v = MOUSE[this.map][0]; if (v) { this.down(v, 'm0'); } }
      this.up('m' + drag.b); this.up('m0'); drag = null;
    };
    surface.addEventListener('pointerup', end); surface.addEventListener('pointercancel', end);
  }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  setMap(g) {
    this.clear(); this.map = mapFor(g); this.typing = g?.type === 'code';
    this.lookMode = g?.mode === 'shoot' ? 'aim' : g?.L || g?.kind === 'earth' ? 'drag' : '';
  }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }
  // The key that drives a simulation verb right now.
  label(v) {
    if (this.device === 'pad') return (this.map === 'shoot' ? { a: 'RT', b: 'B' }[v] : this.map === 'walk' || this.map === 'skate' ? { a: 'X', b: 'A', c: 'RB' }[v] : { a: 'A', b: 'X', c: 'Y' }[v]) || '';
    if (this.device === 'touch') return '';
    const M = MAPS[this.map], order = this.map === 'talk' || this.map === 'puzzle' || this.map === 'shoot' ? ['jump', 'act', 'alt'] : ['act', 'jump', 'alt'];
    const a = order.find(k => M[k] === v); return a ? keyName(this.opts.keys[a][0]) : '';
  }
  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    if (!down) { this.up(e.code); }
    if (!this.enabled) return;
    if (e.target instanceof Element && e.target.closest('dialog,input,select,textarea')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.typing && /^Key[A-Z]$/.test(e.code)) { e.preventDefault(); if (down && !e.repeat) this.typed = e.code[3]; return; }
    if (/^Digit[1-9]$/.test(e.code)) { if (down && !e.repeat) { e.preventDefault(); this.pick = +e.code[5] - 1; } return; }
    const a = this.actionFor(e.code); if (!a) return;
    e.preventDefault();
    if (!down || e.repeat) return;
    this.setDevice('keys'); this.press(a, e.code);
  }
  press(a, src) {
    if (a === 'pause') return this.onPause?.();
    if (a === 'emote') return this.onEmote?.();
    const v = MAPS[this.map][a];
    if (v) this.down(v, src); else this.held.set(src, { a, n: ++this.order });
  }
  down(v, src) {
    if (!this.enabled) return;
    this.held.set(src, { a: v, n: ++this.order }); this.edge[v] = true;
    if (this.opts.toggle && ((this.map === 'drive' && v === 'a') || (this.map === 'skate' && v === 'c'))) this.latch[v] = !this.latch[v];
    this.onAny?.(v);
  }
  up(src) { this.held.delete(src); }
  has(a) { for (const h of this.held.values()) if (h.a === a) return true; return false; }
  last(a) { let n = 0; for (const h of this.held.values()) if (h.a === a && h.n > n) n = h.n; return n; }
  axis(n, p) { const a = this.last(n), b = this.last(p); return a === b ? 0 : b > a ? 1 : -1; }
  clear() { this.held.clear(); this.edge = {}; this.latch = {}; this.pick = -1; this.typed = null; this.look.x = this.look.y = 0; this.touch.x = this.touch.y = 0; this.uiHold = false; this.resetTouch?.(); }

  pollPad() {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) return (this.pad = null);
    const b = i => !!gp.buttons[i]?.pressed;
    const M = this.map === 'walk' || this.map === 'skate' ? { 2: 'a', 7: 'a', 0: 'b', 1: 'b', 5: 'c', 4: 'c', 6: 'c' } : this.map === 'shoot' ? { 7: 'a', 0: 'a', 1: 'b', 6: 'b' } : { 0: 'a', 7: 'a', 2: 'b', 1: 'b', 3: 'c' };
    for (let i = 0; i < 17; i++) {
      const on = b(i);
      if (on !== !!this.padPrev[i]) {
        this.padPrev[i] = on;
        if (on) { this.setDevice('pad'); if (!this.enabled) this.onPadMenu?.(i); else if (i === 9) this.onPause?.(); else if (i === 8) this.onEmote?.(); else if (M[i]) this.down(M[i], 'p' + i); }
        else this.up('p' + i);
      }
    }
    let [x, y] = shapeStick(gp.axes[0] || 0, -(gp.axes[1] || 0));
    if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = 1; if (b(13)) y = -1;
    if (x || y) this.setDevice('pad');
    const [rx, ry] = shapeStick(gp.axes[2] || 0, -(gp.axes[3] || 0));
    return (this.pad = { x, y, rx, ry });
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try {
      if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {});
      else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s));
    } catch { /* optional */ }
  }
  // Camera orbit requested this frame.
  orbit(dt) {
    let x = this.look.x + this.axis('camL', 'camR') * 2.2 * dt + (this.pad?.rx || 0) * 2.6 * dt, y = this.look.y + (this.pad?.ry || 0) * 1.2 * dt;
    this.look.x = this.look.y = 0; return [x, y];
  }
  read() {
    const I = emptyInput();
    I.x = this.axis('left', 'right'); I.y = this.axis('down', 'up');
    if (this.touch.x || this.touch.y) { I.x = this.touch.x; I.y = this.touch.y; }
    if (this.pad && (this.pad.x || this.pad.y)) { I.x = this.pad.x; I.y = this.pad.y; }
    if (this.lookMode === 'aim') { if (this.pad?.rx || this.pad?.ry) { I.x = this.pad.rx; I.y = this.pad.ry; } I.dx = this.look.x * 0.6; I.dy = this.look.y * 0.6; this.look.x = this.look.y = 0; }
    for (const v of 'abc') { I[v] = this.has(v) || !!this.latch[v]; I['p' + v] = !!this.edge[v]; }
    if (this.uiHold) I.a = true;
    I.pick = this.pick; if (this.typed) I.key = this.typed;
    I.touch = this.device === 'touch'; I.auto = !!this.opts.autoFire;
    this.edge = {}; this.pick = -1; this.typed = null;
    return I;
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, lookZ = root.querySelector('#lookzone');
    let id = null, cx = 0, cy = 0; const R = T.touchStickPx;
    const place = () => { stick.style.transform = `translate(${cx - stick.offsetLeft - stick.offsetWidth / 2}px,${cy - stick.offsetTop - stick.offsetHeight / 2}px)`; };
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
      if (d > R) { cx += dx * (1 - R / d); cy += dy * (1 - R / d); dx = e.clientX - cx; dy = e.clientY - cy; place(); }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.08, 1.2);
    };
    const cap = (el, pid) => { try { el.setPointerCapture(pid); } catch { /* synthetic */ } };
    zone.addEventListener('pointerdown', e => { if (id !== null || !this.enabled) return; e.preventDefault(); this.setDevice('touch'); id = e.pointerId; cx = e.clientX; cy = e.clientY; cap(zone, id); stick.classList.add('on'); place(); move(e); });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
    let lid = null, lx = 0, ly = 0;
    lookZ.addEventListener('pointerdown', e => { if (lid !== null || !this.enabled) return; e.preventDefault(); lid = e.pointerId; lx = e.clientX; ly = e.clientY; cap(lookZ, lid); });
    lookZ.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; const s = 0.007 * (this.opts.sens || 1) * (this.map === 'talk' ? -1 : 1); this.look.x += (e.clientX - lx) * s; this.look.y -= (e.clientY - ly) * s; lx = e.clientX; ly = e.clientY; });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) lookZ.addEventListener(t, e => { if (e.pointerId === lid) lid = null; });
    const resets = [reset, () => { lid = null; }];
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null;
      const off = () => { pid = null; this.up('t' + a); btn.setAttribute('aria-pressed', 'false'); };
      resets.push(off);
      btn.addEventListener('pointerdown', e => { e.preventDefault(); if (!this.enabled) return; this.setDevice('touch'); pid = e.pointerId; cap(btn, pid); btn.setAttribute('aria-pressed', 'true'); this.down(a, 't' + a); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) { this.down(a, 't' + a); this.up('t' + a); } });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
