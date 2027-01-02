// Sid's study, pressed into service as a fitting room. x -5..5, z -4..4.
import { place } from '../../morning/arch/kit.js';
import * as F from '../../morning/arch/furn.js';
import * as D from '../../morning/arch/dress.js';
import { outside } from '../../morning/arch/house.js';

const PI = Math.PI;

export const build = place(async k => {
  const H = 3.4;
  const green = k.m('lacquer', '#1f3a36', { rough: 0.35, coat: 0.5, wear: 1.2 }), green2 = k.m('plaster', '#24403a', { wear: 1.3, dirt: 1 }), wood = k.m('wood_dark', '#3a2216', { wear: 1.3, coat: 0.5 }), brass = k.m('brass', { wear: 1.3 });
  const ceil = k.m('plaster', '#a89c88'), tartan = k.m('fabric', '#7a5a30'), plaid = k.m('curtain', '#4a4a3c', { relief: false });

  const wins = [{ side: 'n', at: -2.6, w: 1.5, y0: 0.7, h: 2.8 }, { side: 'e', at: -1.6, w: 1.6, y0: 0.7, h: 2.8 }];
  k.room(green2, -5, -4, 5, 4, H, { floor: k.m('wood_floor', '#6a4630', { rough: 0.3, wear: 1.4 }), base: green, bh: 0.2, crown: green, wains: green, wh: 0.65, frame: green, fw: 0.12, doors: [...wins, { side: 's', at: 2.8, w: 1.6, h: 2.5 }],
    each: (k, len, runs) => { for (const [a, b, low] of runs) { D.mould(k, green, a, b, 0.68, { kind: 'rail', d: 0.06, h: 0.07 }); D.mould(k, green, a, b, 0, { kind: 'base', d: 0.045, h: 0.22 }); if (!low) { D.wainscot(k, green, a, b, 0.9, 2.85, { pw: 1.3, field: false, back: false, gap: 0.12 }); D.wearWall(k, a, b, 3.2, 0.8, 0.035); } } D.mould(k, green, 0, len, 3.02, { kind: 'crown', d: 0.16, h: 0.18 }); } });
  D.wearFloor(k, -5, -4, 5, 4, 1.0);
  F.coffers(k, green, -5, -4, 5, 4, H, 4, 3, { panel: ceil, d: 0.2, bw: 0.22 });
  k.on('n', -4, -2.6, () => F.win(k, 0, 0.7, 1.5, 2.1, { frame: green, n: 3, rows: 4, t: 0.04, curtain: plaid, ch: 3.1, cw: 0.6 }));
  k.on('e', 5, -1.6, () => F.win(k, 0, 0.7, 1.6, 2.1, { frame: green, n: 3, rows: 4, t: 0.04, curtain: plaid, ch: 3.1, cw: 0.6 }));
  // hall beyond the door
  k.room(k.m('plaster', '#d8ccb0'), 1.2, 4.2, 4.4, 7, 3, { skip: 'n', floor: k.m('parquet'), ceil });
  k.span(k.m('plaster', '#d8ccb0'), 1.2, 0, 4.2, 2.0, 3, 4.22, 0); k.span(k.m('plaster', '#d8ccb0'), 3.6, 0, 4.2, 4.4, 3, 4.22, 0); k.span(k.m('plaster', '#d8ccb0'), 2, 2.5, 4.2, 3.6, 3, 4.22, 0);
  k.floor(k.m('wood_floor', '#6a4630'), 2, 4, 3.6, 4.2);
  k.on('s', 7, 2.8, () => { D.trimRun(k, -1.6, 1.6, 3, { dh: 0.9, dado: k.c('#e8e0cc') }); F.picture(k, k.atlas.art(3, 'land'), 1.2, 0.9, 0, 1.8); F.put(k, 'console', 0, 0.3, 0, {}, [0.8, 1, 0.8]); D.top(k, 'home', 0, 0.85, 0.3, 1.2, 0.3); });
  k.on('s', 4, 2.8, () => { D.mould(k, green, -1.05, 1.05, 2.62, { kind: 'cornice', d: 0.12, h: 0.14 }); D.lightSwitch(k, 1.15, 1.15, 2); });
  for (const s of [-1, 1]) k.at(2.8 + s * 0.8, 0, 4.1, s * 1.3, () => F.doorLeaf(k, 0.8, 2.5, -s * 0.4, { m: green, left: s > 0 }));
  k.light([2.8, 2.5, 5.6], '#ffe0b0', 8, 6);

  // library wall
  k.on('w', -5, -0.5, () => {
    F.counter(k, 6, 0, { h: 0.85, d: 0.48, body: green, top: wood, handle: brass });
    k.at(0, 0.85, 0, 0, () => F.shelves(k, 6, 2.3, 0, { m: green, d: 0.34, n: 5, y0: 0, real3d: true }));
    k.box(green, 6.1, 0.12, 0.42, 0, 3.15, 0.2, 0.02);
    for (const x of [-2.4, 0, 2.4]) { k.rod(brass, [x, 3.2, 0.4], [x, 3.25, 0.7], 0.01); k.box(brass, 0.4, 0.05, 0.08, x, 3.2, 0.7); k.box(k.glow('#ffd8a0', 2), 0.36, 0.01, 0.05, x, 3.19, 0.7, 0); }
    F.on(k, 'bust', -1.6, 0.85, 0.3, 0.3, {}, 0.7); F.on(k, 'vase', 1.2, 0.85, 0.3, 0, { ceramic: k.c('#3a5a8a', 'gloss') }); F.books(k, 2.2, 0.85, 0.3, 4);
    // library ladder on a brass rail, trophies and frames among the books
    k.rod(brass, [-3, 2.75, 0.42], [3, 2.75, 0.42], 0.015);
    k.at(0.3, 0, 0.95, 0, () => { for (const s of [-0.22, 0.22]) k.rod(wood, [s, 0, 0], [s, 2.8, -0.52], 0.025); for (let i = 1; i < 9; i++) k.rod(wood, [-0.22, i * 0.31, -i * 0.058], [0.22, i * 0.31, -i * 0.058], 0.018); });
    for (const [x, y] of [[-2.4, 1.77], [0.6, 2.23], [1.8, 1.31], [-0.6, 1.31]]) { k.box(green, 0.5, 0.4, 0.24, x, y + 0.03, 0.2, 0); if (x < 0) { k.lathe(k.m('gold'), [[0.06, 0], [0.02, 0.08], [0.03, 0.14], [0.1, 0.22], [0.1, 0.32], [0, 0.3]], x, y + 0.03, 0.3, { key: 'cupT', seg: 10 }); } else D.photoFrame(k, x, y + 0.03, 0.33, 0.1, Math.round(y * 10)); }
    D.photoFrame(k, -0.6, 0.85, 0.42, 0.2, 1); D.photoFrame(k, 0.0, 0.85, 0.42, -0.2, 3);
  });
  k.on('n', -4, 0.8, () => F.shelves(k, 1.0, 3.0, 0, { m: green, d: 0.3, real3d: true }));

  // three-way fitting mirror
  k.at(-0.8, 0, -3.85, 0, () => {
    for (const [x, a, w] of [[0, 0, 0.9], [-0.72, 0.6, 0.6], [0.72, -0.6, 0.6]]) k.at(x, 0, x ? 0.17 : 0, a, () => {
      if (x) return F.mirror(k, w, 2.0, 0, 1.15, { frame: k.m('gold') });
      k.box(k.m('gold'), w + 0.1, 2.1, 0.04, 0, 0.1, 0.02, 0.015); k.mirror(() => k.quad(k.m('mirror'), w, 2.0, 0, 0.15, 0.043), { priority: 2 });
    });
    k.cyl(wood, 0.45, 0.12, 0, 0, 0.75, { seg: 20 }); k.cyl(k.c('#6a2a24', 'cloth'), 0.43, 0.01, 0, 0.12, 0.75, { seg: 20 });
  });

  // desk
  F.put(k, 'desk', 2.8, -3.0, 0, { wood, leather: k.m('leather', '#1e3a2a') }, [1.08, 1, 1.05]);
  F.lamp(k, 3.6, 0.8, -3.2, { kind: 'lamp2', power: 5 });
  F.books(k, 2.0, 0.8, -3.1, 3); k.clutter('office', [[2.5, 0.8, -2.9], [3.1, 0.8, -2.8]], { only: ['stack', 'pen'] });
  D.phoneDesk(k, 3.3, 0.8, -2.75, 0.4); D.penCup(k, 2.4, 0.8, -3.3); D.photoFrame(k, 2.75, 0.8, -3.35, 0.2, 2); D.photoFrame(k, 3.0, 0.8, -3.3, -0.3, 4); D.paperStack(k, 2.8, 0.8, -2.95, 3, 0.1);
  D.drink(k, 3.55, 0.8, -2.7, '#b86a20', { h: 0.09, straw: false }); k.box(k.c('#5a3018', 'gloss'), 0.26, 0.08, 0.18, 2.35, 0.8, -2.7, { ry: 0.2, b: 0.01 });
  k.at(2.8, 0.8, -2.56, 0, () => D.plaque(k, 'SID GARNER', 0.26, 0.06, 0, 0.04, { bg: '#c8a050', fg: '#2a1a10', back: wood }));
  // globe
  k.cyl(brass, 0.08, 0.02, 2.1, 0.8, -2.75); k.ball(k.c('#b8a070'), 0.14, 2.1, 1.0, -2.75, null, 14); k.torus(brass, 0.16, 0.008, 2.1, 1.0, -2.75, { rx: PI / 2 });
  k.on('n', -4, 2.9, () => { F.picture(k, k.atlas.art(1, 'portrait'), 1.1, 1.4, 0, 2.05, { t: 0.09 }); k.box(brass, 0.5, 0.05, 0.1, 0, 2.95, 0.2); k.atlas.halo(0, 2.3, 0.06, 1.6, 1.6, '#ffc890', 0.25, 0, 0, 13); });
  for (const x of [1.85, 3.95]) k.on('n', -4, x, () => { F.picture(k, D.cell(k, 'cert', x > 3 ? 1 : 0), 0.5, 0.38, 0, 2.2, { frame: wood, mat: true }); F.picture(k, D.cell(k, 'snap', x > 3 ? 2 : 1), 0.42, 0.34, 0, 1.6, { frame: brass, mat: true }); }, 0.02);

  // seating
  F.rug(k, 4.4, 3.4, -0.8, 0.6, k.m('carpet_plush', '#6a2a24'), 0, k.m('carpet', '#a88a58'));
  F.put(k, 'sofa2', -1.5, 3.4, PI, { cloth: k.m('leather', '#6a3a20'), cloth2: tartan }, [1.08, 1, 1]);
  k.on('s', 4, -1.5, () => { F.picture(k, k.atlas.art(0, 'land'), 1.8, 1.1, 0, 1.9, { t: 0.08 }); k.box(brass, 0.6, 0.05, 0.1, 0, 2.62, 0.18); k.atlas.halo(0, 2.1, 0.06, 2, 1.4, '#ffc890', 0.2, 0, 0, 13); for (const s of [-1, 1]) F.picture(k, D.cell(k, 'snap', s + 2), 0.36, 0.46, s * 1.45, 1.9, { frame: wood, mat: true }); }, 0.02);
  // a drinks cabinet in the corner
  k.at(-4.2, 0, 3.3, PI * 0.75, () => {
    k.box(wood, 0.9, 0.8, 0.45, 0, 0.1, 0, 0.015); k.box(k.m('marble', '#d8d0c0', { rough: 0.1 }), 0.95, 0.03, 0.5, 0, 0.9, 0, 0.005);
    for (const s of [-1, 1]) { k.box(wood, 0.4, 0.66, 0.02, s * 0.21, 0.17, 0.23, 0.008); k.ball(brass, 0.015, s * 0.05, 0.6, 0.25, null, 6); }
    D.tray(k, 0, 0.93, 0, 0.7, 0.36, 0, '#c8a050'); for (let i = 0; i < 4; i++) F.bottle(k, -0.25 + i * 0.12, 0.94, -0.08); for (let i = 0; i < 3; i++) D.drink(k, -0.1 + i * 0.13, 0.94, 0.1, '#b86a20', { h: 0.09, straw: false });
  });
  k.piece('pillow', -2.2, 0.5, 3.45, 0.3, { linen: tartan }, 0.7, 1.2); k.piece('pillow', -0.8, 0.5, 3.45, -0.3, { linen: k.c('#2a4a40', 'cloth') }, 0.7, 1.2);
  k.piece('garment', -1.5, 0.48, 3.3, 0.5, { cloth: k.c('#e8e8e4', 'cloth') });
  // side table by the wing chair
  k.cyl(wood, 0.25, 0.03, -3.4, 0.55, 1.9, { seg: 14 }); k.cyl(wood, 0.04, 0.55, -3.4, 0, 1.9, { seg: 8 }); k.cyl(wood, 0.18, 0.03, -3.4, 0, 1.9, { seg: 10 });
  F.books(k, -3.45, 0.58, 1.85, 2); D.drink(k, -3.3, 0.58, 2.02, '#b86a20', { h: 0.09, straw: false });
  D.pot(k, -4.3, -3.5, 1.3, { m: k.c('#2a3a5a', 'gloss'), kind: 'fern', ps: 1.3 });
  F.put(k, 'wingchair', -2.6, 1.2, 1.9, { leather: k.m('upholstery', '#8a6a40') });
  F.put(k, 'stable', -3.4, -3.0, 0, { wood }); F.lamp(k, -3.4, 0.6, -3.0, { kind: 'lamp2', power: 5, s: 1.2 });
  F.put(k, 'stable', -3.3, 3.5, 0, { wood }); F.on(k, 'flowers', -3.3, 0.6, 3.5, 0, { petal2: k.c('#e8c060', 'leaf') }, 0.8);
  F.lamp(k, 0.4, 0, 3.6, { kind: 'flamp', power: 4 });

  // garment rack and tailoring odds
  F.garments(k, 1.9, 4.55, 1.0, -PI / 2);
  k.on('e', 5, 3.0, () => D.gallery(k, 0, 1.8, 1.7, { frame: wood, i: 1 }), 0.02);
  k.on('e', 5, 1.0, () => { for (let i = 0; i < 3; i++) F.picture(k, k.atlas.art(i, 'portrait'), 0.4, 0.5, (i - 1) * 0.65, 2.5, { frame: brass, t: 0.04 }); }, 0.02);
  // tailor's form, bolts of cloth, hat boxes and a sewing case
  k.at(-3.7, 0, -0.6, 1.2, () => {
    for (let i = 0; i < 3; i++) k.rod(wood, [0, 0.3, 0], [Math.sin(i * 2.1) * 0.25, 0, Math.cos(i * 2.1) * 0.25], 0.015);
    k.cyl(brass, 0.015, 0.8, 0, 0.25, 0, { seg: 6 });
    k.lathe(k.c('#1e1e26', 'cloth'), [[0.15, 0], [0.17, 0.1], [0.14, 0.28], [0.19, 0.5], [0.2, 0.58], [0.07, 0.66], [0.05, 0.74], [0, 0.75]], 0, 0.95, 0, { s: [1, 1, 0.65], seg: 14 });
    k.ext(k.c('#f4f4f0', 'cloth'), [[-0.07, 0.3], [0.07, 0.3], [0, 0]], 0.01, 0, 1.27, 0.125); k.box(k.c('#111111'), 0.1, 0.04, 0.02, 0, 1.53, 0.13, 0);
    k.tube(k.c('#e8c840', 'cloth'), [[-0.08, 1.2, 0.13], [-0.08, 1.6, 0.08], [0, 1.63, -0.06], [0.08, 1.6, 0.08], [0.1, 1.3, 0.13]], 0.01, { smooth: 10, seg: 3 });
  });
  for (let i = 0; i < 4; i++) k.cyl(k.c(['#1e1e26', '#3a3e4a', '#e8e4dc', '#5a2a2a'][i], 'cloth'), 0.07, 1.3, 4.75 - (i % 2) * 0.16, 0, 2.3 + i * 0.17, { seg: 10, rz: 0.08 });
  for (let i = 0; i < 3; i++) { k.cyl(k.c(['#d8ccb8', '#2a2e3a', '#8a6a4a'][i]), 0.22 - i * 0.03, 0.2, 4.5, i * 0.2, 3.5, { seg: 14 }); }
  for (let i = 0; i < 4; i++) k.box(k.c(i % 2 ? '#e8e4dc' : '#2a2e3a', 'matte'), 0.5, 0.12, 0.36, 4.0, i * 0.12, 3.6, { ry: 0.1 + i * 0.1, b: 0.005 });
  k.at(-1.9, 0, -2.6, 0.5, () => { F.table(k, 0.7, 0.45, 0.7, 0, 0, 0, { top: wood }); k.box(k.c('#7a4a2a'), 0.4, 0.14, 0.26, -0.05, 0.7, 0, 0.01); k.ball(k.c('#c02a2a', 'cloth'), 0.05, 0.25, 0.74, 0.1, [1, 0.8, 1], 8); for (let i = 0; i < 5; i++) k.box(k.c(['#222228', '#4a4e5a', '#e8e4dc', '#6a5a48', '#2a3a5a'][i], 'cloth'), 0.14, 0.01, 0.2, 0.05 + i * 0.02, 0.84 + i * 0.01, 0, { ry: i * 0.25, b: 0 }); });
  k.soft(k.m('leather_black'), 0.6, 0.32, 0.32, 4.5, 0, -0.8, 0.08, { ry: 1.4 }); // Doug's bag
  k.torus(k.c('#222222'), 0.12, 0.012, 4.5, 0.32, -0.8, { rx: PI / 2, ry: 1.4, arc: PI });
  k.piece('chandelier', -0.5, H, 0, 0, { shade: k.glow('#ffd8a0', 2.5) }, 0.6);
  k.light([-0.5, 2.6, 0], '#ffd8a8', 7, 9, { pri: 20 }); k.light([2.5, 2.6, -1.5], '#ffd8a8', 4, 7);
  for (const x of [-4, 1.2]) k.on('s', 4, x, () => F.sconce(k, 0, 1.9));
  k.shaft([-2.6, 2.4, -4], [-1.2, 0, -0.8], [1.4, 1.8], '#ffe8c8', 0.6);
  outside(k, { near: 12 });
  return { env: { sun: { az: 335, el: 32 }, ceiling: H, ambient: 0.4, exposure: -0.4, contrast: 1.16, vignette: 0.5, reflect: 1.25, wear: 1.2, probe: { pos: [0, 1.6, 0], box: [-5, 0, -4, 5, H, 4] } } };
});
