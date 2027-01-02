import { stage } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Pt from '../view/paint.js';
import * as Nt from '../view/nature.js';
import { SEA, LIGHT } from './docks.js';
const PI = Math.PI;

export const build = stage(async S => {
  const G = S.G, R = S.rand, dusk = S.variant === 'dusk' || S.variant === 'away';
  const quay = 'castle_stone|~worn', pave = 'flagstone|~worn', cap = 's#c8b49a';
  S.water({ kind: 'sea', y: SEA, size: [1600, 1600], waves: 0.4 });

  const slab = (x0, z0, x1, z1) => { G.span(quay, x0, -8, z0, x1, -0.25, z1, { b: 0 }); G.span(cap, x0 - 0.15, -0.3, z0 - 0.15, x1 + 0.15, -0.02, z1 + 0.15, { b: 0.05 }); G.floor(pave, x0, z0, x1, z1, 0); };
  slab(-40, -30, 40, 2); slab(-4, 2, 4, 28); slab(-7, 28, 7, 36); slab(-27, 2, -21, 9); slab(-30, 9, -18, 20);
  // buttresses and weed line
  for (let x = -38; x <= 38; x += 6) if (Math.abs(x) > 5 && (x < -28 || x > -20)) G.box(quay, x, -6, 2.3, 1.4, 5.6, 0.8, { top: [0.8, 0.4], oz: -0.2 });
  for (let z = 6; z < 28; z += 6) for (const s of [-1, 1]) G.box(quay, s * 4.3, -6, z, 0.8, 5.6, 1.4, { top: [0.4, 0.8], ox: -s * 0.2 });
  G.box('r#4a5a3a', 0, SEA - 0.5, 2.02, 80, 1.1, 0.06, { b: 0 });
  for (const s of [-1, 1]) G.box('r#4a5a3a', s * 4.02, SEA - 0.5, 15, 0.06, 1.1, 26, { b: 0 });
  // bollards, lamps, pilings
  const bollard = (x, z) => G.lathe('m#34363c', x, 0, z, [[0.3, 0], [0.22, 0.15], [0.2, 0.5], [0.3, 0.6], [0.25, 0.72], [0, 0.75]], { seg: 10 });
  for (const z of [6, 14, 22]) for (const s of [-1, 1]) bollard(s * 3.6, z);
  for (const [x, z] of [[-6.5, 35.5], [6.5, 35.5], [-6.5, 28.5], [6.5, 28.5], [-12, 1.5], [12, 1.5], [24, 1.5], [-32, 1.5]]) bollard(x, z);
  for (const [x, z] of [[-3.7, 24], [3.7, 26], [-10, 1.4], [10, 1.4], [-26.6, 6], [30, 1.4]]) A.lamppost(G, S, x, 0, z, dusk);
  for (let i = 0; i < 14; i++) { const x = 14 + i * 2.2 + (i > 6 ? 10 : 0), z = 30 + Math.sin(i) * 3 + i * 2; G.cyl('w#5a4434', x, SEA - 3, z, 0.25, 4 + R() * 2.5, { seg: 7 }); }
  for (let i = 0; i < 6; i++) G.cyl('w#5a4434', -12 - i * 1.5, SEA - 3, 40 + i * 3, 0.25, 4.5 + R() * 1.5, { seg: 7 });

  await S.glb('lighthouse', LIGHT[0], 0, LIGHT[2], PI * 0.75, 1);
  if (dusk) { S.glow([LIGHT[0], 12.8, LIGHT[2]], 14, '#ffa040', 0.6); for (const [x, z] of [[-3.7, 24], [3.7, 26], [-10, 1.4], [10, 1.4], [-26.6, 6]]) S.light([x, 3.6, z], '#ffb060', 20, 14); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; if (Math.cos(a) < -0.6) continue; A.rock(G, LIGHT[0] + Math.sin(a) * 7.5, SEA - 1, LIGHT[2] + Math.cos(a) * 7, 1.5 + R() * 1.5, 'r#8a7a70'); }

  // cliffs behind and to the west, with the stair up to town
  const rockM = 'cliff|~big*#b09a80';
  const c1 = A.cliff(G, rockM, [[-90, 60], [-60, 30], [-46, 0], [-42, -22], [-20, -27], [-5, -30]], -8, u => 30 + u * 25, { amp: 5, seed: 2, n: 120, m: 28 });
  const c2 = A.cliff(G, rockM, [[5, -30], [20, -27], [45, -24], [80, -30], [140, -20]], -8, u => 52 - u * 30, { amp: 5, seed: 5, n: 100, m: 28 });
  for (const c of [c1, c2]) {
    c.cap('grass*#6a7a48');
    for (let i = 0; i < 22; i++) { const p = c(R.range(0.03, 0.97), 0.99); if (R() < 0.35) Nt.cypress(S, G, p[0], p[1] - 1, p[2], 7 + R() * 6); else if (R() < 0.4) Nt.tree(S, G, p[0], p[1] - 1, p[2], 7 + R() * 4, { color: '#56703a', n: 14 }); else Nt.bush(S, G, p[0], p[1] - 1.5, p[2], 2.5 + R() * 2.5, '#56703a'); }
    for (let i = 0; i < 10; i++) { const p = c(R.range(0.05, 0.95), R.range(0.4, 0.85)); Nt.bush(S, G, p[0], p[1] - 1, p[2], 1.2 + R() * 1.5, '#5a6e3c'); }
  }
  G.stairs('s#b8a48c', 0, 0, -20, 7, 14, 22, 40);
  for (const s of [-1, 1]) { G.beam('s#a89480', [s * 3.8, 0.5, -20], [s * 3.8, 14.5, -42], 0.7, 1.4); G.box('s#a89480', s * 3.8, 0, -20, 1, 1.8, 1); G.ball('s#c8b49a', s * 3.8, 2.1, -20, 0.4); }
  G.box('r#8a766a', 0, -5, -60, 30, 19, 36, { b: 0 });
  A.cliff(G, rockM, [[-30, -44], [0, -50], [30, -44]], 10, 40, { amp: 3, seed: 8, n: 40, m: 20 }).cap('grass*#6a7a48');
  for (let i = 0; i < 16; i++) A.rock(G, (i < 8 ? -1 : 1) * (8 + (i % 8) * 4.5), -0.5, -23.5 - R() * 2, 2 + R() * 2.5, 'r#94806f');
  G.ball('l#5a7a40', 0, 20, -190, 160, 50, 70, { seg: 18 });
  A.farCastle(G, 10, 62, -190, 0.9, { lit: dusk });
  // far headlands
  for (const [x, z, r, h] of [[-260, 260, 120, 50], [300, 180, 140, 60], [220, 420, 90, 30], [-180, 120, 50, 40]]) G.ball('r#7a7480', x, -10, z, r, h, r * 0.6, { seg: 14, lump: 0.2, seed: x });
  S.backdrop({ kind: 'sea', radius: 600 });

  // cargo
  A.crate(G, -14.6, 0, -15, 1.2, 0.1); A.crate(G, -13.3, 0, -15.2, 1, -0.2); A.crate(G, -14.4, 1.2, -15, 0.8, 0.5);
  for (let i = 0; i < 5; i++) A.barrel(G, 14.6 + (i % 3) * 0.9 + (i > 2 ? 0.4 : 0), i > 2 ? 0 : 0, -14.6 + (i > 2 ? 1 : 0), 1.2);
  A.barrel(G, 15.5, 1.2, -14.4, 1);
  G.at(26, 0, -6, 0.4, () => { for (let i = 0; i < 6; i++) G.ball('c#b8a078', (i % 3 - 1) * 0.7, 0.35 + (i > 2 ? 0.55 : 0), (i % 2) * 0.3, 0.45, 0.38, 0.6, { lump: 0.1, seed: i }); });
  G.at(-8, 0, -16, 0, () => { for (let i = 0; i < 4; i++) { G.box('w#8a6a48', (i % 2) * 0.9 - 0.45, Math.floor(i / 2) * 0.45, 0, 0.85, 0.42, 0.6); } for (let i = 0; i < 8; i++) G.ball('g#9aa8b8', (i % 4) * 0.18 - 0.7 + (i > 3 ? 0.2 : 0), 0.92, (i % 2) * 0.2 - 0.1, 0.07, 0.05, 0.2, { seg: 6 }); });
  for (const [x, z] of [[3, 8], [-3, 18], [8, 0.5], [-16, 0.8]]) for (let k = 0; k < 3; k++) G.ring('c#b89a68', x, 0.05 + k * 0.08, z, 0.35 - k * 0.03, 0.05, { seg: 12 });
  // harbour crane
  G.at(20, 0, -1, 0.5, () => { G.box('w#6a4a30', 0, 0, 0, 0.5, 6, 0.5); G.beam('w#6a4a30', [0, 5.5, -1], [0, 7, 5], 0.35); G.beam('w#6a4a30', [0, 3, 0], [0, 6.3, 2.5], 0.25); G.cyl('c#b89a68', 0, 3, 4.8, 0.03, 4, { seg: 4 }); A.crate(G, 0, 2, 4.8, 1); });
  // rowboats
  for (const [x, z, r] of [[-12, 8, 0.3], [14, 10, -0.5], [-36, 12, 1.2]]) G.at(x, SEA - 0.2, z, r, () => { G.lathe('w#7a5a3a', 0, 0, 0, [[0.1, 0], [0.6, 0.2], [0.8, 0.7], [0.72, 0.7], [0.5, 0.3], [0, 0.25]], { sz: 2.4, seg: 14 }); G.box('w#9a7a50', 0, 0.5, 0, 1.4, 0.05, 0.3); });
  // nets drying
  G.at(-30, 0, -14, 0.3, () => { for (const s of [-2, 2]) G.cyl('w#5a4030', s, 0, 0, 0.1, 3, { seg: 6 }); G.rod('w#5a4030', [-2.2, 2.9, 0], [2.2, 2.9, 0], 0.07); for (let i = 0; i <= 12; i++) G.cyl('c#8a7a60', -1.8 + i * 0.3, 0.6 + Math.sin(i) * 0.2, 0, 0.012, 2.3, { seg: 3 }); for (let j = 0; j < 7; j++) G.box('c#8a7a60', 0, 0.8 + j * 0.3, 0, 3.6, 0.02, 0.02, { b: 0 }); });

  if (!dusk) {
    // launch decorations and slipway
    for (const s of [-1, 1]) { for (const z of [4, 16, 28]) { G.cyl('w#e8e0d0', s * 3.8 * (z > 27 ? 1.75 : 1), 0, z, 0.08, 5, { seg: 6 }); G.at(s * 3.8 * (z > 27 ? 1.75 : 1), 0, z, s * PI / 2, () => A.hangBanner(S, G, 0.6, 2.6, 0.9, 2.2, Pt.banner({ bg: '#2a4a9a' }))); } }
    for (const z of [4, 16]) A.bunting(G, [-3.8, 5, z], [3.8, 5, z], 0.7);
    A.bunting(G, [-3.8, 5, 4], [-3.8, 5, 16], 1); A.bunting(G, [3.8, 5, 4], [3.8, 5, 16], 1);
    G.box('c#8a1a24', 0, 0, 18, 2.4, 0.03, 34, { b: 0 });
    for (const s of [-1, 1]) G.beam('w#5a4030', [s * 2.5, -0.5, 36], [s * 2.5, -5, 70], 0.6, 0.6);
    const spots = []; for (let i = 0; i < 90; i++) { const x = R.range(-14, 14), z = R.range(-8, -0.5); if (Math.abs(x) < 2) continue; spots.push([x, 0, z, R.range(-0.3, 0.3)]); }
    for (let i = 0; i < 24; i++) spots.push([(i % 2 ? 1 : -1) * R.range(2.2, 3.3), 0, 4 + i, (i % 2 ? -1 : 1) * 0.6]);
    S.crowd(90, 'townsfolk', spots.sort(() => R() - 0.5), 'idle', { name: 'crowd' });
  } else {
    if (S.variant === 'dusk') { G.beam('w#8a6a48', [3.6, 0.02, 18], [6.2, 1.0, 18], 1.4, 0.1); }
    const spots = []; for (let i = 0; i < 40; i++) spots.push([R.range(-22, -12), 0, R.range(-14, -9), R.range(0.3, 1.2)]);
    for (let i = 0; i < 20; i++) spots.push([R.range(4, 10), 0, R.range(-17, -13), R.range(-0.4, 0.4)]);
    S.crowd(40, 'townsfolk', spots, 'idle', { name: 'crowd' });
  }
});
