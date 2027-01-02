// Props for the later crown chapters.
import * as THREE from '../../../vendor/three.module.min.js';
import { def, custom, glbDef, MODELS } from './models.js';
import * as A from './arch.js';
import * as Pt from './paint.js';
const PI = Math.PI;
const part = (o, S, fn, x = 0, y = 0, z = 0) => { const m = S.make(fn); m.position.set(x, y, z); o.add(m); return m; };

// A cheap ogre baby for crowds.
export function babyBlob(G, i = 0) {
  const sk = i % 3 ? 'k#8aa040' : 'k#94a848';
  G.ball(sk, 0, 0.16, 0, 0.15, 0.16, 0.13, { seg: 7 }); G.ball('c#f0ece0', 0, 0.09, 0, 0.155, 0.09, 0.135, { seg: 7 });
  G.ball(sk, 0, 0.4, 0.01, 0.16, 0.14, 0.14, { seg: 8 });
  for (const s of [-1, 1]) { G.rot(s * 0.13, 0.47, 0, 0, 0, -s * 0.9, () => G.cyl(sk, 0, 0, 0, 0.02, 0.09, { r2: 0.04, seg: 5 })); G.ball('g#201810', s * 0.055, 0.43, 0.135, 0.022, 0.028, 0.012, { seg: 5 }); G.ball(sk, s * 0.17, 0.24, 0.04, 0.05, 0.08, 0.05, { seg: 5 }); }
  G.ball('f#5a1a1a', 0, 0.35, 0.14, 0.05, 0.03, 0.015, { seg: 6 });
  if (i % 3 === 2) G.ball('k#e87aa0', 0.06, 0.54, 0.02, 0.05, 0.03, 0.03, { seg: 5 });
}
def('babies', 1, (G, d) => { const n = d.n || 9, r = d.r || 1.2; for (let i = 0; i < n; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / n) * r; G.at(Math.sin(a) * q, (d.pile ? (1 - q / r) * r * 0.6 : 0), Math.cos(a) * q, d.spread ? a : Math.sin(i) * 0.5, () => babyBlob(G, i), d.s || 1.2); } },
  o => { let t = 0; o.userData.update = dt => { t += dt; for (const c of o.children) c.position.y = Math.abs(Math.sin(t * 7)) * 0.08; }; });
def('babyone', 0.6, (G, d) => babyBlob(G, d.i || 0));
// A big sheet covering the pram.
def('sheet', 1.4, G => G.surf('c#c8c4d0', 48, 14, (u, v) => {
  const a = u * PI * 2, t = 1 - v, dome = Math.min(1, t / 0.45), r = 0.5 * Math.sin(dome * PI / 2) + Math.max(0, t - 0.45) * 0.35, fold = 1 + Math.sin(a * 9) * 0.09 * t + Math.sin(a * 5 + 1) * 0.05 * t;
  const y = 1.4 - (t < 0.45 ? (1 - Math.cos(dome * PI / 2)) * 0.45 : 0.45 + (t - 0.45) / 0.55 * 0.9) + (t > 0.9 ? Math.sin(a * 9) * 0.03 : 0);
  return [Math.sin(a) * r * fold, y + 0.12 * Math.max(0, -Math.cos(a)) * (1 - t), Math.cos(a) * r * fold * 1.5 - 0.1];
}, { su: 3, sv: 1.5, k: (u, v) => 0.85 + 0.15 * Math.sin(u * PI * 18) }));
def('match', 0.3, G => { G.cyl('w#d8b080', 0, 0, 0, 0.012, 0.25, { seg: 4 }); G.ball('E#ff9020', 0, 0.29, 0, 0.04, 0.07, 0.04, { seg: 6 }); });
def('jar', 0.3, (G, d) => { G.lathe('g' + (d.color || '#8a9a50'), 0, 0, 0, [[0.08, 0], [0.12, 0.1], [0.08, 0.24], [0.09, 0.28], [0, 0.28]], { seg: 10 }); });
def('medal', 0.3, G => { G.rot(0, 0.1, 0, PI / 2, 0, 0, () => G.cyl('m#e0b040', 0, 0, 0, 0.08, 0.02, { seg: 12, bottom: true })); for (const s of [-1, 1]) G.beam('c#a02030', [0, 0.15, 0], [s * 0.15, 0.45, -0.05], 0.04, 0.01); });
def('spoon', 0.5, G => { G.cyl('w#b08858', 0, 0, 0, 0.015, 0.4, { seg: 5 }); G.ball('w#b08858', 0, 0.45, 0, 0.05, 0.07, 0.02, { seg: 8 }); });
def('blocks', 0.5, G => { for (let i = 0; i < 6; i++) G.box('w' + ['#c85a4a', '#5a8ac8', '#e8c050', '#7ab050'][i % 4], (i % 3 - 1) * 0.2 * (i < 3 ? 1 : 0.5), Math.floor(i / 3) * 0.18 + (i === 5 ? 0.18 : 0), 0, 0.18, 0.18, 0.18, { ry: i * 0.3 }); });
def('stump', 0.8, G => { G.lathe('b#6a5040', 0, 0, 0, [[0.7, 0], [0.5, 0.3], [0.48, 0.7], [0, 0.7]], { seg: 12 }); G.disc('w#b08a60', 0, 0.71, 0, 0.42, { seg: 12 }); });
def('isle', 60, G => { G.lathe('r#6a6458', 0, -5, 0, [[70, 0], [55, 15], [40, 30], [30, 34], [0, 35]], { seg: 20, sz: 0.7 }); G.lathe('l#4a6a34', 0, 26, 0, [[40, 0], [30, 4], [0, 6]], { seg: 20, sz: 0.7 }); A.farCastle(G, 0, 29, 0, 1.2); for (let i = 0; i < 30; i++) G.ball('l#3e5e30', Math.sin(i * 2.4) * (20 + (i % 5) * 4), 30 - (i % 5) * 1.5, Math.cos(i * 2.4) * (14 + (i % 5) * 3), 5, 5, 5, { seg: 7 }); });
def('bedroll', 0.2, (G, d) => { G.box('c' + (d.color || '#7a6a50'), 0, 0, 0, 1.3, 0.12, 2.4, { b: 0.05 }); G.ball('c#d8ccb0', 0, 0.16, -0.9, 0.4, 0.1, 0.22, { seg: 8 }); });
def('goopuddle', 0.05, G => G.lathe('g#9ab040', 0, 0, 0, [[1, 0], [0.95, 0.03], [0, 0.04]], { seg: 16 }));
def('diploma', 0.5, G => { G.cyl('f#f0e4c8', 0, 0, 0, 0.05, 0.5, { seg: 8, bottom: true }); G.cyl('c#b02030', 0, 0.22, 0, 0.056, 0.06, { seg: 8 }); });

