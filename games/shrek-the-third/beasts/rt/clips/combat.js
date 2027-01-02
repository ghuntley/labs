// Brawling. Every strike reaches full extension exactly on its contact time in CLIPS.
import { C, SIDE, resetPose, newPose, blend, arm, pole, wrist, grip, foot, arms, poles, grips, wrists, feet, hips, hipR, spine, chest, head, body, shrug, reach, reach2, fist, open, point, hold, fists, opens, sin, cos, abs, clamp, lerp, sm, PI, TAU, env, bump, hold_, keys, strike, E, mirror, other } from '../clipkit.js';
import { fight, down, lying, guardArms, stand } from './stances.js';
import { faceDown, throwK, armTo as A, armsTo as A2 } from './actions.js';

const X = {};
// fighting stance pieces
const st = (P, o = {}) => { // yaw: + turns the chest to the left (right shoulder forward)
  const { x = 0, y = -0.13, z = 0, yaw = 0, lean = 0.15, side = 0, lf = 0.28, rf = -0.25 } = o;
  hips(P, x, y, z); hipR(P, lean * 0.4, yaw * 0.45 - 0.15, side * 0.3); spine(P, lean * 0.6, yaw * 0.55, side * 0.7); chest(P, 0.03, 0, 0); head(P, -lean * 0.8, -yaw * 0.85 + 0.12, -side * 0.5);
  foot(P, 'L', 0.1, 0, lf + Math.max(0, z) * 0.6, 0, 0.05); foot(P, 'R', 0.14, 0, rf, z > 0.1 ? 0.5 : 0.15, 0.6 - Math.max(0, yaw) * 0.4); P[C.knL] = P[C.knR] = 0.3; fists(P); return P;
};
const gL = P => { A(P, 'L', -0.1, -0.15, 0.55, 0.4, -1, -0.2); fist(P, 'L'); }, gR = P => { A(P, 'R', -0.15, -0.15, 0.42, 0.4, -1, -0.2); fist(P, 'R'); };
// a punch aimed straight ahead of the body regardless of chest twist
const punch = (P, s, ext = 1, up = -0.05, across = 0) => { const yaw = P[C.hry] + P[C.sy] + P[C.cy], k = s === 'L' ? 1 : -1; const fx = -0.28 - across, fz = ext; // body-space dir in mirrored coords
  const a = -yaw * k, ca = cos(a), sa = sin(a); // rotate into chest space
  const lean = P[C.hrx] + P[C.sx]; A(P, s, fx * ca + fz * sa * 1.0 , up + lean * 0.9 * ext, fz * ca - fx * sa, 0.6, -0.6, -0.3); P[SIDE[s].aw] = 1; fist(P, s); wrist(P, s, 0, 1.4); };
const F = (face = 'angry', w = 0.8) => (P, t, c) => { c.face = face; c.faceW = w * env(c.u, 0.08, 0.3); };
const S = (name, dur, hit, wind, hitP, o = {}) => { X[name] = strike(dur, hit, wind, hitP, { post: F(o.face, o.fw), from: o.from, ...o }); return X[name]; };

const mirP = fn => (P, R, c) => { mirror(P); fn(P, R, c); mirror(P); };

const jabW = P => { st(P, { yaw: 0.1, z: -0.03 }); A(P, 'L', 0.0, -0.2, 0.4); gR(P); };
const jabH = P => { st(P, { yaw: -0.45, z: 0.12, lean: 0.2 }); punch(P, 'L', 1.0); gR(P); };
S('jab', 0.34, 0.11, jabW, jabH, { windAt: 0.04, stick: 0.05 });
const crossW = P => { st(P, { yaw: -0.35, z: -0.04 }); A(P, 'R', 0.1, -0.25, 0.25); gL(P); };
const crossH = P => { st(P, { yaw: 0.75, z: 0.16, lean: 0.25 }); punch(P, 'R', 1.0); A(P, 'L', 0.0, -0.25, 0.35); };
S('jab2', 0.34, 0.11, crossW, crossH, { windAt: 0.04, stick: 0.05 });
S('hook', 0.45, 0.18, P => { st(P, { yaw: 0.5, side: -0.1 }); A(P, 'L', 0.7, -0.1, 0.2, 0.5, 0.3, -1); gR(P); },
  P => { st(P, { yaw: -0.8, z: 0.12, lean: 0.2, side: 0.1 }); A(P, 'L', 0.25, -0.02, 0.72, 1, 0.5, 0); P[C.awL] = 1; wrist(P, 'L', 0.2, 1.5); gR(P); },
  { follow: P => { st(P, { yaw: -1.0, z: 0.12, lean: 0.22 }); A(P, 'L', -0.3, -0.1, 0.6, 1, 0.4, 0); P[C.awL] = 1; gR(P); } });
S('uppercut', 0.55, 0.22, P => { st(P, { yaw: -0.5, y: -0.32, lean: 0.35, side: 0.15 }); A(P, 'R', 0.25, -0.85, 0.25, 0.5, 0, -1); gL(P); },
  P => { st(P, { yaw: 0.6, y: 0.02, z: 0.12, lean: -0.12, side: -0.1 }); A(P, 'R', -0.45, 0.6, 0.6, 0.3, -1, 0.5); P[C.awR] = 1; wrist(P, 'R', 0.2, -1.2); P[C.fpL] = P[C.fpR] = 0.5; P[C.shrugR] = 0.25; A(P, 'L', 0.2, -0.5, 0.3); },
  { stick: 0.08, follow: P => { st(P, { yaw: 0.7, y: 0, z: 0.1, lean: -0.15 }); A(P, 'R', -0.4, 0.8, 0.4, 0.3, -1, 0.5); P[C.awR] = 1; A(P, 'L', 0.2, -0.5, 0.3); } });
