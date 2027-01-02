// Temporary blockout.
export function make(n, V, p = {}) {
  const T = V.THREE, s = p.size3 || [1, 1, 1], g = new T.Group(), m = new T.Mesh(new T.BoxGeometry(...s), new T.MeshStandardMaterial({ color: 0xc08040 }));
  m.position.y = s[1] / 2; g.add(m); return g;
}
