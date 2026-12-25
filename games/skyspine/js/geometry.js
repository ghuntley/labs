import * as T from '../vendor/three.module.min.js';

export function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
export function texture(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d'), w, h);
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
export const paint = (map = null) => new T.MeshLambertMaterial({ map, vertexColors: true, side: T.DoubleSide });
export function mesh(parent, geometry, material, shadows = false) {
  const m = new T.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = shadows;
  parent.add(m);
  return m;
}

// Static pieces are baked in local space with colour per vertex. An articulated
// rider needs one draw per moving assembly, not one for each spoke or buckle.
const cube = new T.BoxGeometry(), ball = new T.SphereGeometry(0.5, 12, 8), small = new T.SphereGeometry(0.5, 8, 5);
const pipe = new T.CylinderGeometry(1, 1, 1, 10), up = new T.Vector3(0, 1, 0);
const vec = new T.Vector3(), rot = new T.Quaternion(), mat = new T.Matrix4(), normal = new T.Matrix3();
const translation = new T.Vector3(), scale = new T.Vector3();
const tint = new T.Color();
export class Batch {
  constructor(simplify = false) {
    this.simplify = simplify;
    this.xyz = []; this.rgb = []; this.uv = []; this.normals = []; this.idx = [];
  }
  part(geometry, color, x, y, z, w = 1, h = 1, d = 1, angle, u = 1, v = 1) {
    const { position, normal: n, uv } = geometry.attributes;
    const start = this.xyz.length / 3;
    if (!angle) rot.identity();
    else if (angle.isQuaternion) rot.copy(angle);
    else rot.setFromEuler(new T.Euler(...angle));
    mat.compose(translation.set(x, y, z), rot, scale.set(w, h, d));
    normal.getNormalMatrix(mat);
    tint.set(color);
    for (let i = 0; i < position.count; i++) {
      vec.fromBufferAttribute(position, i).applyMatrix4(mat);
      this.xyz.push(vec.x, vec.y, vec.z);
      this.rgb.push(tint.r, tint.g, tint.b);
      vec.fromBufferAttribute(n, i).applyNormalMatrix(normal);
      this.normals.push(vec.x, vec.y, vec.z);
      this.uv.push(uv.getX(i) * u, uv.getY(i) * v);
    }
    if (geometry.index) for (const id of geometry.index.array) this.idx.push(id + start);
    else for (let i = 0; i < position.count; i++) this.idx.push(i + start);
    return this;
  }
  box(...args) { return this.part(cube, ...args); }
  oval(...args) { return this.part(this.simplify ? small : ball, ...args); }
  tube(color, a, b, radius, tip = radius, sides = 10) {
    const [x, y, z] = a, [u, v, w] = b;
    vec.set(u - x, v - y, w - z);
    const length = vec.length();
    rot.setFromUnitVectors(up, vec.normalize());
    const shape = tip === radius && sides === 10 ? pipe : new T.CylinderGeometry(tip / radius, 1, 1, sides);
    return this.part(shape, color, (x + u) / 2, (y + v) / 2, (z + w) / 2, radius, length, radius, rot);
  }
  vertex(p, c, u = 0, v = 0) {
    tint.set(c);
    this.xyz.push(p.x, p.y, p.z);
    this.rgb.push(tint.r, tint.g, tint.b);
    this.uv.push(u, v);
    return this.xyz.length / 3 - 1;
  }
  quad(a, b, c, d) { this.idx.push(a, b, d, b, c, d); }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    if (this.normals.length === this.xyz.length) g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
    else g.computeVertexNormals();
    return g;
  }
  build(parent, material, shadows) { return mesh(parent, this.geometry(), material, shadows); }
}

export function instances(parent, geometry, material, objects, shadows = false) {
  if (!objects.length) return;
  const m = new T.InstancedMesh(geometry, material, objects.length);
  m.castShadow = m.receiveShadow = shadows;
  const o = new T.Object3D();
  objects.forEach(({ p, scale, angle, color }, i) => {
    o.position.copy(p);
    o.rotation.set(...angle);
    o.scale.set(...scale);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    if (color) m.setColorAt(i, tint.set(color));
  });
  parent.add(m);
  return m;
}
