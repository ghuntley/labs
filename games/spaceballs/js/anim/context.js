// Actions that read the room: who is beside the actor, what is in hand, what just happened.
import { clamp, wrap } from '../core/util.js';
import { S, mix, sat, K, ramp, win, bump } from './puppet.js';
import { O } from './poses.js';
import { holdOf, isGun } from './holds.js';

const SEATS = new Set(['sit', 'drive', 'type', 'eat', 'lounge']);
const eyeOf = o => (o.eye ? o.eye.y : o.y + (o.h || 1.75) * (SEATS.has(o.loop) ? 0.67 : 0.93));

// Someone near the actor, in the actor's own frame: x to the left, z ahead, in metres.
export function neighbour(a, g, want, range = 2, cone = 2.2) {
  if (!g?.actors) return null;
  let best = null, bs = Infinity;
  for (const o of g.actors.values()) {
    if (o === a || !o.visible || o.o?.extra || o.feed !== a.feed) continue;
    const dx = o.x - a.x, dz = o.z - a.z, d = Math.hypot(dx, dz);
    if (d > range || d < 0.1) continue;
    const ang = wrap(Math.atan2(dx, dz) - a.yaw); if (Math.abs(ang) > cone) continue;
    const hit = want(o); if (hit < 0) continue;
    const score = d - hit; if (score >= bs) continue;
    bs = score; best = { o, d, ang, x: Math.sin(ang) * d, z: Math.cos(ang) * d, eye: eyeOf(o) - a.y - (a.seat || 0), side: ang > 0 ? 'L' : 'R' };
  }
  return best;
}

// A hand reaching `k` of the way toward a point `along` metres toward the neighbour, at height y.
function toward(p, s, n, along, y, k, o) {
  const g = s === 'L' ? 1 : -1, ux = n.x / n.d, uz = n.z / n.d;
  const r = Math.min(along, 0.85);
  p.hand(s, mix(0.2, ux * r * g, k), mix(y - 0.4, y, k), mix(0.25, uz * r, k), { at: 'real', ...o });
}
const turnTo = (p, n, k) => { p.lean(0.05 * k, 0, clamp(n.ang, -1.6, 1.6) * 0.4 * k); p.head(0, clamp(n.ang, -1.6, 1.6) * 0.4 * k); p.nolook(1 - k); };

