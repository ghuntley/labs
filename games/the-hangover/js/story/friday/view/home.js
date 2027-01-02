// Stu and Melissa's home. Living room x -5..2 with the sofa against the south window; bedroom x 2.2..7.
import { place } from '../../morning/arch/kit.js';
import * as F from '../../morning/arch/furn.js';
import * as D from '../../morning/arch/dress.js';
import * as T from '../../morning/arch/cloth.js';
import { outside } from '../../morning/arch/house.js';
import { parkedCar } from '../../morning/arch/city.js';

const PI = Math.PI;

export const build = place(async k => {
  const H = 2.9;
  const wall = k.m('drywall', '#8fa3ad', { wear: 1.3, dirt: 1.1 }), wall2 = k.m('drywall', '#c8c0b0', { wear: 1.3, dirt: 1.1 }), trim = k.c('#f2efe8'), oak = k.m('wood_light', '#b08050', { wear: 1.2 }), floor = k.m('wood_floor', '#8a6444', { rough: 0.32, wear: 1.3 });
  const ceil = k.m('plaster', '#eeece6'), sofa = k.m('upholstery', '#5e4636');
  const O = { base: trim, crown: trim, frame: trim, ceil, floor, t: 0.1, fo: { d: 0.2 }, each: (k, len, runs) => {
    for (const [a, b, low] of runs) { D.mould(k, trim, a, b, 0, { kind: 'base', d: 0.04, h: 0.17 }); if (!low) { D.mould(k, trim, a, b, 0.88, { kind: 'rail', d: 0.035, h: 0.05 }); D.wearWall(k, a, b, H, 0.7, 0.006); } }
    D.mould(k, trim, 0, len, H - 0.14, { kind: 'crown', d: 0.13, h: 0.14 });
  } };
  k.room(wall, -5, -4, 2, 4, H, { ...O, doors: [{ side: 'e', at: 1.0, w: 1.6, h: 2.3 }, { side: 's', at: -1.8, w: 3.2, y0: 0.75, h: 2.4 }, { side: 'n', at: -1.7, w: 1.8, y0: 0.9, h: 2.3 }] });
  k.room(wall2, 2.2, -4, 7, 4, H, { ...O, doors: [{ side: 'w', at: 1.0, w: 1.6, h: 2.3 }, { side: 'n', at: 3.4, w: 1.4, y0: 0.9, h: 2.3 }] });
  k.floor(floor, 2, 0.2, 2.2, 1.8);

  const shade = k.m('fabric', '#c8b48c', { double: true });
  k.on('s', 4, -1.8, () => { F.win(k, 0, 0.75, 3.2, 1.65, { n: 3, curtain: k.m('linen', '#e6dcc8'), ch: 2.65, cw: 0.6 }); k.box(shade, 3.2, 0.4, 0.04, 0, 2.0, -0.02, 0.01); });
  k.on('n', -4, -1.7, () => F.win(k, 0, 0.9, 1.8, 1.4, { n: 2, curtain: k.m('linen', '#e6dcc8'), ch: 2.55, cw: 0.5 }));
  k.on('n', -4, 3.4, () => F.win(k, 0, 0.9, 1.4, 1.4, { n: 2, blinds: 'h', drop: 0.6, open: 0.5 }));
  k.on('n', -4, -3.8, () => F.wallDoor(k, 0, { m: k.m('wood_dark', '#5a3a24'), frame: trim }));
  k.box(k.m('carpet', '#6a5a48'), 1.0, 0.015, 0.6, -3.8, 0, -3.5, 0);

  // living room
  F.rug(k, 3.4, 2.6, -1.8, 1.2, k.m('carpet_plush', '#b8a890'), 0, k.m('carpet', '#7a6a58'));
  F.put(k, 'sofa2', -1.8, 2.65, PI, { cloth: sofa, cloth2: k.m('fabric', '#d8ccb4') }, [1.1, 1.05, 1.05]);
  const dots = k.atlas.cell('dots', 128, 128, (c, w, h) => { c.fillStyle = '#e8dcc4'; c.fillRect(0, 0, w, h); c.strokeStyle = '#6a4a34'; c.lineWidth = 7; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.beginPath(); c.arc(16 + i * 32, 16 + j * 32, 11, 0, 7); c.stroke(); } });
  for (const s of [-1, 1]) k.at(-1.8 + s * 0.95, 0.45, 2.85, PI - s * 0.3, () => { k.soft(k.c('#e0d4bc', 'cloth'), 0.42, 0.42, 0.12, 0, 0, 0, 0.05, { rx: -0.25 }); k.pic(dots, 0.34, 0.34, 0, 0.2, 0.012, 0, { rx: -0.25 }); });
  F.table(k, 1.3, 0.7, 0.45, -1.8, 1.0, 0, { top: oak, leg: oak });
  F.books(k, -2.2, 0.45, 1.05, 2); F.mug(k, -1.35, 0.45, 0.9, '#c86a40'); F.candle(k, -1.5, 0.45, 1.2, 0.08);
  // console behind the sofa
  k.box(oak, 2.4, 0.04, 0.35, -1.8, 0.72, 3.65); for (const s of [-1, 1]) k.box(oak, 0.04, 0.72, 0.3, -1.8 + s * 1.1, 0, 3.65);
  F.put(k, 'branches', 0.2, 3.5, 0, { petal2: k.c('#8a3a20', 'leaf') }, 0.85);
  F.put(k, 'armchair', -3.9, 1.6, 1.9, { cloth: k.m('upholstery', '#c8bca4'), cloth2: k.m('fabric', '#4a6a7a') });
  F.lamp(k, -4.5, 0, 3.2, { kind: 'flamp', power: 4 });
  // bookcase with a gap for the guidebook
  k.on('w', -5, -0.5, () => { F.shelves(k, 2.2, 1.8, 0, { m: oak, d: 0.4, n: 4, y0: 0.1 }); k.box(oak, 0.5, 0.03, 0.3, -0.2, 0.97, 0.52, 0.005); F.on(k, 'vase', 0.6, 1.8, 0.2, 0, { ceramic: k.c('#c87a40', 'gloss') }, 0.8); });
  F.put(k, 'dresser', 0.8, -3.7, 0, { wood: oak, stone: oak }, [0.8, 1.05, 1]);
  k.on('n', -4, 0.8, () => F.picture(k, k.atlas.art(0), 1.0, 0.75, 0, 1.75, { frame: k.c('#222222'), mat: true }));
  F.on(k, 'orchid', 0.25, 0.91, -3.7, 0, {}, 0.8);
  // kitchenette on the east wall
  k.on('e', 2, -1.6, () => {
    F.counter(k, 2.8, 0, { body: oak, top: k.m('granite', '#6a6a68'), upper: true, d: 0.6 });
    k.quad(k.m('tile_white', '#6a8a98', { scale: 0.5 }), 2.8, 0.58, 0, 0.92, 0.005);
    k.box(k.m('steel'), 0.5, 0.01, 0.36, -0.5, 0.92, 0.32, 0); k.tube(k.m('chrome'), [[-0.5, 0.92, 0.1], [-0.5, 1.2, 0.1], [-0.5, 1.2, 0.25]], 0.012);
    k.box(k.c('#222222', 'gloss'), 0.25, 0.35, 0.3, 0.8, 0.92, 0.25, 0.02); F.mug(k, 0.4, 0.92, 0.4); F.mug(k, 0.5, 0.92, 0.3, '#4a6a7a');
    k.lathe(k.c('#e8e0d0', 'gloss'), [[0, 0], [0.08, 0], [0.16, 0.08], [0.15, 0.08], [0, 0.01]], 0.05, 0.92, 0.35, { key: 'bowl' }); for (let i = 0; i < 4; i++) k.ball(k.c(i % 2 ? '#e08a20' : '#a02a20'), 0.04, (i % 2) * 0.08, 0.99, 0.32 + (i >> 1) * 0.07, null, 8);
  });
  for (const [x, z] of [[-1.8, 1.0], [0.6, -1.5]]) F.pendant(k, x, H, z, { drop: 0.35, power: 8 });
  k.on('e', 2, 2.9, () => { F.picture(k, k.atlas.art(1, 'photo'), 0.5, 0.6, -0.35, 1.6, { frame: oak, mat: true }); F.picture(k, k.atlas.art(3, 'photo'), 0.5, 0.6, 0.35, 1.6, { frame: oak, mat: true }); });
  for (const x of [-4.2, 0.7]) k.on('s', 4, x, () => F.sconce(k, 0, 1.8, { k: 1.2 }));

  // bedroom
  F.put(k, 'bed', 5.65, -1.6, -PI / 2, { wood: oak, cloth2: k.m('fabric', '#5a7484'), linen: k.m('linen', '#f0ece4') }, [0.92, 1, 1]);
  k.soft(k.m('upholstery', '#8a8070'), 0.12, 1.3, 2.2, 6.93, 0, -1.6, 0.04);
  for (const z of [-3.2, 0.0]) { F.put(k, 'nstand', 6.7, z, -PI / 2, { wood: oak }); F.lamp(k, 6.7, 0.6, z, { power: z < 0 ? 4 : 0 }); }
  k.on('e', 7, -1.6, () => F.picture(k, k.atlas.art(1), 1.6, 0.7, 0, 1.95, { frame: oak }));
  F.rug(k, 2.6, 3.0, 5.0, -1.6, k.m('carpet_plush', '#a8b0b4'));
  F.put(k, 'dresser', 4.5, 3.7, PI, { wood: oak, stone: oak }, [1, 1.05, 1]);
  k.on('s', 4, 4.5, () => { k.box(oak, 1.4, 0.9, 0.04, 0, 1.2, 0.02, 0.015); k.mirror(() => k.quad(k.m('mirror'), 1.3, 0.8, 0, 1.25, 0.043), { priority: 2 }); });
  // open wardrobe
  k.at(7, 0, 1.8, -PI / 2, () => {
    k.box(oak, 1.8, 2.2, 0.03, 0, 0, 0.015, 0); for (const s of [-1, 1]) k.box(oak, 0.04, 2.2, 0.55, s * 0.88, 0, 0.275); k.box(oak, 1.8, 0.04, 0.55, 0, 2.16, 0.275); k.box(oak, 1.8, 0.1, 0.55, 0, 0, 0.275);
    k.rod(k.m('chrome'), [-0.86, 1.9, 0.28], [0.86, 1.9, 0.28], 0.012);
    for (let i = 0; i < 6; i++) k.piece('suit', -0.75 + i * 0.13, 1.9, 0.28, PI / 2, { cloth: k.c(['#c8b898', '#6a7a8a', '#e8e4dc', '#8a5a4a', '#4a5a4a', '#d8c8b0'][i], 'cloth') }, 0.85);
    k.box(oak, 0.7, 0.03, 0.5, 0.5, 1.07, 0.3, 0.005); F.stack(k, 0.55, 0.1, 0.3, 4, ['#8a7a6a', '#5a6a7a'], 0.4, 0.35, 0.07);
  });
  k.piece('garment', 6.1, 0.64, -1.2, 0.4, { cloth: k.c('#6a8aa8', 'cloth') }, 0.7);
  F.downlight(k, 4.6, H, -0.5); k.down(4.6, 2.7, -0.5, '#fff0dc', 12, 8);
  k.shaft([-1.8, 2.2, 4], [-1.2, 0, 0.8], [2.6, 1.4], '#fff0d8', 0.5);

  // ---- lived-in detail
  D.wearFloor(k, -5, -4, 2, 4, 0.8); D.wearFloor(k, 2.2, -4, 7, 4, 0.8);
  // entry: hooks, shoe rack, keys, post
  k.on('w', -5, -2.9, () => {
    D.coatHooks(k, 0, 1.75, 4, ['#6a5a48', '#3a4a5a', '#a04a3a', '#c8b898']);
    k.box(oak, 1.0, 0.03, 0.32, 0, 0.42, 0.17); for (const s of [-0.47, 0.47]) k.box(oak, 0.03, 0.42, 0.3, s, 0, 0.17, 0); k.box(oak, 0.94, 0.02, 0.3, 0, 0.15, 0.17, 0);
    for (let i = 0; i < 8; i++) k.soft(k.c(['#2a2420', '#2a2420', '#e8e4dc', '#e8e4dc', '#a02a2a', '#a02a2a', '#7a5a3a', '#7a5a3a'][i]), 0.09, 0.08, 0.25, -0.38 + i * 0.108, i < 8 && (i >> 2) ? 0.17 : 0.0, 0.17, 0.03);
    D.tote(k, 0.2, 0.45, 0.17, 0.2); D.paperStack(k, -0.25, 0.45, 0.17, 3, 0.2);
    D.lightSwitch(k, -0.75, 1.15, 2);
  });
  k.cyl(k.c('#3a4a5a', 'gloss'), 0.12, 0.5, -4.7, 0, -3.75); k.rod(k.c('#222222'), [-4.7, 0.3, -3.75], [-4.65, 0.9, -3.7], 0.03); k.rod(k.c('#a02a2a'), [-4.72, 0.3, -3.72], [-4.78, 0.85, -3.78], 0.03);
  // family photos behind the armchair
  k.on('w', -5, 2.2, () => { D.gallery(k, -0.2, 1.75, 1.9, { frame: oak, i: 2 }); D.outlet(k, 0.9); });
  k.on('w', -5, -0.5, () => { D.basket(k, -0.6, 1.8, 0.2, 0.18, 0.2); F.books(k, 0.0, 1.8, 0.2, 3); D.photoFrame(k, -0.25, 1.8, 0.25, 0.3, 1); D.succulent(k, 0.95, 1.8, 0.2, 1.3); });
  // coffee table and console
  D.magazine(k, -1.95, 0.45, 0.85, 0.4, 1); D.magazine(k, -1.92, 0.46, 0.87, 0.1, 3); k.box(k.c('#1a1a1a', 'gloss'), 0.05, 0.02, 0.18, -1.45, 0.45, 0.75, { ry: 0.5, b: 0 });
  k.box(oak, 1.15, 0.02, 0.55, -1.8, 0.12, 1.0, 0); F.books(k, -2.1, 0.14, 1.0, 3); D.basket(k, -1.5, 0.14, 1.0, 0.16, 0.16);
  D.top(k, 'home', -1.8, 0.76, 3.65, 2.2, 0.25, { ry: PI, gap: 0.36, fill: 0.9 });
  T.overRail(k, -0.52, 0.66, 2.6, 0.5, { ry: PI / 2, r: 0.1, front: 0.4, back: 0.3, col: '#c8a878', band: '#7a5a40', seed: 3 });
  D.basket(k, -3.5, 0, 2.9, 0.22, 0.35); T.heap(k, -3.5, 0.3, 2.9, 0, { w: 0.5, l: 0.6, heap: 0.12, col: '#8a6a50', seed: 2 });
  k.cyl(oak, 0.24, 0.03, -4.4, 0.52, 0.85, { seg: 14 }); k.cyl(oak, 0.03, 0.52, -4.4, 0, 0.85, { seg: 6 }); k.cyl(oak, 0.16, 0.02, -4.4, 0, 0.85, { seg: 10 });
  F.mug(k, -4.35, 0.55, 0.8, '#4a6a7a'); D.succulent(k, -4.48, 0.55, 0.95);
  D.pot(k, 1.4, 3.5, 0.9, { col: '#d8d0c0', kind: 'fern', ps: 1.2 });
  D.photoFrame(k, 1.25, 0.91, -3.75, -0.3, 0); D.photoFrame(k, 1.45, 0.91, -3.65, -0.6, 4); F.books(k, 0.55, 0.91, -3.8, 2);
  for (const x of [-2.3, -1.7, -1.1]) D.succulent(k, x, 0.92, -4.02, 0.9);
  k.on('n', -4, 0.8, () => { for (const s of [-1, 1]) F.picture(k, D.cell(k, 'cert', s + 1), 0.3, 0.24, s * 0.78, 1.75, { frame: k.c('#222222'), t: 0.025 }); });
  // kitchen: toaster, kettle, jars, pans
  k.on('e', 2, -3.5, () => { k.pic(D.cell(k, 'calendar', 1), 0.4, 0.55, 0, 1.6, 0.008); D.notices(k, 0, 1.1, 2); });
  k.on('e', 2, -1.6, () => {
    k.box(k.m('chrome'), 0.28, 0.18, 0.16, -1.1, 0.92, 0.2, 0.03); for (const s of [-0.04, 0.04]) k.box(k.c('#111111'), 0.2, 0.004, 0.03, -1.1, 1.1, 0.2 + s, 0);
    k.lathe(k.c('#b02a20', 'gloss'), [[0, 0], [0.09, 0], [0.1, 0.1], [0.06, 0.2], [0, 0.21]], 1.15, 0.92, 0.3, { key: 'kettle', seg: 12 });
    for (let i = 0; i < 3; i++) D.jar(k, -0.1 + i * 0.13, 0.92, 0.12, ['#e8d8b0', '#c8a070', '#f0f0e8'][i], 1.2 - i * 0.15);
    D.pumpBottle(k, -0.85, 0.92, 0.1, '#60a060'); k.box(oak, 0.36, 0.02, 0.24, -1.05, 0.92, 0.42, 0.005);
    D.penCup(k, 0.6, 0.92, 0.12); F.bottle(k, 1.28, 0.92, 0.12, false, '#3a4a1a'); F.bottle(k, 1.18, 0.92, 0.1, false, '#3a1008');
    k.rod(k.m('chrome'), [-1.3, 1.4, 0.05], [1.3, 1.4, 0.05], 0.008);
    for (let i = 0; i < 6; i++) { const x = -1.1 + i * 0.42; k.rod(k.c('#888888', 'metal'), [x, 1.4, 0.05], [x, 1.22, 0.05], 0.006, 3); k.cyl(k.c(i % 2 ? '#333333' : '#b87333', 'metal'), 0.05, 0.01, x, 1.18, 0.05, { rx: PI / 2, seg: 10 }); }
    k.box(k.glow('#fff0d0', 1.5), 2.6, 0.01, 0.04, 0, 1.49, 0.25, 0);
    T.overRail(k, 0.35, 0.78, 0.63, 0.3, { front: 0.35, back: 0.05, col: '#e8e0d0', band: '#b04a3a', seed: 1 });
    D.basket(k, -0.8, 2.25, 0.18, 0.16, 0.22); D.basket(k, 0.7, 2.25, 0.18, 0.16, 0.2); F.on(k, 'vase', 0, 2.25, 0.18, 0, { ceramic: k.c('#4a6a7a', 'gloss') }, 0.7);
    D.outlet(k, 0.3, 1.05, 0.006);
  });
  // breakfast table for two
  k.at(-1.7, 0, -2.5, 0, () => {
    k.cyl(oak, 0.5, 0.04, 0, 0.72, 0, { seg: 20 }); k.cyl(oak, 0.05, 0.72, 0, 0, 0, { seg: 8 }); k.cyl(oak, 0.28, 0.03, 0, 0, 0, { seg: 14 }); k.ao(0, 0, 0.9, 0.9, 0.35);
    D.meal(k, -0.25, 0.76, 0.05, PI / 2); D.meal(k, 0.25, 0.76, -0.05, -PI / 2); D.carafe(k, 0, 0.76, -0.28); F.mug(k, 0.05, 0.76, 0.3, '#c86a40'); D.budVase(k, -0.05, 0.76, 0.05);
    F.put(k, 'dchair', -0.72, 0.05, PI / 2 + 0.15, { wood: oak, cloth: k.c('#c8bca4', 'cloth') }); F.put(k, 'dchair', 0.72, -0.05, -PI / 2 - 0.2, { wood: oak, cloth: k.c('#c8bca4', 'cloth') });
  });
  k.on('e', 2, 1.0, () => { D.lightSwitch(k, 1.0, 1.15, 2); D.thermostat(k, -1.0); D.mould(k, trim, -1.0, 1.0, 2.4, { kind: 'cornice', d: 0.08, h: 0.1 }); });
  k.on('s', 4, 1.2, () => D.gallery(k, 0, 1.6, 1.3, { frame: oak, kind: 'land' }));
  D.smoke(k, 0.5, H, 1.5); D.diffuser(k, -3.5, H, -1.5, 0.4);

  // bedroom
  k.on('w', 2.2, -2.0, () => {
    F.tv(k, 1.2, 0, 1.55, { on: false });
    k.box(oak, 1.6, 0.45, 0.4, 0, 0.12, 0.2, 0.01); for (const s of [-0.7, 0.7]) k.box(k.c('#222222'), 0.04, 0.12, 0.3, s, 0, 0.2, 0);
    for (const s of [-0.4, 0.4]) k.box(k.c('#8a6444'), 0.76, 0.38, 0.015, s, 0.155, 0.405, 0.005);
    D.top(k, 'home', 0, 0.57, 0.2, 1.4, 0.25, { gap: 0.35 });
    for (const s of [-1.15, 1.15]) F.picture(k, D.cell(k, 'snap', s > 0 ? 3 : 1), 0.4, 0.5, s, 1.55, { frame: oak, mat: true });
  });
  k.on('w', 2.2, 2.9, () => { F.wallDoor(k, 0.1, { w: 0.9, m: trim, frame: trim }); k.piece('robe', 0.1, 0, 0.06, 0, { linen: T.terry(k, '#d8a8a0') }, [0.8, 0.95, 1.2]); D.lightSwitch(k, 0.8); });
  for (const z of [-3.2, 0.0]) { F.books(k, 6.62, 0.6, z + 0.17, 2); F.tumbler(k, 6.6, 0.6, z - 0.18, '#c8d8dc'); }
  k.box(k.c('#222222'), 0.12, 0.07, 0.08, 6.75, 0.6, 0.2, { ry: -PI / 2, b: 0.01 });
  D.top(k, 'home', 4.95, 0.91, 3.72, 0.9, 0.25, { ry: PI, gap: 0.3, fill: 1 });
  for (let i = 0; i < 4; i++) D.pumpBottle(k, 3.65 + i * 0.09, 0.91, 3.8 - (i % 2) * 0.1, ['#e8c0c8', '#c8d8e8', '#e8d8a0', '#f4f4f0'][i]);
  k.box(k.c('#5a2a3a', 'gloss'), 0.25, 0.1, 0.16, 3.8, 0.91, 3.58, 0.01);
  D.pot(k, 6.3, 3.5, 1.0, { col: '#e8e4dc', kind: 'fern', ps: 1.2 });
  D.basket(k, 2.75, 0, -3.5, 0.24, 0.55); T.heap(k, 2.75, 0.5, -3.5, 1, { w: 0.5, l: 0.6, heap: 0.14, col: '#6a8aa8', seed: 4 });
  k.on('n', -4, 5.3, () => { D.wallShelf(k, 1.3, 0, 1.5, { m: oak }); D.wallShelf(k, 1.3, 0, 2.0, { m: oak, kind: 'study' }); F.picture(k, k.atlas.art(2, 'land'), 0.9, 0.6, 0, 0.95, { frame: oak, mat: true }); });
  k.on('s', 4, 6.2, () => F.picture(k, k.atlas.art(3, 'land'), 0.6, 0.8, 0, 1.9, { frame: oak, mat: true }));
  k.on('s', 4, 2.9, () => { F.picture(k, D.cell(k, 'cert', 1), 0.5, 0.38, 0, 1.7, { frame: k.c('#222222'), mat: true }); F.picture(k, D.cell(k, 'cert', 3), 0.5, 0.38, 0, 1.2, { frame: k.c('#222222'), mat: true }); });
  // half-packed clothes on the bed and in the wardrobe
  T.stack(k, 5.7, 0.62, -2.1, 3, 0.3, { col: '#c8b898', w: 0.32, d: 0.26 }); T.stack(k, 5.75, 0.62, -1.7, 2, -0.2, { col: '#8aa0b8', w: 0.3, d: 0.25 });
  T.heap(k, 6.0, 0.62, -2.3, 1.4, { w: 0.5, l: 0.7, heap: 0.08, col: '#a85a4a', seed: 5 });
  k.at(7, 0, 1.8, -PI / 2, () => {
    for (let i = 0; i < 5; i++) k.soft(k.c(['#2a2420', '#2a2420', '#7a5a3a', '#7a5a3a', '#e8e4dc'][i]), 0.1, 0.09, 0.27, -0.7 + i * 0.14, 0.1, 0.3, 0.03);
    k.box(oak, 0.7, 0.03, 0.5, 0.5, 0.6, 0.3, 0.005); T.stack(k, 0.5, 0.63, 0.3, 4, 0, { col: '#5a6a7a' });
    for (let i = 0; i < 3; i++) k.box(k.c(['#d8ccb8', '#8a6a5a', '#6a7a8a'][i], 'matte'), 0.5, 0.3, 0.4, -0.6 + i * 0.6, 2.2, 0.27, 0.01);
  });
  D.duffel(k, 4.0, 0, -3.5, 0.3, '#5a3a24');
  D.smoke(k, 3.2, H, 1.0);
  k.light([3.6, 2.4, 1.8], '#fff0dc', 6, 6); k.light([-1.8, 2.3, -2.2], '#ffe8cc', 6, 6);

  outside(k, { near: 11, street: -14 });
  parkedCar(k, -3, -11, PI / 2, '#b8c0c8', -0.38);
  return { env: { sun: { az: 195, el: 28 }, ceiling: H, ambient: 0.5, exposure: -0.2, contrast: 1.12, reflect: 1.2, vignette: 0.4, probe: { pos: [-1.5, 1.5, 0], box: [-5, 0, -4, 2, H, 4] } } };
});
