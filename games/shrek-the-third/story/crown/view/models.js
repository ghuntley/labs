// Procedural props for crown chapters. Use as g.addProp(id, { kind: 'c-name', ... }) on any crown set,
// or { model: 'c-name' } elsewhere. `data` on the prop parameterises them.
import * as THREE from '../../../vendor/three.module.min.js';
import * as A from './arch.js';
import * as Pt from './paint.js';
import { starPts } from './geo.js';

export const MODELS = {};
const PI = Math.PI;
// def(name, height, (G, data, S) => {}, extra?) ; extra(obj, data, S, prop) may add moving parts.
export function def(name, h, geo, extra) { const f = (S, p = {}) => { const d = p.data || {}, o = S.make(G => geo(G, d, S)); if (extra) extra(o, d, S, p); return o; }; f.geo = geo; f.h = h; MODELS['c-' + name] = f; return f; }
export function custom(name, h, make) { make.h = h; make.geo = () => {}; MODELS['c-' + name] = (S, p = {}) => make(S, p.data || {}, p); Object.assign(MODELS['c-' + name], { h, geo: () => {} }); }
// Build a model for a live prop. The view takes the object's scale as the prop's starting scale.
export function makeProp(name, S, p) { const f = MODELS[name]; if (!f) return null; const o = f(S, p); if (p?.scale && p.scale !== 1) o.scale.setScalar(p.scale); return o; }
const part = (o, S, fn, x = 0, y = 0, z = 0) => { const m = S.make(fn); m.position.set(x, y, z); o.add(m); return m; };
const flat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });

// ---- markers
let ringG, discG;
function marker(color, op) {
  ringG ||= new THREE.RingGeometry(0.82, 1, 32).rotateX(-PI / 2); discG ||= new THREE.CircleGeometry(0.82, 32).rotateX(-PI / 2);
  const o = new THREE.Group(), a = new THREE.Mesh(ringG, flat(color, op)), b = new THREE.Mesh(discG, flat(color, op * 0.3)); o.add(a, b); a.renderOrder = b.renderOrder = 3;
  let t = 0; o.userData.update = dt => { t += dt; b.scale.setScalar(0.6 + 0.4 * ((t * 1.5) % 1)); }; return o;
}
custom('warn', 0.05, () => marker('#ff3a2a', 0.85));
custom('spot', 0.05, () => marker('#ffd040', 0.6));
custom('none', 0.1, () => new THREE.Group());
def('ring', 2.4, (G, d) => G.rot(0, 1.3, 0, PI / 2, 0, 0, () => G.ring('e' + (d.color || '#ffc830'), 0, 0, 0, 1.2, 0.1, { seg: 28 })));
def('airring', 0, G => G.rot(0, 0.8, 0, PI / 2, 0, 0, () => { G.ring('e#ffc830', 0, 0, 0, 2.2, 0.16, { seg: 28 }); }));
def('star', 1, (G, d) => G.extrude('e' + (d.color || '#ffd040'), starPts(0.45), 0.15, 0, 0.5, 0, { b: 0.03 }), spin);
def('heart', 0.8, G => { const p = []; for (let i = 0; i < 24; i++) { const t = i / 24 * PI * 2; p.push([16 * Math.sin(t) ** 3 / 40, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 40]); } G.extrude('e#ff4a7a', p.reverse(), 0.14, 0, 0.45, 0, { b: 0.04 }); }, spin);
def('gem', 0.8, (G, d) => G.lathe('e' + (d.color || '#60d0ff'), 0, 0.1, 0, [[0, 0], [0.3, 0.35], [0.2, 0.5], [0, 0.5]], { seg: 6, flat: true }), spin);
function spin(o) { const c = o.children[0]; if (!c) return; let t = Math.random(); o.userData.update = dt => { t += dt; for (const m of o.children) m.rotation.y = t * 2.5; }; }
def('rock', 1.2, (G, d) => A.rock(G, 0, 0, 0, 0.9, d.color ? 'r' + d.color : 'r#7a7068', 0.8));
def('log', 0.8, G => { G.rod('w#6a4a30', [-1.2, 0.35, 0], [1.2, 0.35, 0], 0.35, { seg: 10 }); });
def('hay', 1, G => { G.rot(0, 0.6, 0, 0, 0, PI / 2, () => G.cyl('c#d8b860', 0, -0.6, 0, 0.6, 1.2, { bottom: true, seg: 14 })); });
def('crate', 1, G => A.crate(G, 0, 0, 0, 1));
def('barrel', 1, G => A.barrel(G, 0, 0, 0));
def('crates', 2, G => { A.crate(G, -0.5, 0, 0, 1, 0.1); A.crate(G, 0.55, 0, 0.1, 1, -0.2); A.crate(G, 0, 1, 0, 0.9, 0.4); });

