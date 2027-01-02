// Larger and chapter-specific props.
import * as THREE from '../../../vendor/three.module.min.js';
import { def, custom, glbDef, MODELS } from './models.js';
import * as A from './arch.js';
import * as Pt from './paint.js';
const PI = Math.PI;

// Galleon: deck at y = 0, bow +Z. state 0..1 fills the sails.
custom('galleon', 24, (S, d) => {
  const g = new THREE.Group();
  const mk = (only) => MODELS['c-g-' + only](S, {});
  const hull = mk('hull'), sails = mk('sails'), furled = mk('furled'); g.add(hull, sails, furled);
  const set = v => { sails.visible = v > 0.02; furled.visible = v <= 0.02; sails.scale.set(1, 0.2 + 0.8 * v, 0.3 + 0.7 * v); sails.position.y = 16 * (1 - sails.scale.y); };
  set(d.furl ? 0 : 1); g.userData.set = (v, p) => set(d.furl ? v : 1);
  g.userData.ready = Promise.all([hull, sails, furled].map(o => o.userData.ready));
  return g;
});
for (const k of ['hull', 'sails', 'furled']) glbDef('g-' + k, 24, 'galleon', null, { only: k });

// ---- the ball
def('pedestal', 1.6, G => { A.column(G, 'p#e4dccc', 0, 0, 0.22, 1.1); A.vase(G, 0, 1.1, 0, 0.9, 'g#e8e4f0', ['#e85a7a', '#f4f0f0']); });
def('cakestand', 1.8, G => { A.roundTable(G, 0.6, 0.8, 'w#6a4024', { cloth: 'c#f4f0e8', drop: 0.7 }); A.cake(G, 0, 0.82, 0, 1.6); });
def('glasses', 1.5, G => { A.roundTable(G, 0.5, 0.8, 'w#6a4024', { cloth: 'c#8a1a2a', drop: 0.6 }); for (let l = 0; l < 4; l++) { const n = 4 - l; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) G.lathe('g#f0d890', (i - (n - 1) / 2) * 0.16, 0.82 + l * 0.16, (j - (n - 1) / 2) * 0.16, [[0.05, 0], [0.01, 0.02], [0.01, 0.08], [0.075, 0.16], [0, 0.15]], { seg: 8 }); } });
def('trolley', 1.2, G => { for (const y of [0.3, 0.9]) G.box('m#c89838', 0, y, 0, 0.7, 0.05, 1.1); for (const i of [-1, 1]) for (const j of [-1, 1]) { G.cyl('m#c89838', i * 0.32, 0.1, j * 0.5, 0.02, 0.85, { seg: 6 }); G.ball('m#2a2a2a', i * 0.32, 0.08, j * 0.5, 0.04, 0.08, 0.08, { seg: 8 }); } G.dome('m#d0d4dc', 0, 0.95, 0.15, 0.25, 0.2); A.bottle(G, 0.1, 0.95, -0.3, '#2a5a2a'); });
def('armour', 2, G => { const m = 'm#b8bcc6'; G.box('w#4a2a1a', 0, 0, 0, 0.7, 0.15, 0.7); for (const s of [-1, 1]) { G.cyl(m, s * 0.14, 0.15, 0, 0.08, 0.8, { r2: 0.11, seg: 8 }); G.ball(m, s * 0.3, 1.5, 0, 0.14, 0.12, 0.14, { seg: 8 }); G.cyl(m, s * 0.32, 0.95, 0, 0.07, 0.5, { seg: 8 }); } G.lathe(m, 0, 0.9, 0, [[0.24, 0], [0.2, 0.25], [0.27, 0.55], [0.12, 0.7]], { sz: 0.75, seg: 12 }); G.ball(m, 0, 1.75, 0, 0.15, 0.18, 0.16, { seg: 10 }); G.box('f#111111', 0, 1.75, 0.15, 0.18, 0.03, 0.03, { b: 0 }); G.ball('c#c02030', 0, 1.98, -0.05, 0.05, 0.12, 0.18, { seg: 8 }); G.cyl('w#6a4024', 0.4, 0.1, 0.1, 0.025, 2.3, { seg: 6 }); G.cone(m, 0.4, 2.4, 0.1, 0.06, 0.3, { seg: 6 }); });
def('halberd', 2.2, G => { G.cyl('w#6a4024', 0, -1, 0, 0.03, 2, { seg: 6 }); G.cone('m#c8ccd4', 0, 1, 0, 0.05, 0.35, { seg: 6 }); G.extrude('m#c8ccd4', [[0, 0.6], [0.3, 0.5], [0.36, 0.75], [0.3, 1.0], [0, 0.9]], 0.02); });
def('cape', 1, (G, d) => G.lathe('c' + (d.color || '#a02828'), 0, 0, 0, [[0.75, 0], [0.65, 0.4], [0.5, 0.75], [0.25, 0.95]], { seg: 16, sz: 0.85 }));
def('prawns', 0.5, G => { G.lathe('m#d0d4dc', 0, 0, 0, [[0.15, 0], [0.04, 0.05], [0.04, 0.2], [0.3, 0.25], [0, 0.26]], { seg: 14 }); for (let i = 0; i < 10; i++) { const a = i * 0.63; G.ball('k#f08a68', Math.sin(a) * 0.24, 0.28, Math.cos(a) * 0.24, 0.05, 0.04, 0.08, { seg: 6 }); } G.ball('k#f0e060', 0, 0.32, 0, 0.07); });
def('splinters', 0.6, G => { for (let i = 0; i < 12; i++) G.box(i % 2 ? 'w#8a6038' : 'w#6a4a2a', Math.sin(i * 2.4) * 1.2, (i % 3) * 0.08, Math.cos(i * 2.4) * 1.0, 0.25, 0.06, 1.2 + (i % 4) * 0.3, { ry: i * 1.3, rx: (i % 5 - 2) * 0.12 }); });
def('rack', 2.2, G => { const cols = ['#8a2a4a', '#3a4a9a', '#c87a3a', '#5a8a5a', '#d8a0b8', '#6a3a8a']; G.rod('m#c89838', [-1.3, 2.1, 0], [1.3, 2.1, 0], 0.03); for (const s of [-1.3, 1.3]) { G.rod('m#c89838', [s, 0, 0], [s, 2.1, 0], 0.03); G.box('m#c89838', s, 0, 0, 0.06, 0.06, 0.7); } for (let i = 0; i < 7; i++) G.at(-1.05 + i * 0.35, 0.4, 0, PI / 2, () => G.lathe('c' + cols[i % 6], 0, 0, 0, [[0.38, 0], [0.3, 0.6], [0.14, 1.1], [0.2, 1.45], [0.05, 1.62]], { sz: 0.4, seg: 10 })); });