S('hammer', 0.65, 0.3, P => { st(P, { y: -0.02, lean: -0.25, z: -0.05 }); A2(P, -0.2, 0.92, 0.0, 1, 0, 0.3); P[C.awL] = P[C.awR] = 1; head(P, 0.1); },
  P => { st(P, { y: -0.35, z: 0.15, lean: 0.75 }); A2(P, -0.22, -0.1, 0.9, 1, 0, 0); P[C.awL] = P[C.awR] = 1; P[C.sq] = -0.3; }, { stick: 0.1, windAt: 0.2, face: 'rage' });
S('belly_bump', 0.6, 0.25, P => { st(P, { y: -0.2, z: -0.15, lean: 0.35 }); A2(P, 0.5, -0.5, 0.3); },
  P => { st(P, { y: -0.05, z: 0.3, lean: -0.3 }); hipR(P, -0.35, 0, 0); spine(P, -0.2); chest(P, 0.25); head(P, 0.25); A2(P, 0.75, -0.2, -0.45, 0.3, 0.5, -1); opens(P); foot(P, 'L', 0.15, 0, 0.4); foot(P, 'R', 0.15, 0.1, -0.1, 0.8); P[C.sq] = 0.3; }, { stick: 0.1, he: 'o' });
X.spin_attack = (P, t, c) => { const u = c.u, e = env(u, 0.12, 0.25), r = clamp((t - 0.08) / 0.55); tmpIn(P, e, Q => { st(Q, { y: -0.18, lean: 0.1 }); A2(Q, 0.97, -0.05, 0.1, 0, -1, -0.5); Q[C.awL] = Q[C.awR] = 0; fists(Q); Q[C.fxL] = Q[C.fxR] = 0.15; }); P[C.spin] = (r < 1 ? E.io(r) * 0.3 + r * 0.7 : 1) * TAU * 2; P[C.gy] = sin(r * PI) * 0.12; c.face = 'angry'; c.faceW = e; };
const tq = newPose(); function tmpIn(P, w, fn) { tq.set(P); fn(tq); blend(P, P, tq, w); }
S('ground_slam', 0.9, 0.45, P => { resetPose(P); P[C.air] = 1; P[C.gy] = 0.75; spine(P, -0.3); head(P, 0); A2(P, 0.3, 0.9, 0.1, 1, 0, 0); fists(P); foot(P, 'L', 0.15, 0.45, 0.15, 0.6); foot(P, 'R', 0.15, 0.35, -0.1, 0.6); P[C.sq] = 0.4; },
  P => { resetPose(P); hips(P, 0, -0.55, 0); hipR(P, 0.4); spine(P, 0.6); head(P, -0.7); feet(P, 0.28, 0, 0, 0, 0.4); P[C.knL] = P[C.knR] = 0.6; A2(P, 0.25, -0.45, 0.85, 1, 0, -0.5); fists(P); P[C.sq] = -0.8; }, { windAt: 0.3, stick: 0.18, face: 'rage', he: 'i' });
X.ground_slam.full = 1;

// kicks: chamber then extend. Foot targets are offsets from the rest ankle in leg lengths.
const kick = (name, dur, hit, h, o = {}) => S(name, dur, hit,
  P => { st(P, { y: -0.08, z: 0.05, yaw: 0.2, lean: -0.05 }); foot(P, 'R', 0.0, 0.5 * (o.ch ?? 1), 0.25, 0.6, 0); foot(P, 'L', 0.05, 0, 0.1, 0, 0.5); gL(P); gR(P); P[C.plant] = 0; },
  P => { st(P, { y: -0.04 - (o.drop || 0), z: 0.12, yaw: o.yaw ?? 0.35, lean: -(0.15 + h * 0.25), side: o.side || 0 }); P[C.hrx] = -(0.2 + h * 0.3); const dy = h - 0.95, reachZ = Math.sqrt(Math.max(0.05, 0.97 - dy * dy)); foot(P, 'R', o.x ?? -0.08, h, 0.12 + Math.min(o.z ?? 2, reachZ), o.p ?? 0.5, 0); foot(P, 'L', 0.02, 0, 0.1, 0.2, 0.9); P[C.plant] = 0; A(P, 'L', 0.3, -0.2, 0.5); A(P, 'R', 0.6, -0.5, -0.4); if (o.roll) P[C.frR] = o.roll; }, { stick: 0.07, windAt: hit * 0.55 });
