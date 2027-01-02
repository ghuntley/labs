// The old man asleep in a corner of the subway: a slumped pose laid over the animator's, and a blanket
// draped over whatever that pose turns out to be. Driven by actor.data.slump (0..1).
import * as THREE from '../../../vendor/three.module.min.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _a = V3(), _b = V3(), _e = new THREE.Euler();

// Joint targets in the figure's frame: x to his left, y up, z forward.
const POSE = {
  hips: [0, 0.15, -0.05],
  // pitch (negative leans back), yaw, roll for each link of the spine
  spine: { hips: [-0.62, 0.08, -0.06], spine: [0.14, 0.04, -0.04], chest: [0.16, 0.06, -0.05], upperChest: [0.18, 0.08, -0.05], neck: [0.22, 0.12, -0.1], head: [0.12, 0.25, -0.2] },
  // [end target, pole]
  limbs: {
    L: { leg: [[0.24, 0.1, 0.74], [0.5, 0.6, 0.4]], arm: [[0.2, 0.36, 0.2], [0.6, 0.3, -0.1]] },
    R: { leg: [[-0.12, 0.1, 0.46], [-0.15, 1.0, 0.3]], arm: [[0.03, 0.52, -0.02], [-0.5, 0.15, 0.05]] },
  },
};
const CHAIN = { leg: ['thigh', 'shin', 'foot'], arm: ['upperArm', 'foreArm', 'hand'] };
const BONES = [...Object.keys(POSE.spine), 'shoulderL', 'shoulderR', ...['L', 'R'].flatMap(s => [...CHAIN.leg, ...CHAIN.arm].map(b => b + s))];

// Rotation of a bone in the figure's frame.
function frameQ(fig, b, out) { out.identity(); for (let n = b; n && n !== fig.root; n = n.parent) out.premultiply(n.quaternion); return out; }
function frameP(fig, b, out) { b.updateWorldMatrix(true, false); return fig.root.worldToLocal(out.setFromMatrixPosition(b.matrixWorld)); }
// Turn `b` so that its child lies along `dir` (figure frame).
function aim(fig, b, child, dir) {
  _a.copy(child.position).normalize(); frameQ(fig, b, _q); _a.applyQuaternion(_q);
  _q.premultiply(_p.setFromUnitVectors(_a, dir));
  frameQ(fig, b.parent, _p).invert(); b.quaternion.copy(_p.multiply(_q));
}
function reach(fig, [u, l, e], target, pole) {
  const S = frameP(fig, u, V3()), l1 = l.position.length(), l2 = e.position.length();
  const d = V3().subVectors(target, S), len = Math.min(d.length(), (l1 + l2) * 0.995); d.normalize();
  const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const n = V3().subVectors(pole, S); n.addScaledVector(d, -n.dot(d)).normalize();
  const K = S.clone().addScaledVector(d, x).addScaledVector(n, h), E = S.clone().addScaledVector(d, len);
  aim(fig, u, l, _b.subVectors(K, S).normalize()); aim(fig, l, e, _b.subVectors(E, K).normalize());
}

// Solve the slumped pose once for this skeleton.
function solve(fig, rest) {
  const B = fig.bones, keep = BONES.map(n => B[n].quaternion.clone()), hp = B.hips.position.clone(), k = (fig.hipHeight || 0.98) / 0.98;
  fig.root.updateMatrixWorld(true);
  B.hips.position.set(...POSE.hips);
  for (const n of BONES) B[n].quaternion.identity();
  for (const [n, [x, y, z]] of Object.entries(POSE.spine)) B[n].quaternion.setFromEuler(_e.set(x, y, z, 'YXZ'));
  for (const s of ['L', 'R']) for (const part of ['leg', 'arm']) {
    const [t, p] = POSE.limbs[s][part], C = CHAIN[part].map(n => B[n + s]), T = V3(...t).multiplyScalar(k);
    if (rest && s === 'L' && part === 'arm') T.y = rest(T.x, T.z) + 0.04;
    reach(fig, C, T, V3(...p).multiplyScalar(k));
    if (part === 'leg') { // toes up and out
      frameQ(fig, C[1], _p).invert(); _q.setFromEuler(_e.set(-1.0, s === 'L' ? 0.5 : -0.4, 0, 'YXZ')); C[2].quaternion.copy(_p.multiply(_q));
    }
  }
  const out = { q: BONES.map(n => B[n].quaternion.clone()), hips: B.hips.position.clone(), at: {} };
  for (const n of BONES) out.at[n] = frameP(fig, B[n], V3());
  out.at.toeL = frameP(fig, B.toeL, V3()); out.at.toeR = frameP(fig, B.toeR, V3());
  BONES.forEach((n, i) => B[n].quaternion.copy(keep[i])); B.hips.position.copy(hp);
  return out;
}

