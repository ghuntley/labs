// Props for Gingy's memories, the catacombs and the occupied town.
import * as THREE from '../../../vendor/three.module.min.js';
import { def, custom, glbDef, GLB } from './models.js';
import * as A from './arch.js';
import * as Pt from './paint.js';
const PI = Math.PI;
const part = (o, S, fn, x = 0, y = 0, z = 0) => { const m = S.make(fn); m.position.set(x, y, z); o.add(m); return m; };
export const SPRINKLES = ['#e84a6a', '#f0c040', '#50b0e0', '#80c050', '#b070d0', '#f8f0f0'];

// ---- candy
// Gingerbread outline, 1 unit tall.
export function cookiePts(n = 1) {
  const R = [[0, 1], [0.1, 0.98], [0.17, 0.92], [0.2, 0.82], [0.17, 0.72], [0.12, 0.66], [0.22, 0.63], [0.36, 0.58], [0.42, 0.52], [0.41, 0.45], [0.35, 0.42], [0.2, 0.45], [0.19, 0.34], [0.26, 0.12], [0.26, 0.04], [0.2, 0], [0.13, 0.02], [0.06, 0.16], [0, 0.22]];
  return [...R.slice(1, -1).reverse().map(([x, y]) => [x * n, y * n]), ...R.map(([x, y]) => [-x * n, y * n])].reverse();
}
// A cheap background cookie, 1.2 m tall, facing +Z.
export function cookie(G, i = 0, o = {}) {
  const c = ['k#b8742e', 'k#a8682a', 'k#c08038'][i % 3], z = 0.07;
  G.extrude(c, cookiePts(1.2), 0.12, 0, 0, 0, { b: 0.02 });
  for (const s of [-1, 1]) { G.ball('g#ffffff', s * 0.09, 1.0, z, 0.045, 0.05, 0.02, { seg: 6 }); G.box('k#a0d0f0', s * 0.1, 1.08, z, 0.1, 0.03, 0.02, { rz: -s * 0.2, b: 0 }); G.box('k#ffffff', s * 0.38, 0.55, z, 0.03, 0.14, 0.02, { rz: s * 0.3, b: 0 }); }
  G.ball('k#d84050', 0, 0.88, z, 0.08, 0.035, 0.02, { seg: 6 });
  if (o.dress || i % 4 === 1) G.extrude('k' + (o.dress || SPRINKLES[i % 5]), [[-0.14, 0.72], [0.14, 0.72], [0.3, 0.2], [-0.3, 0.2]], 0.03, 0, 0, z);
  else { for (const y of [0.66, 0.52]) G.ball('k' + SPRINKLES[(i + 4) % 5], 0, y, z, 0.05, 0.05, 0.03, { seg: 6 }); G.box('k#ffffff', 0, 0.38, z, 0.36, 0.04, 0.02, { b: 0 }); }
  if (o.hat === 'top' || (!o.hat && i % 5 === 2)) { G.cyl('f#3a2a24', 0, 1.16, 0, 0.24, 0.03, { seg: 10 }); G.cyl('f#3a2a24', 0, 1.18, 0, 0.15, 0.25, { seg: 10 }); }
  if (o.hat === 'cap') { G.cyl('c#1a1a24', 0, 1.14, 0, 0.14, 0.1, { seg: 8 }); G.box('c#1a1a24', 0, 1.24, 0, 0.46, 0.03, 0.46, { ry: 0.78, b: 0 }); }
  if (o.bow || i % 4 === 3) for (const s of [-1, 1]) G.ball('k' + SPRINKLES[i % 5], s * 0.08, 0.76, z + 0.02, 0.08, 0.06, 0.03, { seg: 6 });
}
def('cookie', 1.2, (G, d) => cookie(G, d.i || 0, d));
def('cookies', 1.2, (G, d) => { const n = d.n || 8, w = d.w || 6, rows = d.rows || 2; for (let i = 0; i < n; i++) { const r = i % rows, k = Math.floor(i / rows), per = Math.ceil(n / rows); G.at((k - (per - 1) / 2) * w / per + (r % 2) * 0.4, r * (d.rise || 0), -r * (d.gap || 1.1), Math.sin(i * 3) * 0.3, () => cookie(G, i + (d.i || 0), d)); } },
  (o, d) => { let t = d.i || 0; o.userData.update = dt => { t += dt; for (const c of o.children) c.position.y = Math.abs(Math.sin(t * (d.rate || 6))) * (d.hop ?? 0.12); }; });
