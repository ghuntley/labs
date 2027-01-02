// Phil's school. Classroom x -5..5, z -14..-6 opening south onto a covered walk, lawn and the kerb at z 14.
import { place, arch } from '../../morning/arch/kit.js';
import * as F from '../../morning/arch/furn.js';
import * as G from '../../morning/arch/green.js';
import { window_, roof, cottage } from '../../morning/arch/house.js';
import { carProxy, streetBench, bin } from '../../morning/arch/city.js';
import { text, HAND, SERIF } from '../../morning/arch/art.js';

const PI = Math.PI;

export const build = place(async k => {
  const r = k.rand, A = k.atlas;
  const stone = k.m('stucco', '#c8b898', { dirt: 1.2 }), trim = k.m('limestone', '#d8ccb0'), inner = k.m('drywall', '#d8d4c0'), wood = k.m('wood_light', '#a07a50');

  // ---------------- classroom
  const H = 3.2;
  k.room(inner, -5, -14, 5, -6, H, { floor: k.m('linoleum', '#b8b0a0', { recolor: 0.9 }), ceil: k.m('ceiling_tile', '#d8d6d0', { dirt: 0.3, relief: false }), base: k.c('#5a5048'), wains: k.m('wood_panel', '#a07a50'), wh: 0.9, panels: false, frame: wood, t: 0.15,
    doors: [{ side: 's', at: 3.5, w: 1.6, h: 2.3 }, { side: 'n', at: -2.5, w: 3, y0: 1.0, h: 2.7 }, { side: 'n', at: 2, w: 3, y0: 1.0, h: 2.7 }] });
  for (const x of [-2.5, 2]) k.on('n', -14, x, () => { F.win(k, 0, 1.0, 3, 1.7, { n: 4, rows: 3, frame: k.c('#e8e4d8'), t: 0.04 }); if (!k.lite) F.radiator(k, 1.6, 0); });
  k.at(4.3, 0, -6.05, -1.5, () => F.doorLeaf(k, 1.5, 2.3, -0.75, { m: wood, left: true, panels: false }));
  const chalk = A.cell('chalk', 768, 256, (c, w, h, q) => {
    c.fillStyle = '#2c4a3c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(255,255,255,.03)'; c.fillRect(q() * w, q() * h, 120, 30); }
    const W = '#e8ece4'; text(c, 'Friday!', 130, 50, 48, W, { f: HAND }); text(c, 'Field trip money due TODAY', 250, 110, 30, W, { f: HAND, w: 400 }); text(c, '$90 per student', 160, 155, 30, '#f0e090', { f: HAND, w: 400 }); text(c, 'Homework: ch. 12, pp 204-219', 230, 210, 26, W, { f: HAND, w: 400 });
    c.strokeStyle = W; c.lineWidth = 3; c.beginPath(); c.moveTo(520, 220); c.lineTo(520, 40); c.moveTo(520, 220); c.lineTo(730, 220); c.moveTo(520, 210); c.quadraticCurveTo(650, 200, 720, 60); c.stroke();
  });
  k.on('s', -6, -1.5, () => { F.board(k, chalk, 4.4, 1.4, 0, 1.75, { frame: wood }); F.clock(k, 0, 2.82); });
  const cork = A.cell('cork', 384, 192, (c, w, h, q) => { c.fillStyle = '#a88058'; c.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { c.fillStyle = ['#f4f0e0', '#f0d060', '#e88a8a', '#8ac0e8', '#a8d890'][i % 5]; c.save(); c.translate(20 + (i % 8) * 46, 20 + (i >> 3) * 90 + q() * 10); c.rotate((q() - 0.5) * 0.2); c.fillRect(0, 0, 38, 50); c.fillStyle = '#555'; for (let j = 0; j < 5; j++) c.fillRect(5, 10 + j * 7, 26, 2); c.restore(); } });
  const map = A.cell('map', 384, 224, (c, w, h, q) => { c.fillStyle = '#8ab0c8'; c.fillRect(0, 0, w, h); for (const [x, y, s] of [[80, 70, 50], [120, 150, 30], [200, 60, 30], [210, 120, 40], [270, 70, 60], [310, 160, 22]]) { c.fillStyle = ['#c8b880', '#a8b878', '#d0a878'][x % 3]; c.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28, d = s * (0.6 + q() * 0.5); c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } c.fill(); } });
  k.on('w', -5, -11, () => { F.board(k, map, 2.4, 1.4, 0, 1.9, { frame: wood, tray: false }); F.shelves(k, 3, 0.95, 0, { m: wood, n: 2 }); });
  k.on('e', 5, -10.5, () => { F.board(k, cork, 2.6, 1.3, 0, 1.8, { frame: wood, tray: false }); F.files(k, 2.6, 4); });
  F.put(k, 'desk', -1.5, -7.4, 0, { wood, leather: k.c('#3a4a3a', 'matte') }, [0.9, 1, 0.85]);
  F.books(k, -2.1, 0.8, -7.5, 3); F.stack(k, -1.9, 0.8, -7.2, 3, '#f4f0e8', 0.21, 0.29, 0.01); k.ball(k.c('#b02020', 'gloss'), 0.04, -0.8, 0.84, -7.5, null, 8); F.mug(k, -0.9, 0.8, -7.2, '#3a6aa0');
  for (const z of [-13, -11.4]) for (const x of [-3.4, -1.4, 0.6, 2.6]) {
    F.put(k, 'schair', x, z, PI + r.range(-0.08, 0.08), { accent: k.c('#3a6a8a'), wood2: wood });
    if (r() < 0.6) k.box(k.c(r.pick(['#c03a30', '#f0f0e8', '#3a7a4a']), 'matte'), 0.22, 0.03, 0.28, x + 0.1, 0.75, z, { ry: r(), b: 0 });
    if (r() < 0.4) k.soft(k.c(r.pick(['#2a4a8a', '#a02a2a', '#333333']), 'cloth'), 0.3, 0.4, 0.18, x + 0.5, 0, z - 0.5, 0.06);
  }
  // more of a lived-in classroom
  k.on('n', -14, -0.25, () => F.shelves(k, 1.1, 2.0, 0, { m: wood, d: 0.3 }));
  k.on('n', -14, 4.25, () => { F.files(k, 0.2, 3); k.ball(k.c('#4a7aa8', 'gloss'), 0.16, 0.2, 1.25, 0.3, null, 14); k.cyl(k.m('brass'), 0.06, 0.08, 0.2, 1.02, 0.3); });
  k.on('w', -5, -7.4, () => { F.board(k, cork, 1.6, 0.9, 0, 1.95, { frame: wood, tray: false }); F.files(k, -0.3, 3); F.files(k, 0.3, 3); F.stack(k, 0.3, 1.02, 0.3, 6, ['#f4f0e0', '#e8d8a0']); });
  k.on('w', -5, -13.3, () => F.shelves(k, 1.0, 2.0, 0, { m: wood, d: 0.3 }));
  k.on('e', 5, -8.6, () => { for (let i = 0; i < 3; i++) k.pic(A.poster(4, ['READ', 'VOTE', 'RECYCLE'][i]), 0.45, 0.6, (i - 1) * 0.55, 1.75 + (i % 2) * 0.1, 0.01); });
  k.on('s', -6, 1.7, () => { k.pic(A.poster(4, 'EXAMS'), 0.5, 0.66, 0, 1.9, 0.01); F.extinguisher(k, 0, 0.95); });
  for (const x of [-2.5, 2]) k.on('n', -14, x, () => k.at(0, 0, -0.03, 0, () => F.blinds(k, 2.9, 0.5, 0, 2.2, { m: k.c('#e0dcc8') })));
  bin(k, -3.6, -6.4, '#5a6a5a');
  if (!k.lite) { F.papers(k, 6, [-4, -12.5, 3, -9.5]); for (let i = 0; i < 6; i++) k.soft(k.c(r.pick(['#2a4a8a', '#a02a2a', '#333333', '#3a6a4a', '#c88a20']), 'cloth'), 0.3, 0.4, 0.18, -1.5 + i * 0.42, 0, -13.75, 0.06); }
  for (const x of [-2.5, 2.5]) for (const z of [-12, -8.5]) { F.troffer(k, x, H, z); }
  k.down(-2, 3, -10, '#f4f6ff', 16, 10); k.down(2, 3, -10, '#f4f6ff', 16, 10); k.light([0, 2, -8], '#fff4e4', 8, 8);

  // ---------------- building
  k.wall(stone, 5.2, -14.2, -5.2, -14.2, 8, { t: 0.05, holes: [{ at: 7.7, w: 3, y0: 1, y1: 2.7 }, { at: 3.2, w: 3, y0: 1, y1: 2.7 }] });
  // front skin of the classroom with its door
  k.wall(stone, -5.2, -5.8, 5.2, -5.8, 8, { t: 0.05, holes: [{ at: 8.7, w: 1.6, y1: 2.3 }], frame: trim, fw: 0.15 });
  k.span(stone, -5.2, H, -14.2, 5.2, 8, -5.85, 0);
  for (const s of [-1, 1]) k.span(stone, s * 5.2, 0, -14.2, s * 40, 8, -5.8, { b: 0, skip: 'b' });
  k.box(trim, 80.4, 0.5, 9, 0, 8, -10, 0.03); k.box(trim, 80.2, 0.25, 8.7, 0, 4.3, -10, 0.02);
  roof(k, k.m('roof_tile', '#6a5a50', { recolor: 0.8 }), 80, 8.4, 2.5, 0, 8.5, -10, { eave: 0.2 });
  k.at(0, 0, -5.8, 0, () => {
    for (let x = -36; x <= 36; x += 4.5) {
      if (Math.abs(x) > 6 && x !== -13.5) { window_(k, x, 0.9, 2.4, 2.2, { frame: k.c('#e8e4d8'), nx: 4, ny: 4, head: true, i: 3 }); k.box(trim, 0.6, 8, 0.2, x + 2.25, 0, 0.1, 0.02); }
      window_(k, x, 4.8, 2.2, 2.0, { frame: k.c('#e8e4d8'), nx: 4, ny: 4, head: true });
    }
    // banners
    const ban = A.cell('ban', 96, 256, (c, w, h) => { c.fillStyle = '#a02a24'; c.fillRect(0, 0, w, h); text(c, 'GO', w / 2, 70, 44, '#f0d080', { f: SERIF }); text(c, 'OWLS', w / 2, 130, 30, '#f0d080', { f: SERIF }); c.strokeStyle = '#f0d080'; c.lineWidth = 4; c.strokeRect(6, 6, w - 12, h - 12); });
    for (const x of [-6.75, 6.75, -15.75, 15.75]) k.pic(ban, 0.9, 2.4, x, 5.9, 0.22);
    // main entrance further west
    k.at(-13.5, 0, 0, 0, () => { F.archway(k, trim, 3.2, 3.9, 0, 0, { t: 0.4, d: 0.3, fill: k.m('wood_dark', '#4a3020') }); });
    F.sign(k, 'WESTFIELD HIGH SCHOOL', 9, 0.6, 0, 7.5, 0.05, { bg: null, fg: '#5a4a38', f: SERIF, px: [768, 52] });
  });
  // covered walk
  k.floor(k.m('sidewalk', '#b8b0a4'), -40, -5.8, 40, -2, 0.01);
  k.span(trim, -18, 3.3, -5.8, 18, 3.6, -2.1, 0.03);
  for (const x of [-15, -9, -3, 9, 15]) { k.box(stone, 0.4, 3.3, 0.4, x, 0, -2.5, 0.02); k.box(trim, 0.55, 0.3, 0.55, x, 0, -2.5, 0.02); k.box(trim, 0.55, 0.2, 0.55, x, 3.1, -2.5, 0.02); }
  if (!k.lite) for (const [a, b] of [[-15, -9], [-9, -3], [9, 15]]) k.ext(trim, [[a, 3.3], [a, 2.5], ...arch(b - a, 0.8, 10, 0.7).slice(2).reverse().map(p => [p[0] + (a + b) / 2, p[1] + 2.45]), [b, 2.5], [b, 3.3]], 0.3, 0, 0, -2.5);
  for (const x of [-12, -6, 0, 6, 12]) F.downlight(k, x, 3.3, -4);

  // ---------------- grounds
  k.floor(k.m('grass'), -200, -5.8, 200, 200, 0); k.floor(k.m('grass'), -200, -200, 200, -14, 0);
  k.floor(k.m('sidewalk', '#c0b8aa'), 0.5, -2, 4.5, 12, 0.012); k.floor(k.m('sidewalk', '#c0b8aa'), -200, 12, 200, 14.5, 0.012);
  k.box(k.c('#b02a24'), 400, 0.03, 0.2, 0, 0, 14.5, 0);
  k.floor(k.m('asphalt', '#5c5c5e'), -250, 14.6, 250, 26, 0.008);
  for (let x = -200; x < 200; x += 8) k.floor(k.c('#d8a820', 'matte'), x, 20.2, x + 4, 20.35, 0.015);
  k.floor(k.m('sidewalk'), -250, 26, 250, 28, 0.012);
  F.hedge(k, -11, 5, -5, 5, 0.9, 1.1); F.hedge(k, 6.5, 4, 11.5, 4, 0.9, 1.1);
  streetBench(k, -2, 9, 0, 2); bin(k, -3.6, 9);
  G.bed(k, -19, -1.8, -12, -0.8, ['#f0c040', '#e86a40'], { n: 1 });
  // flag
  k.cyl(k.m('steel'), 0.07, 9, 12, 0, 10, { r2: 0.04 }); k.ball(k.m('gold'), 0.1, 12, 9.05, 10); k.cyl(trim, 0.5, 0.3, 12, 0, 10);
  const flag = k.object(() => { for (let i = 0; i < 7; i++) k.grid(k.c(i % 2 ? '#f0f0f0' : '#b02a30', 'cloth'), 8, 1, (u, v) => [u * 1.8, -i * 0.16 - v * 0.16 - u * 0.1, Math.sin(u * 7) * 0.08 * u]); k.grid(k.c('#2a3a7a', 'cloth'), 4, 1, (u, v) => [u * 0.75, -v * 0.6 - u * 0.04, Math.sin(u * 2.9) * 0.08 * u * 0.42 + 0.01]); k.grid(k.c('#2a3a7a', 'cloth'), 4, 1, (u, v) => [u * 0.75, -v * 0.6 - u * 0.04, Math.sin(u * 2.9) * 0.08 * u * 0.42 - 0.01]); });
  flag.position.set(12.05, 8.8, 10); k.add(flag); k.tick((dt, t) => { flag.rotation.y = 0.4 + Math.sin(t * 0.8) * 0.25; });
  for (const [x, z, s] of [[-15, 6, 1.4], [17, 2, 1.3], [-24, 4, 1.5], [25, 8, 1.4], [-32, 9, 1.2], [33, 3, 1.5], [-5, -24, 1.4], [6, -26, 1.3]]) G.tree(k, 'oak', x, z, s);
  for (const [x, z] of [[-12, -0.2], [13, 0.5], [16, 9], [-12, 10]]) G.tree(k, 'tree', x, z, 0.9);
  k.at(-8, 0, 10.8, 1.0, () => { for (const s of [-1, 1]) k.box(wood, 0.12, 2.6, 0.12, s * 1.1, 0, 0); F.sign(k, 'OWLS PRIDE\nFRIDAY RALLY 3 PM', 2.4, 1.0, 0, 2.2, 0.08, { bg: '#f4f0e4', fg: '#a02a24', border: '#a02a24', back: wood }); });
  for (let x = -60; x <= 60; x += 20) { cottage(k, x, 40, PI); G.many(k, x % 40 ? 'palm2' : 'tree', x + 9, 0, 29.5, 1.2); }
  carProxy(k, 26, 24.2, -PI / 2, '#e0a818', 0, 'bus'); carProxy(k, -16, 16, PI / 2, '#6a2a2a'); carProxy(k, -24, 16, PI / 2, '#8a8e94', 0, 'suv'); carProxy(k, 8, 24.6, -PI / 2, '#2a3a5a'); carProxy(k, -8, 24.6, -PI / 2);
  for (let i = 0; i < 6; i++) k.decal(i % 2 ? 'crack' : 'leaves', [r.range(1, 4), 0.013, r.range(0, 13)], [0, 1, 0], { size: 1.2, opacity: 0.6 });
  k.clutter('litter', [-18, -5.5, 18, -2.5], { density: 0.05, y: 0.01 });
  k.crowd(14, { kind: 'street', area: [-30, -1, -21, 11], seed: 8 }); k.crowd(10, { kind: 'street', area: [21, 0, 30, 11], seed: 9 });
  return { env: { sun: { az: 230, el: 36 }, fog: { density: 0.0015 }, sky: 'clear', skyTint: [1.04, 1.0, 0.95], skySat: 0.9, probes: [{ pos: [0, 1.6, -10], color: '#f0f4ff', power: 0.8, radius: 7 }] } };
});
