// Pointer, touch, keyboard and gamepad input for the isometric camera and the board.
import { T } from '../core/tuning.js';

export const ACTIONS = [['confirm', 'Select / continue'], ['cancel', 'Cancel / menu'], ['end', 'End turn'], ['next', 'Next piece'], ['undo', 'Undo'], ['hint', 'Hint'], ['fast', 'Faster play'],
  ['up', 'Cursor up'], ['down', 'Cursor down'], ['left', 'Cursor left'], ['right', 'Cursor right'], ['rotl', 'Turn view left'], ['rotr', 'Turn view right'], ['zin', 'Zoom in'], ['zout', 'Zoom out'], ['home', 'Reset view']];
export const DEFAULT_KEYS = { confirm: ['Enter', 'Space'], cancel: ['Escape', 'Backspace'], end: ['KeyE', 'KeyN'], next: ['Tab'], undo: ['KeyZ', 'KeyU'], hint: ['KeyH'], fast: ['KeyF'],
  up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], rotl: ['KeyQ'], rotr: ['KeyR'], zin: ['Equal', 'NumpadAdd'], zout: ['Minus', 'NumpadSubtract'], home: ['KeyC'] };
export const keyName = c => ({ Space: 'Space', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Equal: '+', Minus: '−', NumpadAdd: 'Num+', NumpadSubtract: 'Num−', Backspace: 'Bksp' })[c] || c.replace(/^Key|^Digit/, '');

export class Input {
  constructor(canvas, stage, prefs) {
    this.c = canvas; this.st = stage; this.prefs = prefs; this.ptr = new Map(); this.target = null; this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
    this.enabled = true; this.pad = {}; this.capture = null; this.onGlobal = null;
    canvas.addEventListener('pointerdown', e => this.down(e));
    canvas.addEventListener('pointermove', e => this.move(e));
    canvas.addEventListener('pointerup', e => this.up(e));
    canvas.addEventListener('pointercancel', e => this.drop(e));
    canvas.addEventListener('lostpointercapture', e => this.drop(e));
    canvas.addEventListener('pointerleave', () => { if (!this.ptr.size) this.target?.hover?.(-1, -1); });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('wheel', e => { e.preventDefault(); if (this.canCam()) { this.st.zoomBy(Math.exp(Math.max(-100, Math.min(100, e.deltaY)) * 0.0015)); this.moved(); } }, { passive: false });
    addEventListener('keydown', e => this.key(e));
    addEventListener('blur', () => this.clear());
  }
  canCam() { return this.enabled && this.target && this.target.cam !== false; }
  moved() { this.target?.camMoved?.(); }
  clear() { this.ptr.clear(); this.g = null; }
  setDevice(d) { if (d !== this.device) { this.device = d; document.body.dataset.device = d; } }