kick('kick', 0.5, 0.2, 0.8, { p: -0.2 });
kick('kick_high', 0.6, 0.25, 1.4, { side: -0.3, yaw: 0.7, x: -0.1, p: 0.9, ch: 1.3 });
// Wind up rightward, whip left through `at` (where the extended leg faces forward), finish the turn.
const sweepSpin = (t, hit, dur, at) => { const pre = hit * 0.35; if (t < pre) return -0.6 * E.o(t / pre); if (t < hit) return lerp(-0.6, at, E.i2((t - pre) / (hit - pre))); return lerp(at, TAU, E.o(clamp((t - hit) / (dur - hit)))); };
const spinKick = (dur, hit, h) => { const f = strike(dur, hit, P => { st(P, { y: -0.25, yaw: -0.6 }); gL(P); gR(P); }, P => { st(P, { y: -0.05, lean: -0.3, side: -0.5, yaw: 1.2 }); foot(P, 'R', 0.72, h, 0.55, 1.0, 0); foot(P, 'L', 0, 0, 0, 0.4, 1.2); P[C.plant] = 0; A(P, 'L', 0.8, 0, 0); A(P, 'R', 0.2, -0.3, 0.5); P[C.ny] = -0.6; }, { stick: 0.08, windAt: hit * 0.4 });
  return (P, t, c) => { f(P, t, c); P[C.spin] = sweepSpin(t, hit, dur, 0.95); if (h > 1) P[C.gy] = bump(t, hit * 0.4, dur * 0.85) * 0.35; F()(P, t, c); }; };
X.kick_spin = spinKick(0.8, 0.38, 1.25);
X.sweep = (() => { const f = strike(0.7, 0.3, P => { st(P, { y: -0.55, lean: 0.5, yaw: -0.5 }); A(P, 'L', 0.2, -0.7, 0.6); open(P, 'L'); gR(P); }, P => { st(P, { y: -0.62, lean: 0.45, side: -0.3 }); foot(P, 'R', 0.55, 0.08, 0.7, 0.3, 0.5); foot(P, 'L', 0.1, 0, 0); P[C.plant] = 0; A(P, 'L', 0.3, -0.75, 0.55); A(P, 'R', 0.7, -0.2, -0.2); open(P, 'L'); }, { stick: 0.1 });
  return (P, t, c) => { f(P, t, c); P[C.spin] = sweepSpin(t, 0.3, 0.7, 0.66); F()(P, t, c); }; })();
// Fiona's flourish: a springing, twisting kick with a held silhouette at the top.
S('flying_kick', 1.0, 0.45, P => { st(P, { y: -0.4, lean: 0.4, yaw: -0.4 }); A2(P, 0.4, -0.6, -0.5); },
  P => { resetPose(P); P[C.air] = 1; body(P, 0, 0.7, 0.3, -0.55, 0.25, -0.25); foot(P, 'R', 0.0, 0.62, 0.9, 1.0, 0); foot(P, 'L', 0.1, 0.5, -0.1, 0.8); spine(P, 0.25, -0.2, 0.1); head(P, 0.2, -0.1, 0.1); A(P, 'L', 0.75, 0.45, 0.2); A(P, 'R', 0.5, -0.3, -0.6); grip(P, 'L', 0.1); grip(P, 'R', 0.1); wrist(P, 'L', -1, 0); wrist(P, 'R', -1, 0); },
  { windAt: 0.16, stick: 0.14, he: 'o', follow: P => { st(P, { y: -0.35, lean: 0.3 }); A(P, 'L', 0.8, 0, 0.2); A(P, 'R', 0.6, -0.4, -0.3); }, followAt: 0.82, post: (P, t, c) => { F('determined', 1)(P, t, c); P[C.spin] = -TAU * (1 - E.o(clamp((t - 0.14) / 0.28))) * (t > 0.14 ? 1 : 0); } });
X.flying_kick.full = 1;
X.flurry = (P, t, c) => { const e = env(c.u, 0.08, 0.15), hits = c.hits?.length ? c.hits : [0.15, 0.3, 0.45, 0.6, 0.8]; let i = 0; while (i < hits.length - 1 && t > hits[i] + 0.07) i++; const h = hits[i], k = t < h ? E.i2(clamp(1 - (h - t) / 0.08)) : 1 - clamp((t - h) / 0.1) * 0.6, s = i % 2 ? 'R' : 'L', last = i === hits.length - 1;
  tmpIn(P, e, Q => { const sg = s === 'L' ? -1 : 1; st(Q, { yaw: sg * 0.5 * k, z: 0.12 + (last ? 0.1 * k : 0), lean: 0.25, y: -0.16 }); gL(Q); gR(Q); const up = [0, 0.1, -0.15, 0.05, 0.1][i % 5]; const S_ = SIDE[s], a = [Q[S_.ax], Q[S_.ay], Q[S_.az]]; punch(Q, s, 1.02, up, (i % 3) * 0.08 - 0.08); Q[S_.ax] = lerp(a[0], Q[S_.ax], k); Q[S_.ay] = lerp(a[1], Q[S_.ay], k); Q[S_.az] = lerp(a[2], Q[S_.az], k); if (last && k > 0) Q[C.hy] += 0.05 * k; }); F('rage', 0.8)(P, t, c); };
