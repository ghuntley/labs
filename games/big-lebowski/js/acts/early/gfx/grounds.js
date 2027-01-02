// Water in the manor grounds: the pool, the fountain's basins and its jets.
import { pool, basin, jets } from './water.js';

export default function (S, g) {
  const X = g.x, made = []; let P;
  const add = o => { made.push(o); return S.add(o); };
  return {
    load() {
      if (X.pool) P = add(pool(S.v, X.pool));
      const F = X.fountain;
      if (F) {
        const [x, z] = F.c; add(basin(S.v, x, F.y, z, F.r));
        for (const [r, y] of F.tiers) add(basin(S.v, x, y, z, r));
        const L = [{ from: [x, F.top, z], vel: [0, 5.5, 0], life: 1.25, n: 260, spread: 0.7 }];
        for (let i = 0; i < 12; i++) {
          const a = i / 12 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
          L.push({ from: [x + c * (F.r - 0.4), F.y, z + s * (F.r - 0.4)], vel: [-c * 1.9, 6.2, -s * 1.9], life: 1.27, n: 110, spread: 0.25 });
        }
        for (const [r, y] of F.tiers) for (let i = 0; i < 16; i++) {
          const a = i / 16 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), drop = y > 3 ? 1.2 : y - F.y;
          L.push({ from: [x + c * r, y + 0.05, z + s * r], vel: [c * 0.7, 0.2, s * 0.7], life: Math.sqrt(drop / 4.9) + 0.02, n: 14, spread: 0.3 });
        }
        add(jets(S.v, L, { size: 0.11 }));
      }
    },
    update() {
      if (!P) return;
      const f = g.vars.ripple; const u = P.material.uniforms.uRip.value;
      if (f) u.set(f[0], f[1], f[2] ?? 1, 0); else u.z = 0;
    },
    dispose() { for (const o of made) S.kit.dispose(o, true); },
  };
}
