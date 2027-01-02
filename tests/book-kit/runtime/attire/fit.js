// Refits shared garments and grooms from the body they were cut for to another body.
// A body is reduced to a cage: radial profiles around the trunk and limbs and a radius map of the head,
// all in bind (T) pose and anchored on the canonical joints, so it does not depend on any mesh topology.
// The same cells carry coverage, which tells which skin a garment hides.
import { BONES, BONE } from '../core/rig.js';

export const PARTS = ['torso', 'neck', 'head', 'armL', 'armR', 'handL', 'handR', 'legL', 'legR', 'footL', 'footR'];
const TORSO = 0, NECK = 1, HEAD = 2, ARM = 3, HAND = 5, LEG = 7, FOOT = 9;
export const PART_OF = Uint8Array.from(BONES, n => {
  const s = n.endsWith('R') ? 1 : 0;
  if (/^(hips|spine|chest|clav)/.test(n)) return TORSO;
  if (n === 'neck') return NECK;
  if (/^(head|eye|jaw)/.test(n)) return HEAD;
  if (/^(ua|fa|twist)/.test(n)) return ARM + s;
  if (/^(th|sh)/.test(n)) return LEG + s;
  if (/^(ft|toe)/.test(n)) return FOOT + s;
  return HAND + s;
});
// cage each part rides on: 0 trunk, 1 armL, 2 armR, 3 legL, 4 legR, 5 head, 6 handL, 7 handR, 8 footL, 9 footR
const CAGE_OF = [0, 0, 5, 1, 2, 6, 7, 3, 4, 8, 9];
const DIM = [[26, 16], [14, 8], [14, 8], [16, 8], [16, 8], [12, 16], [1, 1], [1, 1], [1, 1], [1, 1]];
// coverage cells per cage
const COV = [[48, 32], [28, 12], [28, 12], [32, 12], [32, 12], [16, 24], [6, 4], [6, 4], [8, 4], [8, 4]];
export const COV_CELLS = COV.reduce((n, [a, b]) => n + a * b, 0);
const COV_OFF = COV.map((_, i) => COV.slice(0, i).reduce((n, [a, b]) => n + a * b, 0));
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const J = (j, n) => { const i = (typeof n === 'number' ? n : BONE[n]) * 3; return [j[i], j[i + 1], j[i + 2]]; };

/** Canonical owner of every bone of a figure, including helper bones. */
export function owners(extra = []) {
  const own = BONES.map((_, i) => i), idx = { ...BONE };
  for (const e of extra) {
    let o = idx[e.parent] ?? 0; o = own[o];
    const of = e.drive?.kind === 'half' ? e.drive.of : null;
    if (of && BONE[of] != null) o = BONE[of];
    idx[e.name] = own.length; own.push(o);
  }
  return own;
}

// ------------------------------------------------------------------ frames
function frames(j) {
  const ank = (J(j, 'ftL')[1] + J(j, 'ftR')[1]) / 2, knee = (J(j, 'shL')[1] + J(j, 'shR')[1]) / 2, hip = (J(j, 'thL')[1] + J(j, 'thR')[1]) / 2;
  const sh = (J(j, 'uaL')[1] + J(j, 'uaR')[1]) / 2, eye = (J(j, 'eyeL')[1] + J(j, 'eyeR')[1]) / 2;
  // trunk stations: ankle, knee, hip, mid trunk, shoulder, halfway to the eyes
  const U = [0, 1, 2, 3, 4, 5], Y = [ank, knee, hip, (hip + sh) / 2, sh, sh + (eye - sh) * 0.5];
  const limb = (a, b, c) => { const A = J(j, a), B = J(j, b), C = J(j, c); return { A, B, C, l0: Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), l1: Math.hypot(C[0] - B[0], C[1] - B[1], C[2] - B[2]) }; };
  return {
    U, Y, scale: eye / 1.69, shx: Math.abs(J(j, 'uaL')[0]), sh, hip, eye: [0, eye, (J(j, 'eyeL')[2] + J(j, 'eyeR')[2]) / 2],
    limbs: [null, limb('uaL', 'faL', 'handL'), limb('uaR', 'faR', 'handR'), limb('thL', 'shL', 'ftL'), limb('thR', 'shR', 'ftR')],
  };
}
const U0 = 0.1, U1 = 5.0, T0 = 0.0, T1 = 2.0;
function interp(xs, ys, x) {
  let i = 0; while (i < xs.length - 2 && x > xs[i + 1]) i++;
  return ys[i] + (ys[i + 1] - ys[i]) * (x - xs[i]) / (xs[i + 1] - xs[i]);
}

