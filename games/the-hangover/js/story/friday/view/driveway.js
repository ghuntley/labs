// The Garner house from the front. House to the north (face at z -10), drive running south to the gate and street.
import { place } from '../../morning/arch/kit.js';
import * as F from '../../morning/arch/furn.js';
import * as G from '../../morning/arch/green.js';
import * as D from '../../morning/arch/dress.js';
import { mansion, cottage } from '../../morning/arch/house.js';
import { carProxy, parkedCar, mountains } from '../../morning/arch/city.js';

const PI = Math.PI;

export const build = place(async (k, { variant, def }) => {
  const wed = variant === 'wedding' || !!def.env?.wedding, r = k.rand;
  const brick = k.m('pavers', '#a87a64', { wear: 1.4, dirt: 1.2 }), edge = k.m('limestone', '#cfc6b4'), grass = k.m('grass'), iron = k.m('iron');

  // ground
  k.floor(grass, -150, -150, 150, 150, -0.02);
  k.slab(brick, [[-9, -10], [9, -10], [9, 10], [6, 16], [5.5, 30], [-1.5, 30], [-2, 16], [-9, 10]], 0.02, -0.01);
  k.floor(edge, -2.2, -10, 2.2, -7.5, 0.015);
  for (const [a, b, c, d] of [[-9, -10, -9, 10], [9, -10, 9, 10], [-9, 10, -2, 16], [9, 10, 6, 16], [-2, 16, -1.5, 28], [6, 16, 5.5, 28]]) { const L = Math.hypot(c - a, d - b); k.box(edge, 0.3, 0.05, L, (a + c) / 2, 0, (b + d) / 2, { ry: Math.atan2(c - a, d - b), b: 0.01 }); }
  k.floor(k.m('asphalt', '#5a5a5c'), -200, 30, 200, 40, 0.0);
  for (const z of [29, 41]) k.floor(k.m('sidewalk'), -200, z - 1, 200, z + 1, 0.03);
  k.decal('oil', [2, 0.012, 2.5], [0, 1, 0], { size: 1.2, opacity: 0.4 }); k.decal('leaves', [-6, 0.012, 8], [0, 1, 0], { size: 2 });
  for (let i = 0; i < 12; i++) k.decal(['leaves', 'stain', 'crack', 'dirt'][i % 4], [r.range(-8, 8), 0.012, r.range(-7, 10)], [0, 1, 0], { size: r.range(1, 2.4), opacity: 0.45, turn: r() * 6 });
  // inlaid compass in the court and a soldier course around it
  k.lathe(edge, [[2.6, 0.014], [2.35, 0.014]], -1, 0, 1, { seg: 40 }); k.lathe(edge, [[0.5, 0.014], [0, 0.014]], -1, 0, 1, { seg: 16 });
  for (let i = 0; i < 8; i++) { const a = i * PI / 4; k.box(edge, 0.12, 0.004, 1.8, -1 + Math.sin(a) * 1.42, 0.011, 1 + Math.cos(a) * 1.42, { ry: a, b: 0 }); }
  k.floor(brick, 7, -12, 15, -8, 0.008); k.floor(brick, 9, -8, 14, -6, 0.008);

  // house
  mansion(k, 0, -15, 0, { w: 30, d: 10, garage: true });
  G.bed(k, -9, -9.9, -3, -8.9, ['#f8f4f0', '#e8a0b0']); G.bed(k, 3, -9.9, 7.2, -8.9, ['#f8f4f0', '#c8a0e0']);
  k.box(edge, 6.2, 0.25, 0.15, -6, 0, -8.9); k.box(edge, 4.4, 0.25, 0.15, 5.1, 0, -8.9);
  for (const s of [-1, 1]) F.put(k, 'topiary', s * 2.4, -9.4, 0, {}, 1.1);
  G.bed(k, -15, -11.9, -9.5, -10.2, ['#f8f4f0', '#f0c060']);

  // window boxes, pots by the door, urns and clipped balls edging the court
  k.at(0, 0, -10, 0, () => {
    for (const x of [-5, -2.9, 2.9, 5]) { k.box(k.c('#2c3a34'), 1.3, 0.22, 0.26, x, 0.62, 0.16, 0.01); G.blooms(k, Array.from({ length: 9 }, () => [x + r.range(-0.6, 0.6), 0.92 + r() * 0.1, 0.2 + r() * 0.1]), x < 0 ? '#e86a80' : '#f8f4f0', 0.13); }
    for (const s of [-1, 1]) { D.pot(k, s * 1.05, 0.45, 0.8, { m: edge, kind: 'bush', ps: 0.75, colors: '#f0c040' }); }
    k.box(k.c('#6a5a40', 'matte'), 1.4, 0.015, 0.7, 0, 0.04, 0.5, 0); D.plaque(k, '1208', 0.4, 0.16, 2.05, 2.2, { bg: '#2c3a34', fg: '#e8d8a0' });
    D.wearWall(k, -7, 7, 3.6, 0.6, 0.05);
  });
  for (const s of [-1, 1]) for (const z0 of [-6, 0, 6]) {
    const x = s * 9.8, z = z0 + (s > 0 ? 1 : 0) + (z0 === 0 && s < 0 ? 1.5 : 0);
    k.box(edge, 0.8, 0.7, 0.8, x, 0, z, 0.03); F.put(k, 'urn', x, z, 0, { stone: edge }, 0.9, 0.7);
    G.tree(k, 'bush', x, z, 0.6, { y: 1.45 }); G.blooms(k, Array.from({ length: 10 }, () => [x + r.range(-0.4, 0.4), 1.75 + r() * 0.35, z + r.range(-0.4, 0.4)]), s < 0 ? '#e86a80' : '#f8f0e0', 0.16);
  }
  for (const s of [-1, 1]) for (let z = -4; z < 10; z += 2) if (Math.abs(z - (s < 0 ? 1.5 : 1)) > 1 && Math.abs(z - (s < 0 ? 6 : 7)) > 1 && !(s < 0 && z === -2)) G.many(k, 'ball', s * 9.9, 0.4, z, 1.0);
  for (let z = 17; z < 26; z += 2.2) { G.many(k, 'cypress', -3.6, 0, z, 0.55); G.many(k, 'cypress', 7.6, 0, z, 0.55); }
  for (const [x, z] of [[-3.2, 16.5], [7.2, 16.5], [-10.4, 9], [10.4, 10]]) F.put(k, 'postlamp', x, z, 0, {}, 0.8);
  // a tiered fountain on the west lawn, a bench, and a car by the garage
  k.at(-13, 0, -5, 0, () => {
    k.lathe(edge, [[1.6, 0], [1.65, 0.5], [1.7, 0.58], [1.45, 0.58], [1.45, 0.2], [0, 0.2]], 0, 0, 0, { seg: 28 }); k.cyl(k.m('water', '#3a7a80'), 1.45, 0.02, 0, 0.45, 0, { seg: 24 });
    k.lathe(edge, [[0.35, 0.2], [0.2, 1.1], [0.8, 1.4], [0.8, 1.5], [0.15, 1.5], [0.12, 2.0], [0.4, 2.2], [0.4, 2.28], [0, 2.5]], 0, 0, 0, { seg: 16 });
    for (let i = 0; i < 10; i++) { const a = i * 0.628; G.tree(k, 'rose', Math.sin(a) * 2.3, Math.cos(a) * 2.3, 0.7); }
  });
  k.at(-10.2, 0, 14, 0, () => { k.box(edge, 2, 0.1, 0.55, 0, 0.4, 0, 0.02); for (const s of [-0.75, 0.75]) k.box(edge, 0.2, 0.4, 0.45, s, 0, 0, 0.02); });
  parkedCar(k, 12, -9.6, 0, '#2a3444', 0, 'luxury');
  for (const [x, z] of [[-20, 6], [20, 4], [-16, 22], [18, 22], [-7, 22], [10.5, 23]]) G.tree(k, 'rose', x, z, 1.6);
  for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1; G.many(k, 'bush', s * 21.5, 0, -8 + (i >> 1) * 4.4, r.range(1.3, 2)); }
  G.tree(k, 'oak', -16.5, -9, 1.5); G.tree(k, 'tree', 17.5, -9.5, 1.4);
  if (!wed) {
    // Alan's luggage for a two-day trip, and Sid's car-care kit
    k.at(-3.4, 0, -0.9, 0, () => { D.suitcase(k, 0, 0.01, 0, 0.4, '#3a5a7a', 1.15); D.suitcase(k, -0.6, 0.01, 0.3, 1.2, '#8a2a2a'); D.suitcase(k, -0.3, 0.01, 1.1, 0.2, '#5a5e64', 1, false); D.duffel(k, -0.3, 0.27, 1.1, 0.5); D.suitcase(k, 0.6, 0.01, 0.1, -0.3, '#c8a040', 0.8); });
    k.cyl(k.c('#c83a2a', 'gloss'), 0.15, 0.32, 6.6, 0.01, -7.8, { r2: 0.18, seg: 12 }); D.folded(k, 7.1, 0.01, -7.9, 4, ['#e8c040', '#4a7ab0']); D.pumpBottle(k, 7.5, 0.01, -7.7, '#3a8ad0'); D.pumpBottle(k, 7.6, 0.01, -7.85, '#e8e8e8');
    k.torus(k.c('#2a6a3a'), 0.3, 0.03, -7.6, 0.04, -8.4, { seg: 16 }); k.torus(k.c('#2a6a3a'), 0.24, 0.03, -7.6, 0.09, -8.4, { seg: 16 });
    for (let i = 0; i < 3; i++) carProxy(k, -24 + i * 17 + (i ? 14 : 0), 31.5, PI / 2, null, 0, i % 2 ? 'suv' : 'sedan');
  }

  // parterre beds either side
  for (const s of [-1, 1]) {
    const x = s * 14;
    F.hedge(k, x - 2.7, 1.3, x + 2.7, 1.3, 1.0, 0.6); F.hedge(k, x - 2.7, 10.7, x + 2.7, 10.7, 1.0, 0.6); F.hedge(k, x - 2.7, 1.3, x - 2.7, 10.7, 1.0, 0.6); F.hedge(k, x + 2.7, 1.3, x + 2.7, 10.7, 1.0, 0.6);
    G.bed(k, x - 2.3, 1.7, x + 2.3, 10.3, s < 0 ? ['#f8f0f0', '#d8506a'] : ['#f8f0f0', '#e89ab0'], { n: 0.8, s: 1.4 });
    k.box(edge, 0.9, 0.8, 0.9, x, 0, 6, 0.03); F.put(k, 'urn', x, 6, 0, { stone: edge }, 1.1, 0.8); G.tree(k, 'ball', x, 6, 1.3, { y: 2.2 });
  }

  // boundary: wall, gate piers and open iron gates
  const wallM = k.m('stucco', '#e6e0d4');
  for (const [a, b] of [[-60, -2.4], [6.4, 60]]) { k.span(wallM, a, 0, 27.6, b, 1.0, 28.0, 0.02); F.railing(k, a, 27.8, b, 27.8, { y: 1.0, h: 1.2, pickets: !k.lo && Math.abs(a) < 30, rails: 1 }); F.hedge(k, Math.max(a, -40), 26.8, Math.min(b, 40), 26.8, 2.0, 1.0); }
  for (const x of [-2.4, 6.4]) {
    k.box(wallM, 0.8, 2.8, 0.8, x, 0, 27.8, 0.02); k.box(edge, 1.0, 0.15, 1.0, x, 2.8, 27.8, 0.02); k.ball(edge, 0.25, x, 3.2, 27.8);
    const s = x < 0 ? 1 : -1; F.railing(k, x + s * 0.45, 27.6, x + s * 0.6, 24.2, { h: 2.3, pickets: true, rails: 2, m: iron });
  }
  for (const s of [-1, 1]) F.hedge(k, s * 23, -20, s * 23, 26, 3, 1.4);

  // trees
  for (const [x, z, s, t] of [[-18, -4, 1.5, 'oak'], [19, -3, 1.4, 'oak'], [-12, 20, 1.3, 'tree'], [14, 19, 1.5, 'oak'], [-19, 14, 1.2, 'tree'], [20, 13, 1.1, 'tree'], [-10, -24, 1.6, 'oak'], [8, -26, 1.5, 'tree'], [-20, -18, 1.3, 'tree'], [21, -20, 1.4, 'oak']]) G.tree(k, t, x, z, s);
  for (let x = -80; x <= 80; x += 16) { G.many(k, 'palm2', x + 5, 0, 42.5, r.range(1.1, 1.4)); if (Math.abs(x - 2) > 12) G.many(k, 'tree', x, 0, 24, 1.3); }
  for (let i = 0; i < 26; i++) { const a = i / 26 * PI * 2, d = 45 + r() * 30; const x = Math.sin(a) * d, z = Math.cos(a) * d; if (z > 25 && z < 45) continue; G.many(k, 'far', x, 0, z, r.range(1.3, 2)); }
  for (let x = -70; x <= 70; x += 28) cottage(k, x, 58, PI, { two: true, w: 16 });
  mountains(k, { r: 1400, h: 160, seed: 3, low: '#8a8468', color: '#6a6a60' });
  k.clutter('garden', [-22, -8, -10, 25], { density: 0.3, only: ['grass', 'leaves'], avoid: [[-17, 1, -11, 11]] });
  k.clutter('garden', [10, -8, 22, 25], { density: 0.3, only: ['grass', 'leaves'], avoid: [[11, 1, 17, 11]] });

  if (wed) {
    // dressed for the wedding
    for (const s of [-1, 1]) {
      G.garland(k, [[s * 1.5, 0.2, -8.8], [s * 1.7, 1.5, -8.9], [s * 1.4, 2.6, -8.8], [s * 1.6, 3.5, -8.8]]);
      for (let z = 12; z <= 24; z += 4) { const x = s < 0 ? -2.8 - Math.max(0, 16 - z) * 1.1 : 6.8 + Math.max(0, 16 - z) * 0.5; F.put(k, 'pomander', x, z, 0, { petal: k.c('#fbf6f0', 'leaf') }, 0.9); }
      G.garland(k, [[s < 0 ? -2.4 : 6.4, 2.9, 28.25], [s < 0 ? -2.0 : 6.0, 2.0, 28.25], [s < 0 ? -2.4 : 6.4, 1.0, 28.25]]);
    }
    G.garland(k, [[-1.6, 3.5, -8.2], [0, 3.2, -8.2], [1.6, 3.5, -8.2]]);
    for (let i = 0; i < 8; i++) k.decal('petals', [r.range(-2, 2), 0.016, r.range(-8, -3)], [0, 1, 0], { size: 1.2 });
    // welcome easel
    k.at(-5.5, 0, -6.5, 0.5, () => {
      const wd = k.m('wood_light'); for (const s of [-1, 1]) k.rod(wd, [s * 0.4, 0, 0.1], [s * 0.1, 1.9, -0.1], 0.02); k.rod(wd, [0, 0, -0.6], [0, 1.8, -0.1], 0.02);
      F.sign(k, 'Welcome\nTracy & Doug', 0.8, 1.0, 0, 1.35, 0.08, { bg: '#f8f4ec', fg: '#6a5a48', f: 'Georgia, serif', style: 'italic', back: k.c('#f8f4ec'), px: [256, 320] });
    });
    // guests' cars and a marquee glimpsed beside the house
    for (let i = 0; i < 6; i++) carProxy(k, -30 + i * 6.5 + (i > 3 ? 22 : 0), 31.5, PI / 2, null, 0, i % 3 ? 'sedan' : 'suv');
    k.at(-30, 0, -14, 0, () => { k.cyl(k.c('#f8f6f0', 'cloth'), 7, 3, 0, 3, 0, { r2: 0.2, seg: 4, ry: PI / 4 }); for (const [a, b] of [[-4.9, -4.9], [4.9, -4.9], [4.9, 4.9], [-4.9, 4.9]]) k.cyl(k.c('#dddddd'), 0.06, 3, a, 0, b); });
    for (let i = 0; i < 3; i++) F.stringLights(k, [-9, 3.2, -8 + i * 0.1], [-14, 2.6, 1 + i * 4], 0.5, 18);
    k.crowd(10, { kind: 'wedding', area: [-20, -8, -16, 0], seed: 2 }); k.crowd(8, { kind: 'wedding', area: [10, -5, 18, -1], seed: 3 });
    D.aFrame(k, -4.2, 20, 0.2, 'VALET\nPARKING', { bg: '#f8f4ec', fg: '#6a5a48' }); F.put(k, 'podium', -3.6, 18.5, PI / 2);
    for (const [x, z] of [[-7, 15.5], [-16, 15.5], [18.5, 16]]) parkedCar(k, x, z, 0.1, null, 0, x > 0 ? 'suv' : 'luxury');
  }
  return { env: wed ? { sun: { az: 235, el: 16 } } : { sun: { az: 215, el: 34 }, contrast: 1.12, exposure: -0.15 } };
});
