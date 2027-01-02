// Inside the Littlest Chapel. Nave x -5..5, z -8..8, altar north; office through the east door.
import { place, arch, heartPts } from '../arch/kit.js';
import * as F from '../arch/furn.js';
import * as G from '../arch/green.js';
import { outside } from '../arch/house.js';
import { text, heart, SERIF } from '../arch/art.js';

const PI = Math.PI;

// A swagged valance hanging from y.
function swag(k, m, w, y, z, n = 2, drop = 0.45) {
  if (k.lite) return k.box(m, w, 0.3, 0.06, 0, y - 0.3, z, 0);
  const sw = w / n;
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + i * sw;
    k.grid(m, k.lo ? 8 : 14, k.lo ? 4 : 8, (u, v) => { const d = 0.12 + drop * Math.sin(u * PI) ** 0.8, f = Math.sin(v * PI * 5) * 0.025; return [x0 + u * sw, y - d * (1 - v), z + 0.05 * Math.sin(u * PI) + f * Math.sin(u * PI)]; }, sw, drop);
  }
  for (let i = 0; i <= n; i++) { const x = -w / 2 + i * sw; k.drape(m, 0.22, drop + 0.35, x, y - drop - 0.35, z + 0.04, { folds: 3, amp: 0.03 }); k.ball(k.m('gold'), 0.03, x, y - drop - 0.4, z + 0.06, [1, 1.8, 1], 6); }
}

