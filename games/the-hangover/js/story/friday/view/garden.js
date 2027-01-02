// The Garner back garden being dressed for the wedding. House south (face z 16), aisle north to the arbor at z -12.
import { place } from '../../morning/arch/kit.js';
import * as F from '../../morning/arch/furn.js';
import * as G from '../../morning/arch/green.js';
import * as D from '../../morning/arch/dress.js';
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
  // programmes on seats and sashes on the aisle chairs
  if (!k.lo) for (const s of [-1, 1]) for (let row = 0; row < 7; row++) for (let i = 0; i < 9; i++) {
    const x = s * (2.1 + i * 0.72), z = -6.5 + row * 1.15;
    if ((i + row) % 2) k.box(k.c('#f8f4ea', 'matte'), 0.14, 0.006, 0.2, x, 0.5, z, { ry: r.range(-0.3, 0.3), b: 0 });
    if (i < 3) k.box(k.c('#e8c8c0', 'cloth'), 0.44, 0.12, 0.03, x, 0.68, z + 0.24, 0);
  }
  // chairs waiting on dollies
  for (const [x, z, a] of [[7.6, 4.6, 0.2], [8.6, 5.4, -0.3], [-7.8, 4.8, 0.4]]) { k.box(k.c('#5a5e64', 'metal'), 0.7, 0.08, 1.3, x, 0.12, z, { ry: a, b: 0 }); for (let j = 0; j < 2; j++) D.chairStack(k, x + Math.sin(a) * (j - 0.5) * 0.6, z + Math.cos(a) * (j - 0.5) * 0.6, a, 7, '#f4f1ea'); }

  // arbor
  k.at(0, 0, -12, 0, () => {
    for (const s of [-1, 1]) for (const d of [-0.3, 0.3]) k.box(white, 0.12, 2.8, 0.12, s * 1.8, 0, d, 0.01);
    const arc = (R, d) => Array.from({ length: 13 }, (_, i) => { const a = i / 12 * PI; return [Math.cos(a) * R, 2.8 + Math.sin(a) * R * 0.5, d]; });
    for (const d of [-0.3, 0.3]) k.tube(white, arc(1.8, d), 0.06);
    if (!k.lite) for (let i = 1; i < 12; i++) { const a = arc(1.8, -0.45)[i]; k.rod(white, a, [a[0], a[1], 0.45], 0.03, 4); }
    G.garland(k, [[-1.8, 0.3, 0.4], [-1.85, 1.6, 0.4], ...arc(1.8, 0.4).reverse().slice(0, 10), [1.2, 3.3, 0.4]], { colors: petals, size: 0.22 });
    for (const s of [-1, 1]) k.drape(k.c('#fbf8f2', 'cloth'), 0.7, 2.8, s * 1.55, 0, 0, { tie: 0.6, side: s, amp: 0.04 });
  });
  for (const [x, z] of [[-2.5, -12.8], [3.4, -12.2], [-1.6, -8.2], [1.6, -8.2], [-4.4, 8.4], [6.4, 8.4]]) F.put(k, 'pomander', x, z, r() * 3, { petal: k.c('#fbf6f0', 'leaf') });
  // lighter stands of blossom down the aisle and around the arbor
  const stand = (x, z, h = 1.7, s = 0.8) => { k.cyl(white, 0.16, 0.05, x, 0, z, { seg: 10 }); k.cyl(white, 0.035, h, x, 0, z, { seg: 6 }); k.cyl(white, 0.12, 0.12, x, h - 0.1, z, { r2: 0.2, seg: 10 }); G.posy(k, x, h + 0.25 * s, z, 0.42 * s, ['#fffaf4', '#f6c8d2', '#fffaf4']); };
  for (const z of [-5.9, -1.3]) for (const s of [-1, 1]) stand(s * 1.55, z, 0.75, 0.6);
  for (const s of [-1, 1]) { stand(s * 4.6, -12.6, 2.1, 1.1); stand(s * 5.8, -11.6, 1.4, 0.9); stand(s * 4.2, 12.4, 1.8, 0.9); D.flowerBuckets(k, s * 4.2, -10.6, 4, petals); }
  // lanterns and candles along the runner
  for (let z = -9.5; z < 9; z += 1.75) for (const s of [-1, 1]) { const x = s * 1.15; k.cyl(k.c('#e8eef0', 'gloss'), 0.07, 0.22 + (Math.round(z) % 2 ? 0.1 : 0), x, 0, z, { seg: 8 }); k.cyl(k.c('#f8f0dc', 'matte'), 0.045, 0.12, x, 0.005, z, { seg: 6 }); }
  // blossom hung over the aisle from lines strung between the trees
  for (const z of [-9, -3, 3]) {
    const P = t => [-11.5 + 22 * t, 6.8 - 1.2 * 4 * t * (1 - t), z];
    if (!k.lite) k.tube(k.c('#d8d4c8'), Array.from({ length: 11 }, (_, i) => P(i / 10)), 0.012, { seg: 3 });
    for (const s of [0, 1]) k.cyl(white, 0.07, 6.9, P(s)[0], 0, z, { seg: 6 });
    for (let i = 2; i < 9; i++) { const [x, y] = P(i / 10), d = 0.7 + ((i * 7 + z + 20) % 5) * 0.22, s = 0.2 + (i % 3) * 0.05; k.rod(k.c('#f0ece4'), [x, y, z], [x, y - d, z], 0.006, 3); G.posy(k, x, y - d - s * 0.8, z, s * 1.1, ['#fffaf4', '#f6c8d2']); }
  }
  // great shade trees framing the lawn
  G.tree(k, 'oak', -11.5, -13.5, 1.7); G.tree(k, 'oak', 10.5, -13.5, 1.6); G.tree(k, 'oak', -23, 2, 1.8); G.tree(k, 'oak', 23, -4, 1.8); G.tree(k, 'tree', -22.5, 12, 1.6); G.tree(k, 'oak', 22.5, 10, 1.5);
  // ceremony extras: quartet chairs, music stands, a step ladder and spare blooms
  for (let i = 0; i < 3; i++) { const x = -7.5 + i * 0.9, z = -10.5 - (i % 2) * 0.4; k.rep('chair', chair, x, 0, z, 0.6 - i * 0.3); k.cyl(k.c('#222222', 'metal'), 0.01, 1.1, x + 0.3, 0, z + 0.7, { seg: 4 }); k.box(k.c('#222222'), 0.45, 0.3, 0.01, x + 0.3, 1.05, z + 0.7, { rx: -0.4, ry: 0.4, b: 0 }); }
  k.soft(k.c('#7a3a1a', 'gloss'), 0.4, 1.1, 0.2, -8.3, 0, -10.8, 0.08);
  D.stepLadder(k, 3.9, -13.4, -0.6); D.flowerBuckets(k, 6.8, -12.8, 6, petals); D.flowerBuckets(k, -12.8, 3.2, 5); D.flowerBuckets(k, -12.9, 9.2, 5, petals); D.flowerBuckets(k, -16.5, 1.5, 6);
  for (const [x, z] of [[-15.6, 8.8], [-12.9, 13.6], [-17.2, 8.6]]) { F.cardboard(k, x, 0, z, 0.7, 0.45, 0.5, r()); F.cardboard(k, x + 0.05, 0.45, z, 0.55, 0.35, 0.45, r()); }
  for (let i = 0; i < 6; i++) k.cyl(k.c(petals[i % 3], 'cloth'), 0.06, 0.05, -13.7, 0.9, 4.7 + i * 0.6, { seg: 8 });
  // cocktail tables and a second run of florals on the west lawn
  for (const [x, z] of [[-12.2, -3.6], [-12.4, 0.6], [-16.8, 3.0]]) { k.lathe(k.c('#f4f0e8', 'cloth'), [[0.3, 0], [0.08, 0.6], [0.36, 1.05], [0.36, 1.08], [0, 1.08]], x, 0, z, { key: 'cock', seg: 14 }); D.budVase(k, x, 1.08, z, '#f8d0d8'); if (!k.lite) for (let i = 0; i < 3; i++) D.wineGlass(k, x + Math.sin(i * 2) * 0.2, 1.08, z + Math.cos(i * 2) * 0.2, '#ecd890'); }
  for (const [x, z] of [[-17, -12.5], [-16.5, -4.2], [-9.5, -14.6], [8.6, -14.8], [-17.2, 6.5]]) { D.pot(k, x, z, 1.6, { m: stone, kind: 'bush', ps: 0.9, colors: '#f4c0c8' }); }
  stand(-13, -12.5, 1.8, 1); stand(-12.2, -11.6, 1.3, 0.8); stand(-11.6, 9.6, 1.6, 0.9);
  k.at(-13.2, 0, -1.6, 0.4, () => { k.box(k.c('#5a5e64', 'metal'), 0.7, 0.06, 1.2, 0, 0.15, 0, 0); k.rod(k.c('#5a5e64', 'metal'), [-0.3, 0.2, -0.6], [-0.3, 1.0, -0.6], 0.015); k.rod(k.c('#5a5e64', 'metal'), [0.3, 0.2, -0.6], [0.3, 1.0, -0.6], 0.015); k.rod(k.c('#5a5e64', 'metal'), [-0.3, 1.0, -0.6], [0.3, 1.0, -0.6], 0.015); D.folded(k, 0, 0.21, 0.25, 6, ['#f8f4ec', '#e8dcd0'], 0.6, 0.5); D.folded(k, 0, 0.21, -0.3, 4, ['#e8c8c0', '#f8f4ec'], 0.6, 0.5); });
  // gift and guest-book table
  D.trestle(k, -15.5, -1.5, PI / 2, 3.5, 1.0, { cloth: linen, fill: 'gift', gap: 0.4 });
  for (let i = 0; i < 6; i++) D.giftBox(k, -14.6 + r() * 0.3, 0, -3 + i * 0.6, r.range(0.3, 0.45), null, r());
  D.aFrame(k, -3.4, 8.6, 0.3, 'Tracy\n&\nDoug', { bg: '#f8f4ea', fg: '#6a5a48', m: white });
  D.aFrame(k, 10.6, -3.2, -1.2, 'Find\nYour\nSeat', { bg: '#f8f4ea', fg: '#6a5a48', m: white });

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
  // marquee over the reception
  k.at(14.6, 0, -1.5, 0, () => {
    const W = 8.4, L = 25, cl = k.c('#f8f5ee', 'cloth');
    for (let i = 0; i <= 5; i++) for (const s of [-1, 1]) { const z = -L / 2 + i * L / 5; k.cyl(white, 0.06, 3.2, s * W / 2, 0, z, { seg: 6 }); if (i < 5) { D.swag(k, cl, [s * W / 2, 3.2, z], [s * W / 2, 3.2, z + L / 5], 0.25, 0.35); F.stringLights(k, [-W / 2, 3.2, z], [W / 2, 3.2, z + L / 5], 0.5, 14); } }
    for (const s of [-1, 1]) { k.grid(cl, 1, 10, (u, v) => [s * W / 2 * (1 - u), 3.2 + u * 1.8 - Math.sin(v * 5 * PI) ** 2 * 0.12, -L / 2 + v * L], 4, L); k.box(cl, 0.03, 0.3, L, s * W / 2, 2.95, 0, 0); }
    for (const s of [-1, 1]) k.ext(cl, [[-W / 2, 0], [W / 2, 0], [0, 1.8]], 0.03, 0, 3.2, s * L / 2);
    k.drape(cl, L, 3.0, W / 2, 0.1, 0, { ry: PI / 2, folds: 40, amp: 0.06 });
  });
  for (const [x, z] of [[16, -11], [16.2, -2.5], [16.2, 4.6]]) {
    F.put(k, 'banquet', x, z, 0, { linen });
    k.at(x, 0.765, z, 0, () => { D.budVase(k, 0, 0, 0, '#f8d0d8'); for (let i = 0; i < 3; i++) F.candle(k, Math.sin(i * 2.1) * 0.2, 0, Math.cos(i * 2.1) * 0.2, 0.12 + i * 0.04); });
    if (!k.lite) for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; F.plate(k, x + Math.sin(a) * 0.58, 0.765, z + Math.cos(a) * 0.58); D.wineGlass(k, x + Math.sin(a + 0.3) * 0.45, 0.765, z + Math.cos(a + 0.3) * 0.45, '#e8dcb0'); if (i % 4 !== 1) k.rep('chair', chair, x + Math.sin(a) * 1.2, 0, z + Math.cos(a) * 1.2, a + PI); }
  }
  // cake, crates and coolers waiting for the caterers
  D.trestle(k, 12.6, -11.5, 0, 1.6, 0.8, { cloth: linen });
  for (let i = 0; i < 4; i++) k.cyl(k.c('#fbf8f0'), 0.32 - i * 0.07, 0.16, 12.6, 0.765 + i * 0.16, -11.5, { seg: 16 });
  G.blooms(k, [[12.6, 1.45, -11.5], [12.85, 1.1, -11.3], [12.4, 0.95, -11.25]], '#f4b0c0', 0.08);
  D.cooler(k, 11.6, 9.8, 0.3, '#e8e8e8'); D.cooler(k, 17.2, 9.5, 1.2, '#c8ccd0');
  for (let i = 0; i < 4; i++) { k.box(k.c('#8a6a48', 'matte'), 0.5, 0.32, 0.36, -15.6 + (i % 2) * 0.1, (i >> 1) * 0.32, -5.6 - (i % 2) * 0.45, 0.01); }
  D.top(k, 'bar', -14, 1.1, -8, 3.6, 0.6, { ry: PI / 2, gap: 0.35, fill: 0.6 });
  k.at(-16.6, 0, -8, PI / 2, () => F.shelves(k, 3, 1.9, 0, { kind: 'bottles', m: white, n: 4 }));
  for (const [x, z] of [[13, -6], [14, 1], [13, 8]]) {
    F.put(k, 'banquet', x, z, 0, { linen });
    F.on(k, 'flowers', x, 0.765, z, r() * 6, { petal: k.c('#fbf4f0', 'leaf'), petal2: k.c('#f0c0a0', 'leaf') }, 0.8);
    if (!k.lite) for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; F.plate(k, x + Math.sin(a) * 0.58, 0.765, z + Math.cos(a) * 0.58); k.piece('glassw', x + Math.sin(a + 0.3) * 0.45, 0.765, z + Math.cos(a + 0.3) * 0.45); if (i % 2 && !(i === 6 && z === 1)) k.rep('chair', chair, x + Math.sin(a) * 1.25, 0, z + Math.cos(a) * 1.25, a + PI); }
  }
  k.box(white, 0.9, 1.05, 4, -14, 0, -8, 0.02); k.box(k.m('wood_light'), 1.05, 0.05, 4.15, -14, 1.05, -8, 0.01);
  k.at(-13.55, 0, -8, PI / 2, () => k.panels(white, -2, 2, 0.15, 0.95, 0, 1));
  k.clutter('bar', [[-14, 1.1, -9.5], [-14.1, 1.1, -9.2], [-13.9, 1.1, -8.8], [-14, 1.1, -7], [-14.1, 1.1, -6.6], [-13.9, 1.1, -6.3]]);
  F.on(k, 'bucket', -14, 1.1, -8); F.cardboard(k, -15.4, 0, -9, 0.6, 0.4, 0.4, 0.3); F.cardboard(k, -15.4, 0.4, -9, 0.5, 0.35, 0.4, 0.1); F.cardboard(k, -15.5, 0, -7.2, 0.6, 0.4, 0.4, -0.2);

  // the terrace: welcome drinks, café tables, loungers and pots
  D.trestle(k, 8, 14.6, PI, 3.5, 0.9, { cloth: linen });
  if (!k.lite) { for (let i = 0; i < 18; i++) D.wineGlass(k, 6.6 + (i % 9) * 0.16, 0.765, 14.45 + (i / 9 | 0) * 0.2, '#ecd890'); for (let i = 0; i < 3; i++) D.carafe(k, 8.5 + i * 0.25, 0.765, 14.6, ['#f0d860', '#f0a0a0', '#d8e8c0'][i]); D.budVase(k, 9.4, 0.765, 14.6, '#ffffff'); }
  for (const [x, z] of [[-6.5, 13.2], [11.5, 12.5]]) { F.put(k, 'rtable', x, z, 0, { stone: k.m('marble', '#e8e4dc') }, [0.9, 1, 0.9]); for (const a of [0.5, 2.6, 4.4]) F.put(k, 'cchair', x + Math.sin(a), z + Math.cos(a), a + PI, { iron: white, cloth: k.c('#d8c8b0', 'cloth'), cloth2: white }); D.top(k, 'home', x, 0.76, z, 0.6, 0.5, { gap: 0.3 }); }
  F.put(k, 'umbrella', 11.5, 12.5, 0, { cloth: k.c('#f4f0e6', 'cloth'), cloth2: k.c('#e8dcc8', 'cloth') });
  for (const x of [-2.6, 2.6, -6.5, -11]) D.pot(k, x, 15.3, 1.2, { m: stone, kind: 'bush', ps: 0.8, colors: '#f4b0c0' });
  for (const s of [-1, 1]) for (const x of [5.5, 10]) D.planter(k, s * x, 10, 2.4, 0.6, 0, { m: stone, h: 0.45, colors: petals });
  // crew at work
  const crew = [[7.0, 0, 3.6, 2.6, 'carry'], [9.0, 0, 4.2, -1.8, 'idle'], [-7.0, 0, 4.0, -2.4, 'carry'], [14.6, 0, -4.4, 2.2, 'write'], [14.8, 0, 6.4, 0.8, 'carry'], [17.4, 0, -8.8, -2.4, 'idle'], [-15.2, 0, -8.2, 1.57, 'write'], [-14.4, 0, -3.8, -2.6, 'carry'], [4.6, 0, -13.6, -1.2, 'look_out'], [7.4, 0, 13.7, 0.2, 'write'], [-6.2, 0, -9.6, 2.8, 'talk'], [12.6, 0, -10.6, PI, 'idle']];
  k.crowd(6, { kind: 'street', dress: 'staff', seed: 41 }, crew.filter((_, i) => i % 2)); k.crowd(6, { kind: 'street', seed: 42 }, crew.filter((_, i) => !(i % 2)));

  // enclosure
  F.hedge(k, -20, -17, 20, -17, 2.6, 1.2); F.hedge(k, -19.5, -17, -19.5, 17, 2.6, 1.2); F.hedge(k, 19.5, -17, 19.5, 17, 2.6, 1.2);
  G.bed(k, -18.5, -16.3, -4, -15, petals, { n: 0.9, s: 1.3 }); G.bed(k, 4, -16.3, 18.5, -15, petals, { n: 0.9, s: 1.3 });
  G.bed(k, 17.6, -14, 18.8, 12, ['#ffffff', '#c8b0e8'], { n: 0.8, s: 1.3 }); G.bed(k, -18.8, -14, -17.6, 9, ['#ffffff', '#f0b0a0'], { n: 0.8, s: 1.3 });
  for (const x of [-12, -6, 6, 12]) G.tree(k, 'cypress', x, -15.6, 0.8);
  for (let i = 0; i < 20; i++) { const a = -2 + i / 19 * 4, d = 26 + r() * 8; G.many(k, i % 3 ? 'tree' : 'oak', Math.sin(a) * d, 0, -Math.cos(a) * d, r.range(1.5, 2.3)); }
  for (let i = 0; i < 30; i++) { const a = i / 30 * PI * 2, d = 45 + r() * 40; G.many(k, i % 5 ? 'far' : 'palm2', Math.sin(a) * d, 0, Math.cos(a) * d, r.range(1.3, 2)); }
  mountains(k, { r: 1400, h: 180, seed: 3, low: '#8a8468', color: '#6a6a60' });
  k.clutter('garden', [-18, -15, 18, 10], { density: 0.12, only: ['grass', 'leaves'], avoid: [[-9, -14, 9, 11]] });
  k.clutter('wedding', [-1.6, -10, 1.6, 4], { density: 0.6, only: ['petals'], y: 0.016 });
  return { env: { sun: { az: 120, el: 32 }, fog: { density: 0.0012 }, sat: 1.05, contrast: 1.12, sky: 'clear', skySat: 1.0, exposure: -0.2 } };
});
