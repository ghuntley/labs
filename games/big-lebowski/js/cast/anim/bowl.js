// The bowling delivery, solved for each body so that the ball leaves the hand exactly where BOWL says.
import { BOWL } from '../../core/moves.js';
import { B, UCHEST } from './skeleton.js';
import { clamp, lerp, smooth } from './math.js';
import { keys, ss, seg, env, mix3, wave, outCubic } from './poser.js';

export const BALL_R = 0.1085;
const REL = BOWL.releaseSec, END = BOWL.sec, A = BOWL.approachM, R = BOWL.release, H0 = BOWL.hand;

// back: height of the backswing (rad), low: depth of the slide, flair: flourish after release, wob: unsteadiness, lean
const STYLE = {
  steady: { back: 1.55, low: 1, flair: 0, wob: 0, twist: 0.5, hold: 0.35, arm: 1 },
  showboat: { back: 2.0, low: 1.12, flair: 1, wob: 0, twist: 1, hold: 0.5, arm: 1.25 },
  sloppy: { back: 1.15, low: 0.8, flair: 0, wob: 1, twist: 0.1, hold: 0.2, arm: 0.7 },
  power: { back: 1.9, low: 1.1, flair: 0.3, wob: 0, twist: 0.8, hold: 0.4, arm: 1.1 },
  straight: { back: 1.4, low: 0.9, flair: 0, wob: 0, twist: 0, hold: 0.3, arm: 0.9 },
};
const styleOf = p => STYLE[p?.style] || STYLE.steady;

/** Both hands around a ball centred at c. left: weight of the supporting hand. In f and n, x runs outward. */
export function cradle(P, c, { f = [-0.25, 0.1, 1], n = [-0.35, 1, 0.1], left = 1, e = [0.5, -1, -0.4], g = 'ball' } = {}) {
  const l = Math.hypot(...n) || 1, d = BALL_R + 0.005;
  const nn = [n[0] / l, n[1] / l, n[2] / l];
  P.reachTo(1, [c[0] + nn[0] * d, c[1] - nn[1] * d, c[2] - nn[2] * d], { f, p: nn, e, g, soft: 0 });
  if (left > 0.01) P.reachTo(0, [c[0] + d * 0.95, c[1] - d * 0.3, c[2] + 0.01], { f: [-0.2, 0.35, 1], p: [-1, 0.3, 0], e: [0.6, -1, -0.3], g: 'cup', w: left, soft: 0 });
  P.ball = c;
}

// How far back the body stands so that the ball clears the belly.
const setback = P => -Math.max(0, P.m.belly.front + BALL_R + 0.02 - H0[2]);

function stance(P, t, st) {
  const z = setback(P), br = wave(t, 0.3) * 0.004;
  P.clear();
  P.hip(0, P.hip0 - 0.05 * P.k + br, z - 0.03);
  P.tilt(0.12, 0, 0); P.spine(0.16 + st.wob * 0.05, 0, st.wob * 0.05); P.head(-0.22);
  P.shoulder(1, 0, 0.15); P.shoulder(0, 0, 0.15);
  P.foot(0, 0.11 * P.k, P.ankle, z + 0.04, { yaw: 0.08 }); P.foot(1, -0.11 * P.k, P.ankle, z - 0.04, { yaw: 0.08 });
}

export function bowlReady(P, t, p) {
  const st = styleOf(p); stance(P, t, st);
  if (st.flair > 0.5) P.spine(0, wave(t, 0.5) * 0.03, 0);
  cradle(P, H0.slice());
  P.look(0.3).emote('focus', 0.5);
}

export function bowlHold(P, t, p) {
  P.spine(-0.04); P.shoulder(0, 0, 0.12); P.shoulder(1, 0, 0.12);
  cradle(P, H0.slice());
}

// Footfalls of a four-step approach: [side, lift, land, z landed]
const STEPS = [[1, 0.02, 0.36, 0.45], [0, 0.32, 0.70, 1.12], [1, 0.66, 1.04, 1.8], [0, 0.98, 1.34, A - 0.25]];

