import * as T from '../../skyspine/vendor/three.module.min.js';
export { T };
export const TAU = 2 * Math.PI;
export const vec = (x, y, z) => new T.Vector3(x, y, z);
// The course frame is in metres down the basin. Map it to Three once per
// pad, then reuse the same rigid transform for the venue and all skaters.
const frames = new Map();
export function orientation(p) {
  if (!frames.has(p)) {
    const axis = v => vec(v.x, v.y, -v.s);
    const basis = new T.Matrix4().makeBasis(axis(p.right), axis(p.normal), axis(p.forward).negate());
    frames.set(p, new T.Quaternion().setFromRotationMatrix(basis));
  }
  return frames.get(p);
}
export function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function group(parent) {
  const node = new T.Group();
  parent.add(node);
  return node;
}
export function canvas(w, h, paint) {
  const image = document.createElement('canvas');
  image.width = w;
  image.height = h;
  paint(image.getContext('2d'), w, h);
  const texture = new T.CanvasTexture(image);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
export function mesh(parent, geometry, material, shadow = true) {
  const m = new T.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = shadow;
  parent.add(m);
  return m;
}
const paint = new T.MeshLambertMaterial({ vertexColors: true });
const white = new T.Color();
const axes = [vec(1, 0, 0), vec(0, 1, 0), vec(0, 0, 1)];
// One vertex-coloured draw per rigid assembly. Profiles are elliptical rings
// listed bottom to top: height, radii, optional offsets and dye colour.
export class Batch {
  constructor() {
    this.positions = [];
    this.colors = [];
  }
  tri(a, b, c, color, bColor = color, cColor = color) {
    this.positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (const v of [color, bColor, cColor]) {
      white.set(v);
      this.colors.push(white.r, white.g, white.b);
    }
  }
  quad(a, b, c, d, color) {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }
  box(x, y, z, w, h, d, color, angle = 0) {
    const centre = vec(x, y, z),
      size = [w, h, d];
    const sides = axes.map((a, i) =>
      a
        .clone()
        .multiplyScalar(size[i] / 2)
        .applyAxisAngle(axes[1], angle),
    );
    for (let i = 0; i < 3; i++)
      for (const sign of [-1, 1]) {
        const point = (j, k) =>
          centre
            .clone()
            .addScaledVector(sides[i], sign)
            .addScaledVector(sides[(i + 1) % 3], j * sign)
            .addScaledVector(sides[(i + 2) % 3], k);
        this.quad(point(-1, -1), point(1, -1), point(1, 1), point(-1, 1), color);
      }
  }
  rod(a, b, radius, color, n = 6, end = radius) {
    const base = vec(...a),
      dir = vec(...b).sub(base),
      h = dir.length();
    const q = new T.Quaternion().setFromUnitVectors(axes[1], dir.normalize());
    this.lathe(
      [
        [0, radius],
        [h, end],
      ],
      color,
      n,
      v => v.applyQuaternion(q).add(base),
    );
  }
  ball(x, y, z, w, h, d, color, n = 8, rows = 5) {
    const profile = [];
    for (let i = 0; i <= rows; i++) {
      const a = Math.PI * (i / rows - 0.5);
      profile.push([y + h * Math.sin(a), w * Math.cos(a), d * Math.cos(a), x, z]);
    }
    this.lathe(profile, color, n);
  }
  lathe(profile, color, n = 12, transform = v => v) {
    let prev, last;
    for (const [y, w, d = w, x = 0, z = 0, tint = color] of profile) {
      const ring = Array.from({ length: n }, (_, i) => {
        const a = (TAU * (i + 0.5)) / n;
        return transform(vec(x + w * Math.cos(a), y, z + d * Math.sin(a)));
      });
      if (prev)
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          this.tri(prev[i], ring[i], prev[j], last, tint, last);
          this.tri(ring[i], ring[j], prev[j], tint, tint, last);
        }
      if (!prev || y === profile.at(-1)[0]) {
        for (let i = 2; i < n; i++) this.tri(ring[0], ring[prev ? i : i - 1], ring[prev ? i - 1 : i], tint);
      }
      prev = ring;
      last = tint;
    }
  }
  build(parent, shadow = true, material = paint) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    geometry.computeVertexNormals();
    return mesh(parent, geometry, material, shadow);
  }
}
