// Every clip in CLIPS: captured motion, authored motion, or one shaped by the other.
import { B, SIDE, clamp, mix, smooth, wobble, qlerp, qeuler, qbasis, qinvmul, qinvrot } from './rig.js';
import { holdOf } from './holds.js';
import { L, R, ease, out3, in3, env, hit, pulse, keys, osc, sin, cos, TAU } from './poser.js';

// ------------------------------------------------------------ manner
export const MANNER = {
  base: { idle: ['idle', 'idle2', 'idle3', 'idle4'], gaits: [['walkSlow', 0.9], ['walk', 1.5], ['walkFast', 2.2], ['jog', 2.8], ['jog2', 3.5], ['run', 5.6]] },
  f: { idle: ['idle', 'idle2', 'wait'], gaits: [['walk', 1.3], ['walkFast', 1.8], ['jog', 2.5], ['jog2', 3.4], ['run', 5.6]] },
  heavy: { arms: 0.06, swagger: 0.05, chest: 0.03 },
  big: { arms: 0.1, chest: 0.05, swagger: 0.04 },
  kid: { breath: 1.3, glance: 1.3 },
  phil: { idle: 'idle3', gaits: [['walkSlow', 0.9], ['walkCool', 1.5], ['walkFast', 2.2], ['jog', 2.8], ['jog2', 3.5], ['run', 5.6]], chest: 0.05, chin: 0.04, cock: 0.03, arms: 0.05, swagger: 0.06, glance: 0.8, sit: 'sitRelax', dance: 'danceCool', talk: { talk: ['talkCool', 'talk'], proud: 'talkCool' }, rest: { smileL: 0.12 } },
  stu: { idle: 'idle4', slouch: 0.07, shoulders: 0.07, round: 0.05, arms: -0.03, glance: 1.4, breath: 1.25, chat: 1.15, sit: 'sit', dance: 'dance', talk: { talk: ['talkNervous', 'talk2'] }, rest: { browIn: 0.25 } },
  alan: { idle: 'idle2', gaits: [['walkSlow', 0.9], ['walk2', 1.3], ['walk', 1.9], ['jog', 2.8], ['jog2', 3.6], ['run', 5.6]], chin: -0.04, cock: -0.05, chest: 0.06, swagger: 0.08, glance: 0.7, chat: 1.1, dance: 'danceSilly', talk: { talk: ['talk3', 'talkExcited2'] }, rest: { browUp: 0.15, open: 0.04 } },
  chow: { chest: 0.08, chin: 0.1, chat: 1.3, swagger: 0.08, talk: { talk: 'talkExcited' }, rest: { smileL: 0.3, smileR: 0.2 } },
  champ: { arms: 0.14, chest: 0.08, chin: -0.05, rest: { browDown: 0.3 } },
  leonard: { arms: 0.12, glance: 0.6, rest: { browDown: 0.25 } },
  eddie: { chat: 1.3, talk: { talk: 'talkProud' }, rest: { smileL: 0.35, smileR: 0.35 } },
  melissa: { chin: 0.05, rest: { browDown: 0.2, press: 0.2 } },
  old: { slouch: 0.1, shoulders: 0.03, round: 0.06, glance: 0.7, gaits: [['walkSlow', 0.9], ['walk', 1.6], ['walkFast', 2.4], ['jog', 3], ['jog2', 3.8], ['run', 5.6]] },
  tracy: { rest: { smileL: 0.15, smileR: 0.15 } },
  jade: { cock: 0.03, rest: { smileL: 0.25, smileR: 0.25 } },
  sid: { chest: 0.05, chin: 0.05, glance: 0.7, talk: { talk: 'talkProud' } },
  linda: { rest: { smileL: 0.2, smileR: 0.2 } },
  thug1: { arms: 0.08, rest: { browDown: 0.35 } },
  thug2: { arms: 0.06, rest: { browDown: 0.35 } },
  bodyguard: { arms: 0.14, glance: 0.6, rest: { browDown: 0.3 } },
  franklin: { chest: 0.06, chin: 0.04, glance: 0.7, rest: { smileL: 0.2 } },
  garden: { chest: 0.04, rest: { browDown: 0.2 } },
  otherdoug: { swagger: 0.06, talk: { talk: 'talkCool' }, rest: { smileL: 0.2, smileR: 0.1 } },
  oddball: { slouch: 0.08, shoulders: 0.06, talk: { talk: 'talkNervous' }, rest: { browIn: 0.3, smileL: 0.2, smileR: 0.2 } },
  minister: { slouch: 0.05, talk: { talk: 'talkCalm' }, rest: { smileL: 0.2, smileR: 0.2 } },
  felix: { slouch: 0.1 },
  doug: { idle: 'idle', chest: 0.02, sit: 'sit', talk: { talk: 'talkCalm' }, rest: { smileL: 0.15, smileR: 0.15 } },
};
export const TALK = { talk: ['talk', 'talk2', 'talk3'], calm: 'talkCalm', excited: ['talkExcited', 'talkExcited2'], angry: ['talkAngry', 'talkAngry2'], nervous: 'talkNervous', sad: 'talkSad', proud: 'talkProud', drunk: 'talkDrunk', sing: 'talkExcited' };

export { HOLDS, holdOf } from './holds.js';

// ------------------------------------------------------------ clips
export const ACTS = {};
const A = (name, d) => (ACTS[name] = d);
export const FIDGETS = ['look_around', 'check_watch', 'rub_head', 'sigh', 'think', 'check_pockets'];

// hand orientations, in (out, up, forward)
const H = (f, n, g, e) => ({ f, n, g, e });
const IN = H([0, 0, 1], [-1, 0, 0], 'relax');
const UP = H([-0.2, 0, 1], [0, 1, 0], 'open');
const DN = H([-0.2, 0, 1], [0, -1, 0], 'relax');
const FW = H([0, 1, 0.1], [0, 0, 1], 'open');
const BK = H([0, 1, 0.1], [0, 0, -1], 'relax');
const CUPH = H([-0.3, 0, 1], [-1, 0, -0.2], 'hold');
const FIST = H([0, 0, 1], [-0.3, -1, 0], 'fist');
const GUARD = H([-0.2, 0.8, 0.6], [-1, 0, -0.3], 'fist', [0.3, -1, 0]);
const o = (base, x) => Object.assign({}, base, x);
const sg = s => (s ? -1 : 1);           // turn toward this side
const tw = s => -sg(s);                 // turn that brings this shoulder forward
const stand = c => c.kind === 'stand' && !c.layer && !c.moving;
const E1 = (u, a = 0.2, b = 0.8) => env(u, 0, a, b, 1);
const cyc = (t, sec) => (((t / sec) % 1) + 1) % 1;
const HALF = Math.PI / 2;

