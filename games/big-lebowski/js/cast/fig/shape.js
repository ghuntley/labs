// The outer surface of a dressed body, for placing hands and keeping bodies apart. See README.md.
// Each body part is a hull of radii around an axis fixed to one bone, measured once per outfit from the
// skin and the clothing over it. Loose cloth (coat tails, skirts) and hair are left out.
import * as THREE from '../../gfx/three.js';

const NA = 16, TAU = Math.PI * 2;
// part, bone it rides on, bones whose surface it takes, axis end (child bone), slices, most clothing may add (m)
const PARTS = [
  ['hips', 'hips', ['hips'], 'spine', 5, 0.05],
  ['spine', 'spine', ['spine'], 'chest', 4, 0.05],
  ['chest', 'chest', ['chest'], 'upperChest', 4, 0.05],
  ['upperChest', 'upperChest', ['upperChest', 'shoulderL', 'shoulderR'], 'neck', 5, 0.05],
  ['neck', 'neck', ['neck'], 'head', 3, 0.015],
  ['head', 'head', ['head', 'jaw', 'eyeL', 'eyeR'], null, 9, 0.04],
];
for (const s of 'LR') PARTS.push(
  ['upperArm' + s, 'upperArm' + s, ['upperArm' + s], 'foreArm' + s, 5, 0.025],
  ['foreArm' + s, 'foreArm' + s, ['foreArm' + s], 'hand' + s, 5, 0.025],
  ['hand' + s, 'hand' + s, ['hand' + s, ...['index', 'middle', 'ring', 'pinky'].map(f => f + '1' + s)], 'middle1' + s, 4, 0.01],
  ['thigh' + s, 'thigh' + s, ['thigh' + s], 'shin' + s, 6, 0.035],
  ['shin' + s, 'shin' + s, ['shin' + s], 'foot' + s, 6, 0.03],
  ['foot' + s, 'foot' + s, ['foot' + s, 'toe' + s], null, 5, 0.03],
);
// Slot of each bone in anim/skeleton.js.
const SLOTS = Object.fromEntries(['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', ...['L', 'R'].flatMap(s => ['shoulder', 'upperArm', 'foreArm', 'hand'].map(b => b + s)), ...['L', 'R'].flatMap(s => ['thigh', 'shin', 'foot', 'toe'].map(b => b + s))].map((n, i) => [n, i]));
const TORSO = new Set(['hips', 'spine', 'chest', 'upperChest']);

