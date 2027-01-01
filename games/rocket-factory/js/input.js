// Pointer, touch and wheel gestures on the 3D view, translated into intents.
import { feel as F } from './tuning.js';

export function bindInput(el, h) {
  const pts = new Map();
  let g = null; // active gesture
  let pinch = null, twist = 0, twisting = false;

  const pos = (e) => ({ x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', button: e.button, shift: e.shiftKey, alt: e.altKey });
  const mid = () => { const [a, b] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1, a: Math.atan2(b.y - a.y, b.x - a.x) }; };

  function cancel() {
    if (g?.dragging) h.dragEnd?.(g, true);
    clearTimeout(g?.timer);
    g = null;
  }

  el.addEventListener('pointerdown', (e) => {
    if (!h.enabled()) return;
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    const p = pos(e);
    pts.set(e.pointerId, p);
    if (pts.size === 2) { cancel(); pinch = mid(); twist = 0; twisting = false; return; }
    if (pts.size > 2) return;
    g = { id: e.pointerId, start: p, last: p, dragging: false, mode: null, t: performance.now(), vx: 0, vy: 0 };
    if (p.touch) g.timer = setTimeout(() => { if (g && !g.dragging && h.longPress?.(g.start)) g.mode = 'done'; }, F.longPressMs);
    h.down?.(p);
  });
  el.addEventListener('pointermove', (e) => {
    if (!h.enabled()) return;
    const p = pos(e);
    if (!pts.has(e.pointerId)) { if (!p.touch) h.hover?.(p); return; }
    pts.set(e.pointerId, p);
    if (pinch && pts.size >= 2) {
      const m = mid();
      let da = m.a - pinch.a; da = Math.atan2(Math.sin(da), Math.cos(da));
      // A dead zone keeps ordinary pinches from turning the view.
      twist += da;
      if (!twisting && Math.abs(twist) > (F.twistDeadzoneDeg * Math.PI) / 180) twisting = true;
      h.pinch?.(m.d / pinch.d, m.x - pinch.x, m.y - pinch.y, m, twisting ? da : 0);
      pinch = m;
      return;
    }
    if (!g || g.id !== e.pointerId || g.mode === 'done') return;
    if (!g.dragging) {
      const th = p.touch ? F.touchDragThresholdPx : F.dragThresholdPx;
      if (Math.hypot(p.x - g.start.x, p.y - g.start.y) < th) return;
      clearTimeout(g.timer);
      g.dragging = true;
      g.mode = g.start.button === 0 || p.touch ? h.dragStart(g) || 'pan' : 'pan';
      if (g.mode === 'pan') h.panStart?.();
    }
    const now = performance.now(), dt = Math.max(1, now - g.t) / 1000;
    const dx = p.x - g.last.x, dy = p.y - g.last.y;
    g.vx = g.vx * 0.6 + (dx / dt) * 0.4; g.vy = g.vy * 0.6 + (dy / dt) * 0.4;
    if (g.mode === 'pan') h.pan(g.last, p); else h.dragMove(g, p);
    g.last = p; g.t = now;
  });
  const up = (e, cancelled) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pinch) { if (pts.size < 2) { pinch = null; g = null; } return; }
    if (!g || g.id !== e.pointerId) return;
    const cur = g; g = null;
    clearTimeout(cur.timer);
    if (cur.mode === 'done') return;
    const p = pos(e);
    if (cur.dragging) {
      cur.last = p;
      if (cur.mode === 'pan') h.panEnd?.(performance.now() - cur.t > 80 || cancelled ? 0 : cur.vx, performance.now() - cur.t > 80 || cancelled ? 0 : cur.vy);
      else h.dragEnd(cur, cancelled);
    } else if (!cancelled) {
      if (cur.start.button === 2) h.secondary?.(p);
      else if (cur.start.button === 0 || p.touch) h.tap(p);
    }
  };
  el.addEventListener('pointerup', (e) => up(e, false));
  el.addEventListener('pointercancel', (e) => up(e, true));
  el.addEventListener('lostpointercapture', (e) => up(e, true));
  el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !g) h.leave?.(); });
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (!h.enabled()) return;
    const dy = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    h.zoom?.(F.wheelZoomStep ** (Math.max(-200, Math.min(200, dy)) / 100), pos(e));
  }, { passive: false });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('auxclick', (e) => e.preventDefault());
  return { reset() { cancel(); if (g === null) h.panEnd?.(0, 0); pts.clear(); pinch = null; }, get active() { return !!g?.dragging || !!pinch; } };
}

// Held-key axis where the newest press wins.
export class Keys {
  constructor() { this.down = []; }
  press(code) { if (!this.down.includes(code)) this.down.push(code); }
  release(code) { this.down = this.down.filter((c) => c !== code); }
  clear() { this.down = []; }
  axis(neg, pos) {
    for (let i = this.down.length - 1; i >= 0; i--) {
      if (neg.includes(this.down[i])) return -1;
      if (pos.includes(this.down[i])) return 1;
    }
    return 0;
  }
}