function footAt(P, i, t, z0) {
  let z = z0 + (i ? -0.04 : 0.04), lift = 0, pitch = 0;
  for (const [s, a, b, to] of STEPS) {
    if (s !== i) continue;
    if (t >= b) { z = to; continue; }
    if (t > a) { const u = seg(t, a, b); z = lerp(z, to, smooth(u)); lift = Math.sin(u * Math.PI) * 0.07; pitch = lerp(0.5, -0.15, u) * Math.sin(u * Math.PI); }
    break;
  }
  return [z, lift, pitch];
}

export function bowl(P, t, p) {
  const st = styleOf(p), z0 = setback(P), k = P.k;
  t = clamp(t, 0, END);
  // body travel
  const z = keys([[0, z0 - 0.03], [0.36, 0.28], [0.72, 0.85], [1.08, 1.55], [1.36, A - 0.36], [REL, A - 0.12], [1.75, A - 0.05], [2.05, A - 0.03], [END, A]], t);
  const rec = ss(1.5 + st.hold, END - 0.02, t);           // recovery to standing
  const down = keys([[0, 0], [0.4, 0.06], [0.8, 0.18], [1.1, 0.4], [1.4, 0.92], [REL, 1], [1.9, 1]], t) * (1 - rec);
  const lean = keys([[0, 0.28], [0.4, 0.3], [0.8, 0.4], [1.1, 0.6], [1.4, 1.0], [REL, 1.05], [1.8, 0.9]], t) * (1 - rec);
  // swing angle: 0 hanging, negative behind, positive ahead
  const sw = keys([[0, 1.2], [0.3, 1.15], [0.72, -0.1], [1.12, -st.back], [1.3, -st.back * 0.6], [REL, 0.42], [1.72, 1.9 * st.arm + 0.3], [2.0, 2.0 * st.arm + 0.3], [END, 0.2]], t);
  const wob = st.wob * Math.sin(t * 9) * (1 - rec);

  // depth of the slide that lets this arm reach the release point
  const armR = P.armLen + P.m.palm[0] + BALL_R;
  const torso = torsoLen(P);
  const shY = R[1] + armR * 0.86;
  const lowHip = clamp(shY - torso * Math.cos(1.05) + 0.02, 0.46 * k, 0.72 * k);
  const hipY = lerp(P.hip0 - 0.05 * k, lowHip, down) + rec * 0.035 * k;
  const hipX = lerp(0, R[0] + P.sh[0] + 0.02, ss(0.3, 1.3, t)) * (1 - rec) + wob * 0.04;

  P.clear();
  P.hip(hipX, hipY, z);
  const twist = keys([[0, 0], [0.7, 0], [1.12, -0.3], [REL, -0.05], [1.75, 0.25], [2.1, 0.2]], t) * (1 - rec);
  P.tilt(lean * 0.55, twist * 0.3, 0.12 * down);
  P.spine(lean * 0.45, twist * 0.7, 0.2 * down + wob * 0.08 + st.wob * 0.05 * (1 - rec));
  P.head(-lean * 0.8, -twist * 0.8, -0.22 * down);
  P.shoulder(1, -0.3 * down, 0.15 * (1 - ss(0, 0.5, t)) + 0.1 * env(t, 1.3, 1.5, 1.8, 2.2));
  P.shoulder(0, 0, 0.15 * (1 - ss(0, 0.5, t)));

  // feet
  const fw = 0.11 * k;
  let [lz, ll, lp] = footAt(P, 0, t, z0);
  if (t > 1.34) lz = lerp(A - 0.25, A + 0.1, outCubic(seg(t, 1.34, 1.62)));
  lz = lerp(lz, A, rec);
  P.foot(0, lerp(fw, fw * 0.8, down) + hipX * 0.5, P.ankle + ll, lz, { yaw: 0.08, pitch: lp });
  let [rz, rl, rp] = footAt(P, 1, t, z0), rx = -fw + hipX * 0.4, ryaw = 0.08;
  if (t > 1.12) {
    // the trail leg sweeps behind the sliding leg
    const u = ss(1.12, 1.55, t);
    rz = lerp(1.8, z - 0.7 * k, u); rx = lerp(rx, hipX + 0.22 * k * (1 - st.wob * 0.6), u); rl = 0.06 + 0.06 * Math.sin(u * Math.PI) + st.flair * 0.12 * u; rp = 0.9 * u; ryaw = lerp(0.08, -0.5, u);
    if (rec > 0) { rz = lerp(rz, A, rec); rx = lerp(rx, -fw - P.broad * 0.5, rec); rl = lerp(rl, 0, rec) + Math.sin(rec * Math.PI) * 0.06; rp *= 1 - rec; ryaw = lerp(ryaw, 0.12, rec); }
  }
  P.foot(1, rx, P.ankle + rl, rz, { yaw: ryaw, pitch: rp, knee: [0.1 + 0.5 * down, -0.1 * down, 1], toe: rp > 0 ? -rp * 0.6 : 0 });

  // the ball on its pendulum
  const sh = P.at(B.upperArmR);
  const r = armR * 0.93;
  let c = [lerp(sh[0], R[0], ss(0.5, 1.2, t)), sh[1] - Math.cos(sw) * r, sh[2] + Math.sin(sw) * r];
  c[1] = Math.max(c[1], R[1]);
  // pushaway out of the cradle
  const push = [lerp(H0[0], -0.12, ss(0, 0.4, t)), H0[1] - 0.02 * ss(0, 0.3, t), z - z0 + 0.03 + H0[2] + 0.14 * ss(0, 0.35, t)];
  c = mix3(push, c, ss(0.3, 0.68, t));
  c = mix3(c, R, ss(REL - 0.16, REL, t) * (t <= REL ? 1 : 1 - ss(REL, REL + 0.14, t)));
  if (t <= REL) c = [c[0], Math.max(c[1], R[1]), c[2]];

  // hand orientation along the swing
  const free = ss(0.3, 0.7, t);
  const tan = [0, Math.sin(sw), Math.cos(sw)], rad = [0, -Math.cos(sw), Math.sin(sw)];
  const turn = st.twist * ss(REL - 0.15, REL + 0.1, t);
  const f = mix3([-0.25, 0.1, 1], [-0.1, rad[1] - 0.3 * tan[1], rad[2] - 0.3 * tan[2]], free);
  const n = mix3([-0.35, 1, 0.1], [-0.2 - turn * 0.8, tan[1] * (1 - turn * 0.5), tan[2] * (1 - turn * 0.5)], free);
  const left = 1 - ss(0.35, 0.6, t);
  if (t <= REL) cradle(P, c, { f, n, left, e: [0.4, -0.6, -1] });
  else {
    const nl = Math.hypot(...n) || 1, g = [c[0] + n[0] / nl * BALL_R, c[1] - n[1] / nl * BALL_R, c[2] - n[2] / nl * BALL_R];
    const s2 = P.at(B.upperArmR), rest = [s2[0] - 0.06 - P.broad, s2[1] - P.armLen, s2[2] + 0.05];
    P.reachTo(1, mix3(g, rest, rec), { f: mix3(f, [0.05, -1, 0.1], rec), p: mix3(n, [-1, 0, 0], rec), e: [0.5, -1, -0.3], g: rec > 0.5 ? 'relaxed' : 'open', soft: 0.02 });
  }
  // the balancing arm
  if (left < 1) {
    const s0 = P.at(B.upperArmL), L = P.armLen * 0.9;
    const out = [s0[0] + L * 0.85, s0[1] - L * (0.35 - st.flair * 0.5) + wob * 0.1, s0[2] + L * 0.15 - 0.1 * down];
    const rest = [s0[0] + 0.06 + P.broad, s0[1] - P.armLen, s0[2] + 0.05];
    const tgt = mix3(mix3([c[0] + BALL_R, c[1] - 0.03, c[2]], out, 1 - left), rest, rec);
    P.reachTo(0, tgt, { f: mix3(mix3([-0.2, 0.35, 1], [1, -0.3 + st.flair * 0.5, 0.2], 1 - left), [0.05, -1, 0.1], rec), p: mix3([-1, 0.3, 0], [0, -1, 0], (1 - left) * (1 - rec)), e: [0.4, -0.8, -0.6], g: left > 0.5 ? 'cup' : 'relaxed' });
  }
  P.look(rec * 0.5).emote(st.flair > 0.5 ? 'smirk' : 'focus', 0.6 * (1 - rec));
}
function torsoLen(P) { const o = P.S.off; return o[B.spine * 3 + 1] + o[B.chest * 3 + 1] + o[UCHEST * 3 + 1] + P.sh[1]; }
