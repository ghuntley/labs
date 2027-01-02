// Desert filling station. Canopy over x -6..6, z -4..4; shop to the north x -7..7, z -18..-10.
import { place } from '../../morning/arch/kit.js';
import * as F from '../../morning/arch/furn.js';
import * as D from '../../morning/arch/dress.js';
import * as G from '../../morning/arch/green.js';
import { mountains, terrain, ramp, parkedCar, poles, bin, billboard, ad } from '../../morning/arch/city.js';
import { text } from '../../morning/arch/art.js';

const PI = Math.PI;

export const build = place(async k => {
  const r = k.rand, A = k.atlas;
  const blue = k.m('painted_metal', '#2450a0', { wear: 1.3 }), yellow = k.c('#f0b820'), red = k.c('#c8302a'), white = k.m('painted_metal', '#e8e8e4', { wear: 1.2, dirt: 1.3 });
  const conc = k.m('concrete', '#b0a898', { dirt: 1.5, wear: 1.4 });

  // ground
  k.floor(k.m('asphalt', '#6e6a64', { scale: 2, wear: 1.5, dirt: 1.5 }), -30, -24, 30, 24, 0);
  k.floor(conc, -8, -9, 9, 7, 0.008);
  const H = terrain(k, k.m('sand', '#b09470', { scale: 3 }), -900, -900, 900, 900, { n: k.lite ? 12 : 80, amp: 30, f: 0.004, y: -0.05, mask: (x, z) => ramp(40, 300, Math.hypot(x, z)) * ramp(8, 60, Math.abs(z - 34)) });
  k.floor(k.m('asphalt', '#66645f'), -900, 28, 900, 40, 0.0);
  for (let x = -400; x < 400; x += 12) k.floor(k.c('#e0dcd0', 'matte'), x, 33.9, x + 4, 34.1, 0.012);
  k.floor(k.m('gravel', '#a89880'), -30, 24, 30, 28, 0.005);
  for (let i = 0; i < 16; i++) k.decal(r.pick(['oil', 'oil', 'stain', 'crack', 'skid']), [r.range(-7, 8), 0.01, r.range(-8, 6)], [0, 1, 0], { size: r.range(0.8, 2.2), opacity: 0.7 });
  for (let i = 0; i < 8; i++) k.decal('sand_drift', [r.pick([-29, 29]), 0.002, r.range(-20, 20)], [0, 1, 0], { size: 4 });

  // canopy
  const logo = A.cell('logo', 512, 96, (c, w, h) => { c.fillStyle = '#f0b820'; c.fillRect(0, 0, w, h); c.fillStyle = '#c8302a'; c.beginPath(); c.arc(60, 48, 34, 0, 7); c.fill(); text(c, 'SUNDOG FUEL', 290, 52, 62, '#1c3c88', { w: 900, max: 380 }); });
  k.box(white, 15, 1.0, 11, 0.5, 5, 0, 0.03); k.box(yellow, 15.1, 0.5, 11.1, 0.5, 5.3, 0, 0); k.box(red, 15.12, 0.12, 11.12, 0.5, 5.15, 0, 0); k.box(blue, 15.12, 0.12, 11.12, 0.5, 5.85, 0, 0);
  k.pic(logo, 4.2, 0.79, 0.5, 5.55, 5.58); k.pic(logo, 4.2, 0.79, 8.08, 5.55, 0, PI / 2); k.pic(logo, 4.2, 0.79, -7.08, 5.55, 0, -PI / 2);
  for (const x of [-4, -1, 2, 5]) for (const z of [-2.5, 2.5]) k.box(k.glow('#fff4e0', 1.5), 0.8, 0.03, 0.8, x, 4.97, z, 0);
  const price = A.cell('pumpd', 128, 48, (c, w, h) => { c.fillStyle = '#101810'; c.fillRect(0, 0, w, h); text(c, '64.20', w / 2, 26, 36, '#ff6a30'); });
  for (const x of [-3, 4]) {
    k.box(conc, 1.0, 0.18, 4, x, 0, 0, 0.04); k.box(yellow, 1.02, 0.06, 4.02, x, 0.06, 0, 0);
    for (const z of [-1.5, 1.5]) { k.box(white, 0.4, 5, 0.4, x, 0, z, 0.02); k.box(blue, 0.44, 1.2, 0.44, x, 0.18, z, 0.01); }
    F.put(k, 'pump', x, 0, 0, { accent: red, accent2: k.c('#2450a0'), shade: k.glow('#203020', 1) }, 1, 0.18);
    for (const s of [-1, 1]) k.pic(price, 0.4, 0.15, x + s * 0.28, 1.68, 0, s * PI / 2, { glow: 1.5 });
    for (const z of [-2.3, 2.3]) k.cyl(yellow, 0.08, 0.9, x, 0, z);
    bin(k, x, 0.95, '#2a3a6a');
  }
  k.light([-0.5, 4.6, 0], '#fff4e0', 30, 14); k.light([5, 4.6, 0], '#fff4e0', 20, 12);

  // shop
  const st = k.m('stucco', '#e0d4bc', { dirt: 1.4 }), S = 3.4;
  const holes = [{ side: 's', at: 0, w: 1.8, h: 2.4 }, { side: 's', at: -4, w: 4.6, y0: 0.7, h: 2.8 }, { side: 's', at: 4, w: 4.6, y0: 0.7, h: 2.8 }];
  k.room(k.m('drywall', '#e4e0d6', { wear: 1.4, dirt: 1.3 }), -7, -18, 7, -10, S, { floor: k.m('linoleum', '#c8c4b8', { recolor: 0.9, rough: 0.35, wear: 1.4, dirt: 1.3 }), fy: 0.01, ceil: k.m('ceiling_tile', '#d8d6d0', { dirt: 0.4, relief: false }), doors: holes, frame: k.m('brushed_metal'), fw: 0.06, base: k.c('#444444'), t: 0.15 });
  const out = (x0, z0, x1, z1, f) => k.wall(st, x0, z0, x1, z1, 4.3, { t: 0.05, holes: f ? holes.map(h => ({ at: f(h.at), w: h.w, y0: h.y0 || 0, y1: h.h })) : [] });
  out(-7.2, -9.8, 7.2, -9.8, a => a + 7.2); out(7.2, -18.2, -7.2, -18.2); out(-7.2, -18.2, -7.2, -9.8); out(7.2, -9.8, 7.2, -18.2);
  k.span(conc, -7.1, S + 0.02, -18.1, 7.1, 3.9, -9.9, 0); k.box(yellow, 14.6, 0.6, 8.6, 0, 3.5, -14, 0); for (const s of [-1, 1]) { k.box(red, 14.62, 0.1, 0.1, 0, 3.4, -14 + s * 4.26, 0); k.box(red, 0.1, 0.1, 8.62, s * 7.26, 3.4, -14, 0); }
  F.sign(k, 'FOOD MART', 5, 0.55, 0, 3.8, -9.68, { bg: '#f0b820', fg: '#1c3c88', back: false, weight: 900 });
  k.floor(conc, -7.5, -9.8, 7.5, -8.6, 0.012);
  for (const x of [-4, 4]) k.at(x, 0, -10.1, 0, () => { k.glazing(4.6, 2.1, 0, 0.7, 0, { n: 3, frame: k.m('brushed_metal') }); k.pic(A.poster(x < 0 ? 1 : 3, x < 0 ? 'JERKY' : 'LOTTO'), 0.8, 1.05, x < 0 ? -1.4 : 1.4, 1.5, 0.03); });
  k.at(0.9, 0, -9.75, 1.6, () => { k.glazing(0.9, 2.35, -0.45, 0, 0, { n: 1, frame: k.m('brushed_metal') }); });
  F.sign(k, 'OPEN', 0.7, 0.3, -2.6, 2.4, -10.2, { bg: '#100808', fg: '#ff3030', neon: true, lit: 2.5, px: [192, 80] });
  // ice chest
  k.box(white, 1.8, 1.2, 0.8, -5, 0, -9.3, 0.03); F.sign(k, 'ICE', 1.2, 0.5, -5, 0.65, -8.89, { bg: '#f4f8ff', fg: '#2060c0', back: false, weight: 900, px: [192, 80] });
  for (let i = 0; i < 3; i++) k.cyl(k.c('#e8e8e8'), 0.16, 0.45, 6.2 + (i % 2) * 0.36, (i >> 1) * 0.45, -9.5); // propane
  // aisles
  const snack = ['#e03a2a', '#f0b020', '#2a7ad0', '#40a040', '#f07a20', '#a03aa0'];
  const packs = [['#c82a20', 'CRUNCH', 0], ['#e8a820', 'SALTY', 0], ['#2a6ab8', 'MINTS', 1], ['#3a8a3a', 'PEAS', 1], ['#d86a20', 'NUTS', 2], ['#7a3a90', 'GUM', 1], ['#5a2a18', 'JERKY', 0], ['#e8e0c8', 'OATS', 2]];
  const labels = packs.map(([col, name, kind], i) => A.cell('pk' + i, 96, 128, (c, w, h, q) => {
    c.fillStyle = col; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(0, 0, w, 10); c.fillRect(0, h - 10, w, 10);
    c.fillStyle = i === 7 ? '#a02a20' : '#fff4d8'; c.beginPath(); c.ellipse(w / 2, 44, 42, 22, -0.1, 0, 7); c.fill();
    text(c, name, w / 2, 45, 22, i === 7 ? '#fff' : col, { w: 900, max: 74 });
    for (let n = 0; n < 7; n++) { c.fillStyle = ['#e8b860', '#c8883a', '#f0d890'][n % 3]; c.beginPath(); c.ellipse(24 + q() * 48, 78 + q() * 28, 12, 8, q() * 3, 0, 7); c.fill(); }
  }));
  for (const z of [-13.5, -15.8]) {
    k.box(k.c('#d8d8d0'), 4, 1.5, 0.08, -3.5, 0, z, 0); k.box(k.c('#555555'), 4, 0.15, 0.8, -3.5, 0, z, 0);
    for (const s of [-1, 1]) k.at(-3.5, 0, z, s > 0 ? 0 : PI, () => {
      for (let j = 0; j < 4; j++) {
        const y = 0.15 + j * 0.36; k.box(k.c('#c8c8c0'), 4, 0.03, 0.38, 0, y, 0.2, 0);
        if (k.lo) k.pic(A.shelf('snacks'), 3.9, 0.3, 0, y + 0.18, 0.3);
        else {
          k.pic(A.shelf('snacks'), 3.9, 0.3, 0, y + 0.18, 0.12);
          k.box(k.c('#f0d040'), 4, 0.025, 0.01, 0, y, 0.395, 0);
          for (let x = -1.95, n = 0; x < 1.7; n++) {
            const i = (n * 3 + j * 5 + (s > 0 ? 0 : 2) + (z < -14 ? 1 : 0)) % 8, [col, , kind] = packs[i], c = k.c(col, 'gloss'), cnt = 2 + (n + j) % 3;
            const w = kind === 0 ? 0.2 : kind === 1 ? 0.15 : 0.11, h = kind === 0 ? 0.27 : kind === 1 ? 0.24 : 0.2;
            for (let q = 0; q < cnt && x + w < 1.95; q++, x += w + 0.015) {
              const cx = x + w / 2, zz = 0.3 + r.range(-0.02, 0.02);
              if (kind === 0) { k.ball(c, 1, cx, y + 0.03 + h / 2, zz, [w / 2, h / 2, 0.05], 8); k.pic(labels[i], w * 0.7, h * 0.6, cx, y + 0.03 + h / 2, zz + 0.052); }
              else if (kind === 1) { k.box(c, w, h, 0.08, cx, y + 0.03, zz, 0); k.pic(labels[i], w, h, cx, y + 0.03 + h / 2, zz + 0.042); }
              else { k.cyl(c, w / 2, h, cx, y + 0.03, zz, { seg: 8 }); k.cyl(k.c('#e8e8e0'), w / 2 + 0.003, 0.02, cx, y + 0.03 + h, zz, { seg: 8 }); k.pic(labels[i], w * 0.7, h * 0.7, cx, y + 0.03 + h / 2, zz + w / 2 + 0.002); }
            }
          }
        }
      }
    });
    k.ao(-3.5, z, 4, 0.8);
  }
  // drinks fridge
  k.on('n', -18, 0, () => {
    k.box(k.c('#2a2a2e'), 12, 2.3, 0.1, 0, 0, 0.05, 0); k.box(k.c('#2a2a2e'), 12, 0.3, 0.75, 0, 2.2, 0.375); k.box(k.c('#2a2a2e'), 12, 0.2, 0.75, 0, 0, 0.375);
    for (let i = 0; i < 10; i++) {
      const x = -5.4 + i * 1.2; k.quad(k.glow('#e8f4ff', 1.3), 1.15, 2.0, x, 0.2, 0.11);
      for (let j = 0; j < 5; j++) { k.box(k.m('steel'), 1.15, 0.02, 0.5, x, 0.25 + j * 0.4, 0.4, 0); k.pic(A.shelf('drinks'), 1.1, 0.3, x, 0.42 + j * 0.4, 0.5, 0, { glow: 0.75 }); }
      k.box(k.m('brushed_metal'), 0.05, 2.0, 0.05, x - 0.6, 0.2, 0.75, 0);
      if (i === 6) k.at(x - 0.6, 0, 0.75, -1.3, () => k.glazing(1.15, 2, 0.58, 0.2, 0, { n: 1, frame: k.m('brushed_metal') })); // propped open
      else k.quad(k.glass(), 1.15, 2, x, 0.2, 0.75);
    }
    F.sign(k, 'ICE COLD DRINKS', 4, 0.26, 0, 2.35, 0.76, { bg: '#1c5ab0', fg: '#ffffff', back: false, lit: 1 });
  });
  k.box(k.m('steel'), 0.3, 0.02, 0.4, 1, 1.08, -17.25, 0);
  // counter
  k.at(4.5, 0, -12.5, -PI / 2, () => {
    k.box(k.m('wood_light', '#8a5a3a'), 3.4, 1.0, 0.9, 0, 0, 0, 0.01); k.box(k.c('#c8b8a0', 'gloss'), 3.5, 0.05, 1.0, 0, 1.0, 0, 0.01);
    k.box(k.c('#222222'), 0.4, 0.1, 0.4, -1.2, 1.05, -0.1, 0.01); k.box(k.c('#222222'), 0.3, 0.16, 0.03, -1.2, 1.15, -0.2, { rx: 0.5, b: 0 });
    for (let i = 0; i < 8; i++) k.box(k.c(snack[i % 6], 'gloss'), 0.12, 0.08, 0.2, 0.5 + (i % 4) * 0.15, 1.05 + (i >> 2) * 0.08, 0.25, 0);
    for (let i = 0; i < 3; i++) k.box(k.c('#888888', 'metal'), 3.2, 0.02, 0.15, 0, 0.3 + i * 0.25, 0.52, 0), k.pic(A.shelf('snacks'), 3.1, 0.2, 0, 0.42 + i * 0.25, 0.55);
  });
  k.on('e', 7, -12.5, () => { F.shelves(k, 3.6, 2.2, 0, { kind: 'snacks', m: k.c('#6a6a6a'), d: 0.3, y0: 0.8, n: 4 }); });
  // sunglasses spinner and coffee
  k.cyl(k.m('chrome'), 0.02, 1.7, -1.2, 0, -11.2); for (let i = 0; i < 12; i++) k.box(k.c('#111111', 'gloss'), 0.14, 0.05, 0.02, -1.2 + Math.sin(i) * 0.15, 0.9 + (i >> 2) * 0.25 + (i % 4) * 0.05, -11.2 + Math.cos(i) * 0.15, { ry: i, b: 0 });
  k.on('w', -7, -14.5, () => { F.counter(k, 2.4, 0, { body: k.c('#7a2a2a'), top: k.m('steel'), d: 0.6 }); for (const x of [-0.7, 0, 0.7]) { k.box(k.c('#222222'), 0.4, 0.6, 0.4, x, 0.92, 0.25, 0.02); k.box(k.glow(['#ff4040', '#40a0ff', '#ffb040'][Math.round(x / 0.7) + 1], 1.5), 0.3, 0.25, 0.02, x, 1.2, 0.46, 0); } F.sign(k, 'COFFEE · SLUSH', 2.2, 0.35, 0, 2.1, 0.03, { bg: '#5a2a1a', fg: '#ffe0b0' }); });
  // hanging offers, window signs and stock by the walls
  for (const [x, z, t, col] of [[-3.5, -13.5, '2 FOR $3', '#c82a20'], [-3.5, -15.8, 'SNACKS', '#1c5ab0'], [2.5, -15.5, 'LOTTO', '#2a7a3a']]) {
    k.at(x, 0, z, 0.5, () => { const cell = A.sign(t, { w: 256, h: 88, bg: col, fg: '#fff4d0', weight: 900 }); k.box(k.c(col), 1.34, 0.49, 0.04, 0, 2.505, 0, 0); k.pic(cell, 1.3, 0.45, 0, 2.75, 0.025); k.pic(cell, 1.3, 0.45, 0, 2.75, -0.025, PI); });
    k.rod(k.c('#888888'), [x, 3.0, z], [x, S, z], 0.006, 3);
  }
  for (const [x, t, i] of [[-5.4, 'SODA', 0], [-2.7, 'ICE', 2], [2.7, 'TACOS', 1], [5.4, 'MAPS', 3]]) k.pic(A.poster(i, t), 0.7, 0.92, x, 1.5, -10.16, PI);
  for (let i = 0; i < 9; i++) F.cardboard(k, 6.5 - (i % 3) * 0.02, (i / 3 | 0) * 0.32, -15.2 - (i % 3) * 0.5, 0.5, 0.32, 0.45);
  k.on('e', 7, -15.7, () => F.sign(k, 'BEVERAGES  12 PACK $6.99', 2.2, 0.5, 0, 2.0, 0.02, { bg: '#f0b820', fg: '#a01818', weight: 900 }));
  k.on('w', -7, -11.6, () => F.shelves(k, 2.4, 2.0, 0, { kind: 'snacks', m: k.c('#c8c8c0'), d: 0.35 }));
  for (const x of [-4, 0, 4]) for (const z of [-12, -15.5]) F.troffer(k, x, S, z);
  k.down(-3.5, 3.2, -14, '#f4f8ff', 22, 10); k.down(3, 3.2, -13, '#f4f8ff', 22, 10); k.light([0, 1.5, -16.5], '#d8ecff', 8, 7);

  // ---- forecourt life
  for (const [i, x] of [-3, 4].entries()) {
    for (const z of [-1.5, 1.5]) for (const s of [-1, 1]) k.at(x, 0, z + s * 0.23, s > 0 ? 0 : PI, () => D.plaque(k, String(i * 2 + (z > 0 ? 2 : 1)), 0.34, 0.34, 0, 2.6, { bg: '#c8302a', fg: '#ffffff', z: 0.02 }));
    // squeegee bucket, towel dispenser, extinguisher and a price topper
    k.cyl(k.c('#2450a0'), 0.16, 0.4, x, 0.18, -0.95, { seg: 10 }); k.rod(k.c('#222222'), [x, 0.4, -0.95], [x + 0.1, 1.0, -0.9], 0.012); k.box(k.c('#222222'), 0.25, 0.03, 0.03, x + 0.1, 1.0, -0.9, 0);
    for (const s of [-1, 1]) k.at(x + s * 0.2, 0, 1.5, s * PI / 2, () => D.dispenser(k, 0, 1.5, '#e8e8e8', 0.26, 0.34));
    k.at(x, 0, -1.5, PI / 2, () => k.at(0, 0, 0.2, 0, () => F.extinguisher(k, 0, 1.0)));
    k.at(x, 0, 0, PI / 2, () => D.hangSign(k, i ? 'PAY INSIDE' : 'PREPAY ONLY', 0.9, 0.26, 0, 2.6, 0, 0, { bg: '#f0b820', fg: '#1c3c88' }));
    k.decal('oil', [x + 1.3, 0.012, 0.4], [0, 1, 0], { size: 1.8, opacity: 0.8 }); k.decal('oil', [x - 1.3, 0.012, -0.6], [0, 1, 0], { size: 1.5, opacity: 0.8 });
  }
  // bunting from the canopy to the shop
  for (const s of [-1, 1]) { D.bunting(k, [0.5 + s * 7.4, 5.0, -5.4], [s * 7.1, 4.2, -9.8], 0.5, ['#c8302a', '#f0b820', '#2450a0']); }
  // shop front: kerb, bollards, parking bays, newspaper boxes, vending machine, propane cage
  k.box(k.c('#b83a2a', 'matte'), 15, 0.12, 0.2, 0, 0, -8.55, 0.01);
  for (const x of [-6.8, -3.6, -1.3, 1.3, 3.6, 6.8]) k.cyl(yellow, 0.08, 0.9, x, 0, -8.9);
  for (const x of [-13.5, -10.5, -7.5, 8.5, 11.5]) k.floor(k.c('#e0dcd0', 'matte'), x, -9.5, x + 0.1, -5, 0.012);
  for (let i = 0; i < 3; i++) k.at(-2.9 + i * 0.5 - 0.3, 0, -9.45, 0, () => { const m = k.c(['#c8302a', '#2450a0', '#e0a020'][i]); k.box(m, 0.42, 0.6, 0.4, 0, 0.45, 0, 0.01); k.box(k.c('#333333'), 0.1, 0.45, 0.1, 0, 0, 0, 0); k.box(k.c('#1a2028', 'gloss'), 0.32, 0.25, 0.01, 0, 0.72, 0.202, 0); k.pic(D.cell(k, 'mag', i), 0.26, 0.2, 0, 0.84, 0.21); });
  k.at(2.8, 0, -9.4, 0, () => { k.box(k.c('#b02020', 'gloss'), 1.0, 1.9, 0.75, 0, 0, 0, 0.02); k.pic(A.shelf('drinks'), 0.6, 1.2, -0.12, 1.15, 0.38, 0, { glow: 1 }); k.pic(D.cell(k, 'keys', 3), 0.18, 0.3, 0.34, 1.2, 0.38); F.sign(k, 'FIZZ', 0.9, 0.25, 0, 1.75, 0.385, { bg: '#b02020', fg: '#ffffff', back: false, lit: 1, weight: 900, px: [192, 56] }); });
  k.at(4.6, 0, -9.4, 0, () => { for (let i = 0; i < 6; i++) k.cyl(k.c('#8a6a48', 'matte'), 0.07, 0.45, -0.4 + (i % 3) * 0.16 + (i > 2 ? 0.5 : 0), 0.1 + (i % 3 === 1 ? 0.13 : 0), -0.22, { rx: PI / 2, seg: 7 }); k.box(k.c('#444444', 'metal'), 1.3, 0.05, 0.5, 0, 0, 0, 0); for (let i = 0; i < 3; i++) k.soft(k.c(i % 2 ? '#2a2a2a' : '#a03a2a', 'matte'), 0.4, 0.5, 0.25, -0.42 + i * 0.42, 0.3, 0, 0.06); F.sign(k, 'FIREWOOD $6', 1.2, 0.25, 0, 1.0, 0.1, { bg: '#f4f0e0', fg: '#a01818', px: [256, 56] }); });
  for (const s of [-1, 1]) k.box(k.c('#555555', 'metal'), 0.04, 1.1, 0.5, 6.38 + s * 0.45, 0, -9.5, 0); k.box(k.c('#555555', 'metal'), 0.94, 0.04, 0.5, 6.38, 1.1, -9.5, 0);
  D.aFrame(k, 8.6, -6.5, -0.5, 'COLD\nDRINKS\nHOT DOGS', { bg: '#f0b820', fg: '#a01818', border: '#a01818' });
  bin(k, 1.7, -9.4, '#2a3a6a'); bin(k, -1.7, -9.4, '#2a3a6a');
  k.at(0, 0, -9.8, 0, () => { D.wearWall(k, -7.2, 7.2, 3.4, 1.2, 0.006); D.notices(k, -1.3, 1.6, 1); });
  k.at(7.2, 0, -14, PI / 2, () => { F.wallDoor(k, -1.5, { m: k.c('#6a6a60'), frame: k.c('#555555'), panels: false }); D.plaque(k, 'RESTROOMS', 1.1, 0.25, -1.5, 2.55, { bg: '#1c3c88', fg: '#ffffff' }); D.wearWall(k, -4, 4, 3.4, 1.4); k.box(k.c('#8a8e90', 'metal'), 0.5, 0.7, 0.2, 1.5, 1.2, 0.1); k.wdecal('rust_leak', 1.5, 0.7, { size: [0.6, 1] }); });
  k.at(-7.2, 0, -14, -PI / 2, () => { D.wearWall(k, -4, 4, 3.4, 1.4); F.sign(k, 'LAST GAS\nFOR 60 MILES', 5, 1.8, 0, 2.0, 0.01, { bg: null, fg: '#a02a20', weight: 900, worn: true }); });
  for (const x of [-3, 3]) { k.box(k.c('#9a9a94', 'metal'), 1.6, 1.0, 1.2, x, 4.1, -15, 0.03); k.cyl(k.c('#333333'), 0.4, 0.02, x, 5.1, -15); }
  // air and water station
  k.at(11, 0, 6, -PI / 2, () => { k.box(conc, 1.2, 0.15, 0.8, 0, 0, 0, 0.02); k.box(red, 0.5, 1.3, 0.4, 0, 0.15, 0, 0.03); F.sign(k, 'AIR', 0.44, 0.25, 0, 1.2, 0.205, { bg: '#ffffff', fg: '#c8302a', back: false, px: [128, 72] }); k.pic(D.cell(k, 'gauge', 1), 0.2, 0.2, 0, 0.9, 0.205); k.torus(k.c('#1a1a1a'), 0.25, 0.015, 0.3, 0.8, 0, { rz: PI / 2, seg: 14 }); });
  // picnic table under a shade sail
  k.at(-11, 0, 3, 0.3, () => { const w = k.m('wood_light', '#9a7a58', { wear: 1.6, dirt: 1.4 }); k.box(w, 1.8, 0.05, 0.8, 0, 0.72, 0); for (const s of [-0.65, 0.65]) { k.box(w, 1.8, 0.05, 0.28, 0, 0.42, s); k.box(w, 0.06, 0.05, 1.6, s, 0.37, 0, 0); for (const t of [-1, 1]) k.rod(w, [s, 0, t * 0.6], [s, 0.72, t * 0.2], 0.04, 4); } k.cyl(k.c('#dddddd'), 0.02, 2.3, 0, 0, 0, { seg: 5 }); k.cyl(red, 1.3, 0.4, 0, 2.0, 0, { r2: 0.05, seg: 8 }); F.can(k, 0.4, 0.77, 0.1); F.cup(k, -0.3, 0.77, -0.2); });
  for (let i = 0; i < 4; i++) k.torus(k.c('#1a1a1a', 'matte'), 0.3, 0.11, 12 + (i > 2 ? 0.9 : 0), 0.11 + (i % 3) * 0.21, -16.5, { seg: 14 });
  for (let i = 0; i < 3; i++) D.cone(k, 12.5 + i * 0.8, 3 + i * 1.5);
  k.clutter('litter', [-12, -9, 12, 12], { density: 0.25, avoid: [[-2.5, -7, 4, 6]] });
  for (let i = 0; i < 10; i++) k.decal(r.pick(['crack2', 'patch', 'gum', 'skid', 'tracks']), [r.range(-20, 20), 0.012, r.range(-8, 18)], [0, 1, 0], { size: r.range(1.5, 3), turn: r() * 6, opacity: 0.6 });

  // ---- inside the shop
  D.wearRoom(k, -7, -18, 7, -10, S, 1.1, { y: 0.01, skip: 'n' });
  k.box(k.c('#2a2a2a', 'matte'), 1.8, 0.012, 1.0, 0, 0.012, -10.7, 0);
  k.on('s', -10, 0, () => D.exitSign(k, 0, 2.75));
  // end caps on the aisles
  for (const [j, z] of [-13.5, -15.8].entries()) k.at(-1.5, 0, z, PI / 2, () => {
    k.box(k.c('#c8c8c0'), 0.8, 1.5, 0.04, 0, 0, 0.02, 0);
    for (let s = 0; s < 3; s++) { k.box(k.c('#c8c8c0'), 0.8, 0.03, 0.3, 0, 0.2 + s * 0.42, 0.17, 0); for (let i = 0; i < 4; i++) { const p = (i + s * 3 + j) % 8; k.box(k.c(packs[p][0], 'gloss'), 0.16, 0.26, 0.12, -0.28 + i * 0.185, 0.23 + s * 0.42, 0.2, 0); k.pic(labels[p], 0.16, 0.26, -0.28 + i * 0.185, 0.36 + s * 0.42, 0.262); } }
    F.sign(k, j ? 'SALE' : 'NEW!', 0.7, 0.3, 0, 1.75, 0.05, { bg: '#f0d020', fg: '#c01818', weight: 900, px: [192, 80] });
  });
  // stacked cases of water and soda
  const cases = (x, z, n, col, i) => { for (let l = 0; l < n; l++) for (let q = 0; q < 2; q++) { k.box(k.c(col, 'gloss'), 0.4, 0.26, 0.3, x + (q - 0.5) * 0.42, 0.01 + l * 0.26, z, { ry: (l % 2) * 0.05, b: 0.01 }); k.pic(labels[i], 0.3, 0.2, x + (q - 0.5) * 0.42, 0.14 + l * 0.26, z + 0.155); } };
  cases(-4.6, -11.0, 4, '#6aa8d8', 2); cases(-3.6, -11.0, 3, '#c82a20', 0); cases(5.6, -16.6, 4, '#3a8a3a', 3);
  // chest freezer under the window
  k.at(-5.9, 0, -10.6, PI, () => { k.box(k.c('#e8eef4', 'gloss'), 1.6, 0.85, 0.7, 0, 0, 0, 0.02); k.box(k.glow('#bfe0ff', 1.2), 1.45, 0.01, 0.55, 0, 0.85, 0, 0); F.sign(k, 'ICE CREAM', 1.3, 0.35, 0, 0.45, 0.355, { bg: '#2a7ad0', fg: '#ffffff', back: false, weight: 900, px: [256, 72] }); });
  // counter clutter: roller grill, lotto stand, card reader, jerky jars
  k.at(4.5, 0, -12.5, -PI / 2, () => {
    k.at(1.35, 1.05, -0.05, 0, () => { k.box(k.m('steel'), 0.6, 0.12, 0.4, 0, 0, 0, 0.01); for (let i = 0; i < 6; i++) k.cyl(k.c('#8a3a1a', 'gloss'), 0.018, 0.3, -0.24 + i * 0.095, 0.14, -0.15, { rx: PI / 2, seg: 6 }); k.quad(k.glass(), 0.6, 0.3, 0, 0.12, 0.2, 0, -0.3); });
    k.box(k.c('#222222'), 0.08, 0.05, 0.16, -0.6, 1.05, 0.3, 0.01); k.pic(A.screen('pc'), 0.28, 0.15, -1.2, 1.24, -0.17, 0, { glow: 1, rx: -0.5 });
    for (let i = 0; i < 3; i++) D.jar(k, 0.1 + i * 0.13, 1.05, 0.3, ['#7a2a1a', '#c8a040', '#e05a8a'][i], 1.3);
    k.box(k.c('#2a7a3a'), 0.5, 0.3, 0.2, -0.2, 1.05, -0.25, 0.01); for (let i = 0; i < 5; i++) k.box(k.c(snack[i], 'gloss'), 0.08, 0.14, 0.01, -0.4 + i * 0.1, 1.15, -0.145, 0);
    D.magazine(k, -0.9, 1.05, 0.3, 0.2, 2); F.mug(k, -1.55, 1.05, -0.2, '#c8302a');
    D.plaque(k, 'NO CHECKS · ID REQUIRED', 1.2, 0.16, 0, 0.12, { bg: '#f4f0e0', fg: '#a01818', z: 0.47, back: false });
  });
  k.on('e', 7, -12.5, () => { F.sign(k, 'LOTTO JACKPOT $48 MILLION', 3.2, 0.4, 0, 2.75, 0.03, { bg: '#101010', fg: '#ffb020', lit: 1.5, weight: 900 }); });
  k.on('w', -7, -14.5, () => { k.pic(D.cell(k, 'menu', 1), 0.6, 0.8, -1.6, 1.9, 0.01); k.pic(D.cell(k, 'menu', 0), 0.6, 0.8, 1.6, 1.9, 0.01); for (let i = 0; i < 4; i++) k.cyl(k.c('#f4f4f0'), 0.04, 0.3, -1.05 + (i % 2) * 0.1 + (i > 1 ? 2.0 : 0), 0.92, 0.45, { r2: 0.045, seg: 8 }); D.condiments(k, 0.35, 0.92, 0.5); });
  k.on('n', -18, 0, () => { for (const [x, t, c] of [[-4.2, 'SODA', '#c8302a'], [4.2, 'WATER · JUICE', '#2a8a5a']]) F.sign(k, t, 3, 0.26, x, 2.35, 0.76, { bg: c, fg: '#ffffff', back: false, lit: 1, px: [384, 40] }); for (let i = 0; i < 10; i++) if (i !== 6) k.box(k.m('chrome'), 0.02, 0.5, 0.04, -5.4 + i * 1.2 + 0.48, 1.0, 0.78, 0); F.sign(k, 'THANK YOU · DRIVE SAFE', 5, 0.5, 0, 2.95, 0.02, { bg: '#f0b820', fg: '#1c3c88', weight: 900, back: false }); });
  for (const x of [-4, 0, 4]) D.sheen(k, x, -15.8, 2.5, 2.5, '#cfe8ff', 0.08);
  D.bunting(k, [-6.8, 3.2, -12.2], [6.8, 3.2, -12.2], 0.35, ['#c8302a', '#f0b820', '#2450a0']);
  D.domeCam(k, 6.5, S, -10.5); D.domeCam(k, -6.5, S, -16.8); D.diffuser(k, -1.5, S, -14); D.diffuser(k, 2, S, -14);
  D.wetFloor(k, -6.2, -12.4, 0.6);
  k.on('e', 7, -15.7, () => { D.notices(k, 0, 1.4, 4, { i: 1 }); });

  // price pylon and surroundings
  k.at(20, 0, 20, -0.5, () => {
    k.box(k.m('steel'), 0.6, 9, 0.6); k.box(blue, 4.4, 4.4, 0.6, 0, 8, 0, 0.03);
    const p = A.cell('prices', 256, 256, (c, w, h) => { c.fillStyle = '#1c3c88'; c.fillRect(0, 0, w, h); c.fillStyle = '#f0b820'; c.fillRect(0, 0, w, 80); text(c, 'SUNDOG', w / 2, 42, 48, '#c8302a', { w: 900 }); ['3.89', '3.99', '4.09'].forEach((v, i) => { text(c, ['REG', 'PLUS', 'PREM'][i], 55, 112 + i * 52, 24, '#fff'); text(c, v, 170, 112 + i * 52, 44, '#ff5030'); }); });
    k.pic(p, 4.1, 4.1, 0, 10.2, 0.31); k.pic(p, 4.1, 4.1, 0, 10.2, -0.31, PI);
  });
  parkedCar(k, -16, -6, 0.3, '#8a7a60', 0, 'pickup'); parkedCar(k, -18, 6, 1.2, '#5a6a7a'); parkedCar(k, 14, -12, PI, '#a8a8a0', 0, 'van'); parkedCar(k, -24, 14, PI / 2, '#8a2a20', 0, 'truck');
  k.clutter('garage', [-14, -20, -8, -10], { density: 1.2 });
  k.box(k.m('painted_metal', '#2a5a3a', { wear: 1.6, dirt: 1.6 }), 2.2, 1.4, 1.4, 10, 0, -17, 0.03); // dumpster
  poles(k, -300, 46, 300, 46, 60);
  billboard(k, -70, 60, 0.6 + PI, ad(k, 7), { w: 14, y: 5 });
  for (let i = 0; i < (k.lo ? 80 : 180); i++) { const a = r() * 6.28, d = 34 + r() ** 1.5 * 200, x = Math.sin(a) * d, z = Math.cos(a) * d; if (Math.abs(z - 34) < 10) continue; G.many(k, 'scrub', x, H(x, z) - 0.05, z, r.range(0.8, 2)); if (i % 15 === 0) k.piece('joshua', x, H(x, z), z, a, { bark: k.c('#6e5c48', 'matte'), leaf: k.c('#6a7040', 'leaf') }, 1.2); }
  k.clutter('desert', [-60, -50, 60, 26], { density: 0.5, avoid: [[-31, -25, 31, 30]], y: -0.05 });
  mountains(k, { r: 1000, h: 280, depth: 700, seed: 21, low: '#8a7058', color: '#4a3c40' });
  return { env: { sun: { az: 240, el: 38 }, fog: { density: 0.0004 }, exposure: -0.2, sat: 1.02, contrast: 1.16, haze: 0.0008, skySat: 1.1, probes: [{ pos: [0, 1.6, -14], color: '#f0f4ff', power: 0.8, radius: 8 }] } };
});
