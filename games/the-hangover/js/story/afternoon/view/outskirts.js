// 1.6 km from the strip malls, under the freeway, into the gated estates.
import { Kit, PI, TAU } from './kit.js';
import { KIT, storefront, pylon, house, parked, streetLamp, powerPole, wires, skyline, mountains, tower, facade, SANS } from './parts.js';

export async function build(ctx) {
  const k = new Kit(ctx, 16); await k.load(KIT);
  const r = k.rand, night = ctx.variant !== 'day', Z0 = 200, Z1 = -1900, U0 = -420, U1 = -520;
  k.env({ fog: { density: night ? 0.0012 : 0.001 }, autoLight: false, ...(night ? { ambient: 0.3, haze: 0.005, looks: { vegas_night: { skyGlow: 0.01, skyGlowColor: '#506878', skyK: 0.03, fog: { color: '#0a1014' }, exposure: -0.1, ambient: 0.25, ambientTint: [0.75, 0.92, 1.2], sun: { color: '#a8c8d8', power: 0.4 }, sat: 0.7, contrast: 1.16, tint: [0.9, 1.0, 1.1], shadows: [-0.006, 0.002, 0.01], rim: { color: '#a8d0e0', power: 0.5 }, charFill: 0.1 } } } : {}) });

  // ---- road
  const asphalt = k.m('asphalt'), walk = k.m('sidewalk', { relief: false, tint: night ? '#8a8a8a' : '#ffffff' }), white = k.m('plastic', { color: night ? '#9a9a94' : '#cfcfc8', rough: 0.8 }), yellow = k.m('plastic', { color: '#d0a030', rough: 0.8 });
  k.flat(() => {
    k.floor(k.m('dirt', { color: '#8a7c6c', relief: false }), -1500, -3000, 1500, 1500, -0.05);
    for (let z = Z0 + 200; z > Z1 - 200; z -= 200) k.floor(asphalt, -8, z - 200, 8, z, 0);
    for (const x of [-0.15, 0.15]) k.floor(yellow, x - 0.06, Z1, x + 0.06, Z0, 0.012);
    for (const x of [-7.4, 7.4]) k.floor(white, x - 0.07, Z1, x + 0.07, Z0, 0.012);
    for (let z = Z0; z > Z1; z -= 12) for (const x of [-3.7, 3.7]) k.floor(white, x - 0.07, z - 3.5, x + 0.07, z, 0.012);
  });
  for (let z = Z0; z > Z1; z -= 100) for (const s of [-1, 1]) k.box(walk, s * 10.5, -0.05, z - 50, 5, 0.17, 100, { b: 0 });

  k.chunk = 700;
  const palms = [], cars = [];
  const palmAt = (x, z, s = 1) => palms.push([x, 0, z, r() * TAU, s * r.range(0.9, 1.3)]);
  const carAt = (x, z, ry) => cars.push([x, z, ry]);
  const side = (s, x, z, fn) => k.at(s * x, 0, z, -s * PI / 2, fn); // facing the road

  // ---- lamps
  for (let z = Z0 - 20, i = 0; z > Z1; z -= 40, i++) {
    if (z < U0 + 10 && z > U1 - 10) continue;
    const s = i % 2 ? 1 : -1;
    side(s, 8.8, z, () => streetLamp(k, night, { power: 90, range: 26, color: z < U1 ? '#c8dce8' : '#ffd8b0', angle: z < U1 ? 0.75 : 1.0 }));
  }

  // ---- strip malls
  let seed = 1;
  for (const s of [-1, 1]) for (let z = Z0 - 30; z > U0 + 50; z -= 62) {
    const w = r.range(30, 44), zz = z + (s > 0 ? 0 : -20);
    if (zz < U0 + 45) break;
    k.flat(() => k.floor(asphalt, s > 0 ? 13 : -40, zz - 26, s > 0 ? 40 : -13, zz + 26, 0.01));
    side(s, 34, zz, () => storefront(k, w, r.range(5, 6.5), 12, { seed: seed++, night, cheap: true, every: 3, power: 30 }));
    side(s, 15, zz + 24, () => k.at(0, 0, 0, PI / 2, () => pylon(k, r.range(8, 12), [seed * 3 % 16, (seed * 3 + 7) % 16, (seed + 10) % 16], night)));
    for (let i = 0; i < 6; i++) if (r() < 0.6) carAt(s * 24, zz - 12 + i * 4.5, s * PI / 2);
    for (let i = 0; i < 3; i++) palmAt(s * 14, zz - 20 + i * 16);
    if (!k.min) tower(k, facade(k, seed % 2, night), s * r.range(80, 130), 0, zz, 30, r.range(15, 50), 30);
  }
  for (let z = Z0; z > U0 + 60; z -= 50) { k.at(-13.5, 0, z, 0, () => powerPole(k, 11)); if (z - 50 > U0 + 60) wires(k, [-13.5, z], [-13.5, z - 50], 11, 1, 2); }

  // ---- underpass
  const conc = k.m('concrete', { color: '#a09a90' }), tile = k.m('tile_white', { color: '#a8a498', dirt: 1.5 }), strip = k.glow('#ffd8a0', night ? 4 : 1.5), mid = (U0 + U1) / 2, L = U0 - U1;
  for (const s of [-1, 1]) {
    k.box(conc, s * 14, 0, mid, 2, 6.5, L, { b: 0 }); k.box(tile, s * 12.98, 0, mid, 0.06, 3.2, L, { b: 0 });
    for (const [z, d] of [[U0, 1], [U1, -1]]) k.grid(conc, 1, 1, (u, v) => [s * 13, v * 6.5 * (1 - u), z + d * u * 30], { su: 30, sv: 6, flip: s * d < 0 });
    for (let z = U0 - 8; z > U1; z -= 16) { k.box(strip, s * 12.9, 4.2, z, 0.1, 0.2, 5, { b: 0 }); k.decal('grime', [s * 12.94, 1.2, z], [-s, 0, 0], { size: [3, 2.4], opacity: 0.6 }); }
    k.decal('graffiti', [s * 12.94, 1.8, mid + s * 20], [-s, 0, 0], { size: [5, 2.6] });
  }
  k.box(conc, 0, 6.5, mid, 300, 1.5, L, { b: 0 });
  for (const s of [-1, 1]) k.box(k.m('dirt', { relief: false }), s * 82, 0, mid, 136, 6.5, L, { b: 0 });
  for (let z = U0 - 5; z > U1; z -= 10) k.box(conc, 0, 5.9, z, 26, 0.6, 0.8, { b: 0 });
  if (night) for (let z = U0 - 10; z > U1; z -= 20) k.light([0, 5.5, z], '#ffd0a0', 70, 24);
  for (const z of [U0, U1]) { k.box(conc, 0, 8, z, 300, 1.1, 0.5, { b: 0 }); }
  k.quad(k.text('CANYON GATE RD   NEXT RIGHT', 8, 1.6, { fg: '#fff', bg: '#1a6a3a', border: '#fff', font: SANS }), 4, 8.4, U0 + 0.3, 7, 1.4);
  const bank = k.m('dirt', { color: '#6e6254', relief: false, scale: 4 });
  for (const s of [-1, 1]) k.grid(bank, 1, 1, (u, v) => [s * (13 + u * 140), 8 * v, U0 + 30 - 30 * v], { su: 100, sv: 30, flip: s < 0 });
  for (const s of [-1, 1]) k.grid(bank, 1, 1, (u, v) => [s * (13 + u * 140), 8 * v, U1 - 30 + 30 * v], { su: 100, sv: 30, flip: s > 0 });
  for (let x = -140; x < 140; x += 35) if (Math.abs(x) > 20) { k.cyl('steel', x, 9, U0 - 2, 0.12, 9, { seg: 6 }); k.box(night ? k.glow('#ffb060', 5) : 'steel', x, 18, U0 - 2, 1.2, 0.3, 0.6, { b: 0 }); }

  // ---- estates
  const wallM = k.vc('stucco', '#c8b49a', { relief: false }), cap = k.m('limestone', { color: '#d8ccb8', relief: false });
  const gate = (big) => {
    const w = big ? 9 : 6, h = big ? 4 : 2.6;
    for (const s of [-1, 1]) { k.box(cap, s * w / 2, 0, 0, 1, h + 0.4, 1, { b: 0 }); k.box(cap, s * w / 2, h + 0.4, 0, 1.25, 0.2, 1.25, { b: 0 }); k.ball(night ? k.glow('#ffc880', 4) : cap, s * w / 2, h + 0.9, 0, 0.3, 1, 8); }
    const n = k.lo ? 10 : 24; for (let i = 0; i <= n; i++) { const x = -w / 2 + 0.5 + (w - 1) * i / n; k.box('iron', x, 0.1, 0, 0.04, h - 0.6 + Math.cos(x / w * PI) * 0.6, 0.04, { b: 0 }); }
    for (const y of [0.3, 1.2, h - 0.7]) k.box('iron', 0, y, 0, w - 1, 0.06, 0.06, { b: 0 });
    k.flat(() => k.floor('pavers', -w / 2, -25, w / 2, 4, 0.03));
    if (night) k.light([0, 3.5, 2], '#ffc080', big ? 40 : 16, 14);
  };
  for (const s of [-1, 1]) for (let z = U1 - 40, i = 0; z > Z1 + 60; z -= 50, i++) {
    const c = z - 25, rich = z < -1000 || Math.abs(c + 745) < 30;
    k.flat(() => k.floor(k.m('grass', { relief: false }), s > 0 ? 13 : -70, z - 50, s > 0 ? 70 : -13, z, 0.02));
    side(s, 17, c, () => {
      for (const q of [-1, 1]) { k.box(wallM, q * 14.5, 0, 0, 20, 2.2, 0.4, { b: 0 }); k.box(cap, q * 14.5, 2.2, 0, 20, 0.15, 0.55, { b: 0 }); if (!k.min) k.box(k.m('hedge', { relief: false }), q * 14.5, 0, -1.2, 19, 3, 1.2, { b: 0 }); }
      gate(rich);
    });
    side(s, rich ? 52 : 42, c, () => house(k, rich ? 30 : 18, 14, { seed: seed++, night, h: rich ? 7 : undefined, garage: !rich }));
    for (let j = 0; j < 4; j++) palmAt(s * 14.5, z - 4 - j * 6 - (j > 1 ? 20 : 0), rich ? 1.4 : 1.1);
    if (!k.lo) for (let j = 0; j < 2; j++) k.model('cypress', s * 30, 0, c + (j ? 8 : -8), j, 1.1);
    if (!rich && r() < 0.4) carAt(s * 22, c + 1, s * PI / 2);
  }
  // the Champ's gate at the end of the road
  k.at(0, 0, -1640, 0, () => { k.at(0, 0, 0, 0, () => gate(true), 1.8); for (const s of [-1, 1]) k.box(wallM, s * 60, 0, 0, 104, 4, 1, { b: 0 }); });
  k.at(0, 0, -1720, 0, () => house(k, 60, 20, { seed: 5, night, h: 12 }));

  // ---- repeats
  for (let z = Z0 + 100; z > Z1 - 500; z -= 600) {
    const part = palms.filter(p => p[2] <= z && p[2] > z - 600);
    k.instances('palm_lo', k.lo ? part.filter((_, i) => i % 2) : part, {}, { cast: !night });
  }
  cars.forEach(([x, z, ry], i) => k.at(x, 0, z, ry, () => parked(k, 2, 1.5, 4.6, { seed: i, cheap: true })));
  k.chunk = 0;
  for (let z = -560; z > -800; z -= 9) k.decal(r.pick(['crack', 'oil', 'patch', 'manhole']), [r.range(-7, 7), 0.01, z], [0, 1, 0], { opacity: 0.6 });
  k.clutter('litter', [9, -760, 12.5, -680], { y: 0.12, count: 12 });

  // ---- horizon
  skyline(k, 0, 650, { spread: 900, s: 1.5, n: 20, night });
  k.at(0, 0, -800, PI / 2, () => skyline(k, 300, -900, { spread: 600, s: 1.3, n: 10, night, seed: 4 }));
  mountains(k, k.vc('rock', '#7a6c68', { relief: false, scale: 12, mapping: 'world' }), { r0: 1500, r1: 2300, h: 380, z: -800 });
  return k.done();
}
