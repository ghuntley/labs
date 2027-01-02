// Gestures played once. Most fit the 1.4 seconds person.act() gives them.
import { BOWL } from '../../core/moves.js';
import { once, io, pop, c01, PALM_DOWN, CUP, FIST, POINT, STOP, lerp, ss, env, snap, wave, mix3, seg } from './lib.js';
import { keys, outCubic } from './poser.js';
import { bowl, bowlReady, cradle, BALL_R } from './bowl.js';
import { norm, add, sub, perp, heldAs, holding, put, fwdFor, onProp, cupHold, barHold, before, dirOf } from './holding.js';
import { present } from './standing.js';

const G = (name, dur, fn, o = {}) => once(name, dur, { fn: (P, t, p, A) => fn(P, Math.min(t, dur), p, A, dur), ...o });
const R1 = { mask: 'sideR' }, HD = { mask: 'head' };
/** Shifts the hips while the feet stay put. */
function sink(P, x, y, z = 0) { if (P.over) return; P.keepFeet(); P.shift(x, y, z); P.putFeet(); }

/** Right hand holding a cup whose axis is `up` and whose rim touches `rim` (model space). */
function cupAt(P, A, rim, up, fdir, o = {}) {
  const h = heldAs(A, 'cup'); up = norm(up);
  const fwd = fwdFor(h, up, fdir);
  if (h.lip) return put(P, h, sub(rim, onProp([0, 0, 0], up, fwd, h.lip)), up, fwd, o);
  // the near edge of the rim meets the lips
  const back = perp(o.away || [0, 0, 1], up), edge = h.top > 0.09 ? 0.3 : 0.9;
  return put(P, h, add(add(rim, back, h.r * edge), up, -h.top), up, fwd, o);
}