S('buck', 0.7, 0.3, P => { st(P, { y: -0.3, lean: 0.6 }); A2(P, 0.2, -0.7, 0.6); }, P => { resetPose(P); body(P, 0, -0.25, 0.2, 1.2, PI, 0); P[C.air] = 1; A2(P, 0.15, 0.3, 0.9); feet(P, 0.12, 0.05, -0.25, 1.2); head(P, -0.8); spine(P, -0.2); }, { stick: 0.1 });
S('bite', 0.5, 0.2, P => { st(P, { z: -0.08, lean: -0.15 }); head(P, -0.3); P[C.jaw] = 1; A2(P, 0.3, -0.3, 0.5); grips(P, 0.5); }, P => { st(P, { z: 0.22, lean: 0.5, y: -0.18 }); head(P, -0.45); P[C.jaw] = 0.05; A2(P, 0.1, -0.2, 0.7); grips(P, 0.8); }, { stick: 0.08, follow: P => { st(P, { z: 0.18, lean: 0.45 }); head(P, -0.4, 0.4, 0.2); A2(P, 0.1, -0.2, 0.7); } });
const claw = (s, dur, hit) => { const m = s === 'L' ? mirP : f => f; return [m(P => { st(P, { yaw: -0.5 }); A(P, 'R', 0.6, 0.55, 0.1, 1, -0.5, -0.5); grip(P, 'R', 0.45, 0, 0); wrist(P, 'R', -0.8, 1.5); gL(P); }), m(P => { st(P, { yaw: 0.6, z: 0.15, lean: 0.3 }); A(P, 'R', -0.5, -0.25, 0.8, 1, 0, 0); P[C.awR] = 1; grip(P, 'R', 0.5, 0, 0); wrist(P, 'R', 0.3, 1.5); A(P, 'L', 0.4, -0.5, 0); })]; };
S('claw', 0.4, 0.14, ...claw('R'), { face: 'rage' });

// ---- swordplay (weapon in the right hand)
const sw = (P, x, y, z, wd = 0.8, wt = 0, px = 0.6, py = -1, pz = -0.3) => { A(P, 'R', x, y, z, px, py, pz); P[C.awR] = 1; hold(P, 'R'); wrist(P, 'R', 0, wt, wd); };
const off = (P, k = 1) => { A(P, 'L', 0.45 * k + 0.1, -0.45, -0.3 * k); grip(P, 'L', 0.4); };
S('slash', 0.45, 0.17, P => { st(P, { yaw: -0.6, lean: 0 }); sw(P, 0.6, 0.5, -0.1, -0.2, 0.5, 1, -0.3, 0); A(P, 'L', 0, -0.2, 0.7); },
  P => { st(P, { yaw: 0.5, z: 0.18, lean: 0.3, y: -0.18 }); sw(P, -0.45, -0.15, 0.85, 1.2, 1.5, 1, -0.3, 0); off(P); }, { follow: P => { st(P, { yaw: 0.9, z: 0.18, lean: 0.35, y: -0.2 }); sw(P, -0.75, -0.5, 0.35, 1.2, 1.5, 1, -0.5, 0.5); off(P); }, he: 'i2' });
S('slash2', 0.45, 0.17, P => { st(P, { yaw: 0.7, lean: 0.1 }); sw(P, -0.6, 0.25, 0.35, -0.2, -1, 0.5, -0.5, 1); off(P, 0.5); },
  P => { st(P, { yaw: -0.4, z: 0.18, lean: 0.25, y: -0.18 }); sw(P, 0.35, -0.05, 0.9, 1.2, -0.5, 0.5, -1, 0); A(P, 'L', 0.3, -0.4, 0.2); }, { follow: P => { st(P, { yaw: -0.8, z: 0.16, lean: 0.2, y: -0.18 }); sw(P, 0.9, -0.2, 0.2, 1.2, -0.5); A(P, 'L', 0, -0.4, 0.5); } });
S('thrust', 0.5, 0.2, P => { st(P, { yaw: -0.5, z: -0.12, y: -0.18, lean: 0 }); sw(P, 0.3, -0.35, -0.15, 1.3, 0.5, 0.3, 0, -1); A(P, 'L', -0.1, 0, 0.85); },
  P => { st(P, { yaw: 0.9, z: 0.35, y: -0.3, lean: 0.3, lf: -0.45, rf: 0.75 }); foot(P, 'R', -0.05, 0, 0.8, 0, -0.3); foot(P, 'L', 0.1, 0, -0.4, 0.3, 1.2); punch(P, 'R', 1.05, 0.0, -0.1); hold(P, 'R'); wrist(P, 'R', 0, 1.2, 1.3); A(P, 'L', 0.6, 0.1, -0.6); }, { stick: 0.1 });
S('overhead', 0.75, 0.35, P => { st(P, { y: -0.03, z: -0.08, lean: -0.25 }); sw(P, -0.15, 0.9, -0.25, -0.6, 0, 1, 0, 0.5); A(P, 'L', -0.3, 0.85, -0.2, 1, 0, 0.5); P[C.awL] = 1; hold(P, 'L'); foot(P, 'L', 0.1, 0.15, 0.3); },
  P => { st(P, { y: -0.35, z: 0.22, lean: 0.6, lf: 0.35 }); sw(P, -0.25, 0.05, 0.92, 1.4, 0, 1, -0.5, 0); A(P, 'L', -0.3, 0.0, 0.88, 1, -0.5, 0); P[C.awL] = 1; hold(P, 'L'); P[C.sq] = -0.3; }, { windAt: 0.24, stick: 0.14, face: 'rage' });