// ---- food and small things
def('tomato', 0.2, G => { G.ball('g#d82818', 0, 0.1, 0, 0.12, 0.1, 0.12, { seg: 10 }); G.cyl('f#3a7a20', 0, 0.19, 0, 0.05, 0.02, { seg: 5 }); });
def('cabbage', 0.3, G => G.ball('l#8ab850', 0, 0.16, 0, 0.17, 0.16, 0.17, { seg: 10, lump: 0.1 }));
def('pie', 0.15, G => { G.cyl('k#d8a050', 0, 0, 0, 0.18, 0.08, { r2: 0.22, seg: 14, bottom: true }); G.dome('k#f8f0e0', 0, 0.08, 0, 0.2, 0.08); G.ball('g#c01030', 0, 0.17, 0, 0.035); });
def('cupcake', 0.3, (G, d) => { G.cyl('k#c88850', 0, 0, 0, 0.1, 0.13, { r2: 0.14, seg: 12, bottom: true }); G.lathe('k' + (d.color || '#f4a0c4'), 0, 0.13, 0, [[0.15, 0], [0.13, 0.06], [0.09, 0.1], [0.05, 0.14], [0, 0.18]], { seg: 12 }); G.ball('g#d01030', 0, 0.32, 0, 0.035); });
def('cake', 0.6, (G, d, S) => { A.cake(G, 0, 0, 0, 1, 'k' + (d.color || '#f8e8f0')); if (d.candles) for (let i = 0; i < 5; i++) A.candle(G, Math.sin(i * 1.26) * 0.09, 0.54, Math.cos(i * 1.26) * 0.09, 0.1); });
def('ham', 0.35, G => { G.ball('k#b8603a', 0, 0.18, 0, 0.26, 0.18, 0.18, { seg: 12 }); G.rod('f#f0e8d8', [0.2, 0.2, 0], [0.4, 0.26, 0], 0.035); G.ball('f#f0e8d8', 0.41, 0.26, 0, 0.055); });
def('drumstick', 0.3, G => { G.ball('k#b86a28', 0, 0.14, 0, 0.13, 0.14, 0.13, { seg: 10 }); G.cyl('f#f4ecd8', 0, 0.24, 0, 0.025, 0.14, { seg: 6 }); G.ball('f#f4ecd8', 0, 0.39, 0, 0.045); });
def('donut', 0.15, G => { G.ring('k#d8a060', 0, 0.07, 0, 0.12, 0.06, { seg: 14 }); G.ring('k#f08ab8', 0, 0.1, 0, 0.12, 0.05, { seg: 14 }); });
def('bottle', 0.35, (G, d) => A.bottle(G, 0, 0, 0, d.color || '#2a5a2a', 1.3));
def('champagne', 0.5, G => { A.bottle(G, 0, 0, 0, '#1a3a22', 1.6); G.cyl('m#d8b040', 0, 0.38, 0, 0.03, 0.14, { seg: 8 }); G.cyl('f#f0e8d0', 0, 0.08, 0, 0.075, 0.14, { seg: 10, open: true }); });
def('mug', 0.2, G => G.at(0, 0, 0, 0, () => A.mug(G, 0, 0, 0), 1.6));
def('fizz', 0.3, G => { G.lathe('g#f0f0ff', 0, 0, 0, [[0.06, 0], [0.01, 0.02], [0.01, 0.12], [0.1, 0.22]], { seg: 10 }); G.cyl('e#ff9a60', 0, 0.2, 0, 0.085, 0.02, { seg: 10 }); G.cone('c#ff60a0', 0.05, 0.3, 0, 0.07, 0.04, { seg: 8 }); G.cyl('f#ffffff', 0.05, 0.2, 0, 0.005, 0.1, { seg: 4 }); });
def('stream', 0.5, (G, d) => G.cyl('g' + (d.color || '#a0602a'), 0, 0, 0, 0.018, 0.5, { r2: 0.025, seg: 6 }));
def('teacup', 0.12, G => { G.cyl('g#f8f8ff', 0, 0, 0, 0.1, 0.012, { seg: 12 }); G.lathe('g#f8f8ff', 0, 0.01, 0, [[0.03, 0], [0.06, 0.04], [0.065, 0.08]], { seg: 12 }); G.cyl('g#8a5020', 0, 0.08, 0, 0.058, 0.005, { seg: 10 }); G.cyl('g#3060b0', 0, 0.06, 0, 0.064, 0.012, { seg: 12, open: true }); });
def('teapot', 0.3, G => { G.ball('g#f4f4ff', 0, 0.13, 0, 0.15, 0.13, 0.15, { seg: 12 }); G.ball('g#3060b0', 0, 0.27, 0, 0.03); G.tube('g#f4f4ff', [[0.12, 0.1, 0], [0.2, 0.14, 0], [0.24, 0.22, 0]], 0.025); G.tube('g#f4f4ff', [[-0.12, 0.2, 0], [-0.22, 0.15, 0], [-0.12, 0.07, 0]], 0.018); });
def('gourd', 0.35, G => { G.lathe('k#c8b060', 0, 0, 0, [[0.05, 0], [0.11, 0.08], [0.09, 0.16], [0.05, 0.21], [0.06, 0.26], [0.03, 0.3]], { seg: 12 }); G.lathe('k#e8b080', 0, 0.3, 0, [[0.035, 0], [0.02, 0.04], [0.015, 0.08], [0, 0.09]], { seg: 8 }); });
def('diaper', 0.15, G => { G.ball('c#f4f0e4', 0, 0.07, 0, 0.2, 0.08, 0.16, { seg: 10 }); G.ball('m#c0c0c8', 0.1, 0.12, 0.1, 0.02); });
def('rattle', 0.3, G => { G.cyl('w#c08040', 0, 0, 0, 0.02, 0.18, { seg: 6 }); G.ball('g#e85a8a', 0, 0.24, 0, 0.08); });
def('onion', 0.25, G => { G.onion('k#d8b070', 0, 0, 0, 0.12, 0.24, { seg: 10 }); G.cyl('f#5a9a30', 0, 0.22, 0, 0.015, 0.12, { seg: 5 }); });
def('eyeball', 0.2, G => { G.ball('g#f8f4f0', 0, 0.1, 0, 0.1); G.ball('g#3a80c0', 0, 0.1, 0.085, 0.045, 0.045, 0.02); G.ball('g#000000', 0, 0.1, 0.1, 0.022, 0.022, 0.01); });
def('worm', 0.15, G => G.tube('k#d88a8a', [[-0.15, 0.04, 0], [-0.07, 0.1, 0.03], [0, 0.04, 0], [0.07, 0.1, -0.03], [0.15, 0.05, 0]], 0.03, { cap: true }));
def('slug', 0.12, G => { G.ball('g#8a9a40', 0, 0.06, 0, 0.07, 0.06, 0.18); for (const s of [-1, 1]) G.rod('g#8a9a40', [s * 0.03, 0.08, 0.14], [s * 0.05, 0.16, 0.18], 0.01); });
def('gumdrop', 0.3, (G, d) => G.lathe('k' + (d.color || '#a040c0'), 0, 0, 0, [[0.16, 0], [0.16, 0.08], [0.12, 0.2], [0.06, 0.26], [0, 0.27]], { seg: 12 }));
def('lolly', 1, (G, d) => { G.cyl('f#ffffff', 0, 0, 0, 0.03, 0.7, { seg: 6 }); G.rot(0, 0.9, 0, PI / 2, 0, 0, () => { G.cyl('g' + (d.color || '#e83a6a'), 0, -0.05, 0, 0.3, 0.1, { seg: 18, bottom: true }); for (const s of [-1, 1]) for (const r of [0.1, 0.2]) G.ring('g#ffffff', 0, s * 0.05, 0, r, 0.025, { seg: 16 }); }); });
def('bowl', 0.3, G => { G.lathe('w#7a5030', 0, 0, 0, [[0, 0], [0.2, 0], [0.35, 0.15], [0.4, 0.28], [0.36, 0.28], [0.3, 0.15], [0, 0.06]], { seg: 16 }); G.disc('g#7a8a30', 0, 0.22, 0, 0.34); });
def('vase', 0.8, (G, d) => A.vase(G, 0, 0, 0, 1, 'g' + (d.color || '#e8e4f0'), d.flowers === false ? null : ['#e85a7a', '#f4f0f0']));
def('bouquet', 0.6, G => { G.lathe('c#f0e8f0', 0, 0, 0, [[0.03, 0], [0.2, 0.4], [0, 0.4]], { seg: 10 }); A.bouquet(G, 0, 0.35, 0, 0.25); });
def('gift', 0.6, (G, d) => A.gift(G, 0, 0, 0, d.s || 0.6, d.color || '#e88aa8', d.ribbon || '#fff4f4', 0, d.h));
// A gift whose lid flies off and sides fall open as state goes 0 -> 1.
custom('biggift', 1.4, (S, d) => {
  const o = new THREE.Group(), s = d.s || 1.3, col = 'c' + (d.color || '#a8c8e8'), rib = 'c' + (d.ribbon || '#8a50b0'), sides = [];
  for (let i = 0; i < 4; i++) { const piv = new THREE.Group(); piv.rotation.y = i * PI / 2; o.add(piv); const h = new THREE.Group(); h.position.z = s / 2; piv.add(h); part(h, S, G => { G.box(col, 0, 0, 0, s, s, 0.04); G.box(rib, 0, 0, 0, s * 0.16, s, 0.06, { b: 0 }); }); sides.push(h); }
  const lid = part(o, S, G => { G.box(col, 0, 0, 0, s + 0.08, 0.16, s + 0.08); G.box(rib, 0, 0, 0, s * 0.16, 0.17, s + 0.1, { b: 0 }); G.box(rib, 0, 0, 0, s + 0.1, 0.175, s * 0.16, { b: 0 }); for (const k of [-1, 1]) G.ball(rib, k * 0.2, 0.28, 0, 0.22, 0.14, 0.1); }, 0, s, 0);
  o.userData.set = v => { lid.position.set(v * 1.5, s + Math.sin(Math.min(1, v) * PI) * 1.2 - v * s, -v); lid.rotation.z = v * 3; lid.visible = v < 0.98; for (const h of sides) h.rotation.x = Math.max(0, v - 0.2) / 0.8 * 1.55; };
  return o;
});

