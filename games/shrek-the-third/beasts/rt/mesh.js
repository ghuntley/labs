// Turns a packed model into shared GPU geometry and per-figure skeletons.
import * as THREE from '../../vendor/three.module.min.js';
import { surfaceTable } from './material.js';
import { reduceSteps } from '../build/lod.js';

export function toGeometry(m) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3));
  g.setAttribute('aUv', new THREE.BufferAttribute(m.uv, 2));
  g.setAttribute('aCol', new THREE.BufferAttribute(m.color, 4, true));
  g.setAttribute('aSurf', new THREE.BufferAttribute(m.surf, 4, false));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(m.si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(m.sw, 4, true));
  g.setIndex(new THREE.BufferAttribute(m.index, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

export function prepare(m) {
  if (m.geo) return m;
  m.geo = toGeometry(m);
  m.table = surfaceTable(m.mats);
  m.index_ = Object.fromEntries(m.bones.map((b, i) => [b.name, i]));
  m.inverses = m.bones.map(b => new THREE.Matrix4().makeTranslation(-b.p[0], -b.p[1], -b.p[2]));
  return m;
}

export function instantiate(m, material, geo = m.geo) {
  const bones = m.bones.map(b => { const o = new THREE.Bone(); o.name = b.name; return o; });
  m.bones.forEach((b, i) => {
    const o = bones[i];
    if (b.parent >= 0) { const p = m.bones[b.parent].p; o.position.set(b.p[0] - p[0], b.p[1] - p[1], b.p[2] - p[2]); bones[b.parent].add(o); } else o.position.set(b.p[0], b.p[1], b.p[2]);
  });
  const mesh = new THREE.SkinnedMesh(geo, material);
  for (let i = 0; i < bones.length; i++) if (m.bones[i].parent < 0) mesh.add(bones[i]);
  mesh.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(bones, m.inverses);
  mesh.bind(skel, new THREE.Matrix4());
  mesh.castShadow = true; mesh.receiveShadow = true;
  const s = geo.boundingSphere; mesh.boundingSphere = new THREE.Sphere(s.center.clone(), s.radius * 1.6);
  return { mesh, bones, skel };
}

// Reduced index lists over the same vertices. `lodJob` yields between slices of work.
export const LOD_RATIOS = [0.5, 0.2];
export function* lodJob(m) {
  if (m.index.length / 3 < 1500) { m.lods = []; return; }
  const lists = yield* reduceSteps(m, LOD_RATIOS, { min: 600 });
  if (!m.geo) return;
  m.lods = lists.map(idx => { const g = new THREE.BufferGeometry(); for (const k in m.geo.attributes) g.setAttribute(k, m.geo.attributes[k]); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = m.geo.boundingSphere; g.boundingBox = m.geo.boundingBox; return g; });
}
export function buildLods(m) { if (!m.lods) { const j = m.lodJob || lodJob(m); while (!j.next().done); m.lodJob = null; } return m.lods; }

export function release(m) { m.geo?.dispose(); m.lods?.forEach(g => g.dispose()); m.furGeo?.dispose(); m.table?.dispose(); m.geo = null; m.lods = null; m.lodJob = null; m.furGeo = undefined; }