// ---- frog king
def('bier', 0.5, (G, d, S) => { G.lathe('k#4a6a34', 0, 0, 0, [[0.8, 0], [0.8, 0.04], [0, 0.04]], { a0: 0.2, a1: 6.1, seg: 18 }); MODELS['c-shoebox'].geo(G, {}, S); });
def('lily', 0.4, G => { G.cyl('f#3a6a2a', 0, 0, 0, 0.01, 0.3, { seg: 4 }); for (let i = 0; i < 6; i++) G.rot(0, 0.28, 0, 0.7, i * 1.05, 0, () => G.ball('k#f8f4f8', 0, 0.07, 0, 0.035, 0.08, 0.015, { seg: 6 })); G.ball('k#f0c040', 0, 0.32, 0, 0.025); });
def('floatingcandle', 0.3, G => { G.cyl('k#4a6a34', 0, 0, 0, 0.25, 0.02, { seg: 10 }); G.cyl('v#f4ecd8', 0, 0.02, 0, 0.06, 0.12, { seg: 8 }); G.ball('E#ffb040', 0, 0.2, 0, 0.03, 0.06, 0.03, { seg: 6 }); });
def('hat', 0.3, G => { G.cyl('c#1e1a1a', 0, 0, 0, 0.3, 0.02, { seg: 16, bottom: true }); G.cyl('c#1e1a1a', 0, 0.02, 0, 0.15, 0.16, { r2: 0.13, seg: 12 }); G.tube('c#f0c030', [[0.1, 0.08, 0], [0.2, 0.25, -0.1], [0.25, 0.3, -0.35]], u => 0.05 * (1 - u * 0.7), { seg: 5 }); });
def('tongue', 0.1, G => { G.rod('k#e86a80', [0, 0, 0], [0, 0, 1], 0.015, { seg: 5 }); G.ball('k#e86a80', 0, 0, 1, 0.03); });
def('clothes', 0.3, (G, d) => { G.ball('c' + (d.color || '#c8b898'), 0, 0.1, 0, 0.4, 0.12, 0.3, { lump: 0.2, seg: 10 }); G.ball('c#6a4a2a', 0.1, 0.2, 0, 0.3, 0.08, 0.22, { lump: 0.2, seg: 8, seed: 3 }); });
def('frogchoir', 0.3, G => frog(G, 0, 0, 0, 1));
export function frog(G, x, y, z, s = 1, col = 'k#5a7a3a') { G.ball(col, x, y + 0.1 * s, z, 0.12 * s, 0.1 * s, 0.13 * s, { seg: 8 }); G.ball(col, x, y + 0.18 * s, z + 0.07 * s, 0.1 * s, 0.07 * s, 0.08 * s, { seg: 8 }); G.ball('k#c8c890', x, y + 0.1 * s, z + 0.08 * s, 0.08 * s, 0.07 * s, 0.06 * s, { seg: 6 }); for (const d of [-1, 1]) { G.ball('g#e8e0a0', x + d * 0.05 * s, y + 0.24 * s, z + 0.09 * s, 0.03 * s, 0.03 * s, 0.03 * s, { seg: 6 }); G.ball(col, x + d * 0.11 * s, y + 0.05 * s, z - 0.02 * s, 0.05 * s, 0.05 * s, 0.1 * s, { seg: 6 }); } }
custom('blind', 4, S => { const o = S.make(G => { for (let i = 0; i < 24; i++) G.box('w#c8b090', 0, -i * 0.2 - 0.2, 0, 2.6, 0.17, 0.03, { b: 0 }); }); const g = new THREE.Group(); g.add(o); g.userData.set = v => { o.scale.y = Math.max(0.03, v); }; g.userData.set(0); return g; });

