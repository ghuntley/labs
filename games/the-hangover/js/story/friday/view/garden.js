// The Garner back garden being dressed for the wedding. House south (face z 16), aisle north to the arbor at z -12.
import { place } from '../../morning/arch/kit.js';
import * as F from '../../morning/arch/furn.js';
import * as G from '../../morning/arch/green.js';
import { mansion } from '../../morning/arch/house.js';
import { carProxy, mountains } from '../../morning/arch/city.js';
import { text, SERIF } from '../../morning/arch/art.js';

const PI = Math.PI;

export const build = place(async k => {
  const r = k.rand, white = k.c('#f4f1ea'), linen = k.m('linen', '#f2eee6'), stone = k.m('limestone', '#d8ccb4');
  const petals = ['#fffaf4', '#f6d6dc', '#f8e8c8'];

  k.floor(k.m('grass'), -200, -200, 200, 200, 0);
  // terrace and aisle runner
  k.floor(k.m('pavers', '#c8b8a0', { scale: 1.4 }), -14, 10.5, 14, 16, 0.012);
  k.box(stone, 28.2, 0.04, 0.25, 0, 0, 10.5, 0.01);
  k.floor(k.m('carpet', '#ece6da'), -0.9, -11, 0.9, 10.5, 0.015);
  k.floor(k.c('#e8e2d6'), -3, -13.5, 3, -11, 0.015);
  for (let i = 0; i < 14; i++) k.decal('petals', [r.range(-0.8, 0.8), 0.017, r.range(-10, 6)], [0, 1, 0], { size: 1 });

  mansion(k, 0, 21, PI, { w: 34, d: 10, french: true });
  for (const s of [-1, 1]) { G.bed(k, s < 0 ? -17 : 14.2, 14.6, s < 0 ? -14.2 : 17, 15.9, petals); for (const x of [4, 9, 13]) { F.put(k, 'urn', s * x, 15.3, 0, { stone }, 0.9); G.tree(k, 'ball', s * x, 15.3, 1.1, { y: 1.2 }); } }
  // a pergola over part of the terrace
  for (const x of [-13, -8.5]) k.box(white, 0.3, 3, 0.3, x, 0, 11, 0.02);
  k.box(white, 5.4, 0.25, 0.2, -10.75, 3, 11); if (!k.lite) for (let x = -13.3; x <= -8.2; x += 0.5) k.box(white, 0.08, 0.18, 5.4, x, 3.25, 13.4, 0);
  G.vines(k, -13.3, -8.5, 3.1, 10.85, 0.9);

  // rows of chairs, the back rows still being set out
  const chair = () => { if (!k.piece('wchair', 0, 0, 0, 0, { white, linen: k.c('#efe9dc', 'matte') })) k.box(white, 0.4, 0.9, 0.4, 0, 0, 0, 0); };
  for (const s of [-1, 1]) for (let row = 0; row < 9; row++) for (let i = 0; i < 9; i++) {
    const x = s * (2.1 + i * 0.72), z = -6.5 + row * 1.15;
    if (row > 6 && i > (s > 0 ? 3 : 5) - (row - 7) * 2) continue;
    k.rep('chair', chair, x + r.range(-0.02, 0.02), 0, z, PI + r.range(-0.04, 0.04));
    if (i === 0 && row % 2 === 0 && !k.lite) { G.blooms(k, [[x - s * 0.28, 0.85, z], [x - s * 0.3, 0.75, z + 0.05], [x - s * 0.26, 0.9, z - 0.06]], petals[row % 3], 0.13); k.box(k.c('#f0d8dc', 'cloth'), 0.04, 0.4, 0.01, x - s * 0.28, 0.4, z, 0); }
  }
  for (let i = 0; i < 5; i++) k.piece('wchair', 9.6 + (i % 2) * 0.5, 0, 2.6 + i * 0.12, 0.3, { white });

  // arbor
  k.at(0, 0, -12, 0, () => {
    for (const s of [-1, 1]) for (const d of [-0.3, 0.3]) k.box(white, 0.12, 2.8, 0.12, s * 1.8, 0, d, 0.01);
    const arc = (R, d) => Array.from({ length: 13 }, (_, i) => { const a = i / 12 * PI; return [Math.cos(a) * R, 2.8 + Math.sin(a) * R * 0.5, d]; });
    for (const d of [-0.3, 0.3]) k.tube(white, arc(1.8, d), 0.06);
    if (!k.lite) for (let i = 1; i < 12; i++) { const a = arc(1.8, -0.45)[i]; k.rod(white, a, [a[0], a[1], 0.45], 0.03, 4); }
    G.garland(k, [[-1.8, 0.3, 0.4], [-1.85, 1.6, 0.4], ...arc(1.8, 0.4).reverse().slice(0, 10), [1.2, 3.3, 0.4]], { colors: petals, size: 0.22 });
    for (const s of [-1, 1]) k.drape(k.c('#fbf8f2', 'cloth'), 0.7, 2.8, s * 1.55, 0, 0, { tie: 0.6, side: s, amp: 0.04 });
  });
  for (const [x, z] of [[-3.2, -11.5], [3.4, -12.2], [-1.5, 4.2], [1.5, 4.2], [-1.5, -8], [1.5, -8]]) F.put(k, 'pomander', x, z, r() * 3, { petal: k.c('#fbf6f0', 'leaf') });

  // florist's trestle
  F.table(k, 4, 1.1, 0.9, -14, 6, PI / 2, { top: k.m('wood_light') });
  for (let i = 0; i < 6; i++) { const z = 4.4 + i * 0.65; if (i % 2) F.on(k, 'flowers', -14.1, 0.9, z, r() * 6, { petal: k.c('#fbf4f0', 'leaf'), petal2: k.c('#f0a8b8', 'leaf') }, 0.9); else { k.cyl(k.c('#a8b0b4', 'metal'), 0.16, 0.3, -13.8, 0.9, z, { r2: 0.2 }); G.blooms(k, Array.from({ length: 8 }, () => [-13.8 + r.range(-0.15, 0.15), 1.3 + r() * 0.15, z + r.range(-0.15, 0.15)]), r.pick(['#f8c8d0', '#ffffff', '#f4b080']), 0.12); } }
  for (let i = 0; i < 8; i++) { const x = -15.2 - r() * 0.8, z = 3.5 + i * 0.7; k.cyl(k.c('#2a2a2a'), 0.15, 0.35, x, 0, z, { r2: 0.2 }); G.blooms(k, Array.from({ length: 6 }, () => [x + r.range(-0.15, 0.15), 0.7 + r() * 0.2, z + r.range(-0.15, 0.15)]), r.pick(['#ffffff', '#f4b0c0', '#f8d080', '#e88a9a']), 0.15); k.cyl(k.c('#4a6a2a'), 0.1, 0.4, x, 0.3, z, { seg: 5 }); }

  // florist van
  k.at(-16.3, 0, 11.6, PI / 2, () => {
    carProxy(k, 0, 0, 0, '#f2f0ea', 0, 'van');
    const logo = k.atlas.cell('floral', 384, 160, (c, w, h) => { c.fillStyle = '#f2f0ea'; c.fillRect(0, 0, w, h); text(c, 'Rosalind', w / 2, 62, 72, '#b04a6a', { f: SERIF, style: 'italic' }); text(c, 'F L O R A L', w / 2, 122, 30, '#5a6a4a', { w: 600 }); });
    for (const s of [-1, 1]) k.pic(logo, 2.4, 1.0, s * 1.01, 1.45, -0.9, s * PI / 2);
  });

  // reception tables and bar
  for (const [x, z] of [[13, -6], [14, 1], [13, 8]]) {
    F.put(k, 'banquet', x, z, 0, { linen });
    F.on(k, 'flowers', x, 0.765, z, r() * 6, { petal: k.c('#fbf4f0', 'leaf'), petal2: k.c('#f0c0a0', 'leaf') }, 0.8);
    if (!k.lite) for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; F.plate(k, x + Math.sin(a) * 0.58, 0.765, z + Math.cos(a) * 0.58); k.piece('glassw', x + Math.sin(a + 0.3) * 0.45, 0.765, z + Math.cos(a + 0.3) * 0.45); if (i % 2 && !(i === 6 && z === 1)) k.rep('chair', chair, x + Math.sin(a) * 1.25, 0, z + Math.cos(a) * 1.25, a + PI); }
  }
  k.box(white, 0.9, 1.05, 4, -14, 0, -8, 0.02); k.box(k.m('wood_light'), 1.05, 0.05, 4.15, -14, 1.05, -8, 0.01);
  k.at(-13.55, 0, -8, PI / 2, () => k.panels(white, -2, 2, 0.15, 0.95, 0, 1));
  k.clutter('bar', [[-14, 1.1, -9.5], [-14.1, 1.1, -9.2], [-13.9, 1.1, -8.8], [-14, 1.1, -7], [-14.1, 1.1, -6.6], [-13.9, 1.1, -6.3]]);
  F.on(k, 'bucket', -14, 1.1, -8); F.cardboard(k, -15.4, 0, -9, 0.6, 0.4, 0.4, 0.3); F.cardboard(k, -15.4, 0.4, -9, 0.5, 0.35, 0.4, 0.1); F.cardboard(k, -15.5, 0, -7.2, 0.6, 0.4, 0.4, -0.2);

  // enclosure
  F.hedge(k, -20, -17, 20, -17, 2.6, 1.2); F.hedge(k, -19.5, -17, -19.5, 17, 2.6, 1.2); F.hedge(k, 19.5, -17, 19.5, 17, 2.6, 1.2);
  G.bed(k, -18.5, -16.3, -4, -15, petals, { n: 0.9, s: 1.3 }); G.bed(k, 4, -16.3, 18.5, -15, petals, { n: 0.9, s: 1.3 });
  G.bed(k, 17.6, -14, 18.8, 12, ['#ffffff', '#c8b0e8'], { n: 0.8, s: 1.3 }); G.bed(k, -18.8, -14, -17.6, 9, ['#ffffff', '#f0b0a0'], { n: 0.8, s: 1.3 });
  for (const x of [-12, -6, 6, 12]) G.tree(k, 'cypress', x, -15.6, 0.8);
  for (let i = 0; i < 14; i++) { const a = -2 + i / 13 * 4, d = 27 + r() * 8; G.tree(k, i % 3 ? 'tree' : 'oak', Math.sin(a) * d, -Math.cos(a) * d, r.range(1.3, 1.9)); }
  for (let i = 0; i < 30; i++) { const a = i / 30 * PI * 2, d = 45 + r() * 40; G.many(k, i % 5 ? 'far' : 'palm2', Math.sin(a) * d, 0, Math.cos(a) * d, r.range(1.3, 2)); }
  mountains(k, { r: 1400, h: 180, seed: 3, low: '#8a8468', color: '#6a6a60' });
  k.clutter('garden', [-18, -15, 18, 10], { density: 0.12, only: ['grass', 'leaves'], avoid: [[-9, -14, 9, 11]] });
  k.clutter('wedding', [-1.6, -10, 1.6, 4], { density: 0.6, only: ['petals'], y: 0.016 });
  return { env: { sun: { az: 120, el: 34 }, fog: { density: 0.0012 }, sat: 1.05, sky: 'clear', skySat: 0.9, exposure: -0.15 } };
});
