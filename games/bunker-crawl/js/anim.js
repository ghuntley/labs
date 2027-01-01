// Procedural animation. Poses are blended per frame from locomotion and an action layer.
import { B } from './rig.js';
import { clamp, lerp, smooth } from './util.js';

const S = Math.sin, C = Math.cos, PI = Math.PI, K = o => o;
// Conventions: negative x swings a hanging limb forward; positive x leans the spine forward.
// For the left arm (+x side) positive z lifts it outward.

// Keyframed action poses: [bone, x, y, z] triples, sampled between wind-up (A), strike (B).
const ACTS = {
  // horizontal slash right -> left
  slash: [K({ sp: [0.05, -0.7, 0], aR: [-1.3, 0, -1.2], fR: [-0.5, 0, 0], hR: [0.3, 0, 0], aL: [-0.6, 0, 0.3], fL: [-1.0, 0, 0] }),
    K({ sp: [0.25, 0.8, 0], aR: [-1.45, 0.9, -0.2], fR: [-0.15, 0, 0], hR: [0.9, 0, 0], aL: [0.2, 0, 0.5], fL: [-0.6, 0, 0] })],
  slash2: [K({ sp: [0.1, 0.8, 0], aR: [-1.4, 1.1, 0.2], fR: [-1.3, 0, 0], hR: [0.6, 0, 0], aL: [0, 0, 0.4], fL: [-0.8, 0, 0] }),
    K({ sp: [0.2, -0.8, 0], aR: [-1.4, -0.3, -1.1], fR: [-0.1, 0, 0], hR: [0.9, 0, 0], aL: [-0.7, 0, 0.2], fL: [-1.2, 0, 0] })],
  smash: [K({ sp: [-0.3, -0.2, 0], aR: [-3.0, 0, -0.2], fR: [-0.7, 0, 0], hR: [0, 0, 0], aL: [-2.6, 0, -0.1], fL: [-0.8, 0, 0], drop: -0.02 }),
    K({ sp: [0.65, 0.1, 0], aR: [-1.0, 0.2, 0], fR: [-0.1, 0, 0], hR: [0.9, 0, 0], aL: [-0.9, -0.3, 0], fL: [-0.3, 0, 0], drop: -0.2 })],
  stab: [K({ sp: [0.1, -0.6, 0], aR: [0.3, 0, -0.3], fR: [-1.6, 0, 0], hR: [1.4, 0, 0], aL: [-1.0, 0, 0.2], fL: [-0.6, 0, 0] }),
    K({ sp: [0.35, 0.6, 0], aR: [-1.6, 0.5, 0], fR: [0, 0, 0], hR: [1.7, 0, 0], aL: [0.5, 0, 0.4], fL: [-0.5, 0, 0], drop: -0.1 })],
  throw: [K({ sp: [-0.15, -0.7, 0], aR: [-2.6, 0, -0.6], fR: [-1.4, 0, 0], aL: [-1.3, 0.3, 0.2], fL: [-0.2, 0, 0] }),
    K({ sp: [0.4, 0.6, 0], aR: [-1.3, 0.5, 0], fR: [-0.1, 0, 0], aL: [0.3, 0, 0.4], fL: [-0.8, 0, 0], drop: -0.08 })],
  shoot: [K({ sp: [0.05, 0.35, 0], aR: [-1.55, 0.3, 0], fR: [-0.05, 0, 0], aL: [-1.4, -0.5, 0], fL: [-0.5, 0, 0] }),
    K({ sp: [-0.05, 0.35, 0], aR: [-1.8, 0.3, 0], fR: [-0.25, 0, 0], aL: [-1.5, -0.5, 0], fL: [-0.6, 0, 0] })],
  cast: [K({ sp: [0.15, 0, 0], aR: [-0.5, 0, -0.3], fR: [-1.6, 0, 0], aL: [-0.5, 0, 0.3], fL: [-1.6, 0, 0], drop: -0.08 }),
    K({ sp: [-0.2, 0, 0], aR: [-1.7, 0, -0.5], fR: [-0.1, 0, 0], aL: [-1.7, 0, 0.5], fL: [-0.1, 0, 0] })],
  raise: [K({ sp: [0.2, 0, 0], aR: [-0.4, 0, -0.2], fR: [-1.2, 0, 0], aL: [-0.4, 0, 0.2], fL: [-1.2, 0, 0], drop: -0.12 }),
    K({ sp: [-0.25, 0, 0], aR: [-2.7, 0, -0.6], fR: [-0.2, 0, 0], aL: [-2.7, 0, 0.6], fL: [-0.2, 0, 0], head: -0.3 })],
  shout: [K({ sp: [0.3, 0, 0], aR: [-0.8, 0.6, 0], fR: [-1.5, 0, 0], aL: [-0.8, -0.6, 0], fL: [-1.5, 0, 0], drop: -0.1 }),
    K({ sp: [-0.3, 0, 0], aR: [-0.3, 0, -1.3], fR: [-0.4, 0, 0], aL: [-0.3, 0, 1.3], fL: [-0.4, 0, 0], head: -0.35 })],
  strum: [K({ sp: [0.1, 0.5, 0], aR: [-0.5, 0.5, -0.3], fR: [-1.3, 0, 0], aL: [-0.9, 0, 0.7], fL: [-1.2, 0, 0], hR: [0, 0, 0] }),
    K({ sp: [-0.2, 0.4, 0], aR: [-0.1, 0.3, -0.6], fR: [-0.9, 0, 0], aL: [-1.1, 0, 0.7], fL: [-1.1, 0, 0], head: -0.2 })],
  punch: [K({ sp: [0, -0.6, 0], aR: [0.4, 0, -0.3], fR: [-1.8, 0, 0], aL: [-1.0, 0, 0], fL: [-1.4, 0, 0] }),
    K({ sp: [0.3, 0.7, 0], aR: [-1.6, 0.6, 0], fR: [0, 0, 0], aL: [-0.3, 0, 0.2], fL: [-1.6, 0, 0] })],
  claw: [K({ sp: [-0.1, 0, 0], aR: [-2.4, 0, -0.7], fR: [-0.6, 0, 0], aL: [-2.4, 0, 0.7], fL: [-0.6, 0, 0] }),
    K({ sp: [0.55, 0, 0], aR: [-1.0, 0.5, 0], fR: [-0.2, 0, 0], aL: [-1.0, -0.5, 0], fL: [-0.2, 0, 0], drop: -0.12 })],
};
const ZERO = [0, 0, 0];
const CH = { aR: B.armR, fR: B.foreR, hR: B.handR, aL: B.armL, fL: B.foreL, hL: B.handL };

