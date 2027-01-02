// Glossy liquid globules and stretching strands for goo and mercury.
import * as THREE from '../vendor/three.module.min.js';
import { reflective } from './materials.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);

export class Blobs {
  constructor(ctx, max = 240) {
    this.ctx = ctx; this.max = max; this.layers = {};
    this.geo = ctx.detail >= 2 ? new THREE.SphereGeometry(1, 14, 10) : new THREE.SphereGeometry(1, 8, 6);
  }
  layer(chrome) {
    const key = chrome ? 'c' : 'g'; if (this.layers[key]) return this.layers[key];
    const mat = chrome ? new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.06 })
      : new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04, transparent: true, opacity: 0.7, emissive: 0x1a0308 });
    reflective(this.ctx, mat, chrome ? 1.5 : 1);
    const mesh = new THREE.InstancedMesh(this.geo, mat, this.max); mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3);
    mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.name = 'fx:blobs'; mesh.userData.fx = true; mesh.userData.noAO = true;
    this.ctx.group.add(mesh);
    return (this.layers[key] = { mesh, list: [] });
  }
  burst(p, d, n, o) {
    const L = this.layer(o.chrome), R = this.ctx.rng, pool = this.ctx.liquidAt?.(p), fl = pool ? pool.y : this.ctx.floorAt(p[0], p[1] + 0.1, p[2]);
    for (let i = 0; i < n; i++) {
      if (L.list.length >= this.max) L.list.shift();
      const v = R.cone(d, o.spread ?? 0.5), s = o.speed * R.range(0.4, 1.3);
      L.list.push({ p: [p[0] + R.sym(0.05), p[1] + R.sym(0.05), p[2] + R.sym(0.05)], v: [v[0] * s, v[1] * s + 0.5, v[2] * s], r: o.size * R.range(0.4, 1.5), c: o.color, t: 0, life: R.range(2.5, 4.5), fl, flat: 0, pool: pool?.s });
    }
  }
  // A sagging, thinning thread between two points that finally snaps.
  strand(a, b, o) {
    const n = 14, L = this.layer(o.chrome);
    for (let i = 0; i < n; i++) { if (L.list.length >= this.max) L.list.shift(); L.list.push({ strand: { a: [...a], b: [...b], u: (i + 0.5) / n, n }, p: [...a], v: [0, 0, 0], r: o.size, c: o.color, t: 0, life: o.dur, fl: -Infinity, flat: 0 }); }
  }
  update(dt) {
    for (const k in this.layers) {
      const L = this.layers[k]; if (!L.list.length && !L.mesh.visible) continue;
      L.list = L.list.filter(b => (b.t += dt) < b.life);
      let i = 0;
      for (const b of L.list) {
        const fade = Math.max(0, Math.min(1, (b.life - b.t) / 0.6));
        if (b.strand) {
          const { a, b: e, u, n } = b.strand, w = b.t / b.life, sag = Math.sin(u * Math.PI) * w * w * 0.6;
          const at = uu => [a[0] + (e[0] - a[0]) * uu, a[1] + (e[1] - a[1]) * uu - Math.sin(uu * Math.PI) * w * w * 0.6, a[2] + (e[2] - a[2]) * uu];
          const p0 = at(u - 0.5 / n), p1 = at(u + 0.5 / n); _d.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]); const l = _d.length() || 1e-3; _q.setFromUnitVectors(Z, _d.divideScalar(l));
          const r = b.r * (1 - w * 0.8 * Math.sin(u * Math.PI)) * (w > 0.85 ? (1 - w) / 0.15 : 1);
          _m.compose(_p.set(a[0] + (e[0] - a[0]) * u, a[1] + (e[1] - a[1]) * u - sag, a[2] + (e[2] - a[2]) * u), _q, _s.set(r, r, l * 0.75));
        } else {
          if (!b.flat) {
            b.v[1] -= 9.8 * dt; for (let j = 0; j < 3; j++) b.p[j] += b.v[j] * dt;
            if (b.p[1] <= b.fl + b.r * 0.3) { if (b.pool) { b.life = 0; if (this.ctx.throttle('plop', 0.12)) b.pool.ripple(b.p, { strength: 0.3 }); } b.p[1] = b.fl + b.r * 0.1; b.flat = 0.001; }
          } else b.flat = Math.min(1, b.flat + dt * 8);
          if (b.flat) { _q.identity(); const s = b.r * (1 + b.flat * 0.9) * fade; _m.compose(_p.set(b.p[0], b.p[1], b.p[2]), _q, _s.set(s, b.r * (1 - b.flat * 0.75) * fade, s)); }
          else { _d.set(b.v[0], b.v[1], b.v[2]); const sp = _d.length(); if (sp > 1e-3) _q.setFromUnitVectors(Z, _d.divideScalar(sp)); const st = 1 + Math.min(2.5, sp * 0.35), r = b.r * fade / Math.sqrt(st); _m.compose(_p.set(b.p[0], b.p[1], b.p[2]), _q, _s.set(r, r, b.r * fade * st)); }
        }
        _m.toArray(L.mesh.instanceMatrix.array, i * 16); L.mesh.instanceColor.array.set(b.c, i * 3); i++;
      }
      L.mesh.count = i; L.mesh.visible = i > 0; L.mesh.instanceMatrix.needsUpdate = true; L.mesh.instanceColor.needsUpdate = true;
    }
  }
  clear() { for (const k in this.layers) { const L = this.layers[k]; L.list.length = 0; L.mesh.count = 0; L.mesh.visible = false; } }
}
