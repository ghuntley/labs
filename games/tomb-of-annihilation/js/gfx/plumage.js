// Gives the flat sheets of sculpted beasts their shape: feathers become curved vanes
// and wing membranes billow between the fingers. Each sheet gets its own coordinates
// so the shader can draw shafts, barbs and veins.
import { clamp, smooth } from '../util.js';

const W = { pos: 3, nrm: 3, uv: 2, si: 4, sw: 4, col: 4, kind: 1 };
export const FEATHER = 21, MEMBRANE = 22;
const SHEET = 19;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const len = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// quadratic through three points at t = 0, .5, 1
const through = (a, b, c, t) => [0, 1, 2].map(i => a[i] * (1 - t) * (1 - 2 * t) + b[i] * 4 * t * (1 - t) + c[i] * t * (2 * t - 1));

export function dressPlumage(v) {
  const n = v.kind.length, par = new Int32Array(n).fill(-1);
  let any = false;
  for (let i = 0; i < n; i++) if (v.kind[i] === SHEET) { par[i] = i; any = true; }
  if (!any) return v;
  const find = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  for (let t = 0; t < v.tri.length; t += 3) {
    const a = v.tri[t]; if (par[a] < 0) continue;
    for (const b of [v.tri[t + 1], v.tri[t + 2]]) { const x = find(a), y = find(b); if (x !== y) par[Math.max(x, y)] = Math.min(x, y); }
  }
  const sheets = new Map();
  for (let i = 0; i < n; i++) if (par[i] >= 0) { const r = find(i); if (!sheets.has(r)) sheets.set(r, []); sheets.get(r).push(i); }

  const o = {}; for (const k in W) o[k] = Array.from(v[k]);
  let N = n; const tri = [], gone = new Set();
  const P = i => [v.pos[i * 3], v.pos[i * 3 + 1], v.pos[i * 3 + 2]];
  const one = v.nrm instanceof Int8Array ? 127 : 1;
  const vert = (from, p, nr, u, w, kind, tint, ao, wt) => {
    for (const k in W) for (let c = 0; c < W[k]; c++) o[k].push(v[k][from * W[k] + c]);
    const i = N++;
    for (let c = 0; c < 3; c++) { o.pos[i * 3 + c] = p[c]; o.nrm[i * 3 + c] = one === 1 ? nr[c] : Math.round(nr[c] * one); o.col[i * 4 + c] = Math.round(clamp(tint[c], 0, 255)); }
    o.col[i * 4 + 3] = Math.round(clamp(ao, 0, 1) * 255);
    o.uv[i * 2] = Math.round(clamp(u, 0, 1) * 65535); o.uv[i * 2 + 1] = Math.round(clamp(w, 0, 1) * 65535); o.kind[i] = kind;
    if (wt) {
      const top = [...wt].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, q) => a + q[1], 0) || 1;
      const q = top.map(([, x]) => Math.round(x / sum * 255)); q[0] += 255 - q.reduce((a, b) => a + b, 0);
      for (let c = 0; c < 4; c++) { o.si[i * 4 + c] = top[c] ? top[c][0] : 0; o.sw[i * 4 + c] = top[c] ? q[c] : 0; }
    }
    return i;
  };
  const at3 = (A, i) => [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]];
  const grid = (i0, nu, nv) => {
    for (let a = 0; a < nu - 1; a++) for (let b = 0; b < nv - 1; b++) {
      const p = i0 + a * nv + b, q = p + nv;
      // wind each face the way its normals point
      for (const [x, y, z] of [[p, q, q + 1], [p, q + 1, p + 1]]) {
        const f = cross(sub(at3(o.pos, y), at3(o.pos, x)), sub(at3(o.pos, z), at3(o.pos, x)));
        if (dot(f, at3(o.nrm, z)) < 0) tri.push(x, z, y); else tri.push(x, y, z);
      }
    }
  };
  const colour = i => [v.col[i * 4], v.col[i * 4 + 1], v.col[i * 4 + 2]];
  const mute = (c, k, g) => { const l = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1; return c.map(x => (l + (x - l) * k) * g); };

  let count = 0;
  for (const s of sheets.values()) {
    if (s.length === 6) {
      // a vane: two edges of three points from quill to tip
      const E = s.map(P), r0 = mix(E[0], E[3], 0.5), r1 = mix(E[1], E[4], 0.5), r2 = mix(E[2], E[5], 0.5);
      const across = sub(E[4], E[1]), half = len(across) / 2, along = sub(r2, r0);
      if (half < 1e-5 || len(along) < 1e-5) continue;
      let nrm = unit(cross(across, along));
      const was = [v.nrm[s[1] * 3], v.nrm[s[1] * 3 + 1], v.nrm[s[1] * 3 + 2]];
      if (dot(nrm, was) < 0) nrm = nrm.map(x => -x);
      const side = unit(cross(along, nrm)), seed = (count++ * 0.618034) % 1;
      const base = mute(colour(s[0]), 0.9, 0.85 + 0.25 * seed), ao0 = v.col[s[1] * 4 + 3] / 255;
      const ROWS = 6, i0 = N;
      for (let a = 0; a < ROWS; a++) {
        const t = a / (ROWS - 1), c = add(through(r0, r1, r2, t), nrm, half * 0.5 * Math.sin(t * Math.PI));
        const w = half * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95)) ** 0.7) * (a === ROWS - 1 ? 0.25 : 1);
        const tone = 0.55 + 0.6 * smooth(t * 1.3), ao = ao0 * (0.55 + 0.45 * smooth(t * 1.6));
        for (const x of [-1, 0, 1]) vert(s[1], add(add(c, side, x * w), nrm, -Math.abs(x) * w * 0.3), unit(add(nrm, side, x * 0.35)), x * 0.5 + 0.5, t, FEATHER, base.map(q => q * tone), ao);
      }
      grid(i0, ROWS, 3); for (const i of s) gone.add(i);
    } else if (s.length === 27) {
      // a membrane: nine ribs of three points from the wrist to the trailing edge
      const R = Array.from({ length: 9 }, (_, r) => [0, 1, 2].map(c => P(s[r * 3 + c])));
      let nrm = unit(cross(sub(R[0][2], R[0][0]), sub(R[8][2], R[8][0])));
      if (nrm[1] < 0) nrm = nrm.map(x => -x);
      const base = mute(colour(s[0]), 0.85, 1), ao0 = v.col[s[4] * 4 + 3] / 255;
      const SUB = 4, ROWS = 7, NU = 8 * SUB + 1, i0 = N, G = [];
      const at = (u, t) => {
        const r = Math.min(7, Math.floor(u)), f = u - r;
        let p = mix(through(...R[r], t), through(...R[r + 1], t), f);
        const span = len(sub(R[r][2], R[r][0])), web = Math.sin(Math.PI * ((u / 2) % 1));
        // scallop the edge between fingers and let the skin sag
        p = mix(p, mix(R[r][0], R[r + 1][0], f), 0.1 * web * t * t);
        return add(p, nrm, -span * 0.07 * web * Math.sin(Math.PI * Math.min(1, t * 0.85)));
      };
      for (let a = 0; a < NU; a++) for (let b = 0; b < ROWS; b++) G.push(at(a / SUB, b / (ROWS - 1)));
      for (let a = 0; a < NU; a++) for (let b = 0; b < ROWS; b++) {
        const g = (x, y) => G[clamp(x, 0, NU - 1) * ROWS + clamp(y, 0, ROWS - 1)];
        let nr = unit(cross(sub(g(a + 1, b), g(a - 1, b)), sub(g(a, b + 1), g(a, b - 1))));
        if (len(nr) < 0.5) nr = nrm; else if (dot(nr, nrm) < 0) nr = nr.map(x => -x);
        const u = a / SUB, t = b / (ROWS - 1), r = Math.min(7, Math.floor(u)), f = u - r, c = t < 0.5 ? 0 : 1, h = t * 2 - c, wt = new Map();
        for (const [rr, ku] of [[r, 1 - f], [r + 1, f]]) for (const [cc, kt] of [[c, 1 - h], [c + 1, h]]) {
          const i = s[rr * 3 + cc]; for (let k = 0; k < 4; k++) { const w = v.sw[i * 4 + k] * ku * kt; if (w > 0) wt.set(v.si[i * 4 + k], (wt.get(v.si[i * 4 + k]) || 0) + w); }
        }
        const web = Math.sin(Math.PI * ((u / 2) % 1)), tone = 0.7 + 0.5 * web * smooth(t * 1.5);
        vert(s[r * 3], g(a, b), nr, u / 8, t, MEMBRANE, base.map((q, k) => q * tone * (k === 1 ? 1 + 0.3 * web * t : 1)), ao0 * (0.7 + 0.3 * web), wt);
      }
      grid(i0, NU, ROWS); for (const i of s) gone.add(i);
    }
  }
  if (!gone.size) return v;
  const keep = []; for (let t = 0; t < v.tri.length; t += 3) if (!gone.has(v.tri[t])) keep.push(v.tri[t], v.tri[t + 1], v.tri[t + 2]);
  const out = { ...v };
  for (const k in W) out[k] = new v[k].constructor(o[k]);
  out.tri = new Uint32Array(keep.concat(tri)); out.plumed = true;
  return out;
}