// ------------------------------------------------------------ shared shapes
function crossed(c) {
  c.reach(L, 'c', -0.1, -0.2, 0.22, H([-1, 0.1, -0.2], [0, 0.2, -1], 'relax', [0.6, -1, 0.3]));
  c.reach(R, 'c', -0.12, -0.16, 0.25, H([-1, 0.15, -0.3], [0, 0, -1], 'relax', [0.6, -1, 0.3]));
}
function onHips(c) { c.both('p', 0.2, 0.1, 0.02, H([-0.3, -0.6, 0.7], [-1, 0, -0.2], 'relax', [1, 0.1, -0.4])); }
function cuffs(c) {
  const y = c.kind === 'sit' ? 0.1 : -0.06, z = c.kind === 'sit' ? 0.3 : 0.22;
  c.both('p', 0.035, y, z, H([-0.2, -0.7, 0.7], [-1, 0, 0], 'relax', [0.6, -0.5, -0.6]));
}
export function phoneUp(c, s, t) {
  c.head(0.05, 0, sg(s) * 0.1);
  c.reach(s, 'h', 0.1, -0.1, -0.01, H([0, 0.85, -0.5], [-1, 0, 0], 'loose', [0.5, -1, 0.3]));
}
// Holds a broad or two-handed thing in front of the chest. The item's frame is left on the animator.
const hold2 = { f: [0, 0, 1], n: [0, 1, 0], g: 'loose', e: [0.6, -1, -0.3], w: 1, of: 'w', ef: 'c' };
const ctr = [0, 0, 0], fw = [0, 0, 0];
export function bothHands(c, s, Hd, w, dy = 0, dz = 0, read = false) {
  const an = c.anim, b = Hd.b;
  c.point(ctr, 'c', -1, 0, Hd.at[1] + dy, Hd.at[2] + dz);
  c.vec(fw, 'c', -1, [0, 0, 1]); let fx = fw[0], fz = fw[2]; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
  const rx = fz, rz = -fx; // the figure's left
  // keep clear of the belly
  const need = (Hd.up ? -b[2] : 0.02) + 0.06; ctr[0] += fx * need * 0.5; ctr[2] += fz * need * 0.5;
  // item up (Y) and face (Z)
  let Y, Z;
  if (Hd.up) { Y = [fx * 0.25, 1, fz * 0.25]; Z = [fx, -0.25, fz]; }
  else { const out = Hd.face && !read, t = out ? 0.25 : 0.75, d = out ? 1 : -1; Z = [fx * Math.cos(t) * d, Math.sin(t), fz * Math.cos(t) * d]; Y = [-fx * Math.sin(t) * d, Math.cos(t), -fz * Math.sin(t) * d]; }
  const n3 = v => { const m = Math.hypot(v[0], v[1], v[2]); v[0] /= m; v[1] /= m; v[2] /= m; return v; }; n3(Y); n3(Z);
  const X = [Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]];
  const my = (b[1] + b[4]) / 2, mx = (b[0] + b[3]) / 2;
  const o = (an.itemAt ||= { p: [0, 0, 0], lp: [0, 0, 0], q: new Float32Array(4), lq: new Float32Array(4), s: 0, w: 0 });
  for (let i = 0; i < 3; i++) o.p[i] = ctr[i] - Y[i] * my - X[i] * mx;
  qbasis(o.q, 0, X[0], X[1], X[2], Y[0], Y[1], Y[2], Z[0], Z[1], Z[2]);
  o.s = s; o.w = w * c.w;
  hold2.w = w; hold2.g = Hd.g;
  for (const h of [L, R]) {
    const g = sg(h);
    if (Hd.up) {
      const d = (h === s ? 0.02 : -0.04), side = Math.min(0.09, (b[3] - b[0]) * (Hd.id === 'bouquet' ? 0.1 : 0.4));
      hold2.f = [fx - g * rx * 0.5, 0, fz - g * rz * 0.5]; hold2.n = [-g * rx, 0.2, -g * rz];
      // solveHand mirrors by side
      hold2.f[0] *= g; hold2.n[0] *= g;
      c.to(h, o.p[0] + rx * g * side + Y[0] * d, o.p[1] + d, o.p[2] + rz * g * side + Y[2] * d, hold2);
    } else {
      // which edge of the item is on this side
      const e = (X[0] * rx + X[2] * rz) * g > 0 ? b[3] - 0.03 : b[0] + 0.03, v = mix(b[1], b[4], 0.35);
      const px = o.p[0] + X[0] * e + Y[0] * v - Z[0] * 0.01, py = o.p[1] + X[1] * e + Y[1] * v - Z[1] * 0.01, pz = o.p[2] + X[2] * e + Y[2] * v - Z[2] * 0.01;
      const inw = [-g * rx, 0, -g * rz];
      hold2.f = [(Y[0] + inw[0] * 0.6) * g, Y[1], Y[2] + inw[2] * 0.6]; hold2.n = [(Z[0] + inw[0] * 0.5) * g, Z[1], Z[2] + inw[2] * 0.5];
      c.to(h, px, py, pz, hold2);
    }
  }
  // remembered in the hand's frame, so that it follows later turns of the chest
  const r = c.rig, hb = SIDE[s].hand;
  qinvrot(o.lp, 0, r.wq, hb * 4, o.p[0] - r.wp[hb * 3], o.p[1] - r.wp[hb * 3 + 1], o.p[2] - r.wp[hb * 3 + 2]);
  qinvmul(o.lq, 0, r.wq, hb * 4, o.q, 0);
}
function carryBox(c) { c.both('c', 0.2, -0.3, 0.36, H([0, 0, 1], [-1, 0.3, 0], 'loose')); }
function pushArms(c) { for (const s of [L, R]) c.to(s, sg(s) * 0.22 * c.k, 1.05 * c.k, c.hipZ + 0.75 * c.k, H([0, 1, 0.3], [0, -0.3, 1], 'flat', [0.6, -1, 0])); }
// Tips the whole trunk forward over the feet.
function tip(c, a, drop = 0) { const r = c.rig; c.plant(); r.wp[1] -= drop * c.k; r.bend(B.hips, a, 0, 0); c.settle(); }
function baby(c, t, rock = 0) {
  const p = c.anim.chestAt || [0, 1, 0.28], m = p.baby || { w: 0.085, front: 0.12 }, pad = c.a?.marks?.carrier ? 0.02 : 0.005;
  c.on(L, B.upperChest, p[0] + 0.02, p[1] - 0.005 - pad, p[2] + 0.04, H([-1, 0, 0.5], [0, 1, 0], 'relax', [0.7, -1, -0.2]));
  c.on(R, B.upperChest, p[0] - m.w * 0.55, p[1] + 0.12 + rock * 0.01, p[2] + m.front * 0.85 + pad, H([-1, 0.2, 0.35], [-0.4, 0, -1], 'relax', [0.8, -1, 0]));
}
function guard(c, t = 0) {
  c.reach(L, 'c', 0.1, 0.08 + osc(t, 1.5) * 0.01, 0.36, GUARD); c.reach(R, 'c', 0.1, 0.06, 0.24, GUARD);
}
function plead(c, t, k = 1) {
  const b = osc(t, 2.2) * 0.025 * k;
  c.both('c', 0.02, -0.12 + b, 0.3, H([0, 0.8, 0.6], [-1, 0, 0], 'flat', [0.6, -1, 0]));
}
function clapHands(c, t) {
  const g = Math.abs(sin(t * Math.PI * 3.2)) * 0.09 + 0.012;
  c.both('c', g, -0.14, 0.32, H([-0.1, 0.6, 0.8], [-1, 0, 0], 'flat', [0.8, -1, 0]));
}
function cheerArms(c, t) {
  for (const s of [L, R]) { const b = osc(t, 2.4, s * 0.3); c.reach(s, 'c', 0.3 + b * 0.03, 0.42 + b * 0.08, 0.12, H([0.2, 1, 0], [0, 0, 1], 'fist', [1, -0.3, 0])); }
}
function handsUp(c) { c.both('c', 0.36, 0.3, 0.08, H([0, 1, 0], [0, 0, 1], 'open', [1, -0.6, 0])); }
function aimArms(c, s = R) {
  c.reach(s, 'c', 0.06, -0.02, 0.55, H([0, 0, 1], [-1, 0, 0], 'trigger', [0.5, -1, 0]));
  c.reach(1 - s, 'c', -0.02, -0.05, 0.52, H([-0.3, 0, 1], [-1, 0.4, 0], 'hold', [0.5, -1, 0]));
}
export function toMouth(c, s, w, tip = 0, dz = 0.1, dy = -0.1) {
  c.reach(s, 'h', 0.03, dy + tip * 0.04, dz, { f: [-0.6, 0.3 * tip, 0.8], n: [-0.8, 0, -0.6], g: 'hold', e: [0.6, -1, 0.2], w });
}
// Lowers into a crouch over planted feet.
function squat(c, d, lean = 0.3) { if (!stand(c) && c.kind !== 'low') { c.spine(lean * 0.5); return; } c.hips(0, -d, -d * 0.4, lean * 0.5); c.settle(); c.spine(lean * 0.6); }
function shift(c, x, y, z, fwd = 0, turn = 0, tilt = 0) { if (stand(c)) { c.hips(x, y, z, fwd, turn, tilt); c.settle(); } }

// Lying on the back (or front) with the head behind the origin.
const floorHand = (c, s, x, y, z, f, n) => c.to(s, x, y, z, { f, n, g: 'relax', e: [1, 0.2, 0], ef: 'w' });
function lie(c, y, front = false, sprawl = 0, limbs = true) {
  const k = c.k, F = c.F, lift = (front ? Math.max(0.14 * k, F.belly * 0.85) : Math.max(0.11 * k, F.back * 0.85));
  c.air = true; c.look = 0;
  c.root(0, y + lift, 0.05, front ? HALF : -HALF, front ? Math.PI : 0, 0); c.neutral(1.3);
  const hy = y + 0.04, w = F.shoulderW;
  if (front) {
    c.head(-0.3, 1.3, 0);
    c.leg(L, 0, 0.3, 0); c.leg(R, 0, 0.1, 0.25);
    for (const s of [L, R]) c.rig.twist(SIDE[s].foot, 1.0, 0, 0);
    // face down and turned about, the left side is at -X
    if (limbs) { floorHand(c, L, -(w + 0.22 * k), hy, -0.85 * k, [-0.5, 0, -1], [0, -1, 0]); floorHand(c, R, w + 0.12 * k, hy, 0.05 * k, [0.2, 0, 1], [0, -1, 0]); }
  } else {
    c.head(0.12, 0.35 * sprawl + 0.1, 0);
    c.leg(L, 0, 0.1 + sprawl * 0.15, 0.05); c.leg(R, 0.03 + sprawl * 0.35, 0.12 + sprawl * 0.2, 0.06 + sprawl * 0.7);
    for (const s of [L, R]) c.rig.twist(SIDE[s].foot, 0.4, 0, 0);
    if (limbs) {
      floorHand(c, L, w + mix(0.12, 0.4, sprawl) * k, hy, mix(0.08, -0.75, sprawl) * k, [mix(0.2, 0.3, sprawl), 0, mix(1, -1, sprawl) || 0.1], [0, 1, 0]);
      floorHand(c, R, -(w + mix(0.1, 0.35, sprawl) * k), hy, mix(0.1, -0.2, sprawl) * k, [0.4, 0, 1], [0, 1, 0]);
    }
  }
  c.grip(L, 'relax'); c.grip(R, 'relax');
}
// Blends from the standing pose on the rig toward lying. f 0..1.
const tmpA = { q: new Float32Array(88), p: new Float32Array(3) };
const keep = r => { tmpA.q.set(r.q.subarray(0, 88)); tmpA.p.set(r.wp.subarray(0, 3)); };
function fallTo(c, f, y, front, sprawl, buckle = 0) {
  const r = c.rig;
  if (f <= 0) return;
  keep(r); lie(c, y, front, sprawl);
  if (f >= 1) return;
  // legs give way first, then the trunk topples
  const drop = out3(f * 1.3), tip = in3(f) * 0.6 + ease(f) * 0.4;
  for (let i = 0; i < 22; i++) qlerp(r.q, i * 4, tmpA.q, i * 4, r.q, i * 4, i === 0 ? tip : ease(f));
  r.wp[0] = mix(tmpA.p[0], r.wp[0], f); r.wp[1] = mix(tmpA.p[1], r.wp[1], drop); r.wp[2] = mix(tmpA.p[2], r.wp[2], f);
  r.fk(0, 22);
  const b = sin(f * Math.PI) * buckle;
  if (b > 0.01) { c.spine(b * 0.5); for (const s of [L, R]) c.leg(s, b * 0.9, 0, b * 1.3); }
}
// From lying face down: up onto hands and knees, round, and onto the feet.
function riseFront(c, u, y) {
  const r = c.rig, k = c.k;
  if (u >= 1) return;
  keep(r);
  const a = ease(u / 0.4), b = ease((u - 0.35) / 0.65);
  lie(c, y, true, 0, a < 0.5);
  if (a > 0) {
    const y0 = r.wp[1];
    c.root(0, mix(y0, y + 0.55 * k, a), mix(0.05, -0.25, a), mix(HALF, 1.35, a), Math.PI); c.neutral(1.3);
    c.head(-0.3 - 0.3 * a, 1.3 * (1 - a), 0);
    for (const s of [L, R]) { c.leg(s, 1.35 * a, 0.1, 1.5 * a); c.arm(s, 1.35 * a, 0.1); }
  }
  if (b > 0) {
    // turn about while coming upright
    const turn = Math.PI * (1 - b), pitch = mix(1.35, 0, ease(b * 1.3));
    for (let i = 1; i < 22; i++) qlerp(r.q, i * 4, r.q, i * 4, tmpA.q, i * 4, b);
    qeuler(r.q, 0, pitch, turn, 0); if (b > 0.8) qlerp(r.q, 0, r.q, 0, tmpA.q, 0, (b - 0.8) / 0.2);
    for (let i = 0; i < 3; i++) r.wp[i] = mix(r.wp[i], tmpA.p[i], b);
    r.fk(0, 22);
  }
  c.air = b < 0.8; c.look = b;
}