// ---- tavern
glbDef('bull', 1.2);
def('cloak', 0.2, G => G.ball('c#3a4a6a', 0, 0.08, 0, 0.5, 0.1, 0.4, { lump: 0.25 }));
def('hanky', 0.02, G => G.box('c#f8f8ff', 0, 0, 0, 0.4, 0.01, 0.4, { b: 0, ry: 0.7 }));
def('cueball', 0.1, G => G.ball('g#f4f4ec', 0, 0.06, 0, 0.06));
def('booties', 0.2, G => { for (const s of [-1, 1]) { G.ball('c#8ac0f0', s * 0.08, 0.05, 0.03, 0.06, 0.05, 0.09, { seg: 8 }); G.cyl('c#8ac0f0', s * 0.08, 0.05, 0, 0.05, 0.1, { seg: 8 }); } });
def('barstool', 0.8, G => A.stool(G, 'w#5a3a24', 0.75, 0.24));

// ---- farewell
def('skywriting', 6, (G, d, S) => { const m = S.painted(1024, 256, (x, w, h, r) => { x.shadowColor = '#fff'; x.shadowBlur = 18; Pt.fit(x, d.text || 'WE LOVE YOU DADDY', w / 2, h / 2, w * 0.94, h * 0.6, { color: 'rgba(255,240,230,0.9)', font: Pt.BODY, weight: 900 }); }, { alpha: true, glow: 0.8, double: true }); G.card(m, 0, 0, 0, 28, 7); });
def('horn', 0.6, G => G.rot(0, 0.2, 0, PI / 2, 0, 0, () => G.lathe('m#d0a040', 0, -0.3, 0, [[0.03, 0], [0.04, 0.3], [0.1, 0.5], [0.22, 0.62], [0.2, 0.62]], { seg: 14 })));
def('capstan', 1.1, G => { G.lathe('w#6a4428', 0, 0, 0, [[0.5, 0], [0.38, 0.2], [0.32, 0.6], [0.45, 0.9], [0.45, 1.05], [0, 1.05]], { seg: 12 }); for (let i = 0; i < 4; i++) G.box('w#8a6038', 0, 0.85, 0, 2.6, 0.08, 0.08, { ry: i * PI / 4 }); for (let i = 0; i < 3; i++) G.ring('c#b89a68', 0, 0.35 + i * 0.08, 0, 0.37, 0.04, { seg: 12 }); }, o => { o.userData.set = v => { for (const c of o.children) c.rotation.y = v * 12; }; });
def('nameplate', 1, (G, d, S) => { G.box('w#3a2414', 0, -0.05, -0.05, 5.2, 1.1, 0.08); G.card(S.painted(768, 150, Pt.sign(d.text || 'H.R.M. Heavy Burden II', { bg: '#2a1a3a', fg: '#e8c060' })), 0, 0, 0, 5, 1); });