export function cane(G, pts, r = 0.08, col = 'g#d82838') {
  G.tube('g#f8f4f0', pts, r, { seg: 8 });
  const C = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), L = C.getLength(), n = Math.max(8, Math.round(L / (r * 4) * 8)), F = C.computeFrenetFrames(n, false), h = [];
  for (let i = 0; i <= n; i++) { const p = C.getPointAt(i / n), a = i / 8 * PI * 2; h.push(p.addScaledVector(F.normals[i], Math.cos(a) * r * 0.82).addScaledVector(F.binormals[i], Math.sin(a) * r * 0.82).toArray()); }
  G.tube(col, h, r * 0.34, { seg: 4, smooth: false });
}
export function lolly(G, x, y, z, h = 3, r = 0.8, col = '#e83a6a', ry = 0) {
  G.cyl('f#f8f4f0', x, y, z, r * 0.08, h, { seg: 6 });
  G.at(x, y + h, z, ry, () => G.rot(0, 0, 0, PI / 2, 0, 0, () => { G.cyl('g' + col, 0, -r * 0.15, 0, r, r * 0.3, { seg: 20, bottom: true }); for (const s of [-1, 1]) { const p = []; for (let i = 0; i <= 40; i++) { const a = i * 0.45, q = r * 0.92 * i / 40; p.push([Math.cos(a) * q, s * r * 0.15, Math.sin(a) * q]); } G.tube('g#fff4f4', p, r * 0.07, { seg: 4, smooth: false }); } }));
}
export const gum = (G, x, y, z, r, col) => G.lathe('k' + col, x, y, z, [[r, 0], [r, r * 0.5], [r * 0.75, r * 1.25], [r * 0.38, r * 1.6], [0, r * 1.68]], { seg: 12 });
export function daisy(G, x, y, z, h = 1.6, r = 0.4, col = '#d82030', lean = 0) {
  const tx = x + Math.sin(lean) * h * 0.15, tz = z + Math.cos(lean) * h * 0.15;
  G.tube('f#4a8a30', [[x, y - 0.1, z], [x + (tx - x) * 0.3, y + h * 0.5, z + (tz - z) * 0.3], [tx, y + h, tz]], 0.03 + r * 0.04, { seg: 4, steps: 4 });
  G.rot(tx, y + h, tz, 0.9, lean, 0, () => {
    const n = G.detail < 1 ? 8 : 14;
    for (let i = 0; i < n; i++) { const a = i / n * PI * 2, c = Math.cos(a), s = Math.sin(a), w = r * 0.2, yy = (i % 2) * 0.03; const P = [[c * r * 0.2, yy, s * r * 0.2], [c * r * 0.6 - s * w, yy + r * 0.08, s * r * 0.6 + c * w], [c * r, yy, s * r], [c * r * 0.6 + s * w, yy + r * 0.08, s * r * 0.6 - c * w]]; G.face('k' + col, P); G.face('k' + col, [...P].reverse()); }
    G.ball('k#e8b020', 0, 0.03, 0, r * 0.3, r * 0.14, r * 0.3, { seg: 8 });
  });
}
def('daisy', 1.2, (G, d) => daisy(G, 0, 0, 0, 0.9, 0.45, d.color || '#e82030'));

