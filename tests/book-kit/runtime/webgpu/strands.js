// Strand hair: every fibre is a camera-facing ribbon pulled from a storage buffer in one draw call.
// Fibres thinner than a pixel are widened to one pixel and a matching share of them is drawn each frame.
import * as THREE from '../three.gpu.js';
import { float, int, vec2, vec3, vec4, max, min, sin, mix, storage, instanceIndex, cameraPosition, cameraProjectionMatrix, modelWorldMatrix, modelWorldMatrixInverse, viewportSize, positionGeometry, normalWorldGeometry, select } from '../tsl.js';
import { lit } from './material.js';
import { hairLook } from './fallback/character.js';
import { kitSafeNormalize as nrm, hash2 } from './tsl-kit.js';
import { rng } from '../core/util.js';

const C = n => n.toConst();

// o: { points: Float32Array(count * segments * 3) root to tip, count, segments, width (m), tipWidth,
//      normals: Float32Array per point or per strand, center, ao, color grey root tip streak shine roughness, sway, shadows }
export function createStrands(engine, o = {}) {
  const K = o.segments | 0, total = o.count ?? Math.floor((o.points?.length || 0) / (3 * K));
  if (K < 2 || !total) throw new Error('kit: strands need `points` and `segments` >= 2');
  const F = engine.impl.features, budget = o.max ?? Math.round(60000 * (F.strands || 0.15));
  const count = Math.min(total, Math.max(1, budget)), thin = total / count;
  const data = new Float32Array(count * K * 4 + count * 4), r = rng(o.seed ?? 5), P = o.points;
  // keep a random subset when over budget, widened to hold coverage
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const src = Math.min(total - 1, Math.floor((i + (thin > 1 ? r() : 0)) * thin));
    for (let k = 0; k < K; k++) {
      const a = (src * K + k) * 3, b = (i * K + k) * 4;
      data[b] = P[a]; data[b + 1] = P[a + 1]; data[b + 2] = P[a + 2]; data[b + 3] = o.ao ? o.ao[src * K + k] ?? 1 : 1;
      box.expandByPoint(v.set(P[a], P[a + 1], P[a + 2]));
    }
    const n = (count * K + i) * 4, N = o.normals;
    if (N) { const a = N.length >= total * K * 3 ? src * K * 3 : src * 3; data[n] = N[a]; data[n + 1] = N[a + 1]; data[n + 2] = N[a + 2]; }
    data[n + 3] = r();
  }
  const center = o.center ? new THREE.Vector3().fromArray(o.center.toArray ? o.center.toArray() : o.center) : box.getCenter(new THREE.Vector3());
  if (!o.normals) for (let i = 0; i < count; i++) { v.fromArray(data, i * K * 4).sub(center).normalize().toArray(data, (count * K + i) * 4); }
  const attr = new THREE.StorageBufferAttribute(data, 4), buf = storage(attr, 'vec4', data.length / 4).toReadOnly();

  const g = new THREE.InstancedBufferGeometry(), pos = [], idx = [];
  for (let k = 0; k < K; k++) { pos.push(-1, k, 0, 1, k, 0); if (k < K - 1) { const b = k * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0.577), 3));
  g.setIndex(idx); g.instanceCount = count;
  g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingBox = box;

  const width = (o.width ?? 0.00012) * Math.min(Math.sqrt(thin), 3), tipW = o.tipWidth ?? 0.3, sway = o.sway ?? 0.002;
  const H = hairLook({ color: [0.05, 0.03, 0.02], ...o }), ctr = vec3(center.x, center.y, center.z);
  const mat = lit(engine, { color: [1, 1, 1], roughness: 0.4, side: THREE.DoubleSide }, {
    key: 'strands', model: 'hair', character: true, uniforms: H.U, castShadow: o.shadows !== false,
    vertex(vt, k) {
      const i = C(int(instanceIndex)), seg = C(int(positionGeometry.y)), base = C(i.mul(K));
      const at = j => buf.element(base.add(j));
      const p4 = C(at(seg)), p0 = C(at(int(max(float(seg).sub(1), 0))).xyz), p1 = C(at(int(min(float(seg).add(1), K - 1))).xyz), head = C(buf.element(i.add(count * K)));
      const t = C(float(seg).div(K - 1)), T = C(nrm(p1.sub(p0)));
      let p = p4.xyz;
      if (sway > 0) {
        const ph = C(k.kitTime().mul(1.7).add(head.w.mul(6.28)).add(p.x.mul(40)));
        const wind = modelWorldMatrixInverse.mul(vec4(k.kitWind(), 0)).xyz;
        p = C(p.add(wind.mul(sin(ph).mul(0.5).add(0.7)).add(vec3(sin(ph.mul(1.3)), 0, sin(ph.mul(0.7))).mul(0.3)).mul(t.mul(t).mul(sway))));
      }
      const eye = C(modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz), toEye = C(eye.sub(p)), side = C(nrm(T.cross(toEye)));
      const w = C(mix(float(width), float(width * tipW), t.mul(t)));
      // world size of one pixel here; orthographic shadow cameras have w = 1
      const clipW = C(cameraProjectionMatrix.mul(vec4(0, 0, toEye.length().negate(), 1)).w);
      const px = C(clipW.mul(2).div(max(cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y.abs().mul(viewportSize.y), 1e-6)));
      const drawn = C(max(w, px.mul(vt.shadow ? 1.5 : 1.0)));
      // Coverage is decided per fibre and frame here, so the fragment stage stays free of discard and early depth works.
      const root = C(at(int(0)).xyz), cover = float(width * 0.8).div(max(px, 1e-7)).mul(1.4);
      const keep = vt.shadow ? cover.mul(2).greaterThan(head.w) : k.KIT_TAA ? cover.greaterThan(hash2(vec2(head.w.mul(977), k._G.u.frame.add(1)))) : cover.mul(1.5).greaterThan(head.w);
      vt.position = select(keep, p.add(side.mul(positionGeometry.x.mul(drawn).mul(0.5))), root);
      vt.normal = nrm(mix(head.xyz, nrm(p.sub(ctr)), 0.5));
      if (!vt.shadow) { vt.out.T = modelWorldMatrix.mul(vec4(T, 0)).xyz; vt.out.info = vec4(t, head.w, 0, p4.w); }
    },
    surface(s) {
      const info = C(s.vary.info);
      s.N = s.Ng = C(normalWorldGeometry);
      s.strand = nrm(s.vary.T);
      H.apply(s, info.x, info.y);
      s.occlusion = float(s.occlusion).mul(info.w);
    },
  });
  mat.userData.family = 'hair';
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'strands'; mesh.castShadow = o.shadows !== false; mesh.receiveShadow = true; mesh.userData.kit = { character: true, noGI: true };
  return { object: mesh, material: mat, count, set(n, val) { mat.userData.kit.set(n, val); return this; }, dispose() { mesh.removeFromParent(); g.dispose(); mat.dispose(); attr.dispose?.(); } };
}