// Limb coordinates. Arms run along x, legs along -y in the bind pose; frames are axis aligned.
// o = [t, angle, r, cx, cy, cz]
function limbCentre(L, t, o) {
  const [P, Q, f] = t <= 1 ? [L.A, L.B, t] : [L.B, L.C, t - 1];
  o[3] = P[0] + (Q[0] - P[0]) * f; o[4] = P[1] + (Q[1] - P[1]) * f; o[5] = P[2] + (Q[2] - P[2]) * f;
}
function limbT(L, c, x, y, z) {
  const ax = c <= 2 ? 0 : 1, v = ax ? y : x, a = L.A[ax], b = L.B[ax], e = L.C[ax];
  const t0 = (v - a) / (b - a); return t0 <= 1 ? t0 : 1 + (v - b) / (e - b);
}
// in-plane offsets (p, q): p forward (+z), q outward/up
function limbLocal(c, L, x, y, z, o) {
  const t = limbT(L, c, x, y, z); limbCentre(L, t, o); o[0] = t;
  const p = z - o[5], q = c <= 2 ? y - o[4] : (x - o[3]) * (c === 3 ? 1 : -1);
  o[1] = Math.atan2(q, p); o[2] = Math.hypot(p, q); return o;
}
function limbPoint(c, L, t, a, r, out, o) {
  limbCentre(L, t, o); const p = Math.cos(a) * r, q = Math.sin(a) * r;
  if (c <= 2) { out[0] = o[3]; out[1] = o[4] + q; } else { out[0] = o[3] + q * (c === 3 ? 1 : -1); out[1] = o[4]; }
  out[2] = o[5] + p; return out;
}

// ------------------------------------------------------------------ sampling
function dominant(body, i, own) {
  let best = 0, bw = -1;
  for (let k = 0; k < 4; k++) { const w = body.skinWeight[i * 4 + k]; if (w > bw) { bw = w; best = body.skinIndex[i * 4 + k]; } }
  return own ? (own[best] ?? 0) : Math.min(best, BONES.length - 1);
}
/** Points spread over the surface with their part. */
function samples(body, own, spacing) {
  const P = body.pos, I = body.index, n = P.length / 3, part = new Uint8Array(n);
  for (let i = 0; i < n; i++) part[i] = PART_OF[dominant(body, i, own)];
  const out = [], tag = [];
  if (!I) { for (let i = 0; i < n; i++) { out.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); tag.push(part[i]); } }
  else for (let f = 0; f < I.length; f += 3) {
    const a = I[f] * 3, b = I[f + 1] * 3, c = I[f + 2] * 3, pt = part[I[f]];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const area = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    const sp = pt === HEAD ? spacing * 0.6 : spacing, m = clamp(Math.ceil(Math.sqrt(area * 2) / sp), 1, 8);
    for (let i = 0; i < m; i++) for (let k = 0; k < m - i; k++) {
      const s = (i + 0.33) / m, t = (k + 0.33) / m;
      out.push(P[a] + ux * s + vx * t, P[a + 1] + uy * s + vy * t, P[a + 2] + uz * s + vz * t); tag.push(pt);
    }
  }
  return { S: Float32Array.from(out), tag: Uint8Array.from(tag), part };
}