X.twirl = (P, t, c) => { const e = env(c.u, 0.1, 0.2); tmpIn(P, e, Q => { st(Q, { y: -0.2, lean: 0.15, side: 0.1 }); sw(Q, 0.95, 0.0 + sin(t * 20) * 0.1, 0.25, 1.3, 1.5); A(Q, 'L', 0.7, 0.2, -0.2); }); const r = clamp((t - 0.1) / 0.65); P[C.spin] = r * TAU * 2 * 0.75 + E.io(r) * TAU * 0.5; P[C.gy] = (bump(t, 0.15, 0.42) + bump(t, 0.45, 0.72)) * 0.2; F('grin', 0.8)(P, t, c); };
S('grab', 0.5, 0.2, P => { st(P, { z: -0.05 }); A2(P, 0.5, -0.2, 0.4); opens(P); }, P => { st(P, { z: 0.2, lean: 0.35 }); A2(P, -0.05, -0.05, 0.92); grips(P, 0.9); }, { stick: 0.15 });
X.hurl = throwK(0.9, 0.45, { two: 1 });
S('body_slam', 1.1, 0.6, P => { st(P, { y: 0.0, lean: -0.25, z: -0.05 }); A2(P, 0.15, 0.95, 0.15, 1, 0, 0); grips(P, 0.9); P[C.gy] = 0.25; head(P, -0.2); },
  P => { st(P, { y: -0.5, z: 0.2, lean: 0.8 }); A2(P, 0.1, -0.2, 0.9, 1, 0, 0); opens(P); P[C.sq] = -0.6; feet(P, 0.22, 0, 0.1, 0, 0.3); }, { windAt: 0.42, stick: 0.18, face: 'rage' });
S('shoot', 0.6, 0.3, (P, R) => { st(P, { yaw: 0.5, lean: 0.05, y: -0.1 }); reach(P, R, 'R', 'mid', 0.25, -0.15, 0.45); A(P, 'L', 0.35, -0.1, 0.9); P[C.awL] = 1; grips(P, 0.8); },
  (P, R) => { st(P, { yaw: 0.5, lean: -0.08, y: -0.1, z: -0.06 }); reach(P, R, 'R', 'mid', 0.25, -0.05, 0.38); A(P, 'L', 0.35, 0.05, 0.88); P[C.awL] = 1; grips(P, 0.8); }, { windAt: 0.25, he: 'o', stick: 0.1, face: 'determined' });

// signature moves, chosen by the fighter's style
const SPECIAL = {
  default: strike(1.4, 0.5, P => { st(P, { y: -0.4, lean: 0.5 }); A2(P, -0.3, -0.3, 0.4, 1, 0, 0); P[C.awL] = P[C.awR] = 1; P[C.glow] = 0.5; head(P, 0.2); },
    P => { resetPose(P); P[C.gy] = 0.15; feet(P, 0.25, 0, 0, 0.5, 0.3); spine(P, -0.25); chest(P, -0.15); head(P, -0.35); A2(P, 0.85, 0.45, 0.2, 0.5, -1, 0); opens(P); wrists(P, -0.8, 1.5); P[C.glow] = 1; P[C.jaw] = 0.9; P[C.sq] = 0.5; }, { windAt: 0.38, stick: 0.4, he: 'o5', post: F('rage') }),
  // Puss: the big pleading eyes, hat in hand
  eyes: hold_((P, t, c) => { hips(P, 0, -0.12, 0); spine(P, 0.12); head(P, -0.3, 0, 0.18 + sin(t * 3) * 0.04); for (const s of 'LR') { reach(P, c.R, s, 'mid', 0.12, -0.5, 0.4); grip(P, s, 0.7); pole(P, s, 1, -0.5, 0); } feet(P, -0.02, 0, 0, 0, -0.2); if (c.fig) c.fig.bigEyes = 1; P[C.ear] = -0.6; }, { in: 0.2, out: 0.15, face: 'pleading' }),
  // a song that calls the birds / a battle cry with arms wide
  song: hold_((P, t, c) => { spine(P, -0.15); chest(P, -0.1); head(P, -0.45, sin(t * 3) * 0.2); A2(P, 0.85, 0.35 + sin(t * 6) * 0.08, 0.2, 0.3, -1, 0); opens(P); wrists(P, -0.3, -1.5); P[C.jaw] = 0.7 + sin(t * 30) * 0.1; foot(P, 'R', 0.05, 0.1, -0.25, 1); P[C.glow] = 0.4; }, { in: 0.25, face: 'awe' }),
  // sudden nap
  nap: K2([[0, null], [0.3, (P, R, c) => { resetPose(P); head(P, 0.5); P[C.shut] = 1; P[C.hy] = -0.2; }], [0.5, (P, R, c) => { resetPose(P); down(P, 0, c); P[C.shut] = 1; P[C.sq] = -0.6; }, 'i'], [1.05, P => { P[C.sq] = 0; P[C.jaw] = 0.4; }], [1.4, null]]),
  // clumsy trip that bowls everyone over
  trip: K2([[0, null], [0.25, P => { st(P, { y: -0.1, lean: 0.5, z: 0.2 }); A2(P, 0.7, 0.4, 0.4); opens(P); foot(P, 'R', 0, 0.4, -0.5, 1); }], [0.5, (P, R) => { resetPose(P); faceDown(P, R); A2(P, 0.5, 0.85, 0.1); P[C.sq] = -0.7; P[C.gz] += 0.3; }, 'i'], [0.9, P => { P[C.sq] = 0; }], [1.4, null]], (P, t, c) => { c.face = t < 0.5 ? 'surprise' : 'pain'; c.faceW = env(c.u); }),
  // whirling haymaker
  haymaker: (() => { const f = strike(1.4, 0.5, P => { st(P, { yaw: -1.0, y: -0.25, lean: 0 }); A(P, 'R', 0.7, 0.1, -0.6, 0.5, -0.5, -1); A(P, 'L', -0.2, 0, 0.9); }, P => { st(P, { yaw: 1.0, y: -0.2, z: 0.3, lean: 0.35 }); punch(P, 'R', 1.05, 0.05); A(P, 'L', 0.6, -0.4, -0.4); P[C.sq] = 0.3; }, { windAt: 0.36, stick: 0.3 }); return (P, t, c) => { f(P, t, c); if (t < 0.36) { const a = t * 26, w = env(t / 0.36, 0.2, 0.2); P[C.ayR] += sin(a) * 0.5 * w; P[C.azR] += cos(a) * 0.5 * w; } F('rage')(P, t, c); }; })(),
  // dashing flourish ending in a pose
  flourish: (() => { const f = K2([[0, null], [0.2, P => { st(P, { y: -0.3, yaw: -0.6 }); sw(P, 0.6, 0.3, -0.2, 0); }], [0.5, P => { st(P, { y: -0.3, z: 0.35, yaw: 0.8, lean: 0.3, lf: -0.4, rf: 0.7 }); sw(P, -0.6, 0.2, 0.8, 1.4, 1.2); A(P, 'L', 0.6, 0.3, -0.5); }, 'o'], [0.8, P => { resetPose(P); sw(P, 0.3, 0.95, 0.1, 0); A(P, 'L', 0.35, -0.7, 0, 1, 0, -0.5); chest(P, -0.15); head(P, -0.25, 0.4); feet(P, 0.15, 0, 0, 0, 0.4); }, 'back'], [1.15, P => { }], [1.4, null]]); return (P, t, c) => { f(P, t, c); P[C.spin] = t < 0.5 ? E.io(clamp((t - 0.15) / 0.33)) * TAU : 0; F(t < 0.7 ? 'determined' : 'smirk', 1)(P, t, c); }; })(),
  // tiny fury: a hopping storm of fists
  fury: (P, t, c) => { c.hits = FURY; X.flurry(P, t, c); P[C.gy] = abs(sin(t * 9)) * 0.4 * env(c.u); },
};
const FURY = [0.2, 0.35, 0.5, 0.65, 0.8, 0.95, 1.1];
function K2(l, post) { return keys(l, { post }); }
for (const k in SPECIAL) if (SPECIAL[k]) SPECIAL[k].full = 1;
X.special = (P, t, c) => (SPECIAL[c.R.style.special] || SPECIAL.default)(P, t, c);
X.special.keyed = true; X.special.full = 1; X.special.forceFace = 1;
// non-keyed specials ignore the cache; keyed ones need it, which `keyed` on the wrapper provides.

