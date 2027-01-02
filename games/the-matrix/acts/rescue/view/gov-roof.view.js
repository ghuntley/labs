import { load, take, group, haze, Puffs, rng, bareFx } from './kit.js';
import { makeCity, daylight, towers, TOWER } from './city.js';
import { ROOF as F } from '../layout.js';

export const ROOF_SUN = [0.25, 0.62, -0.74];

export async function build({ R, root, q, g, V, variant }) {
  const M = await load(R, 'roof'), r = rng(17);
  for (const n of ['static', 'floor', 'crown']) root.add(M.parts[n]);
  M.parts.crown.traverse(o => { o.castShadow = false; });
  const off = [0, -TOWER.top - 12, -22];
  const city = makeCity(R, { tower: 'full', offset: off, sun: ROOF_SUN, expo: 1.15, fog: 0.0011 });
  // Extra neighbours so every side of the deck has skyline, leaving open sky behind the helipad.
  const extra = [[-75, -40, 34, 30, 45, 'sand'], [-95, 60, 36, 36, 70, 'bands'], [70, -95, 36, 30, 40, 'grid'], [110, 110, 40, 40, 80, 'dark'], [30, 150, 40, 30, 55, 'sand'],
    [-150, 150, 40, 40, 90, 'teal'], [150, -30, 36, 40, 60, 'bands'], [-60, 230, 44, 40, 100, 'grid'], [120, 220, 40, 40, 110, 'spire'], [-190, -20, 40, 40, 70, 'bronze'],
    [200, -200, 44, 40, 90, 'grid'], [-230, -230, 40, 40, 80, 'dark'], [60, 300, 50, 40, 120, 'round'], [260, 60, 40, 40, 100, 'teal']];
  city.userData.inner.add(towers(city, (A, k) => { const s = rng(4); for (const [x, z, w, d, top, style] of extra) k.building({ x, z: z - off[2], w, d, top: top - off[1], style, seed: s() }, q.detail > 1 && Math.hypot(x, z) < 180, s); }));
  root.add(city);
  const S = daylight(R, root, city, { key: 'roof', at: [0, 0, -6], ext: 28, k: 3.2, envK: 0.75 });

  const hinge = group(take(M, 'hutleaf')); hinge.position.x = -0.6;
  const props = { hutdoor: group(hinge) };
  const litter = take(M, 'litter'); litter.visible = false; root.add(litter);

  // smoke rolling out of the hut
  const H = F.hut, dz = H.z - H.sz / 2, calm = variant === 'calm', real = !bareFx(V);
  const n = Math.round(40 * Math.max(0.3, q.particles));
  const drift = haze([H.x - 6, 0.4, dz - 9, H.x + 12, 3.2, dz + 1], n, { color: 0xd8e0d8, k: calm ? 0.08 : 0.3, size: [3, 6], drift: [1.2, 0.1, -0.5] });
  root.add(drift);
  const smoke = new Puffs(120, { drag: 0.6, grav: -0.5 }); root.add(smoke.mesh);
  let acc = 0;
  const puff = (delay = 0) => smoke.add([H.x + (r() - 0.5) * 0.9, 1.2 + r() * 1.1, dz - 0.1], [0.6 + r() * 1.2, 0.6 + r() * 0.8, -1 - r() * 1.2], 4 + r() * 2, 0.8, 4.5, 0xc8d0c8, real ? 0.22 : 0.4, delay);
  if (!calm) for (let i = 0; i < 40; i++) puff(-r() * 4);

  return {
    cache: true, noPlaceholders: true, props,
    resume() { S.apply(); },
    update(dt, rdt, g2) {
      const d = g2.props.get('hutdoor')?.state || 0; hinge.rotation.y = -d * 1.9;
      litter.visible = (g2.props.get('debris')?.state || 0) > 0 || calm;
      if (!calm) { acc += dt * 9 * Math.max(0.4, q.particles); while (acc >= 1) { acc--; puff(); } }
      smoke.update(dt); drift.userData.update(dt); city.userData.update(dt);
    },
    dispose() { S.dispose(); smoke.dispose(); },
  };
}
