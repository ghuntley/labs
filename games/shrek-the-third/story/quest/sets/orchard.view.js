import { Scene } from '../kit/scene.js';
import { P } from '../kit/props.js';
import { terrain, range, island, farCastle } from '../kit/land.js';
import { tree, forest, heroTree, cover, flowers, farTrees, PAL } from '../kit/flora.js';
import { sign, fonts } from '../kit/paint.js';
import { motes } from '../kit/glow.js';
import { fbm2, smooth } from '../../../core/math.js';
import { LANE, LAYOUT, APPLES, WOODS, H } from './orchard.js';

const outer = (x, z) => { const cx = Math.max(-110, Math.min(110, x)), cz = Math.max(-140, Math.min(80, z)), d = Math.hypot(x - cx, z - cz); return H(cx, cz) * (1 - smooth(d / 150)) + 10 * smooth(d / 150) + fbm2(x * 0.01, z * 0.01, 3, 4) * 30 * smooth(d / 100); };

export async function build(ctx) {
  const S = new Scene(ctx, { seed: 57, kit: { moss: 0.3 } }), g = S.geo, r = S.r; await fonts();
  const lane = (x, z) => 1 - smooth((LANE.near(x, z).d + fbm2(x * 0.3, z * 0.3, 2, 3) * 1.5 - 1.3) / 1.2);
  terrain(S, { bounds: [-110, -140, 110, 80], res: 150, layers: [{ id: 'grass', tint: '#6a8a34' }, { id: 'dirt', tint: '#a08460' }, { id: 'forest_floor' }],
    splat: (x, z) => { const l = lane(x, z), f = smooth((Math.abs(x) - 24) / 10 + fbm2(x * 0.1, z * 0.1, 2, 2)) + (1 - smooth((Math.hypot(x, z) - 2) / 4)) * 0.7; return [(1 - l) * Math.max(0, 1 - f), l, (1 - l) * Math.min(1, f)]; } });
  terrain(S, { bounds: [-600, -700, 600, 400], res: 50, height: (x, z) => (Math.abs(x) < 100 && z > -130 && z < 70 ? H(x, z) - 5 : Math.abs(x) < 112 && z > -142 && z < 82 ? H(x, z) - 0.5 : outer(x, z)), layers: [{ id: 'grass', tint: '#5a7a34', scale: 5 }] });


  const big = tree(S, 'apple', { seed: 3, h: 12, pal: PAL.green[1] });
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; big.trunk.use('bark').tube([[Math.sin(a) * 0.4, 0.8, Math.cos(a) * 0.4], [Math.sin(a) * 1.4, 0.15, Math.cos(a) * 1.4], [Math.sin(a + 0.2) * 2.6, -0.1, Math.cos(a + 0.2) * 2.6]], t => 0.35 * (1 - t) + 0.04, { seg: 6, n: 6 }); }
  if (big.kit) g.put(big.trunk, 0, 0, 0);
  heroTree(S, big, 0, 0, 0);
  forest(S, [tree(S, 'apple', { seed: 1, h: 6 }), tree(S, 'apple', { seed: 2, h: 5.5 })], APPLES.map(([x, z, a, s]) => [x, H(x, z) - 0.1, z, a, s]));
  forest(S, [tree(S, 'oak', { seed: 1, h: 11 }), tree(S, 'oak', { seed: 2, h: 10, pal: PAL.deep[0] }), tree(S, 'pine', { seed: 3, h: 14 }), tree(S, 'birch', { seed: 4, h: 10 })], WOODS.map(([x, z, a, s]) => [x, H(x, z) - 0.2, z, a, s]));
  const far = []; for (let i = 0; i < 400; i++) { const x = r.range(-350, 350), z = r.range(-400, 200); if ((Math.abs(x) < 95 && z > -125 && z < 65) || (Math.abs(x) < 40 && z < -120)) continue; far.push([x, outer(x, z) - 1, z, i, r.range(1.5, 2.6)]); }
  farTrees(S, far, ['#3e6a2a', '#4e7a30', '#2e5a2a'], { r: 4.5, sy: 0.8, y: 8 });

  const board = S.art('ffa', 512, 160, sign('Far Far Away', { sub: '3 leagues' }));
  for (const it of LAYOUT.items) g.at(it.x, it.y, it.z, it.yaw, () => {
    if (it.kind === 'cart') { P.cart(g, { load: false }); for (let i = 0; i < 30; i++) g.at(r.range(-0.6, 0.6), 0.85 + r() * 0.3, r.range(-1, 1), () => P.apple(g), 1.6); }
    else if (it.kind === 'sign') { g.use('wood').box(0.14, 2.6, 0.14, 0, -0.2, 0); g.box(1.7, 0.6, 0.06, 0, 1.7, 0.1); S.atlas.on(g, board, 0, 2, 0.14, 1.6, 0.5); }
    else if (it.kind === 'well') { g.use('rubble').lathe([[1.3, -0.2], [1.3, 0.9], [1, 0.9], [1, 0]], 0, 0, 0, { seg: 16 }); g.use('dark').cyl(1, 0.1, 0, 0.3, 0); g.use('wood'); for (const s of [-1, 1]) g.box(0.15, 2.6, 0.15, s * 1.15, 0, 0); g.box(2.6, 0.12, 0.12, 0, 2, 0); for (const s of [-1, 1]) g.use('shingle').box(3, 0.08, 1.5, 0, 2.9, s * 0.6, { rx: s * 0.6 }); g.at(0, 1.3, 0, () => P.bucket(g)); }
    else if (it.kind === 'fence') P.fence(g, 3);
    else P.hay(g);
  });
  g.at(-2.6, 0, 1, 1.9, () => g.rot(0.3, 0, 0, () => P.ladder(g, 4.5)));
  for (let i = 0; i < 40; i++) { const a = r() * 6.28, d = r.range(2, 6); g.at(Math.sin(a) * d, 0, Math.cos(a) * d, () => P.apple(g), 1.5); }
  for (let i = 0; i < 40; i++) { const p = LANE.at(r()), s = r() < 0.5 ? -1 : 1, d = r.range(2.5, 5) * s, x = p[0] + Math.cos(p[3]) * d, z = p[2] - Math.sin(p[3]) * d; g.at(x, H(x, z), z, i, () => (i % 4 ? P.rock(g, r.range(0.2, 0.6), { det: 1 }) : P.mushroom(g, { s: 1.3 }))); }
  const bushes = []; for (let i = 0; i < 300 && bushes.length < 60; i++) { const x = r.range(-40, 40), z = r.range(-100, 40); if (Math.hypot(x, z) > 9 && LANE.near(x, z).d > 4 && !(Math.abs(x) < 6 && z > 0 && z < 24)) bushes.push([x, H(x, z) - 0.1, z, i, r.range(0.8, 1.7)]); }
  forest(S, [tree(S, 'bush', { seed: 1 }), tree(S, 'bush', { seed: 2, pal: PAL.deep[0], flowers: '#f0f0e0' })], bushes);
  const mask = (x, z) => (1 - lane(x, z)) * smooth((Math.hypot(x, z) - 1.5) / 2);
  cover(S, { bounds: [-28, -95, 28, 30], n: 14000, mask: (x, z) => mask(x, z) * smooth((Math.hypot(x, z - 4) - 7) / 3), col: '#4e7a2a', col2: '#8aa03a', size: 0.5 });
  cover(S, { bounds: [-10, -6, 10, 14], n: 800, mask: (x, z) => mask(x, z) * (1 - smooth((Math.hypot(x, z - 4) - 7) / 3)), col: '#4e7a2a', col2: '#8aa03a', size: 0.3, seed: 8 });
  cover(S, { bounds: [-36, -95, 36, 30], n: 400, kind: 'fern', mask: (x, z) => (Math.abs(x) > 16 ? mask(x, z) : 0), col: '#3e6a2a', col2: '#6a8a30', size: 1 });
  const fl = []; for (let i = 0; i < 400 * S.lod; i++) { const x = r.range(-26, 26), z = r.range(-90, 28); if (mask(x, z) > 0.9) fl.push([x, H(x, z), z, i, r.range(0.8, 1.4)]); }
  flowers(S, fl);
  for (let i = 0; i < 4; i++) S.volume({ type: 'shaft', pos: [16 + i * 3, 22, -10 - i * 18], to: [2, H(2, -20 - i * 18), -20 - i * 18], radius: 1.8, intensity: 0.3 });
  motes(S, { center: [0, 4, -30], size: [40, 8, 90], n: 150, col: '#fff0b0', vel: [0.2, 0.05, 0.1], r: 0.03, sway: 1, k: 1.5 });

  S.root.add(S.make(f => { range(f, { depth: 250, h: 150, seed: 12, col: '#5a7a50', col2: '#7a8494', peaks: 0.5, r: 800, h: 130 }); island(f, 0, -560, 150, 50, { seed: 5, mesa: true, y: 0 }); farCastle(f, 0, 42, -560, 1.3, { wall: '#f0e6d8', roof: '#4a6ac0' }); }, { shadow: false }));
  S.wear(['leaves', 'leaves', 'dirt'], [-7, -7, 7, 8], 12, { height: H, size: [1.8, 3] }); for (let i = 0; i < 24; i++) { const p = LANE.at(0.2 + i * 0.03); S.decal(i % 2 ? 'ruts' : 'leaves', [p[0], H(p[0], p[2]), p[2]], { size: 2.6, height: H, yaw: p[3], opacity: 0.7 }); }
  return S.done({ ao: { bounds: [-20, -2, -60, 20, 10, 20] } });
}
