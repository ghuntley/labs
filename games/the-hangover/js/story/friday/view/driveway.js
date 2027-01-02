// The Garner house from the front. House to the north (face at z -10), drive running south to the gate and street.
import { place } from '../../morning/arch/kit.js';
import * as F from '../../morning/arch/furn.js';
import * as G from '../../morning/arch/green.js';
import { mansion, cottage } from '../../morning/arch/house.js';
import { carProxy, mountains } from '../../morning/arch/city.js';

const PI = Math.PI;

export const build = place(async (k, { variant, def }) => {
  const wed = variant === 'wedding' || !!def.env?.wedding, r = k.rand;
  const brick = k.m('pavers', '#a87a64'), edge = k.m('limestone', '#cfc6b4'), grass = k.m('grass'), iron = k.m('iron');

  // ground
  k.floor(grass, -150, -150, 150, 150, -0.02);
  k.slab(brick, [[-9, -10], [9, -10], [9, 10], [6, 16], [5.5, 30], [-1.5, 30], [-2, 16], [-9, 10]], 0.02, -0.01);
  k.floor(edge, -2.2, -10, 2.2, -7.5, 0.015);
  for (const [a, b, c, d] of [[-9, -10, -9, 10], [9, -10, 9, 10], [-9, 10, -2, 16], [9, 10, 6, 16], [-2, 16, -1.5, 28], [6, 16, 5.5, 28]]) { const L = Math.hypot(c - a, d - b); k.box(edge, 0.3, 0.05, L, (a + c) / 2, 0, (b + d) / 2, { ry: Math.atan2(c - a, d - b), b: 0.01 }); }
  k.floor(k.m('asphalt', '#5a5a5c'), -200, 30, 200, 40, 0.0);
  for (const z of [29, 41]) k.floor(k.m('sidewalk'), -200, z - 1, 200, z + 1, 0.03);
  k.decal('oil', [2, 0.012, 2.5], [0, 1, 0], { size: 1.2, opacity: 0.4 }); k.decal('leaves', [-6, 0.012, 8], [0, 1, 0], { size: 2 });

  // house
  mansion(k, 0, -15, 0, { w: 30, d: 10, garage: true });
  G.bed(k, -9, -9.9, -3, -8.9, ['#f8f4f0', '#e8a0b0']); G.bed(k, 3, -9.9, 7.2, -8.9, ['#f8f4f0', '#c8a0e0']);
  k.box(edge, 6.2, 0.25, 0.15, -6, 0, -8.9); k.box(edge, 4.4, 0.25, 0.15, 5.1, 0, -8.9);
  for (const s of [-1, 1]) F.put(k, 'topiary', s * 2.4, -9.4, 0, {}, 1.1);
  G.bed(k, -15, -11.9, -9.5, -10.2, ['#f8f4f0', '#f0c060']);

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
    k.crowd(8, { kind: 'wedding', area: [-20, -8, -16, 0], seed: 2 });
  }
  return { env: wed ? { sun: { az: 235, el: 16 } } : { sun: { az: 215, el: 34 } } };
});
