// Outside the Littlest Chapel. Building x -6..6, z -26..-8; lot to the south; road along z 30; back lane along z -30.
import { place, arch, heartPts } from '../arch/kit.js';
import * as F from '../arch/furn.js';
import * as G from '../arch/green.js';
import { roof, cottage } from '../arch/house.js';
import { skyline, tower, needle, parkedCar, poles, bin, block, billboard, ad, streetBench } from '../arch/city.js';
import { text, heart, SERIF } from '../arch/art.js';

const PI = Math.PI;
// One lot is small enough to merge its repeats.
const many = (k, kind, x, y, z, s) => G.tree(k, kind, x, z, s, { y });

export const build = place(async k => {
  const r = k.rand, A = k.atlas;
  const stucco = k.m('stucco', '#f2f0ec', { dirt: 0.6 }), white = k.c('#f6f4f0'), pink = k.m('painted_metal', '#e04a80', { wear: 0.8 }), red = k.c('#d8283a', 'cloth');
  const slate = k.m('roof_tile', '#5a6068', { recolor: 1 }), conc = k.m('concrete', '#b8b2a8', { dirt: 1.2 }), grass = k.m('grass', '#5c7a34');

  // ---------------- ground
  k.floor(k.m('asphalt', '#4c4c4e', { scale: 2, wear: 1.5, dirt: 1.4 }), -60, -40, 70, 24, 0);
  k.floor(k.m('asphalt', '#5e5e62'), -600, 24, 600, 38, 0);
  k.floor(k.m('dirt', '#a89880', { scale: 3 }), -600, -600, 600, 600, -0.06);
  for (const z of [30.8, 31.1]) k.floor(k.c('#d8a830', 'matte'), -400, z, 400, z + 0.12, 0.012);
  for (let x = -300; x < 300; x += 12) for (const z of [27.4, 34.5]) k.floor(k.c('#e0dcd0', 'matte'), x, z, x + 4, z + 0.12, 0.012);
  k.span(k.m('sidewalk'), -300, 0, 38, 300, 0.14, 41, 0);
  // pavement in front of the chapel, lawns either side
  k.floor(k.m('pavers', '#c8b8a8'), -7, -8, 12, -6.6, 0.01); k.floor(k.m('pavers', '#c8b8a8'), -1.6, -6.6, 1.6, -3.5, 0.01);
  k.floor(k.c('#b8202a', 'matte'), -0.8, -8, 0.8, -4.2, 0.016);
  k.floor(grass, -19.5, -26, -6, 3.5, 0.008); k.floor(grass, 6, -14, 13, -6.6, 0.008);
  k.box(conc, 13.5, 0.06, 0.2, -12.75, 0, 3.5, 0.01);
  k.lathe(k.m('pavers', '#c8b8a8'), [[3.4, 0.02], [0, 0.02]], -9, 0, -1, { seg: 32 });
  // bays
  const paint = k.c('#e4e0d4', 'matte');
  for (let i = 0; i <= 5; i++) k.floor(paint, -19 + i * 3 - 0.06, 4.2, -19 + i * 3 + 0.06, 9.2, 0.012);
  for (let i = 0; i <= 6; i++) { const z = -22 + i * 3; k.floor(paint, 24, z, 29, z + 0.12, 0.012); if (i < 6) k.box(conc, 0.25, 0.12, 1.8, 29.2, 0, z + 1.5, 0.02); }
  for (let i = 0; i < 16; i++) k.decal(r.pick(['oil', 'oil', 'stain', 'stain2', 'patch', 'crack']), [r.range(-18, 28), 0.014, r.range(-4, 22)], [0, 1, 0], { size: r.range(0.8, 1.8), opacity: 0.45, turn: r() * 6 });
  for (let i = 0; i < 4; i++) k.decal('skid', [r.range(-10, 20), 0.014, r.range(12, 20)], [0, 1, 0], { size: [2, 6], opacity: 0.5, turn: PI / 2 + r.range(-0.3, 0.3) });
  for (let i = 0; i < 5; i++) k.decal('confetti', [r.range(-2, 2), 0.02, r.range(-6, -2)], [0, 1, 0], { size: 1.2, opacity: 0.8 });

  // ---------------- the chapel
  const W = 12, D = 18, E = 3.4, RISE = 6.2;
  k.box(stucco, W, E, D, 0, 0, -17, { b: 0, skip: 'b' });
  roof(k, slate, D, W, RISE, 0, E, -17, { ry: PI / 2, gable: true, wall: stucco, trim: pink, eave: 0.6 });
  k.box(pink, W + 0.06, 0.3, D + 0.06, 0, 0, -17, 0);
  const logo = A.cell('logo', 384, 352, (c, w, h, q) => {
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { const a = i / 40 * PI * 2, x = w / 2 + Math.cos(a) * 160, y = h / 2 + Math.sin(a) * 140; c.fillStyle = i % 2 ? '#4a8a4a' : '#f0a0b8'; c.beginPath(); c.arc(x, y, 14 + q() * 8, 0, 7); c.fill(); }
    c.fillStyle = '#fff'; heart(c, w / 2, h / 2 + 12, 150); c.fill(); c.fillStyle = '#d8284a'; heart(c, w / 2, h / 2 + 12, 136); c.fill();
    text(c, 'The Littlest', w / 2, 140, 44, '#fff', { f: SERIF, style: 'italic', max: 200 }); text(c, 'CHAPEL', w / 2, 190, 56, '#ffe080', { f: SERIF, max: 190 });
  });
  const stained = A.cell('stained', 96, 192, (c, w, h, q) => {
    c.clearRect(0, 0, w, h); c.beginPath(); c.moveTo(0, h); c.lineTo(0, w / 2); c.arc(w / 2, w / 2, w / 2, PI, 0); c.lineTo(w, h); c.closePath(); c.clip();
    for (let y = 0; y < h; y += 24) for (let x = 0; x < w; x += 24) { c.fillStyle = ['#c88a40', '#b04a6a', '#4a6a9a', '#d8c890', '#6a4a8a'][q() * 5 | 0]; c.fillRect(x, y, 24, 24); c.strokeStyle = '#2a2420'; c.lineWidth = 3; c.strokeRect(x, y, 24, 24); }
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(200,220,255,.35)'); g.addColorStop(0.5, 'rgba(0,0,0,.15)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  const lancet = (x, y = 1.0, w = 1.0, h = 2.0) => { F.archway(k, white, w, h, x, y, { t: 0.12, d: 0.12, fill: k.c('#3a3440', 'gloss'), key: false }); k.pic(stained, w, h, x, y + h / 2, 0.03); k.box(pink, w + 0.4, 0.1, 0.2, x, y - 0.1, 0.1, 0.01); };
  const rake = () => { for (const s of [-1, 1]) { const L = Math.hypot(W / 2 + 0.6, RISE), a = Math.atan2(RISE, W / 2 + 0.6); k.at(s * (W / 2 + 0.6) / 2, E + RISE / 2 - 0.2, 0.62, 0, () => k.box(pink, L + 0.1, 0.45, 0.12, 0, -0.22, 0, 0.02), 1, 0, -s * a); } };
  k.at(0, 0, -8, 0, () => {
    rake();
    k.ext(white, heartPts(1.75), 0.12, 0, 6.0, 0.06); k.pic(logo, 3.9, 3.6, 0, 6.0, 0.14);
    // entrance arch with flowers and a red awning
    F.archway(k, white, 2.2, 3.0, 0, 0, { t: 0.3, d: 0.35, fill: k.c('#2a2428', 'gloss') });
    k.at(0, 0, 0.06, 0, () => { F.doorLeaf(k, 1.05, 2.2, -0.53, { m: white, handle: k.m('gold') }); F.doorLeaf(k, 1.05, 2.2, 0.53, { m: white, handle: k.m('gold'), left: true }); });
    for (const s of [-0.53, 0.53]) k.ext(k.c('#3a3440', 'gloss'), arch(0.5, 0.8, 8), 0.02, s, 1.2, 0.11);
    const P = [[-1.55, 0.2, 0.42], ...Array.from({ length: 13 }, (_, i) => { const a = PI - i / 12 * PI; return [Math.cos(a) * 1.55, 1.9 + Math.sin(a) * 1.55, 0.42]; }), [1.55, 0.2, 0.42]];
    k.tube(white, P, 0.06); G.garland(k, P, { colors: ['#ffffff', '#f8c0d0', '#f07a9a'], size: 0.22, step: 0.1 });
    // dome awning
    k.lathe(red, [[1.2, 0], [1.2, 0.18], [1.1, 0.5], [0.8, 0.85], [0.4, 1.05], [0, 1.1]], 0, 2.3, 0.05, { a0: -PI / 2, a1: PI / 2, seg: 20, s: [1, 0.7, 0.75] }); k.lathe(white, [[1.21, 0], [1.21, 0.05]], 0, 2.3, 0.05, { a0: -PI / 2, a1: PI / 2, seg: 20, s: [1, 1, 0.75] });
    for (const s of [-1, 1]) {
      lancet(s * 3.1, 1.2, 0.9, 1.8); lancet(s * 4.8, 1.2, 0.9, 1.8);
      k.box(k.c('#d8b060', 'metal'), 0.16, 0.36, 0.16, s * 2.15, 1.9, 0.12); k.box(k.glow('#ffd8a0', 1.2), 0.12, 0.26, 0.18, s * 2.15, 1.95, 0.12, 0);
      // planter
      k.box(stucco, 3, 0.5, 0.8, s * 4.5, 0, 0.8, 0.03); k.box(pink, 3.06, 0.08, 0.86, s * 4.5, 0.46, 0.8, 0.01);
    }
  });
  for (const s of [-1, 1]) G.bed(k, s * 4.5 - 1.4, -7.55, s * 4.5 + 1.4, -6.85, ['#ffffff', '#f07a9a', '#e83a5a'], { y: 0.5, n: 3, s: 0.9 });
  k.at(0, 0, -26, PI, () => { rake(); F.wallDoor(k, 2, { m: k.m('painted_metal', '#b8b0a8'), frame: white, panels: false }); F.vent(k, 1, 0.6, -2, 2.2, 0.01); k.wdecal('leak', -3.5, 2.4, { size: [1.2, 2] }); k.wdecal('grime', 0, 0.6, { size: [10, 1.2], opacity: 0.6 }); });
  for (const s of [-1, 1]) k.at(s * 6, 0, -17, s * PI / 2, () => {
    // local x runs north on the east side, south on the west
    for (const x of [-6.5, -3, 0.5, 4]) { const lx = s > 0 ? x : -x; lancet(lx, 1.0, 1.1, 2.0); if (!k.lite) k.box(pink, 1.6, 0.06, 0.7, lx, 3.2, 0.35, { rx: 0.35, b: 0 }); }
    if (s > 0) { F.wallDoor(k, 7, { m: white, frame: pink, handle: k.m('gold') }); k.box(pink, 1.6, 0.08, 0.9, 7, 2.6, 0.45, 0.01); F.sign(k, 'OFFICE', 0.7, 0.2, 7, 2.85, 0.03, { bg: '#ffffff', fg: '#d8284a', px: [192, 56] }); k.box(conc, 1.8, 0.03, 1.2, 7, 0, 0.6, 0); }
    else k.box(k.c('#9a9a98'), 1.2, 1.0, 0.9, -7, 0, 0.5, 0.02);
    for (const x of [-8.8, 8.8]) k.box(white, 0.1, E, 0.1, x, 0, 0.06, 0);
  });
  // steeple
  k.at(0, E + RISE - 1.2, -11.5, 0, () => {
    k.box(stucco, 1.8, 3.2, 1.8, 0, 0, 0, 0.02); k.box(pink, 2.1, 0.2, 2.1, 0, 3.2, 0, 0.02);
    for (let i = 0; i < 4; i++) k.at(0, 0, 0, i * PI / 2, () => { k.ext(k.c('#2a2428'), arch(0.7, 1.3, 8), 0.04, 0, 1.6, 0.9); k.box(pink, 1.0, 0.1, 0.1, 0, 1.5, 0.92, 0); });
    k.cyl(white, 1.35, 5.5, 0, 3.4, 0, { r2: 0.03, seg: 8, ry: PI / 8 });
    k.ext(k.c('#e83a70', 'gloss'), heartPts(0.4), 0.1, 0, 9.2, 0);
  });

  // ---------------- fountain
  const stone = k.m('limestone', '#e6e0d4');
  k.at(-9, 0, -1, 0, () => {
    k.lathe(stone, [[2.2, 0], [2.2, 0.5], [2.28, 0.55], [2.28, 0.65], [1.95, 0.65], [1.95, 0.2], [0, 0.2]], 0, 0, 0, { seg: 36 });
    k.cyl(k.m('water', '#3a98b8'), 1.96, 0.02, 0, 0.48, 0, { seg: 32 });
    // the spout sits off-centre to leave room for Eddie
    k.at(-0.7, 0, -0.2, 0, () => {
      k.lathe(stone, [[0.4, 0.2], [0.22, 0.6], [0.18, 1.1], [0.75, 1.4], [0.75, 1.52], [0.15, 1.5], [0.12, 2.0], [0.4, 2.2], [0.4, 2.28], [0, 2.28]], 0, 0, 0, { seg: 20 });
      k.ball(stone, 0.16, 0, 2.45, 0, [1, 1.3, 1]);
      if (!k.lite) for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2, c = Math.cos(a), s = Math.sin(a); k.tube(k.glass('#e0f4ff', 0.35), [[s * 0.74, 1.5, c * 0.74], [s * 0.9, 1.3, c * 0.9], [s * 1.0, 0.5, c * 1.0]], 0.03, { smooth: 6, seg: 4 }); }
    });
  });
  k.decal('puddle', [-6.6, 0.025, 0.4], [0, 1, 0], { size: 1.6, opacity: 0.6 });

  // ---------------- gazebo
  k.at(9.5, 0, -9, 0, () => {
    k.cyl(white, 1.6, 0.25, 0, 0, 0, { seg: 8, ry: PI / 8 });
    const V = i => { const a = i / 8 * PI * 2 + PI / 8; return [Math.sin(a) * 1.45, Math.cos(a) * 1.45]; };
    for (let i = 0; i < 8; i++) {
      const [x, z] = V(i), [x2, z2] = V(i + 1); k.cyl(white, 0.06, 2.4, x, 0.25, z, { seg: 8 });
      if (i !== 7 && i !== 5) { F.railing(k, x, z, x2, z2, { m: white, h: 0.8, y: 0.25, pickets: true, rails: 1 }); }
      G.garland(k, [[x, 2.55, z], [(x + x2) / 2, 2.3, (z + z2) / 2], [x2, 2.55, z2]], { size: 0.12, colors: ['#ffffff', '#f08aa8'] });
    }
    k.cyl(white, 1.75, 0.2, 0, 2.6, 0, { seg: 8, ry: PI / 8 }); k.cyl(pink, 1.95, 1.3, 0, 2.8, 0, { r2: 0.1, seg: 8, ry: PI / 8 }); k.ball(white, 0.12, 0, 4.15, 0);
    for (const s of [-0.5, 0.5]) F.put(k, 'wchair', s, -0.3, 0, {}, 1, 0.25);
  });
  // garden west of the chapel
  for (let z = -12; z > -22; z -= 1.6) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) F.put(k, 'wchair', -13 + s * (1.2 + i * 0.7), z, PI);
  k.at(-13, 0, -23.5, 0, () => { const P = [[-1.4, 0, 0], ...Array.from({ length: 11 }, (_, i) => { const a = PI - i / 10 * PI; return [Math.cos(a) * 1.4, 1.8 + Math.sin(a) * 1.2, 0]; }), [1.4, 0, 0]]; k.tube(white, P, 0.05); G.garland(k, P, { size: 0.2 }); });
  F.picketFence(k, -19.4, -8, -19.4, -26); F.picketFence(k, -19.4, -26, -6.5, -26);
  for (const [x, z] of [[-17.5, -10], [-17.8, -18], [-17, -24], [-8, -24.5], [-18.6, -3.5], [-12.5, -4.2]]) G.tree(k, 'palm', x, z, r.range(0.8, 1.1));
  for (const [x, z] of [[12.2, -12.8], [7, -13], [12.5, -7.2]]) G.tree(k, x > 12 && z > -8 ? 'bush' : 'palm', x, z, 0.8);
  for (let z = -9; z > -22; z -= 2.5) many(k, 'rose', -7.2, 0, z, 1);
  G.bed(k, -16, 2.2, -12.8, 3.2, ['#ffffff', '#f07a9a']);

  // ---------------- roadside sign
  const board = A.cell('board', 384, 192, (c, w, h) => { c.fillStyle = '#f8f6f0'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8284a'; c.lineWidth = 12; c.strokeRect(6, 6, w - 12, h - 12); ['WEDDINGS THAT LAST', 'FREE MUGS FOR TWO', '24 HRS · 7 DAYS'].forEach((t, i) => text(c, t, w / 2, 48 + i * 50, 36, i === 1 ? '#c8202a' : '#1a1a1a', { max: w - 50, w: 800 })); });
  k.at(-1, 0, 22.6, 0, () => {
    k.box(stucco, 5, 0.5, 1.4, 0, 0, 0, 0.03);
    k.cyl(white, 0.22, 7.5, 0, 0.5, 0, { seg: 12 });
    k.at(0, 0, 0, 0.9, () => {
      k.box(white, 2.8, 3.4, 0.4, 0, 5.2, 0, 0.03); k.ext(white, [[-1.6, 0], [1.6, 0], [0, 1.5]], 0.5, 0, 8.6, 0); k.box(pink, 3.0, 0.2, 0.5, 0, 5.05, 0, 0.02);
      k.box(white, 3.2, 1.6, 0.3, 0, 3.2, 0, 0.02);
      for (const s of [-1, 1]) { k.pic(logo, 2.6, 2.4, 0, 6.9, s * 0.21, s > 0 ? 0 : PI); k.pic(board, 3.1, 1.5, 0, 4.0, s * 0.16, s > 0 ? 0 : PI); }
    });
  });
  G.bed(k, -3.3, 22.1, 1.3, 23.1, ['#f07a9a', '#ffffff'], { y: 0.5, n: 2 });
  // kerbside planting between the entrances
  for (const [x0, x1] of [[-11, -4], [2, 12], [28, 40], [-42, -29]]) {
    k.span(conc, x0, 0, 22.2, x1, 0.15, 23.8, 0.02); k.floor(k.m('gravel', '#b09a80'), x0 + 0.15, 22.35, x1 - 0.15, 23.65, 0.16);
    for (let x = x0 + 1; x < x1 - 0.5; x += 2.2) many(k, (x | 0) % 2 ? 'agave' : 'bush', x, 0.15, 23, 0.9);
    many(k, 'palm2', (x0 + x1) / 2, 0.15, 23, r.range(0.8, 1.0));
  }
  for (let i = 0; i <= 3; i++) k.floor(paint, 1 + i * 3, 17.5, 1.12 + i * 3, 22, 0.012);
  // a second, smaller board near the door
  k.at(-7.2, 0, -6.4, 0.5, () => { k.cyl(white, 0.07, 3.2, 0, 0, 0); k.box(white, 1.7, 0.9, 0.1, 0, 2.5, 0, 0.01); k.pic(board, 1.6, 0.8, 0, 2.95, 0.06); k.pic(board, 1.6, 0.8, 0, 2.95, -0.06, PI); });

  // ---------------- petting zoo next door
  const wood = k.m('wood_light', '#8a6a4a', { wear: 1.5, dirt: 1.3 });
  const rail = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 2); k.at(x0, 0, z0, Math.atan2(-(z1 - z0), x1 - x0), () => { for (let i = 0; i <= n; i++) k.box(wood, 0.12, 1.25, 0.12, L * i / n, 0, 0, 0.01); for (const y of [0.35, 0.7, 1.05]) k.box(wood, L, 0.12, 0.04, L / 2, y, 0.08, 0.005); }); };
  k.floor(k.m('dirt', '#9a8468'), -29.5, -5, -20, 9, 0.012);
  rail(-20, 9, -20, -5); rail(-20, -5, -29.5, -5); rail(-29.5, -5, -29.5, 9); rail(-29.5, 9, -20, 9);
  k.at(-27.5, 0, -2.5, PI / 2, () => { const barn = k.m('wood_panel', '#9a3a2a', { wear: 1.5 }); k.box(barn, 4, 2.4, 3, 0, 0, 0, 0); roof(k, k.m('corrugated', '#8a8a88'), 3, 4, 1.2, 0, 2.4, 0, { ry: PI / 2, gable: true, wall: barn, eave: 0.3 }); k.box(k.c('#2a2018', 'matte'), 1.4, 1.9, 0.05, 0, 0, 1.51, 0); k.frame(white, 0, 0, 1.4, 1.9, { d: 0.05 }); });
  const hay = k.c('#c8a860', 'matte'); for (const [x, y, z, a] of [[-25, 0, 6.5, 0.2], [-24, 0, 7.2, 0.5], [-24.6, 0.45, 6.8, 0.3], [-22.5, 0, -3.5, 1.2]]) k.box(hay, 1.0, 0.45, 0.5, x, y, z, { ry: a, b: 0.05 });
  k.box(k.c('#8a8e90', 'metal'), 0.6, 0.4, 1.8, -23, 0, 1, 0.02); k.floor(k.c('#4a6a78', 'gloss'), -23.25, 0.15, -22.75, 1.85, 0.41);
  k.at(-20, 0, 2, PI / 2, () => { for (const s of [-1.3, 1.3]) k.box(wood, 0.14, 3, 0.14, s, 0, 0); F.sign(k, 'GOAT PATCH\nPETTING ZOO', 3.0, 0.9, 0, 2.9, 0.1, { bg: '#f0e0b0', fg: '#7a3a1a', f: SERIF, worn: true, back: wood, px: [384, 116] }); });
  const goats = [[-20.9, 2.4, 1.4, '#eee6d8', '#d8284a'], [-23.5, 5, 0.8, '#8a6a4a', '#2a4aa0'], [-21.5, -1.2, 2.0, '#5a4a40', '#d8284a']].map(([x, z, a, fur, tie], i) => {
    const o = k.object(() => { if (!k.piece('goat', 0, 0, 0, 0, { fur: k.c(fur, 'matte'), accent: k.c(tie, 'gloss') })) k.box(k.c(fur, 'matte'), 0.4, 0.8, 1, 0, 0.2, 0); });
    o.position.set(x, 0, z); o.rotation.y = a; k.add(o); return { o, a, i };
  });
  let bleat = 0;
  k.cues.goat = () => { bleat = 1.6; };
  k.tick((dt, t) => { bleat = Math.max(0, bleat - dt); for (const g of goats) { const hop = bleat > 0 ? Math.abs(Math.sin((bleat + g.i * 0.2) * 9)) * 0.25 * Math.min(1, bleat) : 0; g.o.position.y = hop; g.o.rotation.y = g.a + Math.sin(t * 0.4 + g.i * 2) * 0.5; g.o.rotation.x = bleat > 0 ? -0.15 * Math.sin(bleat * 9) : 0; } });

  // ---------------- parked cars and back-of-house
  parkedCar(k, -14.5, 6.7, PI, '#e8e8e8');
  parkedCar(k, 26.5, -17.5, PI / 2, '#f0f0f0', 0, 'van'); parkedCar(k, 26.5, -11.5, PI / 2, '#2a3a5a'); parkedCar(k, 26.5, -5.5, PI / 2, '#8a1a1a', 0, 'suv');
  k.at(2.5, 0, -27, PI, () => { k.box(k.m('painted_metal', '#2a5a3a', { wear: 1.6, dirt: 1.6 }), 2.0, 1.3, 1.3, 0, 0.1, 0, 0.03); k.box(k.c('#1a1a1a', 'matte'), 2.05, 0.06, 1.35, 0, 1.4, 0, 0.01); });
  bin(k, 6.6, -20.5); bin(k, 6.5, -21.2, '#3a4a6a');
  k.clutter('garage', [-5, -27.8, 0.5, -26.4], { count: 6, only: ['carton', 'crate', 'pail', 'pallet'] });
  k.clutter('wedding', [-18, -22, -8.5, -11], { count: 10, only: ['petals', 'confetti', 'blooms', 'lantern'] });
  for (let i = 0; i < 6; i++) k.decal(r.pick(['oil', 'crack', 'litter']), [r.range(-10, 30), 0.014, r.range(-33, -28)], [0, 1, 0], { size: 1.8, opacity: 0.6 });
  for (const [x, z, a] of [[-19, 21, PI * 0.75], [31, 8, -PI / 2], [31, -24, -PI / 2]]) F.put(k, 'streetlamp', x, z, a);
  streetBench(k, -13.5, -7.5, 0.6);

  // ---------------- neighbours
  const cinder = k.m('concrete', '#b0a898', { seams: [0.4, 0.2] });
  k.span(cinder, -60, 0, -36.3, 60, 2.0, -36, 0); k.span(cinder, 42, 0, -36, 42.3, 1.6, 22, 0); k.span(cinder, -32.3, 0, -36, -32, 1.6, 22, 0);
  k.at(10, 0, -36, 0, () => { k.wdecal('graffiti', -14, 1.1, { size: [3, 1.5] }); k.wdecal('sign_keepout', 8, 1.3, { size: 0.6 }); k.wdecal('grime', 0, 0.5, { size: [30, 1], opacity: 0.6 }); });
  poles(k, -200, -38, 200, -38, 40); poles(k, -200, 42, 200, 42, 45);
  const tint = c => k.mt('stucco', c, { relief: false });
  block(k, -10, -52, 40, 16, 9, 0, { wall: tint('#e0dcd4'), shop: false, band: '#c8a0b0' });
  block(k, 35, -55, 30, 18, 6, 0, { wall: tint('#d0c0a8'), shop: false });
  block(k, -55, -50, 30, 16, 7, 0, { wall: tint('#c8b8a0'), shop: false });
  block(k, -48, -12, 20, 24, 5.5, PI / 2, { wall: tint('#e8d8c0'), sign: 'TUXEDO TOWN', awning: '#2a2a40', signBg: '#1a1a2a', signFg: '#f0f0f0' });
  block(k, 58, -10, 24, 20, 6, -PI / 2, { wall: tint('#d8c8b8'), sign: 'LUCKY PAWN & LOAN', awning: '#c89a20', signBg: '#f0d040', signFg: '#a01818' });
  block(k, 60, 14, 16, 20, 5.5, -PI / 2, { wall: tint('#c8d0c8'), sign: 'DESERT BLOOMS', awning: '#3a8a5a' });
  const shops = [['BAIL BONDS 24/7', '#f4f0e4', '#b02030', '#8a2a2a'], ['RINGS R US', '#1a2a5a', '#ffd860', '#2a3a8a'], ['SOUVENIRS', '#f0c040', '#a01818', '#c83030'], ['MOTEL SUNSET', '#f8e8e0', '#d05a30', '#d07a40'], ['TATTOO & TAN', '#201020', '#ff70c0', '#603060'], ['DRIVE-THRU DONUTS', '#f8d0e0', '#a02a60', '#e070a0']];
  shops.forEach(([sign, signBg, signFg, awning], i) => block(k, -75 + i * 30, 58 + (i % 2) * 4, 22, 16, i === 3 ? 9 : 5.5, PI, { wall: tint(['#e0d0b8', '#d8d8d0', '#e8c8b0'][i % 3]), sign, signBg, signFg, awning }));
  for (let x = -90; x < 100; x += 13) { many(k, x % 2 ? 'palm2' : 'palm', x + r() * 3, 0.14, 40.5, r.range(0.9, 1.2)); }
  for (let x = -50; x < 60; x += 9) many(k, x % 2 ? 'palm' : 'tree', x + r() * 3, 0, -40 - r() * 2, r.range(0.9, 1.3));
  for (let z = -30; z < 20; z += 8) { many(k, 'palm', 36 + r() * 3, 0, z, r.range(0.9, 1.2)); if (z < -6 || z > 10) many(k, 'palm2', -27 - r() * 3, 0, z, r.range(0.9, 1.2)); }
  for (let i = 0; i < 6; i++) cottage(k, -80 + i * 32, -80, 0, { two: i % 2 === 0 });
  billboard(k, 48, -70, -0.4, ad(k, 2), { w: 16, y: 12 }); billboard(k, -60, 80, PI + 0.4, ad(k, 3), { w: 16, y: 10 });
  k.in('far', () => { needle(k, -260, 0, -700, 330); tower(k, 300, -800, 90, 26, 130, 'gold', { far: true, shape: 'curve', ry: -0.4 }); tower(k, 520, -600, 80, 24, 110, 'white', { far: true, shape: 'y' }); });
  skyline(k, { y: -0.3, seed: 12, near: 500, clear: 260, count: 40, landmarks: false, heroes: [[200, 700, 90, 24, 140, 'bronze', 'curve'], [-300, 800, 90, 24, 120, 'blue', 'slab'], [600, 500, 80, 24, 110, 'rose', 'step']] });
  return { env: { sun: { az: 215, el: 50 }, shadowRange: 50, looks: { vegas_day: { sky: 'clear', sat: 1.0, fog: { density: 0.0006 } } } } };
});