// ------------------------------------------------------------ moving
A('idle', {});
A('idle_tired', { src: 'idle', talk: 0.6, fn(c, t) { c.spine(0.22); c.head(0.16 + osc(t, 0.2) * 0.03); c.shrug(-0.08, 0.14); c.emote('tired', 0.5); } });
A('idle_nervous', { src: 'nervous', talk: 0.8, fn(c, t) { c.head(0, wobble(t * 1.3, c.seed) * 0.3); c.shrug(0.06, 0.05); } });
A('idle_cool', { src: 'listen2', talk: 0.8, fn(c) { shift(c, 0.04, -0.01, 0, 0, 0, -0.05); c.spine(-0.06, 0, 0.06); c.head(-0.06, 0, 0.06); c.reach(R, 'p', 0.17, -0.02, 0.1, H([-0.3, -1, 0.2], [-0.5, 0, -1], 'loose', [1, 0, -0.3])); } });
A('idle_drunk', { src: 'sway', talk: 0.7 });
A('walk', { gait: true });
A('jog', { gait: true });
A('run', { gait: true });
A('walk_back', { gait: true, back: true });
A('walk_tired', { gait: true, src: 'walkSlow', still: 'idle_tired', until: 2.6, max: 2, fn(c) { c.spine(0.14); c.head(0.12); c.shrug(-0.05, 0.08); } });
A('walk_drunk', { gait: true, src: 'drunk', still: 'idle_drunk', max: 2.2 });
A('run_panic', { gait: true, src: 'runPanic', still: 'panic', fn(c, t) { c.emote('scared', 0.9); c.spine(-0.08); for (const s of [L, R]) c.reach(s, 'c', 0.32, 0.3 + osc(t, 4, s * 0.5) * 0.08, 0.1, { f: [0.2, 1, 0], n: [0, 0, 1], g: 'spread', e: [1, -0.5, 0], w: 0.85 }); } });
// A tiptoeing cartoon sneak, more upright than a soldier's crawl.
const sneakArms = (c, t) => { c.spine(0.3); c.head(-0.25, wobble(t, c.seed) * 0.3); c.shrug(0.1); c.both('c', 0.2, -0.12, 0.3, H([0, -0.5, 1], [0, -1, -0.4], 'claw', [0.8, -0.6, -0.2])); };
A('sneak', { gait: true, src: 'walk', still: 'sneak_idle', max: 2, fn(c, t) { tip(c, 0.1, 0.12); sneakArms(c, t); } });
A('sneak_idle', { talk: 0.3, fn(c, t) { shift(c, 0, -0.12, -0.03); sneakArms(c, t); } });
A('limp', { gait: true, src: 'limp', max: 2.2 });
A('carry_walk', { gait: true, src: 'walk', still: 'carry', fn(c) { c.spine(-0.08); carryBox(c); } });
A('carry', { walkKeep: true, fn(c) { c.spine(-0.08 * c.w); carryBox(c); } });
A('push', { gait: true, src: 'walkSlow', still: 'push_still', max: 2.5, fn(c) { tip(c, 0.4, 0.08); c.spine(0.3); c.head(-0.55); pushArms(c); c.emote('strain', 0.7); } });
A('push_still', { look: 0.3, fn(c, t) { if (stand(c)) { c.plant(); c.step(L, 0.03, 0, 0.2); c.step(R, 0.03, 0, -0.3); c.hips(0, -0.12, 0.05 + osc(t, 0.7) * 0.02, 0.4); c.settle(); } c.spine(0.35); c.head(-0.55); pushArms(c); c.emote('strain', 0.6); } });
const dragArms = c => { if (c.moving) tip(c, -0.2, 0.1); c.spine(-0.2); c.head(0.3); c.both('c', 0.15, -0.35, 0.45, H([0, -0.2, 1], [-1, 0, 0], 'fist')); c.emote('strain', 0.7); };
A('drag', { gait: true, src: 'walkSlow', back: true, still: 'drag_still', max: 2.2, fn: dragArms });
A('drag_still', { look: 0.3, fn(c, t) { if (stand(c)) { c.plant(); c.step(L, 0, 0, 0.25); c.hips(0, -0.12, -0.1 - osc(t, 0.7) * 0.03); c.settle(); } dragArms(c); } });
A('crouch', { kind: 'low', talk: 0.4, fn(c) { c.plant(); c.step(L, 0.06, 0, 0.15); c.step(R, 0.06, 0, -0.1); c.hips(0, -0.45, -0.12, 0.25); c.settle(); c.spine(0.25); c.head(-0.4); c.both('c', 0.2, -0.3, 0.35, DN); } });

