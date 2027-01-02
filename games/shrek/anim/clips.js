// What each clip in engine/vocab.js looks like on a biped.
// src: motion from assets/anim/clips.bin (a list picks by seed or turn; an 'F' twin serves feminine bodies).
// fn(p, u, t, c): authored motion, see poser.js. u runs 0..1 through the clip, t in seconds.
//   keep: layer over whatever the body is doing.  over: as a stance, ride on top of walking.
//   t: [from, to] trims the source.  hit: contact time in the source.  raw: no automatic fade.
import { K, sm, env, bump, mix, clamp } from './poser.js';
import { akimbo, REST } from './acting.js';

const S = Math.sin, C = Math.cos, TAU = Math.PI * 2, PI = Math.PI;
// hand shapes
const FIST = { g: 1 }, OPEN = { g: 0.05 };
const o = (f, n, g = 0.2, x) => ({ f, n, g, ...x });
const palmUp = (g = 0.15, x) => o([0.1, 0.1, 1], [0, 1, 0], g, x);
const palmDown = (g = 0.15, x) => o([0, 0, 1], [0, -1, 0], g, x);
const palmIn = (g = 0.3, x) => o([0, 0, 1], [-1, 0, 0], g, x);
const palmFwd = (g = 0.05, x) => o([0, 1, 0.1], [0, 0, 1], g, x);
const wield = (b, k, x) => ({ b, k, g: 0.9, ...x });
const toFace = (g = 0.2, x) => o([-0.3, 1, 0], [0, 0, -1], g, x);

const hang = (p, s, sw = 0) => p.arm(s, 0.12 + p.g * 0.25, -0.93, 0.05 + sw, { g: 0.3 });
const hips = akimbo;
const guard = (p, k = 0) => { p.mid('L', 0.55, -0.12 + k, 0.55, o([-0.2, 0.6, 1], [-1, 0, 0], 1)); p.mid('R', 0.6, -0.2 - k, 0.35, o([-0.2, 0.7, 1], [-1, 0, 0], 1)); };
const ready = (p, k = 0) => { p.move(0, -0.1 + k * 0.02, 0).turn(0.1, -0.35).spine(0.15, 0.2).look(-0.15, 0.15); p.foot('L', 0.15, 0, 0.25); p.foot('R', 0.2, 0, -0.25, { y: 0.6 }); };
const crouch = (p, k, fwd = 0) => { p.move(0, -0.4 * k, -0.12 * k + fwd).spine(0.6 * k).look(-0.4 * k); };
const plant = (p, wide = 0.05) => p.stand(wide + p.g * 0.1);
// Bending in a long gown: from the waist, knees together.
const stoop = (p, k) => { p.move(0, -0.16 * k, -0.15 * k).turn(0.45 * k).spine(0.6 * k).look(-0.3 * k); p.foot('L', 0.03, 0, 0.05); p.foot('R', 0.03, 0, -0.08); };

// Lying on the back, head toward -Z.
function lie(p, c, k = 1) {
  const S_ = p.S, y = c.seat + S_.rest, drop = clamp((S_.rest - S_.ankle) / S_.leg, 0, 0.4);
  p.hipAt(0, 0, 0.1, y); p.orient(-PI / 2 * k + 0.02); p.still(1); p.look(0.15 + drop * 0.6);
  // Heels and arms settle toward the floor on deep bodies.
  p.both(s => { p.leg(s, 0.08, -0.97 + drop * 0.3, 0.02 - drop * 0.7, { p: 0.5, y: 0.3 }); p.arm(s, 0.25 + p.g * 0.2, -0.9, -0.05 - drop * 0.5, { g: 0.3 }); });
}
function lieFront(p, c) {
  const S_ = p.S; p.hipAt(0, 0, -0.1, c.seat + S_.front * (S_.shape ? 0.85 : 1)); p.orient(PI / 2); p.still(1); p.look(-0.3, 1.1);
  p.both((s, d) => { p.leg(s, 0.12, -0.97, 0, { p: 1 }); p.arm(s, 0.6, 0.2 * d + 0.2, -0.05, { g: 0.3, e: [1, -0.5, 0] }); });
}
function sitGround(p, c, lean = -0.15) {
  p.hipAt(p.S.shape ? clamp(p.S.seatDrop / p.S.leg, 0.12, 0.32) : 0.13, 0, 0, c.seat); p.orient(lean); p.still(0.8); p.spine(0.25); p.look(-0.1);
  p.both(s => p.foot(s, 0.12, c.seat / p.S.leg, 0.62, { e: [0.4, 1, 0.3], p: -0.2 }));
}
// 0 standing, 0.5 sitting on the floor, 1 lying on the back.
function recline(p, c, k) {
  const a = sm(0, 0.5, k), b = sm(0.5, 1, k), S_ = p.S, low = c.seat + S_.rest;
  const y = mix(S_.J[0].y + c.seat, low, a);
  p.hipAt(0, 0, mix(0, 0.1, a), y); p.orient(mix(mix(0, -0.2, a), -PI / 2 + 0.02, b)); p.still(1).spine(0.35 * a * (1 - b) + 0.2 * bump(k, 0, 0.5)).look(mix(-0.1, 0.15, b));
  p.both(s => {
    p.floor(s, mix(0.05, 0.1, a), mix(0, mix(0.65, 1.05, b), a), { e: [0.3, 1, 0.4], p: -0.9 * b - 0.2 * a, y: 0.3 });
    p.arm(s, 0.25 + p.g * 0.2, -0.9, mix(mix(0.05, -0.35, a), -0.05, b), { g: 0.3 });
  });
}
function kneel(p, c) {
  const k = p.S.thigh / p.S.leg + 0.1 + p.g * 0.08;
  p.hipAt(k, 0, 0); p.orient(0.05); p.spine(0.1);
  p.foot('L', 0.08, 0, 0.42, { e: [0.2, 0.6, 1] }); p.foot('R', 0.05, 0.06 + p.g * 0.06, -0.5, { e: [0, -1, 0.6], p: 1.1 });
}
function seated(p, c, h = c.seatH) { p.hipAt(0.1, 0, 0, h); p.orient(0); }
function air(p, t, k = 1) { p.both((s, d) => { p.leg(s, 0.1, -0.85 + 0.08 * S(t * 3 + d) * k, 0.12 * d + 0.05, { p: 0.7 }); p.arm(s, 0.6, -0.5 + 0.1 * S(t * 3 + d), 0.1, { g: 0.2 }); }); }
function flail(p, t, k = 1) { p.both((s, d) => { p.arm(s, 0.6 + 0.2 * S(t * 13 + d), 0.2 + 0.4 * S(t * 11 + d * 2) * k, 0.3 + 0.3 * C(t * 12 + d), { g: 0.1 }); p.leg(s, 0.15, -0.75 + 0.15 * S(t * 12 + d * 2), 0.25 * C(t * 12 + d * 2)); }); }
function cheerArms(p, t, k = 1) { p.both((s, d) => p.arm(s, 0.45, 0.8 + 0.1 * S(t * 10 + d), 0.1, { g: 1, e: [1, -0.3, 0], w: k })); }
function carryArms(p) { p.both(s => p.mid(s, 0.95, -0.55, 0.42, palmIn(0.4, { e: [0.5, -1, -0.3] }))); }
function upArms(p, k = 0) { p.both(s => p.arm(s, 0.15, 0.88 + k, 0.15, o([0, 0.2, 1], [0, 1, 0], 0.5, { e: [1, 0, 0] }))); }
function roar(p, k, t) {
  p.spine(0.5 * k).look(-0.5 * k + 0.03 * S(t * 40) * k, 0.05 * S(t * 31) * k).shrug(0.2 * k);
  p.both(s => p.arm(s, 0.7, -0.55 + 0.03 * S(t * 37), -0.3, o([0.3, -0.5, 0.8], [-0.3, -0.3, 1], 0.45, { e: [1, 0.3, -0.6], w: k })));
}
function shootPose(p, c, draw, kick = 0) {
  if (c.grip === 'gun') { p.spine(-0.1 * kick, -0.3).look(0.1, 0.3); p.mid('R', 0.6, -0.15, 0.25 - 0.1 * kick, wield([0, 0.1 * kick, 1], [0, -1, 0], { level: true })); p.mid('L', -0.2, -0.15, 0.65 - 0.1 * kick, palmUp(0.6)); return; }
  p.turn(0, -1.1).look(0, 1.1); p.stand(0.2);
  p.arm('L', 0.95, 0.05, 0.25, wield([0, 1, 0], [0, 0, 1], { level: true }));
  p.arm('R', -0.2 - 0.5 * (1 - draw) + 0.2 * kick, 0.05, 0.35, { g: 0.7 * draw, e: [1, 0.2, -0.3] });
}
// A heavyweight's blow. side: the striking hand. kind: 'cross' | 'hook' | 'upper' | 'hammer'.
function blow(p, u, h, s, kind) {
  const d = s === 'R' ? 1 : -1, other = s === 'R' ? 'L' : 'R', k = K(u, 0, 0, h * 0.55, -1, h, 1, Math.min(0.9, h + 0.25), 0.85, 1, 0.2);
  const big = kind === 'hammer' ? 1.4 : 1, tw = k * (k < 0 ? 0.35 : 0.25) * big * d, f = Math.max(0, k);
  p.move(0, -0.1 - 0.04 * f, 0.22 * f * big - 0.06 * Math.max(0, -k)).turn(0.06 + 0.06 * f, tw * 0.8).spine(0.08 + 0.1 * f * big - 0.1 * Math.max(0, -k), tw).look(-0.12 - 0.1 * f, -tw * 1.5);
  p.foot('L', 0.15, 0, 0.25); p.foot('R', 0.2, 0, -0.25, { y: 0.6 });
  const A = { cross: [[0.35, -0.35, 0.5], [0.4, -0.3, 0.1], [-0.3, -0.05, 1.05]], hook: [[0.35, -0.35, 0.5], [0.8, -0.15, 0.1], [-0.4, -0.05, 0.95]],
    upper: [[0.35, -0.35, 0.5], [0.3, -0.8, 0.35], [-0.25, 0.25, 0.95]], hammer: [[0.35, -0.3, 0.5], [0.7, 0.5, -0.3], [-0.35, -0.1, 1.05]] }[kind];
  const q = k < 0 ? A[0].map((v, i) => mix(v, A[1][i], -k)) : A[1].map((v, i) => mix(v, A[2][i], k));
  if (u > h) for (let i = 0; i < 3; i++) q[i] = mix(A[0][i], A[2][i], k);
  if (kind === 'hook' || kind === 'hammer') q[2] += 0.25 * bump(k, 0, 1);
  p.out(s, q[0], q[1], q[2], o([-0.2, kind === 'upper' ? 0.8 : 0.1, 1], kind === 'upper' ? [-0.5, 0.5, -0.7] : [-0.4, -1, 0], 1, { e: kind === 'cross' || kind === 'upper' ? [0.6, -1, -0.2] : [1, 0.2, -0.3] }));
  p.out(other, 0.35 + 0.15 * f, -0.45, 0.5 - 0.4 * f, o([-0.3, 0.2, 1], [-1, -0.3, 0], 1, { e: [1, -0.4, -0.5] }));
  p.emote(k > 0.5 ? 'shout' : 'angry', 0.8, k > 0.5 ? 0.5 * (big - 0.5) : 0);
}
const strike = (u, h) => K(u, 0, 0, h * 0.6, -1, h, 1, Math.min(0.95, h + 0.2), 0.9, 1, 0);   // wind up, strike, recover