  down(e) {
    this.setDevice(e.pointerType === 'mouse' ? 'mouse' : 'touch');
    if (!this.enabled) return;
    try { this.c.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, b: e.button, drag: false, t: performance.now() });
    if (this.ptr.size === 2) { for (const p of this.ptr.values()) p.drag = true; this.g = this.gesture(); }
  }
  gesture() { const [a, b] = [...this.ptr.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  move(e) {
    const p = this.ptr.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse' && this.enabled) this.target?.hover?.(e.clientX, e.clientY); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (this.ptr.size >= 2) {
      const g = this.gesture(), o = this.g || g; this.g = g;
      if (!this.canCam()) return;
      this.st.zoomBy(o.d / g.d); this.st.pan(g.x - o.x, g.y - o.y);
      let da = g.a - o.a; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      this.turn(da); this.moved(); return;
    }
    if (!p.drag && Math.hypot(p.x - p.x0, p.y - p.y0) > T.dragStartPx * (e.pointerType === 'mouse' ? 0.75 : 1.3)) { p.drag = true; this.target?.hover?.(-1, -1); }
    if (!p.drag || !this.canCam()) return;
    if (p.b === 2 || p.b === 1 || e.shiftKey) this.turn(-dx * 0.008); else this.st.pan(dx, dy);
    this.moved();
  }
  turn(da) { const g = this.st.goal; g.yaw += da; if (this.yawLimit) { const [c, r] = this.yawLimit; g.yaw = Math.max(c - r, Math.min(c + r, g.yaw)); } }
  up(e) {
    const p = this.ptr.get(e.pointerId); if (!p) return;
    this.ptr.delete(e.pointerId); this.g = null;
    if (p.drag || !this.enabled) return;
    if (p.b === 2) this.target?.act?.('cancel', true);
    else if (p.b === 0) this.target?.tap?.(e.clientX, e.clientY, e.pointerType !== 'mouse');
  }
  drop(e) { this.ptr.delete(e.pointerId); this.g = null; }

  action(code) { for (const a in this.prefs.keys) if (this.prefs.keys[a].includes(code)) return a; return null; }
  key(e) {
    if (this.capture) { e.preventDefault(); e.stopPropagation(); const f = this.capture; this.capture = null; f(e.code); return; }
    if (document.querySelector('dialog[open]')) return;
    const t = e.target, tag = t?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.metaKey || e.altKey || (e.ctrlKey && e.code !== 'KeyZ')) return;
    this.setDevice('keys');
    let a = e.ctrlKey ? 'undo' : this.action(e.code);
    if (!a && /^Digit[1-9]$/.test(e.code)) a = 'n' + e.code[5];
    if (!a) return;
    // a focused button keeps its native activation
    const onBtn = tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY';
    if (onBtn && (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter')) return;
    if (this.dispatch(a, e)) e.preventDefault();
  }
  dispatch(a, e) {
    if (this.onGlobal?.(a, e)) return true;
    if (!this.enabled || !this.target) return false;
    if (e?.repeat && !['up', 'down', 'left', 'right', 'zin', 'zout'].includes(a)) return true;
    if (this.target.act?.(a)) return true;
    if (!this.canCam()) return false;
    const r = T.camTurnDeg * Math.PI / 180, s = 90;
    switch (a) {
      case 'rotl': this.turn(-r); break; case 'rotr': this.turn(r); break;
      case 'zin': this.st.zoomBy(1 / T.camZoomStep); break; case 'zout': this.st.zoomBy(T.camZoomStep); break;
      case 'up': this.st.pan(0, s); break; case 'down': this.st.pan(0, -s); break; case 'left': this.st.pan(s, 0); break; case 'right': this.st.pan(-s, 0); break;
      default: return false;
    }
    this.moved(); return true;
  }

  poll() {
    const pads = navigator.getGamepads?.(); if (!pads) return;
    for (const g of pads) {
      if (!g || !g.connected) continue;
      const map = { 0: 'confirm', 1: 'cancel', 2: 'hint', 3: 'end', 4: 'rotl', 5: 'rotr', 8: 'undo', 9: 'cancel', 12: 'up', 13: 'down', 14: 'left', 15: 'right', 6: 'zout', 7: 'zin', 10: 'next', 11: 'card' };
      const now = {};
      for (const b in map) if (g.buttons[b]?.pressed) now[map[b]] = 1;
      const [x, y, rx, ry] = g.axes;
      if (x < -0.6) now.left = 1; if (x > 0.6) now.right = 1; if (y < -0.6) now.up = 1; if (y > 0.6) now.down = 1;
      for (const a in now) if (!this.pad[a]) { this.setDevice('pad'); const d = document.querySelector('dialog[open]'); if (d) { if (a === 'cancel') d.close(); else this.nav?.(d, a); } else this.dispatch(a); }
      this.pad = now;
      if (this.canCam()) { if (Math.abs(rx) > 0.2) { this.turn(rx * 0.03); this.moved(); } if (Math.abs(ry) > 0.2) { this.st.zoomBy(1 + ry * 0.02); this.moved(); } }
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
