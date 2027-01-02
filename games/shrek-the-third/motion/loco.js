// Captured gaits. The body follows the take; each stance foot travels at exactly ground speed whatever the pace.
import { C, SIDE, G, MT, Q0, Q1, Q2, Q3, BANK, newPose, resetPose, blend, clamp, lerp, sm, damp, mixG, addG, usable, clip, pick, pose, meanOf, scratch, sample, fit, mirrorF, frame } from './kit.js';
import { castOf, addPosture } from './clips.js';
import { gaitParams, locomote, carryArms, guardArms } from '../beasts/rt/gait.js';
import { LIB, LOCO } from '../beasts/rt/clips.js';
import { TUNE } from '../beasts/rt/tuning.js';
import { ARM, blendMask } from '../beasts/rt/pose.js';

const ARMS = new Uint8Array(ARM.L.length); for (let i = 0; i < ARMS.length; i++) ARMS[i] = ARM.L[i] | ARM.R[i];
const NAMED = {
  march: { walk: 'g_march', noRun: 1, lift: 1.7, swing: 1.5, stride: 1.15 }, strut: { walk: 'g_strut', noRun: 1, swing: 1.3 }, tiptoe: { walk: 'g_creep', noRun: 1, tip: 1 }, skip: { walk: 'g_skip', noRun: 1, lift: 1.3 },
  stagger_walk: { walk: 'g_drunk', noRun: 1 }, sneak: { walk: 'g_sneaky g_stealth', noRun: 1 }, panic_run: { walk: 'g_flail', run: 'g_flail', force: 1 },
  carry_walk: { walk: 'g_carry', noRun: 1, keep: 'carry' }, charge_run: { run: 'g_run_angry', force: 1 }, sprint: { run: 'g_sprint', force: 1 }, run: { force: 0.85 },
  fight_walk: { walk: 'g_walk1', run: 'g_run', keep: 'fight' },
};
const MOOD = { idle_sad: 'g_sad', idle_angry: 'g_angry', idle_happy: 'g_elated', idle_proud: 'g_proud', idle_nervous: 'g_rushed', arms_crossed: 'g_folded', hands_hips: 'g_akimbo', cry: 'g_sad' };

// Per-clip foot geometry in (along, lateral) coordinates.
function geo(c) {
  if (c.geo) return c.geo;
  const dir = c.dir || 0, dx = Math.sin(dir), dz = Math.cos(dir), travel = c.s * c.u, g = { dx, dz, travel };
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    const f = c['f' + s], x = f[0] * k, z = f[1];
    g[s] = { mid: x * dx + z * dz - travel / 2, lat: x * dz - z * dx };
  }
  return (c.geo = g);
}
// Clip phase for a foot whose own phase is u under duty d.
const remap = (u, d, cd) => (u < d ? (u / d) * cd : cd + ((u - d) / (1 - d)) * (1 - cd));
const fr = x => x - Math.floor(x);

let FA, FB;
const foot = () => ({ a: 0, l: 0, y: 0, p: 0, w: 0, r: 0, k: 0 });
const f0 = [foot(), foot()], f1 = [foot(), foot()], f2 = [foot(), foot()];

