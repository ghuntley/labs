import * as T from '../vendor/three-0.170.0.module.min.js';
export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const box = new T.BoxGeometry(),
  sphere = new T.SphereGeometry(1, 14, 10);
export const cylinder = new T.CylinderGeometry(1, 1, 1, 14);
export function group(parent) {
  const g = new T.Group();
  parent.add(g);
  return g;
}
export function mesh(parent, shape, mat, x = 0, y = 0, z = 0, w = 1, h = 1, d = 1) {
  const node = new T.Mesh(shape, mat);
  node.position.set(x, y, z);
  node.scale.set(w, h, d);
  parent.add(node);
  return node;
}
export function canvasTexture(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  paint(ctx, w, h);
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
// Bake rigid parts into one draw per material. World UVs keep the mortar size
// consistent across long walls, narrow pillars and the caps of parapets.
export function batch(parent, materials) {
  const buckets = new Map(),
    m = new T.Matrix4(),
    rot = new T.Quaternion(),
    e = new T.Euler();
  const normal = new T.Matrix3(),
    p = v(),
    n = v(),
    color = new T.Color();
  function add(type, geo, tint, x, y, z, w = 1, h = 1, d = 1, rx = 0, ry = 0, rz = 0) {
    if (!buckets.has(type)) buckets.set(type, { pos: [], norm: [], uv: [], colors: [], indices: [] });
    const { pos, norm, uv, colors, indices } = buckets.get(type);
    const offset = pos.length / 3,
      attrs = geo.attributes,
      tile = materials[type].userData.tile;
    color.set(tint);
    rot.setFromEuler(e.set(rx, ry, rz, 'YXZ'));
    m.compose(p.set(x, y, z), rot, n.set(w, h, d));
    normal.getNormalMatrix(m);
    for (let i = 0; i < attrs.position.count; i++) {
      p.fromBufferAttribute(attrs.position, i).applyMatrix4(m);
      n.fromBufferAttribute(attrs.normal, i).applyNormalMatrix(normal);
      pos.push(p.x, p.y, p.z);
      norm.push(n.x, n.y, n.z);
      const ao = geo === box && p.y < y - 0.05 ? 0.83 : 1;
      colors.push(color.r * ao, color.g * ao, color.b * ao);
      if (tile) uv.push((Math.abs(n.x) > 0.7 ? p.z : p.x) / tile, (Math.abs(n.y) > 0.7 ? p.z : p.y) / tile);
      else uv.push(attrs.uv?.getX(i) || 0, attrs.uv?.getY(i) || 0);
    }
    if (geo.index) for (const i of geo.index.array) indices.push(i + offset);
    else for (let i = 0; i < attrs.position.count; i++) indices.push(i + offset);
  }
  return {
    add,
    box: (type, ...args) => add(type, box, ...args),
    beam(type, tint, a, b, width, depth = width, geo = box) {
      const mid = a.clone().lerp(b, 0.5),
        dir = b.clone().sub(a);
      const rot = new T.Euler().setFromQuaternion(
        new T.Quaternion().setFromUnitVectors(v(0, 1), dir.clone().normalize()),
        'YXZ'
      );
      add(type, geo, tint, mid.x, mid.y, mid.z, width, dir.length(), depth, rot.x, rot.y, rot.z);
    },
    finish(shadow = true) {
      for (const [type, { pos, norm, uv, colors, indices }] of buckets) {
        const geo = new T.BufferGeometry();
        for (const [name, values] of Object.entries({ position: pos, normal: norm, uv, color: colors }))
          geo.setAttribute(name, new T.Float32BufferAttribute(values, name === 'uv' ? 2 : 3));
        geo.setIndex(indices);
        const obj = mesh(parent, geo, materials[type]);
        obj.castShadow = shadow;
        obj.receiveShadow = true;
      }
      buckets.clear();
    },
  };
}
export function glowTexture(glint = false) {
  return canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [t, a] of [
      [0, 1],
      [0.12, 0.95],
      [0.24, 0.43],
      [0.6, 0.1],
      [1, 0],
    ])
      g.addColorStop(t, `rgba(255,255,255,${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    if (!glint) return;
    ctx.translate(64, 64);
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(0, 63);
      ctx.lineTo(4, 0);
      ctx.fill();
    }
  });
}
