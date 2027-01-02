// The old man asleep in the subway alcove: a slumped pose laid over the animator's, and a blanket
// draped over whatever that pose turns out to be. Driven by actor.data.slump (0..1).
import * as THREE from '../../../vendor/three.module.min.js';
import { canvasTex } from './kit.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _a = V3(), _b = V3(), _e = new THREE.Euler();

// Joint targets in the figure's frame: x to his left, y up, z forward.
const POSE = {
  hips: [0, 0.15, -0.05],
  // pitch (negative leans back), yaw, roll for each link of the spine
  spine: { hips: [-0.8, 0.1, -0.08], spine: [0.12, 0.04, -0.05], chest: [0.16, 0.06, -0.06], upperChest: [0.2, 0.08, -0.06], neck: [0.28, 0.15, -0.12], head: [0.2, 0.3, -0.22] },
  // [end target, pole]
  limbs: {
    L: { leg: [[0.32, 0.1, 0.74], [0.6, 0.5, 0.4]], arm: [[0.24, 0.36, 0.16], [0.7, 0.5, -0.2]] },
    R: { leg: [[-0.2, 0.1, 0.66], [-0.7, 0.6, 0.3]], arm: [[0.04, 0.33, 0.08], [-0.5, 0.15, -0.1]] },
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

function weave() {
  return canvasTex(512, 512, (x, w, h) => {
    let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    x.fillStyle = '#5a4c40'; x.fillRect(0, 0, w, h);
    // worn army wool with two faded bands near each end
    x.fillStyle = 'rgba(30,26,22,.4)'; for (const o of [60, 90, h - 104, h - 74]) x.fillRect(0, o, w, 12);
    x.fillStyle = 'rgba(110,60,44,.35)'; for (const o of [78, h - 86]) x.fillRect(0, o, w, 8);
    for (let i = 0; i < 6000; i++) { x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.08)' : 'rgba(255,240,220,.04)'; x.fillRect(r() * w, r() * h, 3, 1.5); }
    for (let i = 0; i < 26; i++) {
      const cx = r() * w, cy = r() * h, rr = 20 + r() * 90, g = x.createRadialGradient(cx, cy, 0, cx, cy, rr);
      g.addColorStop(0, i % 3 ? 'rgba(20,16,10,.45)' : 'rgba(120,110,90,.25)'); g.addColorStop(1, 'rgba(20,16,10,0)'); x.fillStyle = g; x.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
    }
    x.fillStyle = 'rgba(25,20,15,.5)'; x.fillRect(0, 0, w, 10); x.fillRect(0, h - 10, w, 10); x.fillRect(0, 0, 10, h); x.fillRect(w - 10, 0, 10, h);
  });
}

// A sheet dropped over capsules [a, b, r] and relaxed so it bridges the gaps between them.
function drape(caps, o) {
  const N = o.n || 48, M = o.m || 56, H = new Float32Array(N * M), X = new Float32Array(N * M), Z = new Float32Array(N * M), floor = 0.035;
  const ca = Math.cos(o.turn || 0), sa = Math.sin(o.turn || 0);
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const u = i / (N - 1) - 0.5, v = j / (M - 1), lx = u * o.w * (1 + 0.06 * Math.sin(v * 5 + 1)), lz = v * o.l + (o.dip ? o.dip * Math.cos(u * 3.1) * (1 - v) : 0), id = j * N + i;
    const x = o.x + lx * ca + lz * sa, z = o.z - lx * sa + lz * ca; X[id] = x; Z[id] = z;
    let y = floor;
    for (const [a, b, r] of caps) {
      const ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez, t = l2 > 1e-6 ? Math.min(1, Math.max(0, ((x - a.x) * ex + (z - a.z) * ez) / l2)) : 0;
      const d2 = (x - a.x - ex * t) ** 2 + (z - a.z - ez * t) ** 2;
      if (d2 < r * r) y = Math.max(y, a.y + (b.y - a.y) * t + Math.sqrt(r * r - d2));
    }
    H[id] = y;
  }
  const base = H.slice(), step = o.w / (N - 1);
  // cloth falls away from supports at a limited slope, then smooths out
  for (let it = 0; it < 40; it++) for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const id = j * N + i; let m = H[id];
    const sl = step * (o.slope || 1.1);
    if (i > 0) m = Math.max(m, H[id - 1] - sl); if (i < N - 1) m = Math.max(m, H[id + 1] - sl);
    if (j > 0) m = Math.max(m, H[id - N] - sl); if (j < M - 1) m = Math.max(m, H[id + N] - sl);
    H[id] = m;
  }
  for (let it = 0; it < 14; it++) {
    const C = H.slice();
    for (let j = 1; j < M - 1; j++) for (let i = 1; i < N - 1; i++) { const id = j * N + i; H[id] = Math.max(base[id], (C[id] * 2 + C[id - 1] + C[id + 1] + C[id - N] + C[id + N]) / 6); }
  }
  const P = new Float32Array(N * M * 3), UV = new Float32Array(N * M * 2), I = [];
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const id = j * N + i, u = i / (N - 1), v = j / (M - 1), lift = H[id] - floor;
    // folds radiating down the slopes, and a rolled hem along the top edge
    const ridge = (p => 1 - Math.abs(Math.sin(p)) * 2)(u * 19 + v * 7 + Math.sin(v * 6) * 1.5);
    const fold = (ridge * 0.7 + Math.sin(u * 37 - v * 11 + 1) * 0.3 + Math.sin(v * 15 + u * 8) * 0.5) * 0.02 + 0.012;
    const edge = Math.min(u, 1 - u, 1 - v), rag = (Math.sin(v * 13 + u * 7) * 0.5 + Math.sin(v * 29) * 0.3) * 0.05 * Math.max(0, 1 - edge * 8);
    const hem = Math.exp(-(((v - 0.05) / 0.04) ** 2)) * 0.03 - (j === 0 ? 0.06 : 0);
    P[id * 3] = X[id] + rag * (u < 0.5 ? -1 : 1); P[id * 3 + 1] = Math.max(0.02, H[id] + 0.015 + hem + Math.max(-0.01, fold) * (0.6 + Math.min(1, lift * 4))); P[id * 3 + 2] = Z[id] + rag * 0.5;
    UV[id * 2] = u; UV[id * 2 + 1] = v;
    if (i < N - 1 && j < M - 1) I.push(id, id + N, id + 1, id + 1, id + N, id + N + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
  // height of the sheet near a point
  g.userData.at = (x, z) => { let y = 0; for (let i = 0; i < N * M; i++) if (Math.abs(P[i * 3] - x) < 0.08 && Math.abs(P[i * 3 + 2] - z) < 0.08) y = Math.max(y, P[i * 3 + 1]); return y; };
  return g;
}

export function sleeper(V, root, id = 'oldman') {
  const tex = weave(); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, side: THREE.DoubleSide, bumpMap: tex, bumpScale: 0.5 }); mat.userData.finish = { kind: 'fabric', wear: 0 };
  const grp = new THREE.Group(); grp.name = 'sleeper'; root.add(grp);
  const on = new THREE.Mesh(new THREE.BufferGeometry(), mat), off = new THREE.Mesh(drape([[V3(-0.3, 0.05, 0.3), V3(0.25, 0.08, 0.5), 0.16], [V3(0, 0.05, 0.6), V3(0.3, 0.04, 0.8), 0.12], [V3(-0.2, 0.04, 0.7), V3(-0.35, 0.05, 0.5), 0.1]], { x: 0, z: 0.05, w: 1.2, l: 1.0, turn: 0.3, n: 28, m: 28 }), mat);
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
    dispose() { on.geometry.dispose(); off.geometry.dispose(); mat.dispose(); tex.dispose(); },
  };
  function build(A) {
    const caps = [], c = (p, q, r) => caps.push([A[p] || p, A[q] || q, r]);
    c('hips', 'spine', 0.2); c('spine', 'chest', 0.19); c('chest', 'upperChest', 0.18);
    for (const s of ['L', 'R']) {
      c('hips', 'thigh' + s, 0.15); c('thigh' + s, 'shin' + s, 0.15); c('shin' + s, 'shin' + s, 0.15); c('shin' + s, 'foot' + s, 0.11); c('foot' + s, 'toe' + s, 0.11);
      c('toe' + s, A['toe' + s].clone().add(V3(0, 0, 0.06)), 0.1);
    }
    c('upperArmR', 'foreArmR', 0.1); c('foreArmR', 'handR', 0.1); c('handR', A.handR.clone().add(V3(0.1, 0, 0.03)), 0.09);
    on.geometry.dispose();
    // from the chest to past the feet, pulled a little askew
    on.geometry = drape(caps, { x: 0.06, z: A.chest.z - 0.02, w: 1.3, l: 1.25, turn: 0.14, dip: 0.08, slope: 1.5 });
  }
}