const V = {
  // Side by side, as in the cab: the near hands meet in between.
  highfive: { up: 1, f(p, u, c) {
    const n = c.near, k = K(u, [0, 0, c.h * 0.6, 0.6, c.h, 1, 'i', c.h + 0.2, 0.95, 1, 0]), g = n.side === 'L' ? 1 : -1;
    turnTo(p, n, k); p.lean(0, g * 0.15 * k);
    toward(p, n.side, n, n.d / 2, Math.max(n.eye, c.eye) + 0.1, k, { f: [0, 1, 0.1], n: [1, 0, 0.2], g: 'open', e: [0.3, -1, 0] });
    p.feel({ smile: 1, grin: 0.6, brow: 0.4 });
  } },
  slap: { up: 1, in: 0.05, f(p, u, c) {
    const n = c.near, k = K(u, [0, 0, c.h * 0.5, 0.45, c.h, 1, 'i', c.h + 0.25, 0.9, 1, 0]), g = n.side === 'L' ? 1 : -1;
    turnTo(p, n, sat(k * 1.5)); p.lean(0, g * 0.18 * k);
    toward(p, n.side, n, n.d - 0.1, n.eye + 0.05 + (u < c.h ? 0.2 * (1 - k) : 0), k, { f: [1, 0.3, 0], n: [0.3, -1, 0], g: 'flat', e: [0.3, -0.5, -1] });
    p.feel({ frown: 1, sneer: 0.5, grin: 0.5 }, 0.7);
  } },
  give: { up: 1, f(p, u, c) {
    const n = c.near, k = K(u, [0, 0, c.h, 1, 0.7, 1, 1, 0]);
    turnTo(p, n, k);
    toward(p, n.side, n, n.d / 2, c.eye - 0.3, k, { f: [1, 0, 0.3], n: [0, 1, 0], g: 'cup' });
  } },
  // A tall partner stoops to a short one, and both close the distance.
  handshake: { f(p, u, c) {
    const n = c.near, k = win(u, 0, c.h, 0.8, 1), pump = S((c.s - c.hs) * 16) * 0.03 * ramp(u, c.h, c.h + 0.1);
    const me = c.a.h || 1.75, them = n.o.h || 1.75, tall = Math.max(me, them), short = Math.min(me, them);
    const meet = 0.42 * (tall + short) / 1.75 * 0.95;   // comfortable distance between the two
    const close = clamp(n.d - meet, 0, 1.6), share = me >= them ? 0.7 : 0.3, step = close * share;
    const stoop = clamp((me - them) / me, 0, 0.6);
    if (p.lower && step > 0.01) {
      p.move(0, 0, step * k / (p.u * p.scale));
      p.foot('R', 0.13, bump(u, 0, c.h) * 0.08, step * k / (p.u * p.scale) + 0.1 * k); p.foot('L', 0.13, bump(u, c.h * 0.4, c.h * 1.3) * 0.06, step * ramp(u, c.h * 0.4, c.h * 1.3) * (1 - ramp(u, 0.8, 1)) / (p.u * p.scale) - 0.1 * k);
    }
    if (p.lower && stoop > 0.1) p.move(0, -stoop * 0.35 * k, 0);
    p.lean((0.08 + stoop * 1.3) * k, 0, 0.1 * k); p.head(stoop * 0.3 * k - clamp((them - me) / them, 0, 0.6) * 0.6 * k);
    const y = Math.min(1.25, short * 0.62 + (tall - short) * 0.22);
    const along = step + (n.d - close) * (me / (me + them));
    p.hand('R', 0.03, mix(me * 0.5, y, k) + pump, mix(0.25, along, k), { at: 'real', f: [-0.2, -stoop, 1], n: [-1, 0, 0], g: u > c.h ? 0.5 : 0.1 });
    p.feel({ smile: 0.6 });
  } },
  // Blow the smoke off the muzzle.
  blow: { up: 1, f(p, u, c) {
    const k = win(u, 0, 0.25, 0.8, 1), long = holdOf(c.held)?.kind === 'rifle', len = (long ? 0.67 : 0.25) * (p.propK || 1) / p.scale;
    const y = c.eye - 0.16 - len * 0.95;
    p.head(0.1 * k, -0.1 * k);
    const o = { at: 'real', up: [0, 0.2, 1], fw: [-0.2, 1, -0.2], g: 'gun', w: k, e: [0.8, -1, 0] };
    p.hand('R', 0.16, Math.max(0.6, y), 0.3, o);
    if (long) p.hand('L', -0.1, Math.max(0.6, y) + 0.28, 0.28, { at: 'real', f: [-1, 0.2, 0.3], n: [0, 0, -1], g: 'hold', w: k });
    p.feel({ oo: 1, smirk: 0.4, blink: 0.3 }, win(u, 0.25, 0.35, 0.7, 0.8));
  } },
  // Taste what is on a fingertip.
  taste: { up: 1, f(p, u, c) {
    const k = win(u, 0, 0.3, 0.7, 1), r = p.def.meta?.faceK || 1;
    p.hand('R', 0.02, -0.07, 0.07 * r, { at: 'mouth', f: [-0.2, 0.7, -0.7], n: [0, 0.7, 0.7], g: 'point', w: k, e: [0.6, -1, 0.3] });
    p.head(0.08 * k); p.feel({ aa: 0.35, squint: 0.4, brow: 0.3 }, k); p.set('tongue', 0.5 * k);
  } },
  // Breathe in deeply from a can.
  inhale: { up: 1, f(p, u, c) {
    const k = win(u, 0.05, 0.3, 0.8, 1), t = win(u, 0.3, 0.6, 0.75, 0.95);
    p.lean(-0.15 * t); p.shrug(0.2 * t); p.head(-0.2 * t);
    p.hand('R', 0.17, -0.27, 0.3, { ...O.hold }); p.hand('R', 0.05, -0.13, 0.1, { at: 'mouth', up: [-0.2, 1, -0.4], fw: [-0.6, 0, 0.6], g: 'hold', w: k });
    p.feel({ blink: 0.9, aa: 0.4, smile: 0.6 }, t);
  } },
  // A hit while drinking: the mouthful goes everywhere.
  spitTake: { up: 1, in: 0.04, f(p, u, c) {
    const k = K(u, [0, 0, 0.2, 1, 'o', 0.6, 0.8, 1, 0]);
    p.lean(0.4 * k); p.head(-0.2 * k); p.arm('L', 0.3 + 0.7 * k, -0.2 * k, 0.5, { w: k, g: 'open' });
    p.hand('R', 0.2, -0.25, 0.32, { ...O.hold });
    p.feel({ oo: 1, jaw: 0.4, squint: 0.8, frown: 0.4 }, k);
  } },
  // Barf's tail swipe: hips one way, tail the other.
  swipe: { in: 0.05, f(p, u, c) {
    const k = K(u, [0, 0, 0.15, -0.6, 'o', 0.4, 1, 'o', 1, 0]), g = c.near ? (c.near.side === 'L' ? -1 : 1) : 1;
    if (p.lower) { p.tilt(0, g * 1.3 * k); p.lean(0.1, 0, -g * 0.7 * k); p.head(0, -g * 0.5 * k); p.arms2(0.7, 0.2, 0.5, { w: Math.abs(k) }); }
    else { p.lean(-0.05, g * 0.15 * k, g * 0.6 * k); p.head(0, -g * 0.4 * k); p.arms2(0.5, 0.3, 0.8, { w: Math.abs(k) * 0.8 }); }
    p.set('wag', 1); p.set('swipe', g * k); p.feel({ smile: 0.8, grin: 0.3 });
  } },
  // Vinnie helps himself to a taste of the boss.
  sample: { in: 0.08, out: 0.15, f(p, u, c) {
    const n = c.near, k = K(u, [0, 0, 0.3, 1, 'o', 0.85, 1, 1, 0]);
    const go = Math.max(0, n.d - 1.15) * k / (p.u * p.scale);
    p.move(n.x / n.d * go, 0, n.z / n.d * go);
    for (const s of ['L', 'R']) p.foot(s, 0.12 + (s === 'L' ? 1 : -1) * n.x / n.d * go, 0, n.z / n.d * go);
    p.tilt(0, n.ang * 0.8 * k); p.lean(0.45 * k, 0, n.ang * 0.2 * k); p.head(-0.2 * k + S(c.s * 20) * 0.12 * k);
    p.hand(n.side, 0.15, -0.15, 0.45, { ...O.down, g: 'claw', w: k }); p.feel({ jaw: 0.8, smile: 0.6 }, k); p.nolook();
  } },
};