custom('roadster', 1.6, S => {
  const g = new THREE.Group(), wheels = [];
  g.userData.ready = Promise.all([GLB.loader(S, 'roadster', { only: 'body' }), GLB.loader(S, 'roadster', { only: 'wheel' })]).then(([b, w]) => {
    g.add(b); for (const x of [-1.1, 1.1]) for (const z of [-1.3, 1.3]) { const m = w.clone(); m.position.set(x, 0.55, z); g.add(m); wheels.push(m); }
  }).catch(e => console.warn(e));
  let last = null; g.userData.update = (dt, d, p) => { if (last) { const s = Math.hypot(p.pos[0] - last[0], p.pos[2] - last[2]); if (s < 5) for (const w of wheels) w.rotation.x += s / 0.55; } last = [...p.pos]; };
  return g;
});
// Giant hand. Fingertips at the origin, arm up and to +X. data.glove for Farquaad's red gloves.
custom('bighand', 3, (S, d) => {
  const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner); if (d.flip) inner.rotation.y = PI;
  const o = d.glove ? { swap: { vc_v: 'c#b01828', vc_c: 'c#b01828' } } : {};
  g.userData.ready = GLB.loader(S, 'bighand', o).then(m => { inner.add(m); if (d.glove) part(inner, S, G => { G.rod('m#d8a840', [2.3, 2.86, 0], [2.5, 3.1, 0], 0.64, { seg: 14 }); G.rod('c#2a3a6a', [3.4, 4.1, 0], [6, 7.1, 0], 0.75, { r2: 1.0, seg: 14 }); }); }).catch(e => console.warn(e));
  return g;
});
def('tray', 0.2, G => { G.box('m#6a6a70', 0, 0, 0, 4, 0.06, 2.6); for (const s of [-1, 1]) { G.box('m#7a7a80', 0, 0, s * 1.3, 4.1, 0.18, 0.08); G.box('m#7a7a80', s * 2, 0, 0, 0.08, 0.18, 2.6); } for (const x of [-1.3, 1.3]) G.extrude('k#a8682a', cookiePts(1.2), 0.1, x, 0.12, 0.6, { rx: -PI / 2, b: 0.02 }); });
def('paperplane', 0.3, G => { const n = [0, 0, 0.5], t = [0, 0, -0.4], k = [0, -0.15, -0.4]; for (const s of [-1, 1]) { const w = [s * 0.35, 0.05, -0.4]; G.face('f#f8f8f0', [n, t, w]); G.face('f#f8f8f0', [n, w, t]); } G.face('f#e0e0d8', [n, k, t]); G.face('f#e0e0d8', [n, t, k]); });
def('popcorn', 0.6, G => { for (let i = 0; i < 8; i++) G.lathe(i % 2 ? 'f#f8f4f0' : 'f#d02830', 0, 0, 0, [[0.18, 0], [0.26, 0.5]], { a0: i / 8 * PI * 2, a1: (i + 1) / 8 * PI * 2, seg: 2 }); for (let i = 0; i < 12; i++) G.ball('k#f8e8b0', Math.sin(i * 2.4) * 0.16 * (i % 3) / 2, 0.52 + (i % 4) * 0.03, Math.cos(i * 2.4) * 0.16 * (i % 3) / 2, 0.08, 0.07, 0.08, { seg: 6, lump: 0.3, seed: i }); });
def('kernel', 0.3, G => { for (let i = 0; i < 5; i++) G.ball(i ? 'k#fff0c0' : 'k#f0c860', Math.sin(i * 1.6) * 0.08, 0.15 + (i % 2) * 0.08, Math.cos(i * 1.6) * 0.08, 0.11, 0.1, 0.11, { seg: 7 }); });
def('tincup', 0.6, G => { G.lathe('m#8a8e98', 0, 0, 0, [[0, 0], [0.24, 0], [0.27, 0.55], [0.25, 0.55], [0.22, 0.04], [0, 0.04]], { seg: 14 }); G.tube('m#8a8e98', [[0.26, 0.45, 0], [0.45, 0.4, 0], [0.45, 0.2, 0], [0.25, 0.12, 0]], 0.03); });
def('bars', 4, G => { for (let i = -3; i <= 3; i++) G.cyl('m#4a4c54', i * 0.6, 0, 0, 0.07, 4, { seg: 8 }); for (const y of [0.1, 0.75, 1.9, 3.9]) G.box('m#4a4c54', 0, y, 0, 3.8, 0.14, 0.16); });
def('gumpile', 1, (G, d) => { gum(G, 0, 0, 0, 0.45, SPRINKLES[(d.i || 0) % 5]); gum(G, 0.6, 0, 0.2, 0.3, SPRINKLES[((d.i || 0) + 1) % 5]); gum(G, -0.5, 0, 0.3, 0.28, SPRINKLES[((d.i || 0) + 2) % 5]); });
def('canebar', 1, G => { for (const s of [-1, 1]) cane(G, [[s * 1.6, 0, 0], [s * 1.6, 0.5, 0], [s * 1.6, 0.9, 0]], 0.1); cane(G, [[-1.7, 0.75, 0], [0, 0.75, 0], [1.7, 0.75, 0]], 0.12, 'g#30a050'); });
def('bigum', 0.8, (G, d) => gum(G, 0, 0, 0, 0.45, d.color || '#a040c0'));
def('milk', 1.6, G => { G.lathe('t#d8ecff', 0, 0, 0, [[0.5, 0], [0.62, 1.7]], { seg: 16 }); G.cyl('k#f8f8f4', 0, 0.04, 0, 0.48, 1.2, { r2: 0.56, seg: 16 }); });
def('sprinkle', 0.5, (G, d) => { G.rot(0, 0.4, 0, PI / 2, 0, 0, () => G.ring('e#ffd040', 0, 0, 0, 0.55, 0.05, { seg: 20 })); for (let i = 0; i < 7; i++) G.rot(Math.sin(i * 2.4) * 0.3, 0.3 + (i % 3) * 0.12, Math.cos(i * 2.4) * 0.3, i, i * 2, i * 0.7, () => G.cyl('g' + SPRINKLES[i % 5], 0, -0.15, 0, 0.06, 0.3, { seg: 6, bottom: true })); });
// Tall nursery chair for a cookie. Seat at y = 0.8.
def('nurserychair', 1.5, G => { const w = 'w#7a4a2a'; for (const i of [-1, 1]) for (const j of [-1, 1]) G.rod(w, [i * 0.26, 0, j * 0.24], [i * 0.2, 0.8, j * 0.18], 0.025); G.box(w, 0, 0.76, 0, 0.48, 0.05, 0.44); G.box('c#7a9a5a', 0, 0.81, 0, 0.4, 0.03, 0.36); for (const i of [-1, 1]) { G.box(w, i * 0.21, 0.8, -0.2, 0.04, 0.7, 0.04); G.box(w, i * 0.22, 0.95, 0, 0.04, 0.04, 0.42); G.box(w, i * 0.22, 0.8, 0.18, 0.03, 0.16, 0.03); } G.box(w, 0, 1.42, -0.2, 0.46, 0.08, 0.05); for (let i = -2; i <= 2; i++) G.box(w, i * 0.07, 0.8, -0.2, 0.025, 0.62, 0.025, { b: 0 }); G.box(w, 0, 0.3, 0, 0.48, 0.03, 0.03); });

