// Back of house on the way to the roof. x -8..8, z -24..6; the stair enclosure is in the north-east corner.
import { place } from '../../morning/arch/kit.js';
import * as F from '../../morning/arch/furn.js';
import * as D from '../../morning/arch/dress.js';
import * as T from '../../morning/arch/cloth.js';

const PI = Math.PI;

export const build = place(async k => {
  const H = 3.4, r = k.rand;
  const wall = k.m('concrete', '#a8a69c', { seams: [0.4, 0.2], dirt: 1.4 }), low = k.m('plaster', '#5a6a70', { dirt: 1.5, kind: 'plaster' }), steel = k.m('steel'), red = k.m('painted_metal', '#a02a20', { wear: 1.4 });
  k.room(wall, -8, -24, 8, 6, H, { floor: k.m('concrete', '#7a7872', { dirt: 1.6, wear: 1.5, rough: 0.38, coat: 0.4 }), ceil: k.m('concrete', '#6a6a66'), wains: low, wh: 1.3, panels: false, rail: k.c('#c8a020') });
  // painted walkway lines
  for (const x of [-1.2, 1.2]) k.floor(k.c('#c8a020', 'matte'), x, -5, x + 0.1, 5.5, 0.004);
  for (let i = 0; i < 18; i++) k.decal(r.pick(['stain', 'crack', 'oil', 'scuff', 'grime']), [r.range(-7, 7), 0.002, r.range(-23, 5)], [0, 1, 0], { size: r.range(1, 2.5), opacity: 0.7 });

  // services overhead
  k.box(k.m('brushed_metal', '#a0a4a8'), 1.0, 0.5, 30, -2.5, H - 0.55, -9, 0);
  for (const [x, rad, m] of [[2.5, 0.08, red], [2.8, 0.05, steel], [3.0, 0.06, k.c('#c8a020')], [-6.5, 0.12, k.m('copper')]]) k.rod(m, [x, H - 0.25, 6], [x, H - 0.25, -24], rad, 8);
  if (!k.lite) for (let z = 4; z > -24; z -= 3) { k.box(steel, 1.1, 0.04, 0.05, 2.75, H - 0.36, z, 0); k.box(steel, 1.06, 0.56, 0.05, -2.5, H - 0.58, z, 0); }

  // cover
  const linen = (x, y, w, h) => { const c = k.rand.pick(['#e6e0d4', '#e6e0d4', '#d0c8b8', '#8aa0b8']), n = Math.max(2, Math.round(h / 0.08)), z = k.rand.range(-0.15, 0.15);
    if (k.lo) return k.box(k.c(c, 'cloth'), w - 0.04, h, 0.5, x, y, z, 0.03);
    for (let i = 0; i < n; i++) k.box(k.tint(T.terry(k, c), c, 0.85 + (i % 2) * 0.15), w - 0.05, h / n - 0.004, 0.5, x + (i % 2) * 0.01, y + i * h / n, z, 0.02); };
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
  k.on('s', -20.1, 5, () => { k.wdecal('notice', -1, 1.6, { size: 0.5 }); k.wdecal('hazard', 1, 0.3, { size: [2, 0.3] }); });
  // the roof door, with steps rising beyond it
  k.span(wall, 6.3, 0, -24, 6.5, H, -23.2, 0); k.span(wall, 6.3, 0, -21.8, 6.5, H, -20.1, 0); k.span(wall, 6.3, 2.3, -23.2, 6.5, H, -21.8, 0);
  k.on('e', 6.3, -22.5, () => { k.frame(steel, 0, 0, 1.4, 2.3, { d: 0.2 }); F.sign(k, 'EXIT', 0.5, 0.2, 0, 2.6, 0.04, { bg: '#200808', fg: '#ff3020', lit: 2.5, px: [128, 52] }); });
  k.at(6.45, 0, -23.2, -0.5, () => F.doorLeaf(k, 1.38, 2.28, 0.69, { m: k.m('painted_metal', '#7a4a3a', { wear: 1.5 }), panels: false, handle: steel }));
  F.stairs(k, k.m('concrete', '#8a8880'), 1.6, 7, 0.18, 0.2, 6.6, 0, -22.5, -PI / 2);
  k.light([7.3, 2.8, -22.5], '#8090ff', 6, 5);

  // ---- wear, signage and the clutter of a working back of house
  D.wearRoom(k, -8, -24, 8, 6, H, 1.5, { z: 0.02, max: 40, edge: 0.8 });
  k.on('n', -19.9, 5, () => { D.wearWall(k, -3, 3, H, 1.4); });
  const steelDoor = { m: k.m('painted_metal', '#6a7078', { wear: 1.5 }), frame: steel, panels: false, handle: steel };
  // cable trays, conduit and sprinkler drops
  if (!k.lite) {
    k.box(steel, 0.5, 0.03, 30, 5.5, H - 0.4, -9, 0); for (let i = 0; i < 4; i++) k.rod(k.c(['#1a1a1a', '#c86a20', '#2a4a8a', '#555555'][i]), [5.32 + i * 0.11, H - 0.34, 6], [5.32 + i * 0.11, H - 0.34, -24], 0.025, 4);
    for (let z = 4; z > -24; z -= 4) { k.rod(red, [2.5, H - 0.25, z], [7.5, H - 0.25, z], 0.03, 5); D.sprinkler(k, 6.5, H - 0.27, z); k.rod(steel, [0, H - 0.1, z + 1], [-8, H - 0.1, z + 1], 0.02, 4); }
    for (const s of [-1, 1]) for (const y of [2.5, 2.6]) k.rod(steel, [s * 7.95, y, 6], [s * 7.95, y, -24], 0.018, 4);
  }
  // west wall
  k.on('w', -8, 0.2, () => { // staff lockers
    const m = k.m('painted_metal', '#4a6a7a', { wear: 1.6, dirt: 1.3 });
    k.box(m, 2.4, 1.9, 0.45, 0, 0, 0.225, 0.01);
    for (let i = 0; i < 6; i++) { const x = -1 + i * 0.4; k.box(k.c('#1a1e20'), 0.012, 1.8, 0.01, x + 0.2, 0.05, 0.452, 0); for (let j = 0; j < 4; j++) k.box(k.c('#1a1e20'), 0.22, 0.015, 0.01, x, 1.6 + j * 0.04, 0.452, 0); k.box(steel, 0.03, 0.12, 0.02, x + 0.13, 1.0, 0.46, 0); k.box(k.c('#e8e8e0'), 0.1, 0.04, 0.01, x, 1.45, 0.453, 0); }
    F.cardboard(k, -0.6, 1.9, 0.22, 0.5, 0.3, 0.4); D.duffel(k, 0.5, 1.9, 0.22, 0);
    D.plaque(k, 'STAFF LOCKERS', 1.2, 0.22, 0, 2.75, { bg: '#2a3038', fg: '#ffffff' });
  });
  k.on('w', -8, -8.2, () => {
    D.corkboard(k, 1.6, 1.0, 0, 1.75, 1); F.clock(k, 1.5, 2.2);
    k.box(k.c('#d8d8d0'), 0.25, 0.35, 0.12, 1.5, 1.2, 0.06, 0.01); k.pic(D.cell(k, 'keys', 2), 0.18, 0.14, 1.5, 1.42, 0.123, 0, { glow: 0.75 });
    for (let i = 0; i < 2; i++) { k.box(steel, 0.3, 0.6, 0.06, 1.95 + i * 0.35, 1.1, 0.03, 0); for (let j = 0; j < 6; j++) k.box(k.c('#f0e8c8', 'matte'), 0.2, 0.08, 0.01, 1.95 + i * 0.35, 1.15 + j * 0.09, 0.065, 0); }
  }, 0.02);
  k.on('w', -8, -14.5, () => { D.plaque(k, 'ENGINEERING', 1.1, 0.24, 0, 2.55, { bg: '#f0f0e8', fg: '#222222' }); D.alarm(k, -0.9); D.strobe(k, -0.9, 2.3); });
  k.on('w', -8, -22.3, () => { F.wallDoor(k, 0, steelDoor); D.plaque(k, 'MECHANICAL', 1.0, 0.22, 0, 2.55, { bg: '#c8a020', fg: '#1a1a1a' }); k.pic(D.cell(k, 'gauge', 1), 0.2, 0.2, 1.0, 1.6, 0.03); k.pic(D.cell(k, 'gauge', 2), 0.2, 0.2, 1.3, 1.6, 0.03); });
  // east wall
  k.on('e', 8, 4.3, () => { D.whiteboard(k, 1.8, 1.0, 0, 1.75, 0); D.notices(k, 0, 2.75, 4); }, 0.02);
  k.on('e', 8, -1.0, () => {
    // hose reel cabinet and extinguisher
    k.box(red, 0.8, 0.9, 0.25, 0, 0.8, 0.125, 0.01); k.box(k.c('#2a2a2a'), 0.66, 0.76, 0.01, 0, 0.87, 0.252, 0); k.torus(k.c('#d8c8a0', 'cloth'), 0.24, 0.07, 0, 1.25, 0.26, { rx: PI / 2, seg: 16 });
    D.plaque(k, 'FIRE HOSE', 0.8, 0.2, 0, 1.9, { bg: '#b02020', fg: '#ffffff' });
    D.extinguisherCab(k, 1.2, 0.9); k.pic(D.cell(k, 'evac'), 0.6, 0.45, -1.3, 1.7, 0.01);
  }, 0.02);
  k.on('e', 8, -6, () => { D.exitSign(k, 1.6, 2.6); for (const s of [-0.45, 0.45]) { k.box(steel, 0.8, 0.3, 0.01, s, 0.05, 0.062, 0); k.box(k.c('#1a2430', 'gloss'), 0.25, 0.5, 0.01, s, 1.4, 0.062, 0); } });
  k.on('e', 8, -10.5, () => { // breaker panels and meters
    k.box(k.m('painted_metal', '#8a8e90', { wear: 1.5 }), 1.6, 1.4, 0.25, 0, 0.8, 0.125, 0.01);
    for (let i = 0; i < 3; i++) { k.pic(D.cell(k, 'gauge', i), 0.22, 0.22, -0.5 + i * 0.5, 1.9, 0.255); k.pic(D.cell(k, 'keys', i), 0.3, 0.22, -0.5 + i * 0.5, 1.5, 0.255, 0, { glow: 0.75 }); k.box(k.glow(['#40ff60', '#ffb020', '#ff3020'][i], 3), 0.05, 0.05, 0.02, -0.5 + i * 0.5, 1.2, 0.26, 0); k.rod(steel, [-0.5 + i * 0.5, 2.2, 0.1], [-0.5 + i * 0.5, H, 0.1], 0.035); }
    D.plaque(k, 'DANGER · HIGH VOLTAGE', 1.3, 0.2, 0, 1.0, { bg: '#f0c820', fg: '#1a1a1a', z: 0.27, back: false });
  });
  k.on('e', 8, -18.3, () => { F.wallDoor(k, 0, steelDoor); D.plaque(k, 'STORES', 0.8, 0.22, 0, 2.55, { bg: '#f0f0e8', fg: '#222222' }); D.notices(k, 1.1, 1.7, 2, { z: 0.025 }); });
  // stencilled level numbers and directions
  for (const [s, z] of [['s', 4.5], ['e', -13], ['w', -16.3]]) k.on(s, s === 'w' ? -8 : s === 's' ? 6 : 8, z, () => F.sign(k, 'LEVEL 28', 1.4, 0.5, 0, 1.95, 0.01, { bg: null, fg: '#2a2a2a', weight: 900, worn: true, px: [256, 96] }));
  D.hangSign(k, 'ROOF ACCESS ↑', 1.8, 0.36, 0, 2.75, -1.5, 0, { bg: '#1a7a3a', ceil: H, lit: 0.75 });
  D.hangSign(k, 'SERVICE LIFTS →', 1.8, 0.36, 0.5, 2.75, -10.5, 0, { bg: '#2a3038', ceil: H });
  D.hangSign(k, 'MIND YOUR HEAD', 1.6, 0.3, -2.5, 2.6, -6, 0, { bg: '#e0b020', fg: '#1a1a1a', ceil: H - 0.55 });
  k.on('s', 6, 0, () => { D.exitSign(k, 1.6, 2.6); D.notices(k, -2.2, 1.8, 3, { z: 0.025 }); D.alarm(k, 1.5); });
  k.on('n', -24, -0.5, () => { D.plaque(k, 'ROOF ACCESS →', 1.6, 0.36, 0, 2.2, { bg: '#1a7a3a', fg: '#ffffff', lit: 0.75 }); k.wdecal('hazard', 0, 0.4, { size: [2.4, 0.25] }, 0.02); });
  // ROOF ACCESS sign faces the approach
  k.at(1.9, 0, -22.75, -PI / 2, () => { F.sign(k, 'ROOF ACCESS', 1.8, 0.4, 0, 2.8, 0.04, { bg: '#1a7a3a', fg: '#ffffff', lit: 1 }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.box(k.c(i % 2 ? '#1a1a1a' : '#e0b020'), 0.12, 0.2, 0.03, s * 1.3, i * 0.2, 0.015, 0); });
  k.on('n', -19.9, 5, () => { D.whiteboard(k, 1.4, 0.9, -1.2, 1.8, 1); D.notices(k, 0.6, 1.8, 3); D.plaque(k, 'AUTHORISED STAFF ONLY', 1.8, 0.3, 0, 2.8, { bg: '#b02020', fg: '#ffffff' }); k.wdecal('hazard', 1.5, 0.3, { size: [2, 0.3] }); });
  // stock against the walls
  const pallet = (x, z, ry, n, col) => k.at(x, 0, z, ry, () => {
    const w = k.m('wood_light', '#9a7a58', { dirt: 1.5 });
    for (let i = 0; i < 5; i++) k.box(w, 1.2, 0.025, 0.14, 0, 0.12, -0.42 + i * 0.21, 0); for (const s of [-0.5, 0, 0.5]) k.box(w, 0.1, 0.12, 1.0, s, 0, 0, 0);
    for (let j = 0; j < n; j++) for (let i = 0; i < 4; i++) { const px = (i % 2 - 0.5) * 0.56, pz = ((i >> 1) - 0.5) * 0.48; if (col) { k.box(k.c(col, 'matte'), 0.54, 0.3, 0.46, px, 0.145 + j * 0.3, pz, 0.01); if (!k.lo) k.pic(D.cell(k, 'label', j), 0.3, 0.18, px, 0.3 + j * 0.3, pz + 0.233); } else F.cardboard(k, px, 0.145 + j * 0.32, pz, 0.54, 0.32, 0.46); }
    k.ao(0, 0, 1.2, 1.0, 0.4);
  });
  pallet(7.3, -3.4, PI / 2, 3); pallet(-7.3, 4.9, 0.1, 2, '#e8e8e0'); pallet(7.3, 0.2, PI / 2, 3, '#3a6aa0'); pallet(-7.3, -16.4, PI / 2, 2);
  F.garments(k, 1.8, -7.5, -12.6, PI / 2, ['#e8e8e8', '#7a1a20', '#1c1c22', '#c8b890']);
  D.chairStack(k, 7.5, -8.4, -PI / 2, 8, '#b89a5a'); D.chairStack(k, 7.5, -9.0, -PI / 2, 6, '#b89a5a');
  for (let i = 0; i < 4; i++) k.cyl(k.c('#c8b890'), 0.75, 0.04, -7.85 + i * 0.06, 0.76, -2.3, { rz: PI / 2 - 0.1, seg: 16 });
  D.stepLadder(k, 6.0, -19.4, PI); D.waterCooler(k, -7.7, -9.6, PI / 2);
  D.wetFloor(k, 2.6, 3.2, -0.4); D.wetFloor(k, -2.6, -11.5, 0.5);
  // mop bucket
  k.at(3.2, 0, 3.8, 0.4, () => { k.box(k.c('#e0b020', 'gloss'), 0.4, 0.35, 0.55, 0, 0.08, 0, 0.03); k.box(k.c('#555555'), 0.36, 0.2, 0.2, 0, 0.4, -0.15, 0.02); k.rod(k.c('#b08a58'), [0, 0.3, 0.1], [0.1, 1.5, 0.3], 0.015); });
  for (const [x, z] of [[-5.2, 5.5], [-4.6, 5.6], [5.5, 5.5]]) { k.cyl(k.c(x < 0 ? '#2a5a8a' : '#a03a2a'), 0.28, 0.88, x, 0, z, { seg: 14 }); for (const y of [0.3, 0.6]) k.cyl(k.c('#333333'), 0.285, 0.02, x, y, z, { seg: 14 }); }
  D.wasteBin(k, 4.2, 5.6, '#3a5a3a', 0.9, 0.3);
  // linen spilling from the carts
  for (const x of [-6.1, -4.9]) T.heap(k, x, 1.15, -11, x, { w: 1.1, l: 1.0, heap: 0.3, gather: 0.8, seed: x < -5 ? 1 : 2 });
  T.heap(k, -5.4, 0, -12.0, 0.7, { seed: 3, col: '#d8d0c0' });
  // puddles that catch the light
  for (const [x, z, s] of [[0.6, -3.5, 2.2], [-2.5, -10.5, 2.6], [1.5, -14, 2], [-1, -19.5, 2.4], [2.5, 2.5, 1.8]]) k.decal('puddle', [x, 0.003, z], [0, 1, 0], { size: s, turn: x });
  for (const [x, z] of [[0, 1.5], [3, -8], [-3, -13], [2, -18]]) D.sheen(k, x, z + 1.5, 1.2, 4, '#c8f0e8', 0.07);
  k.decal('arrow', [0, 0.004, -3], [0, 1, 0], { size: 1.4, opacity: 0.6, color: '#c8a020' });
  for (const [x, z] of [[-1, -8], [0.5, -16]]) k.decal('hazard', [x, 0.004, z + (z < -10 ? 0.9 : 1.1)], [0, 1, 0], { size: [z < -10 ? 4.4 : 1.8, 0.2], opacity: 0.7 });

  // lighting: pools under caged tubes, one of them failing
  [[0, 1.5], [-4, -4], [3, -8], [-3, -13], [2, -18], [-2, -22], [4.5, -22]].forEach(([x, z], i) => {
    k.box(k.c('#555555'), 1.4, 0.08, 0.25, x, H - 0.6, z, 0); k.box(k.glow('#e0f4f0', 2.5), 1.3, 0.05, 0.12, x, H - 0.65, z, 0);
    for (const s of [-0.6, 0.6]) k.rod(steel, [x + s, H - 0.55, z], [x + s, H, z], 0.008, 3);
    k.light([x, H - 0.8, z], i === 6 ? '#ffd0a0' : '#d8f0ec', 20, 11, { flicker: i === 3 ? 0.6 : 0, shadow: i === 1, at: [x, 0, z], angle: 1.1, penumbra: 0.7, glow: 0.4 });
  });
  for (const [x, z] of [[3, -8], [0, 1.5], [2, -18]]) k.shaft([x, H - 0.7, z], [x, 0, z], 1.2, '#d8f0ec', 0.18, { spread: 1.2 });
  k.light([1.2, 2.6, -22.7], '#60ff90', 0.8, 4, { glow: 0.2 }); k.light([7.3, 2.5, -4.4], '#ff4030', 1.5, 4, { glow: 0.3 });
  return { env: { sun: false, ceiling: H, ambient: 0.35, exposure: -0.1, haze: 0.01, wear: 1.5, reflect: 1.3, ssr: 0.5, contrast: 1.12, vignette: 0.45 } };
});
