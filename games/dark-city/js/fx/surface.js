// Bridge to the renderer's lit materials, so debris and water take the same light as the world.
import * as THREE from '../vendor/three.js';

const KNOWN = new Set(['position', 'normal', 'uv']);

export class Surfaces {
  constructor(R) { this.R = R; this.extra = null; this.own = new Set(); this.level = R.q?.level ?? 2; }

  // Attributes beyond position/normal/uv that the renderer's own geometry carries, with a neutral value each.
  extras() {
    if (this.extra) return this.extra;
    this.extra = [];
    try {
      const m = this.R.box?.(1, 1, 1, 'concrete');
      const g = m?.geometry;
      if (g?.attributes) for (const k in g.attributes) {
        if (KNOWN.has(k)) continue;
        const a = g.attributes[k], n = a.itemSize, v = [];
        // the most common value is the likeliest neutral one; for colours that is white
        const seen = new Map();
        for (let i = 0; i < Math.min(a.count, 400); i++) { const t = []; for (let j = 0; j < n; j++) t.push(+a.getComponent(i, j).toFixed(3)); const s = t.join(); seen.set(s, (seen.get(s) || 0) + 1); }
        const top = [...seen.entries()].sort((p, q) => q[1] - p[1])[0];
        if (top) v.push(...top[0].split(',').map(Number));
        this.extra.push({ name: k, size: n, value: k === 'color' ? Array(n).fill(1) : v });
      }
    } catch { /* plain geometry */ }
    return this.extra;
  }

  geometry(soup, { dynamic = false, cap = 0 } = {}) {
    const g = new THREE.BufferGeometry(), n = cap || soup.count;
    const mk = (arr, s) => { const a = cap ? new Float32Array(cap * s) : new Float32Array(arr); const b = new THREE.BufferAttribute(a, s); if (dynamic) b.setUsage(THREE.DynamicDrawUsage); return b; };
    g.setAttribute('position', mk(soup?.p, 3)); g.setAttribute('normal', mk(soup?.n, 3)); g.setAttribute('uv', mk(soup?.uv, 2));
    this.fill(g, n);
    return g;
  }
  fill(g, n = g.attributes.position.count) {
    for (const e of this.extras()) {
      if (g.attributes[e.name]) continue;
      const a = new Float32Array(n * e.size);
      for (let i = 0; i < n; i++) for (let j = 0; j < e.size; j++) a[i * e.size + j] = e.value[j] ?? 0;
      g.setAttribute(e.name, new THREE.BufferAttribute(a, e.size));
    }
    if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    return g;
  }

  lib(id, o = {}) {
    try { const m = this.R.material?.(id, { pom: false, ...o }); if (m) return m; } catch { /* fall back */ }
    const m = new THREE.MeshStandardMaterial({ color: o.color ?? 0x777777, roughness: o.rough ?? 0.8, metalness: o.metal ?? 0 });
    this.own.add(m); return m;
  }

  // Let the renderer finish a custom standard material (its lights, fog and probes).
  adopt(mesh, { shadow = true } = {}) {
    try { this.R.adopt?.(mesh, { fx: true, shadow }); } catch (e) { console.warn('fx: adopt failed', e); }
    mesh.traverse(o => { if (o.isMesh) { o.castShadow = shadow && this.level >= 2; o.receiveShadow = this.level >= 1; } });
    return mesh;
  }

  // A standard material of our own with extra shader code, keeping the renderer's lighting.
  // `patch(shader)` runs after the renderer's own changes.
  custom(params, key, patch, { physical = false } = {}) {
    let m = physical ? new THREE.MeshPhysicalMaterial(params) : new THREE.MeshStandardMaterial(params);
    const probe = new THREE.Mesh(new THREE.BufferGeometry(), m);
    probe.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, -1], 3));
    probe.geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    probe.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
    try { this.R.adopt?.(probe, { fx: true, shadow: false, custom: true }); } catch { /* keep ours */ }
    if (probe.material?.isMeshStandardMaterial) m = probe.material;
    probe.geometry.dispose();
    return this.patch(m, key, patch);
  }
  patch(m, key, fn) {
    const prev = m.onBeforeCompile, had = m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey;
    const k0 = had ? m.customProgramCacheKey() : prev === THREE.Material.prototype.onBeforeCompile ? '' : prev.toString();
    m.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); fn(sh); };
    m.customProgramCacheKey = () => `${k0}|fx:${key}`;
    m.userData.fx = true;
    this.own.add(m);
    return m;
  }
  release(m) { if (this.own.delete(m)) m.dispose(); }
  dispose() { for (const m of this.own) m.dispose(); this.own.clear(); }
}

// Insert code around an #include, tolerating renderers that already expanded or moved it.
export function after(src, inc, code) { const t = `#include <${inc}>`; return src.includes(t) ? src.replace(t, `${t}\n${code}\n`) : null; }
export function before(src, inc, code) { const t = `#include <${inc}>`; return src.includes(t) ? src.replace(t, `\n${code}\n${t}`) : null; }
