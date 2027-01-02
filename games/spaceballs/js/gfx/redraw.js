// Draws chosen meshes of the scene once more with another material, without moving them out of their parents.
import * as THREE from './three.js';

export class Redraw {
  constructor(r) {
    this.r = r; this.draw = r.renderBufferDirect; this.list = []; this.n = 0;
    this.host = new THREE.Scene(); this.host.matrixWorldAutoUpdate = false;
    const p = this.proxy = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    p.frustumCulled = false; this.host.add(p);
    p.onBeforeRender = (rr, sc, camera) => {
      for (let i = 0; i < this.n; i++) {
        const d = this.list[i], o = d.o, g = d.g, m = d.m;
        if (d.pre) d.pre(d, camera);
        if (o.isSkinnedMesh && o.skeleton && o.skeleton.frame !== r.info.render.frame) { o.skeleton.update(); o.skeleton.frame = r.info.render.frame; }
        o.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld);
        if (m.isShaderMaterial) m.uniformsNeedUpdate = true;
        const rg = g.drawRange, st = rg.start, ct = rg.count;
        if (d.count !== undefined) { rg.start = d.start; rg.count = d.count; }
        try { this.draw.call(r, camera, null, g, m, o, d.grp); } finally { rg.start = st; rg.count = ct; }
        d.o = d.g = d.m = d.grp = d.pre = d.x = null;
      }
      this.n = 0;
    };
  }
  add(o, g, m, grp = null, pre = null, x = null) {
    const d = this.list[this.n] ||= {}; this.n++;
    d.o = o; d.g = g; d.m = m; d.grp = grp; d.pre = pre; d.x = x; d.start = 0; d.count = undefined;
    return d;
  }
  // Queue every visible mesh under root. pick(material, object) returns the material to draw with, or null.
  tree(root, pick) {
    if (!root.visible) return;
    if (root.isMesh && root.geometry && !root.isBatchedMesh) {
      const g = root.geometry, M = root.material;
      if (Array.isArray(M)) { for (const grp of g.groups) { const s = M[grp.materialIndex], m = s && s.visible && pick(s, root); if (m) this.add(root, g, m, grp); } }
      else if (M && M.visible) { const m = pick(M, root); if (m) this.add(root, g, m); }
    }
    for (const c of root.children) this.tree(c, pick);
  }
  render(camera, target, clear = true) {
    const r = this.r, auto = r.autoClear; r.autoClear = false;
    r.setRenderTarget(target); if (clear) r.clear(true, true, false);
    if (this.n) r.render(this.host, camera);
    r.autoClear = auto;
  }
  dispose() { this.proxy.geometry.dispose(); this.proxy.material.dispose(); }
}

// Depth-only stand-ins that keep cut-outs.
export class DepthMats {
  constructor() {
    this.solid = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    this.cut = new Map();
  }
  of(src, o) {
    if (src.transparent && !src.depthWrite || src.isShaderMaterial || src.colorWrite === false || src.blending === THREE.AdditiveBlending) return null;
    if (o.customDepthMaterial) return o.customDepthMaterial;
    if (src.alphaTest > 0 && (src.map || src.alphaMap)) {
      const t = src.alphaMap || src.map; let m = this.cut.get(t);
      if (!m) { m = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, alphaTest: Math.max(0.3, src.alphaTest), ...(src.alphaMap ? { alphaMap: t } : { map: t }) }); this.cut.set(t, m); }
      return m;
    }
    return this.solid;
  }
  clear() { for (const m of this.cut.values()) m.dispose(); this.cut.clear(); }
  dispose() { this.clear(); this.solid.dispose(); }
}
