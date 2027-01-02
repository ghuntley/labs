// The outer surface of a dressed body, for placing hands and keeping bodies apart.
// Measured once per model from its meshes in the bind pose, then carried by the bones.
//
//   f.shape.at(part, out?)            -> { point, normal, part, bone }   a place to touch, in world space
//   f.shape.closest(p, only?, out?)   -> { point, normal, d, part, bone } nearest surface point; d < 0 inside
//   f.shape.distance(p, only?)        -> signed distance
//   f.shape.capsules                  -> [{ part, bone, a, b, r }]        in world space, refreshed when read
//   f.shape.local(part)               -> { bone, point, normal }          in the frame of that bone
// `only` limits a query to some parts: a name, a list, or a group ('torso', 'arms', 'legs', 'head', 'armL', 'armR', 'legL', 'legR').
import * as THREE from '../../gfx/three.js';

export const PARTS = 'shoulderL shoulderR back chest head face cheekL cheekR neck armL armR handL handR waist kneeL kneeR'.split(' ');

// name, bone, the joint it runs to (or null), groups
const SEGS = [
  ['pelvis', 'hips', 'spine', 'torso'], ['belly', 'spine', 'chest', 'torso'], ['ribs', 'chest', 'upperChest', 'torso'], ['shoulders', 'upperChest', 'neck', 'torso'],
  ['neck', 'neck', 'head', 'head'], ['head', 'head', null, 'head'],
];
for (const s of 'LR') SEGS.push(
  ['upperArm' + s, 'upperArm' + s, 'foreArm' + s, `arms arm${s}`], ['foreArm' + s, 'foreArm' + s, 'hand' + s, `arms arm${s}`], ['hand' + s, 'hand' + s, null, `arms arm${s}`],
  ['thigh' + s, 'thigh' + s, 'shin' + s, `legs leg${s}`], ['shin' + s, 'shin' + s, 'foot' + s, `legs leg${s}`], ['foot' + s, 'foot' + s, null, `legs leg${s}`]);
const OWNER = { shoulderL: 'shoulders', shoulderR: 'shoulders', skirtF: 'pelvis', skirtB: 'pelvis', skirtL: 'pelvis', skirtR: 'pelvis' };
for (const s of 'LR') Object.assign(OWNER, { ['thumb' + s]: 'hand' + s, ['fingers' + s]: 'hand' + s, ['fingers2' + s]: 'hand' + s, ['toe' + s]: 'foot' + s });

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const RINGS = 4, SPOKES = 12;

// Points scattered over the triangles of every solid part, each with the bone that mostly carries it.
function cloud(parts) {
  const P = [], B = [];
  for (const p of parts) {
    if (!['body', 'head', 'cloth'].includes(p.kind) || p.loose) continue;
    const A = p.g.attributes, X = A.position.array, J = A.skinIndex.array, W = A.skinWeight.array, I = p.g.index.array;
    const own = i => { let k = 0; for (let q = 1; q < 4; q++) if (W[i * 4 + q] > W[i * 4 + k]) k = q; return J[i * 4 + k]; };
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ux = X[b] - X[a], uy = X[b + 1] - X[a + 1], uz = X[b + 2] - X[a + 2], vx = X[c] - X[a], vy = X[c + 1] - X[a + 1], vz = X[c + 2] - X[a + 2];
      const n = Math.min(6, Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)) / 0.03)));
      const bone = own(I[t]);
      for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
        const s = (i + 0.33) / n, r = (j + 0.33) / n;
        P.push(X[a] + ux * s + vx * r, X[a + 1] + uy * s + vy * r, X[a + 2] + uz * s + vz * r); B.push(bone);
      }
    }
  }
  return { P: Float32Array.from(P), B: Uint8Array.from(B) };
}

const quant = (a, q) => { if (!a.length) return 0; a.sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * q))]; };