// ---- defence and reactions
X.windup = K2([[0, null], [0.3, P => { st(P, { yaw: -0.8, z: -0.12, y: -0.18, lean: -0.1 }); A(P, 'R', 0.55, 0.25, -0.5, 0.6, -0.6, -1); A(P, 'L', -0.2, -0.05, 0.85); P[C.awL] = 1; grip(P, 'L', 0.3); }, 'back'], [0.55, P => { P[C.sy] -= 0.1; P[C.azR] -= 0.08; }]], (P, t, c) => { P[C.hx] += sin(t * 60) * 0.008 * c.u; F('angry', 1)(P, t, c); });
X.windup_heavy = K2([[0, null], [0.45, P => { st(P, { y: -0.05, z: -0.12, lean: -0.35 }); A2(P, 0.25, 0.9, -0.3, 1, 0, 0.5); fists(P); head(P, 0.25); feet(P, 0.2, 0, 0, 0, 0.3); shrug(P, 0.2); }, 'back'], [0.85, P => { P[C.sx] -= 0.08; P[C.hy] -= 0.08; }]], (P, t, c) => { const j = sin(t * 55) * 0.012 * c.u; P[C.hx] += j; P[C.axL] += j * 2; P[C.axR] -= j * 2; P[C.glow] = c.u * 0.25; F('rage', 1)(P, t, c); });
X.block = hold_(P => { st(P, { y: -0.2, z: -0.1, lean: 0.2 }); A(P, 'L', -0.3, 0.05, 0.5, 0.3, -1, 0.3); A(P, 'R', -0.3, -0.05, 0.55, 0.3, -1, 0.3); P[C.awL] = P[C.awR] = 1; shrug(P, 0.2, 0.2); }, { in: 0.15, out: 0.4, ease: 'o', face: 'effort', faceW: 0.7 });
X.parry = K2([[0, null], [0.25, P => { st(P, { yaw: 0.3 }); sw(P, -0.3, 0.0, 0.6, 0.2, 0.5); gL(P); }, 'o'], [0.5, P => { st(P, { yaw: -0.4, z: -0.05 }); sw(P, 0.6, 0.25, 0.55, 0.3, -0.5); gL(P); }, 'o'], [1, null]].map(([t, ...r]) => [t * 0.4, ...r]), F('determined'));
const dodge = (x, z) => hold_(P => { st(P, { x: x * 0.35, z: z * 0.3, y: -0.3, lean: z < 0 ? -0.3 : 0.2, side: -x * 0.45 }); gL(P); gR(P); P[C.fxL] += Math.max(0, x) * 0.3; P[C.fxR] += Math.max(0, -x) * 0.3; if (z < 0) { foot(P, 'R', 0.1, 0, -0.55, 0, 0.5); foot(P, 'L', 0.1, 0.12, 0.15, 0.3); } }, { in: 0.25, out: 0.45, ease: 'o' });
X.dodge = dodge(0, -1); X.dodge_l = dodge(1, 0); X.dodge_r = dodge(-1, 0);
X.taunt = hold_((P, t, c) => { const s = c.R.style, w = sin(t * 12);
  if (s.stance === 'swagger' || s.stance === 'preen' || s.fight === 'fence') { st(P, { y: -0.03, yaw: 0.6, lean: -0.08 }); reach(P, c.R, 'L', 'back', 0.1, 0, 0); A(P, 'R', -0.3, -0.2, 0.8); grip(P, 'R', 0.3 + 0.5 * (w * 0.5 + 0.5), 0); wrist(P, 'R', 0.5 + w * 0.4, -1.6); head(P, -0.15, -0.5, 0.1); }
  else if (c.R.wide > 0.5 || s.fight === 'brute') { st(P, { y: -0.08, lean: -0.15 }); const k = Math.max(0, w), k2 = Math.max(0, -w); reach(P, c.R, 'L', 'chest', 0.2, 0, 0.05 + k * 0.25); reach(P, c.R, 'R', 'chest', 0.2, 0, 0.05 + k2 * 0.25); poles(P, 1, -0.3, 0); fists(P); head(P, -0.3); P[C.jaw] = 0.7; }
  else if (s.fight === 'kungfu') { fight(P, t, c); grip(P, 'L', 0.2 + 0.6 * (w * 0.5 + 0.5)); wrist(P, 'L', w * 0.5, -1.6); }
  else { st(P, { y: -0.1, lean: 0.2 }); for (const sd of 'LR') { reach(P, c.R, sd, 'ear', 0.25, 0.1, 0.2); grip(P, sd, 0.1 + 0.3 * (w * 0.5 + 0.5)); pole(P, sd, 1, -0.3, 0); wrist(P, sd, w * 0.4, 1.5); } P[C.hrz] = sin(t * 10) * 0.15; P[C.hx] = sin(t * 10) * 0.06; P[C.tongue] = 0.8; P[C.jaw] = 0.4; } }, { in: 0.15, out: 0.2, face: 'smirk' });
