// Pointer, touch and keyboard handling for the 3D views.
import { T } from '../core/tuning.js';

export const ACTIONS = [
  ['up', 'Pan up'], ['down', 'Pan down'], ['left', 'Pan left'], ['right', 'Pan right'], ['rotL', 'Rotate left'], ['rotR', 'Rotate right'],
  ['zin', 'Zoom in'], ['zout', 'Zoom out'], ['home', 'Whole Galaxy'], ['pause', 'Pause time'], ['faster', 'Faster'], ['slower', 'Slower'],
  ['view', 'Map / Projection'], ['mode', 'Map overlay'], ['next', 'Next sector'], ['undo', 'Undo'], ['ping', 'Signal sector'], ['orbit', 'Visit world'], ['land', 'Land / lift off'],
];
export const DEFAULT_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], rotL: ['KeyQ'], rotR: ['KeyE'],
  zin: ['Equal', 'NumpadAdd'], zout: ['Minus', 'NumpadSubtract'], home: ['KeyH'], pause: ['Space'], faster: ['Period', 'BracketRight'], slower: ['Comma', 'BracketLeft'],
  view: ['KeyP', 'KeyV'], mode: ['KeyM'], next: ['KeyN'], undo: ['KeyZ'], ping: ['KeyG'], orbit: ['KeyO'], land: ['KeyL'],
};
export const keyName = c => ({ Space: 'Space', Equal: '+', Minus: '−', Period: '.', Comma: ',', BracketLeft: '[', BracketRight: ']', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', NumpadAdd: 'Num+', NumpadSubtract: 'Num−' })[c] || String(c).replace(/^(Key|Digit)/, '');

// Some virtual keyboards send only key or keyCode.
export function codeOf(e) {
  if (e.code) return e.code;
  const k = e.key || '', c = e.keyCode;
  if (/^[a-z]$/i.test(k)) return 'Key' + k.toUpperCase();
  if (/^[0-9]$/.test(k)) return 'Digit' + k;
  if (k === ' ') return 'Space';
  if (k.length > 1 && k !== 'Unidentified') return k;
  return c >= 65 && c <= 90 ? 'Key' + String.fromCharCode(c) : c >= 48 && c <= 57 ? 'Digit' + (c - 48) : { 13: 'Enter', 27: 'Escape', 32: 'Space' }[c] || '';
}

export class Input {
  constructor(el, prefs, h) {
    this.el = el; this.prefs = prefs; this.h = h; this.pts = new Map(); this.held = new Set(); this.enabled = false; this.touch = matchMedia('(pointer: coarse)').matches;
    this.vel = { x: 0, y: 0 };
    el.addEventListener('pointerdown', e => this.down(e));
    el.addEventListener('pointermove', e => this.move(e));
    el.addEventListener('pointerup', e => this.up(e));
    el.addEventListener('pointercancel', e => this.cancel(e));
    el.addEventListener('lostpointercapture', e => this.cancel(e));
    el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') h.hover?.(-1, -1); });
    el.addEventListener('wheel', e => { e.preventDefault(); if (this.enabled) h.zoom?.(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0015), e.clientX, e.clientY); }, { passive: false });
    el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keydown', e => this.key(e));
    addEventListener('keyup', e => this.held.delete(codeOf(e)));
    addEventListener('blur', () => this.clear());
  }
  clear() { this.held.clear(); this.pts.clear(); this.drag = null; }
  action(code) { for (const a in this.prefs.keys) if (this.prefs.keys[a].includes(code)) return a; return null; }
  isDown(a) { return this.prefs.keys[a]?.some(c => this.held.has(c)); }
  key(e) {
    if (!e.code) { const code = codeOf(e); if (!code) return; Object.defineProperty(e, 'code', { value: code }); }
    if (this.capture) { e.preventDefault(); e.stopPropagation(); const f = this.capture; this.capture = null; f(e.code); return; }
    if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target, tag = t?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') { if (e.code !== 'Escape') return; }
    if ((e.code === 'Enter' || e.code === 'Space') && (tag === 'BUTTON' || tag === 'SUMMARY' || tag === 'A') && t.matches(':focus-visible')) return;
    const a = this.action(e.code);
    if (this.h.key?.(a, e)) { e.preventDefault(); if (a) this.held.add(e.code); }
  }
  down(e) {
    if (!this.enabled) return;
    this.touch = e.pointerType !== 'mouse';
    try { this.el.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pts.size === 1) { this.drag = { x: e.clientX, y: e.clientY, moved: false, rot: e.button === 2 || e.button === 1 || e.shiftKey, t: performance.now() }; this.vel.x = this.vel.y = 0; this.h.grab?.(); }
    else if (this.drag) this.drag.moved = true;
  }
  move(e) {
    if (!this.enabled) return;
    const p = this.pts.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse') this.h.hover?.(e.clientX, e.clientY); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (this.pts.size >= 2) {
      const [a, b] = [...this.pts.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y), a0 = Math.atan2(b.y - a.y, b.x - a.x);
      p.x = e.clientX; p.y = e.clientY;
      const d1 = Math.hypot(a.x - b.x, a.y - b.y); let da = Math.atan2(b.y - a.y, b.x - a.x) - a0;
      if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      if (d0 > 10 && d1 > 10) this.h.zoom?.(d0 / d1, (a.x + b.x) / 2, (a.y + b.y) / 2);
      this.h.twist?.(da); this.h.pan?.(dx / 2, dy / 2);
      return;
    }
    p.x = e.clientX; p.y = e.clientY;
    const d = this.drag; if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < T.dragSlopPx * (this.touch ? 1.6 : 1)) return;
    d.moved = true;
    if (d.rot) this.h.rotate?.(dx, dy);
    else { this.h.pan?.(dx, dy); this.vel.x = this.vel.x * 0.5 + dx * 0.5; this.vel.y = this.vel.y * 0.5 + dy * 0.5; d.last = performance.now(); }
  }
  up(e) {
    if (!this.pts.has(e.pointerId)) return;
    this.pts.delete(e.pointerId);
    const d = this.drag; if (!d || this.pts.size) return;
    this.drag = null;
    if (!d.moved) { if (!d.rot) this.h.tap?.(e.clientX, e.clientY, this.touch); else this.h.alt?.(e.clientX, e.clientY); }
    else if (!d.rot && performance.now() - (d.last || 0) < 80) this.h.fling?.(this.vel.x * 60, this.vel.y * 60);
  }
  cancel(e) { if (this.pts.delete(e.pointerId) && !this.pts.size) this.drag = null; }
  update(dt) {
    if (!this.enabled || !this.held.size) return;
    const x = (this.isDown('left') ? 1 : 0) - (this.isDown('right') ? 1 : 0), y = (this.isDown('up') ? 1 : 0) - (this.isDown('down') ? 1 : 0);
    const sp = 600 * T.camPanKeySpeed * dt;
    if (x || y) this.h.pan?.(x * sp, y * sp);
    const r = (this.isDown('rotL') ? 1 : 0) - (this.isDown('rotR') ? 1 : 0);
    if (r) this.h.twist?.(r * T.camRotKeySpeed * dt);
    const z = (this.isDown('zout') ? 1 : 0) - (this.isDown('zin') ? 1 : 0);
    if (z) this.h.zoom?.(Math.exp(z * 1.6 * dt));
  }
}