// ------------------------------------------------------------ conversation
G('shrug', 1.3, (P, t, p, A, d) => {
  const k = pop(t, d, 0.4, 0.35, 0.2, 0.15), w = c01(k);
  P.shoulders(0.3 * k, 0.05 * k); P.spine(-0.05 * k); P.head(-0.05 * k, 0, 0.18 * k);
  P.arms([0.42, -0.14, 0.26], { f: [0.7, 0.25, 0.7], p: [0, 1, 0.2], e: [0.4, -1, -0.3], g: 'open', w });
  P.emote('browUp', w).emote('frown', 0.5 * w);
});
G('wave', 1.4, (P, t, p, A, d) => {
  const k = io(t, d, 0.25, 0.3), s = Math.sin(t * 16);
  P.arm(1, [0.36 + s * 0.07, 0.28, 0.15], { f: [s * 0.5, 1, 0.1], p: [0, 0, 1], e: [1, -0.7, 0], g: 'open', w: k });
  P.head(0, 0, 0.06 * k); P.emote('smile', 0.7 * k);
}, R1);
const nod = (P, t, p, A, d) => { const k = io(t, d, 0.1, 0.2); P.head((0.12 + 0.16 * Math.sin(t * 13 - 1.5)) * k); P.look(1 - 0.8 * k); };
const no = (P, t, p, A, d) => { const k = io(t, d, 0.1, 0.25); P.head(0.05 * k, 0.38 * Math.sin(t * 15) * k); P.look(1 - 0.9 * k); };
G('yes', 1.0, nod, HD); G('nod', 1.0, nod, HD);
G('no', 1.1, no, HD); G('headshake', 1.1, (P, t, p, A, d) => { no(P, t, p, A, d); P.emote('weary', 0.5 * io(t, d)); }, HD);
G('point', 1.2, (P, t, p, A, d) => {
  const k = pop(t, d, 0.32, 0.3, 0.25, 0.12), w = c01(k * 1.2);
  P.spine(0.08 * k, 0.2 * k); P.head(0, -0.18 * k); P.shoulder(1, 0, 0.15 * w);
  if (holding(A, 'wand')) put(P, A.held, before(P, -0.14, -0.06, 0.42 + 0.06 * k), dirOf(P, 0.1, 0.08, 1), [0, 1, 0], { e: dirOf(P, -0.7, -1, 0), w });
  else P.arm(1, [0.14, 0.02, 0.5 + 0.08 * k], { ...POINT, e: [0.7, -1, 0], w });
  P.emote('browDown', 0.5 * w);
}, R1);
G('facepalm', 1.4, (P, t, p, A, d) => {
  const k = io(t, d, 0.3, 0.3), s = pop(t, d, 0.4, 0.3, 0.3, 0.2);
  P.spine(0.12 * s); P.head(0.35 * s, 0.08 * Math.sin(t * 8) * env(t, 0.5, 0.6, 1.0, 1.1)); P.shoulders(-0.05 * k);
  P.touch(1, 'brow', [0.01, -0.05, 0.035], { f: [-0.4, 1, -0.1], p: [0, 0, -1], e: [0.3, -1, 0.4], g: 'flat', w: k });
  P.look(1 - k).emote('grimace', 0.7 * k).emote('weary', 0.5 * k);
}, R1);
G('doubletake', 1.4, (P, t, p, A, d) => {
  // glance, look away, then whip back
  const yaw = keys([[0, 0], [0.2, 0.35], [0.3, 0.35], [0.5, -0.6], [0.65, -0.65], [0.78, 0.25], [0.9, 0.1], [1.4, 0]], t);
  const jolt = env(t, 0.68, 0.8, 1.05, 1.4), back = snap(t, 0.62, 0.9, 0.1, 0.25) * (1 - ss(1.1, 1.4, t));
  P.spine(-0.15 * back, yaw * 0.3); P.head(-0.12 * back, yaw * 0.8); P.shoulders(0.15 * jolt);
  sink(P, 0, 0, -0.06 * back);
  P.arms([0.28, -0.15, 0.25], { ...STOP, g: 'splay', w: jolt * 0.9 });
  P.look(1 - io(t, d, 0.1, 0.2)).emote('surprise', jolt).emote('wide', jolt);
});
G('beckon', 1.3, (P, t, p, A, d) => {
  const k = io(t, d), c = 0.5 + 0.5 * Math.sin(t * 14);
  P.arm(1, [0.18, -0.08, 0.42 - c * 0.06], { f: [0, 0.3 + c * 0.8, 1], p: [0, 1, -c], g: c > 0.5 ? 'beckon' : 'open', w: k });
}, R1);
G('salute', 1.3, (P, t, p, A, d) => {
  const k = c01(pop(t, d, 0.3, 0.3, 0.1, 0.1));
  P.spine(-0.06 * k);
  P.touch(1, 'brow', [0.06, 0.0, 0.03], { f: [-0.7, 0.5, -0.4], p: [0, -0.7, 0.7], e: [1, 0.1, 0.1], g: 'knife', w: k });
}, R1);
G('tip', 1.2, (P, t, p, A, d) => {
  const k = io(t, d, 0.3, 0.3), n = env(t, 0.35, 0.5, 0.7, 0.9);
  P.head(0.22 * n);
  P.touch(1, 'brow', [0.05, 0.05 - 0.02 * n, 0.09], { f: [-0.3, 0.8, -0.5], p: [-0.5, 0, -1], e: [1, -0.6, 0.3], g: 'pinch', w: k });
  P.look(1 - 0.7 * k).emote('smile', 0.5 * k);
}, R1);
G('offerUp', 1.4, (P, t, p, A, d) => {
  const k = io(t, d, 0.35, 0.3);
  P.spine(0.1 * k); P.head(0.1 * k);
  if (present(P, A, before(P, -0.1, -0.14, 0.46), k)) { if (holding(A, 'food')) P.arm(0, [0.0, -0.16, 0.42], { f: [-0.4, 0.1, 1], p: [-0.3, 1, 0], g: 'cup', w: k }); }
  else P.arms([0.12, -0.12, 0.42], { f: [-0.2, 0.1, 1], p: [-0.3, 1, 0], g: 'cup', w: k });
});
G('highfive', 1.1, (P, t, p, A, d) => {
  const k = io(t, d, 0.2, 0.3), s = snap(t, 0.15, 0.5, 0.4, 0.1);
  P.spine(0.06 * s * k, 0.15 * s * k);
  P.arm(1, [0.25 - 0.1 * s, 0.35, 0.15 + 0.3 * s], { ...STOP, e: [1, -0.6, 0], w: k });
  P.emote('grin', 0.8 * k);
}, R1);
G('clap', 1.4, (P, t, p, A, d) => {
  const k = io(t, d, 0.2, 0.25), c = Math.abs(Math.sin(t * 11));
  P.arms([0.02 + c * 0.1, -0.1, 0.34], { f: [-0.2, 0.5, 1], p: [-1, 0, 0], e: [0.8, -1, 0], g: 'flat', w: k });
  P.emote('grin', 0.6 * k);
});
G('fist', 1.0, (P, t, p, A, d) => {
  const k = io(t, d, 0.15, 0.25), pump = snap(t, 0.1, 0.45, 0.3, 0.2);
  P.spine(0.12 * pump * k, -0.15 * k); P.head(0.1 * pump * k);
  sink(P, 0, -0.05 * c01(pump) * k);
  P.arm(1, [0.22, 0.25 - 0.35 * pump, 0.3], { f: [-0.2, 1, 0.3], p: [-0.5, 0, -1], e: [0.5, -1, -0.6], g: 'fist', w: k });
  P.emote('grin', 0.8 * k).emote('effort', 0.3 * k);
}, R1);
G('cheerOnce', 1.3, (P, t, p, A, d) => {
  const k = io(t, d, 0.15, 0.3), u = pop(t, d, 0.4, 0.3, 0.3, 0.15), b = Math.abs(Math.sin(t * 9));
  sink(P, 0, -0.06 * Math.max(0, -u) * 3 + 0.0);
  if (!P.over) P.shift(0, 0.05 * b * env(t, 0.3, 0.4, 0.9, 1.0), 0);
  P.spine(-0.1 * u); P.head(-0.2 * u);
  P.arms([0.32, 0.4 + 0.08 * b, 0.1], { f: [0.3, 1, 0], p: [0, 0, 1], e: [1, -0.5, 0], g: 'fist', w: k });
  P.emote('laugh', 0.8 * k);
});
G('laughOnce', 1.4, (P, t, p, A, d) => {
  const k = io(t, d, 0.2, 0.3), sh = Math.sin(t * 30) * 0.5 + 0.5, r = keys([[0, 0], [0.35, -1], [0.8, 0.6], [1.4, 0]], t);
  P.spine((0.2 * r + 0.03 * sh) * k); P.shoulders((0.06 + 0.07 * sh) * k); P.head((0.3 * r + 0.05 * sh) * k);
  P.hand(1, P.belly(-0.04, 0.02, 0.04), { f: [1, 0, 0.2], p: [0, 0, -1], e: [-1, -0.5, 0], g: 'flat', w: k });
  P.look(1 - 0.7 * k).emote('laugh', k);
});
G('gasp', 1.2, (P, t, p, A, d) => {
  const k = io(t, d, 0.15, 0.3), s = pop(t, d, 0.3, 0.3, 0.05, 0.2);
  P.spine(-0.1 * s); P.shoulders(0.2 * s); P.head(-0.1 * s);
  P.touch(1, 'mouth', [0.01, -0.01, 0.04], { f: [-0.6, 0.8, 0], p: [0, 0, -1], g: 'flat', w: k });
  P.emote('gasp', k).emote('wide', k);
}, R1);
G('peek', 1.4, (P, t, p, A, d) => {
  const k = io(t, d, 0.35, 0.35);
  sink(P, 0.08 * k, -0.03 * k);
  P.spine(0.1 * k, 0, -0.35 * k); P.head(0, 0.1 * k, 0.2 * k);
  P.arm(0, [0.3, -0.05, 0.25], { f: [0, 1, 0.2], p: [0, 0, 1], g: 'flat', w: k });
  P.emote('wide', 0.6 * k);
});
G('stretch', 1.4, (P, t, p, A, d) => {
  const k = io(t, d, 0.4, 0.35), s = wave(t, 0.8);
  P.spine(-0.15 * k, 0, 0.1 * s * k); P.head(-0.25 * k); P.shoulders(0.15 * k);
  P.arms([0.2, 0.55, 0.0], { f: [-0.6, 1, 0], p: [0, 1, 0], e: [1, 0, 0], g: 'open', w: k });
  P.look(1 - k).emote('weary', 0.6 * k).emote('gasp', 0.5 * k);
});

