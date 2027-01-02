// The clearing outside the potion works.
import { stage } from './kit.js';
import { ground, cover, Scatter, TREE, FAR, GRASS, PLANT, BUSH, SMALL, hills, sunShafts } from './land.js';
import { plumes } from './fx.js';
import { TREES, TRAIL, COTTAGE, WHEEL, WILLOW, STACKS, terrain as H, streamZ } from '../stages/works.js';
import { lineDist, rectDist } from '../stages/util.js';
import { fbm, smooth } from '../../../core/math.js';

export async function build(ctx) {
  const S = await stage(ctx, { kit: 'works', glow: 0.8 });
  const nature = await S.kit('nature');
  const far = (x, z) => H(x, z) + smooth((Math.max(Math.abs(x) - 130, z - 100, -z - 200, 0)) / 150) * (15 + 30 * fbm(x / 80, z / 80, 3, 8));
  const trail = (x, z) => lineDist(x, z, TRAIL), wet = (x, z) => Math.abs(z - streamZ(x));
  const house = (x, z) => rectDist(x, z, [COTTAGE.x - 5, COTTAGE.z - 4, COTTAGE.x + 5, COTTAGE.z + 4]);
  const onPath = (x, z) => (z < 12 && z > -12 ? 0.6 : 1) * (1 - smooth((trail(x, z) - 1.1 - 0.7 * fbm(x / 5, z / 5, 2, 3)) / 0.9 + 0.5));
  ground(S, {
    bounds: [-60, -50, 60, 90], height: far, extend: 350, cell: 1,
    layers: [
      { material: 'grass', tint: '#62802a' },
      { material: 'moss', tint: '#5a7020', mask: (x, z) => smooth((fbm(x / 9, z / 9, 3, 21) - 0.45) * 5) * 0.8 },
      { material: 'forest_floor', tint: '#6a5a34', mask: (x, z) => smooth((rectDist(x, z, [-18, -26, 18, 20]) - 2) / 10) * 0.7 },
      { material: 'dirt', tint: '#8e7454', mask: (x, z) => Math.max(onPath(x, z), (1 - smooth((wet(x, z) - 1.6) / 1.2)) * 0.9, (1 - smooth(house(x, z) / 1.5)) * 0.6) },
    ],
  });
  hills(S, { r0: 350, r1: 900, h: 150, y: 10, color: '#3a5428', color2: '#56684a' });
  const pts = []; for (let x = -60; x <= 60; x += 3) pts.push([x, streamZ(x)]);
  S.water({ kind: 'river', pos: [0, -0.28, 0], path: pts, width: t => 0.3 + 4.6 * smooth((0.5 - Math.abs(t - 0.5)) * 120 / 10), flow: 0.9, foam: 0.4, clarity: 0.9 });

  const F = new Scatter(S, nature, 2400), r = F.r;
  for (const [x, z, rad, k] of TREES) {
    const y = H(x, z), close = Math.abs(x) < (S.level > 1 ? 26 : 14);
    if (k === 2 && z < 30) F.add(close ? 'oak' + (Math.abs(Math.round(x)) % 3) : 'oak_lo', x, y, z, 0.9 + rad * 0.5, { ...(close ? TREE : FAR), c: F.tint() });
    else if (rad > 0.95) F.add(close ? 'redwood' + (k % 2) : 'redwood_lo', x, y, z, [rad / 1.1, 0.8, rad / 1.1], { ...(close ? TREE : FAR), c: F.tint(0xffffff, 0.1) });
    else F.add(close ? 'fir' + (k % 2) : 'fir_lo', x, y, z, 0.8 + rad * 0.8, { ...(close ? TREE : FAR), c: F.tint() });
  }
  // The screen of trees that hides the works from the ground.
  for (let x = -110; x <= 110; x += 8) for (let row = 0; row < 3; row++) {
    const px = x + r.range(-2, 2) + row * 3, pz = -27 - row * 11 - r.range(0, 5), near = Math.abs(px) < 30 && row === 0;
    if (Math.abs(px - 3) < 6 && row === 0) continue;
    if (r.chance(0.55)) F.add(near ? 'oak' + r.int(0, 2) : r.pick(['oak_lo', 'oak_lo2']), px, 0, pz, r.range(1.3, 1.6), { ...(near ? TREE : FAR), c: F.tint() });
    else F.add(near ? 'fir0' : 'fir_lo', px, 0, pz, r.range(1.0, 1.35), { ...(near ? TREE : FAR), c: F.tint() });
  }
  for (let x = -100; x <= 100; x += 9) F.add('fir_lo', x + r.range(-3, 3), 0, -70 + r.range(-3, 6), r.range(1.1, 1.7), { ...FAR, c: F.tint() });
  for (let x = -70; x <= 70; x += 4.5) F.add(r.pick(['bush0', 'bush3', 'bush1']), x + r.range(-2, 2), -0.3, -26 + r.range(-3, 2), r.range(2.2, 3.4), { ...BUSH, shadow: false, c: F.tint() });
  F.spread(300, [-260, -260, 260, 240], (x, z) => { if ((Math.abs(x) > 62 || z > 92 || z < -170) && !(z < -60 && z > -170 && Math.abs(x) < 110)) F.add(r.chance(0.5) ? 'fir_lo' : 'oak_lo', x, far(x, z) - 1, z, r.range(1.2, 2.2), FAR); });

  const box = [-34, -26, 34, 70];
  const free = (x, z) => onPath(x, z) < 0.1 && trail(x, z) > 1.8 && wet(x, z) > 2.6 && house(x, z) > 0.5 && Math.hypot(x - WHEEL[0], z - WHEEL[1]) > 2.5;
  F.spread(180, box, (x, z) => { if (free(x, z) && trail(x, z) > 5 && rectDist(x, z, [-14, -20, 14, 18]) > 1) F.add(r.pick(['bush0', 'bush1', 'bush3', 'bush2']), x, H(x, z) - 0.1, z, r.range(0.7, 1.5), { ...BUSH, c: F.tint() }); });
  F.spread(600, box, (x, z) => { if (free(x, z) && rectDist(x, z, [-12, -18, 12, 16]) > 0 && fbm(x / 8, z / 8, 2, 31) > 0.45) F.add(r.pick(['fern0', 'fern1', 'broad']), x, H(x, z), z, r.range(0.7, 1.4), { ...PLANT, c: F.tint() }); });
  F.spread(350, [-16, -22, 16, 24], (x, z) => { if (free(x, z) && fbm(x / 6, z / 6, 2, 51) > 0.5) F.add(r.chance(0.7) ? 'daisy' : 'lupin', x, H(x, z), z, r.range(0.6, 1.1), GRASS); });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) F.add(i % 2 ? 'bush2' : 'lupin', s * (2.8 + i * 0.5), 0, -11.3 + r.range(-0.3, 0.6), i % 2 ? 0.6 : 1, i % 2 ? BUSH : GRASS);
  for (let x = -34; x < 34; x += 1.1) if (Math.abs(x) > 3 && r() < 0.6 * F.density + 0.2) { const z = streamZ(x) + (r.chance(0.5) ? 1 : -1) * r.range(2, 3); F.add(r.pick(['reeds', 'fern1', 'broad', 'grass0']), x, H(x, z), z, r.range(0.6, 1), PLANT); }
  F.spread(30, box, (x, z) => { if (free(x, z) && trail(x, z) > 6 && rectDist(x, z, [-16, -22, 16, 20]) > 2) F.add(r.pick(['log', 'stump', 'rock3']), x, H(x, z) - 0.1, z, r.range(0.6, 1.1), { group: 'r' }); });
  F.spread(25, box, (x, z) => { if (free(x, z) && z > 20) F.add(r.pick(['shrooms', 'shrooms2']), x, H(x, z), z, r.range(1, 1.8), SMALL); });
  await F.flush();
  cover(S, { kind: 'grass', area: [-20, -22, 20, 60], mask: (x, z) => (free(x, z) && (z < 24 || trail(x, z) < 10) ? 0.4 + 0.5 * fbm(x / 6, z / 6, 2, 41) : 0), density: 0.8, scale: [0.6, 1.1] });
  cover(S, { kind: 'flowers', area: [-18, -22, 18, 22], mask: (x, z) => (free(x, z) ? 1 : 0), colors: ['#f4f0e0', '#f0c840', '#e880b0', '#8a90f0'], density: 1 });

  const smoke = S.add(plumes(S.R, STACKS.map(([x, y, z, color]) => ({ pos: [x, y, z], color, size: 4, rise: 26, drift: [60, -10], n: S.level > 1 ? 22 : 10 })), { opacity: 0.55 }));
  // The chapter keeps the works out of sight until the reveal.
  const reveal = on => { S.objs.far.visible = smoke.visible = on !== false; };
  S.hooks.reveal = reveal;
  S.add(plumes(S.R, [{ pos: [3.1, 8.4, -16.5], color: '#d8d0c8', size: 0.35, rise: 4, drift: [3, 0], n: 8 }], { speed: 0.15, opacity: 0.4 }));
  sunShafts(S, [[0, 0, 40, 3], [1, 0, 50, 3]], { len: 24, density: 0.15, k: 0.5 });
  return S.done({ cache: true, resume: () => reveal(true) });
}