export const build = place(async k => {
  const H = 4.0, r = k.rand, A = k.atlas;
  const wall = k.m('plaster', '#e2d6bc'), white = k.c('#f2eee4'), gold = k.m('gold'), drape = k.m('velvet', '#b08a50', { double: true }), sheer = k.m('linen', '#fbf8f0', { opacity: 0.55, glow: '#fff6e8', glowK: 0.5 });
  const ceil = k.m('plaster', '#efe8da'), pink = '#e86a9a', bulb = k.glow('#ffd890', 4);
  const wz = [-1.5, 1.5, 4.5];
  const doors = [{ side: 'e', at: -4.5, w: 1.2, h: 2.2 }, ...wz.flatMap(z => [{ side: 'w', at: z, w: 1.6, y0: 0.7, h: 3.1 }, { side: 'e', at: z, w: 1.6, y0: 0.7, h: 3.1 }])];
  k.room(wall, -5, -8, 5, 8, H, { floor: k.m('carpet', '#b8a490', { dirt: 0.3, wear: 0.3, imperfections: 0.3 }), ceil, base: white, bh: 0.16, crown: white, wains: white, wh: 0.62, frame: white, fw: 0.1, doors, t: 0.1, fo: { d: 0.2 } });
  k.floor(k.m('carpet', '#f0eae2'), -0.75, -5.6, 0.75, 8, 0.006);
  for (const s of [-1, 1]) k.floor(k.c('#d8b8a0', 'matte'), s * 0.72 - 0.03, -5.6, s * 0.72 + 0.03, 8, 0.009);
  for (let i = 0; i < 9; i++) k.decal('petals', [r.range(-0.5, 0.5), 0.01, r.range(-5, 7)], [0, 1, 0], { size: 0.9, opacity: 0.8, turn: r() * 6 });

  // floral stripe paper and framed lattice
  const stripe = A.cell('stripe', 128, 512, (c, w, h, q) => {
    c.fillStyle = '#f0e8dc'; c.fillRect(0, 0, w, h);
    for (let y = 8; y < h; y += 22) for (const x of [28, 100]) { c.fillStyle = '#7a9a6a'; c.beginPath(); c.ellipse(x + 8, y + 8, 9, 4, 0.6, 0, 7); c.fill(); c.beginPath(); c.ellipse(x - 8, y + 4, 9, 4, -0.6, 0, 7); c.fill(); c.fillStyle = q() < 0.5 ? '#e08a9a' : '#e8b0a0'; c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); c.fillStyle = '#b85a6a'; c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill(); }
  });
  const lattice = (w, h, x = 0, y = 0.9) => {
    k.quad(k.c('#3e4a30', 'matte'), w, h, x, y, 0.012);
    G.mesh(k, w, h, x, y, 0.05, { cell: 'lattice', tile: 0.6 });
    k.frame(white, x, y, w, h, { d: 0.05, w: 0.07, sill: true });
    if (!k.lite) for (let i = 0; i < w * h * (k.lo ? 8 : 16); i++) k.ball(bulb, 0.014, x + r.range(-w / 2, w / 2) * 0.95, y + r.range(0.05, h - 0.05), 0.08, null, 4);
  };
  const fairy = (x, y0, y1, w, n = 30) => { if (k.lite) return; for (let i = 0; i < n; i++) k.ball(bulb, 0.014, x + r.range(-w / 2, w / 2), r.range(y0, y1), r.range(0.15, 0.4), null, 4); };

  for (const z of wz) for (const [s, x] of [['w', -5], ['e', 5]]) k.on(s, x, z, () => {
    F.win(k, 0, 0.7, 1.6, 2.4, { frame: white, n: 2, rows: 2, curtain: drape, ch: 3.5, cw: 0.75, tie: 0.6, sheer });
    swag(k, drape, 2.6, 3.62, 0.24, 2);
  });
  for (const z of [0, 3]) for (const [s, x] of [['w', -5], ['e', 5]]) k.on(s, x, z, () => { k.pic(stripe, 0.5, 2.6, 0, 2.1, 0.01); F.sconce(k, 0, 2.1); });
  k.on('w', -5, 6.6, () => lattice(1.2, 2.2)); k.on('e', 5, 6.7, () => lattice(1.2, 2.2));

  // pews with posies
  for (const z of [-1.5, 0, 1.5, 3, 4.5]) for (const s of [-1, 1]) {
    F.put(k, 'pew', s * 2.9, z, PI, { white, cloth: k.m('velvet', '#c49a98') });
    G.blooms(k, [[s * 1.26, 0.78, z], [s * 1.24, 0.7, z + 0.07], [s * 1.26, 0.84, z - 0.06], [s * 1.25, 0.74, z - 0.02]], '#ffd8e0', 0.1, 'rose');
    if (!k.lite) k.box(k.c('#f8f0f0', 'cloth'), 0.01, 0.35, 0.08, s * 1.28, 0.4, z, 0);
  }

  // altar end
  const glassArt = A.cell('stained', 256, 320, (c, w, h, q) => {
    c.clearRect(0, 0, w, h); c.beginPath(); c.moveTo(0, h); c.lineTo(0, w / 2); c.arc(w / 2, w / 2, w / 2, PI, 0); c.lineTo(w, h); c.closePath(); c.clip();
    const cols = ['#f4d890', '#f0a8b8', '#a8cce8', '#fbf0c8', '#d0b8e8', '#b8dcb8'];
    for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 32) { c.fillStyle = cols[q() * 6 | 0]; c.fillRect(x, y, 32, 32); c.strokeStyle = '#4a3a30'; c.lineWidth = 3; c.strokeRect(x, y, 32, 32); }
    c.fillStyle = '#e8507a'; heart(c, w / 2, h * 0.55, 72); c.fill(); c.lineWidth = 6; c.stroke();
  });
  k.on('n', -8, 0, () => {
    F.archway(k, white, 2.0, 2.5, 0, 0.9, { t: 0.16, d: 0.18, fill: k.glow('#ffe8c0', 1.0) });
    k.pic(glassArt, 2.0, 2.5, 0, 2.15, 0.04, 0, { glow: 1.25 });
    for (const s of [-1, 1]) {
      k.cyl(white, 0.13, 3.4, s * 1.95, 0, 0.25, { seg: 12 }); k.box(white, 0.38, 0.2, 0.38, s * 1.95, 0, 0.25); k.box(white, 0.38, 0.14, 0.38, s * 1.95, 3.4, 0.25);
      k.at(s * 3.5, 0, 0, 0, () => { lattice(1.6, 2.3); G.garland(k, [[-0.9, 0.9, 0.12], [-0.9, 3.3, 0.12], [0.9, 3.3, 0.12], [0.9, 0.9, 0.12]], { size: 0.11 }); });
    }
    k.box(white, 4.5, 0.22, 0.5, 0, 3.54, 0.25, 0.02);
  });
  const arc = Array.from({ length: 15 }, (_, i) => { const a = i / 14 * PI; return [Math.cos(a) * 1.55, 2.1 + Math.sin(a) * 1.1, -7.25]; });
  const archPath = [[1.55, 0, -7.25], ...arc, [-1.55, 0, -7.25]];
  k.tube(white, archPath, 0.035);
  G.garland(k, archPath.map(p => [p[0], Math.max(0.3, p[1]), p[2] + 0.03]), { colors: ['#ffffff', '#f8b8c8', '#f080a0'], size: 0.2 });
  // altar
  k.box(white, 1.6, 0.95, 0.7, 0, 0, -6.6, 0.02); k.box(k.m('marble'), 1.75, 0.06, 0.8, 0, 0.95, -6.6, 0.01); k.ext(gold, heartPts(0.2), 0.03, 0, 0.5, -6.24);
  k.at(0, 0, -6.25, 0, () => k.panels(gold, -0.8, 0.8, 0.15, 0.85, 0, 1.6));
  k.box(k.m('linen', '#f6d0d8'), 0.5, 0.5, 0.01, 0, 0.52, -6.19, 0); k.box(k.m('linen', '#f6d0d8'), 0.5, 0.01, 0.82, 0, 1.01, -6.6, 0);
  for (const s of [-1, 1]) { F.candle(k, s * 0.68, 1.01, -6.6, 0.25); F.candle(k, s * 0.52, 1.01, -6.72, 0.17); F.put(k, 'pomander', s * 2.3, -7.55, 0, { petal: k.c('#fbd8e0', 'leaf') }); }
  F.on(k, 'flowers', 0, 1.02, -6.65, 0, { petal: k.c('#fff0f4', 'leaf'), petal2: k.c(pink, 'leaf') }, 0.7);
  k.shaft([0, 2.6, -7.8], [0, 0, -4.2], [1.6, 2], '#ffe0d0', 0.5);

  // parlour corner by the office
  F.put(k, 'sofa2', 4.5, -6.6, -PI / 2, { cloth: k.m('damask', '#c8b090'), cloth2: k.m('fabric', '#e0b8b0') }, [0.85, 1, 0.95]);
  k.on('e', 5, -6.6, () => { k.pic(stripe, 0.4, 2.6, -1.1, 2.1, 0.01); F.picture(k, A.art(4, 'land'), 1.2, 0.8, 0, 1.9, { t: 0.08 }); });
  F.put(k, 'stable', 4.6, -5.45, 0, { wood: white }, 0.8); F.lamp(k, 4.6, 0.48, -5.45, { kind: 'lamp2', power: 3, s: 1.2 });
  // cash machine
  k.at(4.72, 0, -3.25, -PI / 2, () => {
    k.box(k.m('painted_metal', '#9a9ea4'), 0.55, 1.5, 0.5, 0, 0, 0, 0.02);
    F.sign(k, 'ATM', 0.5, 0.2, 0, 1.62, 0.1, { bg: '#1040c0', fg: '#ffffff', lit: 1.5, px: [128, 52] });
    k.pic(A.screen('pc'), 0.3, 0.22, 0, 1.22, 0.255, 0, { glow: 1 }); k.box(k.c('#333333'), 0.4, 0.04, 0.12, 0, 1.0, 0.3, 0);
  });

  // merchandise
  const logo = A.cell('logo', 256, 256, (c, w, h) => { c.fillStyle = '#fff6f8'; c.fillRect(0, 0, w, h); c.fillStyle = '#d8284a'; heart(c, w / 2, h / 2 + 10, 100); c.fill(); text(c, 'The Littlest', w / 2, 108, 30, '#fff', { f: SERIF, style: 'italic' }); text(c, 'CHAPEL', w / 2, 142, 36, '#ffe080', { f: SERIF }); });
  const cal = A.cell('cal', 128, 192, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#f0a0b8'; c.fillRect(8, 8, w - 16, 90); c.fillStyle = '#d8284a'; heart(c, w / 2, 56, 30); c.fill(); c.fillStyle = '#999'; for (let i = 0; i < 28; i++) c.fillRect(10 + (i % 7) * 16, 110 + (i / 7 | 0) * 18, 11, 11); });
  const mugC = i => (i % 2 ? '#ffffff' : '#f4b8c8');
  k.at(-4.2, 0, -5.5, PI / 2, () => {
    k.box(white, 2.4, 0.8, 1.0, 0, 0, 0, 0.01); k.box(k.m('marble'), 2.5, 0.04, 1.1, 0, 0.8, 0, 0.01);
    k.at(0, 0, 0.5, 0, () => k.panels(k.c('#e8b0c0'), -1.2, 1.2, 0.1, 0.72, 0, 0.8));
    for (let i = 0; i < 10; i++) F.mug(k, -1 + (i % 5) * 0.15, 0.84, 0.15 + (i / 5 | 0) * 0.18, mugC(i));
    for (let i = 0; i < 3; i++) { const x = 0.05 + i * 0.3, c = k.c(mugC(i), 'cloth'); k.lathe(c, [[0.1, 0], [0.1, 0.05], [0.07, 0.1], [0, 0.12]], x, 0.84, 0.25, { key: 'cap', seg: 10 }); k.box(c, 0.15, 0.01, 0.1, x, 0.84, 0.38, 0); k.box(k.c('#d8284a'), 0.04, 0.03, 0.01, x, 0.87, 0.35, 0); }
    // till
    k.box(k.c('#e4e0d8'), 0.4, 0.12, 0.4, 0.95, 0.84, -0.1, 0.01); k.box(k.c('#e4e0d8'), 0.36, 0.1, 0.25, 0.95, 0.95, -0.15, { rx: 0.3 }); k.box(k.glow('#60ff90', 1.5), 0.14, 0.04, 0.01, 0.95, 1.04, -0.2, 0);
    F.stack(k, 0.2, 0.84, -0.2, 6, ['#ffffff', '#f8d0dc'], 0.3, 0.22, 0.015);
    k.at(-0.6, 0.84, -0.25, 0, () => F.picture(k, logo, 0.36, 0.36, 0, 0.22, { frame: white, t: 0.03 }), 1, -0.15);
  });
  k.on('w', -5, -5.5, () => {
    k.quad(k.c('#e8c8cc', 'matte'), 2.6, 1.7, 0, 1.15, 0.01);
    for (let j = 0; j < 3; j++) { k.box(white, 2.6, 0.03, 0.2, 0, 1.2 + j * 0.5, 0.1, 0); for (let i = 0; i < 12; i++) if (j < 2 || i % 3) F.mug(k, -1.2 + i * 0.215, 1.23 + j * 0.5, 0.1, mugC(i + j)); else k.pic(cal, 0.2, 0.3, -1.2 + i * 0.215, 1.38 + j * 0.5, 0.05); }
    for (const s of [-1, 1]) k.box(white, 0.04, 1.7, 0.22, s * 1.3, 1.15, 0.11, 0);
    k.box(white, 2.7, 0.06, 0.24, 0, 2.82, 0.12, 0.01);
    for (const x of [-1.8, 1.8]) k.pic(cal, 0.4, 0.6, x, 1.7, 0.012);
    G.garland(k, [[-1.4, 2.9, 0.15], [0, 2.95, 0.15], [1.4, 2.9, 0.15]], { size: 0.1 });
  });
  k.on('w', -5, -3.3, () => { k.box(white, 0.4, 0.5, 0.4, 0, 0, 0.3, 0.02); if (!k.lite) { k.at(0, 0.45, 0.35, 0, () => G.plant(k, 'bush'), [0.55, 1.5, 0.45]); fairy(0, 0.7, 1.7, 0.6, 40); } });

  // entrance end
  k.on('s', 8, 0, () => { F.wallDoor(k, 0, { w: 1.8, h: 2.5, double: true, m: white, frame: white, handle: gold }); for (const s of [-0.45, 0.45]) k.ext(k.glow('#fff4e0', 1.3), arch(0.4, 0.9, 8), 0.02, s, 1.3, 0.075); k.ext(k.glow('#fff4e0', 1.2), arch(1.6, 0.8, 10).slice(2), 0.02, 0, 2.7, 0.02); });
  F.table(k, 1.6, 0.6, 0.9, -3.8, 7.4, PI, { top: white });
  k.box(k.c('#fbf6ea', 'matte'), 0.5, 0.04, 0.34, -3.8, 0.9, 7.4, 0.005); F.on(k, 'flowers', -4.4, 0.9, 7.45, 0, { petal2: k.c(pink, 'leaf') }, 0.7);
  k.on('s', 8, -3.6, () => F.mirror(k, 1.0, 1.2, 0, 1.9));
  k.on('s', 8, 3.0, () => { for (let i = 0; i < 8; i++) F.picture(k, A.art(i, 'photo'), 0.42, 0.32, (i % 4 - 1.5) * 0.62, 1.5 + (i >> 2) * 0.55, { t: 0.03 }); });
  F.put(k, 'topiary', 1.6, 7.5, 0, { stone: white }, 0.9); F.put(k, 'topiary', -1.6, 7.5, 0, { stone: white }, 0.9);

  // ceiling and light
  k.in('ceil', () => { for (const z of [-4, 2.2]) k.cyl(white, 0.6, 0.04, 0, H - 0.04, z, { seg: 20 }); for (const z of [-1, 5.2]) k.box(white, 10, 0.15, 0.25, 0, H - 0.15, z, 0.02); });
  for (const z of [-4, 2.2]) { k.piece('chandelier', 0, H, z, 0, { shade: k.glow('#ffd8a0', 2.5) }, 0.85); k.light([0, 2.7, z], '#ffdcb8', 12, 11, { pri: 10 }); }
  k.light([0, 2.4, -6.0], '#ffe8d8', 6, 7); k.light([-3, 2.6, -5.5], '#ffe8d8', 5, 6); k.light([0, 2.8, 6.5], '#ffe8d0', 8, 8);
  for (const s of [-1, 1]) F.stringLights(k, [s * 4.8, 3.75, -3], [s * 4.8, 3.75, 6], 0.15, 40);

  // ---------------- office
  k.room(k.m('wallpaper', '#d8c8b8', { scale: 0.7 }), 5.2, -7, 9.5, -2, 3, { floor: k.m('carpet', '#8a6a70', { dirt: 0.4, imperfections: 0.4 }), ceil, base: white, frame: white, t: 0.1, doors: [{ side: 'w', at: -4.5, w: 1.2, h: 2.2 }, { side: 'e', at: -4.5, w: 1.4, y0: 1.1, h: 2.4 }] });
  k.floor(k.m('carpet', '#8a6a70', { dirt: 0.4, imperfections: 0.4 }), 5, -5.1, 5.2, -3.9);
  k.on('e', 9.5, -4.5, () => F.win(k, 0, 1.1, 1.4, 1.3, { blinds: 'h', drop: 0.5 }));
  F.put(k, 'desk', 8.9, -4.5, -PI / 2, { wood: k.m('wood_light', '#c8a880') }, [1.05, 1, 0.9]);
  F.monitor(k, 9.05, 0.8, -5.0, -PI / 2); k.clutter('office', [8.6, -4.5, 9.1, -3.6], { y: 0.8, count: 5 }); F.lamp(k, 9.1, 0.8, -3.6, { power: 3, s: 0.8 });
  k.on('n', -7, 7, () => { for (const x of [-0.5, 0, 0.5]) F.files(k, x, 4, { m: k.m('painted_metal', '#c8b8a0') }); F.cardboard(k, -0.4, 1.36, 0.3, 0.45, 0.3, 0.35); F.stack(k, 0.4, 1.36, 0.3, 5, '#f4f0e0'); F.clock(k, 0, 2.3); });
  k.on('n', -7, 8.7, () => F.shelves(k, 1.2, 2.0, 0, { kind: 'files', m: white }));
  // a cosy cot for small guests
  k.at(9.0, 0, -2.55, 0, () => {
    k.soft(k.c('#a8c8e8', 'cloth'), 0.8, 0.1, 0.9, 0, 0.25, 0, 0.03);
    for (const a of [-0.4, 0.4]) for (const b of [-0.45, 0.45]) k.cyl(white, 0.025, 0.9, a, 0, b);
    for (const b of [-0.45, 0.45]) { k.rod(white, [-0.4, 0.85, b], [0.4, 0.85, b], 0.02); for (let i = 1; i < 7; i++) k.rod(white, [-0.4 + i * 0.114, 0.3, b], [-0.4 + i * 0.114, 0.85, b], 0.01, 4); }
    for (const a of [-0.4, 0.4]) { k.rod(white, [a, 0.85, -0.45], [a, 0.85, 0.45], 0.02); for (let i = 1; i < 8; i++) k.rod(white, [a, 0.3, -0.45 + i * 0.112], [a, 0.85, -0.45 + i * 0.112], 0.01, 4); }
    const fur = k.c('#b08050', 'cloth'); k.ball(fur, 0.1, 0.1, 0.44, 0.1); k.ball(fur, 0.07, 0.1, 0.58, 0.1); for (const s of [-1, 1]) k.ball(fur, 0.03, 0.1 + s * 0.05, 0.64, 0.1, null, 6);
  });
  k.on('s', -2, 6.8, () => { for (let i = 0; i < 6; i++) F.picture(k, A.art(i, 'photo'), 0.4, 0.3, (i % 3 - 1) * 0.6, 1.4 + (i / 3 | 0) * 0.5, { t: 0.03 }); });
  F.fan(k, 7.3, 3, -4.5, '#f0ece4'); k.down(7.3, 2.5, -4.5, '#fff0e0', 12, 7);

  outside(k, { ground: 'asphalt', kind: 'palm', near: 16 });
  return { env: { sun: { az: 105, el: 36 }, ceiling: H, looks: { chapel_day: { ambient: 0.55, exposure: -0.25, contrast: 1.12, lift: [0, 0, 0], sat: 0.95 } }, box: [-5, 0, -8, 9.5, H, 8], probe: { pos: [0, 1.6, -3], box: [-5, 0, -8, 5, H, 8] } } };
});
