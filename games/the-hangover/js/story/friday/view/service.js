// Back of house on the way to the roof. x -8..8, z -24..6; the stair enclosure is in the north-east corner.
import { place } from '../../morning/arch/kit.js';
import * as F from '../../morning/arch/furn.js';

const PI = Math.PI;

export const build = place(async k => {
  const H = 3.4, r = k.rand;
  const wall = k.m('concrete', '#a8a69c', { seams: [0.4, 0.2], dirt: 1.4 }), low = k.m('plaster', '#5a6a70', { dirt: 1.5, kind: 'plaster' }), steel = k.m('steel'), red = k.m('painted_metal', '#a02a20', { wear: 1.4 });
  k.room(wall, -8, -24, 8, 6, H, { floor: k.m('concrete', '#7a7872', { dirt: 1.6, wear: 1.5, rough: 0.6 }), ceil: k.m('concrete', '#6a6a66'), wains: low, wh: 1.3, panels: false, rail: k.c('#c8a020') });
  // painted walkway lines
  for (const x of [-1.2, 1.2]) k.floor(k.c('#c8a020', 'matte'), x, -5, x + 0.1, 5.5, 0.004);
  for (let i = 0; i < 18; i++) k.decal(r.pick(['stain', 'crack', 'oil', 'scuff', 'grime']), [r.range(-7, 7), 0.002, r.range(-23, 5)], [0, 1, 0], { size: r.range(1, 2.5), opacity: 0.7 });

  // services overhead
  k.box(k.m('brushed_metal', '#a0a4a8'), 1.0, 0.5, 30, -2.5, H - 0.55, -9, 0);
  for (const [x, rad, m] of [[2.5, 0.08, red], [2.8, 0.05, steel], [3.0, 0.06, k.c('#c8a020')], [-6.5, 0.12, k.m('copper')]]) k.rod(m, [x, H - 0.25, 6], [x, H - 0.25, -24], rad, 8);
  if (!k.lite) for (let z = 4; z > -24; z -= 3) { k.box(steel, 1.1, 0.04, 0.05, 2.75, H - 0.36, z, 0); k.box(steel, 1.06, 0.56, 0.05, -2.5, H - 0.58, z, 0); }

  // cover
  const linen = (x, y, w, h) => { const c = k.rand.pick(['#eeeae2', '#eeeae2', '#d8d0c0', '#8aa0b8']); k.box(k.c(c, 'cloth'), w - 0.04, h, 0.5, x, y, k.rand.range(-0.2, 0.2), 0.03); };
  F.rack(k, 3, 2.2, 1.1, -4, 0, 0, { fill: linen }); F.rack(k, 3.5, 2.2, 1.1, 3.5, -3, 0); F.rack(k, 4, 2.2, 1.1, 4.5, -12, PI / 2, { fill: (x, y, w, h) => (k.rand() < 0.5 ? linen(x, y, w, h) : F.cardboard(k, x, y, 0, w - 0.03, h, 0.8)) });
  F.put(k, 'crate', -1, -8, 0.1, {}, 1.3); F.put(k, 'crate', -1.05, -8, 0.5, {}, 0.5, 1.3);
  for (const x of [-6.1, -4.9]) F.put(k, 'laundry', x, -11, r.range(-0.1, 0.1), { cloth: k.m('fabric', '#4a6a9a') }, [1, 1.3, 1.3]);
  for (let i = 0; i < 4; i++) { F.put(k, 'crate', -1 + i, -16, r.range(-0.05, 0.05), {}, 0.98); if (i !== 2) F.put(k, 'crate', -1 + i, -16, r.range(-0.1, 0.1), {}, 0.8, 0.98); }
  // boiler
  k.at(-6.5, 0, -19, 0, () => {
    const tank = k.m('painted_metal', '#6a7a70', { wear: 1.6, dirt: 1.5 });
    k.cyl(tank, 1.1, 2.4, 0, 0.2, -0.3, { seg: 20 }); k.lathe(tank, [[1.1, 0], [0.8, 0.3], [0, 0.4]], 0, 2.6, -0.3); k.box(k.c('#333333'), 2.4, 0.2, 2.9);
    k.box(red, 0.8, 1.0, 0.5, 0.3, 0.4, 1.1, 0.03); k.cyl(k.c('#f0f0f0'), 0.12, 0.04, 0.3, 1.1, 1.35, { rx: PI / 2 });
    for (const x of [-0.5, 0.5]) k.tube(k.m('copper'), [[x, 2.8, -0.3], [x, 3.2, -0.3], [x, 3.2, -4.9]], 0.08);
    k.torus(red, 0.15, 0.02, 1.15, 1.4, -0.3, { rz: PI / 2 });
  });

  // along the walls
  k.on('w', -8, -4.5, () => { for (let i = 0; i < 3; i++) { k.box(k.m('painted_metal', '#8a8e90'), 0.7, 1.0, 0.2, i * 0.9 - 0.9, 1.0, 0.1); k.decal('hazard', [i * 0.9 - 0.9, 1.7, 0.205], [0, 0, 1], { size: [0.4, 0.12] }); k.rod(steel, [i * 0.9 - 0.9, 2, 0.08], [i * 0.9 - 0.9, H, 0.08], 0.03); } F.extinguisher(k, 2.2); });
  k.on('e', 8, -6, () => { F.wallDoor(k, 0, { w: 1.8, double: true, m: k.m('painted_metal', '#6a7078'), frame: steel, panels: false, handle: steel }); F.sign(k, 'LAUNDRY', 1.0, 0.25, 0, 2.6, 0.03, { bg: '#f0f0e8', fg: '#222222', px: [256, 64] }); });
  k.on('e', 8, -15, () => { F.vent(k, 1.6, 1.0, 0, 1.8); k.wdecal('rust_leak', 0, 1.2, { size: [1, 1.4] }, 0.02); });
  k.on('w', -8, -14.5, () => { F.wallDoor(k, 0, { m: k.m('painted_metal', '#6a7078'), frame: steel, panels: false, handle: steel }); k.wdecal('sign_keepout', 1.2, 1.6, { size: 0.5 }); });
  k.on('s', 6, 0, () => { F.wallDoor(k, 0, { w: 1.8, double: true, m: k.m('painted_metal', '#6a7078'), frame: steel, panels: false, handle: steel }); F.sign(k, 'STAFF ONLY', 1.2, 0.3, 0, 2.65, 0.03, { bg: '#b02020', fg: '#ffffff', px: [256, 64] }); });
  k.on('n', -24, -3.5, () => { F.shelves(k, 2.5, 2, 0, { kind: 'files', m: steel, d: 0.4 }); k.wdecal('leak', 2.5, 2.2, { size: [1.2, 2] }); });
  F.put(k, 'cart', 7.4, 2, PI / 2, { accent: k.c('#c8a020'), accent2: k.c('#4a6a9a') }); F.put(k, 'cart', -7.4, 3, PI / 2, { accent: k.c('#a02a20'), accent2: k.c('#888888') });
  k.clutter('garage', [-7.8, -23.5, 7.8, 5.5], { density: 0.25, edge: 0.9, exclude: ['wrench'], big: false, avoid: [[-1.5, 3, 1.5, 6], [-5, -23.5, 8, -20]] });

  // stair enclosure
  k.span(wall, 1.9, 0, -20.1, 8, H, -19.9, 0); k.span(wall, 1.9, 0, -21.5, 2.1, H, -20.1, 0); k.span(wall, 1.9, 2.4, -24, 2.1, H, -21.5, 0);
  k.on('w', 1.9, -22.75, () => F.sign(k, 'ROOF ACCESS', 1.6, 0.35, 0, 2.8, 0.03, { bg: '#1a7a3a', fg: '#ffffff', lit: 1 }));
  k.on('s', -20.1, 5, () => { k.wdecal('notice', -1, 1.6, { size: 0.5 }); k.wdecal('hazard', 1, 0.3, { size: [2, 0.3] }); });
  // the roof door, with steps rising beyond it
  k.span(wall, 6.3, 0, -24, 6.5, H, -23.2, 0); k.span(wall, 6.3, 0, -21.8, 6.5, H, -20.1, 0); k.span(wall, 6.3, 2.3, -23.2, 6.5, H, -21.8, 0);
  k.on('e', 6.3, -22.5, () => { k.frame(steel, 0, 0, 1.4, 2.3, { d: 0.2 }); F.sign(k, 'EXIT', 0.5, 0.2, 0, 2.6, 0.04, { bg: '#200808', fg: '#ff3020', lit: 2.5, px: [128, 52] }); });
  k.at(6.45, 0, -23.2, -0.5, () => F.doorLeaf(k, 1.38, 2.28, 0.69, { m: k.m('painted_metal', '#7a4a3a', { wear: 1.5 }), panels: false, handle: steel }));
  F.stairs(k, k.m('concrete', '#8a8880'), 1.6, 7, 0.18, 0.2, 6.6, 0, -22.5, -PI / 2);
  k.light([7.3, 2.8, -22.5], '#8090ff', 6, 5);

  // lighting: pools under caged tubes, one of them failing
  [[0, 1.5], [-4, -4], [3, -8], [-3, -13], [2, -18], [-2, -22], [4.5, -22]].forEach(([x, z], i) => {
    k.box(k.c('#555555'), 1.4, 0.08, 0.25, x, H - 0.6, z, 0); k.box(k.glow('#e0f4f0', 2.5), 1.3, 0.05, 0.12, x, H - 0.65, z, 0);
    for (const s of [-0.6, 0.6]) k.rod(steel, [x + s, H - 0.55, z], [x + s, H, z], 0.008, 3);
    k.light([x, H - 0.8, z], i === 6 ? '#ffd0a0' : '#d8f0ec', 16, 11, { flicker: i === 3 ? 0.6 : 0, shadow: i === 1 });
  });
  k.shaft([3, H - 0.7, -8], [3, 0, -8], 1.6, '#d8f0ec', 0.35, { spread: 1.2 });
  return { env: { sun: false, ceiling: H, ambient: 0.35, exposure: -0.2, haze: 0.02, wear: 1.5 } };
});
