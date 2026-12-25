import * as T from '../vendor/three.module.min.js';
export const V = (x, y, z) => new T.Vector3(x, y, z);
export function random(seed) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
}
export function texture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}
const unit = {
  box: new T.BoxGeometry(), rod: new T.CylinderGeometry(1, 1, 1, 12),
  taper: new T.CylinderGeometry(.72, 1, 1, 12), ball: new T.SphereGeometry(1, 12, 8),
  disk: new T.CylinderGeometry(1, 1, 1, 24), ring: new T.TorusGeometry(1, .16, 6, 20),
  rock: new T.DodecahedronGeometry(1), steel: new T.CylinderGeometry(1, 1, 1, 20),
};
const axis = V(0, 1, 0), tmp = new T.Object3D(), matrix = new T.Matrix4();
const matte = new T.MeshPhongMaterial({ shininess: 16, specular: 0x161922 });
const polished = new T.MeshPhongMaterial({ shininess: 30, specular: 0x565962 });

// Reuse one instance buffer per shape. A local transform can place a whole
// articulated subassembly (a wrist, helmet, etc.) without a tree of meshes.
export class Batch {
  constructor(parent, capacity = 256) {
    this.parent = parent;
    this.capacity = capacity;
    this.meshes = {};
  }
  reset() { for (const m of Object.values(this.meshes)) m.count = 0; }
  add(type, color, pos, w, h, d, rotation, base) {
    let m = this.meshes[type];
    if (!m) {
      m = this.meshes[type] = new T.InstancedMesh(unit[type], type === 'steel' ? polished : matte, this.capacity);
      m.frustumCulled = false;
      m.count = 0;
      this.parent.add(m);
    }
    tmp.position.copy(pos);
    tmp.scale.set(w, h, d);
    if (rotation?.isQuaternion) tmp.quaternion.copy(rotation);
    else tmp.rotation.set(...(rotation ?? [0, 0, 0]));
    tmp.updateMatrix();
    m.setMatrixAt(m.count, base ? matrix.multiplyMatrices(base, tmp.matrix) : tmp.matrix);
    m.setColorAt(m.count++, color.isColor ? color : new T.Color(color));
  }
  link(color, a, b, radius, type = 'rod', base) {
    const v = b.clone().sub(a), length = v.length();
    const q = new T.Quaternion().setFromUnitVectors(axis, v.normalize());
    this.add(type, color, a.clone().lerp(b, .5), radius, length, radius, q, base);
  }
  flush() {
    for (const m of Object.values(this.meshes)) {
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.addUpdateRange(0, m.count * 16);
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) {
        m.instanceColor.clearUpdateRanges();
        m.instanceColor.addUpdateRange(0, m.count * 3);
        m.instanceColor.needsUpdate = true;
      }
    }
  }
}
export function frame(pos, rx = 0, ry = 0, rz = 0) {
  return new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ')).setPosition(pos);
}
