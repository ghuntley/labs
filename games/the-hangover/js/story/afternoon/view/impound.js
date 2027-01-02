import { Kit, THREE, PI, label, random } from './kit.js';
const TYRE = new THREE.TorusGeometry(0.28, 0.13, 5, 14), tyre = (k, x, y, z, rx = PI / 2) => k.add(TYRE, 'rubber', x, y, z, 0, rx);
import { KIT, FURN, parked, fenceRun, palm, powerPole, wires, streetLamp, skyline, mountains, ground, storefront, pylon, SANS } from './parts.js';

const JUNK = ['#7a3a2a', '#4a5a6a', '#8a8070', '#5a6a50', '#a89878', '#6a6a6a', '#9a6a30', '#c8c0b0'];
const OLD = { wear: 2.5, dirt: 2.5 };
// A battered car: listing on a flat, bonnet up, odd panels.
function wreck(k, o) {
  const r = random((o.seed || 0) * 31 + 7), kind = { pickup: 'pickup', suv: 'suv', van: 'suv' }[o.car] || 'sedan', paint = k.vc('car_paint', r.pick(JUNK), OLD);
  const blocks = r() < 0.35;
  k.at(0, blocks ? 0.12 : -0.04, 0, 0, () => {
    k.model('car_' + kind, 0, 0, 0, 0, 1, { paint, chrome: 'rust', glass: k.m('lacquer', { color: '#4a5058', rough: 0.5 }) });
    const top = kind === 'sedan' ? 0.95 : 1.2;
    if (kind === 'sedan') {
      if (r() < 0.6) { k.box(k.vc('car_paint', r.pick(JUNK), OLD), 0, top + 0.35, 1.35, 1.5, 0.04, 1.2, { rx: -0.8, b: 0 }); k.box('iron', 0, top - 0.08, 1.6, 1.2, 0.12, 0.9, { b: 0 }); }
      k.box(k.vc('car_paint', r.pick(JUNK), OLD), 0.925, 0.4, 0.1, 0.02, 0.5, 1.0, { b: 0 });
      k.box('rust', -0.3, 0.35, 2.32, 1.0, 0.18, 0.12, { rz: 0.15, b: 0 });
    }
    if (r() < 0.4) k.box(k.vc('fabric', '#3a5a8a'), 0, kind === 'sedan' ? 1.44 : 1.86, -0.3, 1.5, 0.05, 1.6, { b: 0 });
  }, 1, blocks ? 0 : r.range(-0.03, 0.03), blocks ? 0 : r.range(0.03, 0.06) * (r() < 0.5 ? 1 : -1));
  if (blocks) for (const x of [-0.7, 0.7]) for (const z of [-1.3, 1.3]) k.box('concrete', x, 0, z, 0.5, 0.3, 0.4, { b: 0 });
}
// Flattened shells piled up.
function stack(k, n, seed) {
  const r = random(seed * 17 + 1);
  for (let i = 0; i < n; i++) k.at(r.range(-0.15, 0.15), i * 0.58, r.range(-0.2, 0.2), r.range(-0.12, 0.12), () => {
    k.model('car_lo', 0, -0.08, 0, 0, [1.05, 0.45, 0.95], { paint: k.vc('car_paint', r.pick(JUNK), OLD) });
    k.box('rust', 0, 0.05, 0, 1.7, 0.25, 4.0, { b: 0 });
  }, 1, r.range(-0.03, 0.03), r.range(-0.04, 0.04));
}