// ---- furniture and story props
def('chair', 1, (G, d) => A.chair(G, d.wood || 'w#6a4024', d.seat ? 'c' + d.seat : null));
def('stool', 0.5, G => A.stool(G));
def('table', 0.8, (G, d) => A.table(G, d.w || 1.8, d.d || 1, 0.8, 'w#7a4a28', { cloth: d.cloth && 'c' + d.cloth, turned: true }));
def('rtable', 0.8, (G, d) => A.roundTable(G, d.r || 0.7, 0.78, 'w#6a4024', { cloth: d.cloth && 'c' + d.cloth }));
def('buffet', 1.2, (G, d) => { A.table(G, d.w || 3, 1.1, 0.85, 'w#6a4024', { cloth: 'c#f4f0e8', drop: 0.7 }); A.food(G, 0, 0.87, 0, (d.w || 3) - 0.3, 0.9, d.seed || 3); });
def('sofa', 1, (G, d) => A.sofa(G, d.w || 2.2, 'c' + (d.color || '#b08a78')));
def('armchair', 1, (G, d) => A.sofa(G, 1.2, 'c' + (d.color || '#8a5a3a')));
def('throne', 2.4, (G, d) => A.throne(G, 'c' + (d.color || '#a01c2c')));
def('shelf', 2.4, (G, d) => A.shelf(G, 1.8, 2.4, 0.45, 'w#5a3820', 'books', d.seed || 3));
def('dresser', 1.1, G => { G.box('w#7a4a30', 0, 0.1, 0, 1.6, 0.95, 0.7); G.box('w#6a3a24', 0, 1.05, 0, 1.7, 0.07, 0.78); for (let i = 0; i < 3; i++) { G.box('w#8a5a38', 0, 0.18 + i * 0.29, 0.36, 1.4, 0.24, 0.03); for (const s of [-1, 1]) G.ball('m#d0a040', s * 0.4, 0.3 + i * 0.29, 0.4, 0.03); } for (const i of [-1, 1]) for (const j of [-1, 1]) G.cyl('w#5a3420', i * 0.7, 0, j * 0.28, 0.04, 0.1, { seg: 6 }); });
def('chest', 0.7, G => { G.box('w#6a4024', 0, 0, 0, 1, 0.5, 0.6); G.rot(0, 0.5, 0, 0, 0, PI / 2, () => G.lathe('w#7a4a2a', 0, -0.5, 0, [[0, 0], [0.3, 0], [0.3, 1], [0, 1]], { a0: PI, a1: PI * 2, seg: 8 })); for (const s of [-0.35, 0.35]) G.box('m#c89838', s, 0, 0, 0.06, 0.52, 0.62, { b: 0 }); G.box('m#c89838', 0, 0.38, 0.31, 0.12, 0.14, 0.04); });
def('suitcase', 0.5, (G, d) => { G.box('c' + (d.color || '#7a4a2a'), 0, 0, 0, 0.8, 0.5, 0.28, { b: 0.04 }); for (const s of [-0.22, 0.22]) G.box('c#3a2414', s, 0, 0, 0.06, 0.51, 0.3, { b: 0 }); G.tube('c#3a2414', [[-0.1, 0.5, 0], [0, 0.6, 0], [0.1, 0.5, 0]], 0.02); });
def('sack', 0.7, G => { G.ball('c#b09870', 0, 0.3, 0, 0.3, 0.34, 0.26, { lump: 0.08 }); G.cone('c#b09870', 0, 0.58, 0, 0.1, 0.16); });
def('sword', 1.1, (G, d) => { G.box('m#d0d4dc', 0, 0.3, 0, 0.07, d.len || 0.9, 0.015, { top: [0.3, 1] }); G.box('m#d0a040', 0, 0.26, 0, 0.3, 0.05, 0.06); G.cyl('c#4a2a1a', 0, 0.05, 0, 0.025, 0.22, { seg: 6 }); G.ball('m#d0a040', 0, 0.04, 0, 0.04); });
def('crown', 0.25, G => { G.lathe('m#e0b040', 0, 0, 0, [[0.14, 0], [0.16, 0.12], [0.15, 0.12], [0.13, 0]], { seg: 16 }); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; G.cone('m#e0b040', Math.sin(a) * 0.15, 0.11, Math.cos(a) * 0.15, 0.035, 0.12, { seg: 5 }); G.ball(i % 2 ? 'g#c01030' : 'g#2050c0', Math.sin(a) * 0.155, 0.06, Math.cos(a) * 0.155, 0.022, 0.022, 0.022, { seg: 6 }); } });
def('buckle', 0.2, G => { G.box('m#e0b040', 0, 0, 0, 0.22, 0.16, 0.04); G.box('m#8a6020', 0, 0.04, 0.01, 0.12, 0.08, 0.04); });
def('wig', 0.5, G => { G.ball('c#ece8f0', 0, 0.25, 0, 0.24, 0.26, 0.24); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) G.ball('c#e0dce8', s * 0.24, 0.08 + i * 0.12, 0, 0.09, 0.07, 0.16, { seg: 8 }); });
def('skewer', 0.8, G => { G.cyl('w#c8a070', 0, 0, 0, 0.012, 0.9, { seg: 5 }); for (let i = 0; i < 4; i++) G.ball(i % 2 ? 'k#f08a60' : 'k#60a040', 0, 0.4 + i * 0.12, 0, 0.05, 0.05, 0.05, { seg: 6 }); G.cone('E#ff8020', 0, 0.8, 0, 0.08, 0.3, { seg: 6 }); });
def('plank', 0.1, (G, d) => G.box('w#8a6038', 0, 0, 0, d.w || 0.5, 0.08, d.len || 3));
def('shieldcrest', 3, G => { const p = [[-1.3, 3], [1.3, 3], [1.3, 1.5], [0.9, 0.6], [0, 0], [-0.9, 0.6], [-1.3, 1.5]]; G.extrude('m#d0a040', p, 0.25, 0, 0, 0, { b: 0.05 }); G.extrude('w#8a1c28', p.map(([x, y]) => [x * 0.82, 0.3 + y * 0.82]), 0.3); G.extrude('m#e8c050', starPts(0.7, 0.3, 8), 0.36, 0, 1.7, 0); });
def('paper', 0.6, (G, d, S) => { const m = S.painted(256, 320, d.draw || newsDraw(d.title || 'Royal Gazette', d.head || 'KING UNWELL', d.sub || 'Ogre steps in'), { double: true }); G.card(m, 0, 0, 0, 0.5, 0.62); });
export const newsDraw = (title, head, sub) => (x, w, h, r) => {
  Pt.parchment('', '', { bg: '#e4dccb' })(x, w, h, r);
  Pt.fit(x, title, w / 2, h * 0.08, w * 0.9, h * 0.09, { color: '#1a1410' }); x.fillStyle = '#1a1410'; x.fillRect(w * 0.05, h * 0.14, w * 0.9, 3);
  Pt.lines(x, head, w / 2, h * 0.23, w * 0.88, h * 0.1, { color: '#1a1410' });
  x.save(); x.translate(w * 0.15, h * 0.32); x.beginPath(); x.rect(0, 0, w * 0.7, h * 0.36); x.clip(); Pt.portrait({ ogre: true, skin: '#9aa070', bald: true, cloth: '#6a6458', bg: ['#b0aa9a', '#807a70'], crown: true })(x, w * 0.7, h * 0.36, r); x.restore();
  Pt.fit(x, sub, w / 2, h * 0.74, w * 0.86, h * 0.06, { color: '#2a2018', font: Pt.BODY });
  x.fillStyle = 'rgba(30,25,20,0.5)'; for (let i = 0; i < 6; i++) for (let c = 0; c < 3; c++) x.fillRect(w * (0.08 + c * 0.29), h * (0.8 + i * 0.028), w * 0.25, h * 0.012);
};
def('sign', 1, (G, d, S) => { const w = d.w || 1.6, h = d.h || 0.8; G.box('w#5a3a20', 0, 0, -0.04, w + 0.1, h + 0.1, 0.06); G.card(S.painted(384, 384 * h / w, Pt.sign(d.text || 'Hello', d)), 0, 0.05, 0, w, h); if (d.post) G.box('w#5a3a20', 0, -d.post, -0.1, 0.1, d.post + h, 0.08); });
def('scroll', 0.5, G => { G.box('f#e8d8b0', 0, 0.05, 0, 0.36, 0.45, 0.01, { b: 0 }); for (const y of [0.05, 0.5]) G.rod('f#d8c498', [-0.21, y, 0], [0.21, y, 0], 0.035); for (let i = 0; i < 6; i++) G.box('f#5a4030', 0, 0.12 + i * 0.055, 0.008, 0.26, 0.012, 0.005, { b: 0 }); });
def('book', 0.1, (G, d) => { G.box('c' + (d.color || '#7a2020'), 0, 0, 0, 0.3, 0.08, 0.4); G.box('f#f0e8d0', 0.01, 0.012, 0, 0.29, 0.056, 0.37, { b: 0 }); });
def('key', 0.4, G => { G.rot(0, 0.35, 0, PI / 2, 0, 0, () => G.ring('m#e8b840', 0, 0, 0, 0.09, 0.025)); G.cyl('m#e8b840', 0, 0, 0, 0.02, 0.27, { seg: 6 }); G.box('m#e8b840', 0.05, 0.02, 0, 0.08, 0.04, 0.03); G.box('m#e8b840', 0.04, 0.09, 0, 0.06, 0.03, 0.03); }, spin);
def('purse', 0.3, G => { G.ball('c#8a5a30', 0, 0.13, 0, 0.15, 0.13, 0.13); G.cone('c#8a5a30', 0, 0.22, 0, 0.08, 0.1); G.ring('m#e0b040', 0, 0.24, 0, 0.05, 0.012); });
def('torch', 0.7, G => { G.cyl('w#5a3a20', 0, 0, 0, 0.03, 0.55, { r2: 0.045, seg: 6 }); G.cyl('c#3a2a20', 0, 0.5, 0, 0.06, 0.12, { seg: 8 }); G.lathe('E#ff9020', 0, 0.6, 0, [[0.06, 0], [0.09, 0.1], [0, 0.35]], { seg: 8 }); });
def('lantern', 0.5, G => { G.cyl('m#2a2a2e', 0, 0, 0, 0.13, 0.05, { seg: 6 }); G.cyl('E#ffb050', 0, 0.05, 0, 0.09, 0.25, { seg: 6 }); G.cone('m#2a2a2e', 0, 0.3, 0, 0.15, 0.14, { seg: 6 }); for (let i = 0; i < 4; i++) G.cyl('m#2a2a2e', Math.sin(i * 1.57) * 0.11, 0.05, Math.cos(i * 1.57) * 0.11, 0.012, 0.26, { seg: 4 }); });
custom('switch', 1.2, S => { const o = S.make(G => G.box('m#4a4440', 0, 0, 0, 0.5, 0.3, 0.6)); const h = part(o, S, G => { G.cyl('w#6a4024', 0, 0, 0, 0.04, 0.9, { seg: 6 }); G.ball('g#c02020', 0, 0.95, 0, 0.09); }, 0, 0.25, 0); h.rotation.x = -0.6; o.userData.set = v => { h.rotation.x = -0.6 + v * 1.2; }; return o; });
custom('crank', 1.2, S => { const o = S.make(G => { G.box('w#5a3a20', 0, 0, 0, 0.3, 1, 0.3); G.box('w#5a3a20', 0, 0, 0, 0.8, 0.12, 0.8); }); const w = part(o, S, G => G.rot(0, 0, 0, PI / 2, 0, 0, () => { G.ring('m#6a6460', 0, 0, 0, 0.4, 0.04, { seg: 16 }); for (let i = 0; i < 4; i++) G.box('m#6a6460', 0, -0.02, 0, 0.8, 0.04, 0.04, { ry: i * PI / 4 }); }), 0, 1, 0.2); o.userData.set = v => { w.rotation.z = v * PI * 4; }; return o; });
def('bucket', 0.4, G => { G.lathe('w#8a6038', 0, 0, 0, [[0, 0], [0.16, 0], [0.21, 0.36], [0.19, 0.36], [0.15, 0.05], [0, 0.05]], { seg: 12 }); G.disc('g#4a80b0', 0, 0.3, 0, 0.185); });
def('pillow', 0.2, (G, d) => G.ball('c' + (d.color || '#f0ece4'), 0, 0.1, 0, 0.35, 0.11, 0.25, { seg: 10 }));
def('balloons', 2.6, (G, d) => { const cols = d.cols || ['#f08ab0', '#8ac0f0', '#f8e080', '#b8e0a0', '#d0a0f0']; for (let i = 0; i < 6; i++) { const a = i * 1.05, x = Math.sin(a) * 0.35, z = Math.cos(a) * 0.35, y = 1.9 + (i % 3) * 0.3; G.ball('g' + cols[i % cols.length], x, y, z, 0.24, 0.29, 0.24, { seg: 12 }); G.rod('f#ffffff', [0, 0.2, 0], [x, y - 0.28, z], 0.006, { seg: 3 }); } G.box('m#d0a040', 0, 0, 0, 0.2, 0.2, 0.2); }, o => { let t = 0; o.userData.update = dt => { t += dt; o.children.forEach(c => { c.rotation.z = Math.sin(t * 1.3) * 0.04; }); }; });
def('balloon', 0.6, (G, d) => { G.ball('g' + (d.color || '#f05a8a'), 0, 0.35, 0, 0.26, 0.32, 0.26, { seg: 12 }); G.cone('g' + (d.color || '#f05a8a'), 0, 0, 0, 0.04, 0.06, { seg: 6 }); });
def('wreath', 0.2, G => { for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; G.ball(i % 2 ? 'l#4a8a34' : 'k' + ['#e84a6a', '#f8f0f0', '#f0a0c0'][i % 3], Math.sin(a) * 0.24, 0.08, Math.cos(a) * 0.24, 0.08, 0.07, 0.08, { seg: 6 }); } });
def('scoop', 0.9, G => { G.cyl('w#c8a070', 0, 0.15, 0, 0.02, 0.8, { seg: 6 }); G.box('g#e86a9a', 0, 0, 0.08, 0.24, 0.03, 0.24); G.box('g#e86a9a', 0, 0, -0.04, 0.24, 0.18, 0.03); });
def('pram', 1.2, (G, d) => pram(G, d));
export function pram(G, d = {}) {
  const body = 'w' + (d.color || '#8a6a48'), hood = 'c' + (d.hood || '#c8b898');
  G.lathe(body, 0, 0.45, 0, [[0, 0], [0.3, 0.02], [0.38, 0.2], [0.4, 0.4], [0.37, 0.4], [0.34, 0.2], [0, 0.15]], { sz: 1.4, seg: 16 });
  G.surf(hood, 10, 6, (u, v) => { const a = u * PI, b = v * PI * 0.55; return [Math.cos(a) * 0.4, 0.85 + Math.sin(a) * Math.cos(b) * 0.45, -0.1 - Math.sin(a) * Math.sin(b) * 0.48]; }, { flip: true });
  G.surf(hood, 10, 6, (u, v) => { const a = u * PI, b = v * PI * 0.55; return [Math.cos(a) * 0.4, 0.85 + Math.sin(a) * Math.cos(b) * 0.45, -0.1 - Math.sin(a) * Math.sin(b) * 0.48]; });
  for (const i of [-1, 1]) for (const j of [-1, 1]) G.rot(i * 0.4, 0.22, j * 0.35, 0, 0, PI / 2, () => { G.ring('m#2a2a2e', 0, 0, 0, 0.2, 0.025, { seg: 14 }); G.box('m#2a2a2e', 0, -0.01, 0, 0.4, 0.02, 0.02, { b: 0 }); G.box('m#2a2a2e', 0, -0.01, 0, 0.02, 0.02, 0.4, { b: 0 }); });
  for (const i of [-1, 1]) G.rod('m#2a2a2e', [i * 0.3, 0.22, 0], [i * 0.3, 0.6, 0], 0.02);
  G.tube('m#2a2a2e', [[-0.3, 0.7, -0.5], [-0.3, 1.05, -0.85], [0.3, 1.05, -0.85], [0.3, 0.7, -0.5]], 0.02, { smooth: false });
  if (d.blanket) G.ball('c#e8e0f0', 0, 0.85, 0.15, 0.36, 0.12, 0.4);
}
def('blanket', 0.3, (G, d) => G.ball('c' + (d.color || '#d8c8e0'), 0, 0.1, 0, d.w || 0.4, d.h || 0.2, d.d || 0.5, { lump: 0.1 }));
def('crib', 1, G => { const w = 'w#8a5a34'; G.box(w, 0, 0.3, 0, 1.6, 0.08, 0.9); G.box('c#e8e0c8', 0, 0.38, 0, 1.5, 0.1, 0.8); for (const i of [-1, 1]) for (const j of [-1, 1]) G.box(w, i * 0.8, 0, j * 0.45, 0.08, 1.05, 0.08); for (const j of [-1, 1]) { G.box(w, 0, 0.95, j * 0.45, 1.6, 0.06, 0.06); for (let k = 1; k < 10; k++) G.box(w, -0.8 + k * 0.16, 0.35, j * 0.45, 0.03, 0.6, 0.03, { b: 0 }); } for (const i of [-1, 1]) G.box(w, i * 0.8, 0.35, 0, 0.05, 0.65, 0.9); });
def('pot', 0.9, (G, d) => { G.lathe('m#2e2c30', 0, 0, 0, [[0, 0.05], [0.35, 0.08], [0.55, 0.4], [0.48, 0.75], [0.52, 0.8], [0.45, 0.8], [0.45, 0.6]], { seg: 18 }); G.disc('g' + (d.color || '#6a8a40'), 0, 0.68, 0, 0.46); });
def('shoebox', 0.3, (G, d, S) => { G.box('c#b08a60', 0, 0, 0, 0.5, 0.22, 0.8); G.box('c#c09a70', 0, 0.18, 0, 0.53, 0.07, 0.83); G.box('c#6a2a6a', 0, 0, 0, 0.54, 0.26, 0.08, { b: 0 }); A.bouquet(G, 0, 0.22, 0, 0.14, ['#ffffff', '#f0e0f0']); });
def('lilypad', 0.05, G => G.lathe('k#4a7a34', 0, 0, 0, [[0.7, 0], [0.7, 0.03], [0, 0.03]], { a0: 0.2, a1: 6.1, seg: 16 }));
def('lilybed', 1.2, G => lilybed(G));
export function lilybed(G) {
  G.box('w#4a2a1a', 0, 0, 0, 2.2, 0.7, 1.6, { b: 0.05 }); G.box('m#c89838', 0, 0.62, 0, 2.3, 0.08, 1.7);
  G.box('g#2a4a40', 0, 0.7, 0, 2.0, 0.02, 1.4, { b: 0 });
  G.cyl('k#4a7a30', 0, 0.72, 0, 0.75, 0.05, { seg: 20 });
  for (let i = 0; i < 9; i++) { const a = PI + (i - 4) * 0.33; G.rot(Math.sin(a) * 0.3, 0.75, Math.cos(a) * 0.3, 0.35 + (i % 2) * 0.35, a, 0, () => G.ball(i % 2 ? 'k#f4eef4' : 'k#e8dcec', 0, 0.4, 0, 0.16, 0.42, 0.05, { seg: 10 })); }
  G.ball('k#5a8a38', 0, 0.82, 0.3, 0.5, 0.1, 0.35);
  for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) G.rot(s * 0.85, 0.72, 0.45 - (s > 0 ? 0.9 : 0), 0.7, i, 0, () => G.ball('e#ffd890', 0, 0.12, 0, 0.05, 0.13, 0.03, { seg: 6 })); }
}
def('fly', 0.1, G => { G.ball('g#151515', 0, 0, 0, 0.025, 0.025, 0.035, { seg: 6 }); for (const s of [-1, 1]) G.ball('g#c8d8e8', s * 0.03, 0.02, 0, 0.03, 0.005, 0.015, { seg: 5 }); });
def('ember', 0.5, (G, d, S) => { G.cyl('r#2a2420', 0, 0, 0, 0.4, 0.02, { seg: 12 }); for (let i = 0; i < 6; i++) G.ball('e#ff5010', Math.sin(i * 2.4) * 0.2, 0.03, Math.cos(i * 2.4) * 0.2, 0.07, 0.04, 0.06, { seg: 6 }); if (!S.mats.placeholder) return; for (let i = 0; i < 5; i++) G.cone(i % 2 ? 'E#ff7010' : 'E#ffb030', Math.sin(i * 2.4) * 0.15, 0, Math.cos(i * 2.4) * 0.15, 0.12, 0.35 + (i % 3) * 0.15, { seg: 6 }); }, flicker);
// Stand-in flames for the placeholder renderer; otherwise the fire emitter does the work.
def('blaze', 2, (G, d, S) => { if (!S.mats.placeholder) return; for (let i = 0; i < 9; i++) G.cone(i % 2 ? 'E#ff6010' : 'E#ffa020', Math.sin(i * 2.4) * 0.5 * (i % 3) / 2, 0, Math.cos(i * 2.4) * 0.5 * (i % 3) / 2, 0.35, 1 + (i % 4) * 0.4, { seg: 7 }); }, flicker);
function flicker(o) { let t = Math.random() * 9; o.userData.update = dt => { t += dt; o.children.forEach((c, i) => { c.scale.set(1 + Math.sin(t * 13 + i) * 0.08, 1 + Math.sin(t * 17 + i * 2) * 0.18, 1 + Math.cos(t * 11) * 0.08); }); }; }
def('puddle', 0.05, (G, d) => G.lathe('g' + (d.color || '#5a7a9a'), 0, 0, 0, [[1, 0], [0.95, 0.02], [0, 0.02]], { seg: 18, sz: 0.8 }));
def('mudball', 0.4, G => G.ball('g#5a3a20', 0, 0.2, 0, 0.22, 0.2, 0.22, { lump: 0.15, seg: 10 }));
def('goo', 0.4, G => G.ball('g#a8c040', 0, 0.2, 0, 0.22, 0.2, 0.22, { lump: 0.15, seg: 10 }));
def('broom', 0.4, G => broom(G, 2.6));
export function broom(G, L = 2.6, y = 0) { G.rod('w#6a4424', [0, y, -L / 2], [0, y, L / 2], 0.04 * L / 2.6 + 0.01); G.rot(0, y, -L / 2 + L * 0.1, -PI / 2, 0, 0, () => G.lathe('c#c8a050', 0, 0, 0, [[0.05, 0], [0.12 * L / 2.6, L * 0.08], [0.2 * L / 2.6, L * 0.3], [0, L * 0.3]], { seg: 10 })); }
def('bigbroom', 1, G => broom(G, 7));
// A loose rope net draped over a mound, with weighted corners.
def('net', 6, G => {
  const n = 14, R = 6.5, P = (i, j) => { const x = (i / n * 2 - 1) * R, z = (j / n * 2 - 1) * R, d = Math.hypot(x, z) / R, y = Math.max(0, 6.2 * (1 - d * d * 1.1)) + Math.sin(i * 1.3 + j) * 0.12, k = 1 - 0.25 * Math.max(0, 1 - d); return [x * k, y, z * k]; };
  for (let i = 0; i <= n; i++) { G.tube('c#7a6040', Array.from({ length: n + 1 }, (_, j) => P(i, j)), 0.06, { seg: 3, steps: n }); G.tube('c#7a6040', Array.from({ length: n + 1 }, (_, j) => P(j, i)), 0.06, { seg: 3, steps: n }); }
  for (const [i, j] of [[0, 0], [n, 0], [0, n], [n, n]]) G.ball('m#3a3a40', ...P(i, j), 0.4);
});
def('canopy', 3, G => { for (let i = 0; i < 7; i++) G.ball(i % 2 ? 'l#4a7a30' : 'l#5a8a38', Math.sin(i * 0.9) * (i ? 1.8 : 0), 1 + (i ? 0 : 0.8), Math.cos(i * 0.9) * (i ? 1.8 : 0), 1.6, 1.1, 1.6, { lump: 0.15, seed: i, shade: true }); });
def('pumpkinbomb', 0.6, G => { for (let i = 0; i < 6; i++) G.ball('k#e87818', Math.sin(i) * 0.1, 0.28, Math.cos(i) * 0.1, 0.24, 0.26, 0.24, { seg: 8 }); G.cyl('w#4a5a20', 0, 0.5, 0, 0.04, 0.14, { seg: 5 }); G.ball('E#ffc040', 0, 0.68, 0, 0.05); });
def('letters', 0.1, G => { for (let i = 0; i < 5; i++) G.box('f#f0e8d8', (i % 2) * 0.05, i * 0.015, 0, 0.3, 0.012, 0.2, { ry: i * 0.4, b: 0 }); G.box('f#c02030', 0.1, 0.08, 0.05, 0.06, 0.005, 0.06, { b: 0 }); });
def('cart', 1.4, G => cart(G));
export function cart(G, load = true) {
  G.box('w#8a6038', 0, 0.6, 0, 1.5, 0.1, 2.4); for (const s of [-1, 1]) { G.box('w#7a5030', s * 0.72, 0.7, 0, 0.06, 0.4, 2.4); G.rot(s * 0.85, 0.5, 0, 0, 0, PI / 2, () => { G.ring('w#5a3a20', 0, 0, 0, 0.48, 0.05, { seg: 16 }); for (let i = 0; i < 4; i++) G.box('w#5a3a20', 0, -0.02, 0, 0.95, 0.04, 0.04, { ry: i * PI / 4, b: 0 }); }); G.rod('w#6a4424', [s * 0.5, 0.65, 1.2], [s * 0.4, 0.8, 2.6], 0.04); }
  for (const s of [-1, 1]) G.box('w#7a5030', 0, 0.7, s * 1.18, 1.5, 0.4, 0.06);
  if (load) for (let i = 0; i < 12; i++) G.ball('k' + ['#c82020', '#e8a020', '#70a030'][i % 3], ((i % 4) - 1.5) * 0.32, 0.95 + (i % 2) * 0.08, (Math.floor(i / 4) - 1) * 0.6, 0.2, 0.18, 0.2, { seg: 8 });
}
def('wheel', 1.2, G => G.rot(0, 0.6, 0, 0, 0, PI / 2, () => { G.ring('w#4a3020', 0, 0, 0, 0.58, 0.06, { seg: 18 }); for (let i = 0; i < 5; i++) G.box('w#4a3020', 0, -0.03, 0, 1.15, 0.06, 0.05, { ry: i * PI / 5, b: 0 }); }));
def('carriage', 3, (G, d) => carriage(G, d));
export function carriage(G, d = {}) {
  const body = 'w' + (d.color || '#5a1a2a'), gold = 'm#d0a040';
  G.box(body, 0, 0.8, 0, 1.8, 1.5, 2.4, { b: 0.12 }); G.box(gold, 0, 1.4, 0, 1.84, 0.08, 2.44, { b: 0 }); G.box('g#1a2030', 0, 1.6, 0, 1.83, 0.5, 1.0, { b: 0 });
  G.lathe(body, 0, 2.3, 0, [[1.1, 0], [0.9, 0.25], [0, 0.4]], { sz: 1.3, seg: 12 }); G.ball(gold, 0, 2.75, 0, 0.12);
  G.box('w#3a2418', 0, 0.6, 0.3, 1.2, 0.15, 3.8); G.box('c#2a1a1a', 0, 1.3, 1.6, 1.3, 0.15, 0.6); G.box('w#3a2418', 0, 0.7, 1.6, 1.2, 0.6, 0.5);
  for (const s of [-1, 1]) for (const [z, r] of [[-0.9, 0.65], [1.3, 0.5]]) G.rot(s * 1.0, r, z, 0, 0, PI / 2, () => { G.ring(gold, 0, 0, 0, r, 0.05, { seg: 18 }); for (let i = 0; i < 5; i++) G.box('w#3a2418', 0, -0.02, 0, r * 2, 0.04, 0.05, { ry: i * PI / 5, b: 0 }); });
  G.rod('w#3a2418', [0, 0.7, 2], [0, 0.9, 4.5], 0.05);
}
def('barricade', 1.4, G => { for (const s of [-1, 1]) { G.beam('w#6a4a2a', [s * 1.4 - 0.4, 0, -0.4], [s * 1.4 + 0.2, 1.3, 0.2], 0.12); G.beam('w#6a4a2a', [s * 1.4 + 0.4, 0, 0.4], [s * 1.4 - 0.2, 1.3, -0.2], 0.12); } G.box('w#8a6038', 0, 0.8, 0, 3.6, 0.25, 0.08); G.box('w#a03020', 0, 0.4, 0.05, 3.4, 0.2, 0.06); });
def('rope', 0.3, G => { for (let i = 0; i < 4; i++) G.ring('c#b89a68', 0, 0.05 + i * 0.07, 0, 0.3 - i * 0.02, 0.04, { seg: 14 }); });
def('anchor', 1.6, G => { G.cyl('m#3a3c40', 0, 0.1, 0, 0.07, 1.4, { seg: 8 }); G.box('m#3a3c40', 0, 1.2, 0, 0.9, 0.1, 0.1); G.tube('m#3a3c40', [[-0.6, 0.5, 0], [-0.35, 0.15, 0], [0, 0.08, 0], [0.35, 0.15, 0], [0.6, 0.5, 0]], 0.07); G.rot(0, 1.6, 0, PI / 2, 0, 0, () => G.ring('m#3a3c40', 0, 0, 0, 0.13, 0.03)); });
def('cap', 0.3, G => { G.cyl('c#1a1a24', 0, 0, 0, 0.16, 0.12, { seg: 12 }); G.box('c#1a1a24', 0, 0.12, 0, 0.46, 0.025, 0.46, { ry: 0.78 }); G.cyl('c#e8c040', 0.2, -0.02, 0.1, 0.012, 0.15, { seg: 4 }); });
def('podium', 1.3, (G, d) => { G.box('w#6a4024', 0, 0, 0, d.w || 1.1, 1.2, 0.7, { top: [1.1, 1.1] }); G.box('w#5a341c', 0, 1.2, 0, (d.w || 1.1) + 0.25, 0.08, 0.9, { rx: -0.15 }); G.rot(0, 0.75, 0.38, PI / 2, 0, 0, () => G.cyl('m#d0a040', 0, 0, 0, 0.22, 0.04, { seg: 16 })); });
def('cloud', 4, G => { for (let i = 0; i < 6; i++) G.ball('f#f4f4f8', (i - 2.5) * 2.2, Math.sin(i * 1.7) * 0.8, (i % 2) * 1.5, 3 - Math.abs(i - 2.5) * 0.5, 2 - Math.abs(i - 2.5) * 0.3, 2.4, { seg: 10, shade: true }); });
def('shears', 0.8, G => { for (const s of [-1, 1]) G.rot(0, 0.4, 0, 0, 0, s * 0.2, () => { G.box('m#c8ccd4', 0, 0, 0, 0.07, 0.5, 0.015, { top: [0.1, 1] }); G.box('w#a02a20', 0, -0.4, 0, 0.05, 0.4, 0.05); }); });
def('shoe', 0.3, G => { G.ball('g#2a3a8a', 0, 0.1, 0.05, 0.13, 0.1, 0.24); G.box('g#2a3a8a', 0, 0, -0.12, 0.16, 0.1, 0.12); G.box('m#e0b040', 0, 0.17, 0.08, 0.14, 0.04, 0.1); });
def('lipstick', 0.3, G => { G.cyl('m#e0b040', 0, 0, 0, 0.05, 0.16, { seg: 10, bottom: true }); G.cyl('g#c01848', 0, 0.16, 0, 0.038, 0.12, { r2: 0.02, seg: 10 }); });
def('tweezers', 0.5, G => { for (const s of [-1, 1]) G.beam('m#d0b060', [0, 0, 0], [s * 0.05, 0.5, 0], 0.03, 0.015); });
def('tools', 0.1, G => { G.box('c#7a1a20', 0, 0, 0, 1.2, 0.03, 0.6); for (let i = 0; i < 7; i++) { const x = -0.48 + i * 0.16; G.box('w#8a5a30', x, 0.03, 0.12, 0.04, 0.04, 0.25); G.box('m#b8bcc4', x, 0.035, -0.12, 0.05 + (i % 3) * 0.03, 0.02, 0.24); } });
def('ruff', 0.1, G => { for (let i = 0; i < 20; i++) G.rot(0, 0.05, 0, 0, i / 20 * PI * 2, 0, () => G.box('c#f4f0f4', 0, 0, 0.4, 0.14, 0.08, 0.4, { b: 0 })); });

// Models built in Blender (assets/crown/<file>.glb). They load asynchronously into a group.
export const GLB = { loader: null };
export function glbDef(name, h, file = name, extra, o = {}) {
  custom(name, h, (S, d, p) => {
    const g = new THREE.Group();
    g.userData.ready = GLB.loader(S, file, o).then(m => { g.add(m); extra?.(g, d, S, p, m); return g; }).catch(e => console.warn(e));
    return g;
  });
}
glbDef('hobby', 1.4, 'hobby', (g, d, S, p, m) => { if (p.held) m.rotation.x = PI / 2; });
