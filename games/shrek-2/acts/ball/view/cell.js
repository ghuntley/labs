// Inside the prison tower.
import { setup, done, halos, smooth } from './base.js';
import { wash } from './wash.js';
import { CELL } from '../stages/cell.js';

export async function build(ctx) {
  const S = await setup(ctx, 'cell'), { R, M, rand } = S, C = CELL;
  S.bind('grate', 'grate');
  const ch = [0, 1, 2].map(i => S.part('chain' + i)), heaps = [0, 1, 2].map(i => S.part('heap' + i));
  const holder = S.add(new S.THREE.Group());
  S.bind('chains', holder, (v, d, p, o, dt) => {
    ch.forEach((c, i) => { const k = Math.min(1, Math.max(0, v * 1.6 - i * 0.3)); c.visible = k < 1; c.position.y = 5.6 - k * k * 3; c.rotation.x = Math.sin(S.t * 1.3 + i * 2) * 0.006; heaps[i].visible = k >= 1; });
  });
  S.bind('lockbox', 'lockplate', v => { S.parts.lockplate.rotation.y = -v * 1.9; });

  S.add(R.water({ kind: 'sea', pos: [0, -68, 0], size: [1600, 1600], depth: 20, color: '#060c18', shallow: '#14243a', waves: 0.2, reflect: false }));
  S.add(halos(R, [[-30, -20, 300, 80, '#ff9a40'], [-30, 0, 310, 45, '#ffb060']], { k: 0.1 }));
  // moonlight falls through the grate onto the prisoners; the window gives a cooler second source
  S.light([1.5, 9.5, 1.5], '#b0c0d8', 60, 20, { priority: 2, haze: 0.3 });
  S.light([0, 3, 5.8], '#7090d8', 16, 11, { priority: 1.5 });
  S.light([2.5, 5.5, -0.5], '#c0c8d0', 9, 9, { priority: 1.8, haze: 0 });
  S.light([3.4, 4.2, -3.4], '#ffc890', 2.5, 4, { priority: 1.2 });
  S.vol({ kind: 'shaft', pos: [0, C.h, 0], to: [-0.6, 0, -1.2], radius: 1.5, radius2: 2.4, color: '#90a8d0', density: 0.3, intensity: 0.35 });

  const near = (x, z, cx, cz, r0, r1) => 1 - smooth((Math.hypot(x - cx, z - cz) - r0) / (r1 - r0));
  const lit = wash(R, { area: [-8, -8, 16, 17], res: 64, gain: 0.5, color: '#a8b8d0', fade: [6, 13, 0.55],
    key: (x, z) => 0.45 + 0.55 * Math.max(near(x, z, 0, -2.5, 2, 6.5), near(x, z, 0, 6.5, 1, 4) * 0.8),
    lamps: [[-0.5, 1, -1.2, 3.6, 0.8], [0, 3.5, -3.5, 4.5, 0.6], [0, 2, 6.5, 4, 0.7]] });
  lit.apply(M.root, [], (m, o) => { for (let p = o; p; p = p.parent) if (p.name === 'roof' || p.name === 'far') return true; return false; });
  S.cleanups.push(lit.dispose);

  const D = [{ kind: 'puddle', pos: [-2.5, 0.03, 1], size: 2, opacity: 0.5 }, { kind: 'grime', pos: [0, 0.03, -3.5], size: 4, opacity: 0.6 }];
  for (let i = 0; i < 5; i++) D.push({ kind: ['drips', 'stain', 'grime'][i % 3], pos: [rand.range(-3.5, 3.5), rand.range(1, 7), C.back + 0.08], normal: [0, 0, 1], size: rand.range(1.5, 3), opacity: 0.5 });
  S.decals(D);
  return done(S);
}
