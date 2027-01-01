// Rigid-skinned rigs: every part is baked in model space and bound to one
// bone, so a whole articulated character costs a single draw call.
import * as THREE from 'three';
import { Kit, toon } from './kit.js';

export class RigDef {
  constructor() { this.bones = []; this.kit = new Kit(); this.idx = []; }
  // pivot in model space
  bone(name, parent, x, y, z) {
    this.bones.push({ name, parent: parent === null ? -1 : this.find(parent), x, y, z });
    return this;
  }
  find(n) { const i = this.bones.findIndex(b => b.name === n); if (i < 0) throw new Error(n); return i; }
  // Draw in model space, or relative to the bone pivot with `local`.
  on(name, fn, local = false) {
    const i = this.find(name), b = this.bones[i], from = this.kit.pos.length / 3;
    if (local) this.kit.at(b.x, b.y, b.z);
    fn(this.kit, b);
    if (local) this.kit.end();
    for (let k = from; k < this.kit.pos.length / 3; k++) this.idx.push(i);
    return this;
  }
  done() {
    const g = this.kit.build(), n = this.idx.length;
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { si[i * 4] = this.idx[i]; sw[i * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    this.geo = g; this.kit = null;
    return this;
  }
  make(mat = toon()) { return new Rig(this, mat); }
}

export class Rig {
  constructor(def, mat) {
    this.def = def;
    this.root = new THREE.Group();
    this.b = {};
    const list = def.bones.map(d => { const b = new THREE.Bone(); b.name = d.name; this.b[d.name] = b; return b; });
    def.bones.forEach((d, i) => {
      const p = d.parent < 0 ? { x: 0, y: 0, z: 0 } : def.bones[d.parent];
      list[i].position.set(d.x - p.x, d.y - p.y, d.z - p.z);
      list[i].userData.home = list[i].position.clone();
      if (d.parent >= 0) list[d.parent].add(list[i]);
    });
    this.mesh = new THREE.SkinnedMesh(def.geo, mat);
    this.mesh.add(list[0]);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(list));
    this.mesh.frustumCulled = false;
    this.list = list;
    this.root.add(this.mesh);
  }
  reset() { for (const b of this.list) { b.rotation.set(0, 0, 0); b.position.copy(b.userData.home); b.scale.set(1, 1, 1); } }
}