// ------------------------------------------------------------ talking and standing
A('talk', { src: ['talk', 'talk2', 'talk3'] });
A('talk_calm', { src: 'talkCalm' });
A('talk_excited', { src: ['talkExcited', 'talkExcited2'] });
A('talk_angry', { src: ['talkAngry', 'talkAngry2'], face: 'angry', faceW: 0.5 });
A('talk_nervous', { src: 'talkNervous' });
A('talk_plead', { src: 'talkSad', face: 'sad', faceW: 0.6, fn(c, t) { c.spine(0.1); c.head(-0.1, 0, 0.1); plead(c, t); } });
A('listen', { src: ['listen', 'listen2'], talk: 0.7 });
A('arms_crossed', { walkKeep: true, fn(c) { crossed(c); } });
A('hands_hips', { walkKeep: true, fn(c) { onHips(c); } });
A('lean', { fn(c) { shift(c, 0.06, -0.03, -0.08, -0.08); if (stand(c)) { c.step(L, -0.12, 0, 0.15); c.settle(); } c.spine(-0.08, 0, 0.05); crossed(c); } });
A('look_out', { look: 0.5, fn(c, t) { c.head(-0.12, wobble(t * 0.4, c.seed) * 0.5); c.reach(R, 'h', 0.04, 0.04, 0.07, H([-1, 0, 0.3], [0, -1, 0], 'flat', [1, -0.2, 0.2])); c.reach(L, 'p', 0.2, 0.1, 0.02, H([-0.3, -0.6, 0.7], [-1, 0, -0.2], 'relax', [1, 0.1, -0.4])); } });
A('hands_up', { walkKeep: true, face: 'scared', faceW: 0.5, fn: handsUp });
A('hands_head', { walkKeep: true, face: 'shocked', faceW: 0.5, fn(c) { c.both('h', 0.09, 0.08, -0.08, H([-0.6, 0.6, -0.4], [-0.8, -0.5, 0], 'open', [1, 0, 0.3])); } });
A('cuffed', { cuffed: true, carry: cuffs, fn(c) { c.spine(0.06); cuffs(c); } });
A('phone', { walkKeep: true, look: 0.6, fn(c, t) { phoneUp(c, c.hand, t); c.head(0, wobble(t * 0.7, c.seed) * 0.15); } });
A('hold_baby', { walkKeep: true, face: 'smile', faceW: 0.5, fn(c, t) { baby(c, t); } });
A('rock_baby', { carry: (c, t) => baby(c, t), face: 'smile', faceW: 0.6, look: 0.5, fn(c, t) { const s = osc(t, 0.5); shift(c, s * 0.03, 0, 0, 0, s * 0.1); c.spine(0, 0, s * 0.06); c.head(0.3); baby(c, t, s); } });
A('search', { look: 0.3, fn(c, t) { const s = wobble(t * 0.8, c.seed); c.spine(0.4, s * 0.3); c.head(0.3, s * 0.4); c.reach(R, 'c', 0.15 + s * 0.1, -0.25, 0.5, o(DN, { g: 'loose' })); c.reach(L, 'c', 0.2, -0.28, 0.45, DN); } });
A('rummage', { look: 0.2, fn(c, t) { c.spine(0.45, osc(t, 0.8) * 0.1); c.head(0.3); for (const s of [L, R]) c.reach(s, 'c', 0.12 + osc(t, 1.7, s * 0.4) * 0.06, -0.3 + Math.max(0, osc(t, 2.3, s * 0.5)) * 0.1, 0.48 + osc(t, 1.3, s * 0.7) * 0.06, o(DN, { g: osc(t, 2.3, s * 0.5) > 0 ? 'hold' : 'claw' })); } });
A('pace', { look: 0.5, fn(c, t) { const s = osc(t, 0.33); shift(c, s * 0.12, -0.02, 0, 0, cos(t * 0.33 * TAU) * 0.3); c.spine(0.08); c.head(0.2); c.reach(R, 'h', 0.02, -0.12, 0.04, H([-0.3, 1, -0.2], [-0.3, 0, -1], 'loose')); c.reach(L, 'c', -0.08, -0.25, 0.24, H([-1, 0, 0], [0, 1, 0], 'relax')); } });
const PAGE = { id: 'page', at: [0, -0.3, 0.32], b: [-0.11, -0.04, 0, 0.11, 0.24, 0.01], g: 'loose' };
A('read', { look: 0.2, walkKeep: true, fn(c, t) {
  c.head(0.35, osc(t, 0.5) * 0.06);
  const Hd = c.item && holdOf(c.item);
  bothHands(c, c.hand, Hd && Hd.grip === 'flat' ? Hd : PAGE, 1, 0.06, 0.02, true);
} });
A('count_cash', { look: 0.2, fn(c, t) { const f = cyc(t, 0.5); c.head(0.4); c.reach(L, 'c', 0.05, -0.28, 0.32, o(UP, { g: 'loose' })); c.reach(R, 'c', 0.02 + f * 0.1, -0.24 + sin(f * Math.PI) * 0.05, 0.33, o(DN, { g: 'pinch' })); } });
A('write', { look: 0.3, fn(c, t) { c.head(0.4); c.reach(L, 'c', 0.06, -0.26, 0.32, H([-0.4, 0.3, 1], [-0.2, 1, -0.3], 'loose')); c.reach(R, 'c', 0.02 - cyc(t, 2.5) * -0.08 + 0.02, -0.21 + osc(t, 5) * 0.008, 0.32 + osc(t, 3.3) * 0.01, H([-0.5, -0.5, 0.7], [-0.6, -0.6, 0], 'pen')); } });
A('measure', { look: 0.3, fn(c, t) { const p = cyc(t, 6), w = 0.15 + 0.2 * (0.5 + 0.5 * osc(t, 0.33)), hi = smooth(0.4, 0.6, p) * (1 - smooth(0.9, 1, p)); c.spine(0.12); c.head(0.2); c.reach(L, 'c', mix(w, 0.05, hi), mix(-0.1, 0.05, hi), 0.45, o(IN, { g: 'pinch' })); c.reach(R, 'c', mix(w, -0.02, hi), mix(-0.1, -0.45, hi), 0.45, o(IN, { g: 'pinch' })); } });
A('deal', { look: 0.6, fn(c, t, u) {
  const p = c.loop ? cyc(t + c.seed, 1.6) : u, f = env(p, 0.15, 0.45, 0.55, 0.9), side = c.loop ? sin(Math.floor((t + c.seed) / 1.6) * 2.4) * 0.25 : 0;
  c.spine(0.12 + f * 0.08, side * f); c.head(0.25);
  c.reach(L, 'c', 0.1, -0.36, 0.36, H([-0.5, 0, 1], [-0.3, 0.8, 0], 'loose'));
  c.reach(R, 'c', mix(-0.04, 0.15, f), -0.36 - f * 0.06, mix(0.36, 0.62, f), H([-0.3, -0.2, 1], [0, -1, 0], f > 0.8 ? 'open' : 'pinch'));
} });
A('aim', { walkKeep: true, face: 'determined', fn(c) { aimArms(c, c.hand); } });
A('threaten', { src: 'angry', carry: (c, t) => c.reach(c.hand, 'c', 0.25, 0.2, 0.15, H([0, 0.3, 1], [-1, 0, 0], 'fist', [1, -0.5, 0])), face: 'angry', fn(c, t) {
  const b = osc(t, 1.2); shift(c, 0, -0.05, 0.04); c.spine(0.15, tw(c.hand) * -0.25); c.head(-0.1);
  c.reach(c.hand, 'c', 0.28, 0.22 + b * 0.04, 0.1, H([0, 0.2, 1], [-1, 0, 0], 'fist', [1, -0.5, 0]));
  c.reach(1 - c.hand, 'c', 0.15, -0.1, 0.45, o(FW, { g: 'claw' }));
} });
A('brawl_idle', { carry: guard, face: 'determined', fn(c, t) { if (stand(c)) { c.plant(); c.step(L, 0.05, 0, 0.18); c.step(R, 0.06, 0, -0.15); c.hips(0, -0.08 + osc(t, 1.4) * 0.015, 0, 0, -0.3); c.settle(); } c.spine(0.12, 0.15); c.head(0.05, 0.15); guard(c, t); } });
A('dazed', { src: 'sway', look: 0.2, face: 'tired', faceW: 0.8, fn(c, t) { c.head(0.1 + cos(t * 3) * 0.1, 0, sin(t * 3) * 0.18); c.spine(0.05, 0, sin(t * 1.5) * 0.08); c.reach(R, 'h', 0.06, 0.06, 0.0, H([-0.3, 1, -0.2], [-1, 0, -0.3], 'relax', [1, -0.6, 0.3])); } });
A('sing', { src: 'talkExcited', face: 'smile', faceW: 0.5, fn(c, t) { const s = osc(t, 0.5); c.spine(-0.08, 0, s * 0.08); c.head(-0.15, 0, s * 0.1); c.both('c', 0.4 + s * 0.05, -0.05 + s * 0.08, 0.3, H([0.6, 0.4, 0.7], [0, 0.6, 0.8], 'open')); if (!c.a.line) c.emote('laugh', 0.3 + 0.3 * osc(t, 1.5)); } });
A('air_drum', { face: 'grin', fn(c, t) { c.head(0.1 + Math.abs(osc(t, 1)) * 0.15); for (const s of [L, R]) { const b = Math.abs(sin((t * 2 + s * 0.5) * Math.PI)); c.reach(s, 'c', 0.2, -0.3 + b * 0.18, 0.38, H([-0.3, -0.3 + b, 1], [-1, 0, 0], 'fist')); } } });
A('dance', { src: an => an.m.dance || ['dance', 'danceCool'], look: 0.4, face: 'smile', faceW: 0.6 });
A('dance_silly', { src: ['danceSilly', 'danceWild'], look: 0.2, face: 'grin' });
A('dance_slow', { face: 'smile', faceW: 0.6, fn(c, t) { const s = osc(t, 0.33); shift(c, s * 0.05, -0.02, 0, 0, s * 0.15); c.spine(0, 0, s * 0.05); c.reach(L, 'c', 0.35, 0.05, 0.3, H([0.3, 0.8, 0.5], [0, 0, 1], 'loose')); c.reach(R, 'c', 0.15, -0.25, 0.42, H([-0.6, 0, 0.8], [-0.6, 0, -0.6], 'relax')); } });
A('cheer', { face: 'grin', faceW: 1, look: 0.5, fn(c, t) { shift(c, 0, -0.03 + osc(t, 2.4) * 0.03, 0); c.head(-0.15); cheerArms(c, t); } });
A('clap', { face: 'smile', fn(c, t) { clapHands(c, t); } });
// Looser cheering for background crowds: bursts with rests between.
A('crowd_cheer', { face: 'grin', fn(c, t) {
  const v = c.anim.pick % 3, p = cyc(t, 4), w = env(p, 0.05, 0.2, 0.6, 0.8), b = osc(t, 2);
  shift(c, 0, -0.02 * w + b * 0.015 * w, 0); c.head(-0.1 * w);
  for (const s of [L, R]) {
    if (v === 1 && s === L) { c.reach(s, 'c', 0.2, -0.3, 0.25, o(FIST, { w: w * 0.8 })); continue; }
    const k = osc(t, 2, s * 0.25);
    c.reach(s, 'c', 0.26 + v * 0.04, (v === 2 ? 0.2 : 0.36) + k * 0.08, 0.16 + v * 0.06, { f: [0.2, 1, 0.1], n: [0, 0, 1], g: v ? 'fist' : 'open', e: [1, -0.4, 0], w });
  }
} });
A('crowd_clap', { face: 'smile', fn(c, t) {
  const p = cyc(t, 5), w = env(p, 0.02, 0.12, 0.65, 0.8), g = Math.abs(sin(t * Math.PI * 3)) * 0.08 + 0.015;
  c.both('c', g, -0.16, 0.3, { f: [-0.1, 0.6, 0.8], n: [-1, 0, 0], g: 'flat', e: [0.8, -1, 0], w });
} });
A('cry', { look: 0, face: 'cry', faceW: 1, fn(c, t) { const s = Math.max(0, osc(t, 2.5)) * (0.5 + 0.5 * osc(t, 0.4)); c.spine(0.2 + s * 0.04); c.head(0.3); c.shrug(s * 0.08); c.both('h', 0.035, -0.03, 0.06, H([-0.2, 1, 0], [0, 0, -1], 'relax', [0.3, -1, 0.3])); } });
A('laugh_loop', { src: ['laugh', 'laughBig'], face: 'laugh', faceW: 1, fn(c, t) { const s = osc(t, 4); c.spine(0.08 + s * 0.03); c.shrug(s * 0.04); c.head(-0.15); } });
A('panic', { look: 0.3, face: 'scared', faceW: 1, carry: (c, t) => c.both('h', 0.1, 0.03, -0.06, H([0, 1, 0], [-1, 0, 0], 'spread', [1, -0.5, 0.3])), fn(c, t) { const s = osc(t, 1.6); shift(c, s * 0.04, -0.04, 0, 0, s * 0.2); c.head(-0.05, osc(t, 1.6, 0.2) * 0.5); c.shrug(0.1); c.both('h', 0.1, 0.03, -0.06, H([0, 1, 0], [-1, 0, 0], 'spread', [1, -0.5, 0.3])); } });
A('flex', { face: 'smug', fn(c, t) { const b = osc(t, 1) * 0.02; c.spine(-0.08); c.both('c', 0.42, 0.28 + b, 0.05, H([-0.3, 1, 0], [-1, 0, 0], 'fist', [1, -0.4, 0])); } });

// ------------------------------------------------------------ seated
// `hands` says where seated hands rest; seated.js places them.
const sitSrc = an => an.m.sit || 'sit';
A('sit', { src: sitSrc, kind: 'sit', hands: 'lap' });
A('sit_talk', { src: 'sitTalk', kind: 'sit', hands: 'talk', chat: 1 });
A('sit_table', { src: 'sitTable', kind: 'sit', hands: 'table', talk: 0.8 });
A('sit_slump', { src: 'sitRelax', kind: 'sit', hands: 'slump', talk: 0.5, slouch: -0.03, fn(c) { c.spine(0.25); c.head(0.2, 0, 0.12); c.shrug(-0.08, 0.15); c.emote('tired', 0.4); } });
A('sit_eat', { src: 'sitTable', kind: 'sit', hands: 'eat', look: 0.6, fn(c, t) {
  const p = cyc(t + c.seed, 3), up = env(p, 0.15, 0.4, 0.5, 0.75); c.head(0.15 * (1 - up));
  if (p > 0.45) c.emote('chew', 0.8);
} });
A('sit_drive', { src: 'drive', kind: 'sit', car: true, hands: 'wheel', look: 0.6, fn(c, t) {
  const st = clamp(c.a.ride?.host?.steer || 0, -1, 1) * 0.9 + wobble(t * 0.5, c.seed) * 0.05;
  c.spine(0, 0, -st * 0.05);
} });
A('sit_ride', { src: 'sitRelax', kind: 'sit', car: true, hands: 'lap', talk: 0.7 });
A('sit_floor', { kind: 'floor', talk: 0.5, fn(c, t) {
  const k = c.k; c.air = true; c.root(0, 0.13 * k, -0.05, -0.2); c.neutral(); c.spine(0.3); c.head(-0.05);
  c.plant(); for (const s of [L, R]) c.foot(s, 0.2, 0, 0.5, 0.2, 0, 1, [0.4, 1, 0.3]); c.settle();
  c.both('w', 0.2, 0.5, 0.36, H([-0.2, -0.6, 0.8], [-0.3, -0.8, -0.4], 'relax', [0.6, -0.6, -0.4]));
} });
A('sit_piano', { src: 'sitTable', kind: 'sit', hands: 'keys', look: 0.5, fn(c, t) { c.spine(0.05, 0, osc(t, 0.5) * 0.06); c.head(0.15 + osc(t, 1) * 0.05); } });
A('sit_cuffed', { src: 'sit', kind: 'sit', cuffed: true, fn(c) { c.spine(0.08); cuffs(c); } });
A('sit_cheer', { src: 'sit', kind: 'sit', face: 'grin', faceW: 1, fn(c, t) { c.head(-0.15); cheerArms(c, t); } });

