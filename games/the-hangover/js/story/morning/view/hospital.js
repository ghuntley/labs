// Desert Valley Medical. Exam room x -3..3, z -3..3; corridor z 3.2..6.4 running east to x 36.
import { place } from '../arch/kit.js';
import * as F from '../arch/furn.js';
import { text } from '../arch/art.js';

const PI = Math.PI;

export const build = place(async k => {
  const H = 3, r = k.rand, A = k.atlas;
  const wall = k.m('drywall', '#d4dede'), teal = k.m('drywall', '#2f6f78'), tealD = k.m('painted_metal', '#2a6470'), trim = k.m('brushed_metal');
  const floor = k.m('terrazzo', '#c4c8c6', { rough: 0.3, scale: 0.6, seams: false, recolor: 1, dirt: 0.4 }), ceil = k.m('ceiling_tile', '#dcdede', { dirt: 0.2, relief: false }), white = k.c('#e8ecec'), cab = k.m('plastic', '#dfe4e4');
  const O = { floor, ceil, base: k.c('#4a5a60'), bh: 0.1, frame: tealD, t: 0.1, fo: { d: 0.2 } };

  // ---------------- exam room
  k.room(wall, -3, -3, 3, 3, H, { ...O, w: teal, e: teal, doors: [{ side: 's', at: 1.5, w: 1.4, h: 2.3 }] });
  k.floor(floor, 0.8, 3, 2.2, 3.2);
  F.put(k, 'hbed', -1.6, -1.6, 0, { accent: k.c('#c8d0d4'), accent2: k.m('fabric', '#7a9ab0') });
  k.piece('ivpole', -2.5, 0, -2.4);
  // headwall with gases and monitor
  k.on('n', -3, -1.6, () => {
    k.box(white, 2.2, 0.4, 0.08, 0, 1.3, 0.04); for (let i = 0; i < 6; i++) k.cyl(k.c(['#30a050', '#e0c020', '#f0f0f0', '#222222'][i % 4], 'gloss'), 0.03, 0.03, -0.8 + i * 0.3, 1.5, 0.08, { rx: PI / 2 });
    k.box(k.glow('#f0f8ff', 1.5), 1.8, 0.04, 0.1, 0, 1.72, 0.08, 0);
    k.box(white, 0.5, 0.4, 0.15, 0.9, 1.85, 0.2, 0.02); k.pic(A.screen('vitals'), 0.42, 0.3, 0.9, 2.05, 0.28, 0, { glow: 1.25 });
  });
  k.on('n', -3, 1.2, () => {
    F.counter(k, 1.2, 0, { h: 0.9, d: 0.5, body: cab, top: k.c('#8aa0a8', 'gloss') });
    k.box(trim, 0.45, 0.01, 0.32, 0, 0.9, 0.27, 0); k.tube(k.m('chrome'), [[0, 0.9, 0.08], [0, 1.15, 0.08], [0, 1.15, 0.22]], 0.012);
    k.box(white, 0.3, 0.4, 0.12, 0.35, 1.3, 0.06); k.box(white, 0.12, 0.2, 0.1, -0.3, 1.2, 0.05);
    k.pic(A.poster(5), 0.4, 0.53, -0.3, 1.85, 0.01);
  });
  k.on('w', -3, -1.2, () => { F.fakeWin(k, 0, 0.9, 2.2, 1.6, { k: 1.8, col: '#e4f0ff' }); k.at(0, 0, 0.12, 0, () => F.blinds(k, 2.2, 1.6, 0, 0.9, { vertical: true, open: 1.0, m: k.c('#e8ecec') })); });
  k.on('e', 3, -1.2, () => { F.counter(k, 1.4, 0, { h: 1.0, d: 0.5, body: cab, top: k.c('#8aa0a8', 'gloss'), upper: true }); for (let i = 0; i < 4; i++) k.box(k.c(['#6aa0d0', '#e8e8e8', '#d0a0c0', '#e8e8e8'][i]), 0.24, 0.1, 0.13, -0.45 + i * 0.3, 1.0, 0.2, 0.01); });
  k.on('w', -3, 1.4, () => F.shelves(k, 1.0, 1.8, 0, { kind: 'files', m: trim, d: 0.45 }));
  // privacy curtain on a track
  k.tube(trim, [[-0.5, 2.8, -3], [-0.5, 2.8, -0.2], [-3, 2.8, -0.2]], 0.015); k.drape(k.m('fabric', '#8ab0b8'), 0.6, 2.4, -0.5, 0.35, -2.65, { ry: PI / 2, amp: 0.06, folds: 8 });
  F.put(k, 'dchair', -2.6, 0.3, PI / 2, { cloth: k.m('fabric', '#2f6f78'), wood: trim });
  k.on('s', 3, -1.2, () => { F.clock(k, 0, 2.3); F.picture(k, A.art(1, 'land'), 1.0, 0.7, 0, 1.5, { frame: trim }); });
  // odds and ends
  k.cyl(k.c('#c8ccd0'), 0.16, 0.4, 2.2, 0, -2.7, { seg: 12 }); k.cyl(k.c('#c02a2a'), 0.14, 0.35, -2.75, 0, -0.3, { seg: 10 });
  k.on('n', -3, 2.4, () => { k.box(k.c('#d02a2a', 'gloss'), 0.3, 0.3, 0.15, 0, 1.2, 0.08, 0.02); k.wdecal('notice', 0, 1.9, { size: 0.35 }); });
  k.on('e', 3, 1.2, () => { F.board(k, A.cell('eye', 128, 192, (c, w, h) => { c.fillStyle = '#f8f8f4'; c.fillRect(0, 0, w, h); ['E', 'F P', 'T O Z', 'L P E D', 'P E C F D'].forEach((t, i) => text(c, t, w / 2, 30 + i * 34, 44 - i * 8, '#111', { max: w - 16 })); }), 0.45, 0.68, 0, 1.6, { tray: false }); F.extinguisher(k, 0.8); });
  k.cyl(trim, 0.02, 0.45, -0.6, 0, -2.5); k.cyl(k.c('#2a3a40', 'gloss'), 0.18, 0.07, -0.6, 0.45, -2.5, { seg: 14 }); k.cyl(trim, 0.2, 0.03, -0.6, 0.03, -2.5, { seg: 10 });
  F.troffer(k, -1.2, H, -0.5, 1.2, 0.6); F.troffer(k, 1.2, H, 1, 1.2, 0.6);
  k.down(-0.8, 2.8, -0.8, '#e8f4ff', 16, 8, { pri: 20 }); k.down(1.2, 2.8, 1.2, '#e8f4ff', 10, 7); k.light([-2.6, 1.7, -1.2], '#e0eeff', 6, 6);

  // ---------------- corridor
  const rail = k.c('#8a9aa0');
  const C = { ...O, wains: k.m('drywall', '#b8c8cc'), wh: 0.9, rail, panels: false };
  k.wall(wall, -6, 3.2, 36, 3.2, H, { ...C, holes: [{ at: 7.5, w: 1.4, y1: 2.3 }] });
  k.room(wall, -6, 3.2, 36, 6.4, H, { ...C, skip: 'n' });
  k.floor(k.c('#3a7a84', 'gloss'), -6, 4.75, 36, 4.85, 0.003); k.floor(k.c('#c8a040', 'gloss'), -6, 4.95, 30, 5.02, 0.003);
  const wb = A.cell('wb', 384, 192, (c, w, h, q) => { c.fillStyle = '#f4f6f6'; c.fillRect(0, 0, w, h); c.strokeStyle = '#889'; c.lineWidth = 2; for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(0, i * 32); c.lineTo(w, i * 32); c.stroke(); } for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(i * 96, 0); c.lineTo(i * 96, h); c.stroke(); } for (let i = 0; i < 24; i++) { c.fillStyle = ['#2040a0', '#a02020', '#208040'][i % 3]; c.fillRect((i % 4) * 96 + 8, (i >> 2) * 32 + 12, 30 + q() * 50, 6); } });
  const bay = A.cell('bay', 256, 192, (c, w, h) => { c.fillStyle = '#9ab4bc'; c.fillRect(0, 0, w, h); c.fillStyle = '#c8dce0'; c.fillRect(0, 0, w, 110); c.fillStyle = '#e8eef0'; c.fillRect(60, 100, 130, 40); c.fillStyle = '#6a8aa0'; c.fillRect(110, 95, 80, 30); c.fillStyle = '#556'; c.fillRect(70, 140, 6, 40); c.fillRect(175, 140, 6, 40); c.fillStyle = '#123'; c.fillRect(200, 40, 36, 28); c.fillStyle = '#4f8'; c.fillRect(204, 52, 28, 3); for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#7aa0a8' : '#8ab0b8'; c.fillRect(i * 10, 0, 10, h); } c.fillStyle = 'rgba(255,255,255,.15)'; c.beginPath(); c.moveTo(120, 0); c.lineTo(170, 0); c.lineTo(90, h); c.lineTo(40, h); c.fill(); });
  let n = 0;
  for (let x = -4; x < 35; x += 4.5) for (const s of ['n', 's']) {
    const px = x + (s === 's' ? 2.2 : 0), i = n++;
    if (px > 35 || (s === 'n' && px > -0.5 && px < 3.5) || (s === 's' && Math.abs(px - 15) < 2.6) || (s === 'n' && (Math.abs(px - 8) < 2 || Math.abs(px - 22) < 1.8)) || (s === 's' && Math.abs(px - 28) < 2)) continue;
    k.on(s, s === 'n' ? 3.2 : 6.4, px, () => {
      if (i % 3 === 0) { F.wallDoor(k, 0, { w: 1.3, h: 2.3, m: tealD, frame: tealD, panels: false, handle: trim }); k.box(k.glass('#a0c0c8', 0.8), 0.3, 0.7, 0.06, 0.3, 1.2, 0.03, 0); F.sign(k, `ER ${i + 2}`, 0.4, 0.16, 1.05, 1.7, 0.03, { bg: '#2a6470', fg: '#ffffff', px: [128, 52] }); }
      else if (i % 3 === 1) { k.box(tealD, 2.6, 1.7, 0.04, 0, 0.95, 0.02, 0); k.pic(bay, 2.4, 1.5, 0, 1.8, 0.045, 0, { glow: 0.5 }); if (!k.lite) k.at(0, 0, 0.08, 0, () => F.blinds(k, 2.4, 1.5, 0, 1.05, { open: 0.9, m: k.c('#c8d4d8') })); k.box(tealD, 0.05, 1.5, 0.03, 0, 1.05, 0.05, 0); }
      else if (i % 2) { F.board(k, wb, 1.8, 0.9, 0, 1.6); F.clock(k, 1.4, 2.3); }
      else { F.picture(k, A.art(i % 5, 'land'), 1.1, 0.75, 0, 1.65, { frame: trim }); k.box(white, 0.14, 0.24, 0.1, 1.1, 1.1, 0.05, 0.02); }
    }, 0.02);
  }
  // gurneys, cart, station
  const gs = { accent: k.m('leather', '#3a5a78') };
  F.put(k, 'gurney', 8, 3.65, 0, gs); F.put(k, 'gurney', 28, 6.0, PI, gs); k.piece('ivpole', 9.3, 0, 3.5);
  F.put(k, 'cart', 22, 3.6, 0, { accent: k.c('#6aa0d0'), accent2: k.c('#d05a50') }, [1.1, 0.7, 1.1]);
  k.at(15, 0, 5.95, PI, () => {
    k.box(k.m('wood_light', '#b8a080'), 2.4, 1.05, 0.7, 0, 0, 0, 0.01); k.box(white, 2.5, 0.05, 0.85, 0, 1.05, 0, 0.01); k.box(tealD, 2.42, 0.15, 0.72, 0, 0.7, 0, 0);
    F.monitor(k, -0.6, 1.1, -0.1, PI); F.stack(k, 0.5, 1.1, 0.1, 4, ['#f4f4f0', '#e8d8a0']); F.mug(k, 0.9, 1.1, 0); k.box(k.c('#2a4a8a'), 0.25, 0.03, 0.32, 0.1, 1.1, 0.15, { ry: 0.3, b: 0 });
  });
  k.on('s', 6.4, 15, () => { F.board(k, wb, 2.2, 1.0, 0, 1.95, { tray: false }); F.sign(k, 'NURSES’ STATION', 2.2, 0.28, 0, 2.7, 0.03, { bg: '#2a6470', fg: '#ffffff' }); });
  F.put(k, 'wheelchair', -5.3, 3.9, 1.2, { cloth: k.c('#2a3a5a', 'cloth') });
  // wire shelving and equipment along the walls
  const wire = k.m('chrome'), linen = ['#e8eef0', '#8ab0c8', '#a8c8b8', '#e8e0c8'];
  for (const [x, z] of [[20.2, 3.45], [12.6, 6.15], [33, 3.45]]) F.rack(k, 1.2, 1.9, 0.4, x, z, 0, { m: wire, shelf: wire, n: 5, fill: (bx, y, w, h) => { for (let i = 0; i < 3; i++) k.box(k.c(linen[(i + Math.round(y * 5)) % 4], 'cloth'), w - 0.08, 0.07, 0.3, bx, y + i * 0.075, 0, 0); } });
  for (const [x, z] of [[16.6, 3.4], [24.5, 6.2], [6.5, 6.2]]) k.piece('ivpole', x, 0, z);
  F.put(k, 'wheelchair', 25.5, 3.6, PI / 2, { cloth: k.c('#2a3a5a', 'cloth') });
  for (const [x, z] of [[4, 3.4], [18.5, 6.2], [31, 3.4]]) { k.cyl(k.c('#c8ccd0'), 0.18, 0.6, x, 0, z, { seg: 12 }); }
  for (const x of [11.5, 26]) k.on('s', 6.4, x, () => F.extinguisher(k, 0), 0.02);
  for (const x of [12, 30]) k.on('n', 3.2, x, () => k.pic(A.poster(x > 20 ? 4 : 5), 0.45, 0.6, 0, 1.6, 0.01), 0.02);
  for (let x = -2.5; x < 36; x += 6) k.box(k.c('#c8cccc'), 0.6, 0.01, 0.6, x, H - 0.01, 5.7, 0);
  // ends of the corridor
  for (const [s, x] of [['e', 36], ['w', -6]]) k.on(s, x, 4.8, () => { F.wallDoor(k, 0, { w: 2.2, h: 2.3, double: true, m: tealD, frame: trim, panels: false, handle: trim }); for (const d of [-0.55, 0.55]) k.quad(k.glow('#d8ecff', 1.2), 0.5, 0.8, d, 1.1, 0.06); F.sign(k, 'EXIT', 0.5, 0.2, 0, 2.65, 0.04, { bg: '#0a3a1a', fg: '#50ff90', lit: 2, px: [128, 52] }); });
  const dir = A.cell('dir', 512, 96, (c, w, h) => { c.fillStyle = '#2a6470'; c.fillRect(0, 0, w, h); text(c, '← RADIOLOGY    EMERGENCY →', w / 2, h / 2, 40, '#fff', { max: w - 30 }); });
  for (const x of [6, 25]) { k.box(tealD, 0.05, 0.36, 1.9, x, 2.5, 4.8, 0); for (const d of [-1, 1]) k.pic(dir, 1.85, 0.34, x + d * 0.03, 2.68, 4.8, d * PI / 2, { glow: 0.5 }); }
  for (let x = -4; x < 36; x += 3) F.troffer(k, x, H, 4.8, 1.2, 0.6, '#eef6ff', 2);
  for (let x = -3; x < 36; x += 5.5) k.down(x, 2.8, 4.8, '#e4f2ff', 16, 9);
  for (let i = 0; i < 12; i++) k.decal('scuff', [r.range(-5, 35), 0.002, r.range(3.5, 6.1)], [0, 1, 0], { size: 1.2, opacity: 0.5 });
  return { env: { ceiling: H, exposure: -0.2, ambient: 0.7, box: [-6, 0, -3, 36, H, 6.4], probe: { pos: [0.5, 1.6, 0.5], box: [-3, 0, -3, 3, H, 3] } } };
});
