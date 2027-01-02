// The clearing outside the potion works.
import { stage } from './kit.js';
import { ground, cover, Scatter, lodTree, FAR, GRASS, LITTER, near, hills, sunShafts, canopy, resurface, hummocks, trodden } from './land.js';
import { billows } from './fx.js';
import { TREES, FRAMERS, TRAIL, WALK, WHEEL, WILLOW, SLAB, WELL, STACKS, FLUES, FACTORY, terrain as H, streamZ } from '../stages/works.js';
import { lineDist, rectDist } from '../stages/util.js';
import { fbm, smooth, clamp } from '../../../core/math.js';

const OAK = [3.5, -21];

export async function build(ctx) {
  const S = await stage(ctx, { kit: 'works', glow: 0.8, lamp: 0.8, mats: { wildscan: { cap: [0.3, 0] } } });
  const nature = await S.kit('nature'), lvl = S.level;
  const trail = (x, z) => lineDist(x, z, TRAIL), wet = (x, z) => Math.abs(z - streamZ(x)), trod = trodden('pot-works');
  const house = (x, z) => Math.min(rectDist(x, z, [-2.6, -17.5, 2.6, -10.4]), rectDist(x, z, [-5, -17.5, 6.6, -12.1]));
  const things = [[WHEEL[0], WHEEL[1], 2.2], [WILLOW[0], WILLOW[1], 1.6], [WELL[0], WELL[1], 1.4], [OAK[0], OAK[1], 2.2], [SLAB[0], SLAB[1], 2.2], [11, -16, 2.5]];
  const thingD = (x, z) => { let d = house(x, z); for (const [a, b, r] of things) d = Math.min(d, Math.hypot(x - a, z - b) - r); return d; };
  const trunkD = (x, z) => { let d = 30; for (const t of TREES) { const e = Math.hypot(x - t[0], z - t[1]) - t[2]; if (e < d) d = e; } return d; };
  const walk = (x, z) => lineDist(x, z, WALK);
  // How far into the woods a point lies.
  const wood = (x, z) => rectDist(x, z, [-17, -22, 17, 16]);

  // The lawn rolls gently wherever nobody walks.
  const open = (x, z) => Math.min(trod(x, z), trail(x, z) - 2, walk(x, z) - 1.5);
  const swell = (x, z) => {
    const o = open(x, z); if (o <= 1.5) return 0;
    const k = smooth((o - 1.5) / 8) * smooth((wet(x, z) - 3) / 4) * smooth((thingD(x, z) - 0.5) / 5);
    return k * (0.1 + 1.3 * smooth((fbm(x / 14, z / 14, 3, 61) - 0.3) * 2.2)) * (1 - smooth((-z - 30) / 20));
  };
  const G = (x, z) => H(x, z) + swell(x, z);
  const far = (x, z) => G(x, z) + smooth((Math.max(Math.abs(x) - 130, z - 100, -z - 200, 0)) / 150) * (15 + 30 * fbm(x / 80, z / 80, 3, 8));
  const onPath = (x, z) => (z > 11 ? 1 - smooth((trail(x, z) - 1.0 - 0.8 * fbm(x / 5, z / 5, 2, 3)) / 1.0 + 0.5) : 0.7 * (1 - smooth((walk(x, z) - 1.0) / 0.6)));

  const T = ground(S, {
    bounds: [-60, -50, 60, 90], height: far, extend: 350, cell: 1, res: lvl >= 2 ? [130, 150] : undefined, water: -0.28,
    layers: [
      { material: 'grass', tint: '#62782a' },
      { material: 'moss', tint: '#5c6a1e', mask: (x, z) => clamp(smooth((wood(x, z) + 2) / 10) + smooth((fbm(x / 9, z / 9, 3, 21) - 0.55) * 5) * 0.5) },
      { material: 'forest_floor', tint: '#6a5230', mask: (x, z) => (wood(x, z) > 0 ? clamp((1 - smooth((trunkD(x, z) - 0.2) / 3)) * 0.8 + smooth((fbm(x / 11, z / 11, 2, 5) - 0.55) * 4) * 0.6 * smooth(wood(x, z) / 8)) : 0) },
      { material: 'dirt', tint: '#86684a', mask: (x, z) => Math.max(onPath(x, z), (1 - smooth((wet(x, z) - 1.5) / 1.2)) * 0.9, (1 - smooth(house(x, z) / 1.2)) * 0.7) },
    ],
    colorAt: (x, z) => (0.6 + 0.4 * smooth(Math.min(thingD(x, z), wood(x, z) > -2 ? trunkD(x, z) : 9) / 3)) * (1 - 0.35 * smooth((wood(x, z) - 2) / 14)),
  });
  await resurface(S, T, { 1: { tex: 'mossfloor', size: 2.6, tint: '#5c6e1c', pom: 0.025, rough: 0.95, normal: 0.7 }, 2: { tex: 'needles', size: 3.5, tint: '#66523a', keep: 0.8 } });
  await hummocks(S, T, { k: 0.6, size: 10, layers: [0.7, 1, 0.6, 0.15], drift: 0.9 });
  hills(S, { r0: 350, r1: 900, h: 90, y: 10, color: '#34482a', color2: '#46583e', rock: '#56604e' });
  const pts = []; for (let x = -60; x <= 60; x += 3) pts.push([x, streamZ(x)]);
  S.water({ kind: 'river', pos: [0, -0.28, 0], path: pts, width: t => 0.3 + 4.6 * smooth((0.5 - Math.abs(t - 0.5)) * 120 / 10), flow: 0.7, foam: 0.15, clarity: 1.1, chop: 0.5 });

  const F = new Scatter(S, nature, 2400), r = F.r;
  const OAKL = lodTree(S, 'oak_lo', 45), REDL = lodTree(S, 'redwood_lo', 45), FIRL = lodTree(S, 'fir_lo', 40);
  TREES.forEach(([x, z, rad, k], i) => {
    const y = G(x, z) - 0.2;
    if (k === 2 && z < 26) F.add('oak' + (i % 2), x, y, z, 0.9 + rad * 0.5, { ...OAKL, c: F.tint() });
    else if (z > 30) F.add('redwood' + (i % 2), x, y, z, [rad / 1.1, 0.75 + rad * 0.25, rad / 1.1], { ...REDL, c: F.tint(0xffffff, 0.12) });
    else F.add('fir0', x, y, z, 0.8 + rad * 0.8, { ...FIRL, c: F.tint() });
  });
  // Framing giants beside the place where the travellers stop.
  for (const [x, z, s, k] of FRAMERS) F.add('redwood' + k, x, G(x, z) - 0.3, z, [s, 0.9, s], { ...REDL, keep: true });

  // The screen of trees that hides the works from the ground.
  const fa = (FACTORY.yaw * Math.PI) / 180, inWorks = (x, z, pad = 6) => { const dx = x - FACTORY.x, dz = z - FACTORY.z, lx = (dx * Math.cos(fa) - dz * Math.sin(fa)) / FACTORY.k, lz = (dx * Math.sin(fa) + dz * Math.cos(fa)) / FACTORY.k; return lx > -95 - pad && lx < 92 + pad && lz < (lx < -24 ? 14 : 2) + pad && lz > -80 - pad; };
  for (let x = -110; x <= 110; x += 7.5) for (let row = 0; row < 3; row++) {
    const px = x + r.range(-2, 2) + row * 3, pz = -28 - row * 10 - r.range(0, 5), close = Math.abs(px) < 28 && row === 0;
    if (inWorks(px, pz, 2) || (Math.abs(px - 3) < 7 && row === 0)) continue;
    const y = G(px, pz) - 0.3;
    if (r.chance(0.6)) F.add(close ? 'oak' + r.int(0, 1) : 'oak_lo', px, y, pz, r.range(1.0, 1.3) * (row ? 0.95 : 1.1), { ...(close ? OAKL : FAR), c: F.tint() });
    else F.add(close ? 'fir0' : 'fir_lo', px, y, pz, r.range(0.9, 1.2), { ...(close ? FIRL : FAR), c: F.tint() });
  }
  F.spread(160, [-130, -130, 130, -50], (x, z) => { if (!inWorks(x, z)) F.add(r.chance(0.7) ? 'fir_lo' : 'oak_lo', x, -0.5, z, r.range(1.0, 1.6), { ...FAR, c: F.tint() }); }, true);
  for (let x = -60; x <= 60; x += 4) F.add(r.pick(['bush0', 'bush3', 'bush1']), x + r.range(-2, 2), -0.4, -25.5 + r.range(-3, 2), r.range(2.0, 3.2), { group: 'hedge', bake: 200, shadow: false, sway: 0.05, c: F.tint() });
  F.spread(300, [-260, -260, 260, 240], (x, z) => { if ((Math.abs(x) > 62 || z > 92 || z < -170) && !inWorks(x, z, 20)) F.add('fir_lo', x, far(x, z) - 1, z, r.range(1.0, 1.8), FAR); });

  const box = [-36, -26, 36, 72];
  const free = (x, z) => onPath(x, z) < 0.1 && trail(x, z) > 1.8 && wet(x, z) > 2.5 && thingD(x, z) > 0.2;
  const wild = (x, z, m = 2) => free(x, z) && open(x, z) > m && wood(x, z) > 0 && trunkD(x, z) > 0.3;
  const SHRUB = near(60, { shadow: lvl > 1, sway: 0.05, swayH: 1.6 }), HERB = near(40, { sway: 0.07, swayH: 1.2 }), LOW = near(34, { sway: 0.02, swayH: 0.4 }), SOLID = { group: 'solid', bake: 40, range: 60, shadow: lvl > 2 }, BIT = { group: 'bit', bake: 40, range: 36, shadow: false };
  const bushes = ['bush0', 'bush1', 'bush3'];

  // Woodland undergrowth.
  F.spread(90, box, (x, z) => { if (wild(x, z, 6) && trunkD(x, z) > 2 && !(Math.abs(x - 4) < 16 && z < 40)) F.add(r.chance(0.5) ? 'sapling0' : 'sapling1', x, G(x, z) - 0.1, z, r.range(0.7, 1.3), { group: 'sap', bake: 40, range: 60, shadow: lvl > 2, c: F.tint() }); });
  F.clusters(150, 3, box, 2.2, (x, z) => wild(x, z, 3) && fbm(x / 10, z / 10, 2, 9) > 0.4, (x, z, r, e) => { if (wild(x, z, 2.2)) F.add(r.pick(bushes), x, G(x, z) - 0.15, z, r.range(0.8, 1.6) * (1.1 - e * 0.3), { ...SHRUB, c: F.tint() }); });
  F.clusters(320, 5, box, 2.6, (x, z) => wild(x, z, 1) && fbm(x / 8, z / 8, 2, 31) > 0.38, (x, z, r, e) => {
    if (!wild(x, z, 0.6)) return; const n = fbm(x / 12, z / 12, 2, 33);
    F.add(n > 0.55 ? r.pick(['fern0', 'fern1']) : r.pick(['fern1', 'broad', 'nettle', 'fern0']), x, G(x, z) - 0.05, z, r.range(0.7, 1.35) * (1.15 - e * 0.35), { ...HERB, c: F.tint() });
  });
  for (const [x, z, rad] of [...TREES, ...FRAMERS.map(f => [f[0], f[1], f[2] * 1.1])]) if (Math.abs(x) < 34 && z < 70) for (let i = 0; i < 2 + 4 * F.density; i++) {
    const a = r() * 6.28, d = rad + r.range(0.6, 1.8), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    if (free(px, pz) && trod(px, pz) > 1.2) F.add(r.pick(['fern0', 'fern1', 'broad']), px, G(px, pz) - 0.05, pz, r.range(0.7, 1.2), { ...HERB, c: F.tint() });
  }
  F.clusters(90, 4, box, 2.5, (x, z) => wild(x, z, 0.5), (x, z) => { if (free(x, z) && trod(x, z) > 0.8) F.add('sorrel', x, G(x, z) - 0.03, z, r.range(0.8, 1.4), { ...LOW, c: F.tint() }); });
  F.spread(90, box, (x, z) => { if (wild(x, z, 3)) F.add(r.chance(0.5) ? 'mound0' : 'mound1', x, G(x, z) - 0.08, z, r.range(0.7, 1.4), { ...BIT, c: F.tint(0xffffff, 0.12) }); });
  F.spread(500, [-20, 14, 20, 70], (x, z) => { if (wood(x, z) > 0 && fbm(x / 6, z / 6, 2, 71) > 0.45) F.add('litter', x, G(x, z) + 0.005, z, r.range(0.7, 1.1), { ...LITTER, c: F.tint(0xffffff, 0.25) }); });
  F.spread(70, box, (x, z) => { if (wild(x, z, 5) && trunkD(x, z) > 2.5) F.add(r.pick(['log', 'log2', 'stump', 'stump2', 'rock3', 'rock0', 'rock2']), x, G(x, z) - 0.12, z, r.range(0.7, 1.2), SOLID); });
  F.spread(200, [-12, 14, 12, 70], (x, z) => { const d = trail(x, z); if (d > 1.3 && d < 3) F.add('pebble', x, G(x, z) - 0.03, z, [r.range(0.4, 1), 0.45, r.range(0.4, 1)], BIT); });
  F.spread(40, box, (x, z) => { if (wild(x, z, 1.5)) F.add(r.pick(['shrooms', 'twigs']), x, G(x, z), z, r.range(1, 1.5), BIT); });

  // The garden: flowering shrubs at its rim, drifts of meadow flowers, reeds on the banks.
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * 6.283, x = Math.cos(a) * r.range(16, 20), z = -3 + Math.sin(a) * r.range(19, 23);
    if (!free(x, z) || trail(x, z) < 6 || open(x, z) < 3) continue;
    F.add(r.chance(0.4) ? 'bush2' : r.pick(bushes), x, G(x, z) - 0.15, z, r.range(0.9, 1.5), { ...SHRUB, c: F.tint() });
  }
  F.clusters(70, 5, [-18, -22, 18, 20], 1.6, (x, z) => free(x, z) && fbm(x / 6, z / 6, 2, 51) > 0.5, (x, z) => { if (free(x, z) && open(x, z) > 1) F.add(fbm(x / 10, z / 10, 2, 52) > 0.56 ? 'lupin' : 'daisy', x, G(x, z), z, r.range(0.55, 0.95), GRASS); });
  for (let x = -34; x < 34; x += 0.9) if (Math.abs(x) > 3 && r() < 0.55 * F.density + 0.2) {
    const z = streamZ(x) + (r.chance(0.5) ? 1 : -1) * r.range(2.0, 3.2);
    if (Math.abs(x) < 12 && fbm(x / 5, z, 2, 8) < 0.5) continue;
    F.add(r.pick(['reeds', 'reeds', 'fern1', 'broad']), x, G(x, z), z, r.range(0.55, 0.95), HERB);
  }
  await F.flush();
  await canopy(S, { box: [-50, 44, 50, 100], n: 160, y: 30, size: 7, k: 0.65, atlas2: true, kinds: ['firmass', 'bough', 'beechmass'], height: (x, z) => H(x, z), holes: (x, z) => (fbm(x / 12, z / 12, 2, 77) > 0.55 ? 0.8 : 0) });

  const lawn = (x, z) => (free(x, z) ? 1 : 0);
  cover(S, { kind: 'grass', area: [-22, -24, 22, 60], mask: (x, z) => (free(x, z) && (z < 26 || trail(x, z) < 9) ? (0.5 + 0.5 * fbm(x / 6, z / 6, 2, 41)) * (1 - 0.5 * smooth(wood(x, z) / 8)) : 0), height: G, density: 1.1, scale: [0.5, 0.95], colors: ['#6e8a2a', '#7e8e2e', '#5a7a2a'] });
  cover(S, { kind: 'flowers', area: [-18, -22, 18, 20], mask: (x, z) => lawn(x, z) * smooth((fbm(x / 7, z / 7, 2, 44) - 0.4) * 4), height: G, colors: ['#f0cc40', '#f4f0e0', '#f0c030', '#e8a0c0'], density: 0.7, scale: [0.6, 0.9] });

  const grey = c => c === '#6e6a70';
  const smoke = S.add(billows(S.R, STACKS.map(([x, y, z, color], i) => ({ pos: [x, y - 1, z], color, size: FLUES[i][4] * 1.5, rise: 30, drift: [95, -25], n: lvl > 1 ? 34 : 14, grow: 4.2, fade: grey(color) ? 0.2 : 0.7, k: grey(color) ? 0.85 : 0.9 })), { opacity: 0.6, speed: 0.035, glow: 0.08, fog: 0.6 }));
  // The chapter keeps the works out of sight until the reveal.
  const reveal = on => { S.objs.far.visible = smoke.visible = on !== false; };
  S.hooks.reveal = reveal;
  const ch = S.add(billows(S.R, [{ pos: S.marks.chimney || [0, 10, -15], color: '#c8c4c0', size: 0.4, rise: 5, drift: [4, 0], n: 10, grow: 3 }], { speed: 0.12, opacity: 0.35 }));
  S.onEnd(() => { for (const s of [smoke, ch]) { S.R.fx?.unlayer?.(s); s.geometry.dispose(); } });
  sunShafts(S, [[0, 0, 40, 3], [1, 0, 50, 3], [-1, 0, 32, 2.5]], { len: 26, density: 0.12 });
  return S.done({ cache: true, resume: () => reveal(true) });
}