// ------------------------------------------------------------ on the floor
A('lie', { kind: 'lie', fn(c) { lie(c, c.seat, false, 0.15); } });
A('lie_front', { kind: 'lie', front: true, fn(c) { lie(c, c.seat, true, 0); } });
A('lie_couch', { kind: 'lie', fn(c, t) {
  lie(c, c.seat, false, 0.1); c.head(0.3);
  c.reach(R, 'c', 0.0, -0.3, 0.2, H([-1, 0, 0], [0, 0, -1], 'relax', [1, 0, 0]));
  c.to(L, c.F.shoulderW + 0.3 * c.k, Math.max(0.05, c.seat - 0.3), -0.3 * c.k, { f: [0.3, -1, 0.3], n: [-1, 0, 0], g: 'relax', e: [1, 0.5, 0] });
} });
A('down', { kind: 'lie', down: true, face: 'asleep', faceW: 0.9, fn(c) { lie(c, 0, false, 1); } });
A('kneel', { kind: 'low', talk: 0.5, fn(c) {
  const k = c.k; c.air = true; c.root(0, 0.52 * k, 0, 0.05); c.neutral(); c.plant();
  c.foot(L, 0.14, 0, 0.38, 0.1, 0, 1, [0.1, 0.3, 1]); c.foot(R, 0.13, 0.02, -0.42, 0, 1.1, 1, [0, -1, 0.6]); c.settle();
  c.spine(0.12); c.reach(L, 'w', 0.15, 0.56, 0.36, DN); c.reach(R, 'c', 0.22, -0.45, 0.15, o(IN, { g: 'relax' }));
} });
A('cower', { kind: 'low', look: 0.3, face: 'scared', faceW: 1, fn(c, t) {
  const s = osc(t, 9) * 0.006; c.plant(); c.hips(s, -0.4, -0.1, 0.3); c.settle(); c.spine(0.35); c.head(0.1); c.shrug(0.12);
  c.both('h', 0.08, 0.06, 0.1, H([-0.6, 0.8, 0], [0, 0.3, 1], 'open', [0.5, -1, 0.3]));
} });

// ------------------------------------------------------------ gestures
const G = (name, fn, x) => A(name, { fn, ...x });
G('nod', (c, t, u) => { c.head(0.22 * sin(u * TAU * 2) * env(u, 0, 0.15, 0.7, 1) + 0.05); });
G('shake_head', (c, t, u) => { c.head(0.05, 0.35 * sin(u * TAU * 2.5) * env(u, 0, 0.15, 0.7, 1)); c.look = 0.3; });
G('shrug', (c, t, u) => { const e = E1(u, 0.25, 0.65); c.shrug(0.16 * e); c.head(0, 0, 0.12 * e); c.both('c', 0.36, -0.25, 0.25, { f: [0.5, 0.1, 1], n: [0, 1, 0], g: 'open', w: e }); c.emote('sheepish', 0.5 * e); });
G('point', (c, t, u) => { const s = c.other; c.spine(0.05, tw(s) * 0.15); c.reach(s, 'c', 0.2, 0.0, 0.62, H([0, 0.05, 1], [-1, -0.3, 0], 'point')); });
G('wave', (c, t, u) => { const s = c.other, w = osc(t, 2.5); c.reach(s, 'c', 0.38 + w * 0.07, 0.3, 0.15, H([w * 0.5, 1, 0], [0, 0, 1], 'open', [1, -0.7, 0])); c.emote('smile', 0.6); });
G('beckon', (c, t, u) => { const s = c.other, w = 0.5 + 0.5 * osc(t, 2.2); c.reach(s, 'c', 0.18, -0.12, 0.45 - w * 0.08, H([0, w * 0.9, 1], [0, 1, -w], [0.2, 0.2 + w * 0.6, 0.2 + w * 0.6, 0.2 + w * 0.6, 0])); c.head(-0.08 * w); });
G('facepalm', (c, t, u) => { const s = c.other, e = E1(u); c.look = 0; c.head(0.3 * e, osc(t, 1.5) * 0.08 * e); c.reach(s, 'h', 0.02, -0.01, 0.06, { f: [-0.4, 1, 0], n: [0, 0, -1], g: 'relax', e: [0.4, -1, 0.3], w: e }); c.emote('tired', e); });
G('double_take', (c, t, u) => { const y = keys(u, [0, 0, 0.2, 0.7, 0.4, 0.7, 0.55, 0, 1, 0]), b = env(u, 0.5, 0.6, 0.8, 1); c.look = 1 - y; c.head(-0.1 * b, y); c.spine(-0.12 * b); c.emote('shocked', b); });
G('gasp', (c, t, u) => { const e = E1(u, 0.15, 0.7); c.spine(-0.1 * e); c.head(-0.08 * e); c.shrug(0.1 * e); c.reach(c.other, 'h', 0.01, -0.08, 0.08, { f: [-0.5, 1, 0], n: [0, 0, -1], g: 'open', w: e }); c.emote('shocked', e); });
G('laugh', (c, t, u) => { const e = E1(u, 0.15, 0.75), s = osc(t, 4.5) * e; c.spine(-0.1 * e + 0.2 * smooth(0.4, 0.7, u) * e + s * 0.03); c.head(-0.2 * e); c.shrug(s * 0.05); c.reach(c.other, 'c', 0.05, -0.35, 0.2, { f: [-1, 0, 0], n: [0, 0, -1], g: 'relax', w: e }); c.emote('laugh', e); });
G('sigh', (c, t, u) => { const i = env(u, 0, 0.35, 0.4, 0.7), d = env(u, 0.45, 0.7, 0.85, 1); c.shrug(0.12 * i - 0.08 * d); c.spine(-0.06 * i + 0.12 * d); c.head(-0.1 * i + 0.25 * d); c.emote('tired', 0.8 * E1(u)); });
G('groan', (c, t, u) => { const e = E1(u); c.look = 0.2; c.spine(-0.1 * e); c.head(-0.45 * e, 0, 0.1 * e); c.shrug(-0.06 * e); c.emote('pained', 0.7 * e); });
G('rub_head', (c, t, u) => { const e = E1(u), s = c.other; c.head(0.15 * e, 0, -sg(s) * 0.1 * e); c.reach(s, 'h', 0.05 + osc(t, 2.5) * 0.015, 0.1, -0.04 + cos(t * 15) * 0.02, { f: [-0.7, 0.3, -0.6], n: [-0.4, -1, 0], g: 'claw', e: [1, -0.2, 0.4], w: e }); c.emote('confused', 0.5 * e); });
G('rub_eyes', (c, t, u) => { const e = E1(u); c.look = 0; c.head(0.15 * e); c.both('h', 0.04 + osc(t, 3) * 0.008, -0.02, 0.06, { f: [-0.3, 1, -0.2], n: [0, 0, -1], g: 'loose', e: [0.4, -1, 0.3], w: e }); c.emote('asleep', e); });
G('drink', (c, t, u) => { const e = E1(u, 0.3, 0.7), tip = env(u, 0.3, 0.5, 0.65, 0.8); c.head(-0.3 * tip); c.reach(c.hand, 'c', 0.15, -0.28, 0.3, CUPH); toMouth(c, c.hand, e, tip, 0.12, -0.12); c.emote('sip', e); });
G('toast', (c, t, u) => { const e = E1(u); c.reach(c.hand, 'c', 0.15, 0.12, 0.45, o(CUPH, { w: e })); c.head(-0.05 * e); c.emote('smile', e); });
G('shot', (c, t, u) => { const e = E1(u, 0.25, 0.65), tip = env(u, 0.25, 0.4, 0.55, 0.7), sh = env(u, 0.7, 0.75, 0.9, 1); c.head(-0.6 * tip, osc(t, 6) * 0.15 * sh); c.spine(-0.1 * tip); c.reach(c.hand, 'c', 0.15, -0.25, 0.3, CUPH); toMouth(c, c.hand, e, tip * 1.5, 0.1, -0.1); c.emote(sh > 0.1 ? 'wince' : 'sip', Math.max(e, sh)); });
G('eat', (c, t, u) => { const e = env(u, 0, 0.3, 0.45, 0.7); c.reach(c.hand, 'c', 0.15, -0.28, 0.3, o(CUPH, { g: 'pinch' })); toMouth(c, c.hand, e, 0, 0.09, -0.09); c.emote(u < 0.45 ? 'shocked' : 'chew', u < 0.45 ? 0.4 * e : 1); });
G('thumbs_up', (c, t, u) => { c.reach(c.other, 'c', 0.2, -0.08, 0.4, H([-0.2, 0, 1], [-1, 0, 0], 'thumb')); c.emote('grin', 0.6); });
G('fist_pump', (c, t, u) => { const s = c.other, p = keys(u, [0, 0, 0.2, 1, 0.4, 0, 0.55, 0.6, 0.7, 0, 1, 0]); c.spine(0.1 * (1 - p), tw(s) * -0.15 * (1 - p)); c.reach(s, 'c', 0.28, mix(-0.05, 0.45, p), mix(0.25, 0.3, p), H([0, 1, 0.3], [-1, 0, -0.3], 'fist', [0.5, -1, -0.3])); c.emote('grin', 1); });
G('high_five', (c, t, u) => { const s = c.other, h = hit(u, c.hitAt, 0.25, 0.4), z = c.partner ? clamp(c.partner / c.k / 2, 0.3, 0.6) : 0.5; c.spine(0.08 * h, tw(s) * 0.2 * h); c.reach(s, 'c', mix(0.3, 0.1, h), 0.3, mix(0.15, z, h), H([0, 1, 0.2], [0, 0, 1], 'open', [1, -0.6, 0])); c.emote('grin', 0.8); });
G('shush', (c, t, u) => { c.reach(c.other, 'h', 0.005, -0.13, 0.08, H([-0.1, 1, 0], [-1, 0, -0.3], 'point', [0.4, -1, 0.2])); c.emote('sip', 0.6); });
G('check_pockets', (c, t, u) => { c.look = 0.2; c.head(0.4); const ph = u < 0.5 ? 0 : 1; for (const s of [L, R]) { const p = Math.abs(osc(t, 2.5, s * 0.25)) * 0.04; if (ph ^ s) c.reach(s, 'p', 0.15, -0.05, 0.13 + p, H([-0.3, -1, 0], [-0.3, 0, -1], 'flat', [1, 0, -0.3])); else c.reach(s, 'c', 0.1, -0.12, 0.19 + p, H([-0.8, 0.3, 0], [0, 0, -1], 'flat', [1, -0.6, 0])); } c.emote('confused', 0.6); });
G('look_around', (c, t, u) => { const y = keys(u, [0, 0, 0.2, 0.9, 0.4, 0.8, 0.65, -0.9, 0.82, -0.8, 1, 0]); c.look = 0; c.spine(0, y * 0.35); c.head(-0.05, y * 0.75); });
G('look_wrist', (c, t, u) => { c.look = 0; c.head(0.45); c.reach(R, 'c', 0.05, -0.15, 0.32, H([-1, 0.2, 0.3], [0, 0.6, -0.8], 'relax', [1, -0.6, 0])); c.reach(L, 'c', 0.06, -0.2, 0.3, H([-1, 0, 0.3], [0, -0.5, -1], 'pinch')); });
G('check_watch', (c, t, u) => { c.look = 0; c.head(0.4, 0.15); c.reach(L, 'c', 0.05, -0.18, 0.32, H([-1, 0.1, 0.4], [0, -1, 0], 'loose', [1, -0.4, 0])); });
G('adjust_glasses', (c, t, u) => { const p = pulse(u, 0.5, 0.2); c.head(-0.05 * p); c.reach(c.other, 'h', 0.03, -0.07 + p * 0.015, 0.08, H([-0.4, 1, -0.3], [-0.6, 0, -0.8], 'point', [0.5, -1, 0.2])); });
G('shades_on', (c, t, u) => { const e = env(u, 0.05, 0.45, 0.6, 0.95); c.reach(c.other, 'c', 0.12, -0.3, 0.3, o(CUPH, { g: 'pinch' })); c.reach(c.other, 'h', 0.05, -0.05, 0.09, { f: [-0.5, 1, -0.2], n: [-0.5, 0, -1], g: 'pinch', w: e }); c.emote('smug', smooth(0.5, 0.8, u)); }, { latch: 1 });
G('shades_off', (c, t, u) => { const e = env(u, 0.05, 0.4, 0.5, 0.85); c.reach(c.other, 'c', 0.12, -0.3, 0.3, o(CUPH, { g: 'pinch' })); c.reach(c.other, 'h', 0.05, -0.05, 0.09, { f: [-0.5, 1, -0.2], n: [-0.5, 0, -1], g: 'pinch', w: e }); }, { latch: -1 });
G('sniff', (c, t, u) => { const e = E1(u), s = Math.max(0, osc(t, 4)) * e; c.spine(0.12 * e); c.head(-0.2 * e - s * 0.05, osc(t, 0.8) * 0.2 * e); c.emote('sniff', e * (0.6 + 0.4 * s)); });
G('think', (c, t, u) => { const s = c.other; c.look = 0.3; c.head(-0.1, sg(s) * 0.2, sg(s) * 0.1); c.reach(s, 'h', 0.01, -0.14, 0.04, H([-0.2, 1, -0.2], [-0.5, 0, -1], 'loose', [0.3, -1, 0.3])); c.reach(1 - s, 'c', -0.08, -0.27, 0.25, H([-1, 0, 0], [0, 1, 0], 'relax', [0.6, -1, 0.2])); c.emote('confused', 0.5); });
G('dismiss', (c, t, u) => { const s = c.other, f = ease((u - 0.25) / 0.35); c.head(0, -sg(s) * 0.3 * f); c.reach(s, 'c', mix(0.1, 0.45, f), mix(-0.05, -0.2, f), 0.35, H([mix(-0.5, 0.8, f), 0.6, 0.6], [mix(-0.5, 0.5, f), -0.5, 0.5], 'open')); c.emote('tired', 0.5); });
G('plead', (c, t, u) => { c.spine(0.1); c.head(-0.1, 0, 0.1); plead(c, t); c.emote('sad', 0.8); });
G('photo', (c, t, u) => { c.look = 0.3; c.both('h', 0.07, -0.03, 0.25, H([-0.2, 0.8, 0.5], [-1, 0, 0], 'hold', [0.8, -0.8, 0])); });
G('flash_cash', (c, t, u) => { c.reach(c.hand, 'c', 0.25 + osc(t, 3) * 0.02, 0.12, 0.35, H([0, 1, 0.2], [-0.3, 0, 1], 'pinch')); c.emote('smug', 0.9); });
G('show', (c, t, u) => { const s = c.hand; c.spine(0.05, tw(s) * 0.1); c.reach(s, 'c', 0.15, -0.05, 0.48, c.item ? H([-0.2, 0.5, 0.8], [-0.5, 0.8, 0.3], 'loose') : H([0.3, 0.1, 1], [0, 1, 0.2], 'open')); });
G('yell', (c, t, u) => { const e = E1(u, 0.15, 0.8); c.spine(0.18 * e); c.head(-0.15 * e); c.shrug(0.1 * e); c.both('c', 0.3, -0.4, 0.05, { f: [0.2, -1, 0.3], n: [-1, 0, -0.3], g: 'fist', e: [0.6, 0, -1], w: e }); c.emote('yell', e); });
G('whisper', (c, t, u) => { const s = c.other; c.spine(0.1, 0, sg(s) * 0.12); c.head(0.05, sg(s) * 0.3); c.reach(s, 'h', 0.05, -0.08, 0.09, H([0, 1, 0.3], [-1, 0, 0], 'cup', [0.5, -1, 0.2])); });
G('kiss_blow', (c, t, u) => { const s = c.other, f = ease((u - 0.4) / 0.3); c.reach(s, 'c', 0.25, 0.05, 0.55, UP); c.reach(s, 'h', 0.01, -0.09, 0.08, { f: [-0.4, 1, 0], n: [0, 0, -1], g: 'flat', w: 1 - f }); c.emote(f < 0.5 ? 'kiss' : 'smile', 1); });
G('salute', (c, t, u) => { c.spine(-0.05); c.reach(R, 'h', 0.1, 0.02, 0.03, H([-0.8, 0.5, -0.1], [0, -1, 0.2], 'flat', [1, 0, 0])); });
G('horns', (c, t, u) => { const b = osc(t, 3) * 0.04; c.head(0.1 + b * 2); c.both('c', 0.3, 0.3 + b, 0.25, H([0.1, 1, 0.2], [0, 0, 1], 'horns', [1, -0.6, 0])); c.emote('grin', 1); });

