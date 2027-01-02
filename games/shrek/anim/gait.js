// Getting about: which gaits each body uses, stepping sideways and back, and the weight of starts, stops and turns.
import { B, Pose } from './pose.js';
import { clamp, sm, mix } from './poser.js';

export const GAIT = {
  stretch: 1.12,         // how far past its own speed a gait is pushed before the next comes in
  maxRate: 1.7,
  moodW: 0.7,            // share of a mood's walk
  dirRate: 10,
  // Weight carried into starts and stops, on a spring.
  surge: 0.06, surgeRate: 5, surgeMaxRad: 0.16, surgeK: 110, surgeDamp: 10,
  stopDip: 0.5,
  leadRad: 0.35, leadGain: 0.08, leadRate: 8,   // head and chest lead into turns
  startPhase: 0.2,
  driftMax: 3.5,         // fastest scripted sideways or backward walk, in hip heights per second
};

export const FAMILIES = {
  heavy: ['strollH', 'walkH', 'briskH', 'jogH', 'runH', 'sprintH'],
  light: ['strollP', 'walkP', 'briskP', 'jogP', 'runP', 'lopeF', 'sprintF'],
  strut: ['strollS', 'walkS', 'jogS', 'runS', 'sprint'],
  m: ['stroll', 'walk', 'brisk', 'jog', 'run', 'lope', 'sprint'],
  f: ['strollF', 'walkF', 'briskF', 'jogF', 'runF', 'lopeF', 'sprintF'],
  short: ['walk', 'brisk', 'jog', 'run', 'lope', 'sprint'],
};
const OWN = { shrek: 'heavy', fiona: 'light', farquaad: 'strut', thelonius: 'heavy' };
const OLD = new Set(['oldwoman', 'geppetto', 'witch', 'bishop']);
export const MOOD_WALK = { rage: 'walkCross', cross: 'walkCross', sad: 'walkSad', weary: 'walkSad', joy: 'walkGlad' };
export const WAYS = { L: ['sideL', 'sideL2'], R: ['sideR', 'sideR2'], B: ['backW', 'backR'] };

export function gaitsFor(pup, who) {
  const C = pup.lib.clips, st = pup.style;
  const fam = (who === 'fiona' && st !== 'f') ? 'heavy' : OWN[who] || (st === 'ogre' ? 'heavy' : st === 'f' ? 'f' : st === 'short' ? 'short' : 'm');
  pup.family = fam;
  let list = FAMILIES[fam].map(n => {
    if (n === 'walk' && OLD.has(who) && C.walkOld) return C.walkOld;
    const alt = [n, n === 'walkF' ? 'walk_2F' : n + '_2', n + '_3'].filter(k => C[k]);
    return C[alt[Math.floor(pup.seed * 31) % alt.length]];
  }).filter(c => c?.v);
  if (list.length < 3) list = (st === 'f' ? ['strollF', 'walkF', 'jogF', 'runF', 'sprintF'] : ['stroll', 'walk', 'jog', 'run', 'sprint']).map(n => C[n]);
  return list.sort((a, b) => a.v - b.v);
}

const pick = { A: null, B: null, k: 0 };
// The two gaits either side of speed v and the mix between them.
export function between(G, v) {
  let i = 0; while (i < G.length - 2 && v > G[i + 1].v) i++;
  const A = G[i], B_ = G[Math.min(G.length - 1, i + 1)], a = A.v * GAIT.stretch;
  pick.A = A; pick.B = B_; pick.k = B_ === A ? 0 : clamp((v - a) / Math.max(0.1, B_.v - a));
  return pick;
}

const T = new Pose(), U = new Pose();
function sampleWay(pup, G, v, P) {
  const { A, B: B_, k } = between(G, v), s = mix(A.v * A.d, B_.v * B_.d, k), d = mix(A.d, B_.d, k);
  pup.take(A, pup.phase * A.d, P); if (k > 0.01) P.blend(pup.take(B_, pup.phase * B_.d, U), k);
  return [s, d];
}