export function measure(asset, names) {
  const { P, B } = cloud(asset.parts), J = {}; names.forEach((n, i) => { J[n] = V(...asset.d.joints[i]); });
  const idx = Object.fromEntries(names.map((n, i) => [n, i]));
  const segOf = {}; SEGS.forEach((s, i) => { segOf[s[0]] = i; });
  const map = names.map(n => segOf[OWNER[n] || SEGS.find(s => s[1] === n)?.[0]] ?? 0);
  const eye = V(0, asset.d.eye?.[1] ?? J.head.y + 0.1, asset.d.eye?.[2] ?? J.head.z + 0.085);
  const pts = SEGS.map(() => []);
  for (let i = 0; i < B.length; i++) {
    let s = map[B[i]] ?? 0; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    // the trunk is cut by height, whatever the weights say
    if (s <= 3 || (s >= 6 && SEGS[s][0].startsWith('thigh') && y > J.thighL.y - 0.06)) s = y < J.spine.y ? 0 : y < J.chest.y ? 1 : y < J.upperChest.y ? 2 : 3;
    pts[s].push(x, y, z);
  }
  const segs = SEGS.map(([name, bone, to, groups], i) => {
    const Q = pts[i], sg = name.endsWith('L') ? 1 : -1;
    let a = J[bone].clone(), b = to ? J[to].clone() : null;
    if (name === 'pelvis') a.y = J.thighL.y - 0.06;
    if (name === 'shoulders') b.y -= 0.02;
    if (name === 'head') { a.set(0, eye.y - 0.1, eye.z - 0.08); b = V(0, eye.y + 0.11, eye.z - 0.08); }
    if (name.startsWith('hand')) b = a.clone().add(V(sg * 0.17, 0, 0));
    if (name.startsWith('foot')) { a.y = 0.05; a.z -= 0.05; b = V(a.x, 0.04, J['toe' + name.slice(-1)].z + 0.07); }
    const ax = b.clone().sub(a), len = ax.length(); ax.normalize();
    const u = Math.abs(ax.y) > 0.8 ? V(1, 0, 0) : V(0, 1, 0); u.addScaledVector(ax, -u.dot(ax)).normalize();
    const w = V().crossVectors(ax, u);
    // centre the axis in its flesh
    const rel = [];
    for (let k = 0; k < Q.length; k += 3) {
      const x = Q[k] - a.x, y = Q[k + 1] - a.y, z = Q[k + 2] - a.z;
      rel.push((x * ax.x + y * ax.y + z * ax.z) / len, x * u.x + y * u.y + z * u.z, x * w.x + y * w.y + z * w.z);
    }
    const pick = (c, lo = -0.1, hi = 1.1) => { const o = []; for (let k = 0; k < rel.length; k += 3) if (rel[k] > lo && rel[k] < hi) o.push(rel[k + c]); return o; };
    let cu = 0, cw = 0;
    const U = pick(1), Wd = pick(2);
    if (U.length > 20) { cu = (quant(U, 0.05) + quant(U, 0.95)) / 2; cw = (quant(Wd, 0.05) + quant(Wd, 0.95)) / 2; if (i < 6) cu = 0; }
    const bins = Array.from({ length: RINGS * SPOKES }, () => []);
    for (let k = 0; k < rel.length; k += 3) {
      const t = rel[k]; if (t < -0.05 || t > 1.05) continue;
      const du = rel[k + 1] - cu, dw = rel[k + 2] - cw, r = Math.min(RINGS - 1, Math.max(0, Math.floor(t * RINGS)));
      const s = ((Math.round(Math.atan2(dw, du) / (2 * Math.PI) * SPOKES) % SPOKES) + SPOKES) % SPOKES;
      bins[r * SPOKES + s].push(Math.hypot(du, dw));
    }
    const R = new Float32Array(RINGS * SPOKES); let sum = 0, cnt = 0;
    for (let k = 0; k < R.length; k++) if (bins[k].length >= 2) { R[k] = Math.min(0.4, quant(bins[k], 0.8)); sum += R[k]; cnt++; }
    const mean = cnt ? sum / cnt : 0.05;
    for (let r = 0; r < RINGS; r++) {
      let rs = 0, rc = 0; for (let s = 0; s < SPOKES; s++) if (R[r * SPOKES + s]) { rs += R[r * SPOKES + s]; rc++; }
      for (let s = 0; s < SPOKES; s++) {
        if (R[r * SPOKES + s]) continue;
        let v = 0; for (let d = 1; d < SPOKES && !v; d++) v = R[r * SPOKES + (s + d) % SPOKES] || R[r * SPOKES + (s - d + SPOKES) % SPOKES];
        R[r * SPOKES + s] = rc > 3 ? v : rc ? rs / rc : mean;
      }
    }
    const o = J[bone], a2 = a.clone().addScaledVector(u, cu).addScaledVector(w, cw).sub(o);
    return { name, bone: idx[bone], boneName: bone, groups: groups.split(' '), a: a2, ax, len, u, w, R, mean, capped: !to || name === 'pelvis' || name === 'shoulders' };
  });

  // Where a ray from inside the body leaves it.
  const out = (from, dir, reach = 0.035, most = 0.4, fallback = 0.08) => {
    dir = dir.clone().normalize(); const hits = [];
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i] - from.x, y = P[i + 1] - from.y, z = P[i + 2] - from.z, t = x * dir.x + y * dir.y + z * dir.z;
      if (t < 0 || t > most) continue;
      const e = x * x + y * y + z * z - t * t; if (e < reach * reach) hits.push(t);
    }
    return from.clone().addScaledVector(dir, hits.length ? quant(hits, 0.9) : fallback);
  };
  const anchors = {};
  const put = (part, bone, from, dir, ...o) => { const n = dir.clone().normalize(); anchors[part] = { bone: idx[bone], boneName: bone, point: out(from, n, ...o).sub(J[bone]), normal: n }; };
  const mid = (a, b, t = 0.5) => J[a].clone().lerp(J[b], t);
  const chest = mid('chest', 'upperChest', 0.6), waist = mid('spine', 'chest', 0.3);
  put('chest', 'chest', chest, V(0, 0, 1), 0.04, 0.35, 0.12);
  put('back', 'chest', mid('chest', 'upperChest', 0.8), V(0, 0, -1), 0.04, 0.35, 0.12);
  put('waist', 'spine', waist, V(0, 0, 1), 0.04, 0.4, 0.12);
  put('neck', 'neck', mid('neck', 'head', 0.4), V(0, 0, -1), 0.025, 0.2, 0.06);
  const skull = V(0, eye.y, eye.z - 0.08);
  put('head', 'head', skull, V(0, 1, 0), 0.03, 0.25, 0.11);
  put('face', 'head', V(0, eye.y - 0.03, eye.z - 0.08), V(0, 0, 1), 0.015, 0.2, 0.11);
  for (const [s, g] of [['L', 1], ['R', -1]]) {
    put('cheek' + s, 'head', V(0, eye.y - 0.045, eye.z - 0.06), V(g * 0.7, 0, 0.7), 0.015, 0.2, 0.08);
    put('shoulder' + s, 'shoulder' + s, mid('neck', 'upperArm' + s, 0.75).setY(J['upperArm' + s].y - 0.02), V(g * 0.15, 1, 0), 0.03, 0.2, 0.07);
    put('arm' + s, 'upperArm' + s, mid('upperArm' + s, 'foreArm' + s), V(0, 1, 0), 0.03, 0.2, 0.05);
    put('hand' + s, 'hand' + s, mid('hand' + s, 'fingers' + s, 0.6), V(0, 1, 0), 0.02, 0.08, 0.015);
    put('knee' + s, 'shin' + s, J['shin' + s].clone(), V(0, 0, 1), 0.03, 0.2, 0.06);
  }
  return { segs, anchors };
}