// ------------------------------------------------------------ actions
const F_ = (name, fn, x) => A(name, { fn, ...x });
F_('use', (c, t, u) => { const e = E1(u, 0.35, 0.6); c.spine(0.12 * e, tw(c.hand) * 0.1 * e); c.head(0.2 * e); c.reach(c.hand, 'c', 0.12, -0.3, 0.5, { f: [0, -0.3, 1], n: [-0.3, -1, 0], g: u > 0.45 ? 'hold' : 'open', w: e }); });
F_('pickup', (c, t, u) => { const e = E1(u, 0.4, 0.55), s = c.hand; squat(c, 0.4 * e, 0.9 * e); c.look = 0.2; c.head(0.2 * e); if (stand(c)) c.reach(s, 'w', 0.15, 0.12, 0.45, { f: [0, -1, 0.4], n: [-0.5, -0.5, -0.5], g: u > 0.5 ? 'hold' : 'open', w: e }); else c.reach(s, 'c', 0.15, -0.6, 0.4, { g: 'hold', w: e }); });
F_('reach_high', (c, t, u) => { const e = E1(u, 0.35, 0.65); c.head(-0.4 * e); c.reach(c.hand, 'c', 0.15, 0.6, 0.3, { f: [0, 1, 0.3], n: [0, 0, 1], g: u > 0.5 ? 'hold' : 'open', e: [1, 0, 0.3], w: e }); });
F_('press', (c, t, u) => { const e = E1(u, 0.4, 0.55); c.reach(c.other, 'c', 0.15, -0.12, 0.5 + 0.05 * pulse(u, 0.5, 0.1), { f: [0, 0, 1], n: [0, -1, 0], g: 'point', w: e }); });
F_('open_door', (c, t, u) => { const e = E1(u, 0.3, 0.75), p = ease((u - 0.35) / 0.4); c.spine(0.1 * e, 0.2 * p * e); c.reach(R, 'c', 0.2 + p * 0.15, -0.38, 0.55 - p * 0.25, { f: [-0.5, 0, 1], n: [0, -1 + p, 0], g: 'hold', w: e }); });
F_('knock', (c, t, u) => { const e = E1(u, 0.2, 0.8), k = Math.abs(sin(u * Math.PI * 4)); c.reach(c.other, 'c', 0.15, 0.1, 0.42 + k * 0.08, { f: [0, 0.6, 0.8], n: [-1, 0, 0], g: 'fist', w: e }); });
F_('give', (c, t, u) => { const e = E1(u, 0.35, 0.6); c.spine(0.1 * e); c.reach(c.hand, 'c', 0.12, -0.25, 0.55, { f: [-0.2, 0, 1], n: [-0.6, 0.8, 0], g: u > 0.5 ? 'open' : 'hold', w: e }); });
F_('take', (c, t, u) => { const e = E1(u, 0.4, 0.55); c.spine(0.1 * e); c.reach(c.hand, 'c', 0.12, -0.25, 0.55, { f: [-0.2, 0, 1], n: [-0.6, 0.8, 0], g: u > 0.5 ? 'hold' : 'open', w: e }); });
const sitMix = (c, f) => { if (!stand(c)) return; const k = c.k, d = (c.F.hip - ((c.a.seat ?? 0.45) + 0.11 * k)) / k; c.plant(); c.step(L, 0.03, 0, 0.35 * f); c.step(R, 0.03, 0, 0.35 * f); c.hips(0, -d * f, -0.06 * f); c.settle(); c.spine(0.4 * sin(f * Math.PI)); };
F_('sit_down', (c, t, u) => sitMix(c, ease(u)), { stay: true });
F_('stand_up', (c, t, u) => sitMix(c, 1 - ease(u)), { from: true });
A('get_up', { full: true, from: true, src: 'getUp', once: true, look: 0, warp: u => clamp((u - 0.05) / 0.8, 0, 1), fn(c, t, u) {
  const r = c.rig, w = 1 - smooth(0.5, 0.9, u); c.air = u < 0.8; c.look = smooth(0.7, 1, u);
  r.wp[1] += (0.07 * c.k + (c.a.seat || 0)) * w; r.wp[2] += 0.2 * c.k * (1 - smooth(0, 0.6, u)); r.fk(0, 22);
} });
F_('get_up_front', (c, t, u) => riseFront(c, clamp(u / 0.85, 0, 1), c.a.seat || 0), { full: true, from: true, src: 'idle' });
F_('wake', (c, t, u) => { const e = env(u, 0.2, 0.5, 0.8, 1); c.head(0.3 * e, osc(t, 0.5) * 0.4 * e); c.arm(L, 0, 1.2 * e); c.arm(R, 0, 1.2 * e); c.emote('yawn', e); }, { full: true, any: true, over: true });

