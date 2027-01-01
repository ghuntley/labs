// Immediate-mode instancing: every limb, hat and wheel in the crowd is one
// instance of a handful of shared shapes, so the whole street costs ~10 draws.
import { THREE, roundedBox } from './kit.js';
import { surface } from './light.js';

function lathe(pts, seg = 10) { return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); }

// Shapes are unit sized. Limbs run along y from -0.5 to 0.5 with radius 0.5.
const SHAPES = {
  ball: () => new THREE.SphereGeometry(0.5, 12, 9),
  bead: () => new THREE.SphereGeometry(0.5, 7, 5),
  limb: () => lathe([[0, -0.62], [0.3, -0.58], [0.42, -0.48], [0.5, 0.3], [0.46, 0.48], [0.3, 0.58], [0, 0.61]], 9),
  torso: () => lathe([[0, -0.52], [0.36, -0.5], [0.45, -0.38], [0.44, -0.1], [0.5, 0.22], [0.47, 0.38], [0.3, 0.5], [0, 0.53]], 12),
  box: () => roundedBox(0.12, 3),
  cube: () => new THREE.BoxGeometry(1, 1, 1),
  cyl: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  cone: () => new THREE.CylinderGeometry(0.02, 0.5, 1, 8),
  taper: () => new THREE.CylinderGeometry(0.36, 0.5, 1, 12),
  dome: () => new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
  ring: () => new THREE.TorusGeometry(0.5, 0.045, 5, 20),
  tyre: () => new THREE.TorusGeometry(0.5, 0.11, 6, 18),
};

const _c = new THREE.Color();
const colors = new Map();
export function lin(hex) {
  let c = colors.get(hex);
  if (!c) { _c.set(hex); c = [_c.r, _c.g, _c.b]; colors.set(hex, c); }
  return c;
}

export class Parts {
  constructor(scene, cap = 900, shadows = true) {
    this.mat = surface('part');
    this.b = {};
    for (const [k, make] of Object.entries(SHAPES)) {
      const g = make();
      const ext = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('pext', ext);
      const m = new THREE.InstancedMesh(g, this.mat, cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false; m.castShadow = shadows; m.receiveShadow = shadows; m.count = 0;
      scene.add(m);
      this.b[k] = { m, n: 0, M: m.instanceMatrix.array, C: m.instanceColor.array, E: ext.array, ext };
    }
    this.cap = cap;
    this.stack = Array.from({ length: 12 }, () => new THREE.Matrix4());
    this.d = 0; this.flash = 0; this.glow = 0;
    this.t = new THREE.Matrix4(); this.e = new THREE.Euler(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
  }
  get M() { return this.stack[this.d]; }
  begin() { for (const k in this.b) this.b[k].n = 0; this.d = 0; this.stack[0].identity(); this.flash = 0; this.glow = 0; }
  end() {
    for (const k in this.b) {
      const b = this.b[k], m = b.m; m.count = b.n; m.visible = b.n > 0;
      if (!b.n) continue;
      for (const [a, s] of [[m.instanceMatrix, 16], [m.instanceColor, 3], [b.ext, 2]]) { a.clearUpdateRanges(); a.addUpdateRange(0, b.n * s); a.needsUpdate = true; }
    }
  }
  // Push a child frame: translate then rotate (Y, Z, X order reads well side-on).
  push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    this.q.setFromEuler(this.e.set(rx, ry, rz, 'YZX'));
    this.t.compose(this.v.set(x, y, z), this.q, this.s.set(s, s, s));
    this.stack[this.d + 1].multiplyMatrices(this.stack[this.d], this.t);
    this.d++;
    return this;
  }
  pop() { this.d--; return this; }
  emit(k, c) {
    const b = this.b[k]; if (b.n >= this.cap) return;
    const i = b.n++;
    this.t.premultiply(this.stack[this.d]);
    this.t.toArray(b.M, i * 16);
    const cc = typeof c === 'number' ? lin(c) : c;
    b.C[i * 3] = cc[0]; b.C[i * 3 + 1] = cc[1]; b.C[i * 3 + 2] = cc[2];
    b.E[i * 2] = this.flash; b.E[i * 2 + 1] = this.glow;
  }
  add(k, c, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
    if (rx || ry || rz) { this.q.setFromEuler(this.e.set(rx, ry, rz, 'YZX')); this.t.compose(this.v.set(x, y, z), this.q, this.s.set(sx, sy, sz)); }
    else { this.t.makeScale(sx, sy, sz); this.t.setPosition(x, y, z); }
    this.emit(k, c);
  }
  // Stretch a shape between two points.
  seg(k, c, ax, ay, az, bx, by, bz, w, d = w) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz) || 1e-4;
    this.q.setFromUnitVectors(this.up, this.v.set(dx / L, dy / L, dz / L));
    this.t.compose(this.v.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), this.q, this.s.set(w, L, d));
    this.emit(k, c);
  }
}
