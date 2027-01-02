// Helpers for authoring clips as code.
import { C, N, SIDE, newPose, blend, resetPose, arm, pole, wrist, grip, foot, arms, poles, grips, wrists, feet, hips, hipR, spine, chest, head, body, shrug, other, mirror } from './pose.js';
export * from './pose.js';

export const TAU = Math.PI * 2, PI = Math.PI;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const sin = Math.sin, cos = Math.cos, abs = Math.abs;
export const E = {
  lin: t => t, io: t => t * t * (3 - 2 * t), i: t => t * t * t, o: t => 1 - (1 - t) ** 3, o5: t => 1 - (1 - t) ** 5, i2: t => t * t, o2: t => 1 - (1 - t) * (1 - t),
  io3: t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  back: t => { t -= 1; return 1 + 2.70158 * t * t * t + 1.70158 * t * t; },
  back2: t => { t -= 1; return 1 + 4.5 * t * t * t + 3.5 * t * t; },
  anti: t => 2.70158 * t * t * t - 1.70158 * t * t,
  el: t => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
  bounce: t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; },
  hold: t => (t < 1 ? 0 : 1),
};
// envelope: rise over a, fall over b within [0,1]
export const env = (u, a = 0.2, b = 0.25) => Math.min(sm(0, a, u), 1 - sm(1 - b, 1, u));
export const bump = (u, a, b) => (u <= a || u >= b ? 0 : Math.sin(((u - a) / (b - a)) * PI));
export const osc = (t, hz, ph = 0) => Math.sin((t * hz + ph) * TAU);
// smooth deterministic noise
export const wob = (t, s = 0) => Math.sin(t * 1.3 + s * 7.1) * 0.5 + Math.sin(t * 2.17 + s * 3.3) * 0.3 + Math.sin(t * 3.71 + s * 1.7) * 0.2;

// ---- pose sugar bound to a rig
// Put hand s at an anchor.
export function reach(P, R, s, where, x = 0, y = 0, z = 0, exact = 1) { const a = R.at(s, where, x, y, z); arm(P, s, a[0], a[1], a[2]); P[SIDE[s].aw] = exact; return P; }
export function reach2(P, R, where, x, y, z, exact) { reach(P, R, 'L', where, x, y, z, exact); reach(P, R, 'R', where, x, y, z, exact); return P; }
export const add = (P, k, v) => { P[C[k]] += v; };
export const setc = (P, k, v) => { P[C[k]] = v; };
export function armAdd(P, s, x = 0, y = 0, z = 0) { const S = SIDE[s]; P[S.ax] += x; P[S.ay] += y; P[S.az] += z; }
export function footAdd(P, s, x = 0, y = 0, z = 0) { const S = SIDE[s]; P[S.fx] += x; P[S.fy] += y; P[S.fz] += z; }

// Common hand shapes
export const fist = (P, s) => grip(P, s, 1, 0, 0.9), open = (P, s) => grip(P, s, 0.05, 0, 0), relax = (P, s) => grip(P, s, 0.35, 0, 0.25), point = (P, s) => grip(P, s, 1, 1, 0.8), hold = (P, s) => grip(P, s, 0.8, 0, 0.7);
export const fists = P => { fist(P, 'L'); fist(P, 'R'); }, opens = P => { open(P, 'L'); open(P, 'R'); };

// ---- keyframed clips
// keys([[t, poseFn|null, ease], ...]) ; times in seconds, or fractions when o.norm. A null pose is the incoming base pose.
// Each poseFn(P, R, c) edits a copy of the previous key's pose (or of the base when o.abs).
const tmpA = newPose(), tmpB = newPose();
export function keys(list, o = {}) {
  const fn = (P, t, c) => {
    const T = o.norm ? t / c.dur : t * (c.warp || 1);
    let i = 0; while (i < list.length - 1 && T >= list[i + 1][0]) i++;
    const evalKey = (k, out) => {
      // find the last absolute/base key at or before k
      let j = k; if (o.abs) j = k; else while (j > 0 && list[j][1] && !(list[j][3])) j--;
      out.set(c.base || P);
      for (let m = j; m <= k; m++) if (list[m][1]) list[m][1](out, c.R, c);
      return out;
    };
    const cache = c.cache;
    const get = (k, out) => { if (!cache) return evalKey(k, out); let v = cache[k]; if (!v) { v = cache[k] = evalKey(k, new Float32Array(N)); } return v; };
    if (i >= list.length - 1 || T <= list[0][0]) { const k = T <= list[0][0] ? 0 : list.length - 1; P.set(get(k, tmpA)); }
    else {
      const a = list[i], b = list[i + 1], u = clamp((T - a[0]) / Math.max(1e-5, b[0] - a[0])), e = (typeof b[2] === 'function' ? b[2] : E[b[2] || o.ease || 'io'])(u);
      const A = get(i, tmpA), B = get(i + 1, tmpB);
      for (let n = 0; n < N; n++) P[n] = A[n] + (B[n] - A[n]) * e;
    }
    if (o.post) o.post(P, t, c);
  };
  fn.keyed = true; fn.face = o.face; return fn;
}
// Strike helper: times around a contact. Builds [0 base] -> windup -> contact(at hit) -> hold -> follow -> recover.
export function strike(dur, hit, wind, hitP, o = {}) {
  const w = o.windAt ?? hit * 0.55, h = Math.min(dur * 0.9, hit + (o.stick ?? 0.06));
  const L = [[0, o.from || null], [w, wind, o.we || 'o', 1], [hit, hitP, o.he || 'i2', 1], [h, o.holdP || hitP, 'lin', 1]];
  if (o.follow) L.push([o.followAt ?? lerp(h, dur, 0.4), o.follow, 'o', 1]);
  L.push([dur, o.to || null, 'io']);
  return keys(L, o);
}

// A held gesture: blend from the incoming pose into fn(P, t, c, w) with optional anticipation and overshoot.
// o: {in, out (fractions), ease, antic: fn applied briefly before, face, faceW}
const gTmp = newPose(), gTmp2 = newPose();
export function hold_(fn, o = {}) {
  const i = o.in ?? 0.22, out = o.out ?? 0.25, ein = E[o.ease || 'back'], a = o.antic ? (o.anticT ?? 0.12) : 0;
  const g = (P, t, c) => {
    const u = c.u;
    if (a && u < a + i) { gTmp2.set(P); o.antic(gTmp2, t, c); const w = u < a ? E.o(u / a) : 1 - sm(a, a + i * 0.6, u); blend(P, P, gTmp2, w); }
    const ui = clamp((u - a * 0.7) / i), uo = o.stay ? 0 : clamp((u - (1 - out)) / out);
    const w = (ui >= 1 ? 1 : ein(ui)) * (1 - E.io(uo));
    if (w !== 0) { gTmp.set(P); fn(gTmp, t, c, w); for (let n = 0; n < N; n++) P[n] += (gTmp[n] - P[n]) * w; }
    if (o.face) { c.face = typeof o.face === 'function' ? o.face(u, c) : o.face; c.faceW = (o.faceW ?? 1) * clamp(w * 1.5); }
    if (o.post) o.post(P, t, c, w);
  };
  return Object.assign(g, o.flags || {});
}