function blendTo(P, b, v, w) { const r = P.r, i = b * 3; r[i] += (v[0] - r[i]) * w; r[i + 1] += (v[1] - r[i + 1]) * w; r[i + 2] += (v[2] - r[i + 2]) * w; }
const tmp = [0, 0, 0];
function applyKey(P, a, b, t, w) {
  for (const k in CH) { const x = a[k] || ZERO, y = b[k] || ZERO; if (!a[k] && !b[k]) continue; for (let i = 0; i < 3; i++) tmp[i] = x[i] + (y[i] - x[i]) * t; blendTo(P, CH[k], tmp, w); }
  const sx = lerp(a.sp[0], b.sp[0], t) * w, sy = lerp(a.sp[1], b.sp[1], t) * w;
  P.add(B.spine, sx * 0.5, sy * 0.45); P.add(B.chest, sx * 0.5, sy * 0.55); P.add(B.head, -sx * 0.5 + lerp(a.head || 0, b.head || 0, t) * w, -sy * 0.7);
  const dr = lerp(a.drop || 0, b.drop || 0, t) * w; if (dr) crouch(P, -dr);
}
function crouch(P, d) { // lower hips by d metres keeping feet planted
  if (d <= 0) return; const L = P.sk.hipY, a = Math.acos(clamp(1 - d / L, 0.2, 1));
  P.move(B.hips, 0, -d, 0); P.add(B.thighL, -a); P.add(B.thighR, -a); P.add(B.shinL, 2 * a); P.add(B.shinR, 2 * a); P.add(B.footL, -a); P.add(B.footR, -a);
}