// ---- catacombs and the work site
glbDef('propdragon', 3);
def('cobweb', 3, (G, d) => { const w = d.w || 4, h = 3.4, c = 'f#c8c8c0'; const C = [0, h * 0.6, 0]; for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; G.rod(c, C, [Math.cos(a) * w * 0.55, Math.max(0, C[1] + Math.sin(a) * h * 0.6), 0], 0.012, { seg: 3 }); } for (let k = 1; k < 6; k++) { const p = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * PI * 2; p.push([Math.cos(a) * w * 0.09 * k, C[1] + Math.sin(a) * h * 0.09 * k, 0]); } G.tube(c, p, 0.01, { seg: 3, smooth: false }); } });
def('rubble', 1.5, G => { for (let i = 0; i < 12; i++) A.rock(G, Math.sin(i * 2.4) * 1.3 * (1 - i / 16), (i / 12) * 0.8, Math.cos(i * 2.4) * 0.6, 0.5 + (i % 3) * 0.15, 'r#6a625a'); G.box('w#5a4030', 0, 0.9, 0, 3, 0.25, 0.25, { rz: 0.3 }); });
def('paintpot', 0.6, (G, d) => { G.lathe('w#8a6844', 0, 0, 0, [[0.25, 0], [0.32, 0.55], [0.29, 0.55], [0.25, 0.1]], { seg: 12 }); G.disc('g' + (d.color || '#3a8a8a'), 0, 0.5, 0, 0.29, { seg: 12 }); G.rod('w#c8a070', [0.1, 0.4, 0], [0.25, 0.9, 0], 0.025); });
def('slipper', 0.2, G => { G.ball('g#a8d8ff', 0, 0.06, 0, 0.07, 0.06, 0.16, { seg: 8 }); G.cyl('g#a8d8ff', 0, -0.02, -0.1, 0.02, 0.08, { seg: 5 }); });
def('mushroom', 0.6, G => { G.cyl('k#e8dcc0', 0, 0, 0, 0.08, 0.4, { seg: 8 }); G.dome('e#50c0a0', 0, 0.36, 0, 0.3, 0.22, { seg: 12 }); });

