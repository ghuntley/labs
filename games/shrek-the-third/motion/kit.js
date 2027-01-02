// Shared helpers: per-figure state, channel groups and ways of mixing captured motion into a pose.
import { C, N, NAMES, SIDE, ARM, newPose, resetPose, blend, mirror } from '../beasts/rt/pose.js';
import { hash } from '../core/math.js';
import { BANK, clip, frame, sample, fit, fitArm, fitOf, mirrorF } from './bank.js';
import { MT } from './tuning.js';

export { C, N, SIDE, ARM, newPose, resetPose, blend, mirror, BANK, clip, frame, sample, fit, fitArm, fitOf, mirrorF, MT };
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const env = (u, a = 0.2, b = 0.25) => Math.min(sm(0, a, u), 1 - sm(1 - b, 1, u));
export const rnd = (a, b = 0) => { let h = Math.imul((a | 0) ^ Math.imul((b | 0) + 0x9e3779b9, 0x85ebca6b), 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; };
export const strHash = s => hash(String(s ?? '')) >>> 0;

const idx = re => Int16Array.from(NAMES.map((n, i) => (re.test(n) ? i : -1)).filter(i => i >= 0));
export const G = {
  root: idx(/^g[xyz]$|^gr[xyz]$/),
  hips: idx(/^h[xyz]$/),
  hipR: idx(/^hr[xyz]$/),
  torso: idx(/^[sc][xyz]$/),
  head: idx(/^n[xyz]$/),
  shrug: idx(/^(shrug|fwd)/),
  armL: idx(/^[aew].*L$|^(cu|pt|th)L$/), armR: idx(/^[aew].*R$|^(cu|pt|th)R$/),
  handL: idx(/^a[xyz]L$/), handR: idx(/^a[xyz]R$/),
  legs: idx(/^f[xyzpwr][LR]$|^kn[LR]$/),
  feet: idx(/^f[xyz][LR]$/),
  body: idx(/^h[xyz]$|^hr[xyz]$|^[sc][xyz]$/),
  upper: idx(/^[scn][xyz]$|^(shrug|fwd)/),
  core: idx(/^h[xyz]$|^hr[xyz]$|^[scn][xyz]$/),
  all: idx(/^(g|h|s|c|n)r?[xyz]$|^(shrug|fwd)|^a[xyzw][LR]$|^e[xyz][LR]$|^w[btd][LR]$|^(cu|pt|th)[LR]$|^f[xyzpwr][LR]$|^kn[LR]$|^air$|^plant$/),
};
G.arms = Int16Array.from([...G.armL, ...G.armR]);
G.top = Int16Array.from([...G.upper, ...G.arms]);
G.low = Int16Array.from([...G.hips, ...G.hipR, ...G.legs]);
G.hands = Int16Array.from([...G.handL, ...G.handR]);
G.life = Int16Array.from([...G.core, ...G.shrug, ...G.hands]);

export function mixG(P, Q, w, g) { if (w <= 0) return P; for (let i = 0; i < g.length; i++) { const k = g[i]; P[k] += (Q[k] - P[k]) * w; } return P; }
// Add the difference between Q and its reference R.
export function addG(P, Q, R, w, g) { if (!w) return P; for (let i = 0; i < g.length; i++) { const k = g[i]; P[k] += (Q[k] - R[k]) * w; } return P; }

// Per-figure state.
export function stateOf(fig) {
  let S = fig.mo;
  if (S && S.rig === fig.rig) return S;
  const seed = strHash(fig.id + ':' + (fig.seed ?? 1) + ':' + (fig.o?.actor?.id ?? ''));
  S = fig.mo = { rig: fig.rig, fig, seed, r: rnd(seed, 1), r2: rnd(seed, 2), r3: rnd(seed, 3), phase: rnd(seed, 4) * 20, rate: 1 + (rnd(seed, 5) * 2 - 1) * MT.idleRateJitter,
    flip: rnd(seed, 6) < 0.5, fem: !!(fig.info?.fem || FEM.has(fig.id)), fit: fig.rig.kind === 'biped' ? fitOf(fig.rig) : null, means: new Map(), n: 0 };
  return S;
}
const FEM = new Set('fiona lillian snow cinderella beauty rapunzel doris mabel evilqueen redhood witch gwen tiffany townswoman'.split(' '));

export const usable = fig => { const R = fig.rig; return BANK.ready && R && R.kind === 'biped' && R.side.L.arm.ok && R.side.R.arm.ok && R.side.L.leg.ok && R.side.R.leg.ok; };

let F0, F1;
export const scratch = () => (F0 ||= [frame(), frame(), frame()]);
export const Q0 = newPose(), Q1 = newPose(), Q2 = newPose(), Q3 = newPose();

// Resolve 'a b c' to takes, preferring female takes for female bodies unless a name starts with '!'.
const lists = [new Map(), new Map()];
export function takes(list, fem) {
  const C_ = lists[fem ? 1 : 0]; let L = C_.get(list);
  if (!L) {
    L = []; L.h = strHash(list);
    for (let n of list.split(' ')) { const any = n[0] === '!'; if (any) n = n.slice(1); const c = (fem && !any && clip(n + 'F')) || clip(n) || clip(n + 'F'); if (c) L.push(c); }
    C_.set(list, L);
  }
  return L;
}
export function pick(S, list, salt = 0) { const L = takes(list, S.fem); return L.length ? L[Math.floor(rnd(S.seed, salt + L.h) * L.length)] : null; }

// Sample a clip onto this body.
export function pose(S, c, t, out, flip = false, o) {
  const F = sample(c, t, scratch()[0]); if (flip) mirrorF(F);
  return fit(out, F, S.rig, o);
}
// The clip's average pose on this body.
export function meanOf(S, c, flip = false) {
  const key = flip ? c.name + '~' : c.name; let m = S.means.get(key);
  if (!m) { const F = scratch()[1]; F.set(c.mean); if (flip) mirrorF(F); m = fit(newPose(), F, S.rig); S.means.set(key, m); }
  return m;
}
export function firstOf(S, c, flip = false, t = 0) {
  const key = c.name + '@' + t + (flip ? '~' : ''); let m = S.means.get(key);
  if (!m) { m = pose(S, c, t, newPose(), flip); S.means.set(key, m); }
  return m;
}
export const clock = (S, t) => t * S.rate + S.phase;

// Like addG, with each channel's excursion softly limited.
export function addSoft(P, Q, R, w, g, lim) { if (!w) return P; for (let i = 0; i < g.length; i++) { const k = g[i]; P[k] += lim * Math.tanh(((Q[k] - R[k]) * w) / lim); } return P; }
// Layer the living part of a clip (its motion about its mean) over P.
export function life(S, P, c, t, w = 1, g = G.life, flip = S.flip, lim = 0) {
  if (!c || w <= 0) return P;
  const Q = pose(S, c, t, Q3, flip), M = meanOf(S, c, flip);
  return lim ? addSoft(P, Q, M, w, g, lim) : addG(P, Q, M, w, g);
}
