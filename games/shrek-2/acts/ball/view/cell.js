// Inside the prison tower.
import { setup, done, pool } from './base.js';
import { CELL } from '../stages/cell.js';

export async function build(ctx) {
  const S = await setup(ctx, 'cell'), { R, rand } = S, C = CELL;
  S.bind('grate', 'grate');
  const ch = [0, 1, 2].map(i => S.part('chain' + i)), heaps = [0, 1, 2].map(i => S.part('heap' + i));
  const holder = S.add(new S.THREE.Group());
  S.bind('chains', holder, (v, d, p, o, dt) => {
    ch.forEach((c, i) => { const k = Math.min(1, Math.max(0, v * 1.6 - i * 0.3)); c.visible = k < 1; c.position.y = 5.6 - k * k * 3; c.rotation.x = Math.sin(S.t * 1.3 + i * 2) * 0.006; heaps[i].visible = k >= 1; });
  });
  S.bind('lockbox', 'lockplate', v => { S.parts.lockplate.rotation.y = -v * 1.9; });

  S.add(R.water({ kind: 'sea', pos: [0, -30, 0], size: [1600, 1600], depth: 20, color: '#08121f', shallow: '#1a3040', waves: 0.2, reflect: false }));
  S.light([0, 9, 0.5], '#a8c0f0', 70, 20, { priority: 2, haze: 0.3 });
  S.light([0, 3, 5.5], '#8098e0', 22, 12, { priority: 1.5 });
  S.light([1.5, 5, -1], '#c0cce0', 14, 10, { priority: 1.8, haze: 0 });
  S.light([3.4, 4.2, -3.4], '#ffc890', 3, 5, { priority: 1.2 });
  S.vol({ kind: 'shaft', pos: [0, C.h, 0], to: [-0.6, 0, -1.2], radius: 1.5, radius2: 2.4, color: '#90a8e0', density: 0.35, intensity: 0.4 });
  const pl = S.add(pool('#8098d0', 3, 0.18)); pl.position.set(-0.6, 0.02, -1.2);

  const D = [{ kind: 'puddle', pos: [-2.5, 0, 1], size: 2, opacity: 0.6 }, { kind: 'grime', pos: [0, 0, -3.5], size: 4, opacity: 0.7 }];
  for (let i = 0; i < 6; i++) D.push({ kind: ['drips', 'cracks', 'stain', 'grime'][i % 4], pos: [rand.range(-3.5, 3.5), rand.range(1, 7), C.back + 0.01], normal: [0, 0, 1], size: rand.range(1.5, 3), opacity: 0.7 });
  for (let i = 0; i < 8; i++) { const a = rand.range(0.9, 2.2) * (i % 2 ? 1 : -1); D.push({ kind: i % 2 ? 'drips' : 'grime', pos: [Math.sin(a) * (C.r - 0.06), rand.range(1.5, 8), Math.cos(a) * (C.r - 0.06)], normal: [-Math.sin(a), 0, -Math.cos(a)], size: 2, opacity: 0.7 }); }
  S.decals(D);
  return done(S);
}