// ---- baby shower and invasion
def('highchair', 1.3, G => { for (const i of [-1, 1]) for (const j of [-1, 1]) G.rod('w#8a5a34', [i * 0.3, 0, j * 0.3], [i * 0.2, 0.8, j * 0.2], 0.03); G.box('w#8a5a34', 0, 0.8, 0, 0.5, 0.06, 0.5); G.box('w#8a5a34', 0, 0.86, -0.23, 0.5, 0.5, 0.05); G.box('w#a87a50', 0, 1.0, 0.3, 0.6, 0.04, 0.3); for (const i of [-1, 1]) G.box('w#8a5a34', i * 0.23, 0.86, 0.05, 0.04, 0.16, 0.5); });
def('beetle', 0.2, G => { G.ball('g#2a6a4a', 0, 0, 0, 0.08, 0.06, 0.12, { seg: 8 }); G.ball('g#1a1a1a', 0, 0, 0.12, 0.05, 0.05, 0.05, { seg: 6 }); for (const s of [-1, 1]) G.ball('g#d8e8f0', s * 0.12, 0.05, 0, 0.12, 0.01, 0.06, { seg: 6 }); });
// A distant witch on a broom, for the swarm.
export function witchBlob(G, i = 0) {
  G.rod('w#6a4424', [0, 0, -1.3], [0, 0, 1.3], 0.05, { seg: 4 }); G.rot(0, 0, -1.1, -PI / 2, 0, 0, () => G.cone('c#a8884a', 0, 0, 0, 0.22, 0.01, { seg: 5 })); G.rot(0, 0, -1.9, PI / 2, 0, 0, () => G.cone('c#a8884a', 0, 0, 0, 0.25, 0.9, { seg: 6 }));
  const c = ['c#2a2430', 'c#3a2a44', 'c#4a2020', 'c#24342a'][i % 4];
  G.lathe(c, 0, -0.4, -0.1, [[0.45, 0], [0.3, 0.6], [0.2, 1.1], [0, 1.2]], { seg: 7 }); G.ball('k#8aa070', 0, 0.95, 0.05, 0.16, 0.18, 0.16, { seg: 6 });
  G.cyl(c, 0, 1.05, 0.05, 0.38, 0.03, { seg: 8, bottom: true }); G.cone(c, 0, 1.07, 0.05, 0.18, 0.6, { seg: 7 });
}
def('swarm', 10, (G, d) => { const n = d.n || 30, r = d.r || 20; for (let i = 0; i < n; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / n) * r; G.at(Math.sin(a) * q, Math.sin(i * 1.7) * r * 0.25, Math.cos(a) * q * 0.7, 0, () => witchBlob(G, i), d.s || 1.3); } },
  o => { let t = 0; o.userData.update = dt => { t += dt; for (const c of o.children) c.position.y = Math.sin(t * 1.5) * 0.8; }; });
