// Walking, timing and hit-testing. Pure, so it can be tested at any frame rate.
import { T } from './tuning.js';
import { scaleAt } from './world.js';

export const approach = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const easeOut = u => 1 - (1 - u) ** 3;
export const easeInOut = u => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
export const backOut = u => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2;

export function walker(x, y, dir = 1) { return { x, y, dir, tx: x, ty: y, v: 0, phase: 0, walkAmt: 0, moving: false, run: false, steps: 0 }; }
export function walkTo(w, x, y, run = false) { w.tx = x; w.ty = y; w.run = run; w.moving = Math.hypot(x - w.x, y - w.y) > T.arriveDistPx * 0.5; if (!w.moving) { w.x = x; w.y = y; } }
export function halt(w) { w.tx = w.x; w.ty = w.y; w.moving = false; }

// Returns true on the frame a foot lands.
export function stepWalker(w, room, dt) {
  let landed = false;
  const sc = scaleAt(room, w.y), top = (w.run ? T.runSpeedPxPerSec : T.walkSpeedPxPerSec) * sc;
  if (w.moving) {
    const dx = w.tx - w.x, dy = (w.ty - w.y) / T.depthSpeedFactor, d = Math.hypot(dx, dy);
    w.v = Math.min(top, w.v + (top / T.walkAccelSec) * dt + 1);
    const ease = Math.min(1, 0.35 + d / (top * T.walkStopSec * 2));
    const mv = w.v * ease * dt;
    if (Math.abs(dx) > 6) w.dir = dx > 0 ? 1 : -1;
    if (mv >= d || d < 0.01) { w.x = w.tx; w.y = w.ty; w.moving = false; }
    else { w.x += (dx / d) * mv; w.y += ((dy / d) * mv) * T.depthSpeedFactor; }
    const before = Math.floor((w.phase + Math.PI / 2) / Math.PI);
    w.phase += (Math.min(mv, d) / sc) * T.strideRate;
    landed = Math.floor((w.phase + Math.PI / 2) / Math.PI) !== before;
  } else w.v = Math.max(0, w.v - (top / T.walkStopSec) * dt);
  w.walkAmt = approach(w.walkAmt, w.moving ? 1 : 0, w.moving ? 18 : 14, dt);
  if (w.walkAmt < 0.01) w.walkAmt = 0;
  return landed;
}

export function lineSeconds(text, speed = 1) {
  return clamp(T.lineBaseSec + text.length * T.linePerCharSec, T.lineMinSec, T.lineMaxSec) * (T.textSpeeds[speed] ?? 1);
}

// Smallest box under the point wins; otherwise the nearest within slop.
export function pick(boxes, x, y, slop = 0) {
  let best = null, area = Infinity, near = null, nd = slop;
  for (const b of boxes) {
    const [bx, by, bw, bh] = b.box;
    const dx = Math.max(bx - x, 0, x - bx - bw), dy = Math.max(by - y, 0, y - by - bh), d = Math.hypot(dx, dy);
    if (d === 0) { const a = bw * bh * (b.actor ? 0.6 : 1); if (a < area) { area = a; best = b; } }
    else if (d <= nd) { nd = d; near = b; }
  }
  return best || near;
}

// Tells a second tap on the same thing from a first.
export function tapper(ms = T.doubleTapMs) {
  let last = -1e9, key = null;
  return (k, now) => { const dbl = k === key && now - last <= ms; last = dbl ? -1e9 : now; key = k; return dbl; };
}
