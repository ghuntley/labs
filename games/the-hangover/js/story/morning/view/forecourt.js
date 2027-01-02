// The Palace forecourt: porte-cochère over the drive at z 3, doors north, Victory and her chariot on a pedestal to the south-east.
import { place } from '../arch/kit.js';
import * as F from '../arch/furn.js';
import { skyline, tower, parkedCar } from '../arch/city.js';
import * as D from '../arch/dress.js';
import * as G from '../arch/green.js';
import { SERIF, text } from '../arch/art.js';
import { monument as MON } from '../places.js';

const PI = Math.PI;

export const build = place(async (k, { variant, def }) => {
  const night = k.night, eve = k.dusk || night, r = k.rand, hasMattress = variant === 'mattress' || def.env?.mattress;
  const white = k.m('limestone', '#ece6da', { dirt: 0.2 }), trim = k.m('plaster', '#f0ece4'), marble = k.m('marble', '#eeeae2'), gold = k.m('gold');
  const gilt = k.m('gold', '#c8a050', { rough: 0.4 }), warm = k.glow('#ffd8a0', eve ? 2.4 : 1.0);

  // ground
  k.floor(k.m('asphalt', '#55565a', { wear: 0.4 }), -120, -10, 120, 60, -0.01);
  k.floor(k.m('pavers', '#8a8680', { scale: 1.5 }), -40, -1.5, 40, 9, 0.0);
  k.floor(k.m('marble_floor', '#cfc6b8'), -40, -10, 40, -1.5, 0.02);
  k.box(k.m('granite', '#8a8680'), 80, 0.03, 0.3, 0, 0, -1.5, 0);
  if (!k.lite) for (let x = -38; x < 40; x += 4) k.floor(k.c('#b8b0a4', 'matte'), x, -1.3, x + 0.12, 9, 0.004);
  // garden south of the drive
  k.floor(k.m('grass', '#5a7a34'), -40, 10, 40, 40, 0.01); k.box(trim, 80, 0.12, 0.3, 0, 0, 10, 0.02);
  k.floor(k.m('pavers', '#c8b8a0'), 0, 10, 5, 34, 0.02);
  k.lathe(k.m('pavers', '#c8b8a0'), [[7, 0.025], [0, 0.025]], 14, 0, 22, { seg: 40 }); k.lathe(k.m('pavers', '#c8b8a0'), [[9, 0.025], [0, 0.025]], -20, 0, 22, { seg: 40 });
  k.at(8, 0, 15, 0.9, () => k.floor(k.m('pavers', '#c8b8a0'), -1.5, -6, 1.5, 6, 0.022));

  // facade
  k.span(white, -60, 0, -14, 60, 12, -10, 0);
  k.box(trim, 122, 1.0, 5, 0, 12, -12, 0.05); k.box(trim, 121, 0.4, 4.6, 0, 11.4, -12, 0.03);
  F.balustrade(k, -40, -10.2, 40, -10.2, 13, { m: trim, gap: 1.2 });
  k.on('n', -10, 0, () => {
    for (let x = -36; x <= 36; x += 6) {
      const main = Math.abs(x) < 7;
      F.archway(k, trim, main ? 3.6 : 3, main ? 6 : 5.2, x, 0, { t: 0.4, d: 0.35, fill: gilt });
      if (main) { k.glazing(3.4, 3.2, x, 0, 0.05, { n: 4, rows: 1, frame: gold, glass: k.glow('#ffcf90', eve ? 1.4 : 0.7) }); k.box(gold, 3.6, 0.2, 0.1, x, 3.2, 0.06); }
      else { k.box(marble, 0.9, 1.1, 0.6, x, 0, 0.35, 0.03); if (Math.abs(x) < 13) F.put(k, x < 0 ? 'muse' : 'emperor', x, 0.4, 0, { stone: marble }, 1.25, 1.1); else F.put(k, 'urn', x, 0.4, 0, { stone: marble }, 1.3, 1.1); if (eve) k.atlas.halo(x, 2.5, 0.04, 3.5, 5, '#ffc070', 0.5, 0, 0); }
      k.box(trim, 0.9, 11.4, 0.3, x + 3, 0, 0.15, 0.03);
    }
    for (let x = -33; x <= 33; x += 6) if (Math.abs(x) > 26) { k.box(k.c('#2a3440', 'gloss'), 1.8, 2.6, 0.05, x + 3 - 3, 7.6, 0.02, 0); }
    // door furniture, lanterns and banners between the arches
    for (const x of [-6, 0, 6]) {
      k.box(k.m('carpet', '#7a1420'), 3.2, 0.012, 2.2, x, 0.02, 1.3, 0);
      if (!k.lite) for (let i = 0; i < 4; i++) k.box(gold, 0.04, 0.9, 0.05, x - 1.27 + i * 0.85 + (i % 2 ? -0.3 : 0.3), 0.8, 0.14, 0);
      k.box(gilt, 3.6, 0.5, 0.12, x, 3.4, 0.08, 0.01);
      if (!k.lo) for (let i = -4; i <= 4; i++) k.rod(gold, [x, 3.9, 0.06], [x + Math.sin(i * 0.33) * 1.7, 3.9 + Math.cos(i * 0.33) * 1.9, 0.06], 0.03, 4);
    }
    F.sign(k, 'THE PALACE', 3.2, 0.36, 0, 3.65, 0.15, { bg: null, fg: '#5a3a10', f: SERIF, px: [512, 64] });
    const banner = k.atlas.cell('banner', 96, 320, (c, w, h) => { c.fillStyle = '#7a1420'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8b060'; c.lineWidth = 4; c.strokeRect(8, 8, w - 16, h - 16); c.beginPath(); c.arc(w / 2, 90, 28, 0, 7); c.stroke(); text(c, 'P', w / 2, 92, 40, '#e8c070', { f: SERIF }); [...'PALACE'].forEach((ch, i) => text(c, ch, w / 2, 150 + i * 26, 22, '#e8c070', { f: SERIF })); });
    for (let x = -21; x <= 21; x += 6) {
      k.box(gold, 0.08, 0.08, 0.5, x, 3.6, 0.5, 0); k.cyl(k.glow('#ffd8a0', eve ? 3 : 0.9), 0.16, 0.5, x, 3.05, 0.75, { r2: 0.2, seg: 8 }); k.cyl(gold, 0.24, 0.15, x, 3.55, 0.75, { r2: 0.05, seg: 8 });
      if (eve) k.atlas.halo(x, 3.3, 0.32, 2.4, 3, '#ffc070', 0.4, 0, 0);
      if (Math.abs(x) > 4) { k.pic(banner, 0.9, 2.6, x, 5.3, 0.34); k.rod(gold, [x - 0.55, 6.62, 0.36], [x + 0.55, 6.62, 0.36], 0.03); }
    }
    D.mould(k, trim, -40, 40, 0, { kind: 'base', d: 0.12, h: 0.5 });
    D.wearWall(k, -30, 30, 6.6, 0.5, 0.01);
  });
  // towers rising behind
  tower(k, 0, -60, 150, 26, 110, 'cream', { shape: 'curve', ry: PI, neon: '#ffd890' });
  tower(k, -95, -40, 80, 24, 90, 'white', { ry: 0.5, neon: '#ffd890', strips: true }); tower(k, 100, -45, 80, 24, 100, 'sand', { ry: -0.5, neon: '#ffd890' });
  k.box(white, 120, 14, 40, 0, 0, -34, 0);
  k.pic(k.atlas.sign('THE PALACE', { w: 768, h: 128, bg: null, fg: '#e8b850', f: SERIF, glow: '#ffb030' }), 60, 10, 0, 118, -58, 0, { glow: eve ? 3 : 0.4 });

  // porte-cochère: stepped canopy with a bowed front
  const CY = 7.2, edge = x => 8.5 + 3 * Math.cos(x / 28 * PI / 2);
  const outline = (inset) => { const p = [[-28 + inset, -10], [28 - inset, -10]]; for (let i = 0; i <= 16; i++) { const x = 28 - inset - (56 - inset * 2) * i / 16; p.push([x, edge(x) - inset]); } return p; };
  k.slab(trim, outline(0), 1.0, CY); k.slab(white, outline(0.6), 0.5, CY + 1.0); k.slab(trim, outline(-0.25), 0.25, CY + 0.9);
  k.slab(trim, outline(1.2), 0.3, CY - 0.3); k.slab(white, outline(2.4), 0.3, CY - 0.6);
  for (let x = -24; x <= 24; x += 4) for (let z = -7; z <= 6; z += 3.25) { k.box(warm, 2.6, 0.03, 0.5, x, CY - 0.63, z, 0); if (!k.lo) k.box(gilt, 2.8, 0.02, 0.7, x, CY - 0.615, z, 0); }
  if (eve) { const p = outline(-0.05).slice(2); k.tube(k.glow('#ffd890', 3), p.map(([x, z]) => [x, CY + 0.5, z]), 0.08, { seg: 4 }); }
  k.at(0, 0, edge(0) + 0.05, 0, () => F.sign(k, 'THE PALACE', 9, 0.9, 0, CY + 0.48, 0.02, { bg: null, fg: '#c89838', f: SERIF, lit: eve ? 2 : 0.2, px: [768, 80] }));
  for (const x of [-24, -12, 12, 24]) { F.put(k, 'column', x, -1, 0, { stone: marble }, [1.4, (CY - 0.6) / 8, 1.4]); k.ao(x, -1, 2, 2, 0.5); }
  for (const x of [-26, 26]) F.put(k, 'column', x, 8.6, 0, { stone: marble }, [1.2, CY / 8, 1.2]);
  // coffer ribs, dentils and hanging bowls under the canopy
  if (!k.lite) {
    for (let x = -26; x <= 26; x += 4) k.box(trim, 0.3, 0.22, 16, x, CY - 0.82, -1, 0.02);
    for (let z = -8.6; z <= 8; z += 3.25) k.box(trim, 51, 0.2, 0.3, 0, CY - 0.8, z, 0.02);
    if (!k.lo) for (let x = -27; x <= 27; x += 0.9) k.box(trim, 0.4, 0.25, 0.3, x, CY - 0.25, edge(x) - 0.2, 0);
    for (let x = -24; x <= 24; x += 8) { k.cyl(gold, 0.03, 0.5, x + 2, CY - 1.1, -4.5, { seg: 5 }); k.lathe(k.glow('#ffd8a0', eve ? 2.6 : 1.0), [[0, 0], [0.35, 0.15], [0.45, 0.4], [0, 0.45]], x + 2, CY - 1.55, -4.5, { key: 'bowlL', seg: 12 }); }
  }
  for (const x of [-24, -12, 12, 24]) { k.cyl(gilt, 1.02, 0.12, x, 0.36, -1, { seg: 20, open: true }); for (const s of [-1, 1]) D.pot(k, x + s * 1.5, -1.2, 1.3, { m: marble, kind: 'ball', ps: 1.1 }); }

  // valet stand and benches
  F.put(k, 'podium', -4, -3, 0, { wood: k.m('wood_dark', '#3a1a14') }, [1.3, 1.05, 1.2]);
  k.at(-4, 0, -2.62, 0, () => F.sign(k, 'VALET', 0.7, 0.22, 0, 0.62, 0.03, { bg: '#2a1410', fg: '#e8c878', f: SERIF, px: [192, 64] }));
  for (const x of [-9, 8]) { k.box(marble, 2.2, 0.12, 0.6, x, 0.38, -6.6, 0.03); for (const s of [-0.8, 0.8]) k.box(marble, 0.25, 0.38, 0.5, x + s, 0, -6.6, 0.03); }
  for (const x of [-15, -3.2, 3.2, 15, 21, -21]) if (Math.abs(x) > 4) F.put(k, 'topiary', x, -9.2, 0, { stone: marble }, 1.2);
  // brass stanchions
  for (let i = 0; i < 5; i++) { const x = 14 + i * 2; k.cyl(gold, 0.03, 0.95, x, 0, -4); k.cyl(gold, 0.16, 0.04, x, 0, -4); k.ball(gold, 0.05, x, 0.97, -4); if (i < 4) k.tube(k.c('#8a1020', 'cloth'), [[x, 0.9, -4], [x + 1, 0.7, -4], [x + 2, 0.9, -4]], 0.02, { smooth: 6 }); }
  // bell carts, luggage, planters and signs along the walk
  D.bellCart(k, 5.6, -8.7, 0.2); D.bellCart(k, -10.6, -8.6, -0.15); D.bellCart(k, 16.5, -8.6, 0.1);
  for (const [x, z] of [[6.7, -8.9], [4.5, -9.2], [-11.7, -8.8], [17.6, -8.9], [-10.6, -6.9]]) { D.suitcase(k, x, 0.02, z, r() * 3); D.suitcase(k, x + 0.45, 0.02, z + 0.2, r() * 3, null, 0.8); }
  D.duffel(k, -9.4, 0.52, -6.6, 0.2); D.tote(k, 7.2, 0.52, -6.7, 0.3);
  for (const x of [-18, 18]) D.planter(k, x, -2.6, 2.4, 0.8, 0, { m: marble, h: 0.6, colors: ['#e84a6a', '#f8f0e0', '#f0b030'] });
  for (const x of [-8.6, 8.6]) D.planter(k, x, -9.4, 1.6, 0.6, 0, { m: marble, h: 0.6, colors: ['#f8f0e0', '#f0b030'] });
  D.aFrame(k, -5.6, -2.4, 0.3, 'VALET\nPARKING\n$25', { bg: '#3a1410', fg: '#e8c878', m: k.m('wood_dark', '#3a1a14') });
  D.aFrame(k, 3.6, -7.6, -0.3, 'WELCOME\nTO THE\nPALACE', { bg: '#3a1410', fg: '#e8c878', m: k.m('wood_dark', '#3a1a14') });
  k.at(-4, 1.1, -3, 0, () => { D.clipboard(k, 0.2, 0.08, 0, 0.2); k.box(k.c('#222222'), 0.5, 0.5, 0.12, -0.2, -0.2, -0.45, 0); });
  k.at(-2.6, 0, -3.2, 0.2, () => { k.box(k.m('wood_dark', '#3a1a14'), 0.7, 1.5, 0.3, 0, 0, 0, 0.02); if (!k.lite) for (let i = 0; i < 20; i++) k.box(k.c(['#e8c040', '#e8e8e8', '#d84a3a'][i % 3]), 0.05, 0.08, 0.02, -0.24 + (i % 5) * 0.12, 0.9 + (i / 5 | 0) * 0.13, 0.16, 0); });
  for (const x of [-10, 10, -22, 22]) { k.cyl(k.m('brass'), 0.25, 0.9, x, 0.02, -2.2, { seg: 14 }); k.cyl(k.c('#1a1a1a'), 0.2, 0.01, x, 0.92, -2.2, { seg: 12 }); }
  D.stanchions(k, [[-22, -4], [-20, -4], [-18, -4], [-16, -4]]);
  for (const x of [-14, 14, -2, 26]) k.floor(k.c('#e8e0c8', 'matte'), x - 0.06, -1.2, x + 0.06, 0.6, 0.006);
  if (!k.lite) { const v = k.atlas.sign('VALET ONLY', { w: 512, h: 96, bg: null, fg: '#e8dcc0' }); for (const x of [-8, 8]) k.pic(v, 4, 0.75, x, 0.008, 0.2, 0, { rx: -PI / 2 }); }
  for (let x = -30; x <= 30; x += 6) if (Math.abs(x) > 5) D.bollard(k, x, 9.6, '#4a4038');

  // Victory driving her four-horse chariot, high on a stepped pedestal
  const { scale: S, top, face: FACE } = MON, W = 3.7 * S, L = 4.6 * S;
  k.at(MON.x, 0, MON.z, FACE, () => {
    const stone = k.m('limestone', '#e4dccb', { dirt: 0.5 });
    k.box(stone, W + 1.6, 0.3, L + 1.6, 0, 0, 0.2, 0.03); k.box(stone, W + 1.0, 0.3, L + 1.0, 0, 0.3, 0.2, 0.03);
    k.box(marble, W + 0.4, 0.5, L + 0.4, 0, 0.6, 0.2, 0.04);
    k.box(stone, W - 0.3, top - 1.7, L - 0.3, 0, 1.1, 0.2, 0.02);
    k.box(marble, W, 0.2, L, 0, top - 0.6, 0.2, 0.04); k.box(marble, W + 0.4, 0.32, L + 0.4, 0, top - 0.4, 0.2, 0.05);
    // corner pilasters, bronze reliefs and an inscription
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(marble, 0.6, top - 1.7, 0.6, sx * (W / 2 - 0.4), 1.1, 0.2 + sz * (L / 2 - 0.4), 0.03);
    const bronze = k.m('brass', '#7a6a48', { rough: 0.5, wear: 1.5 });
    for (let i = 0; i < 4; i++) k.at(0, 0, 0.2, i * PI / 2, () => {
      const half = (i % 2 ? W : L) / 2 - 0.15, span = (i % 2 ? L : W) - 2.0, y = 1.4, h = top - 2.3;
      k.box(bronze, span, h, 0.06, 0, y, half + 0.02, 0.02); D.surround(k, gilt, 0, y, span, h, 0.08, 0.1, half);
      if (i === 0) F.sign(k, 'VICTORIA', span - 0.6, 0.6, 0, y + h / 2, half + 0.06, { bg: null, fg: '#e0c080', f: SERIF, px: [512, 112] });
      else if (!k.lite) {
        k.torus(gilt, h * 0.32, 0.05, 0, y + h / 2, half + 0.08, { rx: PI / 2, seg: 24 });
        for (const s of [-1, 1]) for (let j = 0; j < 5; j++) k.ball(bronze, 0.16, s * (h * 0.5 + j * 0.28), y + h / 2 + Math.sin(j) * 0.15, half + 0.06, [1.3, 0.8, 0.4], 8);
        k.ball(gilt, h * 0.14, 0, y + h / 2, half + 0.06, [1, 1, 0.4], 12);
      }
    });
    const carved = k.mt('marble', '#f2eee6', { rough: 0.55, dirt: 0.6, wear: 0.8 }), gild = k.mt('gold', '#e0b060', { rough: 0.35 });
    if (!k.piece('victory', 0, top, 0, 0, { stone: carved, gold: gild }, S)) {
      const m = k.c('#eeeae2', 'matte');
      for (const x of [-1.32, -0.45, 0.45, 1.32]) { k.box(m, 0.6 * S, 0.8 * S, 1.8 * S, x * S, top + 0.8 * S, 1.0 * S, 0); k.box(m, 0.3 * S, 0.8 * S, 0.4 * S, x * S, top + 1.5 * S, 1.9 * S, 0); }
      k.box(m, 1.6 * S, 1.2 * S, 1.4 * S, 0, top + 0.5 * S, -1.1 * S, 0); k.box(m, 0.6 * S, 2.4 * S, 0.4 * S, 0, top + 1.1 * S, -1.15 * S, 0); k.box(m, 4 * S, 1.2 * S, 0.1, 0, top + 3 * S, -1.7 * S, 0);
    }
    // uplights around the foot
    for (const [x, z] of [[-W / 2 - 1.3, -1.5], [-W / 2 - 1.3, 2], [W / 2 + 1.3, 0], [0, L / 2 + 1.6]]) { k.cyl(k.c('#2a2a2a', 'metal'), 0.18, 0.2, x, 0, z, { seg: 10 }); if (eve) k.cyl(k.glow('#ffe0b0', 3), 0.14, 0.01, x, 0.2, z, { seg: 10 }); }
    if (eve) { k.light([-W / 2 - 3, 1, 2], '#ffe0b0', 90, 22, { at: [0, top + 3, 0], angle: 0.6, pri: 15 }); k.light([1, 1, L / 2 + 4], '#ffd8a0', 70, 22, { at: [0, top + 3, 0], angle: 0.6, pri: 8 }); k.light([W / 2 + 3, 1, -2], '#c8d8ff', 40, 20, { at: [0, top + 3, 0], angle: 0.6 }); }
  });
  const hand = MON.grip;
  let mattress = null, lift = 0, liftTo = 0;
  if (hasMattress) {
    mattress = k.object(() => {
      // a king mattress folded over the hand, with its sheet hanging loose
      const tick = k.m('linen', '#f2eee6', { dirt: 0.4, double: true }), pipe = k.c('#b8a888', 'cloth');
      const bend = x => -0.4 * (x / 1.1) ** 2 - (x > 0 ? 0.2 * x : 0);
      const surf = (dy, inset = 0) => (u, v) => { const x = (u - 0.5) * (2.2 - inset), z = (v - 0.5) * (2.5 - inset); return [x, bend(x) + dy + 0.03 * Math.sin(u * 20) * Math.sin(v * 24), z]; };
      const T = surf(0.17), B = surf(-0.17);
      k.grid(tick, 16, 16, (u, v) => T(u, 1 - v), 2.2, 2.5); k.grid(tick, 16, 16, B, 2.2, 2.5);
      for (const [f, flip] of [[t => [t, 0], 0], [t => [t, 1], 1], [t => [0, t], 1], [t => [1, t], 0]]) {
        const side = (u, v) => { const [a, b] = f(flip ? 1 - u : u), p = B(a, b), q = T(a, b), bulge = Math.sin(v * PI) * 0.04; return [p[0] * (1 + bulge), p[1] + (q[1] - p[1]) * v, p[2] * (1 + bulge)]; };
        k.grid(tick, 12, 3, side, 2.3, 0.34);
        for (const v of [0.05, 0.95]) k.tube(pipe, Array.from({ length: 9 }, (_, i) => side(i / 8, v)), 0.018, { seg: 4 });
      }
      const sheet = k.c('#fafafa', 'cloth');
      k.grid(sheet, 14, 14, (u, v) => { const x = -1.2 + u * 1.5, z = -0.9 + v * 2.6, over = Math.max(0, z - 1.25), hang = Math.max(0, -1.1 - x); const zz = Math.min(z, 1.27), xx = Math.max(x, -1.12); return [xx - over * 0.1 + Math.sin(u * 30) * 0.02, bend(xx) + 0.21 - over * 1.1 - hang * 3 + 0.03 * Math.sin(u * 25 + v * 9), zz + Math.sin(u * 22) * 0.06 * Math.min(1, over * 3)]; }, 1.5, 2.6);
    });
    k.add(mattress);
    const out = MON.at(-1, 0, 0.5), ox = out[0] - MON.x, oz = out[2] - MON.z;
    const pose = () => { mattress.position.set(hand[0] + ox * (0.3 + lift * 2.2), hand[1] - 0.3 + lift * 1.9, hand[2] + oz * (0.3 + lift * 2.2)); mattress.rotation.set(-0.3 + lift * 0.2, FACE + 0.3 + lift * 0.6, 0.38 - lift * 0.3, 'YXZ'); };
    pose(); k.tick(dt => { if (lift !== liftTo) { lift += Math.sign(liftTo - lift) * Math.min(Math.abs(liftTo - lift), dt * 0.25); pose(); } });
    k.cues.lift = v => { liftTo = v; if (!v) { lift = 0; pose(); } };
    // the work zone
    for (const [x, z] of [[12, 16.6], [16, 16.8], [9, 25.5], [19.5, 20], [24, 18.5]]) D.cone(k, x, z);
    D.aFrame(k, 6.2, 13.2, -2.6, 'CAUTION\nWORK\nOVERHEAD', { bg: '#f0c020', fg: '#1a1a1a', border: '#1a1a1a', m: k.c('#e8b020') });
    k.box(k.c('#c02a20', 'gloss'), 0.6, 0.3, 0.3, 12.2, 0.02, 17.6, { ry: 0.4, b: 0.02 }); k.torus(k.c('#c8b080', 'cloth'), 0.3, 0.05, 16.8, 0.07, 18.2, { seg: 14 });
    k.crowd(6, { kind: 'tourist', seed: 21 }, [[3.2, 0, 15.5, 1.0, 'look_out'], [2.6, 0, 16.6, 1.1, 'phone'], [4.0, 0, 24.5, 1.8, 'look_out'], [4.6, 0, 25.6, 2.0, 'talk'], [20, 0, 27.5, -2.3, 'arms_crossed'], [1.8, 0, 21, 1.5, 'hands_hips']]);
  }

  // fountain basin
  k.at(-20, 0, 22, 0, () => {
    k.lathe(marble, [[6, 0], [6.1, 0.6], [6.2, 0.7], [5.6, 0.7], [5.6, 0.2], [0, 0.2]], 0, 0, 0, { seg: 48 });
    k.cyl(k.m('water', '#3a90b0'), 5.6, 0.02, 0, 0.5, 0, { seg: 40 });
    k.lathe(marble, [[1.2, 0.2], [0.8, 1.5], [2.4, 2.2], [2.4, 2.4], [0.5, 2.4], [0.4, 3.4], [1.3, 3.9], [1.3, 4.05], [0, 4.05]], 0, 0, 0, { seg: 24 });
    F.put(k, 'muse', 0, 0, 0.5, { stone: marble }, 1.3, 4.05);
    if (!k.lite && !k.ctx.props?.fx) for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, c = Math.cos(a), s = Math.sin(a); k.tube(k.glass('#e0f4ff', 0.35), [[s * 5, 0.5, c * 5], [s * 4.2, 2.6, c * 4.2], [s * 3, 2.8, c * 3], [s * 2.2, 2.3, c * 2.2]], 0.06, { smooth: 8, seg: 4 }); }
  });
  // planting. Nothing tall stands south-east of the monument, so that it reads against open sky.
  F.hedge(k, -15, 34, 15, 34, 0.9, 1.6); F.hedge(k, 15, 34, 40, 34, 0.9, 1.6); F.hedge(k, -40, 34, -15, 34, 0.9, 1.6);
  for (let i = 0; i < 16; i++) { const x = -60 + i * 8 + r(); if (x > -6 && x < 70) continue; F.put(k, 'cypress', x, 37 + r() * 3, r() * 6, { leaf: k.c('#2e4a24', 'leaf') }, r.range(1.1, 1.6)); }
  for (const [x, z] of [[-8, 14], [-6, 28], [-32, 14], [-34, 30], [-1, 31], [-12, 31], [-40, 20], [-26, 32], [-44, 13], [40, 12]]) F.put(k, 'palm', x, z, r() * 6, {}, r.range(0.9, 1.2));
  for (const [x, z] of [[-50, 24], [-20, 40], [-36, 40], [-56, 16], [-4, 44]]) G.many(k, 'palm2', x, 0, z, r.range(0.9, 1.2));
  for (let i = 0; i < 22; i++) { const a = i / 22 * PI * 2, x = 14 + Math.sin(a) * 5.0, z = 22 + Math.cos(a) * 5.0; if (Math.cos(a + 2.5) > 0.75 || (x > 17 && z < 20)) continue; k.piece('bush', x, 0, z, a, {}, 0.75); if (i % 2) G.blooms(k, Array.from({ length: 5 }, () => [x + r.range(-0.4, 0.4), r.range(0.6, 0.85), z + r.range(-0.4, 0.4)]), i % 4 === 0 ? '#e84a6a' : '#f8f0e0', 0.16); }
  for (const [x0, x1] of [[-38, -26], [-24, -12], [-9, -1], [22, 38]]) { G.bed(k, x0, 10.6, x1, 12.2, ['#e84a6a', '#f8f0e0', '#f0b030'], { n: 0.9 }); }
  for (const z of [14, 20, 26]) for (const x of [-0.6, 5.6]) if (!(x > 5 && z > 15)) { k.box(marble, 0.7, 0.9, 0.7, x, 0, z, 0.03); F.put(k, 'urn', x, z, 0, { stone: marble }, 0.9, 0.9); G.blooms(k, Array.from({ length: 8 }, () => [x + r.range(-0.3, 0.3), 1.9 + r() * 0.2, z + r.range(-0.3, 0.3)]), '#e84a6a', 0.18); }
  for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; if (a > 0.6 && a < 2.2) continue; G.many(k, 'bush', -20 + Math.sin(a) * 7.6, 0, 22 + Math.cos(a) * 7.6, 1.1); }
  for (const x of [-30, -10, 20, 34]) F.put(k, 'postlamp', x, 12.8, 0, { shade: k.glow('#ffe0b0', eve ? 3 : 0.5) });
  for (const [x, z, a] of [[-11, 20, -PI / 2], [-20, 13.6, 0], [24, 27, -2.2]]) { k.at(x, 0, z, a, () => { k.box(marble, 2.2, 0.12, 0.6, 0, 0.38, 0, 0.03); for (const s of [-0.8, 0.8]) k.box(marble, 0.25, 0.38, 0.5, s, 0, 0, 0.03); }); }
  // a low garden wall and clipped parterre closing the south side
  k.box(white, 160, 1.6, 0.6, 0, 0, 40, 0); k.floor(k.m('grass', '#5a7a34'), -120, 10, 120, 60, -0.005);
  for (let x = -36; x <= 36; x += 6) G.many(k, 'bush', x, 0, 32.4, 1.3);
  // parked cars along the far ends of the drive
  for (const [x, z, c, t] of [[-30, 7.5, '#e8e8e8', 'luxury'], [-22, 7.6, '#1a1a1e', 'suv'], [-15.5, 7.6, '#e8b020', 'taxi'], [30, 7.6, '#b0b4b8', 'luxury'], [36.5, 7.6, '#1a2a4a', 'suv'], [44, 4, '#7a1a1a'], [-46, 3, '#d8a020'], [-36, -0.2, '#5a5e64'], [33, -0.2, '#f0f0f0', 'van']]) parkedCar(k, x, z, PI / 2, c, 0, t);
  if (eve) { // strings of light over the garden and along the far wall
    for (let x = -60; x <= 60; x += 10) { k.cyl(k.c('#2a2a2a', 'metal'), 0.06, 4, x, 0, 39.5, { seg: 5 }); F.stringLights(k, [x, 4, 39.5], [x + 10, 4, 39.5], 0.8, 16, x % 20 ? '#ffd090' : '#ff90c0'); }
    for (let x = -24; x <= 24; x += 8) D.sheen(k, x, 3, 3, 9, '#ffc880', 0.1);
  }
  for (let i = 0; i < 8; i++) k.decal('oil', [r.range(-30, 30), 0.005, r.range(1, 7)], [0, 1, 0], { size: r.range(0.8, 1.8), opacity: 0.35 });

  const open = (x, z) => { const a = Math.atan2(x - MON.x, z - MON.z); return !eve && a > -0.5 && a < 1.9; };
  skyline(k, { y: -0.3, x: 0, z: 0, seed: 5, near: 260, clear: 200, lx: -260, lz: 420, skip: open, heroes: [[-160, 300, 90, 24, 110, 'gold', 'curve'], [-330, 260, 80, 24, 130, 'white', 'y'], [330, 20, 90, 24, 100, 'blue', 'slab'], [-300, 120, 80, 24, 120, 'bronze', 'slab'], [260, -200, 80, 24, 120, 'rose', 'curve']] });

  if (eve) { for (const x of [-16, 0, 16]) k.light([x, 6, 1], '#ffd098', 60, 24, { pri: 50 }); k.light([0, 3, -8], '#ffc080', 20, 12); }
  else k.light([0, 6, 0], '#fff0e0', 25, 26);
  k.crowd(10, { kind: 'tourist', area: [-30, -8, -13, -4.5], seed: 7 }); k.crowd(10, { kind: 'tourist', area: [13.5, -8, 30, -4.8], seed: 8 });
  k.crowd(8, { kind: 'tourist', seed: 9 }, [[-9.2, 0.02, -6.5, 0.2, 'sit_talk', 0.5], [-8.4, 0.02, -6.5, -0.3, 'sit', 0.5], [-7.2, 0.02, -7.6, 2.6, 'phone'], [10.8, 0.02, -7.8, -0.6, 'talk'], [10.2, 0.02, -7.2, 2.4, 'listen'], [-5.2, 0.02, -8.2, 0.8, 'idle'], [-12.5, 0, 9.3, 2.8, 'arms_crossed'], [2.5, 0, 29, 2.9, 'walk']]);
  k.crowd(4, { kind: 'tourist', dress: 'valet', seed: 10 }, [[-3.4, 0.02, -9.4, 0, 'idle'], [3.4, 0.02, -9.4, 0, 'hands_hips'], [-14, 0.02, -2.4, 0.4, 'idle'], [15, 0.02, -2.6, -0.4, 'arms_crossed']]);
  return {
    env: { shadowRange: 60, looks: { vegas_day: { sky: 'clear', skySat: 1.35, skyK: 0.8, skyTint: [0.78, 0.94, 1.18], sun: { az: 290, el: 46, power: 3.8 }, sat: 0.95, contrast: 1.12, fog: { density: 0.0004 }, haze: 0.002, glare: 0 } } },
  };
}, { more: ['assets/morning/victory.glb'] });