// A nearer witch, leaning into the flight.
def('flywitch', 1.5, (G, d) => {
  const i = d.i || 0, c = ['c#2a2430', 'c#3a2a44', 'c#4a2020', 'c#24342a'][i % 4], skin = 'k#8aa070';
  G.rod('w#6a4424', [0, 0, -1.2], [0, 0.05, 1.4], 0.045, { seg: 6 });
  G.rot(0, 0, -1.0, -PI / 2, 0, 0, () => G.lathe('c#b8985a', 0, 0, 0, [[0.05, 0], [0.14, 0.25], [0.26, 0.9], [0, 0.85]], { seg: 10 }));
  G.rot(0, 0, -1.25, -PI / 2, 0, 0, () => G.cyl('c#6a2a2a', 0, 0, 0, 0.15, 0.06, { seg: 10 }));
  G.rot(0, -0.25, -0.35, 0.75, 0, 0, () => G.lathe(c, 0, 0, 0, [[0.42, 0], [0.3, 0.45], [0.2, 0.95], [0.12, 1.1], [0, 1.12]], { seg: 10 }));
  for (const s of [-1, 1]) { G.rod(c, [s * 0.18, 0.5, 0.3], [s * 0.06, 0.05, 0.75], 0.06, { seg: 6 }); G.ball(skin, s * 0.05, 0.05, 0.78, 0.06, 0.06, 0.06, { seg: 6 }); G.rod('c#6a3a6a', [s * 0.2, -0.1, 0], [s * 0.22, -0.55, -0.1], 0.06, { seg: 6 }); G.ball('k#1a1414', s * 0.22, -0.6, -0.02, 0.07, 0.06, 0.14, { seg: 6 }); }
  G.ball(skin, 0, 0.78, 0.55, 0.16, 0.18, 0.17, { seg: 10 }); G.rod(skin, [0, 0.78, 0.68], [0, 0.72, 0.86], 0.04, { r2: 0.01, seg: 5 });
  G.ball('c#8a8a90', 0, 0.78, 0.42, 0.19, 0.2, 0.14, { seg: 8 });
  G.rot(0, 0.9, 0.52, -0.25, 0, 0, () => { G.cyl(c, 0, 0, 0, 0.4, 0.03, { seg: 12, bottom: true }); G.cone(c, 0, 0.02, 0, 0.19, 0.65, { seg: 10 }); G.cyl('c#8a4aa0', 0, 0.03, 0, 0.19, 0.07, { r2: 0.17, seg: 10 }); });
});
def('ram', 2, G => { G.rod('b#5a4636', [0, 1.2, -4], [0, 1.2, 4], 0.6, { seg: 12 }); for (const s of [-1, 1]) { G.ball('g#f0e8c0', s * 0.25, 1.4, 4.0, 0.14, 0.14, 0.05, { seg: 8 }); G.ball('g#111111', s * 0.25, 1.4, 4.05, 0.06, 0.06, 0.03, { seg: 6 }); } G.ball('f#1a0e08', 0, 1.0, 4.0, 0.3, 0.1, 0.05, { seg: 8 }); for (let i = 0; i < 6; i++) G.rod('b#5a4636', [Math.sin(i) * 0.5, 1.2 + Math.cos(i) * 0.5, -3 + i], [Math.sin(i) * 1.1, 1.2 + Math.cos(i) * 1.1, -3.5 + i], 0.12, { r2: 0.04, seg: 5 }); });
def('stall', 2.4, (G, d) => { A.table(G, 2.2, 1, 0.9, 'w#8a6038'); for (const i of [-1, 1]) for (const j of [-1, 1]) G.box('w#6a4a2a', i * 1.05, 0, j * 0.45, 0.08, 2.2, 0.08); for (let i = 0; i < 6; i++) G.box(i % 2 ? 'c#f0e8d8' : 'c' + (d.color || '#b03a3a'), -1 + i * 0.4, 2.2, 0, 0.4, 0.06, 1.5, { rx: 0.2, b: 0 }); for (let i = 0; i < 12; i++) G.ball('k' + ['#c82020', '#e8a020', '#70a030'][i % 3], -0.8 + (i % 6) * 0.32, 1.02, (i < 6 ? -0.2 : 0.2), 0.14, 0.13, 0.14, { seg: 7 }); });
def('stamp', 0.1, G => G.box('f#d04040', 0, 0, 0, 0.12, 0.01, 0.14, { b: 0 }));
def('wardrobe', 2.4, G => { G.box('w#6a4028', 0, 0.1, 0, 1.6, 2.2, 0.8, { b: 0.04 }); G.box('w#4a2a18', 0, 2.3, 0, 1.8, 0.15, 0.95); G.box('w#4a2a18', 0, 0, 0, 1.7, 0.12, 0.9); for (const s of [-1, 1]) { G.box('w#7a4c30', s * 0.38, 0.3, 0.41, 0.66, 1.8, 0.04); G.ball('m#d0a040', s * 0.1, 1.2, 0.46, 0.04); } });
def('scent', 1, G => { for (let i = 0; i < 5; i++) G.ball('o#ffb080', Math.sin(i * 1.5) * 0.15, i * 0.22, 0, 0.12 - i * 0.015, 0.1, 0.12 - i * 0.015, { seg: 7 }); });
