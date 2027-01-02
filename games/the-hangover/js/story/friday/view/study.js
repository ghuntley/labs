// Sid's study, pressed into service as a fitting room. x -5..5, z -4..4.
import { place } from '../../morning/arch/kit.js';
import * as F from '../../morning/arch/furn.js';
import { outside } from '../../morning/arch/house.js';

const PI = Math.PI;

export const build = place(async k => {
  const H = 3.4;
  const green = k.m('lacquer', '#1f3a36', { rough: 0.45, coat: 0.3 }), green2 = k.m('plaster', '#24403a'), wood = k.m('wood_dark', '#3a2216'), brass = k.m('brass');
  const ceil = k.m('plaster', '#a89c88'), tartan = k.m('fabric', '#7a5a30'), plaid = k.m('curtain', '#8a7448', { relief: false });

  const wins = [{ side: 'n', at: -2.6, w: 1.5, y0: 0.7, h: 2.8 }, { side: 'e', at: -1.6, w: 1.6, y0: 0.7, h: 2.8 }];
  k.room(green2, -5, -4, 5, 4, H, { floor: k.m('wood_floor', '#6a4630'), base: green, bh: 0.2, crown: green, wains: green, wh: 0.65, frame: green, fw: 0.12, doors: [...wins, { side: 's', at: 2.8, w: 1.6, h: 2.5 }] });
  F.coffers(k, green, -5, -4, 5, 4, H, 4, 3, { panel: ceil, d: 0.2, bw: 0.22 });
  k.on('n', -4, -2.6, () => F.win(k, 0, 0.7, 1.5, 2.1, { frame: green, n: 3, rows: 4, t: 0.04, curtain: plaid, ch: 3.1, cw: 0.6 }));
  k.on('e', 5, -1.6, () => F.win(k, 0, 0.7, 1.6, 2.1, { frame: green, n: 3, rows: 4, t: 0.04, curtain: plaid, ch: 3.1, cw: 0.6 }));
  // hall beyond the door
  k.room(k.m('plaster', '#d8ccb0'), 1.2, 4.2, 4.4, 7, 3, { skip: 'n', floor: k.m('parquet'), ceil });
  k.span(k.m('plaster', '#d8ccb0'), 1.2, 0, 4.2, 2.0, 3, 4.22, 0); k.span(k.m('plaster', '#d8ccb0'), 3.6, 0, 4.2, 4.4, 3, 4.22, 0); k.span(k.m('plaster', '#d8ccb0'), 2, 2.5, 4.2, 3.6, 3, 4.22, 0);
  k.floor(k.m('wood_floor', '#6a4630'), 2, 4, 3.6, 4.2);
  k.on('s', 7, 2.8, () => F.picture(k, k.atlas.art(3, 'land'), 1.2, 0.9, 0, 1.6));
  for (const s of [-1, 1]) k.at(2.8 + s * 0.8, 0, 4.1, s * 1.3, () => F.doorLeaf(k, 0.8, 2.5, -s * 0.4, { m: green, left: s > 0 }));
  k.light([2.8, 2.5, 5.6], '#ffe0b0', 8, 6);

  // library wall
  k.on('w', -5, -0.5, () => {
    F.counter(k, 6, 0, { h: 0.85, d: 0.48, body: green, top: wood, handle: brass });
    k.at(0, 0.85, 0, 0, () => F.shelves(k, 6, 2.3, 0, { m: green, d: 0.34, n: 5, y0: 0, real3d: true }));
    k.box(green, 6.1, 0.12, 0.42, 0, 3.15, 0.2, 0.02);
    for (const x of [-2.4, 0, 2.4]) { k.rod(brass, [x, 3.2, 0.4], [x, 3.25, 0.7], 0.01); k.box(brass, 0.4, 0.05, 0.08, x, 3.2, 0.7); k.box(k.glow('#ffd8a0', 2), 0.36, 0.01, 0.05, x, 3.19, 0.7, 0); }
    F.on(k, 'bust', -1.6, 0.85, 0.3, 0.3, {}, 0.7); F.on(k, 'vase', 1.2, 0.85, 0.3, 0, { ceramic: k.c('#3a5a8a', 'gloss') }); F.books(k, 2.2, 0.85, 0.3, 4);
  });
  k.on('n', -4, 0.8, () => F.shelves(k, 1.0, 3.0, 0, { m: green, d: 0.3, real3d: true }));

  // three-way fitting mirror
  k.at(-0.8, 0, -3.85, 0, () => {
    for (const [x, a, w] of [[0, 0, 0.9], [-0.72, 0.6, 0.6], [0.72, -0.6, 0.6]]) k.at(x, 0, x ? 0.17 : 0, a, () => F.mirror(k, w, 2.0, 0, 1.15, { frame: k.m('gold') }));
  });

  // desk
  F.put(k, 'desk', 2.8, -3.0, 0, { wood, leather: k.m('leather', '#1e3a2a') }, [1.08, 1, 1.05]);
  F.lamp(k, 3.6, 0.8, -3.2, { kind: 'lamp2', power: 5 });
  F.books(k, 2.0, 0.8, -3.1, 3); k.clutter('office', [[2.5, 0.8, -2.9], [3.1, 0.8, -2.8]], { only: ['stack', 'pen'] });
  // globe
  k.cyl(brass, 0.08, 0.02, 2.1, 0.8, -2.75); k.ball(k.c('#b8a070'), 0.14, 2.1, 1.0, -2.75, null, 14); k.torus(brass, 0.16, 0.008, 2.1, 1.0, -2.75, { rx: PI / 2 });
  k.on('n', -4, 2.9, () => { F.picture(k, k.atlas.art(1, 'portrait'), 1.1, 1.4, 0, 2.05, { t: 0.09 }); k.box(brass, 0.5, 0.05, 0.1, 0, 2.95, 0.2); k.atlas.halo(0, 2.3, 0.06, 1.6, 1.6, '#ffc890', 0.25, 0, 0, 13); });
  for (const x of [1.75, 4.05]) k.on('n', -4, x, () => F.picture(k, k.atlas.art(x > 3 ? 2 : 1, 'photo'), 0.4, 0.5, 0, 1.8, { frame: wood, mat: true }));

  // seating
  F.rug(k, 4.4, 3.4, -0.8, 0.6, k.m('carpet_plush', '#6a2a24'), 0, k.m('carpet', '#a88a58'));
  F.put(k, 'sofa2', -1.5, 3.4, PI, { cloth: k.m('leather', '#6a3a20'), cloth2: tartan }, [1.08, 1, 1]);
  k.on('s', 4, -1.5, () => F.picture(k, k.atlas.art(0, 'land'), 1.8, 1.1, 0, 1.9, { t: 0.08 }));
  F.put(k, 'wingchair', -2.6, 1.2, 1.9, { leather: k.m('upholstery', '#8a6a40') });
  F.put(k, 'stable', -3.4, -3.0, 0, { wood }); F.lamp(k, -3.4, 0.6, -3.0, { kind: 'lamp2', power: 5, s: 1.2 });
  F.put(k, 'stable', -3.3, 3.5, 0, { wood }); F.on(k, 'flowers', -3.3, 0.6, 3.5, 0, { petal2: k.c('#e8c060', 'leaf') }, 0.8);
  F.lamp(k, 0.4, 0, 3.6, { kind: 'flamp', power: 4 });

  // garment rack and tailoring odds
  F.garments(k, 1.9, 4.55, 1.0, -PI / 2);
  k.on('e', 5, 3.0, () => { F.picture(k, k.atlas.art(4, 'photo'), 0.5, 0.4, -0.3, 1.7, { frame: wood, mat: true }); F.picture(k, k.atlas.art(1, 'photo'), 0.5, 0.4, 0.35, 1.7, { frame: wood, mat: true }); });
  k.soft(k.m('leather_black'), 0.6, 0.32, 0.32, 4.5, 0, -0.8, 0.08, { ry: 1.4 }); // Doug's bag
  k.torus(k.c('#222222'), 0.12, 0.012, 4.5, 0.32, -0.8, { rx: PI / 2, ry: 1.4, arc: PI });
  k.piece('chandelier', -0.5, H, 0, 0, { shade: k.glow('#ffd8a0', 2.5) }, 0.6);
  k.light([-0.5, 2.6, 0], '#ffd8a8', 7, 9, { pri: 20 }); k.light([2.5, 2.6, -1.5], '#ffd8a8', 4, 7);
  for (const x of [-4, 1.2]) k.on('s', 4, x, () => F.sconce(k, 0, 1.9));
  k.shaft([-2.6, 2.4, -4], [-1.2, 0, -0.8], [1.4, 1.8], '#ffe8c8', 0.6);
  outside(k, { near: 12 });
  return { env: { sun: { az: 335, el: 32 }, ceiling: H, ambient: 0.4, exposure: -0.45, contrast: 1.16, vignette: 0.5 } };
});
