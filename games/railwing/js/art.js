// Reuse the site's vendored Three r170 and solid/vertex batching helpers.
import * as T from '../../hydroplane/vendor/three.module.min.js';
import { mesh } from '../../hydroplane/js/mesh.js';
export { T };
export { group, mesh, bake, box, cyl, beam, panel, patch, surface, rng } from '../../hydroplane/js/mesh.js';
export const TAU = Math.PI * 2;
export function polygon(c, fill, ...points) {
  c.fillStyle = fill;
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath(); c.fill();
}
export function insignia(c, x, y, r, color = '#fff') {
  c.save(); c.translate(x, y); c.scale(r, r);
  c.fillStyle = '#10203b'; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill();
  c.strokeStyle = color; c.lineWidth = .07; c.stroke();
  const star = [];
  for (let i = 0; i < 10; i++) {
    const a = TAU * i / 10, radius = i % 2 ? .37 : .87;
    star.push(Math.sin(a) * radius, -Math.cos(a) * radius);
  }
  polygon(c, color, ...star); c.restore();
}
export function grid(cols, rows, point, flip = false) {
  const pos = [], uv = [], ids = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const [x, y, z, u, v] = point(i, j, i / cols, j / rows);
    pos.push(x, y, z); uv.push(u, v);
    if (!i || !j) continue;
    const d = j * (cols + 1) + i, b = d - cols - 1, a = b - 1;
    if (flip) ids.push(a, d, b, a, d - 1, d);
    else ids.push(a, b, d, a, d, d - 1);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(ids); geo.computeVertexNormals();
  return geo;
}
export const enamel = (color, options = {}) => new T.MeshPhongMaterial({
  color, side: T.DoubleSide, shininess: 48, specular: 0x454959, ...options,
});
export function oval(parent, mat, x, y, z, w, h, l, n = 16) {
  const m = mesh(parent, new T.SphereGeometry(1, n, n * .66 | 0), mat, x, y, z);
  m.scale.set(w, h, l);
  return m;
}