// Track the direction of travel against facing. rel: radians, + to the left.
export function steer(pup, rel, dt, on) {
  const W = pup.way ||= { x: 0, z: 1, sets: null };
  if (!W.sets) { W.sets = {}; for (const k in WAYS) { const l = WAYS[k].map(n => pup.lib.clips[n]).filter(c => c?.v); if (l.length) W.sets[k] = l; } }
  const k = 1 - Math.exp(-GAIT.dirRate * dt), x = on ? Math.sin(rel) : 0, z = on ? Math.cos(rel) : 1;
  if (pup.move < 0.05) { W.x = x; W.z = z; } else { W.x += (x - W.x) * k; W.z += (z - W.z) * k; }
  return W;
}

// Fill P with the gait for this speed and direction. Returns [stride length, cycle seconds].
export function travel(pup, v, sel, P, dt, mood = pup.mood) {
  const W = pup.way, C = pup.lib.clips;
  let [s, d] = sampleWay(pup, pup.gaits, sel, P);
  // Mood shows in a walk.
  const mw = MOOD_WALK[mood?.id], mc = mw && C[mw];
  const want = mc?.v && pup.family !== 'strut' ? GAIT.moodW * (1 - sm(2.2, 3, v)) * sm(0.5, 1, v) : 0;
  if (mc?.v) pup.moodWalk = mc;
  pup.moodWalkW = (pup.moodWalkW || 0) + (want - (pup.moodWalkW || 0)) * (1 - Math.exp(-3 * dt));
  if (pup.moodWalk && pup.moodWalkW > 0.02) { const M = pup.moodWalk, w = pup.moodWalkW; P.blend(pup.take(M, pup.phase * M.d, T), w); s = mix(s, M.v * M.d, w); d = mix(d, M.d, w); }
  if (!W?.sets.L) return [s, d];
  const ang = Math.atan2(W.x, W.z), side = sm(0.5, 1.2, Math.abs(ang)), back = sm(1.9, 2.5, Math.abs(ang));
  if (side > 0.01) {
    const [s2, d2] = sampleWay(pup, W.sets[ang > 0 ? 'L' : 'R'], v, T); P.blend(T, side); s = mix(s, s2, side); d = mix(d, d2, side);
    if (back > 0.01 && W.sets.B) { const [s3, d3] = sampleWay(pup, W.sets.B, v, T); P.blend(T, back); s = mix(s, s3, back); d = mix(d, d3, back); }
  }
  return [s, d];
}

// Weight thrown forward on setting off and carried on past a stop; head and chest lead into turns.
export function momentum(pup, P, dt, sp, yawRate, live) {
  const S = pup.S, M = pup.mom ||= { x: 0, v: 0, sp: sp, lead: 0, top: 0 };
  if (dt <= 0) return;
  const v = sp / S.stride; M.sp += (v - M.sp) * (1 - Math.exp(-GAIT.surgeRate * dt));
  // Leaning into a start; on stopping the trunk carries on forward too, then settles back.
  const dv = v - M.sp, goal = live ? clamp((dv > 0 ? dv : -dv * 0.6) * GAIT.surge, 0, GAIT.surgeMaxRad) : 0;
  // A hard stop from a run sinks into the knees.
  M.top = Math.max(v, M.top - dt * 6);
  if (live && M.top > 3.5 && v < 0.5) { pup.dipV -= GAIT.stopDip * clamp(M.top / 6); M.top = 0; }
  const n = Math.ceil(dt / 0.017), h = dt / n;
  for (let i = 0; i < n; i++) { M.v += ((goal - M.x) * GAIT.surgeK - M.v * GAIT.surgeDamp) * h; M.x += M.v * h; }
  M.x = clamp(M.x, -0.25, 0.25);
  M.lead += ((live ? clamp(yawRate * GAIT.leadGain, -GAIT.leadRad, GAIT.leadRad) : 0) - M.lead) * (1 - Math.exp(-GAIT.leadRate * dt));
  const x = M.x * (pup.c.heavy ? 1.2 : 1), l = M.lead;
  if (Math.abs(x) > 0.002) {
    P.add(B.spine, x * 0.5).add(B.chest, x * 0.5).add(B.head, -x * 0.4);
    P.add(B.armL, -x * 0.8).add(B.armR, -x * 0.8);
  }
  if (Math.abs(l) > 0.003) P.add(B.chest, 0, l * 0.25).add(B.chest2, 0, l * 0.25).add(B.neck, 0, l * 0.2).add(B.head, 0, l * 0.3);
}
