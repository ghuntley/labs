// Phil's school. Classroom x -5..5, z -14..-6 opening south onto a covered walk, lawn and the kerb at z 14.
import { place, arch } from '../../morning/arch/kit.js';
import * as F from '../../morning/arch/furn.js';
import * as G from '../../morning/arch/green.js';
import * as D from '../../morning/arch/dress.js';
import { DESKS } from '../places.js';
import { window_, roof, cottage } from '../../morning/arch/house.js';
import { carProxy, parkedCar, streetBench, bin } from '../../morning/arch/city.js';
import { text, HAND, SERIF } from '../../morning/arch/art.js';

const PI = Math.PI;

export const build = place(async k => {
  const r = k.rand, A = k.atlas;
  const stone = k.m('stucco', '#c8b898', { dirt: 1.2 }), trim = k.m('limestone', '#d8ccb0'), inner = k.m('drywall', '#d4ceb6', { wear: 1.5, dirt: 1.3 }), wood = k.m('wood_light', '#a07a50', { wear: 1.6, dirt: 1.2 });

  // ---------------- classroom
  const H = 3.2;
  k.room(inner, -5, -14, 5, -6, H, { floor: k.m('linoleum', '#b0a898', { recolor: 0.9, rough: 0.22, wear: 1.6, dirt: 1.3 }), ceil: k.m('ceiling_tile', '#d8d6d0', { dirt: 0.8, relief: false }), base: k.c('#5a5048'), wains: k.m('wood_panel', '#a07a50', { wear: 1.5 }), wh: 0.9, panels: false, crown: k.c('#e4e0d0'), frame: wood, t: 0.15,
    doors: [{ side: 's', at: 3.5, w: 1.6, h: 2.3 }, { side: 'n', at: -2.5, w: 3, y0: 1.0, h: 2.7 }, { side: 'n', at: 2, w: 3, y0: 1.0, h: 2.7 }] });
  D.wearRoom(k, -5, -14, 5, -6, H, 1.3, { z: 0.02 });
  for (let i = 0; i < 8; i++) k.decal('scuff', [r.range(-4, 4), 0.004, r.range(-13.5, -6.5)], [0, 1, 0], { size: 1.3, opacity: 0.6, turn: r() * 6 });
  for (const x of [-2.5, 2]) k.on('n', -14, x, () => { F.win(k, 0, 1.0, 3, 1.7, { n: 4, rows: 3, frame: k.c('#e8e4d8'), t: 0.04 }); if (!k.lite) F.radiator(k, 1.6, 0); });
  k.at(4.3, 0, -6.05, -1.5, () => F.doorLeaf(k, 1.5, 2.3, -0.75, { m: wood, left: true, panels: false }));
  const chalk = A.cell('chalk', 768, 256, (c, w, h, q) => {
    c.fillStyle = '#2c4a3c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(255,255,255,.03)'; c.fillRect(q() * w, q() * h, 120, 30); }
    const W = '#e8ece4'; text(c, 'Friday!', 130, 50, 48, W, { f: HAND }); text(c, 'Field trip money due TODAY', 250, 110, 30, W, { f: HAND, w: 400 }); text(c, '$90 per student', 160, 155, 30, '#f0e090', { f: HAND, w: 400 }); text(c, 'Homework: ch. 12, pp 204-219', 230, 210, 26, W, { f: HAND, w: 400 });
    c.strokeStyle = W; c.lineWidth = 3; c.beginPath(); c.moveTo(520, 220); c.lineTo(520, 40); c.moveTo(520, 220); c.lineTo(730, 220); c.moveTo(520, 210); c.quadraticCurveTo(650, 200, 720, 60); c.stroke();
  });
  k.on('s', -6, -1.5, () => {
    F.board(k, chalk, 4.4, 1.4, 0, 1.75, { frame: wood }); F.clock(k, 0, 2.82);
    for (let i = 0; i < 6; i++) k.box(k.c(['#ffffff', '#f0e090', '#f0b0c0'][i % 3], 'matte'), 0.07, 0.012, 0.012, -1.8 + i * 0.6, 1.02, 0.06, 0);
    k.box(k.c('#6a6a6a', 'matte'), 0.14, 0.04, 0.05, 1.6, 1.02, 0.06, 0);
    k.box(k.c('#c8c8c0'), 3.2, 0.1, 0.1, 0, 2.52, 0.08, 0.02); // rolled projection screen
    const abc = A.cell('timeline', 768, 64, (c, w, h) => { c.fillStyle = '#f0e8d0'; c.fillRect(0, 0, w, h); c.fillStyle = '#8a2a20'; c.fillRect(0, 30, w, 4); ['1776', '1789', '1865', '1914', '1929', '1945', '1969'].forEach((t, i) => { c.fillStyle = ['#c84a3a', '#3a6aa8', '#4a8a5a', '#d8a030'][i % 4]; c.fillRect(30 + i * 105, 8, 70, 48); text(c, t, 65 + i * 105, 33, 24, '#fff'); }); });
    k.pic(abc, 2.0, 0.3, -1.4, 2.82, 0.01); k.pic(abc, 2.0, 0.3, 1.4, 2.82, 0.01);
    // flag in the corner and a loudspeaker
    k.box(k.c('#8a7a60'), 0.4, 0.3, 0.15, 2.75, 2.6, 0.08, 0.01); D.plaque(k, 'ROOM 114', 0.5, 0.14, -2.75, 2.3, { bg: '#3a2a20' });
  });
  const cork = A.cell('cork', 384, 192, (c, w, h, q) => { c.fillStyle = '#a88058'; c.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { c.fillStyle = ['#f4f0e0', '#f0d060', '#e88a8a', '#8ac0e8', '#a8d890'][i % 5]; c.save(); c.translate(20 + (i % 8) * 46, 20 + (i >> 3) * 90 + q() * 10); c.rotate((q() - 0.5) * 0.2); c.fillRect(0, 0, 38, 50); c.fillStyle = '#555'; for (let j = 0; j < 5; j++) c.fillRect(5, 10 + j * 7, 26, 2); c.restore(); } });
  const map = A.cell('map', 384, 224, (c, w, h, q) => { c.fillStyle = '#8ab0c8'; c.fillRect(0, 0, w, h); for (const [x, y, s] of [[80, 70, 50], [120, 150, 30], [200, 60, 30], [210, 120, 40], [270, 70, 60], [310, 160, 22]]) { c.fillStyle = ['#c8b880', '#a8b878', '#d0a878'][x % 3]; c.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28, d = s * (0.6 + q() * 0.5); c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } c.fill(); } });
  k.on('w', -5, -11, () => { F.board(k, map, 2.4, 1.4, 0, 1.9, { frame: wood, tray: false }); F.shelves(k, 3, 0.95, 0, { m: wood, n: 2 }); });
  k.on('e', 5, -10.5, () => { F.board(k, cork, 2.6, 1.3, 0, 1.9, { frame: wood, tray: false }); F.files(k, -2.2, 4); });
  F.put(k, 'desk', -1.5, -7.4, 0, { wood, leather: k.c('#3a4a3a', 'matte') }, [0.9, 1, 0.85]);
  D.penCup(k, -1.6, 0.8, -7.65); D.paperStack(k, -1.65, 0.8, -7.25, 6, 0.2); D.binders(k, -2.2, 0.8, -7.2, 3, 1.57); k.box(k.c('#222222', 'gloss'), 0.04, 0.05, 0.14, -0.75, 0.8, -7.7, { ry: 0.5, b: 0 });
  D.photoFrame(k, -1.0, 0.8, -7.72, PI, 2); k.box(k.c('#f8e860', 'matte'), 0.08, 0.02, 0.08, -0.95, 0.8, -7.4, 0);
  k.at(-1.2, 0.8, -7.75, PI, () => D.plaque(k, 'MR. WENNECK', 0.3, 0.07, 0, 0.04, { bg: '#2a2a2a', fg: '#e8e8e8' }));
  F.books(k, -2.0, 0.8, -7.6, 3); k.ball(k.c('#b02020', 'gloss'), 0.04, -0.8, 0.84, -7.5, null, 8); F.mug(k, -0.9, 0.8, -7.2, '#3a6aa0');
  const seated = [], taken = new Set(['-3.4,-13', '2.6,-13', '0.6,-11.4']);
  for (const [x, z] of [...[-13, -11.4].flatMap(z => [-3.4, -1.4, 0.6, 2.6].map(x => [x, z])), ...DESKS]) {
    F.put(k, 'schair', x, z, PI + r.range(-0.08, 0.08), { accent: k.c(r() < 0.7 ? '#3a6a8a' : '#8a5a3a'), wood2: wood, metal: k.c('#9a9ea2', 'metal') });
    if (!taken.has(`${x},${z}`)) seated.push([x, 0, z - 0.52, r.range(-0.2, 0.2), r.pick(['sit_table', 'sit_slump', 'sit_talk']), 0.45]);
    if (k.lite) continue;
    k.box(k.c(r.pick(['#c03a30', '#3a7a4a', '#2a4a9a', '#d89a20']), 'matte'), 0.22, 0.04, 0.28, x + 0.15, 0.75, z, { ry: r() - 0.5, b: 0 });
    k.box(k.c('#f6f4ee', 'matte'), 0.21, 0.012, 0.28, x - 0.12, 0.75, z - 0.03, { ry: r.range(-0.3, 0.3), b: 0 });
    k.box(k.c('#e8b020'), 0.008, 0.008, 0.17, x - 0.1, 0.763, z, { ry: r() * 3, b: 0 });
    if (r() < 0.5) k.box(k.c(r.pick(['#6a3a8a', '#2a8a8a', '#e06a2a'])), 0.18, 0.05, 0.06, x + 0.1, 0.75, z + 0.18, { ry: 0.2, b: 0.01 });
    if (r() < 0.3) k.cyl(k.c('#8ac0e8', 'gloss'), 0.03, 0.2, x - 0.25, 0.75, z + 0.15, { seg: 8 });
    if (r() < 0.75) D.backpack(k, x + 0.48, 0, z - 0.45, r() * 3);
  }
  k.crowd(seated.length, { kind: 'street', dress: 'school', seed: 51 }, seated);
  // more of a lived-in classroom
  k.on('n', -14, -0.25, () => F.shelves(k, 1.1, 2.0, 0, { m: wood, d: 0.3 }));
  k.on('n', -14, 4.25, () => { F.files(k, 0.2, 3); k.ball(k.c('#4a7aa8', 'gloss'), 0.16, 0.2, 1.25, 0.3, null, 14); k.cyl(k.m('brass'), 0.06, 0.08, 0.2, 1.02, 0.3); });
  k.on('w', -5, -7.4, () => { F.board(k, cork, 1.6, 0.9, 0, 1.95, { frame: wood, tray: false }); F.files(k, -0.3, 3); F.files(k, 0.3, 3); F.stack(k, 0.3, 1.02, 0.3, 6, ['#f4f0e0', '#e8d8a0']); });
  k.on('w', -5, -13.4, () => F.shelves(k, 0.9, 2.0, 0, { m: wood, d: 0.3 }));
  k.on('e', 5, -8.6, () => { for (let i = 0; i < 3; i++) k.pic(A.poster(4, ['READ', 'VOTE', 'RECYCLE'][i]), 0.45, 0.6, (i - 1) * 0.55, 1.75 + (i % 2) * 0.1, 0.01); });
  k.on('s', -6, 1.7, () => { k.pic(A.poster(4, 'EXAMS'), 0.5, 0.66, 0, 1.9, 0.01); F.extinguisher(k, 0, 0.95); });
  for (const x of [-2.5, 2]) k.on('n', -14, x, () => k.at(0, 0, -0.03, 0, () => F.blinds(k, 2.9, 0.5, 0, 2.2, { m: k.c('#e0dcc8') })));
  bin(k, -3.6, -6.4, '#5a6a5a');
  // overhead projector, television on a cart, cubbies and the usual fittings
  k.at(1.3, 0, -7.6, 0.3, () => { const g = k.c('#4a4e54', 'metal'); for (const y of [0.2, 0.75]) k.box(g, 0.6, 0.03, 0.45, 0, y, 0, 0); for (const a of [-0.28, 0.28]) for (const b of [-0.2, 0.2]) k.box(g, 0.03, 0.78, 0.03, a, 0, b, 0); k.box(k.c('#c8c4b8'), 0.36, 0.14, 0.36, 0, 0.78, 0, 0.02); k.box(k.glow('#fff8e0', 1.2), 0.26, 0.005, 0.26, 0, 0.92, 0, 0); k.rod(g, [0.17, 0.9, 0.17], [0.17, 1.35, 0.17], 0.012); k.box(g, 0.12, 0.1, 0.12, 0.05, 1.3, 0.05, 0.01); D.paperStack(k, 0, 0.23, 0, 6); });
  k.at(-4.4, 0, -12.4, 1.2, () => { const g = k.c('#2a2a2e', 'metal'); for (const a of [-0.35, 0.35]) for (const b of [-0.25, 0.25]) k.box(g, 0.03, 1.3, 0.03, a, 0, b, 0); for (const y of [0.3, 0.8, 1.3]) k.box(g, 0.75, 0.03, 0.55, 0, y, 0, 0); k.box(k.c('#3a3a3e'), 0.66, 0.52, 0.5, 0, 1.33, 0, 0.03); k.quad(k.c('#1a2228', 'gloss'), 0.54, 0.4, 0, 1.4, 0.252); k.box(k.c('#1a1a1a'), 0.42, 0.09, 0.3, 0, 0.83, 0, 0); F.books(k, 0, 0.33, 0, 4); });
  k.on('e', 5, -10.5, () => { for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { const x = -1.25 + i * 0.5; if (r() < 0.8) r() < 0.5 ? D.binders(k, x, 0.1 + j * 0.42, 0.2, 5) : D.backpack(k, x, 0.1 + j * 0.42, 0.22, 0); } for (const y of [0.07, 0.49, 0.91]) k.box(wood, 3, 0.03, 0.42, 0, y, 0.21, 0); for (let i = 0; i <= 6; i++) k.box(wood, 0.03, 0.9, 0.42, -1.5 + i * 0.5, 0.05, 0.21, 0); D.top(k, 'office', 0, 0.94, 0.2, 2.8, 0.3, { gap: 0.45 }); });
  k.on('w', -5, -11, () => { D.top(k, 'study', 0, 0.95, 0.18, 2.8, 0.25, { gap: 0.5 }); D.succulent(k, 1.2, 0.95, 0.2, 1.6); });
  for (const x of [-2.5, 2]) k.on('n', -14, x, () => { for (let i = 0; i < 4; i++) D.succulent(k, -1.2 + i * 0.8, 1.02, 0.0, 1.3); });
  k.on('s', -6, 3.5, () => { D.exitSign(k, 0, 2.65); D.lightSwitch(k, 1.05, 1.15, 2); k.pic(D.cell(k, 'evac'), 0.4, 0.3, -1.15, 1.6, 0.01); });
  k.on('s', -6, -4.4, () => { k.pic(D.cell(k, 'calendar', 1), 0.45, 0.62, 0, 1.8, 0.01); D.notices(k, 0, 1.25, 2); });
  k.on('e', 5, -13.5, () => { D.coatHooks(k, 0, 1.7, 3); });
  k.on('w', -5, -8.9, () => { F.picture(k, D.cell(k, 'cert', 1), 0.4, 0.3, 0, 1.7, { frame: wood }); D.wallVent(k, 0, 2.6); });
  D.diffuser(k, 0, H, -10.2); D.smoke(k, 0, H, -7.5); F.fan(k, 0, H, -12.3, '#d8d4c8');
  for (const x of [-2.5, 2.5]) D.sheen(k, x, -10, 1.2, 4, '#f0f4ff', 0.06);
  if (!k.lite) { F.papers(k, 6, [-4, -12.5, 3, -9.5]); for (let i = 0; i < 4; i++) D.backpack(k, 4.75, 0, -8.9 + i * 0.42, -1.57 + r() - 0.5); }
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
      if (Math.abs(x) > 6 && x !== -13.5 && x !== -9 && x !== 13.5) { window_(k, x, 0.9, 2.4, 2.2, { frame: k.c('#e8e4d8'), nx: 4, ny: 4, head: true, i: 3 }); k.box(trim, 0.6, 8, 0.2, x + 2.25, 0, 0.1, 0.02); }
      window_(k, x, 4.8, 2.2, 2.0, { frame: k.c('#e8e4d8'), nx: 4, ny: 4, head: true });
    }
    // banners
    const ban = A.cell('ban', 96, 256, (c, w, h) => { c.fillStyle = '#a02a24'; c.fillRect(0, 0, w, h); text(c, 'GO', w / 2, 70, 44, '#f0d080', { f: SERIF }); text(c, 'OWLS', w / 2, 130, 30, '#f0d080', { f: SERIF }); c.strokeStyle = '#f0d080'; c.lineWidth = 4; c.strokeRect(6, 6, w - 12, h - 12); });
    for (const x of [-6.75, 6.75, -15.75, 15.75]) k.pic(ban, 0.9, 2.4, x, 5.9, 0.22);
    // main entrance further west
    k.at(-13.5, 0, 0, 0, () => { F.archway(k, trim, 3.2, 3.9, 0, 0, { t: 0.4, d: 0.3, fill: k.m('wood_dark', '#4a3020') }); k.box(k.c('#1a120c'), 0.04, 3, 0.05, 0, 0, 0.04, 0); for (const s of [-1, 1]) { k.box(k.c('#2a3440', 'gloss'), 0.6, 1.0, 0.03, s * 0.7, 1.3, 0.04, 0); k.box(k.c('#c8a050', 'metal'), 0.9, 0.06, 0.08, s * 0.7, 1.0, 0.08, 0); } });
    // banks of lockers along the walk
    const lockers = (x, w, col) => { const n = Math.round(w / 0.38), m = k.c(col, 'gloss'); k.box(m, w, 1.9, 0.42, x, 0, 0.21, 0.01); if (k.lite) return; for (let i = 0; i < n; i++) { const px = x - w / 2 + (i + 0.5) * w / n; k.box(k.c('#1e2428', 'matte'), 0.012, 1.8, 0.005, px - w / n / 2, 0.05, 0.422, 0); k.box(k.c('#c0c4c8', 'metal'), 0.03, 0.12, 0.02, px + 0.1, 1.0, 0.43, 0); for (let j = 0; j < 3; j++) k.box(k.c('#1e2428', 'matte'), 0.2, 0.015, 0.005, px, 1.6 + j * 0.05, 0.422, 0); if (i % 7 === 3) k.pic(D.cell(k, 'notice', i % 4), 0.2, 0.26, px, 1.3, 0.426); } };
    lockers(-8.6, 5, '#7a2a26'); lockers(13.5, 5, '#3a5a7a');
    D.corkboard(k, 2.2, 1.1, -1.5, 1.7, 1); D.plaque(k, 'OFFICE ←', 0.9, 0.22, 1.2, 2.2, { bg: '#7a2a26', fg: '#f0d080' }); D.plaque(k, '114', 0.4, 0.2, 4.9, 1.9, { bg: '#3a2a20' });
    D.notices(k, 1.2, 1.6, 3); D.wearWall(k, -20, 20, 3.3, 1.2, 0.01);
    F.sign(k, 'SPRING FORMAL · TICKETS ON SALE', 7, 0.6, 3, 3.0, 3.5, { bg: '#f4f0e4', fg: '#a02a24', px: [768, 68] });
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
  streetBench(k, -2, 9, 0, 2); bin(k, -3.6, 9); streetBench(k, 8, 10.5, PI, 2); streetBench(k, -8, 1.2, 0, 2); bin(k, 6.4, 10.8, '#7a2a26'); bin(k, -6.4, 1.0);
  for (const [x, z] of [[10, 0.8], [-15, 2.5]]) k.at(x, 0, z, 0.3, () => { const m = k.c('#8a8478', 'matte'); k.cyl(m, 0.75, 0.08, 0, 0.7, 0, { seg: 16 }); k.cyl(m, 0.15, 0.7, 0, 0, 0, { seg: 8 }); for (let i = 0; i < 4; i++) k.at(0, 0, 0, i * PI / 2, () => { k.box(m, 0.8, 0.07, 0.3, 0, 0.42, 1.05, 0.01); k.box(m, 0.1, 0.42, 0.2, 0, 0, 1.05, 0); }); D.backpack(k, 0.2, 0.78, 0, 1); F.books(k, -0.3, 0.78, 0.1, 2); });
  // bicycle rack, crossing sign and more planting
  for (let i = 0; i < 5; i++) { const x = -18 + i * 0.8; k.tube(k.c('#8a8e92', 'metal'), [[x, 0, 0.6], [x, 0.8, 0.6], [x, 0.8, 1.4], [x, 0, 1.4]], 0.025, { seg: 5 }); if (i % 2 === 0) k.at(x + 0.2, 0, 1.0, 0, () => { const c = k.c(['#c03a30', '#2a6ab0', '#e0a020'][i / 2], 'gloss'); for (const z of [-0.5, 0.5]) k.torus(k.c('#1a1a1a'), 0.32, 0.025, 0, 0.34, z, { rz: PI / 2, seg: 14 }); k.tube(c, [[0, 0.34, -0.5], [0, 0.8, -0.15], [0, 0.8, 0.35], [0, 0.34, 0.5]], 0.02, { seg: 4 }); k.rod(c, [0, 0.35, -0.05], [0, 0.8, 0.35], 0.02, 4); k.rod(c, [0, 0.35, -0.05], [0, 0.85, -0.18], 0.02, 4); k.box(k.c('#1a1a1a'), 0.14, 0.05, 0.25, 0, 0.86, -0.2, 0); k.rod(c, [-0.25, 1.0, 0.38], [0.25, 1.0, 0.38], 0.015, 4); k.rod(c, [0, 0.8, 0.35], [0, 1.0, 0.38], 0.015, 4); }); }
  k.at(-5.5, 0, 14.1, PI / 2, () => { k.cyl(k.c('#8a8e92', 'metal'), 0.03, 2.6, 0, 0, 0, { seg: 6 }); F.sign(k, 'SCHOOL\nXING', 0.6, 0.6, 0, 2.5, 0.06, { bg: '#d8e830', fg: '#111111', border: '#111111', px: [128, 128] }); });
  for (let i = 0; i < 8; i++) k.floor(k.c('#e8c020', 'matte'), -9, 15.2 + i * 1.3, -6, 15.8 + i * 1.3, 0.016);
  G.bed(k, 13.5, -1.8, 19.5, -0.8, ['#f0c040', '#e86a40'], { n: 1 }); G.bed(k, -11, 5.8, -5, 6.6, ['#f8f0e0', '#e8a030'], { n: 1.2 }); G.bed(k, 6.5, 4.8, 11.5, 5.6, ['#e86a40', '#f8f0e0'], { n: 1.2 });
  for (let i = 0; i < 8; i++) { const a = i * 0.785; G.many(k, 'bush', 12 + Math.sin(a) * 1.3, 0, 10 + Math.cos(a) * 1.3, 0.7); }
  for (let x = -38; x < 40; x += 2.5) if (Math.abs(x) > 20) G.many(k, 'bush', x, 0, -1.4, 1.3);
  for (const x of [-0.2, 5.2]) for (const z of [0.5]) D.pot(k, x, z, 1.1, { m: trim, kind: 'bush', ps: 0.8, colors: '#e8a030' });
  D.bunting(k, [-9, 2.9, -2.3], [-3, 2.9, -2.3], 0.4, ['#a02a24', '#f0d080', '#f4f0e4']); D.bunting(k, [9, 2.9, -2.3], [15, 2.9, -2.3], 0.4, ['#a02a24', '#f0d080', '#f4f0e4']);
  G.bed(k, -19, -1.8, -12, -0.8, ['#f0c040', '#e86a40'], { n: 1 });
  // flag
  k.cyl(k.m('steel'), 0.07, 9, 12, 0, 10, { r2: 0.04 }); k.ball(k.m('gold'), 0.1, 12, 9.05, 10); k.cyl(trim, 0.5, 0.3, 12, 0, 10);
  const flag = k.object(() => { for (let i = 0; i < 7; i++) k.grid(k.c(i % 2 ? '#f0f0f0' : '#b02a30', 'cloth'), 8, 1, (u, v) => [u * 1.8, -i * 0.16 - v * 0.16 - u * 0.1, Math.sin(u * 7) * 0.08 * u]); k.grid(k.c('#2a3a7a', 'cloth'), 4, 1, (u, v) => [u * 0.75, -v * 0.6 - u * 0.04, Math.sin(u * 2.9) * 0.08 * u * 0.42 + 0.01]); k.grid(k.c('#2a3a7a', 'cloth'), 4, 1, (u, v) => [u * 0.75, -v * 0.6 - u * 0.04, Math.sin(u * 2.9) * 0.08 * u * 0.42 - 0.01]); });
  flag.position.set(12.05, 8.8, 10); k.add(flag); k.tick((dt, t) => { flag.rotation.y = 0.4 + Math.sin(t * 0.8) * 0.25; });
  for (const [x, z, s] of [[-15, 6, 1.4], [17, 2, 1.3], [-24, 4, 1.5], [25, 8, 1.4], [-32, 9, 1.2], [33, 3, 1.5], [-5, -24, 1.4], [6, -26, 1.3]]) G.tree(k, 'oak', x, z, s);
  for (const [x, z] of [[-12, -0.2], [13, 0.5], [16, 9], [-12, 10]]) G.tree(k, 'tree', x, z, 0.9);
  k.at(-8, 0, 10.8, 1.0, () => { for (const s of [-1, 1]) k.box(wood, 0.12, 2.6, 0.12, s * 1.1, 0, 0); F.sign(k, 'OWLS PRIDE\nFRIDAY RALLY 3 PM', 2.4, 1.0, 0, 2.2, 0.08, { bg: '#f4f0e4', fg: '#a02a24', border: '#a02a24', back: wood }); });
  for (let x = -60; x <= 60; x += 20) { cottage(k, x, 40, PI); G.many(k, x % 40 ? 'palm2' : 'tree', x + 9, 0, 29.5, 1.2); }
  carProxy(k, 26, 24.2, -PI / 2, '#e0a818', 0, 'bus'); parkedCar(k, -16, 16, PI / 2, '#6a2a2a'); parkedCar(k, -24, 16, PI / 2, '#8a8e94', 0, 'suv'); parkedCar(k, 8, 24.6, -PI / 2, '#2a3a5a'); parkedCar(k, -8, 24.6, -PI / 2); parkedCar(k, -10.5, 16, PI / 2, '#c8c8c8'); parkedCar(k, 0, 24.6, -PI / 2, '#5a5e64', 0, 'suv'); parkedCar(k, -18, 24.6, -PI / 2); parkedCar(k, 15, 24.6, -PI / 2, '#3a5a4a');
  for (let i = 0; i < 6; i++) k.decal(i % 2 ? 'crack' : 'leaves', [r.range(1, 4), 0.013, r.range(0, 13)], [0, 1, 0], { size: 1.2, opacity: 0.6 });
  k.clutter('litter', [-18, -5.5, 18, -2.5], { density: 0.05, y: 0.01 });
  k.crowd(12, { kind: 'street', dress: 'school', area: [-30, -1, -21, 11], seed: 8 }); k.crowd(10, { kind: 'street', dress: 'school', area: [21, 0, 30, 11], seed: 9 });
  k.crowd(14, { kind: 'street', dress: 'school', seed: 10 }, [[-2.4, 0, 9.05, 0, 'sit_talk', 0.47], [-1.6, 0, 9.05, 0.2, 'sit', 0.47], [8.3, 0, 10.45, PI, 'sit_slump', 0.47], [-8.3, 0, 1.25, 0, 'sit', 0.47], [10.3, 0, 1.8, 3.4, 'sit_table', 0.49], [11.0, 0, 0.5, -1.27, 'sit_talk', 0.49], [-15.3, 0, 1.5, 0.3, 'sit_table', 0.49],
    [-8, 0, -4.8, 2.8, 'idle'], [-6.5, 0, -4.7, 0.8, 'talk'], [-6.0, 0, -4.3, -2.3, 'listen'], [12.5, 0, -4.8, PI, 'idle'], [13.6, 0, -4.6, -1.2, 'phone'], [-13, 0, 7.5, 1, 'talk'], [-12.4, 0, 7.9, -2.1, 'listen']]);
  return { env: { sun: { az: 230, el: 36 }, fog: { density: 0.0015 }, sky: 'clear', skyTint: [1.04, 1.0, 0.95], skySat: 0.9, probes: [{ pos: [0, 1.6, -10], color: '#f0f4ff', power: 0.8, radius: 7 }] } };
});
