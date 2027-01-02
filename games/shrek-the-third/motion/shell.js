// The outline of a dressed torso, measured from the mesh as a radius per height and bearing.
// Finer than the body proxy where hands rest on backs, waists and shoulders.
import * as THREE from '../vendor/three.module.min.js';
import { KIND } from '../beasts/build/geo.js';
import { owners, tableFor } from './body.js';

const NA = 24, NY = 14, TAU = Math.PI * 2;
const TORSO = /^(hips|spine|chest)$/;

// Calls fn(pos, index, keep(vertex)) for every solid mesh of a model. False while a hero mesh is still loading.
function meshes(fig, fn) {
  const m = fig.model, table = tableFor('biped');
  if (m.pos && m.si) {
    const own = owners(m.bones.map(b => [b.name, b.parent >= 0 ? m.bones[b.parent].name : null]), table);
    const ok = m.bones.map(b => TORSO.test(own[b.name] || '')), skip = m.mats.map(t => t?.k === KIND.card || t?.k === KIND.feather || t?.k === KIND.hair);
    fn(m.pos, m.index, i => ok[m.si[i * 4]] && !skip[m.surf[i * 4]]); return true;
  }
  const groups = fig.hero?.L?.groups, bones = m.def?.bones; if (!groups || !bones) return false;
  const back = Object.fromEntries(m.bones.map(b => [b.src, b.name]));
  const own = owners(bones.map(b => [b[0], b[1]]), table, n => back[n] || n);
  const ok = bones.map(b => TORSO.test(own[b[0]] || ''));
  for (const g of groups) {
    const at = g.geo?.attributes; if (g.kind !== 'body' || /cards$|hat/.test(g.ex?.group || '') || !at?.skinIndex || !g.pos) continue;
    const si = at.skinIndex.array, sf = at.aSurf?.array, r = g.ranges?.[1];
    fn(g.pos, r?.[1] ? g.geo.index.array.subarray(r[0], r[0] + r[1]) : g.index, i => { const c = sf?.[i * 4]; return ok[si[i * 4]] && c !== 17 && c !== 24 && c !== 25; });
  }
  return true;
}

function build(fig) {
  const S = fig.S, H = fig.info.height, ids = ['hips', 'spine', 'chest'].map(n => S.i(n)), sh = S.i('upperArmL'), th = S.i('thighL'), nk = S.i('neck');
  if (ids.some(i => i < 0) || sh < 0 || th < 0) return null;
  const y0 = S.rest[th].y - H * 0.02, y1 = Math.max(S.rest[sh].y + H * 0.05, nk >= 0 ? S.rest[nk].y : 0), dy = (y1 - y0) / NY, lim = Math.abs(S.rest[sh].x) * 1.1;
  const pts = [];
  const add = (x, y, z) => { if (y >= y0 && y < y1 && Math.abs(x) < lim * 1.6) pts.push(x, y, z); };
  const ready = meshes(fig, (P, I, keep) => {
    const n = I ? I.length : P.length / 3, step = Math.max(1, Math.floor(n / 3 / 20000)) * 3;
    for (let t = 0; t + 2 < n; t += step) {
      const a = I ? I[t] : t, b = I ? I[t + 1] : t + 1, c = I ? I[t + 2] : t + 2; if (!keep(a)) continue;
      const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2], cx = P[c * 3], cy = P[c * 3 + 1], cz = P[c * 3 + 2];
      add(ax, ay, az);
      const e = Math.max(Math.abs(by - ay), Math.abs(cy - ay), Math.abs(bx - ax), Math.abs(cx - ax), Math.abs(bz - az), Math.abs(cz - az)), k = Math.min(6, Math.ceil(e / (dy * 0.7)));
      for (let i = 0; i <= k && k > 1; i++) for (let j = 0; j <= k - i; j++) { const u = i / k, v = j / k; add(ax + (bx - ax) * u + (cx - ax) * v, ay + (by - ay) * u + (cy - ay) * v, az + (bz - az) * u + (cz - az) * v); }
    }
  });
  if (!ready) return undefined;
  if (pts.length < 300) return null;
  // one axis for the whole torso
  let zf = -1e9, zb = 1e9; for (let i = 0; i < pts.length; i += 3) if (Math.abs(pts[i]) < lim * 0.5) { zf = Math.max(zf, pts[i + 2]); zb = Math.min(zb, pts[i + 2]); }
  const zc = (zf + zb) / 2, R = new Float32Array(NA * NY);
  for (let i = 0; i < pts.length; i += 3) {
    const x = pts[i], y = pts[i + 1], z = pts[i + 2] - zc; if (Math.abs(x) > lim && y > S.rest[sh].y - H * 0.15) continue;
    const r = Math.floor((y - y0) / dy), c = ((Math.round((Math.atan2(x, z) / TAU) * NA) % NA) + NA) % NA, d = Math.hypot(x, z), k = r * NA + c;
    if (d > R[k]) R[k] = d;
  }
  // fill gaps round each ring, then between rings
  const full = [];
  for (let r = 0; r < NY; r++) {
    let n = 0; for (let c = 0; c < NA; c++) if (R[r * NA + c] > 0) n++;
    full.push(n >= NA / 3); if (!full[r]) continue;
    const row = R.slice(r * NA, r * NA + NA);
    for (let c = 0; c < NA; c++) if (!row[c]) { let i = 1, j = 1; while (!row[(c + i) % NA]) i++; while (!row[(c - j + NA) % NA]) j++; R[r * NA + c] = (row[(c + i) % NA] * j + row[(c - j + NA) % NA] * i) / (i + j); }
  }
  const lo = full.indexOf(true), hi = full.lastIndexOf(true); if (lo < 0 || hi - lo < 4) return null;
  for (let r = lo + 1; r < hi; r++) if (!full[r]) R.copyWithin(r * NA, (r - 1) * NA, r * NA);
  // knock off buckles and spikes
  const Q = R.slice();
  for (let r = lo; r <= hi; r++) for (let c = 0; c < NA; c++) {
    const a = R[r * NA + (c + 1) % NA], b = R[r * NA + (c + NA - 1) % NA], m = R[r * NA + c];
    Q[r * NA + c] = Math.min(m, Math.max(a, b) * 1.08) * 0.6 + (a + b) * 0.2;
  }
  // each bone carries a band of rows
  const bands = ids.map((i, k) => ({ i, y0: k ? S.rest[i].y : -1e9, y1: k < 2 ? S.rest[ids[k + 1]].y : 1e9 }));
  return { R: Q, y0: y0 + dy / 2, dy, zc, lo, hi, bands, top: y0 + (hi + 0.5) * dy, bot: y0 + (lo + 0.5) * dy };
}

