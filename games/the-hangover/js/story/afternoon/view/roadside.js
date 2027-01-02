import { Kit, PI, TAU } from './kit.js';
import { KIT, rock, powerPole, wires, skyline, mountains, ground, terrain, noise2, band, fenceRun, parked, SANS } from './parts.js';

export async function build(ctx) {
  const k = new Kit(ctx, 15); await k.load(KIT);
  const r = k.rand, nz = noise2(6);
  k.env({ sky: 'clouds', skyK: 0.95, skySat: 1.0, skyTint: [0.92, 1.0, 1.06], sun: { az: 235, el: 42, color: '#fff6ea', power: 4.6, soft: 0.7 }, shadowRange: 45, fog: { density: 0.0004 }, ground: '#a8a498',
    exposure: -0.1, autoExposure: 0.3, contrast: 1.24, sat: 1.08, glare: 0.05, ambient: 0.42, ambientTint: [0.94, 1.0, 1.06], tint: [0.92, 1.02, 1.05], highlights: [-0.004, 0.014, 0.01], shadows: [-0.006, 0.004, 0.008],
    charFill: 0.06, rim: { power: 0.3 }, shotLight: { preset: 'hard', fill: 0.3 } });
  ground(k, k.m('gravel', { color: '#a8a294' }), 2600);
  const far = (x, z) => { const d = Math.max(Math.abs(x) - 60, Math.abs(z) - 90, 0); return Math.min(1, d / 80) * nz(x / 50, z / 50, 3) * 8 - 0.1; };
  k.flat(() => { terrain(k, k.m('dirt', { color: '#b4b0a4', relief: false }), 60, -400, 400, 400, 30, far, 60); terrain(k, k.m('dirt', { color: '#b4b0a4', relief: false }), -400, -400, -60, 400, 30, far, 60); });
  // road and pull-off
  k.flat(() => k.floor('asphalt_worn', -14, -1200, -6, 1200, 0.015));
  const paint = k.m('plastic', { color: '#d8b040', rough: 0.8 }), line = k.m('plastic', { color: '#d8d8d0', rough: 0.8 });
  k.flat(() => { for (const x of [-10.15, -9.85]) k.floor(paint, x - 0.06, -600, x + 0.06, 600, 0.025); for (const x of [-13.6, -6.4]) k.floor(line, x - 0.07, -600, x + 0.07, 600, 0.025); });
  band(k, [[-6, 30], [-3, 14], [0, 2], [-1, -12], [-6, -28]], 12, '#a09c90', { opacity: 0.4 });
  for (const s of [-0.8, 0.8]) { k.strip('skid', [-6 + s, 14], [s, 1], 0.35, { opacity: 0.5, y: 0.03 }); }
  k.scatter(['crack', 'patch', 'oil'], 12, [-13.5, -40, -6.5, 40], { y: 0.02, opacity: 0.6 });

  k.dress({
    pole() { powerPole(k, 10); },
    boulder(k, w, h, d) { k.model('rock1', 0, 0, 0, 0, [w / 2, h / 1.2, d / 1.7]); },
    signpost() { k.cyl('steel', 0, 0, 0, 0.04, 2.6, { seg: 6 }); k.box('steel', 0, 1.8, 0.05, 0.7, 0.9, 0.03); k.quad(k.text('SPEED\nLIMIT\n55', 0.7, 0.9, { fg: '#111', bg: '#eee', border: '#111', font: SANS, px: 256 }), 0, 1.8, 0.07, 0.7, 0.9); },
  });
  for (let z = -374; z <= 382; z += 36) { if (z !== -14 && z !== 22) k.at(16, 0, z, 0, () => powerPole(k, 10)); wires(k, [16, z], [16, z + 36], 10); }

  // storage tanks and sheds in the middle distance
  const tank = k.m('painted_metal', { color: '#c8c4b8', wear: 1.5, dirt: 1.5, seams: [3, 2.5] });
  for (const [x, z, R, h] of [[90, -70, 14, 12], [125, -50, 14, 12], [100, -110, 10, 10]]) { k.cyl(tank, x, 0, z, R, h, { seg: 32 }); k.cyl(tank, x, h, z, R, 2, { rt: 2, seg: 32 }); k.beam('steel', [x - R - 0.3, 0, z - 6], [x - R - 0.3, h, z + 6], 0.8, 0.1); }
  fenceRun(k, 60, -130, 60, -30, 2.4);
  k.box('corrugated', -70, 0, -60, 30, 7, 18, { b: 0 }); k.box(k.m('stucco', '#c8b8a0'), -60, 0, 50, 20, 5, 12, { b: 0 }); k.box('corrugated', 70, 0, 60, 24, 6, 14, { b: 0 });
  for (let i = 0; i < 4; i++) k.at(-52 + i * 3.5, 0, -46, 0, () => parked(k, 2, 1.5, 4.6, { seed: i, car: 'pickup' }));
  // the Strip on the horizon, north and east
  skyline(k, -20, -820, { spread: 1000, s: 0.85, n: 24 });
  k.at(0, 0, 0, -PI / 2, () => skyline(k, -120, -850, { spread: 800, s: 0.8, n: 14, seed: 12 }));
  mountains(k, k.vc('rock', '#857468', { relief: false, scale: 10, mapping: 'world' }), { r0: 1000, r1: 1800, h: 150, seed: 11 });

  const avoid = [[-16, -200, 12, 200], [8, -30, 28, 0], [13.5, 9.5, 1.5]];
  k.clutter('desert', [-50, -70, 60, 70], { count: 260, avoid });
  k.clutter('desert', [-5, -20, 14, 20], { count: 50, only: ['pebbles', 'stick', 'tuft'], decals: false });
  for (let i = 0; i < 14; i++) { const a = r() * TAU, d = r.range(28, 70), x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x + 10) > 8) { if (i % 3) rock(k, x, z, r.range(0.4, 1.2)); else k.model('yucca', x, 0, z, a, r.range(1, 1.6)); } }
  return k.done();
}
