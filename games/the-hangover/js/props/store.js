// Loads kit-built glb files and hands out instances with materials bound.
import * as THREE from '../../vendor/three.js';

export class Store {
  constructor(R, mats) { this.R = R; this.mats = mats; this.files = new Map(); this.tex = new Map(); this.epoch = 0; }

  track(p) { this.R.track?.(p); return p; }

  file(path) {
    let e = this.files.get(path);
    if (!e) {
      e = { path, gltf: null, nodes: {}, used: this.epoch };
      e.p = this.track(this.R.assets.gltf(path).then(g => {
        e.gltf = g;
        const unit = g.scene.userData.unit, done = new Set();
        g.scene.traverse(o => { if (o.isMesh) { if (unit && !done.has(o.geometry)) { done.add(o.geometry); expand(o.geometry, unit); } o.userData.group = o.material.name; this.mats.fallback(o.geometry, o.material.name); o.geometry.userData.shared = true; } });
        for (const n of g.scene.children) e.nodes[n.userData.name || n.name] = n;
        return e;
      }).catch(err => { console.warn('props:', path, err.message); e.failed = true; return e; }));
      this.files.set(path, e);
    }
    e.used = this.epoch; return e;
  }

  texture(path, o = {}) {
    let t = this.tex.get(path);
    if (!t) {
      t = { tex: null };
      const max = this.R.q?.detail >= 2 ? 2048 : this.R.q?.detail ? 1024 : 256;
      t.p = this.track((this.R.texture ? this.R.texture(path, { srgb: o.srgb ?? true, repeat: !!o.repeat, flipY: false, max: o.max || max, pin: true }) : this.R.assets.texture(path, { srgb: o.srgb ?? true, flipY: false, repeat: !!o.repeat }))
        .then(x => (t.tex = x)).catch(err => { console.warn('props:', path, err.message); return null; }));
      this.tex.set(path, t);
    }
    return t;
  }

  // Calls fn(entry) now if loaded, otherwise when it arrives.
  when(path, fn) { const e = this.file(path); if (e.gltf) fn(e); else if (!e.failed) e.p.then(r => r.gltf && fn(r)); return e; }

  trim() {
    this.epoch++;
    for (const [k, e] of this.files) {
      if (!e.gltf || e.pin || e.used >= this.epoch - 2) continue;
      e.gltf.scene.traverse(o => o.isMesh && o.geometry.dispose());
      this.files.delete(k); this.R.assets.forget?.(p => p === k);
    }
  }
}

// Positions are stored as 16-bit steps; shaders and bounds want metres.
function expand(g, unit) {
  const f = (a, k) => { const o = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { o[i * 3] = a.getX(i) * k; o[i * 3 + 1] = a.getY(i) * k; o[i * 3 + 2] = a.getZ(i) * k; } return new THREE.BufferAttribute(o, 3); };
  g.setAttribute('position', f(g.attributes.position, unit));
  if (g.morphAttributes.position) g.morphAttributes.position = g.morphAttributes.position.map(a => f(a, unit));
  g.boundingBox = g.boundingSphere = null; g.computeBoundingBox(); g.computeBoundingSphere();
}

// Clones a node tree and binds materials. bind(group, mesh) -> material.
export function instance(src, bind, o = {}) {
  const root = src.clone(true), parts = {};
  root.traverse(n => {
    if (n.isMesh) {
      const g = n.userData.group; n.material = bind(g, n) || n.material;
      n.castShadow = o.shadow !== false && g !== 'glass' && g !== 'decal' && !n.material.transparent; n.receiveShadow = true;
      if (g === 'decal') n.renderOrder = 1;
      if (g === 'glass') n.renderOrder = 3;
    }
    const name = n.userData.name; if (name && n !== root) parts[name] = n;
  });
  return { root, parts };
}
