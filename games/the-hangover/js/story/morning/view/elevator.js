// Lift car x -1.3..1.3, z -1.2..1.2. Doors on the north side open onto a landing.
import { place } from '../arch/kit.js';
import * as F from '../arch/furn.js';
import * as D from '../arch/dress.js';
import { liftdoors } from '../arch/models.js';
import { SERIF, text } from '../arch/art.js';

const PI = Math.PI;

export const build = place(async (k, { V }) => {
  const A = k.atlas, r = k.rand;
  const cream = k.m('leather', '#c4ae8a', { rough: 0.45, wear: 1.6, dirt: 1.2 }), wood = k.m('wood_dark', '#2a1a12', { wear: 1.5, coat: 0.6 }), brass = k.m('brass', { wear: 1.0, imperfections: 1.2 }), gold = k.m('gold', '#c8a060', { rough: 0.4, wear: 1.4 });
  const steel = k.m('brushed_metal', '#b8a888', { wear: 0.8, imperfections: 1.2, dirt: 0.5 });
  // floor: polished marble with an inlaid star, scuffed at the threshold
  k.mirror(() => k.floor(k.m('marble_floor', '#b0a088', { rough: 0.12, wear: 1.5, imperfections: 1.5 }), -1.3, -1.4, 1.3, 1.2), { normal: [0, 1, 0], strength: 0.7 });
  const inlay = k.m('marble_dark', { rough: 0.15 });
  for (const s of [-1, 1]) { k.floor(inlay, -1.0, s * 0.9 - 0.05, 1.0, s * 0.9 + 0.05, 0.003); k.floor(inlay, s * 1.0 - 0.05, -0.95, s * 1.0 + 0.05, 0.95, 0.003); }
  for (let i = 0; i < 8; i++) { const a = i * PI / 4, L = i % 2 ? 0.4 : 0.65; k.slab(i % 2 ? brass : inlay, [[Math.sin(a - 0.4) * 0.15, Math.cos(a - 0.4) * 0.15], [Math.sin(a) * L, Math.cos(a) * L], [Math.sin(a + 0.4) * 0.15, Math.cos(a + 0.4) * 0.15]], 0.004, 0.001); }
  k.box(steel, 1.5, 0.012, 0.22, 0, 0, -1.3, 0); for (const z of [-1.36, -1.3, -1.24]) k.box(k.c('#2a2420', 'matte'), 1.5, 0.002, 0.012, 0, 0.012, z, 0);
  D.wearFloor(k, -1.3, -1.2, 1.3, 1.2, 1.3, { edge: 0.3 });
  for (let i = 0; i < 4; i++) k.decal(i % 2 ? 'scuff' : 'scratches', [r.range(-0.6, 0.6), 0.006, r.range(-1, 0.6)], [0, 1, 0], { size: 0.8, opacity: 0.45, turn: r() * 6 });

  const weave = A.cell('weave', 256, 256, (c, w, h, q) => {
    c.fillStyle = '#6a5028'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 32; i++) for (let j = 0; j < 32; j++) { const v = 110 + q() * 90 | 0; c.fillStyle = `rgb(${v},${v * 0.8 | 0},${v * 0.48 | 0})`; (i + j) % 2 ? c.fillRect(i * 8, j * 8 + 1, 8, 6) : c.fillRect(i * 8 + 1, j * 8, 6, 8); }
    const g = c.createRadialGradient(w / 2, h * 0.3, 10, w / 2, h / 2, w * 0.8); g.addColorStop(0, 'rgba(255,220,150,.25)'); g.addColorStop(1, 'rgba(30,20,10,.45)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  k.room(wood, -1.3, -1.2, 1.3, 1.2, 2.7, { doors: [{ side: 'n', at: 0, w: 1.4, h: 2.2 }], frame: brass, fw: 0.06, t: 0.1, ceil: k.m('plaster', '#d8d0c0') });
  const side = (w, kind) => {
    const n = 3, pw = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
      const x = -w / 2 + pw * (i + 0.5), y = [0.2, 1.04, 1.82][j], h = [0.7, 0.72, 0.62][j], W = pw - 0.1;
      D.surround(k, brass, x, y, W, h, 0.018, 0.03);
      if (kind === 'back' && j > 0) k.pic(weave, W, h, x, y + h / 2, 0.012, 0, { glow: 0.25 });
      else if (kind === 'mirror' && j > 0) continue;
      else if (j === 0) { k.box(wood, W, h, 0.02, x, y, 0.01, 0.008); k.box(wood, W - 0.14, h - 0.14, 0.02, x, y + 0.07, 0.025, 0.012); }
      else { k.soft(cream, W, h, 0.04, x, y, 0.02, 0.015); if (!k.lo) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) k.ball(brass, 0.012, x + a * W * 0.25, y + h / 2 + b * h * 0.22, 0.04, null, 6); }
    }
    if (kind === 'mirror') k.mirror(() => k.quad(k.m('mirror', '#d8ccb8', { rough: 0.06 }), w - 0.1, 1.4, 0, 1.04, 0.012), { priority: 2, strength: 0.85 });
    k.box(steel, w, 0.16, 0.015, 0, 0, 0.008, 0); D.mould(k, brass, -w / 2, w / 2, 0.16, { kind: 'bead', d: 0.025, h: 0.03 });
    D.mould(k, wood, -w / 2, w / 2, 2.5, { kind: 'crown', d: 0.1, h: 0.12 }); D.mould(k, brass, -w / 2, w / 2, 2.47, { kind: 'bead', d: 0.03, h: 0.03 });
    // flat handrail on brackets
    k.box(brass, w - 0.2, 0.045, 0.03, 0, 0.95, 0.09, 0.012); for (const s of [-1, 0, 1]) k.box(brass, 0.03, 0.03, 0.09, s * (w / 2 - 0.25), 0.955, 0.045, 0);
    D.wearWall(k, -w / 2, w / 2, 2.5, 1.2, 0.045);
    for (let i = 0; i < 3; i++) k.wdecal(i ? 'scuff' : 'scratches', r.range(-w / 2 + 0.3, w / 2 - 0.3), r.range(0.3, 0.8), { size: 0.5, opacity: 0.5 }, 0.04);
  };
  k.on('s', 1.2, 0, () => side(2.6, 'back')); k.on('w', -1.3, 0, () => side(2.4, 'mirror')); k.on('e', 1.3, 0, () => side(2.4));
  // a framed house notice on the east wall
  const ad = A.cell('liftad', 192, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3a0c14'); g.addColorStop(1, '#12060a'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8b060'; c.lineWidth = 3; c.strokeRect(10, 10, w - 20, h - 20); text(c, 'THE PALACE', w / 2, 44, 24, '#e8c878', { f: SERIF, max: w - 40 }); c.fillStyle = '#c89a40'; c.beginPath(); c.moveTo(60, 80); c.lineTo(132, 80); c.lineTo(96, 125); c.fill(); c.fillRect(93, 125, 6, 35); c.fillRect(78, 158, 36, 5); text(c, 'SKY LOUNGE', w / 2, 195, 22, '#f4e8d0', { f: SERIF }); text(c, 'Level 40 · from 5 PM', w / 2, 222, 14, '#c8b088', { w: 400 }); });
  k.on('e', 1.3, 0, () => F.picture(k, ad, 0.42, 0.56, 0, 1.62, { frame: brass, t: 0.03, glow: 0.25 }), 0.04);

  // operating panel
  const panel = A.cell('panel', 128, 384, (c, w, h) => {
    c.fillStyle = '#a8946c'; c.fillRect(0, 0, w, h); c.fillStyle = '#120a04'; c.fillRect(14, 14, w - 28, 50); text(c, '▼ 28', w / 2, 40, 32, '#ffa030');
    text(c, 'CAR 3  ·  1600 KG', w / 2, 80, 11, '#2a2010');
    for (let i = 0; i < 16; i++) text(c, String(i < 2 ? ['L', '2'][i] : i * 2 + 2), (i % 2 ? 112 : 16), 300 - (i >> 1) * 28, 11, '#2a2010');
    c.fillStyle = '#2a2010'; for (let i = 0; i < 5; i++) c.fillRect(30, 330 + i * 8, w - 60, 3);
  });
  k.on('n', -1.2, 1.02, () => {
    k.box(brass, 0.36, 1.3, 0.02, 0, 0.7, 0.01, 0.005); k.pic(panel, 0.32, 0.96, 0, 1.45, 0.022, 0, { glow: 0.25 });
    for (let i = 0; i < 16; i++) k.cyl(i === 13 ? k.glow('#ffb040', 3) : k.m('chrome'), 0.02, 0.014, (i % 2 - 0.5) * 0.11, 1.18 + (i >> 1) * 0.07, 0.022, { rx: PI / 2, seg: 10 });
    k.cyl(k.c('#c01a1a', 'gloss'), 0.025, 0.02, -0.07, 0.85, 0.02, { rx: PI / 2, seg: 10 }); k.cyl(k.c('#e0b020', 'gloss'), 0.025, 0.02, 0.07, 0.85, 0.02, { rx: PI / 2, seg: 10 });
    k.box(steel, 0.2, 0.1, 0.01, 0, 0.72, 0.022, 0);
  });
  k.on('n', -1.2, -1.02, () => {
    k.box(brass, 0.36, 1.3, 0.02, 0, 0.7, 0.01, 0.005);
    F.picture(k, D.cell(k, 'cert', 2), 0.24, 0.3, 0, 1.65, { frame: steel, t: 0.02 });
    D.plaque(k, 'NO\nSMOKING', 0.24, 0.14, 0, 1.3, { bg: '#f0ece0', fg: '#a01a1a', z: 0.075 });
    D.plaque(k, 'IN CASE OF FIRE\nUSE STAIRS', 0.26, 0.12, 0, 1.1, { bg: '#a01a1a', fg: '#ffffff', z: 0.075 });
    k.box(steel, 0.2, 0.22, 0.012, 0, 0.76, 0.024, 0); k.cyl(brass, 0.015, 0.01, 0.06, 0.87, 0.03, { rx: PI / 2, seg: 8 });
  });
  k.on('n', -1.2, 0, () => { F.sign(k, '▼ 28', 0.5, 0.16, 0, 2.45, 0.06, { bg: '#100800', fg: '#ffa030', lit: 2, px: [192, 64], back: brass }); D.mould(k, wood, -1.3, 1.3, 2.58, { kind: 'crown', d: 0.08, h: 0.1 }); });
  // coffered, lit ceiling
  k.box(gold, 2.5, 0.04, 2.3, 0, 2.66, 0, 0);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) k.box(k.glow('#ffe8c8', (i + j) % 2 ? 1.0 : 1.5), 0.62, 0.02, 0.56, i * 0.74, 2.645, j * 0.68, 0);
  for (const s of [-1, 1]) { k.box(wood, 0.1, 0.08, 2.3, s * 0.37, 2.6, 0, 0.01); k.box(wood, 2.5, 0.08, 0.1, 0, 2.6, s * 0.34, 0.01); }
  D.domeCam(k, 1.1, 2.66, 1.0);

  // landing
  const wall = k.m('marble', '#d0c4b0', { wear: 1.3, dirt: 0.8 }), trim = k.m('plaster', '#e8e0d0');
  k.room(wall, -2.5, -5, 2.5, -1.4, 3, { doors: [{ side: 's', at: 0, w: 1.4, h: 2.2 }], frame: brass, fw: 0.15, t: 0.08, floor: k.m('carpet_casino', '#6a2a24', { wear: 1.4, dirt: 1 }), ceil: trim,
    each: (k, len, runs) => { for (const [a, b] of runs) D.trimRun(k, a, b, 3, { m: trim, base: wood, dado: wood, rail: brass, dh: 0.9, pw: 0.9 }); } });
  D.wearRoom(k, -2.5, -5, 2.5, -1.4, 3, 1, { z: 0.04 });
  k.on('s', -1.4, 0, () => {
    D.mould(k, brass, -1.0, 1.0, 2.35, { kind: 'cornice', d: 0.1, h: 0.14 });
    F.sign(k, '28', 0.4, 0.2, 0, 2.66, 0.06, { bg: '#2a1a12', fg: '#e8c878', f: SERIF, px: [128, 64] });
    for (const s of [-1, 1]) { k.box(brass, 0.12, 0.3, 0.02, s * 1.15, 1.0, 0.05, 0.005); for (const y of [1.1, 1.2]) k.cyl(y > 1.15 ? k.m('chrome') : k.glow('#ffb040', 3), 0.025, 0.015, s * 1.15, y, 0.06, { rx: PI / 2, seg: 10 }); }
    D.plaque(k, 'IN CASE OF FIRE USE STAIRS', 0.5, 0.1, 1.75, 1.5, { bg: '#a01a1a', fg: '#ffffff' });
  });
  k.on('n', -5, 0, () => {
    F.picture(k, A.art(0, 'mural'), 2.0, 1.2, 0, 1.85); F.sconce(k, -1.6, 1.9); F.sconce(k, 1.6, 1.9);
    k.box(wood, 1.6, 0.06, 0.4, 0, 0.8, 0.24, 0.01); k.box(k.m('marble', '#e8e0d4', { rough: 0.1 }), 1.66, 0.03, 0.44, 0, 0.86, 0.24, 0.008); for (const s of [-0.72, 0.72]) k.box(brass, 0.04, 0.8, 0.04, s, 0, 0.4, 0);
    F.on(k, 'flowers', 0, 0.89, 0.24, 0, { petal: k.c('#f0e0c0', 'leaf'), petal2: k.c('#d86a30', 'leaf') }, 0.9); F.books(k, -0.55, 0.89, 0.24, 3); D.bowl(k, 0.55, 0.89, 0.24, 0.12, false);
  });
  k.on('w', -2.5, -3.2, () => { F.wallDoor(k, 0, { double: true, w: 1.6, m: wood }); D.plaque(k, '← 2801–2820', 0.7, 0.16, 0, 2.55, { f: SERIF }); }, 0.03);
  k.on('e', 2.5, -3.0, () => {
    k.frame(brass, 0, 0, 1.4, 2.2, { d: 0.05, w: 0.12 }); for (const s of [-1, 1]) k.box(steel, 0.69, 2.2, 0.03, s * 0.35, 0, 0.02, 0.004);
    F.sign(k, '▲ 12', 0.4, 0.14, 0, 2.55, 0.06, { bg: '#100800', fg: '#ffa030', lit: 2, px: [160, 56] });
    D.plaque(k, '2821–2840 →\nICE · VENDING', 0.6, 0.3, -1.35, 1.6, { f: SERIF });
  }, 0.03);
  F.put(k, 'topiary', 2.05, -4.55, 0, {}, 0.9); F.put(k, 'topiary', -2.05, -4.55, 1, {}, 0.9);
  k.cyl(brass, 0.16, 0.7, 1.6, 0, -1.7, { seg: 14 }); k.cyl(k.c('#c8b898', 'matte'), 0.13, 0.01, 1.6, 0.7, -1.7, { seg: 12 });
  F.coffers(k, trim, -2.5, -5, 2.5, -1.4, 3, 2, 2, { d: 0.15, bw: 0.2, lights: '#ffe2b8', trim: brass });
  k.light([0, 2.45, 0.1], '#ffe4c0', 5, 6, { pri: 10 }); k.light([0, 2.6, -3.2], '#ffd8a8', 7, 7); k.light([-1.6, 1.9, -4.6], '#ffc890', 2, 4);
  return { things: { doors: liftdoors(V, { size: [1.4, 2.2] }) }, env: { sun: false, ceiling: 2.7, wear: 1.1, reflect: 1.3, contrast: 1.15, probe: { pos: [0, 1.5, 0], box: [-1.3, 0, -1.2, 1.3, 2.7, 1.2] } } };
});
