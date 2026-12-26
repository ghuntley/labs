import * as T from '../../skyspine/vendor/three.module.min.js';
export { T };
export const V = (x, y, z) => new T.Vector3(x, y, z);
export const TAU = Math.PI * 2;
export function random(seed) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
}
export function canvasMap(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size; draw(c.getContext('2d'), size);
  const map = new T.CanvasTexture(c);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}
export function group(parent) {
  const g = new T.Group(); parent.add(g); return g;
}
export function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geometry, material); parent.add(m); m.position.set(x, y, z); return m;
}
// Bake rigid parts into one indexed draw per joint, with normals and per-vertex paint.
const cube = new T.BoxGeometry(), sphere = new T.SphereGeometry(1, 16, 12);
const smallSphere = new T.SphereGeometry(1, 8, 6);
const cylinder = new T.CylinderGeometry(1, 1, 1, 12), axis = V(0, 1, 0);
const paint = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x20232d, shininess: 30, side: T.DoubleSide });
export const bright = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
export class Parts {
  constructor(simple = false) {
    this.sphere = simple ? smallSphere : sphere;
    this.pos = []; this.norm = []; this.col = []; this.indices = [];
  }
  add(geo, color, x, y, z, w = 1, h = 1, d = 1, rx = 0, ry = 0, rz = 0) {
    const q = rx.isQuaternion ? rx : new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ'));
    const m = new T.Matrix4().compose(V(x, y, z), q, V(w, h, d)), n = new T.Matrix3().getNormalMatrix(m);
    const c = new T.Color(color), v = V(), base = this.pos.length / 3;
    const { position, normal } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(m).toArray(this.pos, this.pos.length);
      v.fromBufferAttribute(normal, i).applyNormalMatrix(n).toArray(this.norm, this.norm.length);
      this.col.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < (geo.index?.count ?? position.count); i++) this.indices.push(base + (geo.index ? geo.index.getX(i) : i));
    return this;
  }
  box(...args) { return this.add(cube, ...args); }
  ball(...args) { return this.add(this.sphere, ...args); }
  drum(...args) { return this.add(cylinder, ...args); }
  rod(color, a, b, r, shape = cylinder) {
    const dir = b.clone().sub(a), len = dir.length(), center = a.clone().lerp(b, .5);
    return this.add(shape, color, center.x, center.y, center.z, r, len, r, new T.Quaternion().setFromUnitVectors(axis, dir.normalize()));
  }
  hoop(color, x, y, z, radius, tube, rx = 0, start = 0, arc = TAU) {
    return this.add(new T.TorusGeometry(radius, tube, 8, Math.max(4, Math.ceil(64 * arc / TAU)), arc), color, x, y, z, 1, 1, 1, rx, 0, start);
  }
  build(parent, material = paint) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(this.norm, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
    geo.setIndex(this.indices);
    return mesh(parent, geo, material);
  }
}
// Smoothly inflated cloth patches: endpoints are the sewn edges.
export function patch(cols, rows, point) {
  const g = new T.PlaneGeometry(1, 1, cols, rows), p = g.attributes.position;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const v = point(i / cols, j / rows); p.setXYZ(j * (cols + 1) + i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}
