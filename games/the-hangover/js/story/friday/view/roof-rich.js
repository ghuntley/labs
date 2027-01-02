// The hotel roof dressed with authored plant (tests/the-hangover/morning/art2/roof.py) above the modelled city.
// Same plan as roof.js: deck x -14..14, z -10..12; the boulevard runs away to the north.
import * as D from '../../morning/arch/dress.js';
import { surf, sheet, preload, strips } from '../../morning/arch/surf.js';
import { skyline, preloadCity, shaft } from '../../morning/arch/skyline.js';
import { beam } from '../../morning/arch/city.js';
import { ROOF } from '../../morning/arch/cells-roof.js';
import { dataTex, fbm } from '../../morning/arch/mats.js';

const PI = Math.PI, Y = -75;

export async function rich(k, { def }) {
  const night = k.night, r = k.rand;
  await Promise.all([preload(k, ['friday/tex/membrane', 'friday/tex/stucco', 'friday/art/roof']), preloadCity(k)]);
  const A = sheet(k, 'friday/art/roof', ROOF);

  // the lit kerb that frames the north end of the deck
  const KX = 7.4, KZ = -9.62, KE = -3.2, CY = '#38c8ff';
  const glow = night ? strips([
    { a: [-KX, 0.16, KZ + 0.08], b: [KX, 0.16, KZ + 0.08], color: CY, k: 0.42, reach: 1.0 },
    { a: [-KX + 0.08, 0.1, KZ], b: [-KX + 0.08, 0.1, KE], color: CY, k: 0.7, reach: 0.9 },
    { a: [KX - 0.08, 0.1, KZ], b: [KX - 0.08, 0.1, KE], color: CY, k: 0.7, reach: 0.9 },
    { a: [-13.6, 0.16, -9.5], b: [-13.6, 0.16, 2], color: CY, k: 0.5, reach: 0.9 },
    { a: [13.6, 0.16, -9.5], b: [13.6, 0.16, -2.5], color: CY, k: 0.5, reach: 0.9 },
  ]) : null;
  const deck = surf(k, 'friday/tex/membrane', { tile: 4, rough: 0.78, spread: 0.5, relief: 0.012, kind: 'roof', wear: 0.5, dirt: 0.6, avg: '#8f8d88', macro: 0.35, color: night ? '#b0b4b8' : '#ffffff' }, glow);
  const deck2 = surf(k, 'friday/tex/membrane', { tile: 5, rough: 0.85, kind: 'roof', avg: '#8f8d88', macro: 0.4, color: '#b8b8b4' });
  const wall = surf(k, 'friday/tex/stucco', { tile: 3, rough: 0.88, spread: 0.3, kind: 'plaster', wear: 0.2, dirt: 0.3, avg: '#c4b8a6', macro: 0.15 });
  const inner = surf(k, 'friday/tex/stucco', { tile: 3, rough: 0.88, spread: 0.3, kind: 'plaster', wear: 0.15, dirt: 0.3, avg: '#a8a49c', macro: 0.12, color: '#d8dcdc' }, glow);
  const outer = surf(k, 'friday/tex/stucco', { tile: 3, rough: 0.85, kind: 'plaster', wear: 0.3, dirt: 0.4, avg: '#a0503a', color: '#e07a58', macro: 0.3 },
    night ? strips([{ a: [-14, -1.2, -11.2], b: [14, -1.2, -11.2], color: '#ff7a40', k: 1.6, reach: 1.6 }, { a: [-15.2, -1.2, -10], b: [-15.2, -1.2, 12], color: '#ff7a40', k: 1.4, reach: 1.6 }, { a: [15.2, -1.2, -10], b: [15.2, -1.2, 12], color: '#ff7a40', k: 1.4, reach: 1.6 }]) : null);
  const cap = k.m('concrete', '#a8a49c', { dirt: 0.5, wear: 0.5 }), coping = k.m('painted_metal', '#8a8c8c', { wear: 0.5, dirt: 0.5 }), galv = k.m('steel', '#9a9ea0', { dirt: 0.4 }), iron = k.m('iron', '#2a2a2c');
  const led = night ? k.glow('#70dcff', 3.2) : k.c('#c8ccd0', 'gloss');

  const dome = k.custom('roofdome' + night, T => {
    const map = dataTex('domefrost', 128, (u, v) => { const n = 0.75 + fbm(u, v, 6, 4) * 0.4; return [n, n, n]; }, { srgb: true, metres: 1.5 });
    return new T.MeshStandardMaterial({ color: night ? '#403830' : '#c8d0d4', map, roughness: 0.35, emissive: night ? '#ffd8a8' : '#000000', emissiveMap: map, emissiveIntensity: night ? 0.9 : 0 });
  });
  k.slots2 = { dome, lamp: night ? k.glow('#ffc890', 4) : k.c('#d8d4c8', 'gloss') };
  k.packOpts = { 'assets/friday/roof': { avg: '#8a8a86', weave: 0, sheen: 0, wear: 0.3, dirt: 0.35, x: glow } };

  // ------------------------------------------------------------ deck
  k.floor(deck, -14.2, -10.2, 14.2, 12.2);
  // walkway pads from the door toward the plant
  const pad = k.m('concrete', '#6a6864', { dirt: 0.7, scale: 0.6 });
  const pads = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / 1.0), a = Math.atan2(x1 - x0, z1 - z0); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; k.box(pad, 0.6, 0.01, 0.6, x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, { ry: a, b: 0 }); } };
  pads(7.4, 6.4, 7.4, 2.6); pads(6.6, 2.4, -5.4, 2.4); pads(-0.6, 2.9, -0.6, 8);
  for (const [x, z] of [[-4, 0.5], [4.5, -1.5], [-9, -1], [3, 8.5]]) k.decal('drain', [x, 0.006, z], [0, 1, 0], { size: 0.4 });

  // parapet, kept low so that the skyline reads
  const P = 0.72;
  const parapet = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0);
    k.at(x0, 0, z0, Math.atan2(-(z1 - z0), x1 - x0), () => {
      k.quad(inner, L, P, L / 2, 0, 0);
      k.quad(outer, L, P + 2.4, L / 2, -2.4, -0.4, PI);
      k.box(deck2, L, 0.22, 0.02, L / 2, 0, 0.01, 0); k.box(galv, L, 0.03, 0.03, L / 2, 0.22, 0.015, 0);
      k.box(coping, L + 0.1, 0.06, 0.52, L / 2, P, -0.2, 0.012);
      for (const s of [0.06, -0.46]) k.box(coping, L + 0.1, 0.1, 0.015, L / 2, P - 0.06, s, 0);
      for (let x = 1.5; x < L; x += 3) k.box(coping, 0.12, 0.075, 0.55, x, P - 0.005, -0.2, 0.005);
    });
  };
  parapet(-14.4, -10, 14.4, -10); parapet(-14, 12.4, -14, -10); parapet(14, -10, 14, 12.4); parapet(14.4, 12, -14.4, 12);

  // kerbs carrying the strip light
  const kerb = (x0, z0, x1, z1, h, w) => {
    const L = Math.hypot(x1 - x0, z1 - z0);
    k.at(x0, 0, z0, Math.atan2(-(z1 - z0), x1 - x0), () => {
      k.box(cap, L, h, w, L / 2, 0, -w / 2, 0.015);
      k.box(iron, L, 0.05, 0.03, L / 2, h * 0.45, 0.005, 0); k.box(led, L - 0.1, 0.025, 0.02, L / 2, h * 0.45 + 0.012, 0.02, 0);
    });
  };
  kerb(-KX, KZ, KX, KZ, 0.3, 0.38);
  kerb(-KX, KE, -KX, KZ, 0.12, 0.24); kerb(KX, KZ, KX, KE, 0.12, 0.24);
  kerb(-13.68, 2, -13.68, -9.5, 0.3, 0.32); kerb(13.68, -9.5, 13.68, -2.5, 0.3, 0.32);

  // ------------------------------------------------------------ the building below and the roofs around
  shaft(k, 0, 1, 28.8, 22.8, Y, -2.4);
  k.box(cap, 30, 0.5, 24, 0, -2.9, 1, 0.05);
  // a lower mechanical roof wraps the south and west
  const L2 = -3.5;
  k.floor(deck2, -46, -6, -14.4, 44, L2); k.floor(deck2, -14.4, 12.4, 30, 44, L2); k.floor(deck2, 14.4, 4, 30, 12.4, L2);
  k.span(outer, -14.4, L2, -10.4, 14.4, -2.4, 12.4, { b: 0, skip: 'tb' });
  const edge = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0); k.at(x0, L2, z0, Math.atan2(-(z1 - z0), x1 - x0), () => { k.box(wall, L, 1.0, 0.4, L / 2, 0, -0.2, 0); k.box(coping, L, 0.08, 0.55, L / 2, 1.0, -0.2, 0); k.quad(outer, L, 4, L / 2, -3, -0.41, PI); }); };
  edge(-46, -6, -14.4, -6); edge(-46, 44, -46, -6); edge(30, 44, -46, 44); edge(30, 4, 30, 44); edge(14.4, 4, 30, 4);
  const below = (x, z, w, d) => shaft(k, x, z, w, d, Y, L2 - 3);
  below(-30.2, 19, 32, 50.5); below(7.8, 28.2, 44.6, 32); below(22.2, 8.2, 15.8, 8.6);

  const put = (n, x, z, ry = 0, y = 0, s = 1) => k.piece(n, x, y, z, ry, {}, s);
  const far = [[ 'rpent', -26, 6, PI / 2], ['rpent', 2, 26, 0], ['rchiller', -34, 18, PI / 2], ['rchiller', -34, 26, PI / 2], ['rchiller', -22, 30, 0], ['rchiller', 18, 22, PI / 2], ['rchiller', 14, 34, 0],
    ['rtu_b', -20, 18, 0.0], ['rtu_b', -38, 4, PI / 2], ['rtu_b', -8, 21, 0], ['rtu_b', 22, 9, 0],
    ['rmush', -18, 0, 0], ['rmush', -18, 10, 1], ['rmush', 6, 17, 0], ['rmush', -30, 38, 0], ['rmush', 26, 16, 2], ['rmush2', -40, 34, 0], ['rmush2', 10, 28, 0],
    ['rstack', -24, 22, 0], ['rstack', -23, 22.5, 0], ['rstack', 8, 38, 0], ['rdish', -40, -2, 2.6], ['rdish', -37, -2.5, 2.8], ['rdish', 27, 40, 3], ['rgoose', -6, 30, 1], ['rgoose', 20, 40, 2]];
  k.in('noshadow', () => {
    far.forEach(([n, x, z, ry], i) => { if (k.d >= 3 || i % 2 === 0) put(n, x, z, ry, L2, n === 'rpent' ? 1.5 : 1); });
    for (let i = 0; i < 6; i++) put('rduct', -22 + i * 3.6, 15, 0, L2);
    for (let i = 0; i < 5; i++) put('rduct', -28, 12 + i * 3.6, PI / 2, L2);
    for (let i = 0; i < 6; i++) put('rrack', -40 + i * 4, 41, 0, L2);
  });

  // ------------------------------------------------------------ stair house
  k.at(8, 0, 9, 0, () => {
    const H = 3.1;
    // shell with a real doorway on the north face
    k.wall(wall, 2, -2, -2, -2, H, { t: 0.25, holes: [{ at: 2, w: 1.24, y1: 2.22 }] });
    k.wall(wall, -2, -2, -2, 2, H, { t: 0.25 }); k.wall(wall, -2, 2, 2, 2, H, { t: 0.25 }); k.wall(wall, 2, 2, 2, -2, H, { t: 0.25 });
    k.box(cap, 4.3, 0.22, 4.3, 0, H, 0, 0.02); k.box(coping, 4.4, 0.06, 4.4, 0, H + 0.22, 0, 0.01);
    for (let i = 0; i < 4; i++) k.at(0, 0, 0, i * PI / 2, () => { D.mould(k, cap, -2.05, 2.05, H - 0.18, { kind: 'cornice', d: 0.1, h: 0.18, z: 2 }); k.at(0, 0, 2, 0, () => { if (i !== 2) { k.box(deck2, 4, 0.25, 0.02, 0, 0, 0.01, 0); D.wearWall(k, -2, 2, H, 0.5, 0.006); } else { D.wearWall(k, -2, -0.7, H, 0.5); D.wearWall(k, 0.7, 2, H, 0.5); } }); });
    // the landing inside
    const inside = k.m('plaster', night ? '#a89c88' : '#6a645c');
    k.room(inside, -1.7, -1.74, 1.7, 1.7, 2.8, { floor: cap, ceil: inside, ceilLayer: '', doors: [{ side: 'n', at: 0, w: 1.24, h: 2.22 }], t: 0.02 });
    k.box(night ? k.glow('#ffd8a8', 3) : k.c('#e8e8e8'), 0.9, 0.05, 0.2, 0, 2.74, 0, 0);
    for (let i = 0; i < 6; i++) k.box(cap, 1.2, 0.18 * (6 - i), 0.28, 1.0, 0, 1.5 - i * 0.28, 0);
    k.rod(galv, [0.4, 2.0, 1.6], [0.4, 1.0, 0], 0.02);
    k.at(0, 0, -2, PI, () => {
      k.frame(k.m('painted_metal', '#5a4c44', { wear: 0.4, dirt: 0.4 }), 0, 0, 1.24, 2.22, { d: 0.27, w: 0.07 });
      for (const s of [-1, 1]) k.box(iron, 0.05, 2.22, 0.03, s * 0.6, 0, -0.12, 0);
      k.box(galv, 1.3, 0.02, 0.3, 0, 0, -0.1, 0);
      A.pic('access', 0.5, 0.31, 1.25, 1.6, 0.012, 0, { kind: 'satin' });
      k.piece('rwallpack', 0, 2.62, 0);
      k.piece('rconduit', -1.85, 0, 0, 0, {}, [0.45, 1.05, 1]);
      if (night) { k.light([0, 2.45, 0.7], '#ffc898', 6, 10, { pri: 14, glow: 0.5 }); k.light([0, 2.2, -1.6], '#ffc890', 5, 6, { pri: 8 }); }
    });
    k.piece('rladder', -2, 0, 0.8, -PI / 2, {}, [1, 1.03, 1]);
    k.piece('rconduit', 2, 0, 1.6, PI / 2);
    k.piece('rmush2', 0.9, H + 0.28, 0.8); k.piece('rstack', -1.1, H + 0.28, 1.0, 0, {}, 0.7);
  });
  k.ao(8, 9, 4.2, 4.2, 0.5);
  k.stand('rutil', 10.5, 7.6, PI / 2); k.stand('rutil2', 5.6, 10.2, -PI / 2);
  k.stand('rbarrel', 10.6, 10.6, 0.4); k.stand('rbarrel', 11.2, 11.2, 2); k.stand('rtool', 5.5, 8.0, 1.2);

  // ------------------------------------------------------------ plant on the deck
  const fans = [];
  const rtu = (n, x, z, ry) => {
    k.stand(n, x, z, ry, {}, 1, 0.6);
    const I = k.info(n); if (!I?.fans) return;
    k.at(x, 0, z, ry, () => { for (const f of I.fans) { const o = k.object(() => k.piece('rfan', 0, 0, 0, 0, {}, I.fanr * 1.9)); o.position.set(...k.world(...f)); k.add(o); fans.push(o); } });
  };
  rtu('rtu_a', -8, 5, PI); rtu('rtu_b', -3, 8, PI); rtu('rtu_c', 10, 0, -PI / 2);
  k.tick(dt => fans.forEach((f, i) => { f.rotation.y += dt * (7 + i * 1.3); }));
  // ducts leaving the big unit
  put('rduct', -8.6, 8.6, PI / 2); put('rductdrop', -8.6, 10.9, -PI / 2);
  put('rduct2', -6.3, 9.6, 0);
  for (let i = 0; i < 2; i++) put('rrack', 12.9, 5 + i * 4, PI / 2);
  put('rrack', 11.2, 2.6, 0, 0, [0.6, 1, 1]);
  k.stand('rledge', 8.5, 0.5, 0, {}, 1, 0.5);
  k.stand('rmush', 11.5, -7.5, 0.3);
  k.stand('rmast', -12.5, 10.5, 0.2);
  const beacon = k.object(() => k.ball(k.glow('#ff2010', 6), 0.1, 0, 0, 0)); beacon.position.set(-12.5, 9.4, 10.5); k.add(beacon);
  k.tick((dt, t) => { beacon.visible = (t % 2) < 1; });
  // the low conduit Alan catches his foot on
  k.tube(galv, [[3.5, 0.07, 4.2], [6.5, 0.07, 1.8]], 0.045, { seg: 8 }); k.tube(galv, [[3.6, 0.05, 4.32], [6.6, 0.05, 1.92]], 0.03, { seg: 6 });
  for (let i = 0; i < 4; i++) { const t = 0.1 + i * 0.27; k.box(k.c('#222222', 'matte'), 0.34, 0.04, 0.12, 3.55 + 3 * t, 0, 4.26 - 2.4 * t, { ry: Math.atan2(3, -2.4), b: 0.01 }); }
  k.stand('rdome', -10.5, -5.5, 0, {}, 1, 0.5);
  if (night) k.light([-10.5, 2.0, -5.5], '#ffd0a0', 7, 9, { glow: 0.5 });
  // small vents kept to the margins
  for (const [n, x, z, ry] of [['rvtr', -13.2, 1.2, 0], ['rvtr', 13.3, 11.4, 0], ['rvtr', -5.6, 11.4, 0], ['rvtr', 3.6, 11.5, 0], ['rgoose', 4.4, 11.0, PI], ['rmush2', -0.4, 11.2, 0], ['rhatch', -13.0, -1.6, 0], ['rstack', 13.4, 3.4, 0], ['rvtr', 13.2, -9.3, 0], ['rgoose', -13.1, -9.0, 0.8]]) k.stand(n, x, z, ry, {}, 1, 0.4);

  D.wearFloor(k, -14, -10, 14, 12, 0.8, { max: 18, edge: 0.8 });
  for (let i = 0; i < 12; i++) k.decal(i % 3 ? 'stain' : 'water_stain', [r.range(-12, 12), 0.005, r.range(-9, 11)], [0, 1, 0], { size: r.range(1, 3), turn: r() * 6, opacity: 0.35 });
  for (const [x, z] of [[-8, 3.2], [8.4, -1.6], [-3, 6.7]]) k.decal('rust_leak', [x, 0.006, z], [0, 1, 0], { size: 1.4, opacity: 0.4 });

  // ------------------------------------------------------------ the city
  // Laid out for the lenses that look north from the gathering place.
  const face = (x, z) => Math.atan2(-x - 20, -z + 60 - 6);
  const H = (x, z, w, d, h, kind, shape, turn = 0, extra) => [x, z, w, d, h, kind, shape, face(x, z) + turn, extra];
  const heroes = [
    H(330, -430, 170, 32, 125, 'cream', 'palace', -0.3, { wash: '#a8ccff', wk: 1.2 }),
    H(-330, -400, 120, 26, 125, 'white', 'curve', 0.4, { wash: '#80b8ff', wk: 0.8, neon: '#60b0ff' }),
    H(120, -720, 100, 26, 165, 'gold', 'curve', -0.45, { wk: 0.5 }),
    H(-40, -980, 110, 28, 150, 'palace', 'slab', 0.5, { crown: 'cupola', wash: '#ffc880', wk: 1.0 }),
    H(-420, -800, 70, 26, 160, 'bronze', 'y', 0.2),
    H(560, -820, 120, 28, 150, 'sand', 'slab', -0.5, { crown: 'mansard', wash: '#ffb870', wk: 1.0 }),
    H(40, -1350, 110, 30, 190, 'blue', 'step', 0.4, { neon: '#80c0ff' }),
    H(-640, -480, 110, 26, 125, 'cream', 'twin', 0.5, { crown: 'pediment' }),
    H(680, -200, 110, 26, 115, 'teal', 'curve', 0.4),
    H(-600, 160, 100, 26, 120, 'ribbon', 'slab', 0.6),
    H(560, 340, 110, 26, 130, 'precast', 'step', -0.5),
    H(-200, 680, 120, 26, 125, 'silver', 'curve', 0.3),
    H(260, 820, 100, 26, 150, 'gold', 'slab', -0.6),
  ];
  skyline(k, { y: Y, x: 20, z: -60, seed: 21, lx: -160, lz: -640, lh: 210, near: 480, clear: 130, count: 90, gap: 1.1, tall: 0.9, heroes, marks: { pyramid: [800, -1400], needle: [-800, -1500], wheel: [-380, -1300] },
    skip: (x, z) => Math.abs(Math.atan2(x, -z) - Math.atan2(-140, 700)) < 0.07 && z < 0 }, beam);
  // names on the crowns
  const names = [[1, 'n5', 0.86], [2, 'n2', 0.9], [3, 'n1', 0.93], [5, 'n0', 0.93], [6, 'n3', 0.72], [7, 'n4', 0.75]];
  k.in('far', () => {
    for (const [i, n, t] of names) {
      const [x, z, w, d, h, , shape, ry] = heroes[i];
      if (shape === 'twin') continue;
      const off = shape === 'curve' ? 3 : shape === 'step' ? d * 0.41 + 3.5 : d / 2 + 4.5, sw = Math.min(46, w * (shape === 'step' ? 0.55 : 0.5));
      k.at(20 + x, Y, -60 + z, ry, () => A.pic(n, sw, 0, 0, h * t, off, 0, night ? { kind: 'neon', k: 2.6 } : { kind: 'cut', k: 0.9 }));
    }
  });

  // ------------------------------------------------------------ light
  k.ownLight = true;
  if (night) {
    const key = (pos, at, c, p, range, o = {}) => k.light(pos, c, p, range, { at, angle: 0.7, penumbra: 0.85, glow: 0, ...o });
    // cyan off the kerb onto legs and the deck edge
    for (const x of [-4.5, 0, 4.5]) k.light([x, 0.5, -9.0], '#30c0ff', 3.5, 7, { pri: x ? 10 : 18, glow: 0.15, motivate: false });
    // cold edge from the city, a low warm key bounced from the floodlit crown, a little sky
    key([-4.5, 3.4, -12], [0, 1.4, -6.4], '#58b8ff', 26, 16, { angle: 0.6, pri: 24, shadow: true });
    key([5, 2.6, -11.5], [0, 1.4, -6.4], '#70c8ff', 12, 14, { angle: 0.6, pri: 16 });
    key([4.5, 3.4, -3.6], [0, 1.4, -6.8], '#ffd8b8', 20, 12, { pri: 22, shadow: true });
    k.light([-4.5, 2.6, -3.5], '#80b0d8', 3.5, 10, { pri: 12, glow: 0, motivate: false });
    key([5.5, 3.0, 3.5], [8, 1.2, 0.5], '#ffc898', 8, 9, { pri: 10 });
    k.light([-6, 3.2, 2.5], '#ffb880', 5, 9, { pri: 6, glow: 0.3 });
  }
  return { env: night ? {} : { shadowRange: 40 } };
}
