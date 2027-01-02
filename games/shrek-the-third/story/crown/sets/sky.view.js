import { stage } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Pt from '../view/paint.js';
import * as Nt from '../view/nature.js';
import { farTown } from '../view/town.js';
import { height } from './sky.js';

export const build = stage(async S => {
  const G = S.G, R = S.rand, a = Nt.rgb('#4a6a30'), b = Nt.rgb('#6a7a3a'), c = Nt.rgb('#8a7a60');
  Nt.ground(S, [-500, -1000, 500, 500], height, (x, z) => Nt.mixc(Nt.mixc(a, b, 0.5 + Nt.noise2(x * 0.02, z * 0.02)), c, Math.max(0, 1 - Math.max(0, Math.hypot(x, z + 560) - 130) / 30)), { res: 100 });
  // river
  S.water({ kind: 'river', y: 1, pos: [0, 1, -380], size: [1000, 30] });
  G.noShadow(g => {
    Nt.farForest(S, g, S.lo ? 500 : 1400, r => { const x = r.range(-260, 260), z = r.range(-420, 420); return Math.abs(z + 380) < 20 ? null : [x, height(x, z), z]; }, { h: 20, pine: 0.75, cols: ['#2e4e2a', '#3a5a2c', '#4a6a30', '#2a4430'] });
    farTown(g, S.lo ? 80 : 200, r => { const an = r() * 6.28, d = 60 + r() * 90; return [Math.sin(an) * d * 1.3, 0, -540 + Math.cos(an) * d * 0.8]; }, 11);
  });
  // a few tall trees near the flight path for speed
  for (let i = 0; i < 40; i++) { const z = 300 - i * 17, x = (i % 2 ? 1 : -1) * R.range(45, 90); A.pine(G, x, height(x, z), z, R.range(28, 40), 'l#2e4e2a'); }
  G.lathe('r#8a8070', 0, 0, -700, [[110, 0], [90, 20], [75, 30], [0, 30]], { seg: 24, sz: 0.7 });
  await S.glb('castle', 0, 30, -700, 0, 1.6);
  G.lathe('castle_stone', 0, 0, -540, [[190, 0], [190, 12], [186, 12], [186, 0]], { seg: 40, sz: 0.65 });
  Nt.hills(S, { r: 900, h: 220, z: -300, color: '#5a6a58', seed: 8 });
  G.ball('l#5a6a40', -300, 0, -950, 260, 200, 120, { seg: 20 });
  G.noShadow(g => g.at(-290, 120, -850, 0.3, () => g.card(S.painted(1024, 128, (x, w, h) => Pt.fit(x, 'FAR FAR AWAY', w / 2, h / 2, w * 0.98, h * 0.9, { color: '#f4f0e8', font: Pt.BODY, weight: 900 }), { cut: 0.5 }), 0, 0, 0, 200, 25)));
});