// ------------------------------------------------------------ eating and drinking
G('drink', 1.6, (P, t, p, A, d) => {
  const k = io(t, d, 0.4, 0.4), sip = env(t, 0.35, 0.7, 1.0, 1.25), h = heldAs(A, 'cup');
  const tall = h.top > 0.09, straw = !!h.lip;
  P.spine((straw ? 0.05 : -0.05) * sip); P.head((straw ? 0.12 : tall ? -0.3 : -0.22) * sip + 0.08 * env(t, 0.1, 0.3, 0.35, 0.5));
  const tip = straw ? 0.1 + 0.2 * sip : tall ? 0.6 + 1.05 * sip : 0.4 + 0.7 * sip;   // angle of the cup's axis from upright toward the face
  const up = P.dir('head', tall && !straw ? 0.35 : 0.2, Math.cos(tip), -Math.sin(tip));
  cupAt(P, A, P.F('mouth', 0, -0.01, 0.015), up, P.dir('head', 0.45, 0.8, 0.6), { away: P.dir('head', -0.3, 0, 1), e: tall ? [-0.8, -1, 0.3] : [-0.5, -1, 0.3], w: k });
  P.look(1 - k).emote('weary', 0.4 * sip);
}, R1);
G('toast', 1.4, (P, t, p, A, d) => {
  const k = io(t, d, 0.3, 0.35), s = snap(t, 0.1, 0.5, 0.2, 0.2);
  P.spine(-0.04 * k); P.head(0.1 * env(t, 0.5, 0.65, 0.8, 1.0));
  cupHold(P, A, before(P, -0.18, -0.2 + 0.32 * s, 0.3 + 0.12 * s), { up: dirOf(P, 0, 1, 0.15 * s), e: dirOf(P, -0.7, -1, 0), w: k });
  P.emote('smile', 0.7 * k);
}, R1);
G('eat', 1.4, (P, t, p, A, d) => {
  const k = env(t, 0, 0.35, 0.6, 0.9), chew = env(t, 0.6, 0.7, 1.2, 1.4);
  P.head(0.12 * k + 0.03 * Math.sin(t * 20) * chew);
  if (holding(A, 'food')) {
    // the near edge of the burger meets the mouth
    const h = A.held, up = norm(P.dir('head', 0, 1, -0.35)), fwd = perp(P.dir('head', 0.5, 0, -1), up);
    const at = add(P.F('mouth', 0, -0.005, h.r * 0.85), up, -h.top * 0.4);
    put(P, h, at, up, fwd, { e: [-0.6, -1, 0.3], w: k });
  } else P.touch(1, 'mouth', [0.01, -0.03, 0.08], { f: [-0.5, 0.5, -0.6], p: [-0.5, 0.6, -0.6], g: 'pinch', w: k });
  P.look(1 - 0.6 * k).emote('gasp', 0.5 * env(t, 0.25, 0.4, 0.5, 0.6)).emote('puff', (0.4 + 0.3 * Math.sin(t * 20)) * chew);
}, R1);
G('sniff', 1.3, (P, t, p, A, d) => {
  const k = io(t, d, 0.3, 0.3), s = Math.max(0, Math.sin(t * 22)) * env(t, 0.35, 0.45, 0.9, 1.0);
  P.head(0.15 * k - 0.05 * s); P.shoulders(0.05 * s);
  if (holding(A, 'cup')) cupHold(P, A, P.F('nose', 0, -0.04 - A.held.top, 0.05), { w: k });
  else P.touch(1, 'nose', [0.01, -0.07, 0.07], { ...CUP, w: k });
  P.look(1 - k).emote('disgust', 0.3 * s + 0.2 * k).emote('squint', 0.4 * k);
}, R1);
G('spit', 1.2, (P, t, p, A, d) => {
  const k = io(t, d, 0.2, 0.3), s = snap(t, 0.1, 0.55, 0.5, 0.2) * k;
  P.spine(0.35 * s); P.head(0.2 * s);
  P.look(1 - k).emote('puff', env(t, 0.05, 0.2, 0.3, 0.38)).emote('gasp', env(t, 0.35, 0.42, 0.6, 0.8)).emote('disgust', 0.7 * env(t, 0.5, 0.7, 0.9, 1.2));
}, { mask: 'torso' });
G('cough', 1.3, (P, t, p, A, d) => {
  const k = io(t, d, 0.2, 0.3), c = Math.max(0, Math.sin(t * 16)) * env(t, 0.2, 0.3, 0.95, 1.05);
  P.spine((0.15 + 0.1 * c) * k); P.head((0.2 + 0.1 * c) * k); P.shoulders(0.1 * c);
  P.touch(1, 'mouth', [0.01, -0.01, 0.06], { f: [-0.8, 0.5, 0], p: [0, 0, -1], g: 'loose', w: k });
  P.look(1 - k).emote('pain', 0.6 * k);
}, R1);
G('wipe', 1.3, (P, t, p, A, d) => {
  const k = io(t, d, 0.25, 0.3), u = ss(0.35, 0.9, t);
  P.head(0.1 * k);
  P.touch(1, 'brow', [lerp(-0.05, 0.07, u), 0.01, 0.04], { f: [-1, 0.2, 0], p: [0, -0.3, 1], e: [1, -0.5, 0.3], g: 'loose', w: k });
  P.look(1 - 0.6 * k).emote('weary', 0.6 * k);
}, R1);
G('brush', 1.4, (P, t, p, A, d) => {
  const k = io(t, d, 0.2, 0.25);
  P.head(0.4 * k);
  for (let i = 0; i < 2; i++) { const u = (t * 3.2 + i * 0.5) % 1; P.arm(i, [0.1 + 0.06 * u, -0.05 - 0.3 * u, 0.17 + 0.05 * Math.sin(u * Math.PI)], { f: [-0.8, -0.5, 0], p: [0, 0, -1], e: [1, -0.5, 0], g: 'flat', w: k }); }
  P.look(1 - k);
});
G('lick', 1.4, (P, t, p, A, d) => {
  bowlReady(P, t, p);
  const k = io(t, d, 0.35, 0.3), l = ss(0.45, 0.95, t), on = env(t, 0.4, 0.5, 0.95, 1.05);
  P.spine(0.12 * k); P.head(lerp(0.35, 0.05, l) * k, 0, 0.1 * k);
  const near = P.F('mouth', 0, -0.03 + 0.05 * l, BALL_R + 0.025);
  cradle(P, mix3(BOWL.hand, near, k));
  P.face = null;
  P.look(0).emote('tongue', on).emote('smirk', 0.7 * (1 - on)).emote('squint', 0.4 * on);
}, { clip: null, full: true });

