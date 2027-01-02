// Frees the lower jaw of a sculpted beast. The sculpt fuses jaw and skull, so the
// mouth is cut open along a line from the hinge to the snout and lined with flesh.
import { clamp, smooth } from '../util.js';

const W = { pos: 3, nrm: 3, uv: 2, si: 4, sw: 4, col: 4, kind: 1 };

export function freeJaw(pk) {
  const v = pk.v, jb = pk.bones.indexOf('jaw');
  if (jb < 0 || (pk.rig !== 'quad' && pk.rig !== 'serpent')) return v;
  const hb = pk.parents[jb], J = v.joints, n = v.kind.length, P = v.pos;
  // the sculpted body is the longest run of one surface
  let b0 = 0, b1 = 0;
  for (let s = 0, i = 1; i <= n; i++) if (i === n || v.kind[i] !== v.kind[s]) { if (i - s > b1 - b0) { b0 = s; b1 = i; } s = i; }
  const wt = (i, b) => { let t = 0; for (let k = 0; k < 4; k++) if (v.si[i * 4 + k] === b) t += v.sw[i * 4 + k] / 255; return t; };
  const jy = J[jb * 3 + 1], jz = J[jb * 3 + 2], hy = J[hb * 3 + 1], hr = (hy - jy) / 0.55;
  const head = new Float32Array(n);
  let tip = -Infinity;
  for (let i = b0; i < b1; i++) { head[i] = wt(i, hb) + wt(i, jb); if (head[i] > 0.3 && P[i * 3 + 2] > tip) tip = P[i * 3 + 2]; }
  const L = tip - jz; if (!(L > 0)) return v;
  // follow the underside of the snout
  const S = 8, lo = new Float32Array(S).fill(Infinity), hi = new Float32Array(S).fill(-Infinity);
  for (let i = b0; i < b1; i++) {
    const u = (P[i * 3 + 2] - jz) / L, y = P[i * 3 + 1]; if (head[i] < 0.3 || u < 0 || y > hy + hr * 1.2 || y < jy - hr * 1.3) continue;
    const k = Math.min(S - 1, (u * S) | 0); lo[k] = Math.min(lo[k], y); hi[k] = Math.max(hi[k], y);
  }
  let sz = 0, sy = 0, szz = 0, szy = 0, m = 0;
  for (let k = 2; k < S - 1; k++) if (lo[k] < hi[k]) { const u = (k + 0.5) / S, y = lo[k] + (hi[k] - lo[k]) * 0.4; sz += u; sy += y; szz += u * u; szy += u * y; m++; }
  if (m < 2) return v;
  const slope = clamp((szy - sz * sy / m) / (szz - sz * sz / m), -0.6 * L, 0.3 * L), y0 = sy / m - slope * sz / m;
  const line = z => y0 + slope * (z - jz) / L, U0 = 0.12;
  const inside = i => head[i] > 0.25 && P[i * 3 + 2] > jz - L * 0.2 && P[i * 3 + 1] > jy - hr * 1.6;

  // growable copies
  const o = {}; for (const k in W) o[k] = Array.from(v[k]);
  let N = n;
  const copy = i => { for (const k in W) for (let c = 0; c < W[k]; c++) o[k].push(o[k][i * W[k] + c]); return N++; };
  const setW = (i, from, lower, k) => {
    const acc = new Map(); let hs = 0;
    for (let c = 0; c < 4; c++) { const b = v.si[from * 4 + c], w = v.sw[from * 4 + c] / 255; if (!w) continue; if (b === hb || b === jb) hs += w; else acc.set(b, (acc.get(b) || 0) + w); }
    const keep = 1 - k; for (const [b, w] of acc) acc.set(b, w * keep);
    hs += (1 - hs) * k;
    if (lower > 0) acc.set(jb, hs * lower); if (lower < 1) acc.set(hb, hs * (1 - lower));
    const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, q) => a + q[1], 0) || 1;
    const q = top.map(([, w]) => Math.round(w / sum * 255)); q[0] += 255 - q.reduce((a, b) => a + b, 0);
    for (let c = 0; c < 4; c++) { o.si[i * 4 + c] = top[c] ? top[c][0] : 0; o.sw[i * 4 + c] = top[c] ? q[c] : 0; }
  };
  const open = z => smooth(((z - jz) / L - U0) / 0.25);
  const d = i => P[i * 3 + 1] - line(P[i * 3 + 2]);
  for (let i = b0; i < b1; i++) {
    if (!inside(i)) { if (wt(i, jb) > 0) setW(i, i, 0, 0); continue; }
    const z = P[i * 3 + 2], k = open(z);
    setW(i, i, d(i) < 0 ? k : 0, k);
  }
  // a point on the cut, one copy for each lip
  const cuts = new Map();
  const cut = (a, b) => {
    const key = a < b ? a * n + b : b * n + a; let c = cuts.get(key); if (c) return c;
    const t = d(a) / (d(a) - d(b)), near = t < 0.5 ? a : b, pair = [copy(near), copy(near)];
    for (const [side, i] of pair.entries()) {
      for (let q = 0; q < 3; q++) { o.pos[i * 3 + q] = P[a * 3 + q] + (P[b * 3 + q] - P[a * 3 + q]) * t; o.nrm[i * 3 + q] = Math.round(v.nrm[a * 3 + q] + (v.nrm[b * 3 + q] - v.nrm[a * 3 + q]) * t); }
      for (let q = 0; q < 4; q++) o.col[i * 4 + q] = Math.round(v.col[a * 4 + q] + (v.col[b * 4 + q] - v.col[a * 4 + q]) * t);
      const k = open(o.pos[i * 3 + 2]); setW(i, near, side ? k : 0, k);
    }
    cuts.set(key, c = pair); return c;
  };
  const flesh = (i, x, y, z, up, dark) => {
    const f = copy(i); o.pos[f * 3] = x; o.pos[f * 3 + 1] = y; o.pos[f * 3 + 2] = z;
    o.nrm[f * 3] = 0; o.nrm[f * 3 + 1] = up ? 127 : -127; o.nrm[f * 3 + 2] = 0;
    o.col[f * 4] = dark ? 22 : 70; o.col[f * 4 + 1] = dark ? 5 : 22; o.col[f * 4 + 2] = dark ? 6 : 24; o.col[f * 4 + 3] = dark ? 60 : 140;
    o.kind[f] = 4; o.uv[f * 2] = o.uv[f * 2 + 1] = 0; return f;
  };
  const tri = [];
  for (let t = 0; t < v.tri.length; t += 3) {
    const T = [v.tri[t], v.tri[t + 1], v.tri[t + 2]];
    if (!T.every(i => i >= b0 && i < b1 && inside(i))) { tri.push(...T); continue; }
    const s = T.map(i => d(i) < 0);
    if (s[0] === s[1] && s[1] === s[2]) { tri.push(...T); continue; }
    const r = s[0] !== s[1] && s[0] !== s[2] ? 0 : s[1] !== s[0] && s[1] !== s[2] ? 1 : 2;
    const a = T[r], b = T[(r + 1) % 3], c = T[(r + 2) % 3], sa = s[r] ? 1 : 0, sb = 1 - sa, A = cut(a, b), B = cut(a, c);
    tri.push(a, A[sa], B[sa], A[sb], b, c, A[sb], c, B[sb]);
    // palate and tongue reach from the lips to the middle of the mouth
    for (const side of [0, 1]) {
      const p = A[side], q = B[side], up = side === 1, g = i => [o.pos[i * 3], o.pos[i * 3 + 1], o.pos[i * 3 + 2]];
      const [px, py, pz] = g(p), [qx, qy, qz] = g(q);
      const f0 = flesh(p, px, py, pz, up), f1 = flesh(q, qx, qy, qz, up);
      const mid = (i, z) => { const c = Math.min(z, tip - L * 0.15); return flesh(i, 0, line(c) + (up ? -1 : 1) * hr * 0.12 * open(c), c, up, true); };
      const f2 = mid(q, qz), f3 = mid(p, pz);
      // the lip's own winding, carried on inward, faces into the mouth
      if (side === sa) tri.push(f1, f0, f3, f1, f3, f2); else tri.push(f0, f1, f2, f0, f2, f3);
    }
  }
  const out = { ...v };
  for (const k in W) out[k] = new v[k].constructor(o[k]);
  out.tri = new Uint32Array(tri); out.maw = [0, line(tip) - jy, L];
  return out;
}
