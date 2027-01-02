// Foam for the bath.
import { bag, rnd, puff } from './common.js';

export default function (S, g) {
  const { THREE, lit } = S.kit, B = bag(S);
  let foam = null, blobs = [];
  return {
    load() {
      const T = g.vars.tub; if (!T) return;
      const n = (S.v.q.mat > 1 ? 160 : 80) / (T.real ? 2 : 1);
      foam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), lit('#f4f0ea', { roughness: 0.35, emissive: new THREE.Color(0.10, 0.08, 0.06) }), n);
      const grp = B.add(new THREE.Group()); grp.position.set(T.x, T.y, T.z); grp.rotation.y = T.ry; grp.add(foam); foam.frustumCulled = false; foam.receiveShadow = true;
      for (let i = 0; i < n; i++) {
        const z = -0.3 + Math.random() * (T.L + 0.4), x = rnd(0.3) * (1 - Math.max(0, Math.abs(z - 0.2) - 0.5)), heap = Math.exp(-((z - 0.25) ** 2) * 5);
        blobs.push({ x, z, y: 0.4 + Math.random() * 0.08 + heap * 0.1, r: 0.06 + Math.random() * 0.09, p: Math.random() * 6 });
      }
      this.M = new THREE.Matrix4(); this.k = 0;
    },
    update(dt) {
      if (!foam) return;
      if (g.vars.hideGang) for (const id of ['uli', 'kiefer', 'franz']) { const f = S.fig(id); if (f) f.root.visible = false; }
      this.k += ((g.vars.foam || 0) - this.k) * Math.min(1, dt * 4); const t = g.time;
      blobs.forEach((b, i) => { const w = Math.sin(t * 9 + b.p) * 0.05 * this.k + Math.sin(t + b.p) * 0.005, r = g.vars.tub.real ? b.r * (0.3 + this.k * 0.7) : b.r; this.M.makeScale(r, r * 0.7, r).setPosition(b.x, b.y + w, b.z); foam.setMatrixAt(i, this.M); });
      foam.instanceMatrix.needsUpdate = true;
      if (this.k > 0.5 && Math.random() < dt * 20) { const T = g.vars.tub; puff(S, [T.x + rnd(0.3), T.y + 0.55, T.z + rnd(0.3)], [rnd(1.5), 1.5 + Math.random(), rnd(1.5)], { c: [1, 1, 1], s: 0.08, s2: 0.05, a: 0.9, g: 6, life: 0.8, drag: 0.2 }); }
    },
    after() { if (g.vars.hideGang) for (const id of ['uli', 'kiefer', 'franz']) { const f = S.fig(id); if (f) f.root.visible = false; } },
    dispose() { B.free(); },
  };
}
