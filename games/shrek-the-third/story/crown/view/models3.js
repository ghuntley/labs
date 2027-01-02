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
def('sheet', 1.4, G => G.lathe('c#c8c4d0', 0, 0.2, 0, [[0.62, 0], [0.55, 0.4], [0.5, 0.8], [0.35, 1.1], [0, 1.25]], { seg: 16, sz: 1.25 }));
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
