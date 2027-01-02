import { Kit, PI, TAU, label } from '../../afternoon/view/kit.js';
import { KIT, storefront, pylon, parked, streetLamp, palm, skyline, tower, facade, powerPole, wires, SANS } from '../../afternoon/view/parts.js';

export async function build(ctx) {
  const k = new Kit(ctx, 18); await k.load(KIT);
  const r = k.rand;
  k.env({ wet: 0.3, ambient: 0.26, ambientTint: [0.75, 0.92, 1.12], haze: 0.005, autoLight: false, fog: { color: '#0a1012', density: 0.0015 }, skyGlow: 0.01, skyGlowColor: '#4a6470', skyK: 0.025, skyTint: [0.6, 0.85, 1.0], exposure: -0.05,
    sun: { color: '#a0c0c8', power: 0.3 }, sat: 0.78, contrast: 1.2, tint: [0.92, 1.0, 1.06], shadows: [-0.008, 0.004, 0.01], highlights: [0.006, 0.006, 0], rim: { color: '#a0d0d8', power: 0.5 }, charFill: 0.1,
    shotLight: { preset: 'lowkey', from: [-2, 7.5, 10], fill: 0.18 },
    probes: [{ pos: [4, 2, 5], color: '#80a0a8', power: 0.15, radius: 10 }] });
  const white = k.m('plastic', { color: '#8a8a84', rough: 0.8 }), yellow = k.m('plastic', { color: '#d0a030', rough: 0.7 }), walk = k.m('sidewalk');
  k.flat(() => {
    k.floor('asphalt', -400, -400, 400, 400, 0);
    for (let q = 0; q < 4; q++) k.at(0, 0, 0, q * PI / 2, () => {
      for (const x of [-0.15, 0.15]) k.floor(yellow, x - 0.06, 14, x + 0.06, 300, 0.012);
      for (let z = 16; z < 200; z += 12) for (const x of [-4, 4]) k.floor(white, x - 0.07, z, x + 0.07, z + 3.5, 0.012);
      for (let x = -7; x <= 7; x += 1.4) k.floor(white, x - 0.35, 9.5, x + 0.35, 12.5, 0.012);
      k.floor(white, -8, 13.2, 0, 13.6, 0.012);
    });
  });
  for (let q = 0; q < 4; q++) k.at(0, 0, 0, q * PI / 2, () => { k.box(walk, 10, 0, 150, 4, 0.14, 284, { b: 0 }); k.box(walk, 152, 0, 10, 280, 0.14, 4, { b: 0 }); });

  const heads = [];
  const signal = () => {
    const m = k.m('painted_metal', '#3a3e42'), y = k.m('painted_metal', '#c8a020');
    k.cyl(m, 0, 0, 0, 0.16, 7, { rt: 0.12, seg: 10 }); k.rod(m, [0, 6.3, 0], [-9, 6.6, 0], 0.09, 8);
    for (const x of [-4, -8]) {
      k.box(y, x, 5.2, 0, 0.4, 1.1, 0.3); k.box('rubber', x, 5.1, -0.16, 0.65, 1.3, 0.03, { b: 0 });
      k.ball(k.glow('#ff2010', 8), x, 6.1, 0.16, 0.12, [1, 1, 0.4], 10);
      for (const h of [5.75, 5.4]) k.ball('lacquer', x, h, 0.16, 0.12, [1, 1, 0.4], 8);
      heads.push(k.world(x, 6, 1));
    }
    k.quad(k.text('FLAMINGO RIDGE RD', 2.4, 0.4, { fg: '#fff', bg: '#1a6a3a', font: SANS, px: 256, double: true }), -6, 6.6, 0.1, 2.4, 0.4);
  };
  k.dress({
    mall(k, w, h, d, o) { storefront(k, w, h, d, { seed: o.seed || 1, night: true, shops: o.seed ? [10, 12, 13, 6] : [0, 11, 1, 15], every: 2, power: 18 }); },
    signal,
    pylon() { pylon(k, 10, [0, 11, 1], true); },
    hydrant() { const m = k.m('painted_metal', '#c8a020'); k.cyl(m, 0, 0.1, 0, 0.14, 0.6); k.ball(m, 0, 0.7, 0, 0.15); k.cyl(m, 0, 0.38, 0, 0.07, 0.45, { rz: PI / 2 }); },
    parked(k, w, h, d, o) { parked(k, w, h, d, o); },
    newsbox() { for (let i = 0; i < 2; i++) { k.box(k.vc('painted_metal', i ? '#b02020' : '#2050a0'), -0.3 + i * 0.6, 0.1, 0, 0.5, 1, 0.5); k.quad('paper', -0.3 + i * 0.6, 0.7, 0.26, 0.36, 0.28); } },
  });
  // south-east corner: a motel with a big neon sign
  k.at(34, 0, 30, PI, () => storefront(k, 30, 6, 12, { seed: 7, night: true, shops: [10, 2, 14, 4], power: 18 }));
  k.at(16, 0, 17, -2.4, () => {
    for (const s of [-1.5, 1.5]) k.cyl('steel', s, 0, 0, 0.18, 12, { seg: 8 });
    const big = k.sign('motel', 3, 4, (c, W, H) => {
      c.fillStyle = '#0a0610'; c.fillRect(0, 0, W, H); c.strokeStyle = '#ffb030'; c.lineWidth = 8; c.strokeRect(10, 10, W - 20, H - 20);
      for (let i = 0; i < 40; i++) { const t = i / 40 * 4, e = t | 0, f = t - e, x = [f, 1, 1 - f, 0][e], y = [0, f, 1, 1 - f][e]; c.fillStyle = '#ffe0a0'; c.beginPath(); c.arc(24 + x * (W - 48), 24 + y * (H - 48), 5, 0, 7); c.fill(); }
      label(c, 'STARLITE', W / 2, H * 0.2, H * 0.13, '#ffb040', { font: SANS, weight: 900, glow: '#ff9020', max: W * 0.8 });
      label(c, 'MOTEL', W / 2, H * 0.42, H * 0.2, '#40d0ff', { font: SANS, weight: 900, glow: '#40d0ff', max: W * 0.8 });
      label(c, 'VACANCY', W / 2, H * 0.64, H * 0.11, '#ff3030', { font: SANS, glow: '#ff3030' }); label(c, '$29 · POOL · TV', W / 2, H * 0.82, H * 0.08, '#ffe060', { font: SANS, max: W * 0.8 });
    }, { glow: 3.5 });
    k.box('rubber', 0, 6, 0, 4.6, 6.1, 0.6); for (const f of [1, -1]) k.quad(big, 0, 6.05, f * 0.32, 4.5, 6, { ry: f > 0 ? 0 : PI });
    k.light([0, 8, 3], '#ffb070', 30, 18);
  });
  // streets running off into the dark
  for (let q = 0; q < 4; q++) k.at(0, 0, 0, q * PI / 2, () => {
    for (let z = 40; z < 260; z += 45) for (const s of [-1, 1]) k.at(s * 9, 0, z + (s > 0 ? 20 : 0), -s * PI / 2, () => streetLamp(k, true, { power: z < 100 ? 70 : 0, color: '#ffd8b0' }));
    for (let z = 70; z < 260; z += 50) for (const s of [-1, 1]) {
      k.at(s * 30, 0, z, -s * PI / 2, () => storefront(k, 34, 5.5, 12, { seed: q * 10 + z, night: true, cheap: true, lights: false }));
      if (!k.lo) k.at(s * 14, 0, z + 22, 0, () => pylon(k, r.range(8, 13), [r.int(0, 15), r.int(0, 15)], true, { light: false }));
      if (z < 100) palm(k, s * 13, z - 20, 1.2); else k.model('palm_lo', s * 13, 0, z - 20, z, 1.3);
    }
  });
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.4, d = r.range(180, 260); tower(k, facade(k, i % 2, true, { key: 'dim', glow: 0.8, lit: 0.05 }), Math.cos(a) * d, 0, Math.sin(a) * d, 30, r.range(15, 40), 30, a); }
  skyline(k, 0, -800, { spread: 800, s: 1.3, night: true, n: 16 });
  k.at(0, 0, 0, -PI / 2, () => skyline(k, 0, -900, { spread: 600, s: 1.2, night: true, n: 10, seed: 3 }));
  for (let x = -120; x < 120; x += 40) { k.at(x + 20, 0, 12.5, PI / 2, () => powerPole(k, 11)); wires(k, [x + 20, 12.5], [x + 60, 12.5], 11, 1, 2); }

  // light for the standoff
  k.at(-9, 0, 14, PI / 2, () => streetLamp(k, true, { power: 0, color: '#ffe0b8' }));
  k.light([-2, 7.5, 10], '#ffe8d0', 150, 26, { at: [4, 0, 5], angle: 0.75, pen: 0.9, shadow: true, priority: 3 });
  k.light([12, 6, 1], '#98c0d8', 80, 22, { at: [4, 1, 5.5], angle: 0.5, pen: 0.9, priority: 2, glow: 0.2 });
  k.light([6, 5, -8], '#ffd8b0', 40, 16, { at: [3, 0, -1], angle: 0.7 });
  for (const p of heads.slice(0, 2)) k.light(p, '#ff3020', 4, 8);
  k.scatter(['oil', 'crack', 'patch', 'manhole'], 16, [-20, -20, 20, 20], { opacity: 0.7 });
  k.strip('skid', [2.8, 14], [2.8, 3], 0.35, { opacity: 0.7 }); k.strip('skid', [4.2, 14], [4.2, 3], 0.35, { opacity: 0.7 }); k.strip('skid', [22, 1], [8, 1.2], 0.4, { opacity: 0.7 });
  k.clutter('street', [12, -19, 40, -12], { count: 20 }); k.clutter('street', [-40, -19, -12, -12], { count: 14 });
  return k.done();
}
