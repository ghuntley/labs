// Bridge to the renderer's lit materials, so debris and water take the same light as the world.
import * as THREE from '../vendor/three.js';

export class Surfaces {
  constructor(R) {
    this.R = R; this.own = new Set(); this.level = R.q?.level ?? 2;
    this.full = !!(R.geo && R.extend && R.glsl); // the real renderer rather than a stand-in
  }
  get libEdges() { return this.full && this.level > 0 && !!this.R.geo.prepare; }

  // Geometry from a triangle soup. `tint` colours the broken (inner) faces.
  geometry(soup, { dynamic = false, cap = 0, inner = null, edges = false } = {}) {
    const g = new THREE.BufferGeometry(), n = cap || soup.count;
    const mk = (arr, s) => { const b = new THREE.BufferAttribute(cap ? new Float32Array(cap * s) : new Float32Array(arr), s); if (dynamic) b.setUsage(THREE.DynamicDrawUsage); return b; };
    g.setAttribute('position', mk(soup?.p, 3)); g.setAttribute('normal', mk(soup?.n, 3)); g.setAttribute('uv', mk(soup?.uv, 2));
    const c = new Float32Array(n * 3).fill(1);
    if (inner && soup) paint(c, 0, soup, inner);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    if (edges && this.libEdges && soup) {
      try { const p = this.R.geo.prepare(g, { uv: 'keep' }); if (p?.attributes?.position) return p; } catch { /* keep plain */ }
    }
    return g;
  }

  lib(id, o = {}) {
    try {
      const opt = this.full ? { clip: false, seam: false, ...o } : { ...o };
      if (!this.full) { delete opt.wear; delete opt.grime; delete opt.clip; delete opt.seam; }
      const m = this.R.material?.(id, opt); if (m) return m;
    } catch { /* fall back */ }
    const m = new THREE.MeshStandardMaterial({ color: o.color ?? 0x777777, roughness: o.rough ?? 0.8, metalness: o.metal ?? 0 });
    this.own.add(m); return m;
  }
  libId(m) { return typeof m?.userData?.gfx === 'string' ? m.userData.gfx : null; }

  // A variant of a piece's source material fit for loose fragments.
  fragment(m, fallback) {
    if (!m || m.isShaderMaterial || m.userData?.glow || m.isMeshBasicMaterial) return this.lib(fallback);
    const id = this.libId(m);
    if (id) {
      // keep relief on the larger faces at the top tiers, but never clip silhouettes
      const o = { clip: false, seam: false };
      if (this.level < 3) o.pom = false;
      if (m.color && !this.sameColor(id, m)) { // keep the tint of the original
        try { const v = this.R.extend(m, 'fx:frag', () => {}, { cache: true, shadow: false }); if (v) return v; } catch { /* fall through */ }
      }
      return this.lib(id, o);
    }
    return m;
  }
  sameColor(id, m) { try { return this.R.material(id).color.equals(m.color); } catch { return true; } }

  shadows(mesh, on = true) {
    mesh.castShadow = on && this.level >= 2 && (this.R.q?.shadows ?? 1) > 0; mesh.receiveShadow = this.level >= 1;
    mesh.userData.dynamic = true; mesh.userData.noBake = true;
    return mesh;
  }

  // A standard material of our own with extra shader code, keeping the renderer's lighting.
  custom(params, key, patch) {
    let m = new THREE.MeshStandardMaterial(params);
    m.name = 'fx:' + key;
    const fn = sh => { if (!sh.shadowPass) patch(sh, /gRimK/.test(sh.fragmentShader)); };
    if (this.full) {
      try { m = this.R.extend(m, 'fx:' + key, fn, { shadow: false, kind: 'none', rim: 0 }) || m; this.own.add(m); return m; } catch (e) { console.warn('fx: extend failed', e); }
    }
    m.onBeforeCompile = fn; m.customProgramCacheKey = () => 'fx:' + key;
    this.own.add(m);
    return m;
  }
  release(m) { if (this.own.delete(m)) m.dispose(); }
  dispose() { for (const m of this.own) m.dispose(); this.own.clear(); }
}

export function paint(c, start, soup, inner, k = 1) {
  for (let i = 0; i < soup.e.length; i++) {
    const e = soup.e[i], o = (start + i) * 3;
    c[o] = (1 + (inner[0] - 1) * e) * k; c[o + 1] = (1 + (inner[1] - 1) * e) * k; c[o + 2] = (1 + (inner[2] - 1) * e) * k;
  }
}