// Grows `perGuide` fibres around each guide curve. guides: Float32Array(n * K * 3).
export function growStrands(guides, K, { perGuide = 8, spread = 0.004, clump = 0.6, frizz = 0.0006, lengthJitter = 0.25, seed = 1, normals = null } = {}) {
  const n = Math.floor(guides.length / (3 * K)), out = new Float32Array(n * perGuide * K * 3), r = rng(seed);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3();
  let o = 0;
  for (let i = 0; i < n; i++) {
    const g = j => a.fromArray(guides, (i * K + j) * 3);
    t.subVectors(b.fromArray(guides, (i * K + 1) * 3), g(0)).normalize();
    if (normals) u.fromArray(normals, i * 3); else u.set(0.3, 1, 0.2);
    w.crossVectors(t, u).normalize(); u.crossVectors(w, t).normalize();
    for (let s = 0; s < perGuide; s++) {
      const ang = r() * Math.PI * 2, rad = Math.sqrt(r()) * spread, ox = Math.cos(ang) * rad, oy = Math.sin(ang) * rad * 0.5, len = 1 - r() * lengthJitter, ph = r() * 6.28, fz = frizz * (0.5 + r());
      for (let k = 0; k < K; k++) {
        const f = (k / (K - 1)) * len * (K - 1), j = Math.min(K - 2, Math.floor(f)), q = f - j, along = k / (K - 1);
        g(j).lerp(b.fromArray(guides, (i * K + j + 1) * 3), q);
        const c = 1 - clump * along * along, z = Math.sin(along * 9 + ph) * fz * along;
        a.addScaledVector(w, ox * c + z).addScaledVector(u, oy * c + z * 0.5);
        out[o++] = a.x; out[o++] = a.y; out[o++] = a.z;
      }
    }
  }
  return out;
}
