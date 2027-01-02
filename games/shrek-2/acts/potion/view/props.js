export function make(id, V, p) {
  const T = V.THREE, [x, y, z] = p.size3 || [0.5, 0.5, 0.5], g = new T.Group(), m = new T.Mesh(new T.BoxGeometry(x, y, z), V.R.material('wood_light', p.data?.color ? { tint: p.data.color } : {}));
  m.position.y = y / 2; g.add(m); return g;
}
