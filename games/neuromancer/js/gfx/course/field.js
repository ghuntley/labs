// Scenery laid along a course. Each kind of thing is drawn as one instanced batch holding only
// the stretch in view, refilled as the player moves on. A looped field repeats forever.
import * as THREE from '../three.js';

export class Field {
  constructor(bag, group, { far = 1400, back = 150, loop = 0 } = {}) { Object.assign(this, { bag, group, far, back, loop }); this.b = new Map(); this.at = null; this.tris = 0; }
  // far: how far ahead this kind is drawn. extra: floats of per-instance data in aI.
  put(geo, mat, m, c, x, o) {
    const key = geo.id * 100000 + mat.id; let b = this.b.get(key);
    if (!b) this.b.set(key, b = { geo, mat, list: [], extra: x ? x.length : 0, far: o?.far || this.far, o: o || {} });
    let z = m.elements[14]; if (this.loop) z = -(((-z % this.loop) + this.loop) % this.loop);
    const e = Float32Array.from(m.elements); e[14] = z;
    b.list.push({ e, z, c: c ? (c.isColor ? [c.r, c.g, c.b] : c) : [1, 1, 1], x });
    return this;
  }
  build() {
    for (const b of this.b.values()) {
      b.list.sort((p, q) => q.z - p.z); // nearest the start first
      let cap = b.list.length;
      if (this.loop) cap = Math.ceil(cap * (b.far + this.back + 200) / this.loop) + 4;
      else { // the most that can be in view at once
        let j = 0; cap = 1; for (let i = 0; i < b.list.length; i++) { while (b.list[j].z - b.list[i].z > b.far + this.back + 200) j++; cap = Math.max(cap, i - j + 1); }
      }
      let g = b.geo;
      if (b.extra) { g = this.bag.own(new THREE.BufferGeometry()); for (const k in b.geo.attributes) g.setAttribute(k, b.geo.attributes[k]); g.setIndex(b.geo.index); b.aI = new THREE.InstancedBufferAttribute(new Float32Array(cap * b.extra), b.extra); g.setAttribute('aI', b.aI); }
      const im = b.im = this.bag.own(new THREE.InstancedMesh(g, b.mat, cap)); b.cap = cap;
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      im.frustumCulled = false; im.count = 0; if (b.o.order) im.renderOrder = b.o.order; if (b.o.noRefl) im.userData.noRefl = true;
      this.group.add(im);
    }
    return this;
  }
  update(z) {
    if (this.at !== null && Math.abs(z - this.at) < 60) return;
    this.at = z; this.tris = 0;
    for (const b of this.b.values()) {
      const M = b.im.instanceMatrix.array, Cc = b.im.instanceColor.array, X = b.aI?.array, hi = z + this.back + 60, lo = z - b.far - 60; let n = 0;
      const emit = (it, off) => { if (n >= b.cap) return; M.set(it.e, n * 16); M[n * 16 + 14] = it.z + off; Cc[n * 3] = it.c[0]; Cc[n * 3 + 1] = it.c[1]; Cc[n * 3 + 2] = it.c[2]; if (X) for (let i = 0; i < b.extra; i++) X[n * b.extra + i] = it.x[i]; n++; };
      if (this.loop) { const L = this.loop; for (let k = Math.floor(-hi / L); k <= Math.floor(-lo / L); k++) for (const it of b.list) { const zz = it.z - k * L; if (zz <= hi && zz >= lo) emit(it, -k * L); } }
      else for (const it of b.list) { if (it.z > hi) continue; if (it.z < lo) break; emit(it, 0); }
      b.im.count = n; b.im.visible = n > 0;
      if (n) for (const a of [b.im.instanceMatrix, b.im.instanceColor, b.aI]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
      this.tris += n * (b.geo.index ? b.geo.index.count : b.geo.attributes.position.count) / 3;
    }
  }
}