// A sheet of cloth let fall over capsules [a, b, r]. Particles held apart by distance constraints
// settle under gravity, so the cloth hangs off the knees, bridges gaps and gathers into folds.
function drape(caps, o) {
  const N = o.n || 36, M = o.m || 36, n = N * M, floor = 0.035, thick = 0.015;
  const P = new Float32Array(n * 3), Q = new Float32Array(n * 3), pin = new Uint8Array(n);
  const ca = Math.cos(o.turn || 0), sa = Math.sin(o.turn || 0), sx = o.w / (N - 1), sz = o.l / (M - 1);
  const C = caps.map(([a, b, r]) => { const ex = b.x - a.x, ey = b.y - a.y, ez = b.z - a.z; return [a.x, a.y, a.z, ex, ey, ez, 1 / Math.max(1e-6, ex * ex + ey * ey + ez * ez), r + thick]; });
  const top = (x, z) => {
    let y = floor;
    for (const [ax, ay, az, ex, ey, ez, , r] of C) {
      const l2 = ex * ex + ez * ez, t = l2 > 1e-6 ? Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / l2)) : 0, d2 = (x - ax - ex * t) ** 2 + (z - az - ez * t) ** 2;
      if (d2 < r * r) y = Math.max(y, ay + ey * t + Math.sqrt(r * r - d2));
    }
    return y;
  };
  // start gathered a little, with seeded ripples that grow into folds
  const H = new Float32Array(n);
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const u = i / (N - 1) - 0.5, v = j / (M - 1), id = j * N + i, g = o.gather ?? 0.86, gl = o.gatherL ?? g;
    const lx = u * o.w * g, lz = v * o.l * gl + (o.dip ? o.dip * Math.cos(u * 3.1) * (1 - v) : 0);
    P[id * 3] = o.x + lx * ca + lz * sa; P[id * 3 + 2] = o.z - lx * sa + lz * ca; H[id] = top(P[id * 3], P[id * 3 + 2]);
  }
  for (let it = 0; it < 12; it++) for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const id = j * N + i, sl = sx * 1.2; let m = H[id];
    if (i > 0) m = Math.max(m, H[id - 1] - sl); if (i < N - 1) m = Math.max(m, H[id + 1] - sl);
    if (j > 0) m = Math.max(m, H[id - N] - sl); if (j < M - 1) m = Math.max(m, H[id + N] - sl);
    H[id] = m;
  }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const id = j * N + i, u = i / (N - 1), v = j / (M - 1), sd = o.seed || 0;
    // long diagonal ripples grow into the folds of a blanket pulled over the knees
    const amp = o.fold ?? 1;
    P[id * 3 + 1] = H[id] + 0.04 + amp * (0.045 * Math.sin(u * 26 + v * 10 + sd + 1.5 * Math.sin(v * 5 + sd)) * (0.4 + v) + 0.02 * Math.sin(v * 14 - u * 9 + sd * 2));
    if (o.pin && j === 0 && Math.abs(u - 0.5) < o.pin && (!o.pins || o.pins.some(p => Math.abs(u - 0.5 - p) < 0.6 / N))) { pin[id] = 1; P[id * 3 + 1] = top(P[id * 3], P[id * 3 + 2]) + 0.01; }
  }
  Q.set(P);
  const A = [], B = [], R = [], K = [];
  const link = (a, b, l, k) => { A.push(a); B.push(b); R.push(l); K.push(k); };
  const dg = Math.hypot(sx, sz);
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const id = j * N + i;
    if (i < N - 1) link(id, id + 1, sx, 1); if (j < M - 1) link(id, id + N, sz, 1);
    if (i < N - 1 && j < M - 1) { link(id, id + N + 1, dg, 0.25); link(id + 1, id + N, dg, 0.25); }
    const bend = o.bend ?? 0.1; if (i < N - 2) link(id, id + 2, sx * 2, bend); if (j < M - 2) link(id, id + 2 * N, sz * 2, bend);
  }
  const collide = () => {
    for (let id = 0; id < n; id++) {
      const k = id * 3; let x = P[k], y = P[k + 1], z = P[k + 2], hit = false;
      for (let c = 0; c < C.length; c++) {
        const q = C[c], r = q[7];
        if (y > q[1] + Math.max(0, q[4]) + r) continue;
        const t = Math.min(1, Math.max(0, ((x - q[0]) * q[3] + (y - q[1]) * q[4] + (z - q[2]) * q[5]) * q[6]));
        const cx = q[0] + q[3] * t, cy = q[1] + q[4] * t, cz = q[2] + q[5] * t, dx = x - cx, dy = y - cy, dz = z - cz, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < r * r && d2 > 1e-10) { const s = r / Math.sqrt(d2); x = cx + dx * s; y = cy + Math.max(dy, -r * 0.2) * s; z = cz + dz * s; hit = true; }
      }
      if (y < floor) { y = floor; hit = true; }
      if (hit) { Q[k] += (x - Q[k]) * 0.6; Q[k + 2] += (z - Q[k + 2]) * 0.6; }
      P[k] = x; P[k + 1] = y; P[k + 2] = z;
    }
  };
  for (let step = 0; step < (o.steps || 70); step++) {
    for (let id = 0; id < n; id++) {
      if (pin[id]) continue; const k = id * 3;
      for (let a = 0; a < 3; a++) { const v = (P[k + a] - Q[k + a]) * 0.92; Q[k + a] = P[k + a]; P[k + a] += v; }
      P[k + 1] -= 0.004;
    }
    for (let it = 0; it < 4; it++) {
      for (let c = 0; c < A.length; c++) {
        const a = A[c], b = B[c], i = a * 3, j = b * 3, dx = P[j] - P[i], dy = P[j + 1] - P[i + 1], dz = P[j + 2] - P[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const wa = pin[a] ? 0 : pin[b] ? 1 : 0.5, wb = pin[b] ? 0 : pin[a] ? 1 : 0.5, f = (d - R[c]) / d * K[c];
        P[i] += dx * f * wa; P[i + 1] += dy * f * wa; P[i + 2] += dz * f * wa; P[j] -= dx * f * wb; P[j + 1] -= dy * f * wb; P[j + 2] -= dz * f * wb;
      }
      if (it === 3 || it === 1) collide();
    }
  }
  // refine once so folds read as curves, then shade the creases
  const N2 = N * 2 - 1, M2 = M * 2 - 1, V = new Float32Array(N2 * M2 * 3), UV = new Float32Array(N2 * M2 * 2), col = new Float32Array(N2 * M2 * 3), I = [];
  const at = (i, j, a) => P[(Math.min(M - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))) * 3 + a];
  const cr = (p0, p1, p2, p3) => (9 * (p1 + p2) - p0 - p3) / 16;
  for (let j = 0; j < M2; j++) for (let i = 0; i < N2; i++) {
    const id = j * N2 + i, gi = i >> 1, gj = j >> 1, u = i / (N2 - 1), v = j / (M2 - 1);
    for (let a = 0; a < 3; a++) {
      const row = jj => (i & 1 ? cr(at(gi - 1, jj, a), at(gi, jj, a), at(gi + 1, jj, a), at(gi + 2, jj, a)) : at(gi, jj, a));
      V[id * 3 + a] = j & 1 ? cr(row(gj - 1), row(gj), row(gj + 1), row(gj + 2)) : row(gj);
    }
    // a turned-over hem along the top edge
    if (o.pin) V[id * 3 + 1] += Math.exp(-(((v - 0.03) / 0.02) ** 2)) * 0.015 - (j === 0 ? 0.02 : 0);
    UV[id * 2] = u; UV[id * 2 + 1] = v;
    if (i < N2 - 1 && j < M2 - 1) I.push(id, id + N2, id + 1, id + 1, id + N2, id + N2 + 1);
  }
  if (o.crease) {
    // Long creases fanning out from where the cloth is held up. They only ever push outward.
    const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.BufferAttribute(V, 3)); g0.setIndex(I); g0.computeVertexNormals();
    const Nn = g0.attributes.normal.array, sd = o.seed || 0;
    for (let j = 0; j < M2; j++) for (let i = 0; i < N2; i++) {
      const id = j * N2 + i, u = i / (N2 - 1) * o.w, v = j / (M2 - 1) * o.l;
      let h = 0;
      for (const [cu, cv, n, k] of o.crease) {
        const dx = u - cu * o.w, dy = v - cv * o.l, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        // narrow ridges between broad valleys
        const w = 1 - Math.abs(Math.sin(a * n * 0.5 + sd + 0.6 * Math.sin(d * 3 + a * 2)));
        h += k * w * w * w * Math.min(1, d * 6) * Math.exp(-d * 1.1);
      }
      h *= o.creaseH ?? 0.035;
      for (let a = 0; a < 3; a++) V[id * 3 + a] += Nn[id * 3 + a] * h;
    }
  }
  for (let j = 0; j < M2; j++) for (let i = 0; i < N2; i++) {
    const id = j * N2 + i; let s = 0, c = 0;
    for (const [di, dj] of [[-4, 0], [4, 0], [0, -4], [0, 4], [-3, -3], [3, 3], [-3, 3], [3, -3]]) {
      const a = Math.min(N2 - 1, Math.max(0, i + di)), b = Math.min(M2 - 1, Math.max(0, j + dj)); s += V[(b * N2 + a) * 3 + 1]; c++;
    }
    const y = V[id * 3 + 1], k = Math.min(1.1, Math.max(0.35, 1 - (s / c - y) * 16)) * (0.6 + 0.4 * Math.min(1, (y - floor) * 6));
    col[id * 3] = col[id * 3 + 1] = col[id * 3 + 2] = k;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(V, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(I); g.computeVertexNormals();
  // height of the sheet near a point
  g.userData.at = (x, z) => { let y = 0; for (let i = 0; i < n; i++) if (Math.abs(P[i * 3] - x) < 0.08 && Math.abs(P[i * 3 + 2] - z) < 0.08) y = Math.max(y, P[i * 3 + 1]); return y; };
  return g;
}

export function sleeper(V, root, id = 'oldman', mat = null) {
  mat ||= new THREE.MeshStandardMaterial({ color: 0x56523f, roughness: 1, side: THREE.DoubleSide, vertexColors: true });
  const fine = (V.R?.q?.detail ?? 2) >= 2 && !V.R?.q?.handheld ? 44 : 28;
  const grp = new THREE.Group(); grp.name = 'sleeper'; root.add(grp);
  const on = new THREE.Mesh(new THREE.BufferGeometry(), mat), off = new THREE.Mesh(drape([[V3(-0.3, 0.03, 0.3), V3(0.25, 0.05, 0.5), 0.1], [V3(0, 0.03, 0.6), V3(0.3, 0.03, 0.8), 0.08], [V3(-0.2, 0.03, 0.7), V3(-0.35, 0.03, 0.5), 0.07]], { x: 0, z: 0.05, w: 1.4, l: 1.2, turn: 0.3, n: 28, m: 28, gather: 0.62, seed: 3, steps: 60 }), mat);
  for (const m of [on, off]) { m.castShadow = m.receiveShadow = true; m.visible = false; m.userData.noGI = true; grp.add(m); }
  let fig = null, S = null, w = 0, t = 0; const last = BONES.map(() => new THREE.Quaternion()), src = BONES.map(() => new THREE.Quaternion()), srcH = V3(), lastH = V3(1e9);
  return {
    update(dt, g, F) {
      const a = g.actor(id), f = a && V.figure(a);
      if (F.bed) { grp.position.fromArray(F.bed); grp.rotation.y = F.bed[3]; }
      if (!f?.bones?.upperChest || !F.bed) { on.visible = false; off.visible = !!F.bed; fig = null; return; }
      if (f !== fig) { fig = f; build(solve(f).at); S = solve(f, on.geometry.userData.at); w = a.data.slump || 0; lastH.set(1e9, 0, 0); }
      const want = a.data.slump || 0; w += Math.sign(want - w) * Math.min(Math.abs(want - w), dt * 2.5); t += dt;
      on.visible = w > 0.5 && want > 0; off.visible = !on.visible;
      const B = f.bones;
      // remember what the animator wrote, in case it skipped this frame
      BONES.forEach((n, i) => { if (lastH.x === 1e9 || !B[n].quaternion.equals(last[i])) src[i].copy(B[n].quaternion); });
      if (!B.hips.position.equals(lastH)) srcH.copy(B.hips.position);
      if (w <= 0) { BONES.forEach((n, i) => { B[n].quaternion.copy(src[i]); last[i].copy(src[i]); }); B.hips.position.copy(srcH); lastH.copy(srcH); return; }
      const e = w * w * (3 - 2 * w), br = Math.sin(t * 1.5);
      BONES.forEach((n, i) => {
        _q.copy(S.q[i]);
        if (n === 'chest' || n === 'upperChest') _q.multiply(_p.setFromEuler(_e.set(br * 0.018, 0, 0)));
        if (n === 'head' && a.data.stir) _q.multiply(_p.setFromEuler(_e.set(-0.35 * a.data.stir, -0.3 * a.data.stir, 0.25 * a.data.stir)));
        B[n].quaternion.slerpQuaternions(src[i], _q, e); last[i].copy(B[n].quaternion);
      });
      B.hips.position.lerpVectors(srcH, S.hips, e); lastH.copy(B.hips.position);
      on.scale.y = 1 + br * 0.012;
      f.root.updateMatrixWorld(true); f.update?.(0, { dist: 1 });
    },
    dispose() { on.geometry.dispose(); off.geometry.dispose(); },
  };
  function build(A) {
    const caps = [], c = (p, q, r) => caps.push([A[p] || p, A[q] || q, r]);
    // the trunk as a row of capsules, so the cloth lies on a chest and not on a barrel
    const row = (p, q, w, r) => { for (const s of [-1, 0, 1]) c(A[p].clone().add(V3(s * w, 0, 0)), A[q].clone().add(V3(s * w, 0, 0)), r); };
    row('hips', 'spine', 0.07, 0.15); row('spine', 'chest', 0.06, 0.145); row('chest', 'upperChest', 0.07, 0.14);
    for (const s of ['L', 'R']) {
      c('upperChest', 'upperArm' + s, 0.11);
      c('hips', 'thigh' + s, 0.13); c('thigh' + s, 'shin' + s, 0.11); c('shin' + s, 'shin' + s, 0.11); c('shin' + s, 'foot' + s, 0.1); c('foot' + s, 'toe' + s, 0.1); c('toe' + s, A['toe' + s].clone().add(V3(0, -0.03, 0.06)), 0.08);
    }
    // heavy wool spans the gap between the legs
    for (const t of [0.3, 0.6, 1]) { const a = A.thighL.clone().lerp(A.shinL, t), b = A.thighR.clone().lerp(A.shinR, t); a.y -= 0.04; b.y -= 0.04; c(a, b, 0.08); }
    for (const t of [0.5, 0.9]) { const a = A.shinL.clone().lerp(A.footL, t), b = A.shinR.clone().lerp(A.footR, t); a.y -= 0.05; b.y -= 0.05; c(a, b, 0.07); }
    // and hangs in a skirt from the raised knee out to the floor
    const K = A.shinR, out = (x, z) => V3(K.x + x, 0, K.z + z);
    c(K.clone().add(V3(0, -0.05, 0)), out(-0.3, 0.05), 0.07); c(K.clone().add(V3(0, -0.05, 0)), out(-0.05, 0.5), 0.07); c(K.clone().add(V3(0, -0.06, 0)), out(0.45, 0.45), 0.06);
    c('upperArmR', 'foreArmR', 0.085); c('foreArmR', 'handR', 0.075); c('handR', A.handR.clone().add(V3(0.08, 0, 0.02)), 0.07);
    c('upperArmL', 'foreArmL', 0.08);
    on.geometry.dispose();
    // from the upper chest to past the feet, pulled askew and gathered so it falls in long folds off the raised knee
    on.geometry = drape(caps, { x: 0.04, z: A.neck.z + 0.08, w: 1.9, l: 1.75, turn: 0.14, dip: 0.07, pin: 0.22, pins: [-0.16, -0.08, 0, 0.08, 0.16], gather: 0.72, gatherL: 0.8, fold: 1.6, bend: 0.2, crease: [[0.4, 0.4, 12, 1.3], [0.62, 0.1, 14, 0.7]], creaseH: 0.04, n: fine, m: fine, seed: 1, steps: 90 });
  }
}