// ---- the occupied town
// Poster for Charming's show: the prince triumphant over a flattened ogre.
export const showPoster = (x, w, h, r) => {
  Pt.parchment('', '', { bg: '#ecdcb8' })(x, w, h, r);
  Pt.lines(x, 'Happily Ever After,\nOnce and for All', w / 2, h * 0.11, w * 0.9, h * 0.075, { color: '#b02030' });
  x.save(); x.beginPath(); x.rect(w * 0.08, h * 0.21, w * 0.84, h * 0.56); x.clip();
  Pt.grad(x, w, h, ['#f0b040', '#f8d878', '#e8a040']);
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; Pt.poly(x, [[w * 0.45, h * 0.4], [w * 0.45 + Math.cos(a) * w, h * 0.4 + Math.sin(a) * w], [w * 0.45 + Math.cos(a + 0.25) * w, h * 0.4 + Math.sin(a + 0.25) * w]], 'rgba(255,250,220,0.35)'); }
  // flattened ogre
  Pt.ell(x, w * 0.58, h * 0.71, w * 0.22, h * 0.055, '#f0e8d0'); Pt.ell(x, w * 0.56, h * 0.71, w * 0.13, h * 0.05, '#6a4a30');
  Pt.circ(x, w * 0.78, h * 0.69, w * 0.1, '#8aa040'); for (const d of [-1, 1]) Pt.ell(x, w * 0.78 + d * w * 0.09, h * 0.63, w * 0.035, h * 0.012, '#8aa040', d * -0.6);
  x.strokeStyle = '#2a2010'; x.lineWidth = w * 0.012; for (const d of [-1, 1]) { const ex = w * 0.78 + d * w * 0.035, ey = h * 0.68, k = w * 0.018; x.beginPath(); x.moveTo(ex - k, ey - k); x.lineTo(ex + k, ey + k); x.moveTo(ex + k, ey - k); x.lineTo(ex - k, ey + k); x.stroke(); }
  Pt.ell(x, w * 0.8, h * 0.73, w * 0.018, h * 0.018, '#e06a7a');
  // triumphant prince
  x.lineCap = 'round'; x.strokeStyle = '#2a2a40'; x.lineWidth = w * 0.06; x.beginPath(); x.moveTo(w * 0.36, h * 0.52); x.lineTo(w * 0.3, h * 0.75); x.moveTo(w * 0.4, h * 0.52); x.lineTo(w * 0.52, h * 0.56); x.lineTo(w * 0.54, h * 0.65); x.stroke();
  Pt.poly(x, [[w * 0.28, h * 0.37], [w * 0.46, h * 0.37], [w * 0.43, h * 0.55], [w * 0.32, h * 0.55]], '#2a50b0');
  x.fillStyle = '#e8c040'; x.fillRect(w * 0.31, h * 0.5, w * 0.13, h * 0.015);
  x.strokeStyle = '#2a50b0'; x.lineWidth = w * 0.045; x.beginPath(); x.moveTo(w * 0.44, h * 0.39); x.lineTo(w * 0.56, h * 0.33); x.moveTo(w * 0.3, h * 0.39); x.lineTo(w * 0.24, h * 0.47); x.stroke();
  x.strokeStyle = '#e8ecf4'; x.lineWidth = w * 0.025; x.beginPath(); x.moveTo(w * 0.57, h * 0.32); x.lineTo(w * 0.72, h * 0.23); x.stroke();
  x.strokeStyle = '#c89020'; x.beginPath(); x.moveTo(w * 0.54, h * 0.3); x.lineTo(w * 0.6, h * 0.345); x.stroke();
  Pt.ell(x, w * 0.37, h * 0.32, w * 0.075, h * 0.06, '#f0c840'); Pt.ell(x, w * 0.375, h * 0.325, w * 0.05, h * 0.042, '#f0c0a0'); Pt.crownShape(x, w * 0.37, h * 0.265, w * 0.045, '#e8a020');
  x.restore();
  x.fillStyle = '#2a3a8a'; x.fillRect(w * 0.05, h * 0.79, w * 0.9, h * 0.09); Pt.fit(x, 'TONIGHT ONLY', w / 2, h * 0.838, w * 0.8, h * 0.065, { color: '#f8e8b0' });
  x.save(); x.translate(w / 2, h * 0.93); x.rotate(-0.05); x.fillStyle = '#c02a20'; x.fillRect(-w * 0.46, -h * 0.03, w * 0.92, h * 0.06); Pt.fit(x, "Shrek's farewell performance", 0, 0, w * 0.86, h * 0.045, { color: '#fff0d0', font: Pt.BODY }); x.restore();
};
def('showposter', 1.4, (G, d, S) => G.card(S.painted(384, 540, showPoster, { double: true }), 0, 0, 0, 1, 1.4));
def('coinslot', 0.5, (G, d, S) => { G.box('m#c8a040', 0, 0, 0, 0.5, 0.5, 0.06); G.box('f#111111', 0, 0.3, 0.035, 0.16, 0.03, 0.01, { b: 0 }); G.card(S.painted(256, 128, Pt.sign('5 coins\nper show', { bg: '#f0e0b0', fg: '#6a1a1a', wood: false, font: Pt.BODY })), 0, 0.04, 0.035, 0.4, 0.2); });
def('strings', 1.4, G => { for (const [x, z, y] of [[0, 0, 1.0], [-0.25, 0.05, 0.55], [0.25, 0.05, 0.55], [-0.1, 0.1, 0.3], [0.1, 0.1, 0.3]]) G.cyl('f#e8e8e0', x, y, z, 0.004, 1.3 - y, { seg: 3, open: true }); });
def('puppethand', 0.2, G => { G.rod('c#2a4a8a', [0, 0.05, -0.3], [0, 0.05, 0], 0.04); G.ball('k#f4f0e8', 0, 0.05, 0.05, 0.05, 0.035, 0.06, { seg: 8 }); G.rod('k#f4f0e8', [0, 0.05, 0.08], [0, 0.05, 0.2], 0.015, { seg: 5 }); });
def('boot', 0.3, G => { G.cyl('c#2a1e18', 0, 0.06, 0, 0.06, 0.24, { r2: 0.08, seg: 10 }); G.ball('c#2a1e18', 0, 0.05, 0.06, 0.06, 0.05, 0.12, { seg: 8 }); G.box('m#d0a040', 0, 0.12, 0.07, 0.06, 0.04, 0.02); });
def('firewheel', 1.2, G => { G.rot(0, 0, 0, 0, 0, PI / 2, () => { G.ring('w#3a2418', 0, 0, 0, 0.58, 0.06, { seg: 18 }); for (let i = 0; i < 5; i++) G.box('w#3a2418', 0, -0.03, 0, 1.15, 0.06, 0.05, { ry: i * PI / 5, b: 0 }); }); });
def('loot', 1, G => { A.crate(G, 0, 0, 0, 0.9); G.ball('c#b09870', 0.8, 0.35, 0.1, 0.35, 0.4, 0.3, { lump: 0.1 }); A.vase(G, -0.1, 0.9, 0, 0.7, 'm#d0a040'); G.ball('g#c02040', 0.25, 1.0, 0.2, 0.1); });