const hit = (k, dir = 1) => (P, t, c) => { const u = c.u, e = (u < 0.15 ? E.o(u / 0.15) : 1 - E.io((u - 0.15) / 0.85)) * k; P[C.hz] -= 0.12 * e * dir; P[C.hy] -= 0.08 * e; P[C.sx] -= 0.35 * e * dir; P[C.cx] -= 0.15 * e * dir; P[C.nx] -= 0.4 * e * dir; P[C.sy] += 0.3 * e; P[C.ny] += 0.3 * e; P[C.sz] += 0.1 * e;
  for (const s of 'LR') { const S_ = SIDE[s]; P[S_.ax] += 0.35 * e; P[S_.ay] += 0.25 * e; P[S_.az] += 0.2 * e * dir; P[S_.cu] = lerp(P[S_.cu], 0.2, Math.min(1, e)); } P[C.fzL] += 0.1 * e * dir; P[C.fyL] += 0.08 * Math.max(0, e - 0.5); P[C.sq] -= 0.3 * e * (u < 0.3 ? 1 : 0); P[C.jaw] = Math.max(P[C.jaw], 0.5 * e); c.face = 'pain'; c.faceW = Math.min(1, e * 1.5); };
X.hit = hit(1); X.hit_heavy = hit(1.7); X.hit_back = hit(1.1, -1);
X.stagger = (P, t, c) => { const u = c.u, e = env(u, 0.1, 0.4), s = sin(u * PI * 3); P[C.hz] -= 0.25 * e; P[C.hy] -= 0.12 * e; P[C.sx] -= 0.3 * e; P[C.sz] += s * 0.2 * e; P[C.nx] += 0.2 * e * (u > 0.3 ? 1 : -1); P[C.nz] -= s * 0.2 * e; for (const [sd, k] of [['L', 1], ['R', -1]]) { const S_ = SIDE[sd]; P[S_.ax] = lerp(P[S_.ax], 0.7, e); P[S_.ay] = lerp(P[S_.ay], -0.1 + s * k * 0.4, e); P[S_.az] = lerp(P[S_.az], 0.2, e); P[S_.fz] -= (0.2 + 0.15 * s * k) * e; P[S_.fy] += Math.max(0, s * k) * 0.15 * e; } c.face = 'dizzy'; c.faceW = e; };
X.bonk = (P, t, c) => { const u = c.u, e = env(u, 0.06, 0.35), b = Math.exp(-u * 6); P[C.sq] = -1.3 * b * (u < 0.05 ? u / 0.05 : 1) + sin(u * 30) * 0.3 * b; P[C.hy] -= 0.2 * e; P[C.shrugL] = P[C.shrugR] = 0.35 * e; P[C.nx] = 0.1; P[C.nz] = sin(u * 25) * 0.25 * e; for (const s of 'LR') { const S_ = SIDE[s]; P[S_.ax] = lerp(P[S_.ax], 0.6, e); P[S_.ay] = lerp(P[S_.ay], -0.5, e); P[S_.cu] = 0; P[SIDE[s].kn] = -0.5 * e; P[S_.fw] = -0.3 * e; P[S_.fx] += 0.1 * e; } c.face = u < 0.3 ? 'pain' : 'dizzy'; c.faceW = e; };