const m4 = new THREE.Matrix4(), inv = new THREE.Matrix4(), q = V(), c = V(), n3 = V(), best = V(), bestN = V(), nm = new THREE.Matrix3();

function radius(S, t, ang) {
  const ft = Math.min(RINGS - 1, Math.max(0, t * RINGS - 0.5)), r0 = Math.floor(ft), r1 = Math.min(RINGS - 1, r0 + 1), kt = ft - r0;
  const fa = ((ang / (2 * Math.PI) * SPOKES) % SPOKES + SPOKES) % SPOKES, s0 = Math.floor(fa) % SPOKES, s1 = (s0 + 1) % SPOKES, ka = fa - Math.floor(fa);
  const R = S.R, A = R[r0 * SPOKES + s0] * (1 - ka) + R[r0 * SPOKES + s1] * ka, B = R[r1 * SPOKES + s0] * (1 - ka) + R[r1 * SPOKES + s1] * ka;
  return A * (1 - kt) + B * kt;
}

const result = out => out || { point: V(), normal: V(), d: 0, part: '', bone: '' };
const wanted = (S, only) => !only || (Array.isArray(only) ? only.some(o => wanted(S, o)) : S.name === only || S.boneName === only || S.groups.includes(only));

export class Shape {
  constructor(f) { this.f = f; this._caps = null; }
  get data() { const a = this.f.asset; return a.shape ||= measure(a, this.f.bones.map(b => b.name)); }
  get parts() { return PARTS; }
  local(part) { const A = this.data.anchors[part]; return A ? { bone: A.boneName, index: A.bone, point: A.point.clone(), normal: A.normal.clone() } : null; }
  at(part, out) {
    const A = this.data.anchors[part]; if (!A) return null;
    const b = this.f.bones[A.bone]; b.updateWorldMatrix(true, false);
    out = result(out); out.point.copy(A.point).applyMatrix4(b.matrixWorld); out.normal.copy(A.normal).applyMatrix3(nm.getNormalMatrix(b.matrixWorld)).normalize();
    out.part = part; out.bone = A.boneName; out.d = 0; return out;
  }
  closest(p, only, out) {
    if (only && !Array.isArray(only) && typeof only !== 'string') { out = only; only = null; }
    this.f.bones[0].updateWorldMatrix(true, true);
    let bd = Infinity, hit = null;
    for (const S of this.data.segs) {
      if (!wanted(S, only)) continue;
      m4.copy(this.f.bones[S.bone].matrixWorld); inv.copy(m4).invert();
      q.set(p.x, p.y, p.z).applyMatrix4(inv).sub(S.a);
      const along = q.dot(S.ax), t = Math.min(1, Math.max(0, along / S.len));
      const du = q.dot(S.u), dw = q.dot(S.w), r = radius(S, t, Math.atan2(dw, du)), rad = Math.hypot(du, dw);
      // beyond either end the surface rounds off
      const over = along < 0 ? -along : Math.max(0, along - S.len), cap = S.capped ? Math.min(r, 0.06) * 0.6 : r * 0.7;
      let d;
      c.copy(S.a).addScaledVector(S.ax, t * S.len);
      if (over > 0) {
        const k = Math.hypot(rad / r, over / cap) || 1e-6, sg = along < 0 ? -1 : 1;
        n3.set(0, 0, 0).addScaledVector(S.u, du).addScaledVector(S.w, dw).addScaledVector(S.ax, sg * over);
        const L = n3.length(); n3.divideScalar(L || 1); d = L - L / k; c.addScaledVector(n3, L / k);
      } else {
        if (rad < 1e-6) n3.copy(S.w); else n3.set(0, 0, 0).addScaledVector(S.u, du / rad).addScaledVector(S.w, dw / rad);
        d = rad - r; c.addScaledVector(n3, r);
      }
      const e = m4.elements, sc = Math.hypot(e[0], e[1], e[2]); d *= sc;
      if (d < bd) { bd = d; hit = S; best.copy(c).applyMatrix4(m4); bestN.copy(n3).applyMatrix3(nm.getNormalMatrix(m4)).normalize(); }
    }
    if (!hit) return null;
    out = result(out); out.point.copy(best); out.normal.copy(bestN); out.d = bd; out.part = hit.name; out.bone = hit.boneName; return out;
  }
  distance(p, only) { const r = this.closest(p, only, this._o ||= result()); return r ? r.d : Infinity; }
  get capsules() {
    const segs = this.data.segs; this._caps ||= segs.map(S => ({ part: S.name, bone: S.boneName, groups: S.groups, a: V(), b: V(), r: 0 }));
    this.f.bones[0].updateWorldMatrix(true, true);
    segs.forEach((S, i) => {
      const C = this._caps[i], M = this.f.bones[S.bone].matrixWorld, e = M.elements, sc = Math.hypot(e[0], e[1], e[2]);
      const inset = S.capped ? Math.min(S.mean * 0.6, S.len * 0.4) : 0;
      C.a.copy(S.a).addScaledVector(S.ax, inset).applyMatrix4(M); C.b.copy(S.a).addScaledVector(S.ax, S.len - inset).applyMatrix4(M); C.r = S.mean * sc;
    });
    return this._caps;
  }
}
