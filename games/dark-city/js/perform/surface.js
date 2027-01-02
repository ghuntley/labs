// The real surfaces of a built set, gathered around one body so that rays against them are cheap.
import * as THREE from '../vendor/three.js';

const box = new THREE.Box3(), M = new THREE.Matrix4(), I4 = new THREE.Matrix4();

function solidLook(m) {
  if (!m) return false;
  if (Array.isArray(m)) return m.some(solidLook);
  if (m.visible === false || m.colorWrite === false || m.blending === THREE.AdditiveBlending || m.blending === THREE.MultiplyBlending) return false;
  if (m.transparent && (m.opacity < 0.5 || m.depthWrite === false)) return false;
  if (m.isShaderMaterial && !m.userData?.solid) return false;
  if (m.wireframe || m.userData?.noContact) return false;
  return true;
}

// Every mesh under `root` a body could rest on.
export class Surfaces {
  constructor(root, skip = []) {
    this.root = root; this.list = []; this.props = []; this.skip = new Set(skip.filter(Boolean));
    this.scan();
  }
  scan() {
    this.list.length = 0; this.props.length = 0;
    this.root.updateMatrixWorld(true);
    const walk = (o, moving) => {
      const u = o.userData;
      if (u.figure || u.noContact || u.cast || this.skip.has(o) || o.name === 'crowd') return;
      moving = moving || !!u.dynamic;
      if (u.seats || u.anchors) this.props.push(o);
      if (o.isMesh && !o.isSkinnedMesh && o.geometry?.attributes?.position && solidLook(o.material) && !u.noBake && !u.decal) {
        const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
        if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox(); this.list.push({ o, moving, b: o.boundingBox.clone().applyMatrix4(o.matrixWorld) }); }
        else if (!g.boundingBox.isEmpty()) this.list.push({ o, moving, b: g.boundingBox.clone().applyMatrix4(o.matrixWorld) });
      }
      for (const c of o.children) walk(c, moving);
    };
    walk(this.root, false);
    return this;
  }
  shown(o) { for (; o && o !== this.root; o = o.parent) if (!o.visible) return false; return !!o; }

  // Triangles inside a world box, in world space.
  patch(cx, cy, cz, rx, ry, rz, only = null) {
    const P = new Patch(cx - rx, cy - ry, cz - rz, cx + rx, cy + ry, cz + rz);
    if (only) { only.updateWorldMatrix(true, true); only.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.geometry?.attributes?.position && solidLook(o.material)) this.take(P, o); }); return P.done(); }
    for (const e of this.list) {
      if (e.moving) { const g = e.o.geometry; e.o.updateWorldMatrix(true, false); e.b.copy(e.o.isInstancedMesh ? e.o.boundingBox : g.boundingBox).applyMatrix4(e.o.matrixWorld); }
      const b = e.b;
      if (b.max.x < P.x0 || b.min.x > P.x1 || b.max.y < P.y0 || b.min.y > P.y1 || b.max.z < P.z0 || b.min.z > P.z1) continue;
      if (!this.shown(e.o)) continue;
      this.take(P, e.o);
    }
    return P.done();
  }
  take(P, o) {
    if (o.isInstancedMesh) {
      for (let i = 0; i < Math.min(o.count, 4000); i++) {
        o.getMatrixAt(i, I4); M.multiplyMatrices(o.matrixWorld, I4);
        box.copy(o.geometry.boundingBox).applyMatrix4(M);
        if (box.max.x < P.x0 || box.min.x > P.x1 || box.max.y < P.y0 || box.min.y > P.y1 || box.max.z < P.z0 || box.min.z > P.z1) continue;
        P.add(o.geometry, M);
      }
    } else P.add(o.geometry, o.matrixWorld);
  }
  // Props with seats or anchors near a point.
  near(x, y, z, r) {
    const out = [];
    for (const o of this.props) {
      const e = o.matrixWorld.elements, d = Math.hypot(e[12] - x, e[14] - z);
      if (d < r + 1.5 && Math.abs(e[13] - y) < 2.5 && this.shown(o)) out.push(o);
    }
    return out;
  }
}

