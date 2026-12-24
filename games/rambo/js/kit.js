import * as T from '../vendor/three-0.170.0.module.min.js';

export function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
export function texture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error(`Cannot allocate ${w}×${h} texture canvas`);
  draw(ctx, w, h);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}
export const surface = options => new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, ...options });
export const dull = surface(),
  iron = surface({ roughness: 0.45, metalness: 0.42 });
export const bright = new T.MeshBasicMaterial({ vertexColors: true });
export const vec = (x, y, z) => new T.Vector3(x, y, z);
const up = vec(0, 1, 0),
  box = new T.BoxGeometry(),
  tube = new T.CylinderGeometry(1, 1, 1, 10);
const oval = new T.SphereGeometry(1, 12, 9),
  pebble = new T.IcosahedronGeometry(1, 0);
const v = vec(),
  n = vec(),
  color = new T.Color(),
  normal = new T.Matrix3(),
  matrix = new T.Matrix4();

// Batch geometry at construction, not per frame. A material costs one draw
// per rigid bone or scenery sector regardless of how many parts it contains.
export class Kit {
  batches = new Map();
  add(geo, tint, x, y, z, w, h, d, mat = dull, rotation) {
    let b = this.batches.get(mat);
    if (!b) {
      b = { pos: [], norm: [], uv: [], colors: [], index: [] };
      this.batches.set(mat, b);
    }
    const { position, normal: normals, uv } = geo.attributes;
    const offset = b.pos.length / 3;
    if (Array.isArray(rotation)) rotation = new T.Quaternion().setFromEuler(new T.Euler(...rotation));
    matrix.compose(vec(x, y, z), rotation || new T.Quaternion(), vec(w, h, d));
    normal.getNormalMatrix(matrix);
    color.set(tint);
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(matrix);
      n.fromBufferAttribute(normals, i).applyNormalMatrix(normal);
      b.pos.push(v.x, v.y, v.z);
      b.norm.push(n.x, n.y, n.z);
      b.colors.push(color.r, color.g, color.b);
      if (geo === box && mat.userData.tile) {
        const scale = mat.userData.tile;
        b.uv.push((Math.abs(n.x) > 0.6 ? v.z : v.x) * scale, (Math.abs(n.y) > 0.6 ? v.z : v.y) * scale);
      } else b.uv.push(uv?.getX(i) || 0, uv?.getY(i) || 0);
    }
    for (let i = 0; i < (geo.index?.count ?? position.count); i++) b.index.push(offset + (geo.index?.getX(i) ?? i));
  }
  box(...args) {
    this.add(box, ...args);
  }
  oval(...args) {
    this.add(oval, ...args);
  }
  rock(...args) {
    this.add(pebble, ...args);
  }
  rod(color, start, end, r, mat) {
    const a = vec(...start),
      b = vec(...end),
      axis = b.clone().sub(a);
    this.add(
      tube,
      color,
      ...a.lerp(b, 0.5),
      r,
      axis.length(),
      r,
      mat,
      new T.Quaternion().setFromUnitVectors(up, axis.normalize())
    );
  }
  finish(parent, cast = true) {
    for (const [mat, b] of this.batches) {
      const geo = new T.BufferGeometry();
      for (const [name, data] of [
        ['position', b.pos],
        ['normal', b.norm],
        ['color', b.colors],
        ['uv', b.uv],
      ]) {
        geo.setAttribute(name, new T.Float32BufferAttribute(data, name === 'uv' ? 2 : 3));
      }
      geo.setIndex(b.index);
      const mesh = new T.Mesh(geo, mat);
      mesh.castShadow = cast && !mat.transparent && mat !== bright;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    this.batches.clear();
    return parent;
  }
}

export function randomStream(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