export const DEFS = {
  // ------------------------------------------------------------ moving
  idle: { gait: true }, walk: { gait: true, pace: 1.5 }, run: { gait: true, pace: 4 },
  sneak: { gait: 'stroll', pace: 1, keep: true, fn: (p, u, t, c) => { const a = c.phase * TAU; p.dip(0.22, -0.05).spine(0.45, 0.1 * S(a)).look(-0.4).shrug(0.15); p.both((s, d) => p.arm(s, 0.3, -0.45 + 0.06 * S(a) * d, 0.5, o([0, -0.6, 0.8], [0, -0.5, -0.8], 0.35))); } },
  strut: { gait: 'strut', pace: 1.3, keep: true, fn: (p, u, t, c) => { p.spine(-0.12, 0.12 * S(c.phase * TAU)).look(-0.12); } },
  stomp: { gait: 'swagger', pace: 1.3, keep: true, fn: (p, u, t, c) => { const a = c.phase * TAU; p.move(0, -0.06 - 0.04 * Math.abs(S(a))).turn(0, 0, 0.08 * S(a)).spine(0.15, 0.2 * S(a), -0.1 * S(a)); p.both((s, d) => p.arm(s, 0.5, -0.75, 0.35 * S(a) * -d, { g: 1, e: [1, 0, -0.5] })); p.emote('angry', 0.7); } },
  tiptoe: { gait: 'walk', pace: 0.9, keep: true, fn: (p, u, t, c) => { const a = c.phase * TAU; p.spine(0.2).shrug(0.2); p.both((s, d) => { p.arm(s, 0.25, -0.25 + 0.08 * S(a) * d, 0.5, o([0, -1, 0.4], [0, 0, -1], 0.3)); p.foot(s, 0, 0.08 + 0.3 * Math.max(0, -C(a) * d), 0.25 * S(a) * d, { p: 0.8 }); }); } },
  march: { gait: 'formal', pace: 1.2, keep: true, fn: (p, u, t, c) => { const a = c.phase * TAU; p.still(0.7).spine(-0.08).look(-0.1); p.both((s, d) => { p.foot(s, 0, 0.35 * Math.max(0, -C(a) * d), 0.3 * S(a) * d, { p: 0.3 }); p.arm(s, 0.1, -0.75 + 0.2 * Math.max(0, -S(a) * d), -0.5 * S(a) * d, { g: 1 }); }); } },
  carry_walk: { gait: true, pace: 1.2, keep: true, fn: p => { p.spine(-0.12); carryArms(p); } },
  balance: { gait: 'stroll', pace: 0.8, keep: true, fn: (p, u, t) => { const w = S(t * 2.3) * 0.6 + S(t * 3.7) * 0.4; p.turn(0, 0, w * 0.08).spine(0.1, 0, -w * 0.15).look(0.25); p.both((s, d) => p.arm(s, 0.95, 0.25 * w * d, 0.05, palmDown(0.1))); p.emote('worried', 0.6); } },
  hoisted: { nolook: true, air: true, fn: (p, u, t) => { p.hipAt(0.2, 0, 0); p.orient(-1.45, 0, 0.1 * S(t * 8)); p.still(1).spine(-0.2).look(0.3); flail(p, t); p.emote('fear', 1, 0.6); } },
  // Slung over a shoulder: hips on the origin, legs down the carrier's back, propped up in front to complain.
  carried: { nolook: true, air: true, fn: (p, u, t, c) => {
    const k = S(t * 5), w = S(t * 1.3);
    p.hipAt(-0.1, -0.08, -0.08, p.S.front * 0.6); p.orient(1.3, -0.3); p.still(1).spine(0.6, 0, 0.12); p.P.add(3, -0.8, -0.1, 0.1); p.look(-0.85, 0.3 + 0.2 * w);
    p.both((s, d) => p.leg(s, 0.03, -0.55, 0.75 + 0.06 * k * d, { p: 0.7, e: [0, -0.6, 1] }));
    p.at('L', 0.12, -0.62, 0.6, o([-0.3, -0.8, 0.3], [0, 0, -1], 0.4, { e: [0.3, -1, 0.2] }));
    p.at('R', 0.36 + 0.05 * w, -0.5 + 0.06 * S(t * 3), 0.7, o([0.2, -0.3, 1], [0, 1, 0], 0.3, { e: [0.5, -1, 0] }));
  } },
  fall: { src: c => (c.nimble ? 'airNinja' : 'air'), air: true },
  fly: { air: true, nolook: true, fn: (p, u, t) => { p.orient(1.25); p.still(1).spine(-0.3).look(-0.9); p.arm('R', 0.1, 0.98, 0.2, FIST); p.arm('L', 0.3, -0.9, -0.1, FIST); p.both((s, d) => p.leg(s, 0.08, -0.95, -0.05 + 0.06 * S(t * 5 + d), { p: 1 })); } },
  // Borne up by magic: back arched, head tipped back, arms drifting open, toes hanging.
  hover: { air: true, nolook: true, fn: (p, u, t) => {
    const w = S(t * 1.6); p.move(0, 0.05 * w).turn(-0.12, 0, 0.05 * S(t * 1.1)); p.still(0.8).spine(-0.28 + 0.05 * w).look(-0.35 + 0.06 * w, 0.1 * S(t * 0.9));
    p.both((s, d) => { p.arm(s, 0.85, -0.15 + 0.12 * S(t * 1.6 + d), -0.15 + 0.08 * C(t * 1.3 + d), palmUp(0.15, { e: [0.3, -1, -0.5] })); p.leg(s, 0.06, -0.95 + 0.04 * d, 0.06 * d + 0.04 * S(t * 1.4 + d), { p: 0.9 }); });
  } },
  swim: { src: c => (c.moving ? 'swim' : 'tread'), air: true, nolook: true },
  hang: { air: true, fn: (p, u, t) => { p.turn(0.05 * S(t * 2), 0, 0.04 * S(t * 1.3)); p.look(-0.2); p.both((s, d) => { p.arm(s, 0.1, 0.97, 0.1, o([0, 1, 0], [0, 0, 1], 1, { e: [1, 0, 0] })); p.leg(s, 0.05, -0.95, 0.05 + 0.1 * S(t * 2 + d), { p: 0.8 }); }); } },
  dangle: { air: true, fn: (p, u, t) => { p.turn(0.1 * S(t * 3), 0, 0.1 * S(t * 2.2)).shrug(0.3); flail(p, t * 0.6, 0.7); p.emote('fear', 0.7); } },
  swing: { air: true, nolook: true, fn: (p, u) => { const a = S(u * TAU); p.orient(-0.5 * a); p.spine(0.2 * -a); p.both(s => { p.arm(s, -0.25, 0.95, 0.15, { g: 1, e: [1, 0, 0] }); p.leg(s, 0.05, -0.8, 0.2 + 0.35 * a, { p: 0.6 }); }); } },
  climb: { air: true, nolook: true, fn: (p, u) => { const a = u * TAU; p.spine(0.1).look(-0.4); p.both((s, d) => { const k = S(a) * d; p.arm(s, 0.15, 0.55 + 0.35 * k, 0.45, o([0, 1, 0], [0, 0, 1], 0.8, { e: [0.8, -1, 0] })); p.leg(s, 0.15, -0.7 + 0.22 * k, 0.3, { e: [0.4, 0.3, 1], p: 0 }); }); } },
  slide: { src: 'slide', nolook: true },
  ride: { seat: true, fn: (p, u, t, c) => { seated(p, c, c.mounted ? 0 : c.seatH); p.spine(0.15 + 0.03 * S(t * 4)); p.both(s => { if (c.broad) p.leg(s, 0.6, -0.2, 0.6, { e: [1, 0.8, 0.3], p: 0.2 }); else p.leg(s, 0.45, -0.7, 0.25, { e: [1, 0.3, 0.6], p: 0 }); p.mid(s, 0.5, -0.6, 0.5, palmIn(1)); }); } },

  jump: { src: c => (c.nimble ? 'jumpNinja' : 'jump'), air: true },
  land: { src: 'land', t: [0, 0.5] }, land_hard: { src: 'landNinja' },
  leap: { air: true, nolook: true, src: 'airNinja', fn: (p, u, t, c) => { if (c.nimble) p.turn(TAU * sm(0.1, 0.85, u)); else { p.turn(0.3 * bump(u, 0, 1)); p.leg('L', 0.1, -0.6, 0.6); p.leg('R', 0.1, -0.8, -0.5, { p: 0.8 }); } } },
  hop: { air: true, fn: (p, u) => { const k = bump(u, 0.15, 0.85), d = bump(u, 0, 0.3) + bump(u, 0.8, 1); p.move(0, 0.35 * k - 0.15 * d).spine(0.2 * d); p.both(s => { p.foot(s, 0.05, 0.45 * k, -0.05 * k, { p: 0.6 * k }); p.arm(s, 0.3 + 0.3 * k, -0.9 + 0.6 * k, 0.1); }); } },
  skid: { src: 'skid', t: [0.1, 1.1] },
  trip: { nolook: true, fn: (p, u, t) => { const k = K(u, 0, 0, 0.35, 1, 0.6, 1, 1, 0); p.move(0, -0.45 * k, 0.2 * k).turn(1.0 * k).look(-0.6 * k); p.foot('L', 0.1, 0, 0.4 * k); p.foot('R', 0.1, 0.3 * k, -0.5 * k, { p: 0.8 }); p.both((s, d) => p.arm(s, 0.5, -0.2 + 0.5 * S(t * 14 + d * 2), 0.6, { g: 0, w: k })); p.emote('shock'); } },
  tumble: { nolook: true, raw: true, fn: (p, u) => { const k = env(u, 0.15, 0.2); p.move(0, -0.5 * k); p.turn(TAU * sm(0.1, 0.9, u)); p.spine(0.8 * k).look(0.5 * k); p.both(s => { p.leg(s, 0.1, mix(-0.97, -0.4, k), 0.3 * k); p.arm(s, 0.1, -0.6, 0.5, { g: 0.8, w: k }); }); } },

  // ------------------------------------------------------------ standing and sitting
  talk: { src: ['say', 'say2'], over: true, talk: true }, talk_big: { src: ['sayExcited', 'sayExcited2', 'host'], over: true, talk: true },
  listen: { src: 'listen', talk: true },
  arms_crossed: { src: c => (c.g > 0.5 ? null : 'fold'), over: true, talk: 'still', fn: (p, u, t, c) => {
    if (c.src) return; p.spine(-0.06).look(-0.05);
    p.mid('L', -0.55, -0.3, 0.2, o([-1, 0.15, -0.3], [0, 0, -1], 0.5, { e: [0.8, -1, 0.4] })); p.mid('R', -0.55, -0.4, 0.12, o([-1, 0.1, -0.3], [0, 0.3, -1], 0.5, { e: [0.8, -1, 0.4] }));
  } },
  hands_hips: { over: true, talk: 'still', fn: p => { p.spine(-0.08).look(-0.08); hips(p, 'L'); hips(p, 'R'); } },
  sit: { src: c => (c.who === 'shrek' || c.who === 'wolf' ? 'lounge' : 'sit'), seat: true, talk: 'sitSay' },
  sit_table: { src: 'table', seat: true, talk: 'tableSay' },
  sit_ground: { seat: 0, talk: 'still', fn: (p, u, t, c) => { sitGround(p, c); p.both(s => p.at(s, 0.3, 0.55 + c.seat / p.S.leg, 0.42, palmDown(0.3))); } },
  sit_edge: { seat: 0, talk: 'still', fn: (p, u, t, c) => { seated(p, c, c.seat); p.spine(0.15); p.both((s, d) => { p.leg(s, 0.08, -0.5, 0.5 + 0.15 * S(t * 2.5 + d * 1.5), { e: [0.1, 1, 0.5], p: 0.3 }); p.hip(s, 1.5, -0.08, 0.05, palmDown(0.1)); }); } },
  lie: { lie: true, talk: 'still', fn: (p, u, t, c) => { lie(p, c); p.spine(0.02 * S(t * 1.5)); } },
  lie_front: { lie: true, nolook: true, fn: (p, u, t, c) => lieFront(p, c) },
  sleep: { lie: true, nolook: true, fn: (p, u, t, c) => { lie(p, c); p.spine(-0.04 * S(t * 1.6)).look(0.1, 0.3); p.mid('L', 0.3, -0.6, 0.05, o([-1, -0.3, 0], [0, 0, -1], 0.3)); p.emote('sleep', 1, 0.15 + 0.15 * S(t * 1.6)); } },
  knocked_out: { src: 'knock', t: [0.8, 0.83], lie: true, nolook: true, fn: p => p.emote('sleep') },
  kneel: { talk: 'still', fn: (p, u, t, c) => { kneel(p, c); p.at('L', 0.25, 0.62, 0.45, palmDown(0.3)); hang(p, 'R', 0.1); } },
  cower: { nolook: true, fn: (p, u, t) => { const j = 0.01 * S(t * 40); crouch(p, 1.1); p.move(j).spine(0.3).look(0.3).shrug(0.3); plant(p, 0.1); p.both(s => p.head(s, 0.7, 0.7, 0.5, o([-0.5, 0.6, -0.5], [-0.5, -0.5, -0.5], 0.4, { e: [0.5, -1, 0.5] }))); p.emote('fear'); } },
  cheer: { src: c => (c.fem ? 'cheerF' : c.heavy || c.seed < 0.6 ? null : 'cheer2'), fn: (p, u, t, c) => {
    p.emote('grin', 1, 0.35);
    if (c.src) return;
    const a = t * 9, k = S(a), both = c.seed < 0.35 || c.who === 'shrek';
    p.dip(0.06 + 0.05 * k).spine(-0.12, 0.12 * S(a / 2)).look(-0.18);
    if (both) p.both((s, d) => p.arm(s, 0.5 + 0.05 * k, 0.72 + 0.14 * S(a + d * 0.6), 0.15, { g: 1, e: [1, -0.5, 0] }));
    else { p.arm('R', 0.4, 0.7 + 0.2 * k, 0.2, { g: 1, e: [1, -0.5, 0] }); p.arm('L', 0.3, -0.45 - 0.1 * k, 0.45, { g: 1 }); }
  } },
  dance: { src: ['danceA', 'danceD'], nolook: true, fn: p => p.emote('grin', 0.8) },
  dance2: { src: c => (c.fem ? 'danceBF' : 'danceB'), nolook: true, fn: p => p.emote('smirk', 0.8) },
  dance3: { src: ['danceU', 'danceC'], nolook: true, fn: p => p.emote('grin', 0.8) },
  clap: { src: c => (c.g > 0.4 || c.heavy ? null : 'clap'), over: true, fn: (p, u, t, c) => {
    p.emote('smile'); if (c.src) return;
    const k = Math.abs(S(t * 9)); p.spine(0.03 * k);
    p.both((s, d) => p.mid(s, (0.04 + 0.3 * k) * p.S.arm / p.S.wide, -0.25 + 0.04 * d, 0.18 + 0.25 * (1 - p.deep), o([-0.2, 0.5, 1], [-1, 0, 0], 0.1, { e: [1, -1, 0] })));
  } },
  cry: { nolook: true, over: true, fn: (p, u, t) => { const s = Math.max(0, S(t * 7)) * (0.5 + 0.5 * S(t * 1.7)); p.spine(0.3 + 0.05 * s).look(0.35).shrug(0.15 + 0.15 * s); p.both(k => p.head(k, 0.4 + 0.25 * p.deep, -0.1 - 0.35 * p.deep, 1.15, toFace(0.3, { e: [0.3 + 0.4 * p.deep, -1, 0.2] }))); p.emote('cry'); } },
  // Rocking between head thrown back and doubled over, shaking with each breath.
  laugh_loop: { over: true, nolook: true, fn: (p, u, t, c) => {
    const ph = t * (1.5 + c.seed * 0.6) + c.seed * 9, r = S(ph), fwd = sm(-0.2, 0.9, r), b = S(t * 26), amp = 0.6 + 0.4 * S(t * 3.1 + c.seed * 5);
    const jeer = c.who === 'farquaad' || c.seed > 0.7;
    p.move(0, -0.04 - 0.06 * fwd + 0.012 * b * amp, -0.06 * fwd).spine(mix(-0.28, 0.42, fwd) + 0.05 * b * amp, 0.08 * S(ph * 0.5), 0.06 * S(ph * 0.7)).look(mix(-0.35, -0.3, fwd) + 0.06 * b * amp, 0.12 * S(ph * 0.5)).shrug(0.1 + 0.1 * b * amp);
    plant(p, 0.08);
    const belly = s => p.trunk(s, 0.4, 0.55, 0.06, o([-1, -0.1, 0.1], [0, 0, -1], 0.3, { e: [1, -0.4, -0.3] }));
    if (jeer) {
      belly('L');
      const k = sm(-0.6, 0.3, S(ph * 0.6 + 1));
      p.trunk('R', 0.45, 0.5, 0.06, o([-1, -0.1, 0.1], [0, 0, -1], 0.3, { e: [1, -0.4, -0.3] }));
      if (k > 0.01) p.out('R', 0.05, -0.05 + 0.06 * b, 0.95, o([0, 0, 1], [-0.5, -1, 0], 1, { i: 0, w: k }));
    } else if (c.seed > 0.35) {
      belly('L');
      const slap = Math.abs(S(t * 7)); p.hip('R', 0.9, -0.35 + 0.25 * slap, 0.25, palmDown(0.2, { e: [1, 0.2, -0.3] }));
    } else p.both(belly);
    p.emote('laugh', 1, 0.45 + 0.35 * b * amp);
  } },
  plead: { over: true, talk: 'still', fn: (p, u, t) => { p.spine(0.15).look(-0.2, 0, 0.1).shrug(0.15); p.both(s => p.mid(s, 0.12, -0.15 - 0.2 * p.deep + 0.06 * S(t * 8), 0.4 - 0.2 * p.deep, o([0, 1, 0.3], [-1, 0, 0], 0.3))); p.emote('worried'); } },
  struggle: { nolook: true, fn: (p, u, t) => { p.turn(0, 0.3 * S(t * 9), 0.1 * S(t * 7)).spine(0.1, -0.4 * S(t * 9)); flail(p, t); p.emote('effort'); } },
  held_back: { fn: (p, u, t) => { const k = S(t * 6); p.move(0, -0.12, 0.1 + 0.05 * k).spine(0.4, 0.3 * k).look(-0.35); p.foot('L', 0.1, 0, 0.35); p.foot('R', 0.1, 0, -0.3); p.both((s, d) => p.arm(s, 0.35, -0.5, -0.45 + 0.1 * k * d, { g: 1, e: [0.5, 0, -1] })); p.emote('angry'); } },
  push: { src: 'push', nolook: true, fn: p => p.emote('effort') },
  pull: { nolook: true, fn: (p, u, t) => { const k = S(t * 4) * 0.5 + 0.5; p.move(0, -0.2, -0.2 - 0.1 * k).turn(-0.3).spine(-0.1).look(0.3); p.foot('L', 0.1, 0, 0.4, { p: -0.3 }); p.foot('R', 0.1, 0, -0.1); p.mid('L', 0.1, -0.4, 0.75 - 0.15 * k, palmIn(1)); p.mid('R', 0.1, -0.45, 0.5 - 0.15 * k, palmIn(1)); p.emote('effort'); } },
  tug: { nolook: true, fn: (p, u) => { const k = S(u * TAU); p.move(0, -0.22, -0.15 - 0.12 * k).turn(-0.25 - 0.1 * k, 0.2 * k).look(0.25); p.foot('L', 0.12, 0, 0.4, { p: -0.3 }); p.foot('R', 0.12, 0, -0.15); p.both(s => p.mid(s, 0.3, -0.35, 0.7 - 0.2 * k, palmIn(1))); p.emote('effort'); } },
  carry: { over: true, talk: 'still', fn: p => { p.spine(-0.12); carryArms(p); } },
  hold_up: { over: true, fn: (p, u, t) => { p.spine(-0.1).look(-0.15); upArms(p, 0.03 * S(t * 5)); p.emote('effort', 0.6); } },
  cook: { src: 'bench', nolook: true },
  stir: { nolook: true, fn: (p, u) => { const a = u * TAU * 2; p.spine(0.2, 0.1 * S(a)).look(0.35); p.mid('R', 0.2 + 0.5 * C(a), -0.5, 0.45 + 0.15 * S(a), wield([0, -1, 0.3], [0, 0, 1])); p.mid('L', 0.9, -0.6, 0.35, palmDown(0.4)); } },
  dig: { nolook: true, fn: (p, u) => { const k = K(u, 0, 0, 0.35, 1, 0.55, 0.6, 0.75, -0.5, 1, 0); p.move(0, -0.15 - 0.1 * k).spine(0.3 + 0.4 * k, -0.5 * Math.min(0, k) * -1).look(0.2); p.foot('L', 0.15, 0, 0.2); p.foot('R', 0.15, 0, -0.2); p.mid('L', 0.1, -0.6 - 0.4 * k, 0.6, palmIn(1)); p.mid('R', 0.4, -0.5 - 0.2 * k, 0.2, palmIn(1)); p.emote('effort', 0.5); } },
  hammer: { nolook: true, fn: (p, u) => { const k2 = K((u * 2) % 1, 0, 0, 0.65, 1, 0.8, 0, 1, 0); p.spine(0.25 - 0.1 * k2).look(0.35); p.mid('R', 0.4, -0.55 + 0.6 * k2, 0.55 - 0.2 * k2, wield([0, k2 * 1.2, 1 - k2], [0, -1 + k2, k2])); p.mid('L', 0.5, -0.6, 0.45, palmDown(0.4)); } },
  scrub: { nolook: true, fn: (p, u) => { const a = u * TAU * 3; p.move(0, -0.45).spine(0.7).look(-0.2); p.foot('L', 0.1, 0, 0.3); p.foot('R', 0.1, 0.05, -0.4, { p: 1, e: [0, -1, 0.5] }); p.at('R', 0.1 + 0.15 * C(a), 0.08, 0.75 + 0.12 * S(a), palmDown(0.5)); p.at('L', 0.3, 0.08, 0.6, palmDown(0.1)); } },
  conduct: { over: true, fn: (p, u) => { const a = u * TAU; p.spine(-0.05, 0.1 * S(a)).look(-0.1 + 0.08 * S(a * 2)); p.both((s, d) => p.arm(s, 0.3 + 0.25 * C(a * 2), 0.05 + 0.3 * S(a * 2 + d * 0.5), 0.65, o([0, 0.3, 1], [0, -1, 0.2], 0.3))); p.emote('determined', 0.6); } },
  play_music: { over: true, fn: (p, u, t, c) => {
    const a = u * TAU;
    if (c.held === 'pipe') { p.spine(-0.05, 0.1 * S(a)).look(0.05, 0, 0.1 * S(a)); p.lips('R', 0.1, -0.5, 1.6, palmIn(0.6)); p.lips('L', 0.1, -0.3, 1.0, palmIn(0.6)); }
    else { const k = S(a * 2); p.spine(-0.05, 0.15 * S(a), 0.06 * S(a)).look(0.1 * k); p.both(s => p.mid(s, 0.9 + 0.5 * k, -0.4, 0.4, palmIn(0.6, { e: [1, -0.5, 0] }))); p.emote('grin', 0.7); }
  } },
  sing: { over: true, talk: 'still', fn: (p, u, t) => { const a = u * TAU; p.spine(-0.12, 0.1 * S(a), 0.06 * S(a)).look(-0.2, 0, 0.1 * S(a)); p.mid('R', -0.1, -0.25, 0.08, o([-1, 0.4, 0], [0, 0, -1], 0.1)); p.arm('L', 0.7, -0.1 + 0.2 * S(a), 0.5, palmUp(0.1)); p.emote('dreamy', 0.8, 0.4 + 0.3 * S(t * 5)); } },
  look_up: { over: true, nolook: true, fn: (p, u, t) => { p.spine(-0.12).look(-0.65, 0.15 * S(t * 0.7)); } },
  lean: { talk: 'still', fn: p => { p.move(0.08, -0.03).turn(0, 0, 0.08).spine(0, 0, -0.12).look(0, 0, 0.1); p.foot('L', 0, 0, 0); p.foot('R', -0.2, 0.03, 0.12, { p: 0.5 }); hips(p, 'R'); p.arm('L', 0.75, 0.1, 0.1, o([0, 1, 0], [1, 0, 0], 0.1, { e: [0, -1, 0] })); } },
  lurk: { src: 'lurchIdle', fn: p => p.emote('sly') },
  bound: { talk: 'still', fn: (p, u, t) => { p.spine(0.05, 0.12 * S(t * 3)).shrug(0.1); p.both(s => p.hip(s, 0.2, 0.05, -0.2, { g: 0.8, e: [1, 0, -0.3] })); p.emote('annoyed', 0.7); } },
  shiver: { over: true, fn: (p, u, t) => { const j = S(t * 45); p.spine(0.25, 0.03 * j).look(0.15).shrug(0.3 + 0.04 * j); p.both((s, d) => p.mid(s, -0.7, -0.3 + 0.08 * d, 0.12, o([-1, 0.3, -0.2], [0, 0, -1], 0.5))); p.emote('worried', 0.8, 0.1 + 0.1 * j); } },
  think: { src: c => (c.g > 0.6 ? null : 'think'), over: true, fn: (p, u, t, c) => { if (!c.src) REST.chin.fn(p, t, c); } },
  swoon: { nolook: true, fn: (p, u) => { const a = S(u * TAU); p.spine(-0.2, 0, 0.12 * a).look(-0.3, 0.2, 0.2); p.head('R', 0.2, 0.6, 1.15, o([-1, 0.2, 0], [0, 0.3, 1], 0.2, { e: [1, 0.3, 0] })); p.arm('L', 0.6, -0.5, 0.2, palmUp(0.2)); p.emote('love'); } },
  dizzy: { src: 'dizzy', nolook: true, fn: (p, u) => { const a = u * TAU; p.spine(0.12 * S(a), 0, 0.12 * C(a)).look(0.15 * S(a + 1), 0, 0.25 * C(a + 1)); p.emote('confused', 1, 0.3); } },
  guard_pose: { talk: 'still', fn: (p, u, t, c) => { p.still(0.6).spine(-0.08).look(-0.08); plant(p, 0.12); if (c.grip === 'pole' || c.grip === 'upright') p.arm('R', 0.35, -0.45, 0.35, wield([0, 1, 0], [0, 0, 1])); else p.both(s => p.mid(s, 0.15, -0.75, 0.15, o([-1, -0.3, 0], [0, 0, -1], 0.5))); p.emote('determined', 0.6); } },
  brawl_idle: { src: c => (c.grip === 'weapon' ? 'swordIdle' : c.grip === 'bow' || c.grip === 'gun' || c.grip === 'pole' ? null : c.nimble ? 'stance' : c.g > 0.6 ? null : 'ready'), over: 'legs', fn: (p, u, t, c) => {
    p.emote('determined', 0.8);
    if (c.grip === 'bow' || c.grip === 'gun') { shootPose(p, c, 0.3); return; }
    if (c.grip === 'two') { const k = S(u * TAU); ready(p, k); p.pair(-0.5, 0.1 + 0.05 * k, 0.8 + p.deep * 0.2); return; }
    if (c.grip === 'pole') { ready(p, S(u * TAU)); p.mid('R', 0.8, -0.6, 0.05, wield([-0.1, 0.25, 1], [0, -1, 0], { level: true })); p.mid('L', -0.1, -0.45, 0.5, wield([0.1, 0.25, 1], [0, -1, 0], { level: true })); return; }
    if (c.src) return;
    const k = S(u * TAU); ready(p, k); p.both((s, d) => p.arm(s, 0.5, -0.4 + 0.05 * k * d, 0.6, o([-0.3, 0.1, 1], [-1, -0.3, 0], 0.75, { e: [1, -0.2, -0.5] })));
  } },
  offer: { over: true, talk: 'still', fn: p => { p.spine(0.1); p.mid('R', 0.3, -0.4, 0.75, palmUp(0.3)); } },
  bathe: { seat: 0, talk: 'still', fn: (p, u, t, c) => { p.hipAt(0.15, 0, 0, c.seat); p.orient(-0.5); p.still(1).look(0.25, 0.1 * S(t)); p.both(s => { p.floor(s, 0.2, 0.85, { e: [0.4, 1, 0.3], p: -0.6 }); p.arm(s, 0.85, -0.25, -0.2, palmDown(0.2)); }); p.emote('dreamy', 0.8); } },
  peek: { nolook: true, fn: (p, u) => { const k = 0.7 + 0.3 * S(u * TAU); p.move(0.15 * k, -0.08).spine(0.15, 0, -0.45 * k).look(0, 0, -0.2 * k); plant(p, 0.1); p.arm('L', 0.2, -0.1, 0.5, palmFwd(0.4)); p.arm('R', -0.3, -0.4, 0.5, palmFwd(0.4)); } },
  search: { nolook: true, over: true, fn: (p, u) => { const a = S(u * TAU); p.spine(0.35, 0.5 * a).look(0.1, 0.5 * a); p.head('R', 0.3, 0.45, 1.2, o([-1, 0, 0.2], [0, -1, 0], 0.05, { e: [1, 0, 0] })); } },
  wave_loop: { over: true, fn: (p, u) => { const a = S(u * TAU * 2); p.spine(0, 0, 0.05).look(0, 0, 0.1); p.arm('R', 0.5 + 0.2 * a, 0.6, 0.25, palmFwd(0.05, { e: [1, -1, 0] })); p.emote('grin'); } },
  juggle: { nolook: true, over: true, fn: (p, u) => { const a = u * TAU * 3; p.look(-0.35); p.both((s, d) => p.mid(s, 0.8 + 0.3 * C(a) * d, -0.45 + 0.15 * S(a) * d, 0.5, palmUp(0.4))); } },

  // ------------------------------------------------------------ gestures
  nod: { keep: true, nolook: true, fn: (p, u) => p.look(0.32 * Math.max(0, S(u * TAU * 2)) * env(u, 0.1, 0.2) + 0.05) },
  shake_head: { keep: true, nolook: true, fn: (p, u) => p.look(0.05, 0.45 * S(u * TAU * 2.5)) },
  shrug: { keep: true, fn: (p, u) => { p.shrug(0.3).look(0, 0, 0.15); p.both(s => p.arm(s, 0.6, -0.4, 0.4, o([0.6, 0.15, 0.8], [0, 1, 0.1], 0.1, { e: [0.2, -1, -0.3] }))); p.emote('confused', 0.6); } },
  point: { keep: true, fn: (p, u, t, c) => { p.spine(0.05, 0.2); if (c.gaze) p.pointAt('R', c.gaze); else p.arm('R', 0.1, 0, 0.97, o([0, 0, 1], [-0.5, -1, 0], 1, { i: 0 })); } },
  wave: { keep: true, fn: (p, u) => { p.arm('R', 0.5 + 0.2 * S(u * TAU * 3), 0.6, 0.25, palmFwd(0.05, { e: [1, -1, 0] })); p.emote('smile'); } },
  beckon: { keep: true, fn: (p, u) => { const k = 0.5 + 0.5 * S(u * TAU * 2.5); p.spine(0, 0.15); p.arm('R', 0.25, -0.2 + 0.2 * k, 0.85 - 0.3 * k, o([0, 0.3 + k, 1 - k], [0, 1, -k], 0.2 + 0.6 * k, { e: [0.8, -1, 0] })); p.look(-0.1 * k); } },
  facepalm: { keep: true, nolook: true, fn: p => { p.spine(0.12).look(0.3); p.head('R', 0.1, 0.1, 1.15, toFace(0.15, { e: [0.3, -1, 0.3] })); p.emote('annoyed'); } },
  gasp: { keep: true, in: 0.1, fn: p => { p.spine(-0.15).look(-0.1).shrug(0.2); if (p.deep > 0.5) p.both((s, d) => p.trunk(s, 0.72 + 0.05 * d, 0.3, 0.15, o([-0.8, 0.6, 0], [0, 0, -1], 0.2, { e: [0.8, -1, 0] }))); else p.both(s => p.lips(s, 0.5, -0.15, 0.4, toFace(0.15))); p.emote('shock', 1, 0.6); } },
  laugh: { keep: true, fn: (p, u, t) => { const b = S(t * 24), k = K(u, 0, 0, 0.25, -1, 0.6, 0.6, 1, 0.3); p.spine(0.25 * k + 0.04 * b).look(0.3 * k - 0.1).shrug(0.1 + 0.08 * b); p.mid('R', 0.3, -0.65, 0.06, o([-1, 0, 0], [0, 0, -1], 0.3)); p.emote('laugh', 1, 0.5 + 0.3 * b); } },
  sigh: { keep: true, fn: (p, u) => { const k = K(u, 0, 0, 0.35, 1, 0.7, -1, 1, -0.5); p.shrug(0.25 * k).spine(-0.1 * k).look(-0.15 * k); p.emote('bored', 0.8, k < 0 ? 0.3 : 0); } },
  scoff: { keep: true, nolook: true, fn: p => { p.spine(-0.08, -0.2).look(-0.2, -0.5, 0.1); p.arm('R', 0.4, -0.4, 0.4, o([0.5, 0.5, 0.5], [0.3, -0.5, 0.5], 0.3)); p.emote('annoyed'); } },
  eat: { keep: true, nolook: true, fn: (p, u) => { const k = K(u, 0, 0, 0.3, 1, 0.45, 1, 0.7, 0.2); p.look(0.12 * k + 0.1 * k * p.deep).spine(0.05 * k); p.lips('R', 0.25, -0.35 - 1.3 * (1 - k), 0.55 + 0.7 * (1 - k), o([-0.4, 0.6, -0.6], [-1, 0, -0.3], 0.6, { e: [0.9, -1, 0.1] })); p.emote('smile', 0.5, u < 0.4 ? 0.7 * k : 0.25 * Math.abs(S(u * 30))); } },
  drink: { keep: true, nolook: true, fn: (p, u) => { const k = K(u, 0.2, 0, 0.6, 1, 0.8, 1); p.spine(-0.1 * k).look(-0.45 * k); p.lips('R', 0.3, -0.4 + 0.5 * k, 0.9, wield([-0.2, 1 - 1.3 * k, -0.3 - k], [-0.5, 0, -1], { e: [0.8, -1, 0.2] })); } },
  sniff: { keep: true, nolook: true, fn: (p, u) => { const k = Math.max(0, S(u * TAU * 3)); p.spine(0.2).look(-0.25 - 0.1 * k, 0.2 * S(u * 5)).shrug(0.1 * k); p.emote('confused', 0.7); } },
  wipe_face: { keep: true, nolook: true, fn: (p, u) => { const k = K(u, 0.2, 1, 0.7, -1); p.look(0.1, -0.2 * k); p.head('R', 0.7 * k, -0.3, 1.2, o([-1, 0.3, 0], [0, 0, -1], 0.4, { e: [1, -0.5, 0] })); } },
  flex: { keep: true, fn: p => { p.spine(-0.12).shrug(0.1); p.both(s => p.arm(s, 0.55, 0.42, 0.05, o([-0.4, 1, 0], [-1, 0, 0.3], 1, { e: [1, -0.4, 0] }))); p.emote('smug'); } },
  fist_pump: { keep: true, in: 0.1, fn: (p, u) => { const k = K(u, 0, 0.2, 0.15, 1, 0.35, 0.35, 0.5, 1, 0.7, 0.4, 1, 0.2); p.spine(-0.1 * k + 0.08, -0.15); p.arm('R', 0.4, -0.1 + 0.85 * k, 0.4 - 0.2 * k, o([0, 1, 0.3], [-1, 0, -0.3], 1, { e: [1, -0.8, 0] })); p.emote('grin', 1, 0.4); } },
  shush: { keep: true, fn: p => { p.spine(0.1); p.lips('R', 0.05, -0.35, 0.4, o([0, 1, 0], [-1, 0, 0], 1, { i: 0 })); p.emote('pucker', 0.6); } },
  scratch: { keep: true, fn: (p, u, t) => { p.look(0.1, 0, -0.15); p.head('R', 0.9, 0.8 + 0.12 * S(t * 25), 0, o([-0.6, 0.8, 0], [-1, -0.3, 0], 0.5, { e: [1, 0, 0.2] })); p.emote('confused', 0.8); } },
  hands_out: { keep: true, fn: p => { p.spine(0.08); p.both(s => p.arm(s, 0.5, -0.35, 0.65, o([0.4, 0.15, 1], [0, 1, 0.1], 0.1))); } },
  cross_heart: { keep: true, fn: (p, u) => { const a = K(u, 0.2, 0, 0.8, 1); p.look(0.15); p.mid('R', -0.5 + 0.3 * S(a * TAU * 2), -0.25 + 0.1 * C(a * TAU), 0.08, o([-1, 0.3, 0], [0, 0, -1], 0.6, { i: 0 })); } },
  blow_kiss: { keep: true, fn: (p, u) => { const k = sm(0.4, 0.65, u); p.lips('R', 0.1, -0.1, 0.4, toFace(0.1)); if (k > 0) p.arm('R', 0.3, -0.05, 0.85, palmUp(0.05, { w: k })); p.spine(0.1 * k); p.emote(k < 0.5 ? 'pucker' : 'wink'); } },
  fix_hair: { keep: true, fn: (p, u) => { const k = sm(0.2, 0.8, u); p.look(0, 0.2, -0.12); p.head('R', 0.9 + 0.2 * k, 0.7 - 0.9 * k, 0.6 - 1.1 * k, o([-0.3, 0.8, -0.4], [-1, 0, 0], 0.2, { e: [1, -0.2, 0.3] })); p.emote('smug', 0.6); } },
  snap: { keep: true, in: 0.15, fn: (p, u) => { const k = sm(0.4, 0.5, u); p.arm('R', 0.35, 0.05 - 0.1 * k, 0.55, o([0, 1, 0.5], [-1, 0, 0.5 - k], 0.4 + 0.5 * k)); } },
  whistle: { keep: true, fn: p => { p.spine(-0.1).look(-0.2); p.lips('R', 0.1, -0.3, 0.45, o([-0.2, 0.8, -0.6], [0, -0.5, -1], 0.5, { i: 0.1 })); p.emote('pucker'); } },
  cover_ears: { keep: true, fn: p => { p.shrug(0.3).look(0.2); p.both(s => p.head(s, 1.15, 0, 0, o([0, 1, 0], [-1, 0, 0], 0.1, { e: [1, -0.5, 0.5] }))); p.emote('pain'); } },
  cover_mouth: { keep: true, fn: p => { p.lips('R', 0.15, -0.1, 0.35, o([-0.8, 0.6, 0], [0, 0, -1], 0.1)); p.emote('surprise'); } },
  yawn: { keep: true, nolook: true, fn: (p, u) => { p.spine(-0.15).look(-0.35).shrug(0.2); p.lips('R', 0.1, -0.2, 0.7, toFace(0.2)); p.arm('L', 0.6, 0.6, 0, { g: 0.8, e: [1, 0, 0] }); p.emote('sleep', 0.8, bump(u, 0.1, 0.9)); } },
  stretch: { keep: true, nolook: true, fn: (p, u) => { p.spine(-0.2, 0, 0.15 * S(u * TAU)).look(-0.25); p.both(s => p.arm(s, 0.25, 0.95, -0.05, { g: 0.7, e: [1, 0, 0] })); p.emote('effort', 0.5); } },
  burp: { keep: true, fn: (p, u) => { const k = bump(u, 0.2, 0.8); p.spine(-0.1 * k).look(-0.25 * k); p.mid('R', 0.2, -0.6, 0.06, o([-1, 0, 0], [0, 0, -1], 0.2)); p.emote('smug', 0.7, k); } },
  look_around: { keep: true, nolook: true, fn: (p, u) => { const k = K(u, 0, 0, 0.2, 1, 0.4, 1, 0.6, -1, 0.8, -1, 1, 0); p.spine(0, 0.4 * k).look(-0.05, 0.8 * k); } },
  present: { keep: true, fn: p => { p.spine(-0.05, 0.25).look(0, 0.2); p.arm('R', 0.75, -0.2, 0.5, o([0.7, 0.1, 0.7], [0, 1, 0.2], 0.05)); p.arm('L', -0.1, -0.4, 0.6, palmUp(0.1)); p.emote('grin', 0.8); } },
  dismiss: { keep: true, fn: (p, u) => { const k = sm(0.25, 0.5, u); p.look(-0.1, 0.3 * k); p.arm('R', 0.1 + 0.6 * k, -0.1 - 0.25 * k, 0.6 - 0.25 * k, o([k, 0.6 - k, 0.6], [0.5 * k, -k, 1 - k], 0.2, { e: [0.8, -1, 0] })); p.emote('bored'); } },
  clutch: { keep: true, fn: p => { p.spine(0.2).shrug(0.2); p.both((s, d) => p.mid(s, 0.15, -0.25 + 0.05 * d, 0.15, palmIn(0.9))); p.emote('worried'); } },
  helmet_off: { keep: true, nolook: true, fn: (p, u) => { const k = sm(0.35, 0.8, u); p.look(0.15 * (1 - k)); p.both(s => { p.head(s, 1.2, 0.2 + k, 0.1, o([0, 1, 0], [-1, 0, 0], 0.5, { e: [1, -0.6, 0.2] })); p.mid(s, 0.7, -0.5, 0.45, palmIn(0.5, { w: k })); }); } },
  helmet_on: { keep: true, nolook: true, fn: (p, u) => { const k = 1 - sm(0.3, 0.75, u); p.both(s => { p.head(s, 1.2, 0.2 + k, 0.1, o([0, 1, 0], [-1, 0, 0], 0.5, { e: [1, -0.6, 0.2] })); p.mid(s, 0.7, -0.5, 0.45, palmIn(0.5, { w: k })); }); } },
  toast: { keep: true, fn: (p, u) => { p.spine(-0.08); p.arm('R', 0.2, 0.25 + 0.1 * bump(u, 0.3, 0.6), 0.75, wield([0, 1, 0], [0, 0, 1])); p.emote('grin'); } },

  // ------------------------------------------------------------ actions
  use: { src: 'use', t: [0.1, 1.2], hit: 0.5 },
  pick_up: { nolook: true, fn: (p, u, t, c) => { const k = K(u, 0, 0, c.h, 1, c.h + 0.1, 1, 1, 0); if (c.skirt) { stoop(p, k); p.at('R', 0.15, mix(1, 0.3, k), 0.5, { g: u > c.h ? 0.8 : 0.2, w: sm(0, 0.2, u) }); p.at('L', 0.3, 0.75, 0.3, { w: k }); return; } crouch(p, k); p.spine(0.4 * k); plant(p, 0.12); p.at('R', 0.15, mix(1, 0.12, k), 0.55, { g: u > c.h ? 0.8 : 0.2, w: sm(0, 0.2, u) }); p.at('L', 0.3, 0.6, 0.35, { w: k }); } },
  put_down: { nolook: true, fn: (p, u, t, c) => { const k = K(u, 0, 0, c.h, 1, c.h + 0.1, 1, 1, 0); if (c.skirt) { stoop(p, k); p.both(s => p.at(s, 0.2, mix(1.1, 0.35, k), 0.5, palmIn(0.5))); return; } crouch(p, k); p.spine(0.4 * k); plant(p, 0.12); p.both(s => p.at(s, 0.22, mix(1.1, 0.15, k), 0.55, palmIn(0.5))); } },
  give: { keep: true, fn: (p, u, t, c) => { const k = K(u, 0, 0.3, c.h, 1, 0.7, 1, 1, 0.3); p.spine(0.12 * k); p.mid('R', 0.3, -0.4, 0.3 + 0.5 * k, palmUp(u < c.h ? 0.5 : 0.1)); } },
  take: { keep: true, fn: (p, u, t, c) => { const k = K(u, 0, 0.3, c.h, 1, 1, 0.2); p.spine(0.12 * k); p.mid('R', 0.3, -0.4, 0.3 + 0.5 * k, palmDown(u < c.h ? 0.1 : 0.8)); } },
  open: { keep: true, fn: (p, u, t, c) => { const k = K(u, 0, 0.5, c.h, 1, 0.8, 0.3); p.spine(0.1, -0.3 * sm(c.h, 0.8, u)); p.arm('R', 0.1 * (1 - k) + 0.4 * sm(c.h, 0.8, u), -0.45, 0.4 + 0.5 * k, palmIn(0.9)); } },
  slam_door: { fn: (p, u, t, c) => { const k = strike(u, c.h); p.move(0, -0.08, 0.15 * k).spine(0.3 * k, 0.4 * k); p.stand(0.1, 0.2); p.arm('R', 0.1, -0.1, 0.6 + 0.35 * k, palmFwd(0.05)); p.emote('angry'); } },
  pull_lever: { keep: true, fn: (p, u, t, c) => { const k = sm(c.h * 0.6, c.h + 0.15, u); p.spine(0.3 * k - 0.05); p.arm('R', 0.05, 0.4 - 1.0 * k, 0.75 - 0.2 * k, palmDown(1)); } },
  sit_down: { src: 'sitDown', seat: 'in' }, stand_up: { src: 'standUp', seat: 'out' },
  lie_down: { nolook: true, lie: 'in', fn: (p, u, t, c) => recline(p, c, sm(0.05, 0.95, u)) },
  get_up: { src: 'getup', nolook: true },
  wake: { nolook: true, lie: true, raw: true, fn: (p, u, t, c) => { const k = sm(0.35, 0.8, u), st = bump(u, 0.3, 0.85); recline(p, c, 1 - 0.5 * k); if (st > 0.01) p.both(s => p.arm(s, 0.5, 0.8, 0.1, { g: 0.8, w: st, e: [1, 0, 0] })); p.emote(u < 0.35 ? 'sleep' : 'bored', 1, bump(u, 0.3, 0.75)); } },
  startle: { in: 0.08, fn: (p, u) => { const k = bump(u, 0, 0.5); p.move(0, 0.15 * k - 0.05, -0.15).spine(-0.2).look(-0.15).shrug(0.3); p.both(s => { p.foot(s, 0.1, 0.15 * k, -0.1); p.arm(s, 0.4, 0.1, 0.45, palmFwd(0.1)); }); p.emote('shock', 1, 0.6); } },
  recoil: { in: 0.1, fn: p => { p.move(0, -0.08, -0.2).spine(-0.3, -0.3).look(-0.1, -0.4); p.stand(0.1, 0.15); p.both(s => p.arm(s, 0.2, -0.05, 0.6, palmFwd(0.1))); p.emote('disgust'); } },
  double_take: { nolook: true, fn: (p, u) => { const y = K(u, 0, 0, 0.15, 0.8, 0.3, -0.3, 0.45, -0.3, 0.55, 1, 1, 1), k = sm(0.5, 0.6, u); p.spine(-0.2 * k, 0.4 * y).look(0, 0.8 * y).shrug(0.25 * k); p.move(0, 0.08 * bump(u, 0.5, 0.7)); plant(p); p.both(s => p.arm(s, 0.5, -0.2, 0.4, { g: 0, w: k })); p.emote(k > 0.5 ? 'shock' : 'neutral', 1, 0.5 * k); } },
  bow: { nolook: true, fn: p => { p.move(0, -0.03, -0.12).turn(0.5).spine(0.5).look(0.1); p.foot('L', 0.05, 0, 0.1); p.foot('R', 0.05, 0, -0.15); p.mid('R', -0.3, -0.5, 0.1, o([-1, 0, 0], [0, 0, -1], 0.1)); p.arm('L', 0.8, -0.2, -0.3, palmUp(0.1)); } },
  curtsy: { fn: p => { p.move(0, -0.16).spine(0.12).look(0.25); p.foot('L', 0.02, 0, 0.08); p.foot('R', -0.12, 0.04, -0.25, { p: 0.7 }); p.both(s => p.arm(s, 0.5, -0.82, 0.12, { g: 0.6 })); p.emote('smile'); } },
  hug: { nolook: true, fn: (p, u, t) => { const k = sm(0.15, 0.4, u); p.move(0, 0, 0.1).spine(0.15, 0, 0.06 * S(t * 3)).look(0.1, 0.5, -0.15); plant(p); p.both((s, d) => p.mid(s, mix(1.8, -0.3, k), -0.2 + 0.12 * d, mix(0.6, 0.75, k), o([-1, 0, 0.2], [0, 0, -1], 0.2, { e: [1, -0.3, 0.3] }))); p.emote('love'); } },
  kiss: { nolook: true, fn: (p, u, t, c) => {
    const pal = c.pal;
    if (!pal) { const k = sm(0.2, 0.5, u); p.move(0, 0, 0.12 * k).spine(0.2 * k).look(0.05, 0, 0.25 * k); plant(p); p.both(s => p.mid(s, 1.1, -0.55, 0.6, palmIn(0.2))); p.emote(k > 0.5 ? 'pucker' : 'love'); return; }
    // Both partners aim for the same point. The taller stoops and holds the other's back; the other reaches up to the chest.
    const k = sm(0.05, 0.36, u), S_ = p.S, goal = pal.meet.clone(); goal.z -= pal.gap;
    const [, sy, sz] = p.mouthTo(goal, k, pal.tilt, 0.22);
    const toe = Math.max(0, sy);
    p.foot('L', 0.02, toe, sz + 0.1 * k, { p: toe * 5 }); p.foot('R', 0.02, toe, sz - 0.1 * k, { p: toe * 5 });
    const w = sm(0.1, 0.4, u);
    p.both((s, d) => {
      const v = pal.tall ? pal.on(0.5 + d * 0.1, 1.6, d, S_.arm * 0.06) : pal.on(0.7 + d * 0.05, 0.75, d, S_.arm * 0.06);
      v.z -= 0.1 * S_.leg * k;
      p.to(s, v, pal.tall ? o([-0.6, 0.1, 0.8], [-1, 0, -0.3], 0.25, { w, e: [1, -0.8, -0.2] }) : o([-0.3, 1, 0.3], [-0.6, 0, 1], 0.2, { w, e: [0.8, -1, -0.2] }));
    });
    p.emote(k > 0.5 ? 'pucker' : 'love', 0.7);
  } },
  lift: { fn: (p, u, t, c) => { const d = K(u, 0, 0, 0.3, 1, c.h, 0.2, 1, 0), k = sm(0.3, c.h + 0.2, u); crouch(p, d * 0.8); plant(p, 0.15); p.both(s => p.arm(s, mix(-0.05, 0.2, k), mix(-0.9, 0.9, k), mix(0.5, 0.2, k) + 0.4 * S(k * PI), { g: 0.7, e: [1, -0.3, 0] })); p.emote('effort'); } },
  toss: { in: 0.08, fn: (p, u, t, c) => { const k = strike(u, c.h); p.move(0, -0.1, 0.1 * k).spine(0.4 * k); p.stand(0.12, 0.2); p.both(s => p.arm(s, 0.1, 0.7 - 0.6 * Math.max(0, k), 0.2 + 0.7 * k, { g: k > 0.5 ? 0 : 0.7, e: [1, -0.3, 0] })); p.emote('effort'); } },
  throw: { src: c => (c.heavy ? null : 'throw'), fn: (p, u, t, c) => {
    if (c.src) return; const k = strike(u, c.h), w = Math.max(0, -k), f = Math.max(0, k);
    p.move(0, -0.1, 0.15 * f).turn(0, -0.4 * w + 0.25 * f).spine(-0.2 * w + 0.2 * f, -0.35 * w + 0.25 * f).look(-0.15 * f, 0.6 * w - 0.4 * f); p.stand(0.15, 0.25);
    p.out('R', 0.4 - 0.6 * f, 0.1 + 0.5 * w + 0.3 * bump(u, c.h * 0.6, c.h + 0.1) - 0.1 * f, 0.3 - 0.7 * w + 0.6 * f, { g: u < c.h ? 0.8 : 0.1, e: [1, -0.2, -0.3] });
    p.arm('L', 0.2, -0.3 + 0.2 * w, 0.3 + 0.5 * w - 0.4 * f, { g: 0.3 });
  } },
  roar: { in: 0.1, nolook: true, fn: (p, u, t, c) => { const a = K(u, 0, 0, c.h * 0.8, 1, c.h + 0.05, 0), k = sm(c.h * 0.8, c.h + 0.08, u); p.move(0, -0.12 * k, 0.08 * k).spine(-0.3 * a).look(-0.4 * a); plant(p, 0.2); roar(p, k, t); if (a > 0.01) p.both(s => p.arm(s, 0.3, -0.4, 0.4, { g: 1, w: a })); p.emote(k > 0.3 ? 'roar' : 'angry', 1, k); } },
  celebrate: { fn: (p, u, t) => { const k = Math.abs(S(u * PI * 3)); p.move(0, 0.25 * k - 0.08).spine(-0.15).look(-0.2); p.both(s => p.foot(s, 0.1, 0.3 * k, 0, { p: 0.5 * k })); cheerArms(p, t); p.emote('laugh', 1, 0.6); } },
  tantrum: { nolook: true, fn: (p, u, t) => { const a = S(t * 14); p.move(0.05 * a, -0.05).spine(0.2, 0.2 * a, 0.1 * a).look(0.1, 0.3 * S(t * 20)).shrug(0.3); p.both((s, d) => { p.foot(s, 0.1, 0.25 * Math.max(0, a * d), 0.05); p.arm(s, 0.35, -0.6 + 0.3 * a * d, 0.3, { g: 1, e: [1, 0, -0.5] }); }); p.emote('shout', 1, 0.7); } },
  faint: { src: 'fallDown', nolook: true, fn: (p, u) => { const k = 1 - sm(0.2, 0.4, u); p.head('R', 0.2, 0.6, 1.15, o([-1, 0.2, 0], [0, 0.3, 1], 0.2, { w: k })); p.emote(u < 0.4 ? 'dreamy' : 'sleep'); } },
  spin: { nolook: true, raw: true, fn: (p, u) => { const k = env(u); p.move(0, 0.06 * k).turn(0, TAU * sm(0.05, 0.95, u)); p.both(s => { p.arm(s, 0.9, -0.2, 0.1, { g: 0.1, w: k }); p.leg(s, 0.05, -0.97, 0, { p: 0.6 * k }); }); p.emote('grin'); } },
  stomp_once: { in: 0.1, fn: (p, u, t, c) => { const k = K(u, 0, 0, c.h * 0.75, 1, c.h, 0), d = bump(u, c.h, 1); p.move(0.05 * k, -0.15 * d).spine(0.3 * d - 0.1 * k); p.foot('L', 0.1); p.foot('R', 0.1, 0.45 * k, 0.2 * k + 0.1); p.both(s => p.arm(s, 0.5, -0.6, 0.2, FIST)); p.emote('angry'); } },
  shake_off: { nolook: true, fn: (p, u, t) => { const a = S(t * 35); p.spine(0.1, 0.35 * a).look(0.1, -0.5 * a, 0.2 * a).shrug(0.2); p.both((s, d) => p.arm(s, 0.5, -0.6, 0.3 * a * d, { g: 0.1 })); p.emote('pain', 0.6); } },
  transform: { air: true, nolook: true, fn: (p, u, t) => { const k = env(u, 0.3, 0.2); p.move(0, 0.6 * k).turn(-0.15 * k, TAU * 2 * sm(0.15, 0.85, u)); p.spine(-0.25 * k).look(-0.4 * k); p.both(s => { p.arm(s, 0.85, -0.3 + 0.3 * k, -0.1, palmUp(0.1)); p.leg(s, 0.05, -0.97, 0.05, { p: 0.9 }); }); p.emote('dreamy'); } },
  pluck: { keep: true, fn: (p, u, t, c) => { const k = K(u, 0, 0.4, c.h, 1, c.h + 0.15, 0.5); p.mid('R', 0.2, -0.35, 0.2 + 0.5 * k, o([-0.3, 0.2, 1], [-1, -0.5, 0], 0.7, { i: u > c.h ? 0.6 : 0.2 })); p.mid('L', 0.2, -0.45, 0.45, palmIn(0.7)); p.look(0.25); } },
  blow: { keep: true, nolook: true, fn: (p, u, t, c) => { const k = sm(c.h * 0.7, c.h + 0.1, u); p.spine(0.3 * k - 0.15).look(-0.15 * k).shrug(0.2 * (1 - k)); p.lips('R', 0.3, -0.9, 1.2, palmUp(0.4)); p.emote('pucker', 1, 0.2 * k); } },
  swat: { keep: true, in: 0.1, fn: (p, u, t, c) => { const k = sm(c.h * 0.5, c.h + 0.12, u); p.spine(0.1 * k, 0.45 * k - 0.25).look(0, -0.3 * k); p.out('R', 0.85 - 1.4 * k, 0.2 - 0.5 * k, 0.3 + 0.65 * S(k * PI * 0.75), o([0.3 - 0.9 * k, 0.2, 1], [-1 + k, -0.3, 0.5 - k], 0.05, { e: [0.8, -0.6, -0.2] })); } },
  yank: { fn: (p, u, t, c) => { const k = sm(c.h - 0.1, c.h + 0.1, u), j = u < c.h ? 0.02 * S(u * 90) : 0; p.move(0, -0.15, 0.1 - 0.35 * k + j).turn(0.15 - 0.45 * k).spine(0.2 - 0.3 * k); p.foot('L', 0.1, 0.2 * bump(u, c.h, 1), 0.3); p.foot('R', 0.1, 0, -0.3); p.both(s => p.mid(s, 0.2, -0.4 + 0.3 * k, 0.8 - 0.5 * k, palmIn(1))); p.emote(k > 0.5 ? 'surprise' : 'effort'); } },
  noogie: { fn: (p, u, t) => { p.move(0, -0.1).spine(0.4, 0.2); plant(p, 0.15); p.mid('L', -0.2, -0.4, 0.55, o([-1, 0, 0], [0, 0, -1], 0.8, { e: [1, 0, 0.5] })); p.mid('R', -0.1 + 0.3 * S(t * 25), -0.2, 0.5, o([-1, -0.3, 0.3], [0, -1, 0], 1, { e: [1, 0.3, 0] })); p.emote('grin'); } },
  propose: { fn: (p, u, t, c) => { kneel(p, c); p.look(-0.25); p.both(s => p.mid(s, 0.25, -0.3, 0.6, palmUp(0.4))); p.emote('love'); } },
  tear: { keep: true, fn: (p, u, t, c) => { const k = sm(c.h - 0.15, c.h + 0.1, u); p.look(0.2).spine(0, 0.2 * k); p.mid('L', 0.15 + 0.9 * k, -0.3 - 0.15 * k, 0.5, palmIn(1)); p.mid('R', 0.15 + 0.9 * k, -0.3 + 0.2 * k, 0.5, palmIn(1)); } },
  kick_door: { src: 'pushKick' },
  high_five: { keep: true, fn: (p, u, t, c) => { const k = strike(u, c.h); p.arm('R', 0.15, 0.45, 0.6 + 0.25 * k, palmFwd(0)); p.emote('grin'); } },
  tag: { keep: true, in: 0.1, fn: (p, u, t, c) => { const k = strike(u, c.h); p.spine(0.1 * k, 0.3 * k); p.arm('R', 0, -0.1, 0.65 + 0.3 * k, palmFwd(0)); } },

  // ------------------------------------------------------------ brawling
  punch: { src: c => (c.heavy ? null : ['jab', 'cross']), fight: true, fn: (p, u, t, c) => { if (!c.src) blow(p, u, c.h, c.n % 2 ? 'L' : 'R', 'cross'); } },
  punch2: { src: c => (c.heavy ? null : ['hookR', 'bodyBlow']), fight: true, fn: (p, u, t, c) => { if (!c.src) blow(p, u, c.h, c.n % 2 ? 'R' : 'L', c.n % 4 < 2 ? 'hook' : 'upper'); } },
  haymaker: { src: c => (c.heavy ? null : 'uppercut'), fight: true, fn: (p, u, t, c) => { if (!c.src) blow(p, u, c.h, 'R', 'hammer'); } },
  shove: { fight: true, fn: (p, u, t, c) => { const k = strike(u, c.h); p.move(0, -0.12, 0.2 * k).spine(0.2 * k + 0.08).look(-0.15 * k); p.stand(0.15, 0.25); p.both(s => p.out(s, -0.15, -0.2, 0.6 + 0.4 * k, palmFwd(0.1))); } },
  belly_bump: { fight: true, fn: (p, u, t, c) => { const k = strike(u, c.h); p.move(0, -0.1 + 0.08 * Math.max(0, k), 0.4 * k).turn(-0.25 * k).spine(-0.35 * k).look(0.4 * k); p.stand(0.2, 0.15); p.both(s => p.arm(s, 0.7, -0.4, -0.4 * k, { g: 0.8, e: [1, 0, -0.5] })); } },
  clothesline: { fight: true, fn: (p, u, t, c) => { const k = strike(u, c.h); p.move(0, -0.12, 0.25 * k).turn(0, 0.5 * k).spine(0.15, 0.6 * k).look(0, -0.6 * k); p.stand(0.15, 0.25); p.arm('R', 0.9 - 0.5 * Math.max(0, k), 0.05, 0.1 + 0.6 * k, { g: 1, e: [0, -1, 0] }); p.arm('L', 0.3, -0.5, 0.3, FIST); } },
  body_slam: { fight: true, nolook: true, fn: (p, u, t, c) => { const up = K(u, 0, 0, 0.2, -0.3, c.h * 0.7, 0.9, c.h, 0), f = sm(c.h * 0.55, c.h, u) * (1 - sm(0.8, 1, u)); p.between(f, () => { p.move(0, up); p.both(s => { p.leg(s, 0.15, -0.95 + Math.min(0, up), 0.1); p.arm(s, 0.6, 0.5, 0.2, OPEN); }); }, () => { lieFront(p, c); p.move(0, Math.max(0, up)); p.both(s => p.arm(s, 0.8, 0.4, 0, OPEN)); }); } },
  elbow_drop: { fight: true, nolook: true, fn: (p, u, t, c) => { const up = K(u, 0, 0, 0.2, -0.3, c.h * 0.7, 0.8, c.h, -0.75, 0.8, -0.75, 1, 0), f = sm(c.h * 0.6, c.h, u) * (1 - sm(0.8, 1, u)); p.move(0, up).turn(0.3 * f, 0, -1.2 * f); p.arm('L', 0.3, -0.2, 0.3, { g: 1, e: [1, 0, 0] }); p.arm('R', 0.4, 0.6 * (1 - f), 0.2, FIST); p.both(s => p.leg(s, 0.15, -0.9 + Math.min(0, up) * (1 - f), 0.2 * f)); } },
  headbutt: { fight: true, nolook: true, fn: (p, u, t, c) => { const k = strike(u, c.h); p.move(0, -0.12, 0.3 * k).turn(0.3 * k).spine(0.5 * k).look(0.2 * k); p.stand(0.15, 0.2); p.both(s => p.arm(s, 0.4, -0.7, -0.3 * k, FIST)); } },
  kick: { src: ['kick', 'pushKick', 'lowKick'], fight: true },
  kick_high: { src: ['roundhouse', 'sideKick'], fight: true },
  spin_kick: { src: ['spinKick', 'crescent'], fight: true },
  flip_kick: { src: c => (c.skirt ? 'doubleKick' : null), fight: true, air: true, nolook: true, fn: (p, u, t, c) => { if (c.src) { p.move(0, 0.25 * bump(u, 0.1, 0.9)); return; } const up = bump(u, 0.1, 0.9); p.move(0, 0.8 * up - 0.2 * bump(u, 0, 0.2)).turn(-TAU * sm(0.15, 0.85, u)); p.leg('R', 0.05, mix(-0.9, 0.1, up), mix(0.05, 0.95, up), { p: 0.8 }); p.leg('L', 0.05, mix(-0.9, -0.5, up), 0.3 * up); p.both(s => p.arm(s, 0.7, -0.3 + 0.6 * up, 0.1, FIST)); } },
  chop: { src: ['backfist', 'jabR'], fight: true, fn: p => { p.grip('R', 0.05); p.grip('L', 0.05); } },
  sweep: { fight: true, nolook: true, fn: (p, u, t, c) => { const k = env(u, 0.2, 0.25); p.move(0, -0.6 * k).turn(0.3 * k, TAU * sm(0.15, 0.8, u)); p.leg('L', 0.1, mix(-0.97, -0.4, k), 0.15 * k, { p: 0 }); p.leg('R', 0.85 * k, mix(-0.97, -0.35, k), 0.3 * k, { p: 0.5 }); p.both(s => p.arm(s, 0.6, -0.6, 0.4, { w: k })); } },
  flurry: { fight: true, fn: (p, u, t) => { const a = S(t * 40); ready(p); p.spine(0.1, 0.4 * a); p.both((s, d) => p.arm(s, -0.1, -0.1 + 0.15 * S(t * 17 + d), 0.65 + 0.33 * a * d, o([0, 0, 1], [0, -1, 0], 0.6))); } },
  swing_prop: { src: c => (c.grip === 'two' ? null : c.n % 2 && c.grip ? 'chop' : c.grip === 'weapon' ? 'cutA' : null), t: [0.03, 0.85], fight: true, fn: (p, u, t, c) => { if (c.src) return; const k = strike(u, c.h);
    if (c.grip === 'two') { const d = c.n % 2 ? -1 : 1, y = d * K(u, 0, -0.4, c.h * 0.6, -1.5, c.h, 0.1, Math.min(0.95, c.h + 0.2), 0.9, 1, -0.4); p.move(0, -0.12, 0.15 * Math.max(0, k)).turn(0.05, y * 0.35).spine(0.12, y * 0.45).look(-0.1, -y * 0.6); p.stand(0.15, 0.25); p.pair(y, 0.25 - 0.35 * Math.max(0, k), 0.85 + p.deep * 0.2, 0.22); return; } p.move(0, -0.12, 0.15 * k).turn(0, 0.5 * k).spine(0.15, 0.7 * k).look(0, -0.7 * k); p.stand(0.15, 0.25); const x = 0.6 - 1.0 * k, z = 0.5 + 0.4 * (1 - Math.abs(k)); p.arm('R', x, -0.2, z, wield([0.8 - 1.6 * k, 0.3 - 0.3 * k, 0.3 + 0.7 * (1 - Math.abs(k))], [-1, 0, 0.3 * -k])); p.mid('L', 0.5 - 1.2 * k, -0.3, 0.5, { g: 0.9 }); } },
  smash_prop: { src: c => (c.grip === 'weapon' && c.g < 0.6 ? 'cutC' : null), fight: true, fn: (p, u, t, c) => { if (c.src) return; const k = K(u, 0, 0, c.h * 0.65, 0.1, c.h, 1, 0.8, 1, 1, 0.6), up = K(u, 0, 0.5, c.h * 0.65, 1, c.h, 0);
    if (c.grip === 'two') { p.move(0, -0.05 - 0.15 * k, 0.2 * k).spine(-0.25 * up + 0.35 * k).look(-0.25 * k); p.stand(0.2, 0.25); p.pair(0, mix(mix(0, 1.9, up), -0.15, k), 0.85 + p.deep * 0.2, 0.28); return; } p.move(0, -0.05 - 0.25 * k, 0.2 * k).spine(-0.3 * up + 0.6 * k).look(-0.3 * k); p.stand(0.2, 0.25); p.both(s => p.mid(s, 0.2, 0.5 * up - 0.7 * k, 0.3 + 0.4 * k, wield([0, 1 - 1.2 * k, -0.6 + 1.6 * k], [0, -k, 1 - k], { e: [1, -0.5, 0], level: true }))); } },
  thrust: { fight: true, fn: (p, u, t, c) => {
    if (c.grip === 'bow' || c.grip === 'gun') { const k = bump(u, c.h, 1); shootPose(p, c, 1 - sm(c.h - 0.05, c.h + 0.05, u), k); return; }
    const k = strike(u, c.h); p.move(0, -0.15, 0.3 * k).turn(0, -0.4 + 0.3 * k).spine(0.25 * k + 0.1, 0.2 * k).look(-0.2, 0.3 - 0.4 * k); p.stand(0.15, 0.35);
    if (c.grip === 'pole') { p.mid('R', 0.8, -0.55, 0.05 + 0.35 * k, wield([-0.1, 0.05, 1], [0, -1, 0], { level: true })); p.mid('L', -0.1, -0.5, 0.5 + 0.3 * k, wield([0.1, 0.05, 1], [0, -1, 0], { level: true })); }
    else { p.arm('R', 0.1 - 0.2 * k, -0.3 + 0.2 * k, 0.55 + 0.42 * k, wield([0, 0.05, 1], [0, -1, 0.2], { level: true })); p.arm('L', 0.5, -0.4, -0.2 * k, FIST); }
  } },
  grab: { fight: true, fn: (p, u, t, c) => { const k = K(u, 0, 0, c.h, 1, 1, 0.6); p.move(0, -0.1, 0.15 * k).spine(0.2 * k).look(-0.15 * k); p.stand(0.12, 0.2); p.both(s => p.out(s, 0.25 - 0.4 * sm(c.h, c.h + 0.2, u), -0.3, 0.5 + 0.45 * k, palmIn(u > c.h ? 1 : 0.2))); } },
  hurl: { fight: true, fn: (p, u, t, c) => { const k = strike(u, c.h); p.move(0, -0.15, 0.15 * k).turn(0, 0.8 * k).spine(0.3 * k, 0.6 * k); p.stand(0.2, 0.2); p.both(s => p.mid(s, 0.6, 0.1 - 0.3 * k, 0.6 + 0.2 * k, palmIn(k > 0.5 ? 0 : 1))); } },
  ground_pound: { fight: true, fn: (p, u, t, c) => { const up = K(u, 0, 0, 0.15, -0.3, c.h * 0.7, 0.9, c.h, -0.5, 0.8, -0.5, 1, 0), k = sm(c.h * 0.8, c.h, u); p.move(0, up).spine(-0.2 + 0.9 * k); p.both(s => { p.foot(s, 0.25, Math.max(0, up) + 0.1 * clamp(up * 3), 0); p.arm(s, 0.1, 0.9 - 1.85 * k, 0.2 + 0.2 * k, { g: 1, e: [1, 0, -0.3] }); }); } },
  windup: { fight: true, raw: true, in: 0.3, fn: (p, u, t, c) => { if (c.grip === 'bow' || c.grip === 'gun') { shootPose(p, c, sm(0, 0.8, u)); p.emote('determined'); return; } const k = sm(0, 0.6, u), j = 0.015 * S(t * 50) * k; p.move(j, -0.15 * k, -0.15 * k).turn(0, -0.5 * k).spine(-0.15 * k, -0.5 * k).look(0, 0.8 * k); p.stand(0.15, 0.25); p.arm('R', 0.5, 0.3 * k, -0.4 * k, { g: 1, e: [1, -0.3, -0.5] }); p.arm('L', -0.3, -0.1, 0.8, { g: 0.6 }); p.emote('angry'); } },
  taunt: { src: c => (c.nimble ? null : 'taunt'), t: [0.3, 2.3], fn: (p, u, t, c) => {
    p.emote('smirk'); if (c.src) return;
    // A crane stance: Fiona's own flourish.
    p.move(0, -0.02).spine(-0.05, 0.3).look(0.05, -0.3); p.foot('L', 0); p.leg('R', 0.25, -0.35, 0.35, { e: [0.5, 0.5, 1], p: 0.8 });
    p.arm('L', 0.6, 0.6, 0.1, o([0, -0.6, 1], [0, -1, 0], 0.5, { e: [1, 0.5, 0] })); p.arm('R', 0.1, -0.1, 0.85, o([0, 0.5 + 0.5 * S(t * 12), 1], [0, 1, -0.5], 0.3 + 0.4 * S(t * 12)));
  } },
  block: { src: c => (c.grip === 'weapon' ? 'parry' : 'block'), t: [0.1, 0.8], fight: true },
  dodge: { fight: true, in: 0.1, fn: (p, u) => { const k = bump(u, 0, 1); p.move(0, 0.12 * k - 0.1, -0.15).turn(-0.25).look(0.2); p.foot('L', 0.1, 0.2 * k, 0.2); p.foot('R', 0.1, 0.15 * k, -0.1); guard(p); } },
  // A gliding sidestep for fighters in gowns.
  dash: { fight: true, in: 0.1, fn: (p, u) => { const k = bump(u, 0, 1); p.move(0, -0.18 * k + 0.1 * bump(u, 0.2, 0.7)).turn(0.3 * k, 0.5 * k).look(-0.25 * k, -0.4 * k); p.leg('L', 0.1, -0.75, 0.35 * k, { p: 0.2 }); p.leg('R', 0.1, -0.85, -0.4 * k, { p: 0.8 }); p.arm('L', 0.5, -0.3, 0.5, { g: 0.2 }); p.arm('R', 0.6, -0.5, -0.5 * k, { g: 0.2 }); } },
  roll: { src: 'roll', t: [0.05, 1.0], nolook: true },
  hit: { src: ['hitA', 'hitB'], hurt: true, fn: (p, u) => { p.spine(-0.25 * bump(u, 0, 1)).look(-0.3 * bump(u, 0, 1)); p.emote('pain'); } },
  hit_big: { src: 'stagger', hurt: true, fn: (p, u) => { p.move(0, 0, -0.2 * bump(u, 0, 1)).spine(-0.3 * bump(u, 0, 1)); p.emote('pain', 1, 0.5); } },
  stagger: { src: 'stagger', hurt: true, fn: (p, u, t) => { p.spine(-0.2, 0, 0.2 * S(t * 8)); p.emote('confused'); } },
  slip: { nolook: true, raw: true, fn: (p, u, t) => { const k = K(u, 0, 0, 0.3, 1, 0.65, 1, 1, 0), up = bump(u, 0.05, 0.35); p.move(0, -0.9 * k + 0.4 * up, 0.1 * k).turn(-1.45 * k); p.both((s, d) => { p.leg(s, 0.15, -0.9, 0.3 * k + 0.5 * up * (d > 0 ? 1 : 0.3)); p.arm(s, 0.7, 0.3 * S(t * 20 + d), 0.3, { g: 0, w: k }); }); p.emote('shock', 1, 0.6); } },
  bonk: { hurt: true, nolook: true, fn: (p, u, t) => { const k = bump(u, 0, 0.4); p.squashBy(0.25 * k); p.move(0, -0.2 * k - 0.05).spine(0.1, 0, 0.15 * S(t * 9)).look(0.3 * k, 0, 0.3 * S(t * 9 + 1)); plant(p, 0.15); p.both(s => p.head(s, 0.6, 1.0, 0.2, o([-1, 0.2, 0], [0, -1, 0], 0.3, { e: [1, 0, 0] }))); p.emote('pain'); } },
  knockdown: { src: 'knock', nolook: true, fn: p => p.emote('pain') },
  launched: { src: 'knock', nolook: true, fn: (p, u, t) => { const k = bump(u, 0, 0.6); p.move(0, 0.7 * k, -0.2 * k); if (k > 0.05) p.both((s, d) => p.arm(s, 0.7, 0.4 * S(t * 20 + d), 0.4, { g: 0, w: k })); p.emote('shock', 1, 0.7 * k); } },
  slammed: { src: 'knock', t: [0.25, 0.83], nolook: true, fn: (p, u) => { p.squashBy(0.3 * bump(u, 0, 0.4)); p.emote('pain'); } },
  collapse: { src: 'fallDown', nolook: true, fn: p => p.emote('pain', 0.7) },
  flattened: { nolook: true, raw: true, fn: (p, u, t, c) => { const k = sm(0, 0.25, u); p.between(k, () => {}, () => { lieFront(p, c); p.both(s => { p.arm(s, 0.8, 0.5, 0, { g: 0 }); p.leg(s, 0.5, -0.85, 0, { p: 1 }); }); }); p.squashBy(0.6 * k); p.emote('pain'); } },

  // ------------------------------------------------------------ extras
  flourish: { air: true, nolook: true, fn: (p, u, t) => { // Fiona's unhurried moment in mid-air
    const k = env(u, 0.15, 0.2); p.move(0, 0.9 * k).turn(0.1, 0.6 * S(u * PI), -0.5 * k).look(0, -0.3, 0.2);
    p.leg('R', 0.1, mix(-0.95, -0.1, k), 0.95 * k, { p: 0.7 }); p.leg('L', 0.1, mix(-0.95, -0.5, k), -0.1, { p: 0.8 });
    p.head('R', 1.0, 0.6 - 0.7 * sm(0.3, 0.7, u), 0.5 - 0.9 * sm(0.3, 0.7, u), o([-0.3, 0.8, -0.4], [-1, 0, 0], 0.2, { e: [1, -0.2, 0.3] })); p.arm('L', 0.8, 0.3, -0.2, palmDown(0.2)); p.emote('smug');
  } },
  carry_shoulder: { over: true, talk: 'still', fn: p => { p.spine(0.05, 0, -0.08); p.arm('R', 0.12, -0.12, 0.42, o([-0.6, 0.6, 0.2], [-0.3, 0.3, -1], 0.6, { e: [0.6, -1, 0.3] })); } },
  stargaze: { lie: true, talk: 'still', fn: (p, u, t, c) => { lie(p, c); if (p.deep > 0.5) { p.trunk('R', 0.4, 0.3, 0.1, o([-1, 0.2, 0], [0, 0, -1], 0.3, { e: [1, -0.5, -0.3] })); p.arm('L', 0.55, -0.7, -0.3, { g: 0.3 }); } else p.both(s => p.head(s, 0.6, 0.2, -0.9, o([-1, 0.3, 0], [0, 0, 1], 0.3, { e: [1, 0.2, 0] }))); p.leg('L', 0.1, -0.6, 0.05, { e: [0.2, 0, 1] }); } },
  sad: { src: 'mourn', over: true, talk: 'saySad', fn: p => { p.spine(0.2).look(0.3).shrug(-0.05); p.emote('sad', 0.8); } },
  angry: { src: 'seethe', over: true, talk: 'sayAngry', fn: p => p.emote('angry', 0.8) },
  nervous: { src: 'fret', over: true, talk: 'sayNervous', fn: p => p.emote('worried', 0.8) },
  wait: { src: 'wait', talk: true }, read: { src: 'read', over: true }, work: { src: 'work', nolook: true },
  squat: { src: 'hunker', talk: 'still' }, eavesdrop: { src: 'eavesdrop', nolook: true },
  chop_wood: { src: 'chopLoop', nolook: true }, cast: { src: 'castHold', over: true },
  trudge: { gait: 'trudge', pace: 0.9, keep: true, fn: p => { p.spine(0.15).look(0.3); } },
  limp: { gait: 'limp', pace: 0.8 }, reel: { gait: 'reel', idle: 'dizzy', pace: 0.9 }, scamper: { gait: 'scamper', pace: 3.5 }, skip: { gait: 'funny2', pace: 1.4 },
  cough: { src: 'cough', t: [0.3, 2.8] }, brush_off: { src: 'dust' },
  uppercut: { src: 'uppercut', fight: true }, axe_kick: { src: 'axeKick', fight: true },
};

// One-handed gestures that move to the left hand when the right is full.
export const SWAP = new Set('point wave wave_loop beckon facepalm fist_pump shush scratch cross_heart blow_kiss fix_hair snap whistle cover_mouth dismiss swat high_five tag laugh burp search'.split(' '));
// Gestures that leave a full hand where it is.
export const SPARE = new Set('shrug hands_out present stretch yawn gasp clutch offer'.split(' '));

// Creature clips, should a biped be asked for one.
export const ALIAS = {
  hover_flap: 'hover', glide: 'fly', perch: 'sit_edge', lounge: 'bathe', beg: 'plead', prance: 'skip', gallop: 'run', breathe_fire: 'roar', cower_low: 'cower',
  buck: 'kick', rear: 'celebrate', bray: 'roar', shake_ears: 'shake_head', neck_twist: 'look_around', nuzzle: 'hug', lick: 'blow_kiss', takeoff: 'jump', touchdown: 'land',
  fire_breath: 'roar', tail_swipe: 'sweep', bite: 'headbutt', gulp: 'eat', smoke_ring: 'blow', flutter: 'swoon', purr: 'swoon', wing_gust: 'shove', snatch: 'grab', whimper: 'cry', inhale: 'sigh',
};