const CELL = 0.25;
export class Patch {
  constructor(x0, y0, z0, x1, y1, z1) { Object.assign(this, { x0, y0, z0, x1, y1, z1 }); this.t = new Float32Array(9 * 512); this.n = 0; this.hit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0 }; }
  add(g, m) {
    const A = g.attributes.position, idx = g.index, e = m.elements;
    const count = idx ? idx.count : A.count, start = g.drawRange?.start || 0, end = Math.min(count, start + (g.drawRange?.count ?? Infinity));
    const I = idx ? idx.array : null;
    const fast = !A.isInterleavedBufferAttribute && !A.normalized && A.itemSize === 3 ? A.array : null;
    const v = this.v ||= new Float32Array(9);
    for (let i = start; i + 2 < end; i += 3) {
      for (let k = 0; k < 3; k++) {
        const j = I ? I[i + k] : i + k, x = fast ? fast[j * 3] : A.getX(j), y = fast ? fast[j * 3 + 1] : A.getY(j), z = fast ? fast[j * 3 + 2] : A.getZ(j);
        v[k * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; v[k * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; v[k * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      }
      if ((v[0] < this.x0 && v[3] < this.x0 && v[6] < this.x0) || (v[0] > this.x1 && v[3] > this.x1 && v[6] > this.x1)) continue;
      if ((v[1] < this.y0 && v[4] < this.y0 && v[7] < this.y0) || (v[1] > this.y1 && v[4] > this.y1 && v[7] > this.y1)) continue;
      if ((v[2] < this.z0 && v[5] < this.z0 && v[8] < this.z0) || (v[2] > this.z1 && v[5] > this.z1 && v[8] > this.z1)) continue;
      if ((this.n + 1) * 9 > this.t.length) { const t = new Float32Array(this.t.length * 2); t.set(this.t); this.t = t; }
      this.t.set(v, this.n++ * 9);
    }
  }
  // Sorts triangles into columns over the ground.
  done() {
    const nx = this.nx = Math.max(1, Math.ceil((this.x1 - this.x0) / CELL)), nz = this.nz = Math.max(1, Math.ceil((this.z1 - this.z0) / CELL));
    const cells = this.cells = Array.from({ length: nx * nz }, () => []), t = this.t;
    for (let i = 0; i < this.n; i++) {
      const o = i * 9;
      const a = this.cx(Math.min(t[o], t[o + 3], t[o + 6])), b = this.cx(Math.max(t[o], t[o + 3], t[o + 6]));
      const c = this.cz(Math.min(t[o + 2], t[o + 5], t[o + 8])), d = this.cz(Math.max(t[o + 2], t[o + 5], t[o + 8]));
      for (let x = a; x <= b; x++) for (let z = c; z <= d; z++) cells[x * nz + z].push(i);
    }
    this.mark = new Uint32Array(this.n); this.stamp = 0;
    return this;
  }
  cx(x) { return Math.min(this.nx - 1, Math.max(0, Math.floor((x - this.x0) / CELL))); }
  cz(z) { return Math.min(this.nz - 1, Math.max(0, Math.floor((z - this.z0) / CELL))); }

  // First surface along a ray, from either side. The normal faces the ray. Returns this.hit or null.
  ray(ox, oy, oz, dx, dy, dz, max) {
    const t = this.t, ex = ox + dx * max, ez = oz + dz * max, st = ++this.stamp;
    let best = max, bi = -1;
    const a = this.cx(Math.min(ox, ex)), b = this.cx(Math.max(ox, ex)), c = this.cz(Math.min(oz, ez)), d = this.cz(Math.max(oz, ez));
    for (let x = a; x <= b; x++) for (let z = c; z <= d; z++) {
      const L = this.cells[x * this.nz + z];
      for (let q = 0; q < L.length; q++) {
        const i = L[q]; if (this.mark[i] === st) continue; this.mark[i] = st;
        const o = i * 9, ax = t[o], ay = t[o + 1], az = t[o + 2];
        const e1x = t[o + 3] - ax, e1y = t[o + 4] - ay, e1z = t[o + 5] - az, e2x = t[o + 6] - ax, e2y = t[o + 7] - ay, e2z = t[o + 8] - az;
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-10 && det < 1e-10) continue;
        const inv = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * px + sy * py + sz * pz) * inv;
        if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) * inv;
        if (v < 0 || u + v > 1) continue;
        const h = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (h >= 0 && h < best) { best = h; bi = i; }
      }
    }
    if (bi < 0) return null;
    const o = bi * 9, H = this.hit;
    const e1x = t[o + 3] - t[o], e1y = t[o + 4] - t[o + 1], e1z = t[o + 5] - t[o + 2], e2x = t[o + 6] - t[o], e2y = t[o + 7] - t[o + 1], e2z = t[o + 8] - t[o + 2];
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; const l = (Math.hypot(nx, ny, nz) || 1) * (nx * dx + ny * dy + nz * dz > 0 ? -1 : 1);
    H.t = best; H.x = ox + dx * best; H.y = oy + dy * best; H.z = oz + dz * best; H.nx = nx / l; H.ny = ny / l; H.nz = nz / l;
    return H;
  }
  // Height of the highest surface under (x, z) between `top` and `bottom`, or null.
  down(x, z, top, bottom) { const h = this.ray(x, top, z, 0, -1, 0, top - bottom); return h ? h.y : null; }
}
