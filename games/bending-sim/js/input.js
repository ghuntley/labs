// Pointer, touch and keyboard input, translated into intents.
import { F, TECH } from './tuning.js';

export const ACTIONS = [
  ...TECH.map((t, i) => ['t' + i, t.name, 'Digit' + (i + 1)]),
  ['prev', 'Previous technique', 'KeyQ'], ['nextT', 'Next technique', 'KeyE'],
  ['left', 'Cursor left', 'KeyA'], ['right', 'Cursor right', 'KeyD'], ['up', 'Cursor up', 'KeyW'], ['down', 'Cursor down', 'KeyS'],
  ['bend', 'Bend at cursor', 'Space'], ['ascend', 'Ascend', 'KeyF'], ['ping', 'Ping allies', 'KeyG'],
  ['zin', 'Zoom in', 'KeyX'], ['zout', 'Zoom out', 'KeyZ'], ['fast', 'Double speed', 'KeyT'], ['wave', 'Call next wave', 'KeyN'],
  ['codex', 'Field guide', 'KeyC'], ['mute', 'Mute', 'KeyM'], ['pause', 'Pause', 'KeyP'],
];
export const DEFAULT_KEYS = Object.fromEntries(ACTIONS.map(a => [a[0], a[2]]));
const ALT = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Equal: 'zin', NumpadAdd: 'zin', Minus: 'zout', NumpadSubtract: 'zout', Enter: 'bend', Escape: 'pause' };
export const keyLabel = c => !c ? '—' : c.replace(/^Key|^Digit/, '').replace('Arrow', '').replace('Escape', 'Esc').replace('Minus', '-').replace('Equal', '+').replace('ShiftLeft', 'Shift').replace('Numpad', 'Num ');

export class Input {
  // `h` receives intents; see main.js.
  constructor(el, keys, h) {
    this.el = el; this.keys = keys; this.h = h;
    this.ptrs = new Map(); this.mode = null; this.held = new Set();
    el.addEventListener('pointerdown', e => this.down(e));
    el.addEventListener('pointermove', e => this.mv(e));
    el.addEventListener('pointerup', e => this.up(e, false));
    el.addEventListener('pointercancel', e => this.up(e, true));
    el.addEventListener('lostpointercapture', e => this.up(e, true));
    el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !this.mode) h.hover(null); });
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('wheel', e => { e.preventDefault(); if (h.active()) h.zoom(Math.pow(F.camZoomStep, -Math.sign(e.deltaY) * Math.min(2, Math.abs(e.deltaY) / 100 + 0.3)), e.clientX, e.clientY); }, { passive: false });
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
  }
  actionFor(code) { for (const a in this.keys) if (this.keys[a] === code) return a; return ALT[code]; }

  down(e) {
    const touch = e.pointerType !== 'mouse';
    this.h.onTouch(touch);
    if (!this.h.active()) return;
    e.preventDefault();
    try { this.el.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, touch });
    if (!touch) {
      if (this.mode) return;
      if (e.button === 1 || (e.button === 0 && e.shiftKey)) { this.mode = 'pan'; return; }
      if (e.button === 0 && e.altKey) { this.h.pingAt(e.clientX, e.clientY); this.ptrs.clear(); return; }
      if (e.button > 2) return;
      this.mode = 'bend'; this.id = e.pointerId;
      this.h.press(e.clientX, e.clientY, e.button === 2);
      return;
    }
    const n = this.touches().length;
    if (n === 1 && !this.mode) {
      // Wait a moment before bending so a two-finger gesture doesn't scar the land.
      this.mode = 'wait'; this.id = e.pointerId;
      this.h.hover(e.clientX, e.clientY);
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.commit(), F.touchCommitMs);
    } else if (n === 2) {
      clearTimeout(this.timer);
      if (this.mode === 'bend') this.h.release(true);
      this.mode = 'gesture'; this.g = this.span();
    }
  }
  touches() { return [...this.ptrs.values()].filter(p => p.touch); }
  span() { const [a, b] = this.touches(); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; }
  commit() {
    clearTimeout(this.timer);
    if (this.mode !== 'wait') return;
    const p = this.ptrs.get(this.id); if (!p) return;
    this.mode = 'bend';
    this.h.press(p.sx, p.sy, false);
    if (p.x !== p.sx || p.y !== p.sy) this.h.move(p.x, p.y);
  }
  mv(e) {
    const p = this.ptrs.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse' && this.h.active()) this.h.hover(e.clientX, e.clientY); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (this.mode === 'wait' && Math.hypot(p.x - p.sx, p.y - p.sy) > F.touchDragThresholdPx) this.commit();
    else if (this.mode === 'bend' && e.pointerId === this.id) this.h.move(p.x, p.y);
    else if (this.mode === 'pan') this.h.pan(dx, dy);
    else if (this.mode === 'gesture' && this.touches().length >= 2) {
      const g = this.span();
      this.h.pan(g.x - this.g.x, g.y - this.g.y); this.h.zoom(g.d / this.g.d, g.x, g.y); this.g = g;
    }
  }
  up(e, cancel) {
    const p = this.ptrs.get(e.pointerId); if (!p) return;
    if (this.mode === 'wait' && e.pointerId === this.id) { if (cancel) { clearTimeout(this.timer); this.mode = null; } else this.commit(); }
    this.ptrs.delete(e.pointerId);
    if (this.mode === 'bend' && e.pointerId === this.id) { this.mode = null; this.h.release(cancel); if (p.touch) this.h.hover(null); }
    else if (this.mode === 'pan') this.mode = null;
    else if (this.mode === 'gesture' && this.touches().length === 0) this.mode = null;
    if (!this.ptrs.size && this.mode !== 'key') this.mode = null;
  }
  key(e, down) {
    if (e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    const a = this.actionFor(e.code);
    if (!down) {
      if (a && this.held.delete(a) && a === 'bend' && this.mode === 'key') { this.mode = null; this.h.release(false); }
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (!this.h.active()) { if (!e.repeat) this.h.menuKey?.(e, a); return; }
    if (!a) return;
    // Let Enter and Space still press a focused button reached by Tab.
    if ((e.code === 'Enter' || e.code === 'Space') && t?.tagName === 'BUTTON' && t.matches(':focus-visible')) return;
    e.preventDefault();
    if (['left', 'right', 'up', 'down'].includes(a)) { this.held.delete(a); this.held.add(a); return; }
    if (e.repeat) return;
    if (a === 'bend') { if (!this.mode) { this.held.add(a); this.mode = 'key'; this.h.keyPress(); } return; }
    this.h.action(a);
  }
  // Called every frame. The newest of two opposite keys wins.
  poll(dt) {
    if (!this.held.size) return;
    let x = 0, y = 0;
    for (const a of this.held) { if (a === 'left') x = -1; else if (a === 'right') x = 1; else if (a === 'up') y = -1; else if (a === 'down') y = 1; }
    if (x || y) { const l = Math.hypot(x, y); this.h.cursorKey(x / l, y / l, dt); }
  }
  clear() {
    clearTimeout(this.timer);
    if (this.mode === 'bend' || this.mode === 'key') this.h.release(true);
    this.mode = null; this.ptrs.clear(); this.held.clear();
  }
}