function fill(R, ns, na, wrap = true) {
  // rows with nothing copy the nearest filled row; holes inside a row are bridged
  const has = []; for (let i = 0; i < ns; i++) { let c = 0; for (let k = 0; k < na; k++) if (R[i * na + k] > 0) c++; has.push(c); }
  for (let i = 0; i < ns; i++) {
    if (!has[i] || has[i] === na) continue;
    const row = R.slice(i * na, i * na + na);
    for (let k = 0; k < na; k++) if (!row[k]) {
      let l = 1, r = 1; while (!row[(k - l + na) % na]) l++; while (!row[(k + r) % na]) r++;
      R[i * na + k] = row[(k - l + na) % na] + (row[(k + r) % na] - row[(k - l + na) % na]) * l / (l + r);
    }
  }
  const good = has.map((c, i) => (c >= Math.min(3, na) ? i : -1)).filter(i => i >= 0);
  if (!good.length) return false;
  for (let i = 0; i < ns; i++) if (has[i] < Math.min(3, na)) {
    let a = good[0], b = good[good.length - 1];
    for (const g of good) { if (g < i) a = g; if (g > i) { b = g; break; } }
    if (i < good[0]) b = a; if (i > good[good.length - 1]) a = b;
    const f = b > a ? (i - a) / (b - a) : 0;
    for (let k = 0; k < na; k++) R[i * na + k] = R[a * na + k] * (1 - f) + R[b * na + k] * f;
  }
  return true;
}
function blur(R, ns, na, it = 1) {
  for (let n = 0; n < it; n++) {
    const S = R.slice();
    for (let i = 0; i < ns; i++) for (let k = 0; k < na; k++) {
      const g = (a, b) => S[clamp(a, 0, ns - 1) * na + ((b + na) % na)];
      R[i * na + k] = (g(i, k) * 4 + g(i - 1, k) + g(i + 1, k) + g(i, k - 1) + g(i, k + 1)) / 8;
    }
  }
  return R;
}
function look(R, ns, na, s, a) {
  // s in 0..1 over stations, a in radians
  const fs = clamp(s, 0, 1) * (ns - 1), i = Math.min(ns - 2, fs | 0), u = fs - i;
  let fa = ((a / TAU) % 1 + 1) % 1 * na; const k = (fa | 0) % na, k2 = (k + 1) % na, v = fa - (fa | 0);
  return (R[i * na + k] * (1 - v) + R[i * na + k2] * v) * (1 - u) + (R[(i + 1) * na + k] * (1 - v) + R[(i + 1) * na + k2] * v) * u;
}
const look1 = (A, s) => { const fs = clamp(s, 0, 1) * (A.length - 1), i = Math.min(A.length - 2, fs | 0); return A[i] + (A[i + 1] - A[i]) * (fs - i); };

// head map: polar angle from +y, azimuth from +z
const POLAR = 2.6;
const headS = (x, y, z, r) => Math.acos(clamp(y / (r || 1), -1, 1)) / POLAR;