F_('startle', (c, t, u) => { const e = hit(u, 0.15, 0.12, 0.8); shift(c, 0, -0.05 * e, -0.08 * e); c.spine(-0.18 * e); c.shrug(0.15 * e); c.both('c', 0.25, 0.0, 0.3, { f: [0.2, 1, 0.2], n: [0, 0, 1], g: 'spread', w: e }); c.emote('shocked', e); });
F_('recoil', (c, t, u) => { const e = hit(u, 0.2, 0.15, 0.8); shift(c, 0, -0.04 * e, -0.1 * e); c.spine(-0.2 * e, 0.3 * e); c.head(-0.1 * e, 0.4 * e); c.reach(L, 'c', 0.1, 0.1, 0.3, { f: [-0.3, 1, 0], n: [0, 0, 1], g: 'open', w: e }); c.emote('disgusted', e); });
F_('trip', (c, t, u) => { const e = env(u, 0, 0.3, 0.5, 1); if (stand(c)) { c.plant(); c.step(L, 0.05, 0, 0.35 * e); c.step(R, 0, 0.15 * e, -0.3 * e); c.hips(0, -0.2 * e, 0.1 * e, 0.4 * e); c.settle(); } c.spine(0.5 * e); c.head(-0.4 * e); for (const s of [L, R]) c.reach(s, 'c', 0.5, -0.1 + osc(t, 3, s * 0.5) * 0.2, 0.3 + cos(t * 18 + s * 3) * 0.15, { g: 'spread', w: e }); c.emote('shocked', e); });
F_('stumble', (c, t, u) => { const e = E1(u, 0.25, 0.5), s = sin(u * TAU * 1.5) * e; shift(c, s * 0.1, -0.08 * e, 0.05 * e, 0.15 * e, 0, s * 0.1); c.spine(0.25 * e, 0, s * 0.2); c.both('c', 0.55, -0.15 + s * 0.1, 0.15, { g: 'open', w: e }); c.emote('shocked', 0.6 * e); });

// Closing the gap to a partner.
const close = (c, want, e) => { const d = c.partner ? clamp((c.partner - want) / c.k, -0.1, 0.5) : 0.1; shift(c, 0, -0.02 * e, d * 0.5 * e); return d; };
F_('hug', (c, t, u) => { const e = E1(u, 0.25, 0.8); close(c, 0.4, e); c.look = 0; c.spine(0.1 * e); c.head(0.1 * e, 0.5 * e); const pat = Math.max(0, osc(t, 2.5)) * 0.03; c.reach(R, 'c', -0.05, -0.02, 0.5 + pat, { f: [-1, 0, -0.3], n: [0, 0, -1], g: 'relax', e: [1, 0, 0.3], w: e }); c.reach(L, 'c', -0.05, -0.2, 0.5, { f: [-1, 0, -0.3], n: [0, 0, -1], g: 'relax', e: [1, -0.3, 0.3], w: e }); c.emote('smile', e); }, { pair: true });
F_('kiss', (c, t, u) => { const e = E1(u, 0.3, 0.7); close(c, 0.36, e); c.look = 0; c.spine(0.15 * e); c.head(0.05 * e, 0, 0.2 * e); c.both('c', 0.17, -0.05, 0.36, { f: [-0.3, 0.3, 1], n: [-0.6, -0.3, -0.6], g: 'relax', w: e }); c.emote('kiss', e); }, { pair: true });
F_('handshake', (c, t, u) => { const e = E1(u, 0.25, 0.8), z = c.partner ? clamp(c.partner / c.k / 2, 0.3, 0.6) : 0.48; c.spine(0.08 * e); c.reach(R, 'c', 0.03, -0.3 + osc(t, 3) * 0.03 * env(u, 0.25, 0.35, 0.7, 0.8), z, { f: [-0.1, 0, 1], n: [-1, 0, 0], g: 'hold', w: e }); c.emote('smile', 0.7 * e); }, { pair: true });

// Strikes: wind up, land at c.hitAt, recover.
const wind = (c, u) => env(u, 0, c.hitAt * 0.6, c.hitAt * 0.7, c.hitAt);
const land = (c, u, post = 0.45) => (u < c.hitAt ? hit(u, c.hitAt, c.hitAt * 0.45) : 1 - ease((u - c.hitAt - 0.06) / Math.min(post, 0.94 - c.hitAt)));
F_('shove', (c, t, u) => { const w = wind(c, u), h = land(c, u); shift(c, 0, -0.05 * h, 0.12 * h - 0.04 * w); c.spine(0.2 * h - 0.08 * w); c.both('c', 0.16, -0.1, 0.25 + 0.38 * h - 0.05 * w, o(FW, { g: 'flat' })); c.emote('angry', 0.8); });
F_('throw', (c, t, u) => { const s = c.hand, w = wind(c, u), h = land(c, u), f = smooth(c.hitAt - 0.12, c.hitAt + 0.1, u); shift(c, 0, -0.04, 0.08 * h); c.spine(0.25 * h - 0.15 * w, tw(s) * (0.5 * h - 0.5 * w)); c.reach(s, 'c', mix(0.35, 0.1, f), mix(0.3, -0.05, f), mix(-0.15, 0.6, f), { f: [0, mix(1, 0, f), mix(-0.3, 1, f)], n: [0, 0, 1], g: u < c.hitAt ? 'hold' : 'open', e: [1, -0.2, 0] }); c.reach(1 - s, 'c', 0.2, -0.1, 0.4 * (1 - f) + 0.1, o(FW, { w: 0.8 })); });
F_('toss_dice', (c, t, u) => { const s = c.hand, h = land(c, u), sh = u < c.hitAt - 0.1 ? osc(t, 7) * 0.05 : 0; c.spine(0.15 * h); c.reach(s, 'c', 0.18, -0.15 + sh, 0.3 + 0.3 * h, { f: [0, 0.2, 1], n: [-0.5, 0.8, 0], g: u < c.hitAt ? 'fist' : 'open' }); });
F_('catch', (c, t, u) => { const h = land(c, u, 0.5), e = E1(u, 0.3, 0.7); c.spine(-0.08 * h); c.both('c', 0.1, -0.1, 0.35 + 0.15 * h, { f: [-0.2, 0.6, 0.8], n: [-0.6, 0.3, 0.7], g: u < c.hitAt ? 'open' : 'cup', w: e }); });
F_('swing', (c, t, u) => { const s = c.hand, f = smooth(c.hitAt - 0.2, c.hitAt + 0.15, u), a = mix(1.8, -1.3, f); shift(c, 0, -0.06, 0.06 * f); c.spine(0.15, tw(s) * mix(-0.7, 0.7, f)); c.reach(s, 'c', 0.5 * sin(a), mix(0.15, -0.15, f), 0.5 * cos(a) + 0.1, { f: [sin(a), 0, cos(a)], n: [-cos(a), 0, sin(a)], g: 'fist', e: [1, -0.5, 0] }); c.emote('angry', 0.8); });
F_('swing_wild', (c, t, u) => { const s = c.hand, f = smooth(c.hitAt - 0.25, c.hitAt + 0.25, u), a = mix(2.2, -1.8, f); shift(c, 0, -0.1, 0.1 * f, 0, tw(s) * mix(-0.4, 0.6, f)); c.spine(0.25, tw(s) * mix(-0.8, 0.9, f)); c.both('c', 0.05, mix(0.35, -0.3, f), mix(0.15, 0.55, sin(f * Math.PI)), { f: [sin(a) * 0.5, mix(0.8, -0.5, f), 1], n: [-1, 0, 0], g: 'fist', e: [1, -0.3, 0] }); c.emote('yell', 0.8); });
F_('punch', (c, t, u) => { const s = c.hand, h = land(c, u, 0.5); shift(c, 0, -0.06, 0.1 * h); c.spine(0.12 * h, tw(s) * 0.5 * h); guard(c); c.reach(s, 'c', mix(0.12, 0.02, h), 0.08, mix(0.2, 0.7, h), FIST); c.emote('angry', 0.8); });
F_('haymaker', (c, t, u) => { const s = c.hand, w = wind(c, u), f = smooth(c.hitAt - 0.15, c.hitAt + 0.12, u), a = mix(1.9, -0.9, f); shift(c, 0, -0.08, 0.15 * f - 0.05 * w); c.spine(0.2 * f, tw(s) * mix(-0.7, 0.8, f)); c.reach(s, 'c', 0.55 * sin(a), 0.1, 0.55 * cos(a) + 0.05, { f: [sin(a) - 0.5, 0, cos(a)], n: [0, -1, 0], g: 'fist', e: [1, 0.2, 0] }); c.reach(1 - s, 'c', 0.1, 0.05, 0.3, GUARD); c.emote('yell', 0.7); });
F_('slap', (c, t, u) => { const s = c.other, f = smooth(c.hitAt - 0.2, c.hitAt + 0.2, u); c.spine(0.05, tw(s) * mix(-0.3, 0.4, f)); c.reach(s, 'c', mix(0.45, -0.2, f), 0.15, mix(0.3, 0.5, sin(f * Math.PI)) , { f: [mix(0.3, -0.8, f), 0.6, 0.6], n: [-1, 0, 0.5], g: 'flat', e: [1, -0.4, 0] }); c.emote('angry', 0.8); });
F_('kick', (c, t, u) => { const h = land(c, u, 0.5); if (stand(c)) { c.plant(); c.hips(0.04, -0.03, 0); c.step(R, -0.05, 0.6 * h, 0.65 * h); c.settle(); } c.spine(-0.2 * h); c.both('c', 0.4, -0.3, 0.1, { g: 'fist', w: h }); c.emote('angry', 0.7); });
F_('tackle', (c, t, u) => { const e = env(u, 0.05, c.hitAt, 0.65, 1); if (stand(c)) { c.plant(); c.step(L, 0, 0, 0.5 * e); c.step(R, 0, 0.1 * e, -0.2 * e); c.hips(0, -0.3 * e, 0.45 * e, 0.6 * e); c.settle(); } c.spine(0.5 * e); c.head(-0.6 * e); c.both('c', 0.2, 0.1, 0.5, { f: [-0.5, 0, 1], n: [-1, 0, 0], g: 'open', e: [1, 0, 0], w: e }); c.emote('yell', 0.7 * e); });
F_('grab', (c, t, u) => { const h = land(c, u, 0.5), e = E1(u, 0.3, 0.7); shift(c, 0, -0.04 * e, 0.1 * h); c.spine(0.2 * h); c.both('c', 0.15, -0.1, 0.4 + 0.22 * h, { f: [0, 0, 1], n: [-1, -0.3, 0], g: u < c.hitAt ? 'claw' : 'fist', w: e }); });

