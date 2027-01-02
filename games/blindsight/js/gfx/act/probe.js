// Rays against the scenery as drawn, so cameras stay out of walls and hands find real tabletops.
// Acceleration trees are built lazily, per mesh, the first time a ray crosses its bounds.
import * as THREE from '../three.js';
import { MeshBVH } from '../../vendor/bvh.module.min.js';

const ray = new THREE.Ray(), lray = new THREE.Ray(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), M = new THREE.Matrix4(), seg = new THREE.Box3();
const trees = new WeakMap();

function tree(g) {
  let t = trees.get(g);
  if (t === undefined) {
    try {
      // a private copy of positions and indices: building must not reorder what is drawn
      const P = g.attributes.position, n = P.count, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { pos[i * 3] = P.getX(i); pos[i * 3 + 1] = P.getY(i); pos[i * 3 + 2] = P.getZ(i); }
      const c = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const total = g.index ? g.index.count : n, s = g.drawRange.start, cnt = Math.min(g.drawRange.count, total - s);
      const idx = new Uint32Array(cnt - cnt % 3);
      for (let i = 0; i < idx.length; i++) idx[i] = g.index ? g.index.getX(s + i) : s + i;
      c.setIndex(new THREE.BufferAttribute(idx, 1));
      t = idx.length ? new MeshBVH(c) : null;
    } catch { t = null; }
    trees.set(g, t);
  }
  return t;
}

const solid = m => m && m.visible !== false && !m.transparent && !(m.alphaTest > 0) && m.blending !== THREE.AdditiveBlending && m.colorWrite !== false && m.depthWrite !== false && m.side !== THREE.BackSide;

export class Probe {
  constructor(root, L) {
    this.L = L; this.items = [];
    if (!root || L?.space) return;
    root.updateMatrixWorld(true);
    root.traverse(o => {
      if (!o.isMesh || o.isSkinnedMesh || !o.geometry?.attributes?.position) return;
      const mats = [].concat(o.material); if (!mats.some(solid)) return;
      if (mats[0]?.isShaderMaterial && !mats[0].userData?.ship) return;
      const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
      const add = m => {
        const box = g.boundingBox.clone().applyMatrix4(m); box.getSize(tmp);
        if (Math.max(tmp.x, tmp.y, tmp.z) < 0.25 || Math.max(tmp.x, tmp.z) > 400) return;
        this.items.push({ o, g, m: m.clone(), box });
      };
      if (o.isInstancedMesh) { if (o.count > 64) return; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); add(M.premultiply(o.matrixWorld)); } }
      else add(o.matrixWorld);
    });
  }
  // Distance to the first surface along a ray, or `far`.
  cast(from, dir, far = 20) {
    ray.origin.copy(from); ray.direction.copy(dir);
    seg.makeEmpty().expandByPoint(from).expandByPoint(tmp.copy(from).addScaledVector(dir, far));
    let best = far;
    for (const it of this.items) {
      if (!it.box.intersectsBox(seg) || !ray.intersectsBox(it.box)) continue;
      const t = tree(it.g); if (!t) continue;
      it.inv ||= new THREE.Matrix4().copy(it.m).invert();
      lray.copy(ray).applyMatrix4(it.inv);
      const sc = it.sc ||= tmp2.setFromMatrixScale(it.m).x || 1;
      const h = t.raycastFirst(lray, THREE.DoubleSide, 0, best / sc);
      if (h) { const d = tmp2.copy(h.point).applyMatrix4(it.m).distanceTo(from); if (d < best) best = d; }
    }
    return best;
  }
  // Is the line between two points open?
  sees(a, b, slack = 0.15) {
    const d = a.distanceTo(b); if (d < 1e-3) return true;
    _d.subVectors(b, a).divideScalar(d);
    if (this.L?.net) { for (let i = 1; i < 8; i++) { const u = i / 8 * d; if (this.L.net.sdf(a.x + _d.x * u, a.y + _d.y * u, a.z + _d.z * u, false) > -0.1) return false; } return true; }
    return this.cast(a, _d, d) >= d - slack;
  }
  // Height of the surface under a point, or null.
  below(x, y, z, depth = 2) { const d = this.cast(_o.set(x, y, z), _down, depth); return d < depth ? y - d : null; }
  // Is there room around a point?
  roomy(p, r) {
    if (this.L?.net) return this.L.net.sdf(p.x, p.y, p.z, false) < -r - 0.3;
    for (const d of DIRS) if (this.cast(p, d, r) < r) return false;
    return true;
  }
}
const _d = new THREE.Vector3(), _o = new THREE.Vector3(), _down = new THREE.Vector3(0, -1, 0);
const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]].map(a => new THREE.Vector3(...a));