// ------------------------------------------------------------------ measuring
/** Measures the cage of a body. body: { pos, index, skinIndex, skinWeight }, joints: bind positions. */
export function measure(body, joints, own) {
  const F = frames(joints), { S, tag } = samples(body, own, 0.012 * F.scale), n = tag.length;
  const cage = { joints: Float32Array.from(joints.slice ? joints.slice(0, BONES.length * 3) : joints), R: [], zc: null, head: null, ext: [] };

  // trunk
  {
    const [ns, na] = DIM[0], R = new Float32Array(ns * na), lo = new Float32Array(ns).fill(1e9), hi = new Float32Array(ns).fill(-1e9);
    const st = new Int16Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      const p = tag[i]; if (p === HEAD || (p >= ARM && p <= HAND + 1) || p >= FOOT) continue;
      const x = S[i * 3], y = S[i * 3 + 1], z = S[i * 3 + 2];
      if (y > F.sh - 0.14 * F.scale && Math.abs(x) > F.shx) continue;
      const u = (interp(F.Y, F.U, y) - U0) / (U1 - U0), s = Math.round(u * (ns - 1));
      if (s < 0 || s >= ns) continue; st[i] = s;
      if (Math.abs(x) < 0.12 * F.scale || y < F.hip) { if (z < lo[s]) lo[s] = z; if (z > hi[s]) hi[s] = z; }
    }
    const zc = new Float32Array(ns); let last = J(joints, 'hips')[2];
    for (let s = 0; s < ns; s++) { if (hi[s] > lo[s]) last = (lo[s] + hi[s]) / 2; zc[s] = last; }
    for (let it = 0; it < 3; it++) { const c = zc.slice(); for (let s = 1; s < ns - 1; s++) zc[s] = (c[s - 1] + 2 * c[s] + c[s + 1]) / 4; }
    for (let i = 0; i < n; i++) {
      const s = st[i]; if (s < 0) continue;
      const x = S[i * 3], z = S[i * 3 + 2] - zc[s], a = Math.atan2(x, z), k = Math.round(((a / TAU) + 1) % 1 * na) % na, r = Math.hypot(x, z);
      if (r > R[s * na + k]) R[s * na + k] = r;
    }
    // cloth bridges hollows: lift each cell toward the hull of its neighbours
    fill(R, ns, na);
    const H = R.slice();
    for (let s = 0; s < ns; s++) for (let k = 0; k < na; k++) {
      const g = d => R[s * na + ((k + d + na) % na)];
      H[s * na + k] = Math.max(g(0), (g(-1) + g(1)) / 2 * 0.98, (g(-2) + g(2)) / 2 * 0.93);
    }
    cage.R[0] = blur(H, ns, na); cage.zc = zc;
  }
  // limbs
  const o = new Float64Array(6);
  for (let c = 1; c <= 4; c++) {
    const [ns, na] = DIM[c], R = new Float32Array(ns * na), want = c <= 2 ? ARM + c - 1 : LEG + c - 3, L = F.limbs[c];
    for (let i = 0; i < n; i++) {
      if (tag[i] !== want) continue;
      limbLocal(c, L, S[i * 3], S[i * 3 + 1], S[i * 3 + 2], o);
      if (o[0] < (c <= 2 ? 0.15 : 0.25) || o[0] > 2.02 || o[2] > 0.2 * F.scale) continue;
      const s = Math.round((o[0] - T0) / (T1 - T0) * (ns - 1)), k = Math.round(((o[1] / TAU) + 1) % 1 * na) % na;
      if (o[2] > R[s * na + k]) R[s * na + k] = o[2];
    }
    if (!fill(R, ns, na)) R.fill((c <= 2 ? 0.04 : 0.06) * F.scale);
    cage.R[c] = blur(R, ns, na);
  }
  // head
  {
    const [ns, na] = DIM[5], R = new Float32Array(ns * na), E = F.eye;
    let top = -1e9; for (let i = 0; i < n; i++) if (tag[i] === HEAD && S[i * 3 + 1] > top) top = S[i * 3 + 1];
    if (top < E[1]) top = E[1] + 0.11 * F.scale;
    const k = top - E[1]; let back = 1e9, front = -1e9, wide = 0, chin = 1e9;
    for (let i = 0; i < n; i++) {
      if (tag[i] !== HEAD) continue; const x = S[i * 3], y = (S[i * 3 + 1] - E[1]) / k, z = S[i * 3 + 2];
      if (Math.abs(x) < 0.2 * k) {
        if (y > -0.2 && y < 0.5 && z < back) back = z;
        if (y > 0.3 && y < 0.45 && z > front) front = z;
        if (z > E[2] - 0.1 * k && y < chin) chin = y;
      }
      if (y > 0.35 && y < 0.55 && Math.abs(x) > wide) wide = Math.abs(x);
    }
    if (back > 1e8) back = E[2] - 1.6 * k; if (front < -1e8) front = E[2] + 0.2 * k; if (!wide) wide = 0.68 * k; if (chin > 1e8) chin = -1.1;
    const C = [0, E[1] + 0.1 * k, (front + back) / 2];
    cage.head = [C[0], C[1], C[2], k, wide, (front - back) / 2, chin * k];
    for (let i = 0; i < n; i++) {
      if (tag[i] !== HEAD && tag[i] !== NECK) continue;
      const x = S[i * 3] - C[0], y = S[i * 3 + 1] - C[1], z = S[i * 3 + 2] - C[2], r = Math.hypot(x, y, z);
      if (r > 2.2 * k) continue;
      const s = Math.round(headS(x, y, z, r) * (ns - 1)); if (s >= ns) continue;
      const a = Math.round(((Math.atan2(x, z) / TAU) + 1) % 1 * na) % na;
      // ears stand out; keep the skull
      if (Math.abs(x) > wide * 1.04 && y < 0.2 * k && y > -0.8 * k && Math.abs(z) < 0.4 * k) continue;
      if (r > R[s * na + a]) R[s * na + a] = r;
    }
    if (!fill(R, ns, na)) R.fill(k * 0.8);
    cage.R[5] = blur(R, ns, na);
  }
  // hands and feet: extents about the wrist and ankle
  for (let c = 6; c < 10; c++) {
    const want = c < 8 ? HAND + c - 6 : FOOT + c - 8, A = J(joints, ['handL', 'handR', 'ftL', 'ftR'][c - 6]);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < n; i++) if (tag[i] === want) for (let d = 0; d < 3; d++) { const v = S[i * 3 + d] - A[d]; if (v < lo[d]) lo[d] = v; if (v > hi[d]) hi[d] = v; }
    if (lo[0] > 1e8) { lo.fill(-0.05); hi.fill(0.05); }
    cage.ext.push([...lo, ...hi]);
  }
  return cage;
}

