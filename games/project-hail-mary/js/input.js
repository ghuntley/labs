// Pointer, touch, keyboard and gamepad input.
import { T } from '../core/tuning.js';

export const ACTIONS = [['confirm', 'Act / continue'], ['cancel', 'Back / menu'], ['use', 'Use / send'], ['next', 'Next'], ['undo', 'Undo'], ['hint', 'Hint'], ['again', 'Hear again'],
  ['up', 'Up'], ['down', 'Down'], ['left', 'Left'], ['right', 'Right']];
export const DEFAULT_KEYS = { confirm: ['Enter', 'Space'], cancel: ['Escape', 'Backspace'], use: ['KeyE', 'KeyF'], next: ['Tab'], undo: ['KeyZ', 'KeyU'], hint: ['KeyH'], again: ['KeyR'],
  up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'] };
export const keyName = c => ({ Space: 'Space', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Equal: '+', Minus: '−', NumpadAdd: 'Num+', NumpadSubtract: 'Num−', Backspace: 'Bksp' })[c] || c.replace(/^Key|^Digit/, '');

export class Input {
  constructor(canvas, stage, prefs) {
    this.c = canvas; this.st = stage; this.prefs = prefs; this.ptr = new Map(); this.target = null; this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
    this.enabled = true; this.pad = {}; this.capture = null; this.onGlobal = null; this.held = {};
    canvas.addEventListener('pointerdown', e => this.down(e));
    canvas.addEventListener('pointermove', e => this.move(e));
    canvas.addEventListener('pointerup', e => this.up(e));
    canvas.addEventListener('pointercancel', e => this.drop(e));
    canvas.addEventListener('lostpointercapture', e => this.drop(e));
    canvas.addEventListener('pointerleave', () => { if (!this.ptr.size) this.target?.hover?.(-1, -1); });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    // the scene answers pointers only; without this a fling on it swallows the next tap on a button
    for (const t of ['touchstart', 'touchmove']) canvas.addEventListener(t, e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    canvas.addEventListener('wheel', e => { e.preventDefault(); if (this.canCam()) { this.st.zoomBy(Math.exp(Math.max(-100, Math.min(100, e.deltaY)) * 0.0015)); this.moved(); } }, { passive: false });
    addEventListener('keydown', e => this.key(e));
    addEventListener('keyup', e => this.keyUp(e));
    addEventListener('blur', () => this.clear());
  }
  canCam() { return this.enabled && this.target && this.target.cam !== false; }
  moved() { this.target?.camMoved?.(); }
  clear() {
    for (const p of this.ptr.values()) if (p.grab) this.target?.lift?.(p.x, p.y, true);
    for (const k in this.held) this.target?.up?.(this.held[k]);
    this.ptr.clear(); this.held = {}; this.g = null;
  }
  setDevice(d) { if (d !== this.device) { this.device = d; document.body.dataset.device = d; } }

  down(e) {
    this.setDevice(e.pointerType === 'mouse' ? 'mouse' : 'touch');
    if (!this.enabled) return;
    try { this.c.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    const p = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, b: e.button, drag: false, t: performance.now() };
    this.ptr.set(e.pointerId, p);
    if (this.ptr.size === 1 && e.button === 0 && this.target?.down?.(p.x, p.y, e.pointerType !== 'mouse')) { p.grab = true; return; }
    if ([...this.ptr.values()].some(q => q.grab)) { p.drag = true; return; }
    if (this.ptr.size === 2) { for (const q of this.ptr.values()) q.drag = true; this.g = this.gesture(); }
  }
  gesture() { const [a, b] = [...this.ptr.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  move(e) {
    const p = this.ptr.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse' && this.enabled) this.target?.hover?.(e.clientX, e.clientY); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (p.grab) { this.target?.drag?.(p.x, p.y, dx, dy); return; }
    if (this.ptr.size >= 2) {
      const g = this.gesture(), o = this.g || g; this.g = g;
      if (!this.canCam()) return;
      this.st.zoomBy(o.d / g.d); this.moved(); return;
    }
    if (!p.drag && Math.hypot(p.x - p.x0, p.y - p.y0) > T.dragStartPx * (e.pointerType === 'mouse' ? 0.75 : 1.3)) { p.drag = true; this.target?.hover?.(-1, -1); }
    if (!p.drag) return;
    if (this.canCam()) { this.turn(-dx * 0.006); this.moved(); }
    else if (!p.swiped && this.enabled && Math.hypot(p.x - p.x0, p.y - p.y0) > 36) {
      const sx = p.x - p.x0, sy = p.y - p.y0; p.swiped = true;
      this.target?.swipe?.(Math.abs(sx) > Math.abs(sy) ? (sx > 0 ? 'right' : 'left') : sy > 0 ? 'down' : 'up');
    }
  }
  turn(da) { const g = this.st.goal; g.yaw += da; if (this.yawLimit) { const [c, r] = this.yawLimit; g.yaw = Math.max(c - r, Math.min(c + r, g.yaw)); } }
  up(e) {
    const p = this.ptr.get(e.pointerId); if (!p) return;
    this.ptr.delete(e.pointerId); this.g = null;
    if (p.grab) { this.target?.lift?.(e.clientX, e.clientY); return; }
    if (p.drag || !this.enabled) return;
    if (p.b === 2) this.target?.act?.('cancel', true);
    else if (p.b === 0) this.target?.tap?.(e.clientX, e.clientY, e.pointerType !== 'mouse');
  }
  drop(e) { const p = this.ptr.get(e.pointerId); if (p?.grab) this.target?.lift?.(p.x, p.y, true); this.ptr.delete(e.pointerId); this.g = null; }

  action(code) { for (const a in this.prefs.keys) if (this.prefs.keys[a].includes(code)) return a; return null; }
  key(e) {
    if (this.capture) { e.preventDefault(); e.stopPropagation(); const f = this.capture; this.capture = null; f(e.code); return; }
    if (document.querySelector('dialog[open]')) return;
    const t = e.target, tag = t?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.metaKey || e.altKey || (e.ctrlKey && e.code !== 'KeyZ')) return;
    this.setDevice('keys');
    let a = e.ctrlKey ? 'undo' : this.action(e.code);
    if (!a && /^(Digit|Numpad)[1-9]$/.test(e.code)) a = 'n' + e.code.slice(-1);
    if (!a) return;
    // a focused button keeps its native activation
    const onBtn = tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY';
    if (onBtn && (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter')) return;
    if (!e.repeat) this.held[e.code] = a;
    if (this.dispatch(a, e)) e.preventDefault();
  }
  keyUp(e) { const a = this.held[e.code]; if (!a) return; delete this.held[e.code]; if (this.enabled) this.target?.up?.(a); }
  dispatch(a, e) {
    if (this.onGlobal?.(a, e)) return true;
    if (!this.enabled || !this.target) return false;
    if (e?.repeat && !['up', 'down', 'left', 'right'].includes(a)) return true;
    return !!this.target.act?.(a);
  }

  poll() {
    const pads = navigator.getGamepads?.(); if (!pads) return;
    for (const g of pads) {
      if (!g || !g.connected) continue;
      const map = { 0: 'confirm', 1: 'cancel', 2: 'hint', 3: 'use', 4: 'undo', 5: 'next', 8: 'again', 9: 'cancel', 12: 'up', 13: 'down', 14: 'left', 15: 'right', 6: 'again', 7: 'use' };
      const now = {};
      for (const b in map) if (g.buttons[b]?.pressed) now[map[b]] = 1;
      const [x, y] = g.axes;
      if (x < -0.6) now.left = 1; if (x > 0.6) now.right = 1; if (y < -0.6) now.up = 1; if (y > 0.6) now.down = 1;
      for (const a in this.pad) if (!now[a] && this.enabled) this.target?.up?.(a);
      for (const a in now) if (!this.pad[a]) { this.setDevice('pad'); const d = document.querySelector('dialog[open]'); if (d) { if (a === 'cancel') d.close(); else this.nav?.(d, a); } else this.dispatch(a); }
      this.pad = now;
      break;
    }
  }
}

/** Step a cursor over cells in screen space. cells: [{c, x, y}] */
export function stepCursor(cells, from, dir) {
  const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
  const o = cells.find(k => k.c === from); if (!o) return cells[0]?.c ?? -1;
  let best = from, bs = 1e9;
  for (const k of cells) {
    if (k.c === from) continue;
    const x = k.x - o.x, y = k.y - o.y, d = Math.hypot(x, y) || 1, along = (x * dx + y * dy) / d;
    if (along < 0.5) continue;
    const s = d * (2.2 - along * 1.4); if (s < bs) { bs = s; best = k.c; }
  }
  return best;
}
