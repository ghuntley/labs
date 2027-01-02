import { stage, loadGlb, mergeGlb } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Pt from '../view/paint.js';
import * as Nt from '../view/nature.js';
import { HOUSE, WATER, POOL, SLIDE_PTS, nearSlide, shoreD, height } from './swamp.js';
const PI = Math.PI, sm = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

export const build = stage(async S => {
  const G = S.G, R = S.rand, night = S.is('night'), dream = S.is('dream');
  const sand = Nt.rgb('#c8b088'), sand2 = Nt.rgb('#b09a70'), grass = Nt.rgb('#5a7a30'), grass2 = Nt.rgb('#46682a'), mud = Nt.rgb('#8a6444'), bank = Nt.rgb('#5a4a34');
  const col = (x, z, y) => {
    const d = shoreD(x, z), n = Nt.noise2(x * 0.2, z * 0.2), yard = Math.hypot(x / 15, (z - 6) / 20) + n * 0.12;
    let c = Nt.mixc(Nt.mixc(grass, grass2, 0.5 + Nt.noise2(x * 0.07, z * 0.07)), Nt.mixc(sand, sand2, 0.5 + n), sm((1.05 - yard) * 4));
    if (d > -4 && y < 1) c = Nt.mixc(c, bank, sm((d + 4) / 3));
    if (x > 5) { const [sd] = nearSlide(x, z), pd = Math.hypot(x - POOL[0], z - POOL[2]); c = Nt.mixc(c, mud, Math.max(sm((6.5 - sd) / 1.5), sm((8 - pd) / 1.5))); }
    return c;
  };
  Nt.ground(S, [-70, -120, 140, 80], height, col, { res: 170, mat: 'dirt' });
  S.water({ kind: 'swamp', y: WATER, pos: [-10, WATER, 0], size: [150, 170], ground: height });

  // the house
  await S.glb('stumphouse', ...HOUSE, 0);
  const [hx, , hz] = HOUSE;
  for (let i = 0; i < 30; i++) { const a = i / 30 * PI * 2, r = 5.0 + R() * 0.8, front = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.5; Nt.canopy(S, G, [hx + Math.sin(a) * r, front ? 5.4 : 3.8 + R() * 2, hz + Math.cos(a) * r], 1.3, 0.8, 1.3, R.pick(['#5a7a2e', '#6a8a34', '#4e6e2c']), { n: 8, core: false, size: 0.8 }); }
  for (let i = 0; i < 26; i++) { const a = R.range(0.5, 5.8), r = 5.6; Nt.moss(S, G, hx + Math.sin(a) * r, 3.8, hz + Math.cos(a) * r, 1.2, R.range(1, 2.2), '#7a8a4a', a); }
  for (let i = 0; i < 14; i++) { const a = R.range(0.8, 5.5), r = R.range(8, 11); Nt.bush(S, G, hx + Math.sin(a) * r, 0, hz + Math.cos(a) * r, R.range(1, 1.8), '#4a6a2e'); }
  for (const [a, y] of [[1.05, 1.9], [-1.1, 2.0]]) { const x = hx + Math.sin(a) * 4.6, z = hz + Math.cos(a) * 4.6; S.glow([x, y, z], night ? 4 : 2, '#ff9a40', night ? 0.6 : 0.2); if (night) S.light([x + Math.sin(a), y, z + Math.cos(a)], '#ff9a40', 25, 12, { flicker: 'fire' }); }
  if (night) { S.light([0, 2.2, hz + 7.5], '#ff9a40', 22, 12, { flicker: 'fire' }); G.box('E#ff9a40', 0, 0, hz + 5.7, 2.6, 0.06, 0.05, { b: 0 }); }
  // porch clutter
  A.barrel(G, -2.9, 0, hz + 6.6, 1); A.barrel(G, 3.0, 0, hz + 6.4, 0.9); Nt.mushrooms(G, 3.6, 0, hz + 7.3, 2, 'k#c8a070');
  G.at(2.6, 0, hz + 7.6, -0.3, () => { G.lathe('g#a85a38', 0, 0, 0, [[0.2, 0], [0.3, 0.4], [0.33, 0.45], [0, 0.45]], { seg: 10 }); }); Nt.flowers(G, 2.6, 0.42, hz + 7.6, 0.2, ['#f0c040', '#e8e0f0'], 6);

  await S.glb('outhouse', 12, 0, -8, -0.4);
  // log bench and a washing line
  G.rod('b#6a5040', [-12.2, 0.45, -3], [-9.8, 0.45, -3], 0.45, { seg: 10 }); G.cyl('b#6a5040', -13.2, 0, -1.5, 0.45, 0.6, { seg: 10 });
  for (const x of [-13, -8]) G.rod('w#5a4030', [x, 0, 4], [x, 2.6, 4], 0.07);
  G.tube('c#b8a080', [[-13, 2.5, 4], [-10.5, 2.2, 4], [-8, 2.5, 4]], 0.015, { seg: 3 });
  if (!dream) for (let i = 0; i < 7; i++) { const x = -12.4 + i * 0.65, y = 2.2 + Math.abs(x + 10.5) * 0.12; G.extrude(i % 3 ? 'c#f0ece0' : 'c#c8b890', [[-0.25, 0], [0.25, 0], [0.05, -0.4], [-0.05, -0.4]], 0.02, x, y, 4); }
  // beware sign
  G.at(-9, 0, 19, 0.3, () => { G.box('w#5a4030', 0, 0, -0.06, 0.15, 2.4, 0.15); G.box('w#6a4a30', 0, 1.4, 0, 1.8, 1, 0.06, { rz: 0.05 }); S.pic(0, 1.45, 0.04, 1.7, 0.9, Pt.sign(dream ? 'KEEP OUT' : 'WELCOME-ish', { bg: '#7a5a3a', fg: '#f0e0c0', wood: true }), { px: 256 }); });
  // onion patch
  for (let i = 0; i < 18; i++) { const x = 8 + (i % 6) * 0.6, z = -2 + Math.floor(i / 6) * 0.7; G.onion('k#d8c090', x, -0.05, z, 0.13, 0.22, { seg: 7 }); for (let k = 0; k < 3; k++) G.rod('f#5a8a30', [x, 0.12, z], [x + Math.sin(k * 2) * 0.12, 0.6, z + Math.cos(k * 2) * 0.12], 0.02, { r2: 0.005, seg: 3 }); }
  // firewood
  for (let i = 0; i < 9; i++) { const r = i < 4 ? 0 : i < 7 ? 1 : 2, c = i - [0, 4, 7][r]; G.rod('b#6a5040', [-7.5 + c * 0.42 + r * 0.21, 0.2 + r * 0.36, -8.6], [-7.5 + c * 0.42 + r * 0.21, 0.2 + r * 0.36, -7.4], 0.2, { seg: 7 }); }

  // mud slide
  const P = SLIDE_PTS;
  G.surf('dirt|~wet*#80604a', 6, P.length - 1, (u, v) => { const f = v * (P.length - 1), i = Math.min(P.length - 2, Math.floor(f)), t = f - i, a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 2)], c = P[i].map((q, k) => q + (P[i + 1][k] - q) * t), dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz), w = (u - 0.5) * 11; return [c[0] - dz / l * w, c[1] + 0.02 + Math.max(0, Math.abs(w) - 4.3) * 0.4, c[2] + dx / l * w]; }, { su: 11, sv: 180 });
  G.lathe('dirt|~wet*#80604a', POOL[0], -0.05, POOL[2], [[7.5, -0.1], [7, 0.07], [0, 0.07]], { seg: 28 });
  for (let i = 0; i < 26; i++) { const a = i / 26 * PI * 2, x = POOL[0] + Math.sin(a) * 7.6, z = POOL[2] + Math.cos(a) * 7.6; if (nearSlide(x, z)[0] < 5 || x < 11) continue; G.ball('dirt*#8a6444', x, 0, z, 1.1, 0.4, 1.1, { seg: 8, lump: 0.2, seed: i }); }
  // geysers and plank edging along the slide
  for (let i = 6; i < P.length - 10; i += 9) {
    const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz), s = i % 2 ? 1 : -1, x = a[0] - dz / l * 6.2 * s, z = a[2] + dx / l * 6.2 * s, y = height(x, z);
    G.lathe('dirt*#7a5a3c', x, y - 0.3, z, [[1.4, 0], [0.8, 0.8], [0.5, 1.1], [0.3, 0.9]], { seg: 10 });
    G.disc('g#4a3020', x, y + 0.72, z, 0.4, { seg: 10 });
    if (!night && S.fx?.emit && i % 2) S.fx.emit('mud_bubbles', { pos: [x, y + 0.8, z], size: [1, 0.2, 1] });
  }
  if (S.fx?.emit) S.fx.emit('mud_bubbles', { pos: [POOL[0], 0.05, POOL[2]], size: [10, 0.2, 10] });
  // launch platform
  const T = P[0]; G.at(T[0], T[1], T[2], Math.atan2(P[2][0] - T[0], P[2][2] - T[2]), () => {
    G.box('planks_worn*#8a6a48', 0, -3, -4, 10, 3.05, 8);
    for (const s of [-1, 1]) { G.cyl('b#6a5040', s * 4.6, 0, -0.5, 0.2, 5, { seg: 8 }); G.cyl('b#6a5040', s * 4.6, 0, -7.5, 0.2, 1.2, { seg: 8 }); G.rod('b#6a5040', [s * 4.6, 1.1, -0.5], [s * 4.6, 1.1, -7.5], 0.08); }
    G.rod('b#6a5040', [-5, 5, -0.5], [5, 5, -0.5], 0.22); G.rod('b#6a5040', [-4.6, 1.1, -7.8], [4.6, 1.1, -7.8], 0.08);
    A.bunting(G, [-4.6, 4.8, -0.5], [4.6, 4.8, -0.5], 0.5, ['#a8c070', '#e8c870', '#c87a40']);
  });
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28, x = T[0] + Math.sin(a) * R.range(16, 30), z = T[2] + Math.cos(a) * R.range(16, 30); if (nearSlide(x, z)[0] > 12) Nt.tree(S, G, x, height(x, z), z, R.range(10, 15), { color: '#4a6e2e', n: 16 }); }

  // swamp cypresses
  const cyp = await loadGlb(S.R, 'swampcypress');
  const spots = [[-24, -14], [22, -22], [-14, -32], [12, -34], [-27, 8], [-24, 26], [14, 36], [-34, -6], [30, -8], [-2, -40], [40, -14], [44, 12], [68, -40], [88, -10], [70, 24], [90, -50], [46, -66], [36, -36], [-40, 30], [0, 50], [-30, 46], [100, -70], [64, 44]];
  spots.forEach(([x, z], i) => {
    if (dream && Math.abs(x + 3) < 12 && z > 20) return;
    if (nearSlide(x, z)[0] < 10) return;
    const y = Math.max(height(x, z), -1.5), s = R.range(0.9, 1.3), ry = R() * 6;
    G.at(x, y, z, ry, () => mergeGlb(G, cyp), s);
    const cc = R.pick(['#4a6e2e', '#587a30', '#3e6230']); Nt.canopy(S, G, [x, y + 15.5 * s, z], 6.5 * s, 3.6 * s, 6.5 * s, cc, { n: 30, size: 2.8 }); for (let k = 0; k < 3; k++) { const a = k * 2.1 + i; Nt.canopy(S, G, [x + Math.sin(a) * 4.5 * s, y + (11.5 + k) * s, z + Math.cos(a) * 4.5 * s], 3.4 * s, 2 * s, 3.4 * s, cc, { n: 10, size: 2 }); }
    for (let k = 0; k < 6; k++) { const a = k * 1.05 + i, d = R.range(3, 5.5) * s; Nt.moss(S, G, x + Math.sin(a) * d, y + (11 + R() * 2.5) * s, z + Math.cos(a) * d, 1.8, R.range(3, 5.5), '#8a9468', a); }
  });
  for (const [x, z] of [[-20, -24], [20, -12], [-22, 16], [26, 30]]) if (nearSlide(x, z)[0] > 9) Nt.willow(S, G, x, height(x, z), z, 11, { color: '#5e7034' });
  for (let i = 0; i < 28; i++) { const x = R.range(28, 105), z = R.range(-85, 60); if (nearSlide(x, z)[0] < 11) continue; Nt.tree(S, G, x, height(x, z), z, R.range(9, 14), { color: R.pick(['#4a6a2e', '#5a7430', '#3e5e2e']), n: 18 }); }
  for (let i = 0; i < 60; i++) { const p = P[Math.floor(R() * (P.length - 12))], a = R() * 6.28, d = R.range(8, 12), x = p[0] + Math.sin(a) * d, z = p[2] + Math.cos(a) * d; if (nearSlide(x, z)[0] < 8) continue; const y = height(x, z); if (i % 3) Nt.fern(S, G, x, y, z, R.range(1.2, 2)); else if (i % 2) A.rock(G, x, y - 0.3, z, R.range(0.8, 1.8), 'r#6a6458'); else Nt.bush(S, G, x, y, z, 1.3, '#4a6a2e'); }

  // shoreline
  for (let i = 0, n = 0; i < 900 && n < 90; i++) {
    const x = R.range(-32, 30), z = R.range(-34, 40), d = shoreD(x, z); if (d < -1.5 || d > 2.5) continue; if (dream && Math.abs(x + 3) < 7 && z > 18) continue; if (x > 8 && z > 2 && z < 22) continue;
    n++; const y = height(x, z);
    if (n % 5 === 0) A.rock(G, x, y - 0.3, z, R.range(0.7, 1.6), 'r#6e685c'); else if (n % 3 === 0) Nt.tuft(S, G, x, y, z, R.range(0.8, 1.4), '#6a7a3a'); else Nt.reeds(S, G, x, y, z, 8, R.range(1.4, 2.2), i);
  }
  for (let i = 0, n = 0; i < 600 && n < 70; i++) { const x = R.range(-50, 25), z = R.range(-50, 55); if (shoreD(x, z) < 3 || (dream && Math.abs(x + 3) < 7 && z > 20)) continue; n++; Nt.lilypad(G, x, WATER + 0.02, z, R.range(0.4, 0.9), R() < 0.25 ? '#f0e8d0' : null, R() * 6); }
  for (let i = 0; i < 70; i++) { const a = R() * 6.28, k = R.range(1.0, 1.25), x = Math.sin(a) * 15 * k, z = 6 + Math.cos(a) * 20 * k; if (shoreD(x, z) > -1 || Math.hypot(x - hx, z - hz) < 8 || Math.hypot(x - POOL[0], z - POOL[2]) < 9) continue; if (i % 4 === 0) Nt.fern(S, G, x, 0, z, 1.2); else if (i % 9 === 1) Nt.mushrooms(G, x, 0, z, 1.8, 'k#b88a50'); else Nt.tuft(S, G, x, 0, z, R.range(0.5, 1), '#6e7e3a'); }
  for (let i = 0; i < 10; i++) Nt.decal(S, i % 2 ? 'leaves' : 'moss', R.range(-12, 10), 0, R.range(-6, 20), R.range(1.5, 3));

  Nt.farForest(S, G, 160, r => { const a = r() * 6.28, d = r.range(60, 130), x = Math.sin(a) * d + 15, z = Math.cos(a) * d; if (nearSlide(x, z)[0] < 16 || (x > 25 && x < 100 && z > -80 && z < 55)) return null; return [x, Math.max(0, height(x, z)), z]; }, { h: 22, pine: 0.15, cols: ['#3a522c', '#465c2e', '#32482a'] });
  Nt.hills(S, { r: 200, h: 50, color: '#3e4e34' });
  if (!night) { for (const [x, z] of [[-8, 4], [7, 8]]) S.shaft([x - 12, 22, z + 9], [x, 0, z], 1.2, 3, '#ffd890', 0.12); }
  S.volume({ type: 'fog', pos: [-30, 0.5, 5], size: [20, 2.5, 50], intensity: 0.4 });
  S.volume({ type: 'fog', pos: [0, 0.5, 40], size: [50, 2.5, 16], intensity: 0.35 });
});
