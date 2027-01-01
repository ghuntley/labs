// Rigid-part skeletons. Models face +z; +x is the model's left.
import { Mesh } from './mesh.js';
import { M4 } from './math.js';
import { MAXB } from './gl.js';

export class RigDef {
  constructor() { this.m = new Mesh(); this.bones = []; this.ix = {}; }
  // add a bone pivoting at (x,y,z) relative to its parent; fn(mesh) models around that pivot
  bone(name, parent, x, y, z, fn) {
    const i = this.bones.length;
    if (i >= MAXB) throw new Error('too many bones');
    this.ix[name] = i;
    this.bones.push({ name, parent: parent == null ? -1 : this.ix[parent], x, y, z });
    this.m.extra = i;
    if (fn) fn(this.m);
    return this;
  }
  finish(R) { this.mesh = R.mesh(this.m.data()); this.m = null; return this; }
}

const T = M4.create();
export class Rig {
  constructor(def) {
    this.def = def; this.n = def.bones.length;
    this.out = new Float32Array(MAXB * 16);
    this.mats = Array.from({ length: this.n }, (_, i) => this.out.subarray(i * 16, i * 16 + 16));
    this.pose = new Float32Array(this.n * 7); // rx ry rz ox oy oz s
    this.root = M4.create();
    this.reset();
  }
  reset() { this.pose.fill(0); for (let i = 0; i < this.n; i++) this.pose[i * 7 + 6] = 1; return this; }
  r(name, rx = 0, ry = 0, rz = 0) { const i = this.def.ix[name]; if (i === undefined) return this; const o = i * 7; this.pose[o] = rx; this.pose[o + 1] = ry; this.pose[o + 2] = rz; return this; }
  add(name, rx = 0, ry = 0, rz = 0) { const i = this.def.ix[name]; if (i === undefined) return this; const o = i * 7; this.pose[o] += rx; this.pose[o + 1] += ry; this.pose[o + 2] += rz; return this; }
  t(name, x = 0, y = 0, z = 0) { const i = this.def.ix[name]; if (i === undefined) return this; const o = i * 7; this.pose[o + 3] = x; this.pose[o + 4] = y; this.pose[o + 5] = z; return this; }
  s(name, s) { const i = this.def.ix[name]; if (i !== undefined) this.pose[i * 7 + 6] = s; return this; }
  place(x, y, z, a, s = 1, sy = s) { M4.trs(this.root, x, y, z, Math.PI / 2 - a, 0, 0, s, sy, s); return this; }
  solve() {
    const B = this.def.bones, P = this.pose;
    for (let i = 0; i < this.n; i++) {
      const b = B[i], o = i * 7, s = Math.max(P[o + 6], 0.0001);
      M4.trs(T, b.x + P[o + 3], b.y + P[o + 4], b.z + P[o + 5], P[o + 1], P[o], P[o + 2], s);
      M4.mul(this.mats[i], b.parent < 0 ? this.root : this.mats[b.parent], T);
    }
    return this;
  }
  at(name, x = 0, y = 0, z = 0) { return M4.apply(this.mats[this.def.ix[name] ?? 0], x, y, z); }
}