export function shellOf(fig) {
  const m = fig.model; if (!m || fig.rig?.kind !== 'biped') return null;
  if (m._shell === undefined) { const s = build(fig); if (s === undefined) return null; m._shell = s; }
  return m._shell;
}

function radius(s, ang, y) {
  const fy = Math.min(s.hi, Math.max(s.lo, (y - s.y0) / s.dy)), r0 = Math.min(s.hi - 1, Math.floor(fy)), ty = fy - r0;
  let fa = (ang / TAU) * NA; fa = ((fa % NA) + NA) % NA; const c0 = Math.floor(fa) % NA, c1 = (c0 + 1) % NA, ta = fa - Math.floor(fa), R = s.R, o = r0 * NA;
  return (R[o + c0] * (1 - ta) + R[o + c1] * ta) * (1 - ty) + (R[o + NA + c0] * (1 - ta) + R[o + NA + c1] * ta) * ty;
}

const q = new THREE.Quaternion(), p = new THREE.Vector3();
// Signed distance from a model-space point to the torso surface, or null outside the measured range.
export function shellDist(fig, s, pt, nrm) {
  const S = fig.S; let best = null, miss = 1e9;
  for (const b of s.bands) {
    q.copy(S.wq[b.i]).invert(); p.subVectors(pt, S.wp[b.i]).applyQuaternion(q).add(S.rest[b.i]);
    const out = p.y < b.y0 ? b.y0 - p.y : p.y > b.y1 ? p.y - b.y1 : 0; if (out < miss) { miss = out; best = b; if (!out) break; }
  }
  q.copy(S.wq[best.i]).invert(); p.subVectors(pt, S.wp[best.i]).applyQuaternion(q).add(S.rest[best.i]);
  if (p.y < s.bot - s.dy || p.y > s.top + s.dy * 0.5) return null;
  const x = p.x, z = p.z - s.zc, d = Math.hypot(x, z) || 1e-6, ang = Math.atan2(x, z), r = radius(s, ang, p.y);
  if (nrm) {
    const e = 0.2, dr = (radius(s, ang + e, p.y) - radius(s, ang - e, p.y)) / (2 * e * Math.max(r, 1e-3)), dv = (radius(s, ang, p.y + s.dy) - radius(s, ang, p.y - s.dy)) / (2 * s.dy);
    const sx = x / d, sz = z / d; // tangent along increasing angle is (sz, -sx)
    nrm.set(sx - dr * sz, -Math.max(-1.5, Math.min(1.5, dv)), sz + dr * sx).normalize().applyQuaternion(S.wq[best.i]);
  }
  shellDist.bone = best.i;
  return d - r;
}