export const newAnim = (seed = 0) => ({ ph: seed * 3, t: seed * 10, mv: 0, act: null, at: 0, adur: 0.4, hit: 0.3, flinch: 0, die: -1, lean: 0, look: 0, spin: 0, air: 0, tailV: 0, style: {} });
export function play(A, act, dur = 0.4, hit = 0.3) { A.act = act; A.at = 0; A.adur = dur; A.hit = hit; }

// st: { speed (0..1+), hold, shield, hunch, heavy, zombie }
export function animate(P, A, dt, st) {
  P.clear();
  A.t += dt; A.mv += ((st.speed || 0) - A.mv) * (1 - Math.exp(-14 * dt));
  const mv = clamp(A.mv, 0, 1.4), run = clamp(mv), t = A.t, sty = st.style || {};
  A.ph += dt * (st.speed > 0.05 ? (5.5 + 5.5 * mv) * (sty.cadence || 1) : 0);
  const ph = A.ph, sw = S(ph), amp = 0.75 * run * (sty.stride || 1);
  P.s[B.aux] = st.aux ? 1 : 0.0001;

  // locomotion
  const breathe = S(t * 2.1) * 0.02;
  P.move(B.hips, 0, (-0.04 + Math.abs(C(ph)) * 0.06) * run - 0.02 * run + (sty.bob ? S(t * 8) * sty.bob : 0), 0);
  P.set(B.hips, 0, sw * 0.14 * run, S(ph) * 0.03 * run + (sty.swagger || 0) * sw * run);
  for (const [s, th] of [[1, B.thighL], [-1, B.thighR]]) {
    const p = ph + (s > 0 ? 0 : PI), f = S(p), lift = Math.max(0, C(p));
    P.set(th, -f * amp - 0.25 * run * lift - 0.05, 0, s * (0.04 + (sty.wide || 0)));
    P.set(th + 1, 0.08 + (0.15 + 1.25 * lift) * run * (0.4 + 0.6 * Math.max(0, C(p - 0.5) * 0.5 + 0.5)) + 0.02);
    P.set(th + 2, (-0.1 + f * 0.3 - lift * 0.3) * run);
  }
  const hunch = (sty.hunch || 0);
  P.set(B.spine, 0.16 * run + hunch * 0.6 + breathe + A.lean, -sw * 0.12 * run, 0);
  P.set(B.chest, 0.06 * run + hunch * 0.5 + breathe, -sw * 0.16 * run, 0);
  P.set(B.head, -0.15 * run - hunch * 0.8, A.look + S(t * 0.7) * 0.12 * (1 - run), sty.tilt || 0);
  const armSw = 0.7 * run * (sty.arms ?? 1);
  P.set(B.armL, sw * armSw - 0.05, 0, 0.1 + (sty.wide || 0) * 1.5 + breathe); P.set(B.armR, -sw * armSw - 0.05, 0, -0.1 - (sty.wide || 0) * 1.5 - breathe);
  P.set(B.foreL, -0.25 - 0.9 * run); P.set(B.foreR, -0.25 - 0.9 * run);

  // stance by what is held
  const hold = st.hold;
  if (hold === 'melee') { blendTo(P, B.armR, [-0.25 - sw * 0.2 * run, 0, -0.18], 0.8); blendTo(P, B.foreR, [-0.95, 0, 0], 1); P.set(B.handR, 0.55, 0, 0); if (!st.calm) { blendTo(P, B.armL, [-0.35, 0, 0.15], 0.6 * (1 - run)); blendTo(P, B.foreL, [-1.1, 0, 0], 0.7); } }
  else if (hold === 'gun') { blendTo(P, B.armR, [-0.75, 0.25, -0.05], 1); blendTo(P, B.foreR, [-0.75, 0, 0], 1); blendTo(P, B.armL, [-0.85, -0.55, 0], 0.9); blendTo(P, B.foreL, [-0.7, 0, 0], 1); }
  else if (hold === 'staff') { blendTo(P, B.armR, [-0.3, 0, -0.15], 1); blendTo(P, B.foreR, [-1.15, 0, 0], 1); P.set(B.handR, 1.2, 0, 0); }
  else if (hold === 'fists') { blendTo(P, B.armR, [-0.6, 0, -0.2], 0.8); blendTo(P, B.armL, [-0.7, 0, 0.2], 0.8); P.set(B.foreR, -1.7); P.set(B.foreL, -1.7); }
  else if (hold === 'reach') { const w = S(t * 9) * 0.12; blendTo(P, B.armR, [-1.35 + w - hunch, 0, -0.15], 1); blendTo(P, B.armL, [-1.25 - w - hunch, 0, 0.2], 1); P.set(B.foreR, -0.3 + w); P.set(B.foreL, -0.5 - w); P.add(B.chest, 0, 0, S(t * 13) * 0.04); P.add(B.head, S(t * 17) * 0.06, S(t * 5) * 0.2, 0); }
  else if (hold === 'heavy') { blendTo(P, B.armR, [-0.2 - sw * 0.4 * run, 0, -0.3], 1); blendTo(P, B.armL, [-0.2 + sw * 0.4 * run, 0, 0.3], 1); P.set(B.foreR, -0.6); P.set(B.foreL, -0.6); }
  if (st.shield) { blendTo(P, B.armL, [-0.5, -0.3, 0.3], 1); blendTo(P, B.foreL, [-1.2, -0.6, 0], 1); }
  if (!st.calm && run < 0.5 && hold) { const k = 1 - run * 2; crouch(P, 0.05 * k); P.add(B.thighL, -0.22 * k); P.add(B.thighR, 0.12 * k); P.add(B.shinL, 0.15 * k); }

  // action layer
  if (A.act) {
    A.at += dt; const u = A.at / A.adur;
    if (A.act === 'roll' || A.act === 'dash') {
      const k = S(clamp(u) * PI);
      if (A.act === 'roll') { P.set(B.hips, smooth(u) * PI * 2 * 0.999 + 0.3 * k); P.move(B.hips, 0, -0.45 * k, 0); for (const b of [B.thighL, B.thighR]) { P.set(b, -1.9 * k); P.set(b + 1, 2.2 * k); } P.set(B.spine, 0.6 * k); P.set(B.armL, -1.2 * k, 0, 0.2); P.set(B.armR, -1.2 * k, 0, -0.2); P.set(B.foreL, -1.5 * k); P.set(B.foreR, -1.5 * k); }
      else { P.set(B.spine, 0.55); P.set(B.chest, 0.2); P.set(B.head, -0.5); P.move(B.hips, 0, -0.15, 0); P.set(B.thighL, -1.1); P.set(B.shinL, 1.0); P.set(B.thighR, 0.7); P.set(B.shinR, 0.5); P.set(B.armL, -1.5, -0.2, 0.1); P.set(B.armR, -1.5, 0.2, -0.1); P.set(B.foreL, -0.3); P.set(B.foreR, -0.3); }
    } else if (A.act === 'whirl') {
      P.set(B.armL, -0.2, 0, 1.4); P.set(B.armR, -0.2, 0, -1.4); P.set(B.foreL, -0.1); P.set(B.foreR, -0.1); P.set(B.handR, 0, 0, -1.2); crouch(P, 0.12); P.set(B.spine, 0.15);
    } else if (A.act === 'chan') {
      const k = ACTS[st.chanAct || 'cast'][1]; applyKey(P, k, k, 1, 1); P.add(B.chest, S(t * 40) * 0.02, S(t * 31) * 0.03); if (st.chanAct === 'strum') P.add(B.foreR, S(t * 30) * 0.35);
    } else if (A.act === 'leap') { applyKey(P, ACTS.smash[0], ACTS.smash[1], smooth((u - 0.7) / 0.3), 1); P.set(B.thighL, -1.2); P.set(B.shinL, 1.6); P.set(B.thighR, -0.3); P.set(B.shinR, 1.2); }
    else {
      const k = ACTS[A.act] || ACTS.slash, h = A.hit;
      // anticipation until `hit`, a fast strike, a short hold, then recover
      const strike = 0.12 + (A.slow ? 0.05 : 0);
      let w = 1, x;
      if (u < h) { x = 0; w = A.slow ? smooth(u / (h * 0.6)) : 1; }
      else if (u < h + strike) { const q = (u - h) / strike; x = 1 + 0.12 * S(q * PI) - (1 - q) ** 3; }
      else { x = 1; w = 1 - smooth((u - h - strike - 0.15) / Math.max(0.05, 1 - h - strike - 0.15)); }
      applyKey(P, k[0], k[1], x, w);
    }
    if (u >= 1 && !A.loop) A.act = null;
  }
  if (A.flinch > 0) { A.flinch = Math.max(0, A.flinch - dt * 5); const f = A.flinch; P.add(B.spine, -0.3 * f, 0.2 * f); P.add(B.head, -0.3 * f); P.add(B.armL, 0, 0, 0.3 * f); P.add(B.armR, 0, 0, -0.3 * f); }
  if (st.stun) { P.add(B.head, 0.3, S(t * 6) * 0.4, S(t * 4) * 0.2); P.add(B.spine, 0.2, 0, S(t * 3) * 0.1); blendTo(P, B.armL, [0, 0, 0.15], 0.8); blendTo(P, B.armR, [0, 0, -0.15], 0.8); }
  // coat follow-through
  A.tailV += ((0.12 + run * 0.55) - A.tailV) * (1 - Math.exp(-6 * dt));
  P.set(B.tail, A.tailV + S(ph * 2) * 0.06 * run + S(t * 1.7) * 0.02, 0, S(ph) * 0.06 * run);

  if (A.die >= 0) {
    A.die += dt; const u = clamp(A.die / 0.55), e = u * u, bounce = u >= 1 ? Math.max(0, S(clamp((A.die - 0.55) / 0.25) * PI)) * 0.06 : 0;
    const dir = A.dieDir || 1, side = A.dieSide || 0;
    P.clear(); P.s[B.aux] = 0.0001;
    const crumple = S(clamp(u * 1.4) * PI) * 0.5;
    P.set(B.hips, -dir * (1.5 * e - bounce), side * 0.5 * e, side * 0.25 * e);
    P.move(B.hips, 0, -(P.sk.hipY - 0.16 * P.sk.h) * e - crumple * 0.3, -dir * 0.3 * e);
    P.set(B.thighL, -0.25 * e - crumple, 0, 0.18 * e); P.set(B.shinL, 0.45 * e + crumple); P.set(B.thighR, -0.05 - crumple * 0.6, 0, -0.15 * e); P.set(B.shinR, 0.1 + crumple);
    P.set(B.armL, -0.4 * e, 0, 1.1 * e + 0.1); P.set(B.armR, -0.2 * e, 0, -0.9 * e - 0.1); P.set(B.foreL, -0.5 * e); P.set(B.foreR, -0.9 * e);
    P.set(B.spine, dir > 0 ? -0.05 : 0.1, 0.2 * side); P.set(B.head, dir > 0 ? 0.1 : -0.2, 0.7 * (side || 0.5) * e, 0);
    if (dir < 0) { P.set(B.armL, -2.6 * e, 0, 0.5); P.set(B.armR, -2.4 * e, 0, -0.6); }
  }
  return P;
}
