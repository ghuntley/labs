import { Kit, PI, label } from './kit.js';
import { KIT, FURN, parked, fenceRun, palm, powerPole, wires, streetLamp, skyline, mountains, ground, SANS } from './parts.js';

export async function build(ctx) {
  const k = new Kit(ctx, 14); await k.load(KIT);
  const r = k.rand;
  k.env({ sky: 'clear', skyK: 0.75, skySat: 1.15, sun: { az: 140, el: 50 }, shadowRange: 45, exposure: -0.2, contrast: 1.14, sat: 0.95 });
  ground(k, k.m('dirt', { color: '#a89c88' }), 2400);
  const tar = k.m('asphalt', { tint: '#c8bcae', bump: 0.6, relief: 0.006 });
  k.flat(() => { k.floor(tar, -8.5, -26, 10.5, 16, 0.012); k.floor(tar, 0.5, -120, 7.5, -26, 0.012); });
  k.flat(() => k.floor('concrete', -8.6, -7.5, -6.8, 4, 0.03));

  const teal = k.m('corrugated', { color: '#3f8a8c', metal: 0.2, wear: 1.5, dirt: 1.5 }), white = k.m('painted_metal', { color: '#d8d4c8', wear: 1.5 }), glass = k.m('lacquer', { color: '#26303a', rough: 0.08 });
  const sign = (s, w, h, o) => k.text(s, w, h, { font: SANS, weight: 900, px: 512, ...o });
  k.dress({
    ...FURN,
    hut(k, w, h, d) {
      k.box(teal, 0, 0, 0, w, h, d, { b: 0 }); k.box(white, 0, h, 0, w + 0.4, 0.2, d + 0.4);
      k.box('corrugated', 0, 2.6, d / 2 + 0.9, w + 0.4, 0.06, 2.2, { rx: 0.12, b: 0 });
      for (const s of [-1, 1]) k.cyl(white, s * (w / 2), 0, d / 2 + 1.9, 0.05, 2.5, { seg: 8 });
      // facing east, local +x points north
      k.box(white, 1.6, 1.0, d / 2 + 0.02, 1.8, 1.2, 0.06); k.quad(glass, 1.6, 1.08, d / 2 + 0.06, 1.64, 1.04); k.box('steel', 1.6, 0.98, d / 2 + 0.2, 1.9, 0.05, 0.4);
      k.quad(sign('CASH ONLY', 0.8, 0.25, { fg: '#c02020', bg: '#fff', px: 128 }), 1.3, 1.8, d / 2 + 0.07, 0.8, 0.25);
      k.box(white, 2.95, 0, d / 2 + 0.02, 0.9, 2.1, 0.06); k.ball('chrome', 3.25, 1, d / 2 + 0.08, 0.04);
      k.box(white, 0, h + 0.2, d / 2 - 0.2, 5.4, 1.1, 0.15); k.quad(sign('CITY IMPOUND', 5, 1, { fg: '#c02818', bg: '#f0e8d0' }), 0, h + 0.25, d / 2 - 0.12, 5.2, 1.0);
      k.box(white, -1.5, h + 0.2, -1, 1, 0.7, 0.8); k.decal('vent', [-1.5, h + 0.55, -0.59], [0, 0, 1], { size: 0.6 });
      k.decal('notice', [0.3, 1.6, d / 2 + 0.01], [0, 0, 1]); k.decal('poster2', [-0.3, 1.7, d / 2 + 0.01], [0, 0, 1]); k.decal('rust_leak', [-3, 1.6, d / 2 + 0.01], [0, 0, 1]);
      k.decal('graffiti', [w / 2 + 0.01, 1.4, 0], [1, 0, 0], { opacity: 0.6 });
    },
    vending(k, w, h, d) {
      k.box(k.m('painted_metal', '#b02020'), 0, 0, 0, w, h, d, { b: 0.02 });
      k.quad(k.sign('vend', 1, 2, (c, W, H) => { c.fillStyle = '#c01818'; c.fillRect(0, 0, W, H); label(c, 'FIZZ', W / 2, H * 0.15, H * 0.14, '#fff', { font: SANS, weight: 900 }); for (let i = 0; i < 6; i++) { c.fillStyle = ['#f80', '#2a2', '#28f', '#fd0', '#a4f', '#fff'][i]; c.fillRect(W * 0.15, H * (0.3 + i * 0.08), W * 0.4, H * 0.06); } c.fillStyle = '#111'; c.fillRect(W * 0.15, H * 0.82, W * 0.7, H * 0.1); }, { glow: 0.6, px: 256 }), 0, 0.1, d / 2 + 0.01, w - 0.1, h - 0.2);
    },
    bin() { k.cyl(k.m('painted_metal', { color: '#3a5a3a', wear: 2, dirt: 2 }), 0, 0, 0, 0.3, 1.0); k.cyl('rubber', 0, 1.0, 0, 0.26, 0.01); k.torus('steel', 0, 1.0, 0, 0.3, 0.02); },
    tires() { for (let i = 0; i < 9; i++) k.torus('rubber', (i % 3 - 1) * 0.45 + (i > 5 ? 0.2 : 0), 0.13 + Math.floor(i / 3) * 0.25, (i % 2) * 0.5 - 0.25, 0.28, 0.13); k.torus('rubber', 1.1, 0.4, 0.3, 0.28, 0.13, { rx: 0.3 }); },
    crates() { for (const [x, y, z, s] of [[-0.5, 0, 0, 0.9], [0.5, 0, 0.1, 0.9], [0, 0.9, 0, 0.7]]) { k.box(k.m('wood_light', { wear: 2, dirt: 2 }), x, y, z, s, s, s); k.box('wood_dark', x, y + s * 0.45, z, s + 0.02, 0.08, s + 0.02, { b: 0 }); } },
    towtruck() {
      const y = k.m('car_paint', { color: '#e8a020', metal: 0.2, wear: 1.5, dirt: 1.5 });
      k.box('iron', 0, 0.5, 0, 1.6, 0.4, 6.2); k.box(y, 0, 0.8, 2.0, 2.3, 1.7, 1.8, { b: 0.1 }); k.box(y, 0, 0.7, 3.2, 2.1, 0.9, 0.9, { b: 0.1 });
      k.box(glass, 0, 1.7, 2.91, 2.0, 0.65, 0.04, { b: 0 }); for (const s of [-1, 1]) k.box(glass, s * 1.16, 1.7, 2.1, 0.03, 0.6, 1.1, { b: 0 });
      k.box('steel', 0, 0.95, -1.1, 2.4, 0.15, 4.2); k.beam(y, [0, 1.1, 0.6], [0, 2.4, -2.6], 0.25); k.rod('iron', [0, 2.4, -2.6], [0, 1.2, -2.8], 0.02);
      k.box(k.glow('#ff9010', 1.5), 0, 2.5, 2, 1.4, 0.15, 0.3); k.box('chrome', 0, 0.6, 3.68, 2.3, 0.25, 0.15);
      for (const z of [2.6, -1.6, -2.6]) for (const s of [-1, 1]) k.cyl('rubber', s * 1.0, 0.35, z, 0.5, 0.35, { rz: PI / 2 });
      for (const s of [-1, 1]) k.quad(sign('TOWING', 1.4, 0.35, { fg: '#111', px: 128 }), s * 1.16, 1.15, 2, 1.4, 0.35, { ry: s * PI / 2 });
    },
    parked(k, w, h, d, o) { parked(k, w, h, d, o); k.decal('oil', [0, 0.01, 1], [0, 1, 0], { opacity: 0.6 }); },
  });

  // perimeter
  const F = { wire: true };
  fenceRun(k, -20, -26, 0, -26, 2.6, F); fenceRun(k, 8, -26, 26, -26, 2.6, F); fenceRun(k, 26, -26, 26, 16, 2.6, F); fenceRun(k, 26, 16, -20, 16, 2.6, F); fenceRun(k, -20, 16, -20, -26, 2.6, F);
  fenceRun(k, 8, -26.3, 15, -26.3, 2.6, F);
  k.quad(sign('NO TRESPASSING', 1.6, 0.5, { fg: '#c02020', bg: '#fff', px: 256, double: true }), 11, 1.3, -25.95, 1.6, 0.5);
  // rows beyond the fence
  const kinds = ['sedan', 'sedan', 'suv', 'pickup'];
  for (let row = 0; row < 4; row++) for (let i = 0; i < (k.lo ? 8 : 16); i++) {
    if (r() < 0.15) continue;
    const x = -40 + i * 3.3; if (x > -2 && x < 10) continue;
    k.at(x, 0, -32 - row * 12, row % 2 ? PI : 0, () => parked(k, 2, 1.5, 4.6, { seed: row * 20 + i, car: r.pick(kinds), cheap: row > 0 }));
  }
  for (let i = 0; i < 12; i++) k.at(32 + (i % 2) * 7, 0, -24 + (i >> 1) * 7, PI / 2, () => parked(k, 2, 1.5, 4.6, { seed: 100 + i, car: r.pick(kinds), cheap: i % 2 }));
  for (let i = 0; i < 8; i++) k.at(-26 - (i % 2) * 6, 0, -20 + (i >> 1) * 8, -PI / 2, () => parked(k, 2, 1.5, 4.6, { seed: 200 + i, car: r.pick(kinds), cheap: i % 2 }));
  for (const [x, z, a] of [[-19, -25, 0.8], [25, -25, -0.8], [25, 15, -2.3], [-19, 15, 2.3]]) k.at(x, 0, z, a, () => streetLamp(k, false, { h: 10 }));
  for (let x = -90; x <= 90; x += 30) { k.at(x, 0, 22, PI / 2, () => powerPole(k, 11)); if (x < 90) wires(k, [x, 22], [x + 30, 22], 11); }
  for (let i = 0; i < 12; i++) palm(k, -60 + i * 11 + r.range(-3, 3), 28 + r.range(0, 10), r.range(1.1, 1.6));
  // warehouses and a billboard
  for (const [x, z, w, h] of [[-70, -20, 30, 9], [75, -40, 40, 12], [-50, 60, 40, 8], [50, 70, 50, 10]]) { k.box('corrugated', x, 0, z, w, h, 24, { b: 0 }); k.box('concrete', x, h, z, w + 0.5, 0.4, 24.5, { b: 0 }); }
  k.at(40, 0, -60, -0.5, () => { for (const s of [-4, 4]) k.cyl('steel', s, 0, 0, 0.3, 8); k.box('steel', 0, 8, 0, 14, 5, 0.4); k.quad(sign('HURT? CALL 555-0199\nWE WIN BIG', 14, 5, { fg: '#ffe040', bg: '#1a3a8a' }), 0, 8.1, 0.22, 13.8, 4.8); });
  skyline(k, 150, -650, { spread: 700, s: 1.3 });
  mountains(k, k.vc('rock', '#8a7a74', { relief: false, scale: 10, mapping: 'world' }), { r0: 1100, r1: 1800, h: 260 });

  k.scatter(['oil', 'crack', 'crack2', 'patch', 'stain'], 26, [-8, -25, 10, 15], { y: 0.015, opacity: 0.6 });
  k.clutter('garage', [-19, -24, -9, 15], { count: 40, avoid: [[-17, 10, 1.5]] });
  k.clutter('litter', [-8, -8, -5, 6], { count: 10, y: 0.03 });
  k.clutter('cone', [[8, 0, -24], [8.5, 0, -22], [0, 0, -24.5], [9, 0, 12]]);
  return k.done();
}
