// Stu and Melissa's home. Living room x -5..2 with the sofa against the south window; bedroom x 2.2..7.
import { place } from '../../morning/arch/kit.js';
import * as F from '../../morning/arch/furn.js';
import { outside } from '../../morning/arch/house.js';
import { carProxy } from '../../morning/arch/city.js';

const PI = Math.PI;

export const build = place(async k => {
  const H = 2.9;
  const wall = k.m('drywall', '#8fa3ad'), wall2 = k.m('drywall', '#c8c0b0'), trim = k.c('#f2efe8'), oak = k.m('wood_light', '#b08050'), floor = k.m('wood_floor', '#8a6444');
  const ceil = k.m('plaster', '#eeece6'), sofa = k.m('upholstery', '#5e4636');
  const O = { base: trim, crown: trim, frame: trim, ceil, floor, t: 0.1, fo: { d: 0.2 } };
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
  k.on('s', 4, 4.5, () => F.mirror(k, 1.3, 0.8, 0, 1.65, { frame: oak }));
  k.clutter('home', [[5.1, 0.91, 3.7], [3.8, 0.91, 3.7]], { only: ['toiletries', 'candle'] });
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

  outside(k, { near: 11, street: -14 });
  carProxy(k, -3, -11, PI / 2, '#b8c0c8', -0.38);
  return { env: { sun: { az: 195, el: 28 }, ceiling: H, ambient: 0.6, probe: { pos: [-1.5, 1.5, 0], box: [-5, 0, -4, 2, H, 4] } } };
});