// Evaluate one gait at phase ph into pose out and feet F.
function evalGait(S, c, ph, duty, travel, out, F, flip = false, lift = 1) {
  const g = geo(c), R = S.rig, K = BANK.K;
  FA ||= frame(); FB ||= frame();
  // body follows the left foot's remapping, softened
  const bodyPh = lerp(ph, remap(ph, duty, c.u), 0.5);
  sample(c, bodyPh * c.d, FA); if (flip) mirrorF(FA);
  fit(out, FA, R);
  const scale = travel / g.travel;
  for (let i = 0; i < 2; i++) {
    const src = (i ^ (flip ? 1 : 0)) ? 'R' : 'L', k = src === 'L' ? 1 : -1, ch = BANK.S[src], o = F[i];
    const off = i ? 0.5 : 0, u = fr(ph - off), coff = src === 'L' ? 0 : c.r;
    const cp = fr(coff + remap(u, duty, c.u));
    const n = c.n - 1, x = cp * n, a = Math.floor(x), b = a + 1, f = x - a, D = BANK.data, nc = BANK.nc, A = (c.o + a) * nc, B = (c.o + b) * nc;
    const v = j => D[A + j] + (D[B + j] - D[A + j]) * f;
    const fx = v(ch.fx) * k, fz = v(ch.fz), G0 = g[src];
    const along = fx * g.dx + fz * g.dz - G0.mid, lat = fx * g.dz - fz * g.dx;
    if (u < duty) { o.a = (0.5 - u / duty) * travel; o.y = 0; } else { o.a = along * scale; o.y = Math.max(0.015, v(ch.fy)) * lift; }
    // lateral offset in the body's frame, expressed for a forward gait
    o.l = (c.dir ? (fx) * (flip ? -1 : 1) : lat) ; o.m = c.dir ? 0 : clamp(G0.mid, -0.15, 0.15);
    if (c.dir) { o.z0 = fz - (along) * g.dz; o.x0 = (fx - along * g.dx) * (flip ? -1 : 1); } else { o.x0 = lat; o.z0 = o.m; }
    o.p = v(ch.fp); o.w = v(ch.fw); o.r = v(ch.fr); o.k = v(ch.kn);
    if (u < duty) { const su = u / duty; o.p *= 1 - sm(0.1, 0.25, su) * (1 - sm(0.55, 0.8, su)); }
  }
  void K;
  return out;
}
function mixFeet(A, B, w) { for (let i = 0; i < 2; i++) for (const k of FK) A[i][k] += (B[i][k] - A[i][k]) * w; }
const FK = ['a', 'y', 'p', 'w', 'r', 'k', 'x0', 'z0'];

function choose(S, gname, base) {
  if (S.gk === gname && S.gb === base) return S.gset;
  const K = S.K, N = NAMED[gname] || {}, mood = gname === 'walk' && MOOD[base];
  const neutral = pick(S, 'g_brisk g_walk1 g_walk2', 60), nrun = pick(S, 'g_run', 61), nspr = pick(S, 'g_sprint', 62);
  const walk = pick(S, mood || N.walk || K.walk, 63) || neutral, run = pick(S, N.run || K.run, 64) || nrun;
  const named = !!(N.walk || mood);
  S.gk = gname; S.gb = base;
  return (S.gset = { N, mood, walk, run, neutral: named ? walk : neutral, nrun: N.run ? run : nrun, nspr: N.run ? run : nspr, style: named ? 1 : K.style, back: clip('g_back'), left: clip('g_left'), backR: clip('g_backrun'), leftR: clip('g_leftrun') });
}