const dodge = dir => (c, t, u) => { const e = E1(u, 0.3, 0.5); shift(c, dir * 0.25 * e, -0.12 * e, 0, 0, 0, dir * 0.15 * e); c.spine(0.1 * e, 0, dir * 0.35 * e); c.head(0, 0, -dir * 0.1 * e); c.both('c', 0.15, 0.05, 0.25, { f: [0, 1, 0.2], n: [0, 0, 1], g: 'open', w: e }); c.emote('scared', 0.7 * e); };
F_('dodge_l', dodge(1)); F_('dodge_r', dodge(-1));
F_('duck', (c, t, u) => { const e = E1(u, 0.3, 0.55); squat(c, 0.4 * e, 0.6 * e); c.both('h', 0.08, 0.1, 0.0, { f: [-0.8, 0.3, 0], n: [0, -1, 0], g: 'open', e: [1, 0, 0.5], w: e }); c.emote('wince', e); });
F_('hit_face', (c, t, u) => { const e = hit(u, 0.12, 0.12, 0.85); shift(c, 0, -0.04 * e, -0.1 * e); c.spine(-0.25 * e, 0.3 * e); c.head(-0.4 * e, 0.6 * e); c.look = 0; c.both('c', 0.4, -0.2, 0.15, { g: 'open', w: e * 0.7 }); c.emote('wince', e); });
F_('hit_gut', (c, t, u) => { const e = hit(u, 0.15, 0.15, 0.85); shift(c, 0, -0.12 * e, -0.12 * e, 0.3 * e); c.spine(0.6 * e); c.head(0.2 * e); c.look = 0; c.both('c', 0.08, -0.35, 0.2, { f: [-1, 0, 0], n: [0, 0, -1], g: 'relax', w: e }); c.emote('pained', e); });
F_('stagger', (c, t, u) => { const e = E1(u, 0.15, 0.6), s = sin(u * TAU * 2) * e; if (stand(c)) { c.plant(); c.step(R, 0.08 * e, 0, -0.3 * e); c.step(L, 0.05 * e, 0, -0.1 * e); c.hips(s * 0.08, -0.08 * e, -0.18 * e); c.settle(); } c.spine(-0.2 * e, 0, s * 0.15); c.head(-0.2 * e, 0, s * 0.2); for (const k of [L, R]) c.reach(k, 'c', 0.55, -0.05 + osc(t, 2.5, k * 0.5) * 0.2, 0.15, { g: 'spread', w: e }); c.emote('pained', e); });
F_('zap', (c, t, u) => { const e = E1(u, 0.05, 0.85), j = sin(t * 70) * e, j2 = sin(t * 53 + 1) * e; c.look = 0; shift(c, j * 0.015, -0.03 * e + j2 * 0.01, 0); c.spine(-0.15 * e + j * 0.04, j2 * 0.08, j * 0.05); c.head(-0.2 * e, j2 * 0.15, j * 0.1); c.shrug(0.15 * e); c.both('c', 0.4 + j * 0.03, -0.15 + j2 * 0.04, 0.15, { f: [0.5, 0.5, 0.6], n: [0, 0, 1], g: 'spread', e: [1, -0.5, 0], w: e }); c.emote('strain', e); });
F_('bow', (c, t, u) => { const e = E1(u, 0.3, 0.65); shift(c, 0, 0, -0.08 * e, 0.5 * e); c.spine(0.5 * e); c.look = 0; c.reach(R, 'c', 0.0, -0.3, 0.2, { f: [-1, 0, 0], n: [0, 0, -1], g: 'flat', w: e }); c.reach(L, 'c', 0.6, -0.1, 0.1, { f: [1, 0, 0.3], n: [0, 1, 0.3], g: 'open', w: e }); });
F_('spin', (c, t, u) => { const a = ease(u) * TAU, e = E1(u); c.look = 0; c.both('c', 0.6, -0.1, 0.05, { g: 'open', w: e }); if (stand(c)) { c.rig.bend(B.hips, 0, a, 0); c.air = true; } else c.spine(0, sin(a) * 0.5); });
F_('jump_joy', (c, t, u) => { const pre = env(u, 0, 0.15, 0.18, 0.3) + env(u, 0.7, 0.8, 0.85, 1), air = clamp((u - 0.25) / 0.5, 0, 1), y = sin(air * Math.PI) * 0.3; if (stand(c)) { c.plant(); c.step(L, 0, y + 0.08 * sin(air * Math.PI), -0.05 * sin(air * Math.PI)); c.step(R, 0, y + 0.1 * sin(air * Math.PI), 0); c.hips(0, y - 0.15 * pre, 0); c.settle(); c.air = y > 0; } cheerArms(c, t); c.emote('laugh', 0.9); });
const carIn = (c, f) => { if (!stand(c)) return; c.plant(); c.step(L, 0.2 * f, 0.1 * sin(f * Math.PI), 0.3 * f); c.step(R, 0, 0, 0.3 * f); c.hips(0.15 * f, -0.5 * f, -0.05, 0.3 * sin(f * Math.PI)); c.settle(); c.spine(0.4 * sin(f * Math.PI)); };
F_('enter_car', (c, t, u) => carIn(c, ease(u)), { stay: true });
F_('exit_car', (c, t, u) => carIn(c, 1 - ease(u)), { from: true });
F_('peek', (c, t, u) => { const e = E1(u, 0.3, 0.7); shift(c, 0.1 * e, -0.05 * e, 0); c.spine(0.15 * e, 0, 0.4 * e); c.head(0, 0.2 * e, -0.2 * e); c.reach(L, 'c', 0.3, 0.0, 0.35, { f: [0, 1, 0.2], n: [0, 0, 1], g: 'flat', w: e }); });
F_('feed', (c, t, u) => { const e = E1(u, 0.35, 0.6), s = c.hand; shift(c, 0, -0.15 * e, -0.1 * e); c.spine(0.3 * e, tw(s) * 0.4 * e); c.head(0, -tw(s) * 0.5 * e); c.reach(s, 'c', 0.1, -0.25, 0.7, { f: [0, -0.3, 1], n: [0, -1, 0], g: u < c.hitAt ? 'pinch' : 'open', w: e }); c.emote('scared', 0.8 * e); });
F_('slam_table', (c, t, u) => { const w = wind(c, u), h = land(c, u, 0.55), d = smooth(c.hitAt - 0.15, c.hitAt, u); c.spine(0.25 * h - 0.1 * w); const y = c.kind === 'sit' ? -0.2 : -0.45; c.both('c', 0.2, mix(0.05, y, d), 0.42, H([0, 0, 1], [0, -1, 0], 'fist')); c.emote('angry', 1); });
F_('faint_check', (c, t, u) => { const e = E1(u, 0.3, 0.7); squat(c, 0.35 * e, 0.7 * e); c.reach(R, 'c', 0.1, -0.4 + Math.abs(osc(t, 3)) * 0.06, 0.5, { f: [0, -0.5, 1], n: [0, -1, 0], g: 'open', w: e }); c.emote('confused', e); });

// ------------------------------------------------------------ going down
const fall = (name, o_) => A(name, { full: true, down: true, front: !!o_.front, quick: true, src: 'idle', fn(c, t, u) {
  const pre = o_.pre || 0, f = clamp((u - pre) / ((o_.end || 0.75) - pre), 0, 1), r = pre ? env(u, 0, pre * 0.5, pre, pre + 0.2) : hit(u, 0.1, 0.1, 0.4);
  if (o_.react) o_.react(c, r, t, u);
  c.emote(f > 0.8 ? 'asleep' : o_.face || 'pained', 1);
  fallTo(c, f, o_.bed ? c.a.seat ?? 0.5 : 0, !!o_.front, o_.sprawl ?? 1, o_.buckle ?? 0.5);
  if (f >= 1 && !o_.soft) { const b = Math.max(0, sin(clamp((u - (o_.end || 0.75)) / 0.15, 0, 1) * Math.PI)) * 0.03; c.rig.wp[1] += b; c.rig.fk(0, 22); }
} });
fall('knockdown', { react: (c, r) => { c.spine(-0.3 * r); c.head(-0.4 * r); c.arm(L, 0.8 * r, 0.5 * r); c.arm(R, 0.8 * r, 0.5 * r); }, end: 0.6 });
fall('knocked_out', { pre: 0.25, react: (c, r, t) => { c.head(0.2 * r, 0, sin(t * 8) * 0.3 * r); c.spine(0, 0, 0.15 * r); }, buckle: 1, face: 'tired' });
fall('fall_front', { front: true, react: (c, r) => { c.spine(0.3 * r); c.arm(L, 1.2 * r); c.arm(R, 1.2 * r); }, buckle: 0.3, end: 0.65 });
fall('collapse', { pre: 0.15, buckle: 1.3, end: 0.85, sprawl: 0.6, face: 'tired', react: (c, r) => { c.head(0.4 * r); c.spine(0.2 * r); } });
fall('lie_down', { bed: true, buckle: 1, end: 0.9, sprawl: 0.2, soft: true, face: 'tired' });
fall('tackled', { react: (c, r) => { c.spine(0.4 * r); c.arm(L, 1 * r, 0.6 * r); c.arm(R, 1 * r, 0.6 * r); }, end: 0.55, face: 'shocked' });
fall('faint', { pre: 0.3, buckle: 0.1, end: 0.8, sprawl: 0.5, face: 'tired', react: (c, r) => { c.head(-0.3 * r); c.reach(R, 'h', 0.02, 0.04, 0.05, { f: [-1, 0.2, 0], n: [0, 0, 1], g: 'relax', e: [1, 0, 0.3], w: r }); } });
