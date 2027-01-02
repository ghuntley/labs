import { Kit, PI } from './kit.js';
import { KIT, FURN, shell, onWall, picture, rug, palm, skyline, mountains, ground, railing, parked } from './parts.js';
import * as C from '../cards.js';

export async function build(ctx) {
  const k = new Kit(ctx, 12); await k.load(KIT);
  const [living, nursery] = ctx.def.rooms;
  k.env({ indoor: false, sun: { az: 335, el: 22, color: '#fff0dc', power: 4.2, soft: 1.2 }, sky: 'clear', skyK: 1.3, ambient: 0.6, ambientTint: [0.96, 1.0, 1.04], fog: { density: 0.0008, max: 0.9 }, ground: '#8a8478', shadowRange: 30, haze: 0.005,
    contrast: 1.2, shadows: [-0.004, 0.002, 0.004], highlights: [0.008, 0.006, 0], charFill: 0.08, rim: { color: '#fff0e0', power: 0.3 }, autoExposure: 0.4, vignette: 0.5,
    windows: [{ pos: [-3.1, 1.5, -7.2], radius: 6, power: 1 }, { pos: [-2.4, 1.6, -0.2], radius: 3, power: 0.4 }],
    probes: [{ pos: [-2.6, 1.6, -4.5], color: '#f0e8dc', power: 0.3, radius: 6 }, { pos: [6, 1.6, -4.8], color: '#f0e8e0', power: 0.25, radius: 3 }], autoLight: false });
  const stucco = k.m('plaster', { color: '#c8c4b8', wear: 2, dirt: 2.5, bump: 1.5 }), white = k.m('plastic', { color: '#ece6da', rough: 0.5 }), wall = k.m('drywall', '#c4bcae'), teal = k.m('drywall', '#8c8678'), ceil = k.m('plaster', '#eee8dc');
  const iron = k.m('painted_metal', '#3a3a3c'), dark = k.m('lacquer', { color: '#2a3440', rough: 0.1 });

  // ---- inside
  shell(k, living, { wall, walls: { w: teal }, floor: 'wood_floor', ceil, base: white, crown: white, crownH: 0.08, casing: white, outer: stucco,
    windows: [{ side: 'n', at: -3.1, w: 2.6, y0: 0.5, y1: 2.4, drape: '#8a6a48', panes: 3 }, { side: 's', at: -2.4, w: 2.0, y0: 1.0, y1: 2.2, blinds: true, drop: 0.35 }] });
  shell(k, nursery, { wall: k.m('wallpaper', '#c8dcd8'), floor: k.m('carpet_plush', '#c8b8a0'), ceil, base: white, outer: stucco, windows: [{ side: 'n', at: 5.2, w: 1.0, y0: 1.2, y1: 2.2, drape: '#e8c8a0', dw: 0.35 }] });
  k.floor('tile_white', -0.7, -7.2, 4, -4.5, 0.006);
  rug(k, -2.8, -2.3, 3.0, 3.4, { tint: '#e0d0c0' });
  k.dress(FURN);
  k.box('steel', 0.6, 0.925, -6.85, 0.7, 0.01, 0.42); k.tube('chrome', [[0.6, 0.92, -7.1], [0.6, 1.2, -7.1], [0.6, 1.15, -6.95]], 0.015);
  k.clutter('home', [1.2, -7.05, 2.9, -6.7], { y: 0.92, count: 7, only: ['mug', 'bowl', 'plate', 'bottle', 'succulent'] });
  k.clutter('table', [0.2, -5.3, 1.8, -4.9], { y: 0.92, count: 4, only: ['bowl', 'mug', 'flowers'] });
  k.clutter('home', [-3.1, -2.8, -2.7, -1.8], { y: 0.42, count: 5, only: ['magazine', 'remote', 'mug'] });
  const toy = ['#e85a4a', '#f0c040', '#4aa0d8', '#60c080'];
  k.cyl(k.m('fabric', '#e8d8b0'), 0.7, 0, -3.3, 0.7, 0.015, { seg: 24 });
  for (let i = 0; i < 10; i++) k.box(k.vc('plastic', toy[i % 4]), 0.7 + k.rand.range(-0.5, 0.5), 0.015, -3.3 + k.rand.range(-0.4, 0.4), 0.09, 0.09, 0.09, { ry: k.rand() * 3 });
  k.ball(k.vc('plastic', '#e85a4a'), 1.3, 0.13, -2.9, 0.12);
  const wolf = k.m('fabric', '#8a8c90'); k.ball(wolf, 0.5, 0.16, -3.5, 0.14, [1, 1, 1.3]); k.ball(wolf, 0.5, 0.32, -3.38, 0.11); k.ball(wolf, 0.5, 0.3, -3.28, 0.05, [1, 0.8, 1.4]); for (const s of [-1, 1]) k.cyl(wolf, 0.5 + s * 0.06, 0.39, -3.4, 0.04, 0.09, { rt: 0.005, seg: 6 });
  // walls
  const poster = k.sign('revue', 3, 2, C.poster, { px: 512 });
  onWall(k, living.r, 'e', -2.6, () => picture(k, 0, 1.6, 0, 1.2, 0.84, 0, { mat: poster, frame: 'gold' }));
  onWall(k, living.r, 'w', -2.3, () => { picture(k, 0, 1.65, 0, 1.4, 0.95, 0); for (const s of [-1, 1]) picture(k, s * 1.15, 1.6, 0, 0.45, 0.6, s + 3, { frame: white }); });
  onWall(k, living.r, 's', -0.3, () => { k.box('wood_light', 0, 0, 0.18, 0.9, 0.8, 0.35); picture(k, 0, 1.6, 0, 0.7, 0.9, 5, { frame: white }); k.model('vase', 0.2, 0.8, 0.18, 0, 0.8); });
  onWall(k, nursery.r, 's', 6, () => picture(k, 0, 1.5, 0, 1, 0.7, 2, { frame: white }));
  k.model('floorlamp', -4.6, 0, -4.1); k.light([-4.4, 1.5, -4.1], '#ffb870', 3, 6);
  // ceiling fan
  k.cyl(white, -2.6, 2.5, -2.6, 0.02, 0.3); k.cyl(white, -2.6, 2.42, -2.6, 0.14, 0.1);
  const fan = k.group(() => { for (let i = 0; i < 5; i++) k.at(0, 0, 0, i * PI * 0.4, () => k.box('wood_light', 0.42, 0, 0, 0.6, 0.012, 0.14, { rx: 0.15 })); });
  fan.position.set(-2.6, 2.46, -2.6); k.tick(dt => { fan.rotation.y += dt * 2.5; });
  // Soft daylight from the big window rakes across the sofa; the rest of the room falls away.
  k.light([-3.0, 2.1, -6.7], '#fff0dc', 26, 10, { at: [-3.2, 0.9, -2.2], angle: 0.75, pen: 0.9, shadow: true, priority: 4, glow: 0 });
  k.light([-2.4, 1.9, -0.6], '#e8eef4', 4, 5, { at: [-3.4, 1.0, -2.6], angle: 0.9, pen: 1, glow: 0, motivate: false });
  k.light([1.0, 1.9, -5.1], '#ffdcb0', 4, 5, { at: [1.0, 0.9, -5.1], angle: 1.0, pen: 0.8 }); k.light([5.2, 2.0, -6.8], '#f4ece0', 5, 6, { at: [6.4, 0.8, -4.8], angle: 0.9, glow: 0 });
  k.light([0.5, 2.5, -3.2], '#f0e4d4', 2.5, 7, { glow: 0, motivate: false });
  for (const x of [0.5, 1.5]) { k.cyl('chrome', x, 2.1, -5.1, 0.006, 0.7); k.cyl(k.m('lampshade', { double: true }), x, 1.95, -5.1, 0.14, 0.18, { rt: 0.06, open: true }); }

  // ---- the block, three floors up
  const G = -9, X0 = -34, X1 = 30;
  k.span(stucco, X0, G, -7.4, -5.2, 6, 0); k.span(stucco, 8.2, G, -7.4, X1, 6, 0);
  k.span(stucco, -5.2, G, -7.4, 8.2, -0.02, 0); k.span(stucco, -5.2, 3, -7.4, 8.2, 6, 0); k.span(stucco, 4.2, 0, -2.2, 8.2, 3, 0);
  k.span('roof_tile', X0 - 0.5, 6, -8, X1 + 0.5, 6.4, 3.3); k.box('roof_tile', (X0 + X1) / 2, 6.3, 1.5, X1 - X0 + 1, 0.2, 5, { rx: 0.3, b: 0 });
  const doorM = k.m('painted_metal', '#4a4e58');
  const fake = (x, y, num) => {
    k.box(white, x, y, 0.02, 1.2, 2.2, 0.05); k.box(doorM, x, y, 0.04, 1.02, 2.12, 0.05); if (y === 0) k.ball('brass', x + 0.38, y + 1, 0.1, 0.035, 1, 8);
    if (y !== 0) return;
    k.quad(k.text(num, 0.3, 0.14, { fg: '#f0d890', bg: '#2a2420', px: 128 }), x, y + 1.6, 0.07, 0.26, 0.12);
    k.box(k.m('carpet', '#6a5a40'), x, y, 0.45, 0.9, 0.015, 0.5, { b: 0 }); k.box(k.glow('#ffe0b0', 0.6), x + 0.85, y + 1.9, 0.06, 0.14, 0.24, 0.12);
  };
  const win = (x, y, z = 0.02) => { k.box(white, x, y + 0.9, z, 1.6, 1.3, 0.05); k.box(dark, x, y + 0.96, z + Math.sign(z + 3) * 0.02, 1.46, 1.18, 0.03, { b: 0 }); };
  for (const [y, lvl] of [[-6, 6], [-3, 7], [0, 8], [3, 9]]) {
    k.span('concrete', X0, y - 0.25, 0, X1, y - (y === 0 ? 0.001 : 0), 2.95);
    railing(k, X0, 2.85, X1, 2.85, 1.05, iron, y, y === 0 ? undefined : 0.4);
    [[-22, 820], [-18.2, 821], [-14.4, 822], [-10.4, 823], [-6.6, 824], [1.6, 825], [9.6, 826], [15, 827], [21, 828]].forEach(([x, n]) => { if (!(y === 0 && n === 825)) fake(x, y, String(n + (lvl - 8) * 100)); });
    for (const x of [-26, -12.4, 5.5, 12.3, 18, 24]) win(x, y);
    if (y !== 0) win(-2.4, y);
    for (let x = X0 + 3; x < X1; x += 5) if (!(y === 0 && x > -5 && x < 8)) win(x, y, -7.42);
  }
  for (let x = X0 + 1; x <= X1; x += 7) k.box(stucco, x, G, 2.8, 0.35, 15, 0.35);
  for (let x = X0 + 4; x < X1; x += 9) k.decal('leak', [x, 4.5, 0.01], [0, 0, 1], { opacity: 0.4 });
  for (const x of [-16.3, 12.3]) { k.box(stucco, x, 0, 1.45, 0.3, 2.75, 2.9); }
  k.quad(k.text('STAIRS', 0.8, 0.25, { fg: '#fff', bg: '#2a5a3a', px: 128 }), -16.14, 1.8, 1.4, 0.8, 0.25, { ry: PI / 2 });
  k.scatter(['stain', 'crack'], 6, [-15, 0.3, 11, 2.5], { opacity: 0.4 });

  // ---- surroundings
  ground(k, 'asphalt_worn', 2400, G);
  for (let i = 0; i < 16; i++) if (i % 5 !== 3) k.at(-34 + i * 3.4 + (i > 7 ? 10 : 0), G, 13, i % 2 ? 0 : PI, () => parked(k, 2, 1.5, 4.6, { seed: i, car: i % 4 ? 'sedan' : 'suv', cheap: i % 2 === 0 }));
  for (const [x, z] of [[-30, 7], [-22, 8], [8, 7], [16, 8], [24, 7], [-26, 24], [-10, 25], [4, 24], [20, 25]]) palm(k, x, z, 1.4 + k.rand() * 0.4, G);
  for (let i = 0; i < 8; i++) k.model('palm_lo', -34 + i * 9, G, -16 - (i % 3) * 6, i, 1.5 + k.rand() * 0.5);
  for (const z of [40, -60]) {
    k.span(k.m('plaster', '#cbb89c'), -70, G, z - 6, 70, 2, z + 6); k.span('roof_tile', -71, 2, z - 7, 71, 2.5, z + 7);
    const f = z > 0 ? -1 : 1; for (let x = -66; x < 68; x += 5) for (let y = G + 1; y < 1; y += 3) k.quad(dark, x, y, z + f * 6.05, 2, 1.4, { ry: f < 0 ? PI : 0 });
  }
  k.span('grass', -70, G, -50, 70, G + 0.05, -12);
  k.at(0, G, 0, 0, () => { skyline(k, 80, 520, { spread: 700, s: 1.4 }); skyline(k, -200, -600, { spread: 400, s: 1, n: 8, seed: 3 }); });
  mountains(k, k.vc('rock', '#8a7a78', { relief: false, scale: 10, mapping: 'world' }), { r0: 1000, r1: 1600, h: 240 });
  return k.done();
}
