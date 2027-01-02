import { mapsFor, load, take, group, haze, Puffs, rng, bareFx, rig, disposeTree, beams } from './kit.js';
import { dress } from './dress.js';
import { TUNE } from '../tuning.js';
import { makeCity, daylight, TOWER } from './city.js';
import { ROOF_ENV, ROOF_SUN } from '../looks.js';
import { ROOF as F } from '../layout.js';
import { archDriver } from './arch.js';

// The deck sits 12 m above the tower's crown in city space.
const OFF = [0, -TOWER.top - 12, -22];
// Composed neighbours: [x, z, w, d, top, style, form] in deck space. A teal glass wall closes the
// east side behind the Agent; the north stays open behind the helicopter.
const NEAR = [[95, -4, 40, 56, 80, 'aqua', 'core'], [120, 70, 40, 40, 95, 'teal', 'wedge'], [130, -85, 36, 40, 50, 'dark', 'step'],
  [-85, -30, 34, 34, 40, 'grid', 'deco'], [-95, 55, 36, 36, 75, 'bands', 'step'], [-150, 0, 40, 40, 110, 'white', 'core'],
  [20, 100, 40, 34, 55, 'stone', 'deco'], [-40, 130, 40, 40, 90, 'teal', 'octagon'], [70, 150, 44, 40, 120, 'dark', 'wedge'],
  [-110, -150, 40, 40, 45, 'grid', 'core'], [120, -190, 40, 40, 60, 'white', 'step'], [-230, -260, 44, 44, 90, 'bronze', 'wedge'], [240, -280, 44, 44, 100, 'teal', 'octagon'],
  [220, 20, 44, 44, 130, 'fins', 'slab'], [-260, 120, 44, 44, 100, 'aqua', 'wedge'], [0, 260, 50, 50, 140, 'round'], [200, 200, 40, 40, 110, 'spire']];
const EXTRA = {
  key: 'roof',
  list: NEAR.map(([x, z, w, d, top, style, form], i) => ({ id: 'r' + i, x, z: z - OFF[2], w, d, top: top - OFF[1], style, form, seed: (i * 0.137) % 1, hero: true })),
  skip: b => {
    const x = b.x, z = b.z + OFF[2];
    if (NEAR.some(n => Math.abs(n[0] - x) < (n[2] + b.w) / 2 + 6 && Math.abs(n[1] - z) < (n[3] + b.d) / 2 + 6)) return true;
    return Math.hypot(x, z) < 70 || (z < -60 && z > -420 && Math.abs(x) < 60 + -z * 0.35 && b.top + OFF[1] > -10);
  },
};

export async function build({ R, root, q, g, V, variant }) {
  const M = await load(R, 'roof'), r = rng(17);
  for (const n of ['static', 'floor', 'crown']) root.add(M.parts[n]);
  M.parts.crown.traverse(o => { o.castShadow = false; });
  root.add(await dress(R, 'gov-roof', g.setDef));
  const city = makeCity(R, { tower: 'full', offset: OFF, env: ROOF_ENV, extra: EXTRA, near: { key: 'roof', paths: [[[0, 0, -OFF[2]]]], maps: await mapsFor(R, 'clad') } });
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
  if (!calm) beams(R, 'gov-roof').set('smoke', 1);

  // Bounce light on Neo while the bullet-time camera circles him, strongest on his shaded side.
  const [bounce] = rig(R, root, [{ pos: [F.duel[0], 2, F.duel[2]], color: '#fff0dc', intensity: TUNE.orbitFillLight, range: 7, radius: 1, only: 'chars', bounce: 0, volumetric: 0, fxShare: 0 }]);
  bounce.set(0);
  const sun = Math.hypot(ROOF_SUN[0], ROOF_SUN[2]), arch = archDriver(V);

  return {
    cache: true, noPlaceholders: true, props,
    resume() { S.apply(); },
    update(dt, rdt, g2) {
      arch(rdt, g2);
      const d = g2.props.get('hutdoor')?.state || 0; hinge.rotation.y = -d * 1.9;
      if (g2.cam.custom?.orbit) {
        const c = g2.cam.pos, l = g2.cam.look, dx = c[0] - l[0], dz = c[2] - l[2], d = Math.hypot(dx, dz) || 1;
        const lit = (dx * ROOF_SUN[0] + dz * ROOF_SUN[2]) / (d * sun);
        bounce.move([l[0] + dx / d * 2.2, l[1] + 0.9, l[2] + dz / d * 2.2]); bounce.set(0.75 - 0.35 * lit);
      } else bounce.set(0);
      litter.visible = (g2.props.get('debris')?.state || 0) > 0 || calm;
      if (!calm) { acc += dt * 9 * Math.max(0.4, q.particles); while (acc >= 1) { acc--; puff(); } }
      smoke.update(dt); drift.userData.update(dt); city.userData.update(dt);
    },
    dispose() { S.dispose(); smoke.dispose(); disposeTree(root); },
  };
}