function owners(K) {
  if (K.shapeOwner) return K.shapeOwner;
  const o = new Int8Array(K.bones.length).fill(-1);
  PARTS.forEach((p, i) => { for (const b of p[2]) if (K.bi[b] !== undefined) o[K.bi[b]] = i; });
  for (const [i, p, kind, d] of K.helpers) o[i] = kind === 'half' ? o[d] : o[p];
  return (K.shapeOwner = o);
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();

/** Measure the hulls of one outfit. Coordinates are in each bone's own frame, in metres. */
export function measure(fig) {
  const K = fig.K, S = fig.S, A = fig.asm, k = fig.k, own = owners(K), nb = K.bones.length, h = fig.height / 1.8;
  const jt = n => S.jt[K.bi[n]].clone().multiplyScalar(k);
  // bind space -> T-pose space, per bone
  const W0 = [], M = [];
  for (let i = 0; i < K.ncanon; i++) W0[i] = new THREE.Matrix4().makeTranslation(S.jt[i].x * k, S.jt[i].y * k, S.jt[i].z * k);
  for (const hp of S.helpers) W0[hp.i] = W0[hp.p].clone().multiply(_m.makeTranslation(hp.bone.position.x, hp.bone.position.y, hp.bone.position.z));
  for (let i = 0; i < nb; i++) M[i] = W0[i].multiply(S.skel.boneInverses[i]).elements.slice();

  // ---- gather points per part in T-pose space
  const pts = PARTS.map(() => [[], []]); // [skin, clothing]
  const acc = new Float32Array(PARTS.length);
  const take = (P, J, W, n, scale, layer, step = 1) => {
    for (let i = 0; i < n; i += step) {
      let best = -1, bw = 0, tot = 0, x = 0, y = 0, z = 0;
      const px = P[i * 3] * scale, py = P[i * 3 + 1] * scale, pz = P[i * 3 + 2] * scale;
      for (let c = 0; c < 4; c++) {
        const w = W[i * 4 + c], j = J[i * 4 + c]; if (!w || j >= nb) continue;
        const e = M[j]; tot += w;
        x += w * (e[0] * px + e[4] * py + e[8] * pz + e[12]); y += w * (e[1] * px + e[5] * py + e[9] * pz + e[13]); z += w * (e[2] * px + e[6] * py + e[10] * pz + e[14]);
        const o = own[j]; if (o >= 0) { acc[o] += w; if (acc[o] > bw) { bw = acc[o]; best = o; } }
      }
      for (let c = 0; c < 4; c++) { const j = J[i * 4 + c]; if (j < nb && own[j] >= 0) acc[own[j]] = 0; }
      if (best < 0 || tot < 160) continue;
      pts[best][layer].push(x / tot, y / tot, z / tot);
    }
  };
  take(fig.body.pos, K.body.j, K.body.w, K.body.n, k, 0);
  take(fig.face.base, K.head.j, K.head.w, K.face.nskin, 1, 0, 2);
  const g = A.wear?.geo.attributes;
  if (g) take(g.position.array, g.skinIndex.array, g.skinWeight.array, g.position.count, 1, 1, g.position.count > 12000 ? 2 : 1);

  // torso points are shared out by height, so that neighbouring hulls meet
  const torso = [[], []];
  PARTS.forEach((p, i) => { if (TORSO.has(p[0])) for (const l of [0, 1]) for (const v of pts[i][l]) torso[l].push(v); });
  const thY = jt('thighL').y, shX = Math.abs(jt('upperArmL').x);
  // the seat belongs to the hips
  for (const s of 'LR') {
    const i = PARTS.findIndex(p => p[0] === 'thigh' + s);
    for (const l of [0, 1]) { const a = pts[i][l]; for (let q = 0; q < a.length; q += 3) if (a[q + 1] > thY - 0.1 * h) torso[l].push(a[q], a[q + 1], a[q + 2]); }
  }
  // the base of the neck on the head mesh covers the top of the chest
  { const i = PARTS.findIndex(p => p[0] === 'neck'), a = pts[i][0]; for (let q = 0; q < a.length; q += 3) torso[0].push(a[q], a[q + 1], a[q + 2]); }

  const parts = [];
  PARTS.forEach(([name, bone, , end, ns, pad], i) => {
    const o = jt(bone); let a, b, src = pts[i], cap = [true, true];
    const isT = TORSO.has(name);
    if (isT) {
      src = torso;
      const y0 = name === 'hips' ? thY - 0.09 * h : o.y, y1 = name === 'upperChest' ? jt('neck').y + 0.01 * h : jt(end).y;
      a = new THREE.Vector3(0, y0, 0); b = new THREE.Vector3(0, y1, 0);
      cap = [name === 'hips', name === 'upperChest'];
    } else if (name === 'head') {
      const P = src[0]; let lo = 1e9, hi = -1e9; for (let q = 1; q < P.length; q += 3) { lo = Math.min(lo, P[q]); hi = Math.max(hi, P[q]); }
      lo = Math.max(lo, o.y - 0.06 * h); a = new THREE.Vector3(o.x, lo + 0.01 * h, o.z); b = new THREE.Vector3(o.x, hi - 0.012 * h, o.z);
    } else if (name.startsWith('foot')) {
      const P = src[0]; let lo = 1e9, hi = -1e9; for (let q = 2; q < P.length; q += 3) { lo = Math.min(lo, P[q]); hi = Math.max(hi, P[q]); }
      a = new THREE.Vector3(o.x, o.y * 0.5, lo + 0.01); b = new THREE.Vector3(o.x, o.y * 0.5, hi - 0.01);
    } else if (name.startsWith('hand')) {
      a = o.clone(); b = jt(end); b.sub(a).multiplyScalar(1.05).add(a);
    } else if (name === 'neck') { // from the base of the neck to just under the jaw
      const chin = fig.fit.chin.y * k; a = new THREE.Vector3(0, chin - 0.05 * h, o.z + 0.03 * h); b = new THREE.Vector3(0, chin + 0.005 * h, o.z + 0.035 * h); }
    else { a = o.clone(); b = jt(end); }
    const ax = b.clone().sub(a), L = ax.length(); ax.normalize();
    // u points forward (+Z) where it can, v to the side
    const u = Math.abs(ax.z) > 0.8 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
    u.addScaledVector(ax, -u.dot(ax)).normalize();
    const v = new THREE.Vector3().crossVectors(ax, u);
    const ds = L / (ns - 1);
    const local = (P, q, out) => { const x = P[q] - a.x, y = P[q + 1] - a.y, z = P[q + 2] - a.z; out[0] = x * ax.x + y * ax.y + z * ax.z; out[1] = x * u.x + y * u.y + z * u.z; out[2] = x * v.x + y * v.y + z * v.z; return out; };
    const l3 = [0, 0, 0];
    const keep = isT ? (P, q) => Math.abs(P[q]) < shX + 0.01 * h : name === 'neck' ? (P, q) => Math.abs(P[q]) < 0.072 * h && P[q + 2] < o.z + 0.105 * h : () => true;
    // centre each slice on the skin
    const ext = new Float32Array(ns * 4); for (let s = 0; s < ns; s++) ext.set([1e9, -1e9, 1e9, -1e9], s * 4);
    const reach = Math.max(ds * 0.75, 0.015 * h);
    const each = (P, f) => {
      for (let q = 0; q < P.length; q += 3) {
        if (!keep(P, q)) continue; local(P, q, l3);
        if (l3[0] < -reach || l3[0] > L + reach) continue;
        const s0 = Math.max(0, Math.ceil((l3[0] - reach) / ds)), s1 = Math.min(ns - 1, Math.floor((l3[0] + reach) / ds));
        for (let s = s0; s <= s1; s++) f(s, l3[1], l3[2]);
      }
    };
    each(src[0], (s, x, y) => { const e = s * 4; ext[e] = Math.min(ext[e], x); ext[e + 1] = Math.max(ext[e + 1], x); ext[e + 2] = Math.min(ext[e + 2], y); ext[e + 3] = Math.max(ext[e + 3], y); });
    const C = new Float32Array(ns * 2); let last = -1;
    for (let s = 0; s < ns; s++) if (ext[s * 4] < 1e8) { C[s * 2] = (ext[s * 4] + ext[s * 4 + 1]) / 2; C[s * 2 + 1] = isT ? 0 : (ext[s * 4 + 2] + ext[s * 4 + 3]) / 2; if (last < 0) for (let t = 0; t < s; t++) { C[t * 2] = C[s * 2]; C[t * 2 + 1] = C[s * 2 + 1]; } last = s; }
    else if (last >= 0) { C[s * 2] = C[last * 2]; C[s * 2 + 1] = C[last * 2 + 1]; }
    if (last < 0) return;
    const bin = (s, x, y) => { const dx = x - C[s * 2], dy = y - C[s * 2 + 1]; return [s * NA + ((Math.round(Math.atan2(dy, dx) / TAU * NA) + NA) % NA), Math.hypot(dx, dy)]; };
    const R0 = new Float32Array(ns * NA), R1 = new Float32Array(ns * NA);
    each(src[0], (s, x, y) => { const [c, r] = bin(s, x, y); if (r > R0[c]) R0[c] = r; });
    fill(R0, ns);
    each(src[1], (s, x, y) => { const [c, r] = bin(s, x, y); if (r > R1[c] && r < R0[c] + pad * h * 2) R1[c] = r; });
    const R = new Float32Array(ns * NA); let cloth = 0;
    for (let c = 0; c < R.length; c++) { R[c] = Math.max(R0[c], Math.min(R1[c], R0[c] + pad * h)); cloth += R[c] - R0[c]; }
    // even out single spikes
    const T = R.slice();
    for (let s = 0; s < ns; s++) for (let j = 0; j < NA; j++) {
      const c = s * NA + j, l = T[s * NA + (j + NA - 1) % NA], r = T[s * NA + (j + 1) % NA];
      R[c] = Math.max(R0[c] * 0.97, (T[c] * 2 + l + r) / 4);
    }
    let rmax = 0, rsum = 0, cmax = 0; for (let c = 0; c < R.length; c++) { rmax = Math.max(rmax, R[c]); rsum += R[c]; }
    for (let s = 0; s < ns; s++) cmax = Math.max(cmax, Math.hypot(C[s * 2], C[s * 2 + 1]));
    const la = a.clone().sub(o);
    parts.push({ name, bone, a: [la.x, la.y, la.z], axis: ax.toArray(), u: u.toArray(), v: v.toArray(), length: L, slices: ns, angles: NA, centres: C, radii: R, caps: cap, rmax, bound: rmax + cmax, mean: rsum / R.length, cloth: cloth / R.length });
  });

  // ---- simple capsules over the same hulls
  const capsules = [];
  for (const p of parts) {
    const mid = Math.floor(p.slices / 2), at = (s, x, y) => [0, 1, 2].map(c => p.a[c] + p.axis[c] * p.length * s / (p.slices - 1) + p.u[c] * x + p.v[c] * y);
    const cx = p.centres[mid * 2], cy = p.centres[mid * 2 + 1], r = j => p.radii[mid * NA + j];
    const du = (r(0) + r(NA / 2)) / 2, dv = (r(NA / 4) + r(NA * 3 / 4)) / 2;
    if (dv > du * 1.35 && p.length < dv * 3) { // wide and shallow: lay the capsule across
      const e = dv - du, s = (p.slices - 1) / 2; capsules.push({ part: p.name, bone: p.bone, a: at(s, cx, cy - e), b: at(s, cx, cy + e), r: du });
    } else {
      const rr = p.mean, t = Math.min(0.5, rr * 0.6 / p.length) * (p.slices - 1);
      capsules.push({ part: p.name, bone: p.bone, a: at(t, cx, cy), b: at(p.slices - 1 - t, cx, cy), r: rr });
    }
  }
  return { parts, capsules, points: marks(fig, parts, jt) };
}

function fill(R, ns) {
  for (let s = 0; s < ns; s++) {
    const o = s * NA; let n = 0; for (let j = 0; j < NA; j++) if (R[o + j] > 0) n++;
    if (!n) continue;
    const row = R.slice(o, o + NA);
    for (let j = 0; j < NA; j++) {
      if (row[j] > 0) continue;
      let l = 1, r = 1; while (!row[(j - l + NA) % NA]) l++; while (!row[(j + r) % NA]) r++;
      R[o + j] = (row[(j - l + NA) % NA] * r + row[(j + r) % NA] * l) / (l + r);
    }
  }
  for (let s = 0; s < ns; s++) if (!R[s * NA]) {
    let d = 1; while (d < ns && !(R[(s - d) * NA] > 0) && !(R[(s + d) * NA] > 0)) d++;
    const f = R[(s - d) * NA] > 0 ? s - d : s + d; if (f >= 0 && f < ns) R.copyWithin(s * NA, f * NA, f * NA + NA);
  }
}

// ---------------------------------------------------------------- hull queries in bone space
const H = { d: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
function radius(p, t, ang) {
  const f = Math.min(p.slices - 1.0001, Math.max(0, t / p.length * (p.slices - 1))), s = f | 0, w = f - s;
  let g = ang / TAU * NA; g = ((g % NA) + NA) % NA; const j = g | 0, e = g - j, j2 = (j + 1) % NA, R = p.radii, o = s * NA;
  return (R[o + j] * (1 - e) + R[o + j2] * e) * (1 - w) + (R[o + NA + j] * (1 - e) + R[o + NA + j2] * e) * w;
}
/** Signed distance from a point in the bone's frame to one hull. Leaves the nearest surface point and normal in H. */
function hull(p, x, y, z) {
  const A = p.a, X = p.axis, U = p.u, V = p.v, C = p.centres;
  x -= A[0]; y -= A[1]; z -= A[2];
  const t = x * X[0] + y * X[1] + z * X[2], tc = t < 0 ? 0 : t > p.length ? p.length : t;
  const f = Math.min(p.slices - 1.0001, tc / p.length * (p.slices - 1)), s = f | 0, w = f - s;
  const cx = C[s * 2] + (C[s * 2 + 2] - C[s * 2]) * w, cy = C[s * 2 + 1] + (C[s * 2 + 3] - C[s * 2 + 1]) * w;
  const dx = x * U[0] + y * U[1] + z * U[2] - cx, dy = x * V[0] + y * V[1] + z * V[2] - cy;
  const r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), R = radius(p, tc, ang);
  const ex = r > 1e-6 ? dx / r : 1, ey = r > 1e-6 ? dy / r : 0;
  let st = tc, sx = ex * R, sy = ey * R, nt = 0, nx, ny, d;
  const over = t - tc;
  if (over !== 0) {
    const sg = over > 0 ? 1 : -1;
    if (r > R) { sx = ex * R; sy = ey * R; d = Math.hypot(r - R, over); nt = over / d; nx = ex * (r - R) / d; ny = ey * (r - R) / d; }
    else { sx = dx; sy = dy; d = Math.abs(over); nt = sg; nx = ny = 0; }
  } else {
    d = r - R;
    // lean the normal with the slope of the hull
    const e = p.length / (p.slices - 1) * 0.5, t0 = Math.max(0, tc - e), t1 = Math.min(p.length, tc + e);
    const slope = (radius(p, t1, ang) - radius(p, t0, ang)) / Math.max(1e-5, t1 - t0);
    const da = TAU / NA, turn = (radius(p, tc, ang + da) - radius(p, tc, ang - da)) / (2 * da * Math.max(R, 0.01));
    const sl = Math.max(-0.8, Math.min(0.8, slope)), tu = Math.max(-0.7, Math.min(0.7, turn));
    nx = ex + ey * tu; ny = ey - ex * tu; nt = -sl;
    const l = Math.hypot(nx, ny, nt); nx /= l; ny /= l; nt /= l;
    if (d < 0) { // inside: a capped end may be nearer
      const lo = p.caps[0] ? tc : 1e9, hi = p.caps[1] ? p.length - tc : 1e9, m = Math.min(lo, hi);
      if (m < -d) { d = -m; st = lo < hi ? 0 : p.length; sx = dx; sy = dy; nt = lo < hi ? -1 : 1; nx = ny = 0; }
    }
  }
  sx += cx; sy += cy;
  H.d = d;
  H.x = A[0] + X[0] * st + U[0] * sx + V[0] * sy; H.y = A[1] + X[1] * st + U[1] * sx + V[1] * sy; H.z = A[2] + X[2] * st + U[2] * sx + V[2] * sy;
  H.nx = X[0] * nt + U[0] * nx + V[0] * ny; H.ny = X[1] * nt + U[1] * nx + V[1] * ny; H.nz = X[2] * nt + U[2] * nx + V[2] * ny;
  return H;
}

/** Named places on the surface, in bone space. */
function marks(fig, parts, jt) {
  const out = {}, by = Object.fromEntries(parts.map(p => [p.name, p])), h = fig.height / 1.8;
  // where a ray from inside the hull, at share t of its length, leaves it along (dx, dy, dz)
  const put = (name, part, t, dx, dy, dz) => {
    const p = by[part]; if (!p) return;
    const s = Math.min(p.slices - 1, Math.round(t * (p.slices - 1)));
    const c = [0, 1, 2].map(i => p.a[i] + p.axis[i] * p.length * t + p.u[i] * p.centres[s * 2] + p.v[i] * p.centres[s * 2 + 1]);
    let r = 0.005; while (r < 0.6 && hull(p, c[0] + dx * r, c[1] + dy * r, c[2] + dz * r).d < 0) r += 0.004;
    const q = hull(p, c[0] + dx * r, c[1] + dy * r, c[2] + dz * r);
    const l = Math.hypot(dx, dy, dz), m = [q.nx + dx / l, q.ny + dy / l, q.nz + dz / l], ml = Math.hypot(...m);
    out[name] = { bone: p.bone, part, p: [q.x, q.y, q.z], n: m.map(c => c / ml) };
  };
  // the surface straight out from the axis of a torso hull at height y
  const on = (name, part, x, y, z) => {
    const p = by[part]; if (!p) return; const o = jt(p.bone);
    put(name, part, Math.min(0.98, Math.max(0.02, (y - o.y - p.a[1]) / p.length)), x, 0, z);
  };
  put('chest', 'upperChest', 0.2, 0, 0, 1); put('belly', 'spine', 0.5, 0, 0, 1);
  put('back', 'chest', 0.8, 0, 0, -1); put('lowerBack', 'spine', 0.4, 0, 0, -1);
  put('throat', 'neck', 0.5, 0, 0, 1); put('nape', 'neck', 0.5, 0, 0, -1);
  put('crown', 'head', 0.7, 0, 1, 0); put('backOfHead', 'head', 0.6, 0, 0, -1);
  const F = fig.fit, E = fig.eyesB[0], eye = fig.rest.eyeL;
  const face = (name, f, sx = 1, n = [0, 0, 1]) => { if (f) out[name] = { bone: 'head', part: 'head', p: [sx * (eye.x + (f.x - E.x) * fig.k), eye.y + (f.y - E.y) * fig.k, eye.z + (f.z - E.z) * fig.k], n }; };
  face('mouth', F.mouth); face('chin', F.chin, 1, [0, -0.5, 0.866]); face('nose', F.nose); face('brow', F.brow);
  for (const [s, g] of [['L', 1], ['R', -1]]) {
    face('cheek' + s, F.cheek, g, [g * 0.6, 0, 0.8]); face('ear' + s, F.ear, g, [g, 0, 0]);
    const sh = jt('upperArm' + s), th = jt('thigh' + s);
    const uc = by.upperChest;
    if (uc) { // top of the shoulder, found from above
      const o = jt('upperChest'), x = sh.x * 0.72 - o.x, z = sh.z - o.z; let y = sh.y - o.y - 0.05 * h;
      while (y < 0.5 && hull(uc, x, y, z).d < 0) y += 0.004;
      out['shoulder' + s] = { bone: 'upperChest', part: 'upperChest', p: [x, y, z], n: [g * 0.34, 0.94, 0] };
    }
    on('blade' + s, 'upperChest', g * 0.6, sh.y - 0.1 * h, -0.8);
    on('waist' + s, 'spine', g, jt('spine').y + 0.06 * h, 0);
    on('hip' + s, 'hips', g, th.y + 0.02 * h, 0);
    on('seat' + s, 'hips', g * 0.5, th.y - 0.06 * h, -0.866);
    put('neck' + s, 'neck', 0.5, g, 0, 0);
    put('palm' + s, 'hand' + s, 0.6, 0, -1, 0); put('handBack' + s, 'hand' + s, 0.6, 0, 1, 0);
    if (out['palm' + s]) { out['palm' + s].n = [0, -1, 0]; out['handBack' + s].n = [0, 1, 0]; }
    put('elbow' + s, 'upperArm' + s, 0.97, 0, 0, -1); put('knee' + s, 'thigh' + s, 0.97, 0, 0, 1);
    put('lap' + s, 'thigh' + s, 0.6, 0, 0, 1);
    put('sole' + s, 'foot' + s, 0.5, 0, -1, 0);
  }
  return out;
}

// ---------------------------------------------------------------- posed queries
const pick = (o, x, y, z) => { if (o.isVector3) o.set(x, y, z); else { o[0] = x; o[1] = y; o[2] = z; } return o; };
const gx = p => (p.x !== undefined ? p.x : p[0]), gy = p => (p.y !== undefined ? p.y : p[1]), gz = p => (p.z !== undefined ? p.z : p[2]);

export class BodyShape {
  constructor(fig, data) {
    this.fig = fig; this.parts = data.parts; this.capsules = data.capsules; this.points = data.points;
    this.byName = Object.fromEntries(this.parts.map(p => [p.name, p]));
    // per part: rotation (9) and position (3) of its bone
    this.X = new Float64Array(this.parts.length * 12); this.posed = false; this.custom = false;
  }
  _set(i, qx, qy, qz, qw, x, y, z) {
    const X = this.X, o = i * 12;
    X[o] = 1 - 2 * (qy * qy + qz * qz); X[o + 1] = 2 * (qx * qy - qz * qw); X[o + 2] = 2 * (qx * qz + qy * qw);
    X[o + 3] = 2 * (qx * qy + qz * qw); X[o + 4] = 1 - 2 * (qx * qx + qz * qz); X[o + 5] = 2 * (qy * qz - qx * qw);
    X[o + 6] = 2 * (qx * qz - qy * qw); X[o + 7] = 2 * (qy * qz + qx * qw); X[o + 8] = 1 - 2 * (qx * qx + qy * qy);
    X[o + 9] = x; X[o + 10] = y; X[o + 11] = z;
  }
  /** Read the pose from the figure's bones, in world space. */
  sync() {
    const f = this.fig; f.root.updateWorldMatrix(true, false); f.bones.hips.updateMatrixWorld(true);
    this.parts.forEach((p, i) => { f.bones[p.bone].matrixWorld.decompose(_v, _q, _s); this._set(i, _q.x, _q.y, _q.z, _q.w, _v.x, _v.y, _v.z); });
    this.posed = true; this.custom = false; this.stamp = this.fig.frame; return this;
  }
  /** Use a pose of your own: positions (3 per bone) and rotations (x, y, z, w per bone) in any one space.
   *  index maps bone names to slots. Later queries answer in that space until sync(). */
  pose(index, pos, quat) {
    this.parts.forEach((p, i) => { const b = index[p.bone]; if (b === undefined) return; this._set(i, quat[b * 4], quat[b * 4 + 1], quat[b * 4 + 2], quat[b * 4 + 3], pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]); });
    this.posed = true; this.custom = true; return this;
  }
  /** The same from a poser of anim/poser.js (or its Skel), in the poser's model space. */
  follow(P) { const S = P.fk ? P.fk() : P; return this.pose(SLOTS, S.wp, S.wq); }
  _fresh() { if (!this.custom && (!this.posed || this.stamp !== this.fig.frame)) this.sync(); }
  _list(only) {
    this._fresh();
    if (!only) return this._all ||= this.parts.map((_, i) => i);
    if (typeof only === 'function') return this.parts.map((p, i) => (only(p.name) ? i : -1)).filter(i => i >= 0);
    return [].concat(only).flatMap(n => (n === 'torso' ? [...TORSO] : [n])).map(n => this.parts.indexOf(this.byName[n])).filter(i => i >= 0);
  }
  _near(list, x, y, z, out) {
    const X = this.X; let best = Infinity;
    for (const i of list) {
      const p = this.parts[i], o = i * 12, dx = x - X[o + 9], dy = y - X[o + 10], dz = z - X[o + 11];
      const lx = X[o] * dx + X[o + 3] * dy + X[o + 6] * dz, ly = X[o + 1] * dx + X[o + 4] * dy + X[o + 7] * dz, lz = X[o + 2] * dx + X[o + 5] * dy + X[o + 8] * dz;
      if (best < Infinity) {
        const m = p.length / 2, far = Math.hypot(lx - p.a[0] - p.axis[0] * m, ly - p.a[1] - p.axis[1] * m, lz - p.a[2] - p.axis[2] * m) - m - p.bound;
        if (far > best) continue;
      }
      const q = hull(p, lx, ly, lz);
      if (q.d < best) {
        best = q.d;
        if (out) {
          out.d = q.d; out.part = p.name; out.bone = p.bone;
          pick(out.point, X[o] * q.x + X[o + 1] * q.y + X[o + 2] * q.z + X[o + 9], X[o + 3] * q.x + X[o + 4] * q.y + X[o + 5] * q.z + X[o + 10], X[o + 6] * q.x + X[o + 7] * q.y + X[o + 8] * q.z + X[o + 11]);
          pick(out.normal, X[o] * q.nx + X[o + 1] * q.ny + X[o + 2] * q.nz, X[o + 3] * q.nx + X[o + 4] * q.ny + X[o + 5] * q.nz, X[o + 6] * q.nx + X[o + 7] * q.ny + X[o + 8] * q.nz);
        }
      }
    }
    return best;
  }
  /** Signed distance from p to the surface; negative inside. only: a part name, a list, 'torso' or a predicate. */
  distance(p, only) { return this._near(this._list(only), gx(p), gy(p), gz(p), null); }
  /** Nearest surface point: {d, point, normal, part, bone}. Pass `out` to reuse it. */
  closest(p, only, out) { out ||= { d: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), part: '', bone: '' }; this._near(this._list(only), gx(p), gy(p), gz(p), out); return out; }
  /** First hit along a ray, or null. Result as closest(), with `t` the distance travelled. */
  raycast(from, dir, max = 2, only, out) {
    const list = this._list(only); let dx = gx(dir), dy = gy(dir), dz = gz(dir); const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    const x = gx(from), y = gy(from), z = gz(from); let t = 0;
    for (let i = 0; i < 96 && t <= max; i++) {
      const d = this._near(list, x + dx * t, y + dy * t, z + dz * t, null);
      if (d < 0.002) { out ||= { d: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), part: '', bone: '' }; this._near(list, x + dx * t, y + dy * t, z + dz * t, out); out.t = t; return out; }
      t += Math.max(0.004, d * 0.8);
    }
    return null;
  }
  /** Move p out to at least `r` from the surface. Returns how far it moved. */
  push(p, r = 0, only) {
    const list = this._list(only), o = this._o ||= { d: 0, point: [0, 0, 0], normal: [0, 0, 0] };
    const d = this._near(list, gx(p), gy(p), gz(p), o); if (d >= r) return 0;
    pick(p, o.point[0] + o.normal[0] * r, o.point[1] + o.normal[1] * r, o.point[2] + o.normal[2] * r); return r - d;
  }
  /** A named place on the surface in the current pose. */
  at(name, out) {
    const m = this.points[name]; if (!m) return null; this._fresh();
    out ||= { d: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), part: '', bone: '' };
    const X = this.X, o = this.parts.indexOf(this.byName[m.part]) * 12, [x, y, z] = m.p, [a, b, c] = m.n;
    pick(out.point, X[o] * x + X[o + 1] * y + X[o + 2] * z + X[o + 9], X[o + 3] * x + X[o + 4] * y + X[o + 5] * z + X[o + 10], X[o + 6] * x + X[o + 7] * y + X[o + 8] * z + X[o + 11]);
    pick(out.normal, X[o] * a + X[o + 1] * b + X[o + 2] * c, X[o + 3] * a + X[o + 4] * b + X[o + 5] * c, X[o + 6] * a + X[o + 7] * b + X[o + 8] * c);
    out.d = 0; out.part = m.part; out.bone = m.bone; return out;
  }
  /** The same query in one bone's own frame, with no pose needed. */
  local(part, p, out) {
    const P = this.byName[part]; if (!P) return null; const q = hull(P, gx(p), gy(p), gz(p));
    out ||= { d: 0, point: [0, 0, 0], normal: [0, 0, 0], part, bone: P.bone };
    out.d = q.d; out.part = part; out.bone = P.bone; pick(out.point, q.x, q.y, q.z); pick(out.normal, q.nx, q.ny, q.nz); return out;
  }
}