// ------------------------------------------------------------------ storage
// radii go in 8 bits per cage with a scale
export function packCage(c) {
  const bytes = [], scale = [];
  for (const R of c.R) { let m = 1e-3; for (const v of R) if (v > m) m = v; scale.push(+m.toFixed(5)); for (const v of R) bytes.push(Math.round(v / m * 255)); }
  const r4 = a => Array.from(a, v => Math.round(v * 1e4) / 1e4);
  return { meta: { v: 1, joints: r4(c.joints), zc: r4(c.zc), head: r4(c.head), ext: c.ext.map(r4), scale }, bytes: Uint8Array.from(bytes) };
}
export function unpackCage(meta, bytes) {
  const R = []; let o = 0;
  for (let c = 0; c < 6; c++) { const n = DIM[c][0] * DIM[c][1], a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = bytes[o + i] / 255 * meta.scale[c]; R.push(a); o += n; }
  return { joints: Float32Array.from(meta.joints), zc: Float32Array.from(meta.zc), head: meta.head, ext: meta.ext, R };
}

// ------------------------------------------------------------------ mapping
/** Builds the mapping from cage A to cage B. Returns null when they are the same body. */
export function mapper(A, B, opts = {}) {
  let diff = 0; for (let i = 0; i < A.joints.length; i++) diff = Math.max(diff, Math.abs(A.joints[i] - B.joints[i]));
  let rd = 0; for (let c = 0; c < 6; c++) for (let i = 0; i < A.R[c].length; i++) rd = Math.max(rd, Math.abs(A.R[c][i] - B.R[c][i]));
  if (diff < 0.0015 && rd < 0.004 && !opts.force) return null;
  const FA = frames(A.joints), FB = frames(B.joints), k = FB.scale / FA.scale, pad = opts.pad || 0;
  const o = new Float64Array(6), o2 = new Float64Array(6), tmp = [0, 0, 0];
  // ease is kept in proportion to stature; deep inside scales with the girth
  const grow = (r, ra, rb) => { const e = r - ra; return e >= 0 ? rb + pad + e * k : rb * (r / Math.max(ra, 1e-4)) + pad * (r / Math.max(ra, 1e-4)); };
  const ratio = []; for (let c = 0; c < 6; c++) { let a = 0, b = 0; for (let i = 0; i < A.R[c].length; i++) { a += A.R[c][i]; b += B.R[c][i]; } ratio.push(b / Math.max(a, 1e-6)); }
  // smoothed difference fields keep folds intact
  const D = A.R.map((R, c) => { const d = new Float32Array(R.length); for (let i = 0; i < R.length; i++) d[i] = B.R[c][i] - R[i]; return blur(d, DIM[c][0], DIM[c][1], 2); });
  const dz = A.zc.map((z, i) => B.zc[i] - z);
  const ha = A.head, hb = B.head, hk = hb[3] / ha[3];
  const ext = A.ext.map((e, i) => [0, 1, 2].map(d => clamp((B.ext[i][d + 3] - B.ext[i][d]) / Math.max(e[d + 3] - e[d], 1e-3), 0.5, 2)));
  const anchor = ['handL', 'handR', 'ftL', 'ftR'].map(n => [J(A.joints, n), J(B.joints, n)]);

  function one(c, x, y, z, out, bone = -1) {
    if (c === 0) {
      const u = interp(FA.Y, FA.U, y), s = (u - U0) / (U1 - U0), za = look1(A.zc, s), a = Math.atan2(x, z - za), r = Math.hypot(x, z - za);
      const ra = look(A.R[0], 26, 16, s, a), rb = ra + look(D[0], 26, 16, s, a), r2 = grow(r, ra, rb);
      out[0] = Math.sin(a) * r2; out[1] = interp(FB.U, FB.Y, u); out[2] = za + look1(dz, s) + Math.cos(a) * r2; return out;
    }
    if (c <= 4) {
      limbLocal(c, FA.limbs[c], x, y, z, o); const [ns, na] = DIM[c], s = (o[0] - T0) / (T1 - T0);
      const ra = look(A.R[c], ns, na, s, o[1]); return limbPoint(c, FB.limbs[c], o[0], o[1], grow(o[2], ra, ra + look(D[c], ns, na, s, o[1])), out, o2);
    }
    if (c === 5) {
      const dx = x - ha[0], dy = y - ha[1], dz2 = z - ha[2], r = Math.hypot(dx, dy, dz2) || 1e-6, s = headS(dx, dy, dz2, r), a = Math.atan2(dx, dz2);
      const ra = look(A.R[5], 12, 16, s, a), rb = ra + look(D[5], 12, 16, s, a), e = r - ra;
      let r2 = e >= 0 ? rb + pad + e * hk : rb * r / ra;
      // far below the head the mapping relaxes to a plain scale
      const far = clamp((s - 1) * 3, 0, 1); r2 += (r * hk - r2) * far;
      out[0] = hb[0] + dx / r * r2; out[1] = hb[1] + dy / r * r2; out[2] = hb[2] + dz2 / r * r2; return out;
    }
    const i = c - 6, [pa, pb] = anchor[i], e = ext[i];
    if (c < 8 && bone >= 0 && PART_OF[bone] === HAND + i) {
      // fingers follow their own joints
      const b = bone * 3, m = (e[0] + e[2]) / 2;
      out[0] = B.joints[b] + (x - A.joints[b]) * m; out[1] = B.joints[b + 1] + (y - A.joints[b + 1]) * m; out[2] = B.joints[b + 2] + (z - A.joints[b + 2]) * m; return out;
    }
    out[0] = pb[0] + (x - pa[0]) * e[0]; out[1] = pb[1] + (y - pa[1]) * e[1]; out[2] = pb[2] + (z - pa[2]) * e[2];
    if (c >= 8) { // keep soles on the ground
      const g = (y - (pa[1] + A.ext[i][1])) * e[1] + (pb[1] + B.ext[i][1]); out[1] = g;
    }
    return out;
  }
  const W = new Float64Array(10);
  const M = {
    k, ratio, one,
    /** Maps skinned vertices. own: canonical owner per bone index (or a function for simulated bones). */
    apply(pos, j, w, own, simW) {
      const n = pos.length / 3, out = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        W.fill(0); let best = 0, bw = -1;
        for (let m = 0; m < 4; m++) {
          const ww = w[i * 4 + m]; if (!ww) continue; let b = j[i * 4 + m];
          if (b >= own.length) { const sw = simW(b); for (let c = 0; c < 10; c++) W[c] += sw[c] * ww; continue; }
          b = own[b]; W[CAGE_OF[PART_OF[b]]] += ww; if (ww > bw) { bw = ww; best = b; }
        }
        let x = 0, y = 0, z = 0, t = 0;
        for (let c = 0; c < 10; c++) if (W[c] > 0) { one(c, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], tmp, best); x += tmp[0] * W[c]; y += tmp[1] * W[c]; z += tmp[2] * W[c]; t += W[c]; }
        t = t || 1; out[i * 3] = x / t; out[i * 3 + 1] = y / t; out[i * 3 + 2] = z / t;
      }
      return out;
    },
    weights(j, w, i, own) { const r = new Float32Array(10); let t = 0; for (let m = 0; m < 4; m++) { const ww = w[i * 4 + m]; if (ww) { r[CAGE_OF[PART_OF[own[j[i * 4 + m]] ?? 0]]] += ww; t += ww; } } for (let c = 0; c < 10; c++) r[c] /= t || 1; return r; },
    blend(W8, x, y, z, out) { let X = 0, Y = 0, Z = 0; for (let c = 0; c < 10; c++) if (W8[c] > 0) { one(c, x, y, z, tmp); X += tmp[0] * W8[c]; Y += tmp[1] * W8[c]; Z += tmp[2] * W8[c]; } out[0] = X; out[1] = Y; out[2] = Z; return out; },
    cageOf: b => CAGE_OF[PART_OF[b]],
  };
  return M;
}