// knockdowns end in the `down` pose family
const flat = (o = {}) => (P, R, c) => { resetPose(P); down(P, 0, c); if (o.z) P[C.gz] += o.z; P[C.shut] = o.shut ?? 0; };
const koPost = (P, t, c) => { c.face = c.u < 0.4 ? 'pain' : 'dizzy'; c.faceW = 1; if (c.name && c.name.startsWith('ko') && c.u > 0.6) { c.face = 'sleep'; } };
const kd = (list) => Object.assign(keys(list, { norm: true, post: koPost }), { full: 1, forceFace: 1 });
const reel = P => { hips(P, 0, -0.1, -0.2); spine(P, -0.4, 0.2); head(P, -0.5); A2(P, 0.6, 0.2, 0.5); opens(P); foot(P, 'L', 0.1, 0.25, 0.3, 0.2); };
const bounce = [[0.72, P => { P[C.gy] += 0.08; P[C.sq] = 0; P[C.fyL] += 0.15; P[C.fyR] += 0.2; }, 'o'], [0.86, P => { P[C.gy] -= 0.08; P[C.fyL] -= 0.15; P[C.fyR] -= 0.2; }, 'i']];
X.knockdown = kd([[0, null], [0.2, reel, 'o'], [0.42, P => { body(P, 0, -0.45, -0.2, -0.8); P[C.air] = 1; hips(P); feet(P, 0.1, 0.3, 0.4, 0.3); }, 'i'], [0.6, (P, R, c) => { flat()(P, R, c); P[C.sq] = -0.5; }, 'i'], ...bounce, [1, flat()]]);
X.ko = kd([[0, null], [0.15, reel, 'o'], [0.35, P => { hips(P, 0, -0.3, -0.1); spine(P, 0.3, -0.2, 0.2); head(P, 0.4, 0, 0.4); A2(P, 0.3, -0.9, 0.2); P[C.knL] = P[C.knR] = -0.4; foot(P, 'L', 0.1, 0, 0.1); }], [0.62, (P, R, c) => { flat({ shut: 1 })(P, R, c); P[C.sq] = -0.5; }, 'i'], ...bounce, [1, flat({ shut: 1 })]]);
X.ko_spin = kd([[0, null], [0.6, P => { resetPose(P); hips(P, 0, -0.15, 0); A2(P, 0.8, 0.1, 0); head(P, -0.3, 0, 0.3); opens(P); P[C.grz] = 0.15; }, 'lin'], [0.82, (P, R, c) => { flat({ shut: 1 })(P, R, c); P[C.sq] = -0.5; }, 'i'], [0.92, P => { P[C.gy] += 0.06; P[C.sq] = 0; }, 'o'], [1, flat({ shut: 1 }), 'i']]);
{ const f = X.ko_spin; X.ko_spin = Object.assign((P, t, c) => { f(P, t, c); P[C.spin] = E.o(clamp(c.u / 0.8)) * TAU * 2; }, f, { keyed: true }); }
const fly = (h, spinAx, turns) => { const f = kd([[0, reel], [0.3, P => { resetPose(P); P[C.air] = 1; body(P, 0, h, -0.2, -1.2); spine(P, -0.3); head(P, -0.3); A2(P, 0.7, 0.5, 0.3); opens(P); foot(P, 'L', 0.2, 0.3, 0.3, 0.5); foot(P, 'R', 0.2, 0.1, 0.1, 0.5); }, 'o'], [0.68, (P, R, c) => { flat()(P, R, c); P[C.sq] = -0.8; }, 'i2'], [0.8, P => { P[C.gy] += 0.15; P[C.sq] = 0; }, 'o'], [0.92, flat(), 'i'], [1, flat()]]);
  return Object.assign((P, t, c) => { f(P, t, c); if ((c.a?.mode === 'fixed' || c.a?.f) && c.u < 0.68) P[C.gy] *= 0.2; if (turns) P[C[spinAx]] += (spinAx === 'grx' ? -1 : 1) * E.io(clamp(c.u / 0.68)) * TAU * turns; }, { full: 1, forceFace: 1, keyed: true }); };
X.launched = fly(1.6, 'grx', 1); X.thrown = fly(0.9, 'gry', 1);
X.flatten = Object.assign(keys([[0, null], [0.08, P => { resetPose(P); A2(P, 0.95, 0, 0); opens(P); feet(P, 0.35, 0, 0, 0, 1.2); P[C.sq] = -4; }, 'o'], [0.2, P => { P[C.sq] = -3.6; }], [1, P => { P[C.axL] = P[C.axR] = 0.93; }]], { norm: true, post: (P, t, c) => { c.face = 'dizzy'; } }), { full: 1 });
export default X;