const P0 = newPose(), MM = newPose();
let startPhase = null;
export const onStart = f => { startPhase = f; };
export function locoHook(fig, P, gs, st, c) {
  if (!MT.on.loco || !usable(fig)) return false;
  const gname = gs.gname; if (gname === 'crawl' || gname === 'push') return false;
  const S = castOf(fig); if (S.K.odd >= 1) return false;
  const R = fig.rig, base = st.baseName || 'idle', set = choose(S, gname, base); if (!set.walk) return false;
  const W = R.scaleW || 1, L = R.L * W, v = gs.speed / L, sty = R.style, N = set.N;
  const gp = gaitParams(R, gs.speed, gs.G, gs.gp);
  const rk = sty.runAt || 1;
  let run = N.noRun ? 0 : sm(MT.runBlend[0] * rk, MT.runBlend[1] * rk, v);
  if (N.force) run = Math.max(run, N.force === 1 ? 1 : sm(0.8, 2, v) * N.force);
  const spr = sm(MT.sprintBlend[0], MT.sprintBlend[1], v);
  const sw = set.style, rw = set.style * (N.run ? 2.3 : MT.styleRunMul);
  // stride and duty from the takes, stretched with speed
  const strideOf = (cl, ref) => { const nat = cl.s, ratio = v / Math.max(0.3, cl.v); return nat * clamp(ratio ** MT.strideExp, MT.minStrideMul, MT.maxStrideMul) * (ref || 1); };
  // short-striding stylised takes borrow length from the neutral gait so cadence stays sane
  const refW = TUNE.walkStride * (Math.max(v, 0.3) / 1.6) ** TUNE.strideExp, refR = TUNE.runStride * (Math.max(v, 1) / 5) ** TUNE.strideExp;
  const sW = clamp(lerp(strideOf(set.neutral), strideOf(set.walk), sw), refW * 0.7, refW * 1.35), sR = clamp(lerp(lerp(strideOf(set.nrun), strideOf(set.nspr), spr), strideOf(set.run), clamp(rw)), refR * 0.9, refR * 1.3) * MT.runStrideMul;
  let stride = lerp(sW, sR, run) * (sty.stride || 1) * (gs.G.stride && !N.walk ? gs.G.stride : 1) * (N.stride || 1);
  // sideways and backward steps are shorter
  let dx = gs.dx, dz = gs.dz;
  // someone wheeling round to set off is not strafing
  const wheeling = MT.on.blend && Math.abs(st.turnV) > 3 && N.keep !== 'fight' && !c.a?.act;
  S.wheel = damp(S.wheel || 0, wheeling ? 1 : 0, wheeling ? 20 : 6, gs.dt);
  const dirK = 1 - S.wheel * 0.8;
  const side = Math.abs(dx), backw = sm(-0.2, -0.7, dz) * dirK, sidew = sm(0.45, 0.9, side) * (1 - backw) * dirK;
  stride *= 1 - 0.3 * backw - (MT.on.blend ? 0.45 : 0.3) * sidew;
  let duty = lerp(clamp(lerp(set.neutral.u, set.walk.u, sw), 0.55, 0.68), clamp(lerp(set.nrun.u, set.run.u, clamp(rw)), 0.28, 0.38) - spr * 0.05, run);
  const maxC = MT.maxCadenceHz * (sty.cadence || 1) * clamp(0.9 / Math.sqrt(L), 0.8, 1.5);
  let cad = v / stride; if (cad > maxC) { cad = maxC; stride = v / cad; }
  if (cad < TUNE.minCadenceHz && v > 0.05) { cad = Math.max(cad, Math.min(TUNE.minCadenceHz, v / 0.5)); stride = v / cad; }
  const span = MT.maxSpan * (sty.span || 1);
  if (stride * duty > span) { const c2 = Math.min(maxC * 1.25, (v * duty) / span); if (c2 > cad) { cad = c2; stride = v / cad; } duty = Math.max(MT.minDuty, Math.min(duty, span / stride)); }
  const travel = stride * duty;
  if (startPhase && S.bl?.planted && !S.bl.wasMoving && !S.bl.started && (c.a?.speed || 0) > 0.4 * L) { const p0 = startPhase(S, duty, dx, dz); if (p0 >= 0) { st.phase = p0; S.bl.started = true; } }
  st.phase = fr(st.phase + gs.dt * cad); gs.phase = st.phase;
  gp.stride = stride; gp.cad = cad; gp.duty = duty; gp.run = run;
  const ph = st.phase, amt = clamp(v / 1.2), lift = (0.45 + 0.55 * amt) * lerp(1, sty.lift || 1, 0.6) * lerp(1, MT.runLiftMul, run) * (N.lift || 1);

  P0.set(P); resetPose(P); (S.rest ||= newPose()).set(P0);
  // walk
  if (run < 0.999) {
    if (sw >= 0.999 || set.walk === set.neutral) evalGait(S, set.walk, ph, duty, travel, P, f0, false, lift);
    else { evalGait(S, set.neutral, ph, duty, travel, P, f0, false, lift); evalGait(S, set.walk, ph, duty, travel, Q0, f1, false, lift); mixG(P, Q0, sw, G.all); mixFeet(f0, f1, sw); }
  }
  if (run > 0.001) {
    const O = run < 0.999 ? Q1 : P, F = run < 0.999 ? f2 : f0, r = clamp(rw);
    if (r >= 0.999 || (set.run === set.nrun && spr < 0.01)) evalGait(S, set.run, ph, duty, travel, O, F, false, lift);
    else {
      if (spr < 0.999) evalGait(S, set.nrun, ph, duty, travel, O, F, false, lift);
      if (spr > 0.001) { if (spr >= 0.999) evalGait(S, set.nspr, ph, duty, travel, O, F, false, lift); else { evalGait(S, set.nspr, ph, duty, travel, Q2, f1, false, lift); mixG(O, Q2, spr, G.all); mixFeet(F, f1, spr); } }
      if (set.run !== set.nrun && r > 0.01) { evalGait(S, set.run, ph, duty, travel, Q2, f1, false, lift); mixG(O, Q2, r, G.all); mixFeet(F, f1, r); }
    }
    if (O !== P) { mixG(P, O, run, G.all); mixFeet(f0, F, run); }
  }
  // strafing and backing up
  const dw = Math.max(sidew, backw);
  if (dw > 0.01) {
    const dc = backw > sidew ? (run > 0.5 ? set.backR : set.back) : (run > 0.5 ? set.leftR : set.left);
    if (dc) { evalGait(S, dc, ph, duty, travel, Q0, f1, backw <= sidew && dx < 0, lift); mixG(P, Q0, dw * 0.85, G.all); mixFeet(f0, f1, dw); }
    if (MT.on.blend && sidew > 0.01) {
      // hips open toward the travel while the chest keeps facing ahead; feet pass one in front of the other
      const sg = Math.sign(dx), open = 0.45 * sidew * sg;
      P[C.hry] = lerp(P[C.hry], open, sidew); P[C.sy] = lerp(P[C.sy], -open * 0.6, sidew); P[C.cy] = lerp(P[C.cy], -open * 0.2, sidew); P[C.ny] = lerp(P[C.ny], -open * 0.2, sidew);
      for (let i = 0; i < 2; i++) { const k = i ? -1 : 1, o = f0[i], leadF = k === sg; o.x0 = lerp(o.x0, k * 0.1, sidew); o.z0 = lerp(o.z0, leadF ? 0.08 : -0.08, sidew); o.w = lerp(o.w, open * k + 0.15, sidew); o.k = lerp(o.k, 0.15, sidew); o.y = lerp(o.y, Math.max(o.y, 0.08 * (o.y > 0 ? 1 : 0)), sidew); }
    }
  }
  // amplitude
  let M = meanOf(S, run > 0.5 ? set.run : set.walk);
  if (run > 0.001 && run < 0.999) { const a = meanOf(S, set.walk), b = meanOf(S, set.run); for (const k of G.hands) MM[k] = lerp(a[k], b[k], run); MM[C.hy] = lerp(a[C.hy], b[C.hy], run); M = MM; }
  const amp = 0.5 + 0.5 * amt;
  const am = lerp(MT.locoArmMul * (N.swing || 1) * lerp(1, sty.arms || 1, 0.5), 1, dw) * amp;
  for (const k of G.hands) P[k] = M[k] + (P[k] - M[k]) * am;
  P[C.hy] = M[C.hy] + (P[C.hy] - M[C.hy]) * MT.locoBobMul * lerp(1, sty.bob || 1, 0.5);
  P[C.hx] *= lerp(1, sty.sway || 1, 0.5); P[C.hrz] *= lerp(1, sty.roll || 1, 0.6);
  P[C.hz] = clamp(P[C.hz], -0.1, 0.1) * 0.5;
  // character posture
  addPosture(S, P, c, 0.5 * (1 - sw * 0.5));
  const lean = (run * MT.runLeanRad + clamp(v - 6, 0, 6) * 0.015) * (1 - dw); P[C.sx] += lean * 0.6 - backw * 0.1; P[C.hrx] += lean * 0.4; P[C.nx] -= lean * 0.7;
  if (gname === 'charge_run') { P[C.sx] += 0.25; P[C.cx] += 0.12; P[C.nx] -= 0.25; P[C.cuL] = P[C.cuR] = 1; }
  if (gname === 'sprint') P[C.sx] += 0.08;
  const width = (sty.width || 0) * 0.7 + R.wide * 0.05 + (S.K.width || 0);
  // hips sink a little when strides stretch beyond the take
  const nat = lerp(set.walk.s * set.walk.u, set.run.s * set.run.u, run);
  P[C.hy] -= clamp(travel - nat, 0, 0.6) * 0.18 * (1 - run * 0.5) + 0.01;
  P[C.hy] = Math.min(P[C.hy], 0.02 + 0.1 * run);

  for (let i = 0; i < 2; i++) {
    const s = i ? 'R' : 'L', k = i ? -1 : 1, ch = SIDE[s], o = f0[i], u = fr(ph - i * 0.5), stance = u < duty;
    const a = stance ? (0.5 - u / duty) * travel : o.a;
    const x = o.x0 + a * dx, z = o.z0 + a * dz;
    P[ch.fx] = x * k + width; P[ch.fz] = z; P[ch.fy] = stance ? 0 : Math.max(0.02, o.y);
    P[ch.fp] = N.tip ? 0.7 : o.p * amt * clamp(dz + 0.3); P[ch.fw] = o.w + (sty.toeOut || 0); P[ch.fr] = o.r * 0.5; P[ch.kn] = clamp(o.k, -0.2, 0.8) + width * 2 + (sty.knees || 0);
    if (N.keep === 'fight') P[ch.fz] += (i ? -0.1 : 0.1) * (MT.on.blend ? 1 - sidew : 1);
    P[ch.ax] += (sty.armOut || 0) * 0.7;
    if (run > 0 && !N.walk && dw < 0.5) {
      // pump the arms and drive the knees harder than a jogger would
      const f = Math.cos((ph - i * 0.5) * Math.PI * 2 - 0.3) * -1 * run;
      P[ch.ay] = lerp(P[ch.ay], Math.max(P[ch.ay], -0.62), run); P[ch.az] += f * MT.runPump + 0.06 * run; P[ch.ay] += Math.max(0, f) * 0.14; P[ch.ax] += R.wide * 0.08 * run - Math.max(0, f) * 0.06;
      if (!stance) { const w = (u - duty) / (1 - duty); P[ch.fy] += Math.sin(w * Math.PI) * 0.1 * run; P[ch.fz] -= Math.sin(Math.min(1, w * 1.6) * Math.PI) * 0.12 * run * dz; }
    }
    if (run > 0.3 && !N.walk) P[ch.cu] = Math.max(P[ch.cu], 0.7 * run);
  }
  if (MT.on.blend && sidew > 0.01) { // never cross the ankles
    const gap = P[C.fxL] + P[C.fxR], min = -0.05; if (gap < min) { const m = (min - gap) * 0.5 * sidew; P[C.fxL] += m; P[C.fxR] += m; }
  }
  // keep the planted legs within reach
  for (let i = 0; i < 2; i++) {
    const ch = SIDE[i ? 'R' : 'L']; if (P[ch.fy] > 0) continue;
    const hx = (P[ch.fx]) - P[C.hx] * (i ? -1 : 1), hz = P[ch.fz] - P[C.hz], h2 = hx * hx + hz * hz, maxY = Math.sqrt(Math.max(0.2, 0.985 - h2)) - 1;
    if (P[C.hy] > maxY && P[ch.fp] < 0.3) P[C.hy] = maxY;
  }
  if (N.tip) { for (const s of 'LR') { const ch = SIDE[s], f = sin2(ph, s); P[ch.ax] = 0.35; P[ch.ay] = -0.3 + f * 0.1; P[ch.az] = 0.5; P[ch.ex] = 0.6; P[ch.ey] = -1; P[ch.ez] = -0.2; P[ch.wb] = 1.0; P[ch.wt] = 0; P[ch.cu] = 0.5; } }
  if (gname === 'panic_run') { P[C.jaw] = 0.7; P[C.cuL] = P[C.cuR] = 0.05; P[C.ny] += Math.sin(gs.t * 5) * 0.3; for (let i = 0; i < 2; i++) { const ch = SIDE[i ? 'R' : 'L'], f = Math.sin(gs.t * 15 + i * 2); P[ch.ax] += f * 0.15 + 0.1; P[ch.ay] += f * 0.15; P[ch.az] += Math.cos(gs.t * 12 + i) * 0.2; P[ch.wt] = f * 0.5; } }
  if (gname === 'stagger_walk') { const w = Math.sin(gs.t * 1.7) + 0.5 * Math.sin(gs.t * 2.9); P[C.sz] += w * 0.1; P[C.nz] -= w * 0.15; }
  if (N.keep === 'carry') { carryArms(P, R); if (c.a?.f?.held || c.data?.overhead) blendMask(P, P0, 1, ARMS); P[C.sx] -= 0.08; }
  if (N.keep === 'fight') { blendMask(P, P0, 1, ARMS); P[C.hy] -= 0.08; mixG(P, P0, 0.5, G.torso); mixG(P, P0, 0.6, G.head); P[C.hry] = lerp(P[C.hry], P0[C.hry], 0.5); }
  if (sty.toddler) blendMask(P, P0, 1, ARMS);
  P[C.wag] = 0.5 * amt; P[C.ear] = -run * 0.5; P[C.plant] = 1; P[C.air] = 0; P[C.look] = P0[C.look];
  const keep = LIB[base]?.upperKeep;
  if (keep || (!LOCO[c.a?.base] && LIB[base]?.arms)) { if (!set.mood) blendMask(P, P0, 1, keep === true || !keep ? ARMS : keep); }
  LIB[gname]?.post?.(P, gs.t, c, gs);
  const gt = S.gait ||= {}; gt.ph = ph; gt.duty = duty; gt.travel = travel; gt.run = run; gt.v = v; gt.at = fig.age;
  return true;
}
const sin2 = (ph, s) => Math.sin(ph * Math.PI * 2) * (s === 'L' ? 1 : -1);