// ------------------------------------------------------------------ coverage
/** Coverage cell of each vertex of a body. */
export function cells(body, cage, own) {
  const F = frames(cage.joints), P = body.pos, n = P.length / 3, out = new Uint16Array(n), o = new Float64Array(6), h = cage.head;
  const put = (c, s, a) => { const [ns, na] = COV[c]; return COV_OFF[c] + clamp(Math.floor(s * ns), 0, ns - 1) * na + (Math.floor((((a / TAU) % 1) + 1) % 1 * na) % na); };
  for (let i = 0; i < n; i++) {
    const c = CAGE_OF[PART_OF[dominant(body, i, own)]], x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    if (c === 0) { const s = (interp(F.Y, F.U, y) - U0) / (U1 - U0); out[i] = put(0, s, Math.atan2(x, z - look1(cage.zc, s))); }
    else if (c <= 4) { limbLocal(c, F.limbs[c], x, y, z, o); out[i] = put(c, (o[0] - T0) / (T1 - T0), o[1]); }
    else if (c === 5) { const dx = x - h[0], dy = y - h[1], dz = z - h[2]; out[i] = put(5, headS(dx, dy, dz, Math.hypot(dx, dy, dz)), Math.atan2(dx, dz)); }
    else {
      const e = cage.ext[c - 6], A = J(cage.joints, ['handL', 'handR', 'ftL', 'ftR'][c - 6]), ax = c < 8 ? 0 : 2;
      const s = Math.abs(P[i * 3 + ax] - A[ax] - (c === 7 ? e[3] : e[ax])) / Math.max(e[ax + 3] - e[ax], 1e-3);
      const a = c < 8 ? Math.atan2(y - A[1], z - A[2]) : Math.atan2(x - A[0], y - A[1] + 0.04);
      out[i] = put(c, s, a);
    }
  }
  return out;
}
/** Bit set of cells whose vertices are (nearly) all covered. */
export function coverBits(cell, mask) {
  const tot = new Uint16Array(COV_CELLS), hit = new Uint16Array(COV_CELLS);
  for (let i = 0; i < cell.length; i++) { tot[cell[i]]++; if (mask[i]) hit[cell[i]]++; }
  const on = new Uint8Array(COV_CELLS); for (let i = 0; i < COV_CELLS; i++) on[i] = tot[i] && hit[i] >= tot[i] * 0.8 ? 1 : 0;
  // cells no vertex fell in take after their neighbours
  const known = Uint8Array.from(tot, v => (v ? 1 : 0));
  for (let it = 0; it < 3; it++) COV.forEach(([ns, na], c) => {
    for (let s = 0; s < ns; s++) for (let a = 0; a < na; a++) {
      const i = COV_OFF[c] + s * na + a; if (known[i]) continue;
      let y = 0, t = 0;
      for (const [ds, da] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const q = s + ds; if (q < 0 || q >= ns) continue; const j = COV_OFF[c] + q * na + ((a + da + na) % na); if (known[j]) { t++; y += on[j]; } }
      if (t >= 2) { known[i] = 1; on[i] = y * 2 > t ? 1 : 0; }
    }
  });
  const bits = new Uint8Array(Math.ceil(COV_CELLS / 8)); for (let i = 0; i < COV_CELLS; i++) if (on[i]) bits[i >> 3] |= 1 << (i & 7);
  return bits;
}
export const covered = (bits, off, c) => (bits[off + (c >> 3)] >> (c & 7)) & 1;

/** Limb parameter (0 root, 1 elbow or knee, 2 wrist or ankle) of a coverage cell, or -1 off the limbs. */
export function cellT(c) {
  for (let k = 1; k <= 4; k++) { const [ns, na] = COV[k], i = c - COV_OFF[k]; if (i >= 0 && i < ns * na) return T0 + ((Math.floor(i / na) + 0.5) / ns) * (T1 - T0); }
  return -1;
}