// Choose a variant for an action as it begins. Returns [variant, neighbour] or null.
export function variant(an, a, g, act, c) {
  const name = act.name, held = a.held?.R, prev = an.prevAct && an.t - an.prevT < 1.5 ? an.prevAct : null, seat = c.seat;
  switch (name) {
    case 'highfive': { const n = neighbour(a, g, o => (o.act?.name === name ? 2 : -1), 2.2); return n && Math.abs(n.ang) > 0.7 ? [V.highfive, n] : null; }
    case 'slap': { if (!seat) return null; const n = neighbour(a, g, o => (o.act ? 1 : 0), 2); return n && Math.abs(n.ang) > 0.7 ? [V.slap, n] : null; }
    case 'give': { if (!seat || held) return null; const n = neighbour(a, g, o => (SEATS.has(o.loop) ? 0 : -1), 1.8); return n && Math.abs(n.ang) > 0.7 ? [V.give, n] : null; }
    case 'handshake': { const n = neighbour(a, g, o => (o.act?.name === name ? 2 : 0), 3, 0.8); return n && !seat && (n.d > 1.15 || Math.abs(n.o.h - a.h) > 0.4) ? [V.handshake, n] : null; }
    case 'drink':
      if (isGun(held)) return [V.blow, null];
      if (held === 'aircan') return [V.inhale, null];
      if (!held && !a.held?.L && prev === 'reach') return [V.taste, null];
      return null;
    case 'hit': return prev === 'drink' && holdOf(held)?.kind === 'cup' ? [V.spitTake, null] : null;
    case 'spin': return an.style.dog ? [V.swipe, neighbour(a, g, () => 0, 3, 3.2)] : null;
    case 'reach': { if (!an.style.mooch) return null; const n = neighbour(a, g, o => (o.kind === 'pizza' ? 1 : -1), 3, 3.2); return n ? [V.sample, n] : null; }
  }
  return null;
}