export async function build(ctx) {
  const k = new Kit(ctx, 14); await k.load(KIT);
  const r = k.rand;
  k.env({ sky: 'clouds', skyK: 1.0, skySat: 0.9, sun: { az: 140, el: 44, color: '#fff2e0', power: 4.4, soft: 0.8 }, shadowRange: 45, exposure: -0.05, autoExposure: 0.35, ambient: 0.5, contrast: 1.26, sat: 1.15, tint: [1.03, 1.0, 0.96],
    charFill: 0.06, rim: { power: 0.3 }, shotLight: { preset: 'hard', fill: 0.3 } });
  ground(k, k.m('dirt', { color: '#a89c88' }), 2400);
  const tar = k.m('asphalt', { tint: '#c8bcae', bump: 0.6, relief: 0.006 });
  k.flat(() => { k.floor(tar, -8.5, -26, 26, 16, 0.012); k.floor(tar, 0.5, -120, 7.5, -26, 0.012); });
  k.flat(() => k.floor('concrete', -8.6, -7.5, -6.8, 4, 0.03));

  const teal = k.m('corrugated', { color: '#3f8a8c', metal: 0.2, wear: 1.5, dirt: 1.5 }), white = k.m('painted_metal', { color: '#d8d4c8', wear: 1.5 }), glass = k.m('lacquer', { color: '#26303a', rough: 0.08 });
  const sign = (s, w, h, o) => k.text(s, w, h, { font: SANS, weight: 900, px: 512, ...o });
  const tag = k.vc('paper', '#ff8a20');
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
      // more signs crowded on the roof and walls
      for (const [x, t, fg, bg, sw] of [[-1.6, 'TOWING 24 HRS', '#fff', '#1a4a9a', 3.2], [1.7, 'PAY HERE', '#111', '#f0c020', 2.6]]) { k.box(white, x, h + 1.35, d / 2 - 0.4, sw, 0.8, 0.12); k.quad(sign(t, sw, 0.8, { fg, bg }), x, h + 1.38, d / 2 - 0.33, sw - 0.08, 0.74); for (const s of [-1, 1]) k.box('steel', x + s * sw * 0.4, h + 0.2, d / 2 - 0.5, 0.08, 1.9, 0.08, { b: 0 }); }
      k.quad(sign('RATES\nTOW $180\nDAY $45', 0.9, 1.1, { fg: '#111', bg: '#f4f0e0', px: 256 }), -3.0, 1.3, d / 2 + 0.02, 0.8, 1.0);
      k.quad(sign('OPEN', 0.7, 0.3, { fg: '#ff3020', bg: '#111', px: 128, glow: 1.5 }), 1.9, 1.25, d / 2 + 0.07, 0.6, 0.26);
      k.quad(sign('STORAGE', 3, 0.7, { fg: '#c02818', bg: '#f0e8d0' }), -w / 2 - 0.02, 2.2, 0, 3, 0.7, { ry: -PI / 2 });
      k.box(k.m('painted_metal', { color: '#8a8e90', wear: 1.5 }), -w / 2 - 0.2, 1.0, 1.6, 0.4, 0.6, 0.8); k.box('steel', 1.5, h + 0.2, -1.2, 1.2, 0.6, 1.0); k.cyl('steel', 2.8, h + 0.2, -1.8, 0.03, 2.5, { seg: 5 });
      k.cyl(k.m('painted_metal', '#c02020'), 0.5, 0.9, d / 2 + 0.1, 0.08, 0.45, { seg: 8 });
    },
    vending(k, w, h, d) {
      k.box(k.m('painted_metal', '#b02020'), 0, 0, 0, w, h, d, { b: 0.02 });
      k.quad(k.sign('vend', 1, 2, (c, W, H) => { c.fillStyle = '#c01818'; c.fillRect(0, 0, W, H); label(c, 'FIZZ', W / 2, H * 0.15, H * 0.14, '#fff', { font: SANS, weight: 900 }); for (let i = 0; i < 6; i++) { c.fillStyle = ['#f80', '#2a2', '#28f', '#fd0', '#a4f', '#fff'][i]; c.fillRect(W * 0.15, H * (0.3 + i * 0.08), W * 0.4, H * 0.06); } c.fillStyle = '#111'; c.fillRect(W * 0.15, H * 0.82, W * 0.7, H * 0.1); }, { glow: 0.6, px: 256 }), 0, 0.1, d / 2 + 0.01, w - 0.1, h - 0.2);
    },
    bin() { k.cyl(k.m('painted_metal', { color: '#3a5a3a', wear: 2, dirt: 2 }), 0, 0, 0, 0.3, 1.0); k.cyl('rubber', 0, 1.0, 0, 0.26, 0.01); k.torus('steel', 0, 1.0, 0, 0.3, 0.02); },
    tires() { for (let i = 0; i < 9; i++) tyre(k, (i % 3 - 1) * 0.45 + (i > 5 ? 0.2 : 0), 0.13 + Math.floor(i / 3) * 0.25, (i % 2) * 0.5 - 0.25); tyre(k, 1.1, 0.4, 0.3, 0.3); },
    crates() { for (const [x, y, z, s] of [[-0.5, 0, 0, 0.9], [0.5, 0, 0.1, 0.9], [0, 0.9, 0, 0.7]]) { k.box(k.m('wood_light', { wear: 2, dirt: 2 }), x, y, z, s, s, s); k.box('wood_dark', x, y + s * 0.45, z, s + 0.02, 0.08, s + 0.02, { b: 0 }); } },
    towtruck(k, w, h, d, o) {
      const y = k.m('car_paint', { color: o.color || '#e8a020', metal: 0.2, wear: 1.5, dirt: 1.5 });
      if (o.load) { k.at(0, 1.1, -1.1, 0, () => parked(k, 2, 1.5, 4.6, { seed: o.load, car: 'sedan' }), 0.9); }
      k.box('iron', 0, 0.5, 0, 1.6, 0.4, 6.2); k.box(y, 0, 0.8, 2.0, 2.3, 1.7, 1.8, { b: 0.1 }); k.box(y, 0, 0.7, 3.2, 2.1, 0.9, 0.9, { b: 0.1 });
      k.box(glass, 0, 1.7, 2.91, 2.0, 0.65, 0.04, { b: 0 }); for (const s of [-1, 1]) k.box(glass, s * 1.16, 1.7, 2.1, 0.03, 0.6, 1.1, { b: 0 });
      k.box('steel', 0, 0.95, -1.1, 2.4, 0.15, 4.2); if (!o.load) { k.beam(y, [0, 1.1, 0.6], [0, 2.4, -2.6], 0.25); k.rod('iron', [0, 2.4, -2.6], [0, 1.2, -2.8], 0.02); }
      k.box(k.glow('#ff9010', 1.5), 0, 2.5, 2, 1.4, 0.15, 0.3); k.box('chrome', 0, 0.6, 3.68, 2.3, 0.25, 0.15);
      for (const z of [2.6, -1.6, -2.6]) for (const s of [-1, 1]) k.cyl('rubber', s * 1.0, 0.35, z, 0.5, 0.35, { rz: PI / 2 });
      for (const s of [-1, 1]) k.quad(sign('TOWING', 1.4, 0.35, { fg: '#111', px: 128 }), s * 1.16, 1.15, 2, 1.4, 0.35, { ry: s * PI / 2 });
    },
    parked(k, w, h, d, o) {
      if (o.wreck) wreck(k, o); else parked(k, w, h, d, o);
      if (!o.cheap) k.decal('oil', [0, 0.01, 1], [0, 1, 0], { opacity: 0.6 });
      // a tow tag on the windscreen
      if (!o.cheap && !o.wreck && !k.lo && o.seed % 3 === 0) k.quad(tag, 0.4, 1.08, o.car === 'pickup' ? 1.05 : 0.86, 0.3, 0.22, { rx: -0.9 });
    },
    stack(k, w, h, d, o) { stack(k, o.n, o.seed); },
    drums() { for (const [x, z, c] of [[-0.3, -0.2, '#2a5a8a'], [0.32, -0.15, '#8a2a1a'], [0, 0.35, '#5a6a3a']]) { const m = k.vc('painted_metal', c, { wear: 2, dirt: 2 }); k.cyl(m, x, 0, z, 0.29, 0.9, { seg: 12 }); for (const y of [0.3, 0.6]) k.cyl(m, x, y, z, 0.305, 0.03, { seg: 12 }); } },
    jersey(k, w) { k.ext(k.m('concrete', { dirt: 2, wear: 1.5 }), [[-0.3, 0], [0.3, 0], [0.3, 0.1], [0.12, 0.35], [0.09, 0.85], [-0.09, 0.85], [-0.12, 0.35], [-0.3, 0.1]], w, 0, 0, 0, { ry: PI / 2 }); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.box(k.vc('plastic', '#e8b020'), -w / 2 + 0.3 + i * 0.6, 0.55, s * 0.105, 0.25, 0.2, 0.01, { rz: 0.5, b: 0 }); },
    dumpster(k, w, h, d) { const m = k.vc('painted_metal', '#2f5a3a', { wear: 2, dirt: 2 }); k.box(m, 0, 0.15, 0, w, h - 0.2, d, { b: 0.03 }); k.box('rubber', -w / 4, h - 0.05, 0, w / 2 - 0.02, 0.06, d + 0.05); k.box('rubber', w / 4, h + 0.25, -0.3, w / 2 - 0.02, 0.06, d, { rx: -0.6 }); for (const s of [-1, 1]) k.box(m, s * (w / 2 + 0.06), 0.8, 0, 0.12, 0.2, d * 0.8); for (let i = 0; i < 4; i++) k.ball('rubber', w * 0.1 + i * 0.2, h, (i % 2 - 0.5) * 0.5, 0.3, [1, 0.8, 1], 8); },
    scrap(k, w, h, d) {
      const q = random(Math.round(w * 100));
      k.box('rust', 0, 0, 0, 0.7, 0.6, 0.6, { ry: 0.3 }); k.box('iron', 0, 0.6, 0, 0.5, 0.2, 0.4, { ry: 0.3 });
      for (let i = 0; i < 6; i++) k.box(k.vc('car_paint', q.pick(JUNK), { wear: 2.5, dirt: 2.5 }), q.range(-w / 3, w / 3), 0.05 + i * 0.1, q.range(-d / 4, d / 4), q.range(0.8, 1.5), 0.06, q.range(0.6, 1.1), { ry: q() * 3, rx: q.range(-0.3, 0.3), b: 0 });
      k.box(k.vc('car_paint', '#8a6a4a', { wear: 2.5, dirt: 2.5 }), w / 3, 0.1, 0, 1.2, 1.0, 0.08, { rx: -0.35, ry: 0.4 });
      tyre(k, -w / 3, 0.13, d / 4); k.cyl('steel', w / 4, 0, -d / 3, 0.2, 0.22, { seg: 10 });
    },
    camper(k, w, h, d) {
      const m = k.m('painted_metal', { color: '#d8ccb0', wear: 2, dirt: 2 });
      k.box(m, 0, 0.5, -0.6, w, h - 0.5, d - 1.2, { b: 0.12 }); k.box(m, 0, 0.5, d / 2 - 0.6, w - 0.2, 1.5, 1.3, { b: 0.1 }); k.box(m, 0, 2.0, d / 2 - 0.7, w, h - 2.0, 1.2, { b: 0.12 });
      for (const s of [-1, 1]) { k.box(k.vc('plastic', '#a8642a'), s * (w / 2), 1.1, -0.6, 0.02, 0.25, d - 1.3, { b: 0 }); k.box(k.vc('plastic', '#6a4a2a'), s * (w / 2), 1.4, -0.6, 0.02, 0.1, d - 1.3, { b: 0 }); for (const z of [-2, 0.4]) k.box(glass, s * (w / 2), 1.8, z, 0.03, 0.7, 1.2, { b: 0 }); for (const z of [-1.8, 2.0]) k.cyl('rubber', s * (w / 2 - 0.15), 0.25, z, 0.42, 0.3, { rz: PI / 2, seg: 12 }); }
      k.box(glass, 0, 1.3, d / 2 + 0.06, w - 0.5, 0.6, 0.03, { b: 0 }); k.box(white, 0, h, -1, 0.8, 0.3, 0.8);
    },
  });

  // perimeter
  const F = { wire: true };
  fenceRun(k, -20, -26, 0, -26, 2.6, F); fenceRun(k, 8, -26, 26, -26, 2.6, F); fenceRun(k, 26, -26, 26, 16, 2.6, F); fenceRun(k, 26, 16, -20, 16, 2.6, F); fenceRun(k, -20, 16, -20, -26, 2.6, F);
  fenceRun(k, 8, -26.3, 15, -26.3, 2.6, F);
  k.quad(sign('NO TRESPASSING', 1.6, 0.5, { fg: '#c02020', bg: '#fff', px: 256, double: true }), 11, 1.3, -25.95, 1.6, 0.5);
  k.quad(sign('AUCTION SAT 9AM', 5, 1, { fg: '#fff', bg: '#c02818', px: 512, double: true }), -10, 1.2, -25.95, 5, 1);
  k.quad(sign('BEWARE OF DOG', 1.4, 0.6, { fg: '#111', bg: '#f0c020', px: 256, double: true }), 25.95, 1.4, -6, 1.4, 0.6, { ry: -PI / 2 });
  // gate posts and a raised barrier arm
  for (const x of [-0.2, 8.2]) k.box(k.vc('painted_metal', '#e0b020', { wear: 2, dirt: 2 }), x, 0, -26, 0.3, 3, 0.3);
  k.box(k.vc('painted_metal', '#e0b020', { wear: 2, dirt: 2 }), 8.6, 0, -25.3, 0.4, 1.1, 0.4); k.beam(k.vc('plastic', '#d03020'), [8.6, 1.0, -25.3], [7.6, 5.5, -25.3], 0.1);
  // shade canopies over the far row
  const shade = k.m('corrugated', { color: '#8a8c88', wear: 1.5, dirt: 1.5 });
  for (const z of [-17, -3, 9]) { for (const dz of [-5, 0, 5]) k.cyl('steel', 25.4, 0, z + dz, 0.08, 3.2, { seg: 6 }); k.box(shade, 23, 3.2, z, 5.6, 0.08, 11.5, { rz: 0.08, b: 0 }); }

  // rows packed in beyond the fence
  const kinds = ['sedan', 'sedan', 'suv', 'pickup'];
  const rows = k.min ? 3 : k.lo ? 5 : 8, per = k.min ? 14 : k.lo ? 22 : 34;
  let n = 300;
  for (let row = 0; row < rows; row++) for (let i = 0; i < per; i++) {
    const x = 4 + (i - per / 2) * 2.75 + r.range(-0.15, 0.15); if ((x > -1.5 && x < 9.5) || r() < 0.08) continue;
    const z = -30.5 - Math.floor(row / 2) * 15 - (row % 2) * 5.2;
    k.at(x, 0, z, (row % 2 ? PI : 0) + r.range(-0.06, 0.06), () => (row === 0 && i % 5 === 2 ? wreck(k, { seed: n++, car: 'sedan' }) : parked(k, 2, 1.5, 4.6, { seed: n++, car: r.pick(kinds), cheap: row > 0 || k.lo || Math.abs(x - 4) > 30 })));
  }
  for (const s of [-1, 1]) for (let row = 0; row < (k.lo ? 2 : 4); row++) for (let i = 0; i < (k.lo ? 10 : 16); i++) {
    if (r() < 0.1) continue;
    const x = (s > 0 ? 30 : -24) + s * (Math.floor(row / 2) * 15 + (row % 2) * 5.2), z = -26 + i * 2.8;
    k.at(x, 0, z, s * (row % 2 ? 1 : -1) * PI / 2, () => parked(k, 2, 1.5, 4.6, { seed: n++, car: r.pick(kinds), cheap: row > 0 || k.lo || i % 3 !== 0 }));
  }
  // stacks of crushed cars and a crane
  for (let i = 0; i < (k.lo ? 5 : 12); i++) { const x = -60 + (i % 6) * 6 + (i > 5 ? 90 : 0); k.at(x, 0, -34 - (i % 3) * 7 - (k.lo ? 40 : 62), r.range(-0.3, 0.3), () => stack(k, r.int(3, 6), i)); }
  k.at(-48, 0, -70, 0.6, () => {
    const y = k.vc('painted_metal', '#d89a20', { wear: 2, dirt: 2 });
    for (const s of [-1.3, 1.3]) k.box('iron', s, 0, 0, 0.8, 0.9, 5); k.box(y, 0, 0.9, -0.5, 3, 2.2, 4); k.box(glass, 0.9, 2, 1.52, 1, 0.9, 0.05, { b: 0 });
    k.beam(y, [0, 2.5, 1], [0, 16, 10], 0.9); k.rod('iron', [0, 16, 10], [0, 8, 10], 0.05); k.cyl('iron', 0, 7.6, 10, 1, 0.4, { seg: 12 });
  });
  for (const [x, z, a] of [[-19, -25, 0.8], [25, -25, -0.8], [25, 15, -2.3], [-19, 15, 2.3]]) k.at(x, 0, z, a, () => streetLamp(k, false, { h: 10 }));
  for (let x = -120; x <= 120; x += 30) { k.at(x, 0, 22, PI / 2, () => powerPole(k, 11)); if (x < 120) wires(k, [x, 22], [x + 30, 22], 11); }
  for (let x = -120; x <= 120; x += 40) { k.at(x, 0, -100, 0, () => powerPole(k, 12)); if (x < 120) wires(k, [x, -100], [x + 40, -100], 12); }
  k.flat(() => k.floor('asphalt_worn', -300, 24, 300, 34, 0.02));
  for (let i = 0; i < 14; i++) palm(k, -70 + i * 11 + r.range(-3, 3), 38 + r.range(0, 6), r.range(1.1, 1.6));
  // shops across the road, warehouses and billboards
  for (let i = 0; i < 6; i++) k.at(-75 + i * 30, 0, 52, PI, () => storefront(k, 24, 5 + (i % 2), 12, { seed: i + 3, cheap: true }));
  for (let i = 0; i < 4; i++) k.at(-50 + i * 36, 0, 40, PI, () => pylon(k, 9, [i * 3, i * 3 + 1, 8], false));
  for (const [x, z, w, h, c] of [[-80, -20, 30, 9, '#a8a090'], [85, -40, 40, 12, '#b0a898'], [-70, -110, 50, 10, '#9a8a78'], [70, -130, 60, 11, '#b8b0a0'], [0, -170, 70, 9, '#a09888'], [-90, 10, 24, 7, '#c0b098'], [80, 5, 26, 8, '#a8b0b0']]) {
    k.box(k.vc('corrugated', c, { relief: false }), x, 0, z, w, h, 24, { b: 0 }); k.box('concrete', x, h, z, w + 0.5, 0.4, 24.5, { b: 0 });
    for (let i = -1; i <= 1; i++) k.box(k.vc('painted_metal', '#5a6068', { wear: 2, dirt: 2 }), x + i * w / 3.5, 0, z + 12.05, 5, 5, 0.2, { b: 0 });
  }
  for (const [x, z, R] of [[-110, -60, 10], [-125, -85, 10], [120, -90, 12]]) { k.cyl(k.vc('painted_metal', '#c8c4b8', { wear: 2, dirt: 2 }), x, 0, z, R, 12, { seg: 20 }); k.cyl(k.vc('painted_metal', '#c8c4b8', { wear: 2, dirt: 2 }), x, 12, z, R, 2, { rt: 2, seg: 20 }); }
  const board = (x, z, a, t, fg, bg) => k.at(x, 0, z, a, () => { for (const s of [-4, 4]) k.cyl('steel', s, 0, 0, 0.3, 10, { seg: 8 }); k.box('steel', 0, 10, 0, 14, 5, 0.4); k.quad(sign(t, 14, 5, { fg, bg }), 0, 10.1, 0.22, 13.8, 4.8); k.box('steel', 0, 9.8, 0.6, 14, 0.1, 1, { b: 0 }); });
  board(40, -60, -0.5, 'HURT? CALL 555-0199\nWE WIN BIG', '#ffe040', '#1a3a8a');
  board(-45, -75, 0.4, 'BAIL BONDS 24/7\nNO JUDGEMENT', '#c01818', '#f4f0e0');
  board(70, 10, -1.4, 'WE BUY JUNK CARS\nCASH TODAY', '#fff', '#c85a10');
  skyline(k, 120, -800, { spread: 900, s: 1.1, n: 22 });
  k.at(0, 0, 0, -PI / 2, () => skyline(k, 100, -800, { spread: 500, s: 1.0, n: 8, seed: 5 }));
  mountains(k, k.vc('rock', '#8a7a74', { relief: false, scale: 10, mapping: 'world' }), { r0: 1100, r1: 1800, h: 260 });

  // worn bays and a busy floor
  for (let i = 0; i <= 13; i++) k.strip('line', [10.6, -23.9 + i * 2.85], [15.4, -23.9 + i * 2.85], 0.12, { y: 0.016, opacity: 0.5 });
  for (let i = 0; i <= 5; i++) k.strip('line', [-5.95 + i * 2.9, 10.6], [-5.95 + i * 2.9, 15.5], 0.12, { y: 0.016, opacity: 0.5 });
  k.decal('arrow', [4, 0.016, -18], [0, 1, 0], { size: [1.6, 3], turn: PI, opacity: 0.6 });
  for (const s of [-0.8, 0.8]) k.strip('tracks', [4 + s, -26], [2.5 + s, -4], 0.5, { y: 0.016, opacity: 0.5 });
  k.strip('skid', [6, -14], [8, -6], 0.3, { y: 0.016, opacity: 0.5 });
  k.scatter(['oil', 'crack', 'crack2', 'patch', 'stain', 'pothole', 'dirt', 'sand_drift'], 60, [-8, -25, 10, 15], { y: 0.016, opacity: 0.6, max: 2.4 });
  k.scatter(['glass_bits', 'litter', 'oil'], 16, [-8, -24, 11, 14], { y: 0.016, opacity: 0.8 });
  k.decal('manhole', [-1, 0.016, -6], [0, 1, 0], { size: 1 }); k.decal('drain', [6, 0.016, 5], [0, 1, 0], { size: 1 });
  k.clutter('garage', [-19, -25, -1, 15], { count: 50, exclude: ['tyre'], avoid: [[-17, 10, 1.5], [-8.5, -8, -1, 8], [-8, -14, -1, -8]] });
  k.clutter('garage', [8, -25, 25, 15], { count: 40, exclude: ['tyre'], avoid: [[19, -1.5, 1.5]] });
  k.clutter('litter', [-8, -8, -5, 6], { count: 10, y: 0.03, only: ['butts', 'can', 'rag'] });
  k.clutter('litter', [-5, -20, 9, 12], { count: 24, y: 0.015, only: ['butts', 'can', 'rag', 'bricks', 'hubcap'] });
  k.clutter('weeds', [-20, 14.5, 26, 16], { count: 20 });
  return k.done();
}