// ------------------------------------------------------------ action
G('knock', 1.3, (P, t, p, A, d) => {
  const k = io(t, d, 0.25, 0.3), c = Math.max(0, Math.sin((t - 0.3) * 24)) * env(t, 0.28, 0.3, 0.95, 1.0);
  if (holding(A, 'club')) {
    // a tap with a small hammer, low and in front
    const a = 0.5 - c * 0.7; P.spine(0.25 * k); P.head(0.3 * k);
    put(P, A.held, before(P, -0.1, -0.42, 0.36), dirOf(P, 0.3, Math.sin(a), Math.cos(a)), dirOf(P, 0, -Math.cos(a), Math.sin(a)), { e: dirOf(P, -1, -0.5, -0.3), w: k });
  } else P.arm(1, [0.15, 0.08, 0.42 + c * 0.08], { f: [0, 0.8, 0.6], p: [-0.3, -0.5, 1], g: 'fist', w: k });
}, R1);
G('pick', 0.9, (P, t, p, A, d) => {
  const k = io(t, d, 0.3, 0.35);
  if (!P.over) { P.keepFeet(); P.shift(0, -0.38 * k * P.k, -0.12 * k); P.turn('hips', 0.4 * k); P.spine(0.6 * k); P.putFeet(0.05 * k); }
  else P.spine(0.5 * k);
  P.head(-0.2 * k);
  P.reachTo(1, [-0.15, P.over ? P.pose.p[1] - 0.2 : 0.15, 0.45], { f: [0, -1, 0.3], p: [-0.5, 0, -1], e: [1, 0, -0.3], g: t > 0.4 ? 'grip' : 'open', w: k });
  P.look(1 - k);
}, R1);
G('hit', 0.8, (P, t, p, A, d) => {
  const k = outCubic(seg(t, 0, 0.1)) * (1 - ss(0.25, d, t));
  sink(P, 0, -0.04 * k, -0.08 * k);
  P.spine(-0.25 * k, 0.3 * k); P.head(-0.35 * k, 0.4 * k, 0.1 * k);
  P.arms([0.35, -0.2, 0.2], { f: [0.5, 0.3, 1], p: [0, 0, 1], g: 'splay', w: k });
  P.look(1 - k).emote('pain', k);
});
G('flinch', 0.9, (P, t, p, A, d) => {
  const k = outCubic(seg(t, 0, 0.1)) * (1 - ss(0.4, d, t));
  sink(P, 0, -0.06 * k);
  P.spine(0.15 * k, -0.25 * k); P.shoulders(0.25 * k, 0.1 * k); P.head(0.2 * k, -0.5 * k);
  P.touch(1, 'brow', [0.08, -0.02, 0.12], { f: [-0.6, 0.8, 0], p: [0, 0, 1], g: 'splay', w: k });
  P.arm(0, [0.2, -0.05, 0.3], { ...STOP, g: 'splay', w: k });
  P.look(1 - k).emote('grimace', k).emote('squint', 0.6 * k);
});
G('recoil', 1.2, (P, t, p, A, d) => {
  const s = snap(t, 0, 0.35, 0.1, 0.25) * (1 - ss(0.75, d, t)), k = c01(s);
  sink(P, 0, -0.03 * k, -0.12 * s);
  P.spine(-0.3 * s, 0.15 * k); P.head(-0.15 * s, 0.2 * k); P.shoulders(0.15 * k);
  P.arms([0.22, -0.05, 0.3], { ...STOP, g: 'splay', w: k });
  P.look(1 - 0.6 * k).emote('disgust', 0.8 * k).emote('surprise', 0.4 * k);
});
G('duck', 1.2, (P, t, p, A, d) => {
  const k = outCubic(seg(t, 0, 0.2)) * (1 - ss(0.75, d, t));
  sink(P, 0, -0.4 * k * P.k, -0.05 * k);
  P.spine(0.6 * k); P.head(0.3 * k); P.shoulders(0.15 * k);
  for (let i = 0; i < 2; i++) P.touch(i, 'top', [0.05, 0.02, -0.02], { f: [-1, 0, 0.2], p: [0, -1, 0], e: [0.6, -0.3, 1], g: 'flat', w: k });
  P.look(1 - k).emote('fear', 0.8 * k);
});
G('slam', 1.1, (P, t, p, A, d) => {
  const k = io(t, d, 0.15, 0.3), up = env(t, 0.05, 0.3, 0.32, 0.42), dn = ss(0.32, 0.42, t) * k;
  const shake = Math.sin(t * 60) * 0.01 * env(t, 0.42, 0.44, 0.5, 0.65);
  P.spine(-0.1 * up + 0.3 * dn); P.head(-0.1 * up - 0.15 * dn); P.shoulders(0.15 * up);
  const y = P.over ? P.pose.p[1] + 0.25 : 0.85 * P.k;
  const hi = P.C(-0.2, 0.3, 0.25), lo = [-0.18, y + shake, 0.45 + P.deep];
  P.reachTo(1, mix3(hi, lo, ss(0.32, 0.42, t)), { f: [0, 0.3 - 0.3 * dn, 1], p: [-1, 0, 0], e: [1, -0.3, -0.3], g: 'fist', w: k });
  P.emote('rage', 0.8 * k);
}, R1);
G('punch', 0.8, (P, t, p, A, d) => {
  const k = io(t, d, 0.1, 0.25), s = snap(t, 0.02, 0.35, 0.5, 0.08) * (1 - ss(0.45, 0.7, t));
  sink(P, 0, -0.04 * k, 0.08 * s);
  P.spine(0.12 * s, 0.6 * s); P.head(0, -0.5 * s);
  P.arm(1, [0.2 - 0.15 * s, -0.05 + 0.1 * s, 0.2 + 0.4 * s], { ...FIST, p: [-0.3, -1, 0], w: k });
  P.arm(0, [0.12, 0.0, 0.28 - 0.1 * s], { ...FIST, f: [0, 1, 0.5], p: [0, 0, -1], w: k });
  P.emote('effort', 0.8 * k);
});
G('slap', 0.9, (P, t, p, A, d) => {
  const k = io(t, d, 0.15, 0.25), u = ss(0.25, 0.42, t), pre = env(t, 0.05, 0.25, 0.27, 0.4);
  P.spine(0.08 * k, -0.4 * pre + 0.5 * u * k); P.head(0, 0.3 * pre - 0.4 * u * k);
  const a = lerp(1.3, -0.7, u);
  P.arm(1, [Math.sin(a) * 0.5, 0.1, Math.cos(a) * 0.45], { f: [Math.sin(a), 0.3, Math.cos(a)], p: [-Math.cos(a), 0, Math.sin(a)], e: [1, -0.3, -0.3], g: 'flat', w: k });
  P.emote('angry', 0.7 * k);
}, R1);
G('swipe', 0.9, (P, t, p, A, d) => {
  const k = io(t, d, 0.15, 0.25), u = ss(0.25, 0.5, t), pre = env(t, 0.05, 0.25, 0.27, 0.45);
  P.spine(0.25 * k, 0.4 * pre - 0.5 * u * k); P.head(-0.1 * k);
  const a = lerp(-0.6, 1.4, u);
  P.arm(1, [Math.sin(a) * 0.5, -0.3, Math.cos(a) * 0.5], { f: [Math.sin(a), -0.2, Math.cos(a)], p: [Math.cos(a), 0, -Math.sin(a)], e: [0.5, 0, -1], g: 'knife', w: k });
  P.emote('angry', 0.6 * k);
}, R1);
G('shove', 0.9, (P, t, p, A, d) => {
  const k = io(t, d, 0.12, 0.3), s = snap(t, 0.03, 0.4, 0.5, 0.1) * (1 - ss(0.55, 0.85, t));
  sink(P, 0, -0.04 * k, 0.12 * s);
  P.spine(0.25 * s); P.head(-0.15 * s);
  P.arms([0.16, -0.08, 0.25 + 0.3 * s], { ...STOP, w: k });
  P.emote('angry', 0.7 * k);
});
G('shake', 1.3, (P, t, p, A, d) => {
  const k = io(t, d, 0.2, 0.25), s = Math.sin(t * 30) * k;
  P.spine(0.15 * k + 0.04 * s); P.shoulders(0.1 * k);
  P.arms([0.16, -0.05, 0.42 + 0.07 * s], { f: [-0.2, 0.3, 1], p: [-1, 0, 0], g: 'grip', w: k });
  P.emote('rage', 0.6 * k);
});
G('swing', 1.2, (P, t, p, A, d) => {
  // two-handed overhead swing
  const k = io(t, d, 0.15, 0.3);
  const a = keys([[0, 1.2], [0.35, 3.6], [0.45, 3.7], [0.62, 1.3], [0.75, 0.9], [1.2, 1.1]], t);
  const lean = keys([[0, 0], [0.4, -0.2], [0.7, 0.45], [1.2, 0]], t);
  sink(P, 0, -0.08 * Math.max(0, lean) * 2, lean * 0.15);
  P.spine(lean); P.head(-lean * 0.6);
  const c = P.C(0, 0, 0.05), r = 0.42 * P.reach;
  const dir = [0, -Math.cos(a), Math.sin(a)], at = [c[0] - 0.05, c[1] + dir[1] * r, c[2] + dir[2] * r];
  barHold(P, A, at, dir, [0, Math.sin(a), Math.cos(a)], { w: k });
  P.look(1 - 0.5 * k).emote('effort', 0.9 * k);
});
G('throw', 1.1, (P, t, p, A, d) => {
  const k = io(t, d, 0.15, 0.3);
  const tw = keys([[0, 0], [0.35, -0.6], [0.55, 0.5], [1.1, 0]], t), ln = keys([[0, 0], [0.35, -0.15], [0.6, 0.3], [1.1, 0]], t);
  sink(P, 0, -0.03 * k, ln * 0.3);
  P.spine(ln, tw); P.head(-ln * 0.5, -tw * 0.8);
  const at = keys([[0, [0.25, -0.3, 0.2]], [0.35, [0.35, 0.3, -0.1]], [0.5, [0.2, 0.25, 0.35]], [0.65, [0.0, -0.15, 0.45]], [1.1, [0.2, -0.4, 0.2]]], t);
  P.arm(1, at, { f: [0, 1 - 2 * ss(0.4, 0.7, t), 0.6], p: [0, -0.5 * ss(0.4, 0.7, t), 1], e: [1, -0.5, -0.2], g: t < 0.5 ? 'grip' : 'open', w: k });
  P.arm(0, [0.2, -0.05 - 0.2 * ss(0.4, 0.6, t), 0.4 - 0.3 * ss(0.4, 0.6, t)], { ...PALM_DOWN, g: 'open', w: k });
  P.emote('effort', 0.7 * k);
});
G('toss', 0.9, (P, t, p, A, d) => {
  const k = io(t, d, 0.15, 0.25), s = snap(t, 0.1, 0.5, 0.4, 0.1);
  P.spine(0.05 * s * k, 0.15 * s * k);
  P.arm(1, [0.18, -0.25 + 0.2 * s, 0.25 + 0.25 * s], { f: [0, 0.3 + 0.5 * s, 1], p: [-0.3, 1, -0.5 * s], g: t < 0.4 ? 'cup' : 'open', w: k });
}, R1);
G('underhand', 1.2, (P, t, p, A, d) => {
  const k = io(t, d, 0.15, 0.3), a = keys([[0, 0], [0.4, -0.9], [0.7, 1.3], [0.85, 1.4], [1.2, 0.3]], t);
  sink(P, 0, -0.08 * k);
  P.spine(0.3 * k, a * 0.3); P.head(-0.25 * k, -a * 0.25);
  const sh = P.at('upperArmR'), L = P.armLen * 0.95;
  P.reachTo(1, [sh[0] - 0.05, sh[1] - Math.cos(a) * L, sh[2] + Math.sin(a) * L], { f: [0, -Math.cos(a), Math.sin(a)], p: [-0.2, Math.sin(a), Math.cos(a)], e: [0.5, 0, -1], g: t < 0.62 ? 'cup' : 'open', w: k });
}, R1);
G('kick', 1.0, (P, t, p, A, d) => {
  const k = io(t, d, 0.15, 0.3), a = keys([[0, 0], [0.25, -0.5], [0.45, 1.4], [0.55, 1.5], [1.0, 0]], t);
  if (!P.over) {
    P.keepFeet(); P.shift(0.06 * k, -0.03 * k, 0); P.putFeet();
    const h = P.at('thighR'), L = P.legLen * lerp(0.75, 0.97, ss(0.3, 0.45, t) * (1 - ss(0.6, 0.8, t)));
    P.foot(1, h[0] + 0.03, Math.max(P.ankle, h[1] - Math.cos(a) * L), h[2] + Math.sin(a) * L, { pitch: 0.6 * k - a * 0.6, w: k, toe: 0 });
  }
  P.spine(-0.15 * a); P.arm(0, [0.45, -0.25, 0.3], { f: [0.5, -0.3, 1], p: [0, -1, 0], g: 'open', w: k }); P.arm(1, [0.5, -0.3, -0.15], { f: [0.8, -0.5, -0.3], p: [0, -1, 0], g: 'open', w: k });
  P.emote('effort', 0.8 * k);
});
G('jump', 1.0, (P, t, p, A, d) => {
  const pre = env(t, 0, 0.2, 0.22, 0.32), u = seg(t, 0.28, 0.72), air = 4 * u * (1 - u), land = env(t, 0.7, 0.8, 0.82, 1.0), k = io(t, d, 0.15, 0.2);
  if (!P.over) {
    P.keepFeet(); P.shift(0, -0.18 * pre - 0.12 * land, 0); P.putFeet();
    P.shift(0, 0.35 * air, 0);
    for (let i = 0; i < 2; i++) { P.rot(i ? 'thighR' : 'thighL', -0.4 * air); P.rot(i ? 'shinR' : 'shinL', 0.7 * air); P.rot(i ? 'footR' : 'footL', 0.5 * air); }
  }
  P.spine(0.3 * pre + 0.2 * land - 0.1 * air);
  P.arms([0.35, -0.3 + 0.6 * air, 0.1 - 0.3 * pre], { f: [0.3, air * 2 - 1, 0.3], g: 'open', w: k });
  P.emote('effort', 0.6 * k);
});
G('stumble', 1.3, (P, t, p, A, d) => {
  const k = io(t, d, 0.15, 0.4), z = keys([[0, 0], [0.4, 0.25], [0.8, 0.15], [1.3, 0]], t), sw = Math.sin(t * 9) * k;
  if (!P.over) {
    P.keepFeet(); P.shift(0.05 * sw, -0.1 * k, z); P.putFeet();
    const st = env(t, 0.15, 0.35, 0.8, 1.15);
    P.foot(0, 0.15, P.ankle + 0.08 * Math.sin(seg(t, 0.1, 0.4) * Math.PI), 0.5 * st, { w: k });
  }
  P.spine(0.5 * k * (1 - ss(0.5, 1.1, t)), 0.2 * sw, 0.15 * sw); P.head(-0.3 * k);
  for (let i = 0; i < 2; i++) { const a = t * 12 + i * 3; P.arm(i, [0.45, -0.05 + Math.sin(a) * 0.2, 0.25 + Math.cos(a) * 0.15], { f: [0.8, 0.3, 0.5], p: [0, -1, 0], g: 'splay', w: k }); }
  P.look(1 - k).emote('surprise', 0.8 * k);
});
G('spin', 1.2, (P, t, p, A, d) => {
  const k = io(t, d, 0.15, 0.25), u = ss(0.1, 0.85, t), fin = env(t, 0.75, 0.9, 1.0, 1.2);
  sink(P, 0, -0.05 * env(t, 0, 0.1, 0.12, 0.25) - 0.06 * fin);
  P.spine(-0.1 * k, P.over ? Math.sin(u * Math.PI * 2) * 0.6 : 0); P.head(-0.15 * k);
  P.arms([0.6, 0.1 + 0.25 * fin, 0.05], { f: [1, 0.2 + fin, 0], p: [0, -0.5, 1], g: 'open', w: k });
  if (!P.over) P.turn('hips', 0, u * Math.PI * 2, 0);
  P.look(1 - k).emote('smirk', k).emote('grin', 0.5 * k);
});
once('getup', 0, { clip: 'getup', dur: 0, hold: true, mask: 'torso' });
once('bowl', BOWL.sec, { fn: bowl, clip: null, full: true, mask: 'arms' });
