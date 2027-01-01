// Landmarks for A and B, scenery, snacks and buzzkills.
import { THREE, Kit, G, glowSprite, canvasTex } from './kit.js';
import { mat } from './models.js';
import { rng } from './util.js';

const PI = Math.PI;

// ---------- landmarks ----------
export const PLACES = {
  couch: { name: 'The Couch', build(k, g) {
    k.rbox('#c8553d', 0, 0.45, 0, 3.4, 0.6, 1.4, 0.2); k.rbox('#b5482f', 0, 1.15, -0.55, 3.4, 1.3, 0.5, 0.22);
    for (const s of [-1, 1]) { k.rbox('#b5482f', s * 1.7, 0.75, 0, 0.55, 1.0, 1.5, 0.24); k.rbox('#e0704f', s * 0.72, 0.85, 0.12, 1.38, 0.3, 1.1, 0.14); }
    k.rbox('#f2c14e', -0.9, 1.3, -0.2, 0.7, 0.7, 0.25, 0.12, -0.2, 0.2, 0.2); k.rbox('#3fbfae', 1.0, 1.25, -0.2, 0.6, 0.6, 0.25, 0.12, -0.2, -0.3, -0.15);
    for (const s of [-1, 1]) for (const z of [-0.5, 0.5]) k.cyl('#4a2a20', s * 1.5, 0.08, z, 0.08, 0.06, 0.16);
    // standard lamp
    k.cyl('#3a2a3a', 2.5, 0.05, -0.3, 0.3, 0.35, 0.1); k.cyl('#d8b060', 2.5, 1.3, -0.3, 0.04, 0.04, 2.6); g.cyl('#ffd98a', 2.5, 2.7, -0.3, 0.3, 0.5, 0.6, 14);
  } },
  fridge: { name: 'The Fridge', build(k, g) {
    k.rbox('#9fe3d0', 0, 1.5, -0.2, 1.7, 3.0, 1.3, 0.25);
    k.box('#5aa898', 0, 2.05, 0.46, 1.6, 0.05, 0.04);
    g.box('#fff6c8', 0.25, 1.05, 0.44, 1.0, 1.8, 0.06);
    k.push(-0.72, 0, 0.45, -1.9); k.rbox('#b4eedd', 0.72, 1.05, 0.08, 1.5, 1.9, 0.18, 0.08); k.rbox('#e8e8e8', 1.3, 1.2, 0.24, 0.08, 0.7, 0.1, 0.03); k.pop();
    k.rbox('#e8e8e8', 0.6, 2.5, 0.52, 0.08, 0.5, 0.1, 0.03);
    [['#ff5f5f', -0.4, 2.6], ['#ffd23f', -0.1, 2.4], ['#5f8fff', -0.45, 2.3]].forEach(([c, x, y]) => k.ball(c, x, y, 0.47, 0.08, 0.08, 0.05, 1));
    k.box('#e84a3a', 0.1, 0.75, 0.5, 0.3, 0.4, 0.05); k.box('#7ac943', 0.45, 1.4, 0.5, 0.25, 0.3, 0.05);
    k.rbox('#e0b070', 0.2, 3.2, -0.2, 0.9, 0.4, 0.6, 0.05, 0, 0.3); // pizza box on top
  } },
  letterbox: { name: 'The Letterbox', build(k, g) {
    k.cyl('#7a5236', 0, 0.8, 0, 0.12, 0.14, 1.6);
    k.rbox('#e8453c', 0, 1.85, 0, 0.9, 0.7, 1.4, 0.1); k.add(G.cyl(1, 1, 16), '#e8453c', 0, 2.15, 0, 0.45, 1.4, 0.45, PI / 2);
    k.box('#3a1420', 0, 1.95, 0.71, 0.6, 0.4, 0.04); k.box('#fff8e8', 0, 1.95, 0.85, 0.5, 0.04, 0.5, 0.2); k.box('#ffe08a', 0.1, 2.02, 0.8, 0.45, 0.04, 0.4, -0.1, 0.3);
    k.box('#ffd23f', 0.5, 2.3, -0.2, 0.06, 0.8, 0.08); k.box('#ffd23f', 0.5, 2.6, 0.0, 0.06, 0.25, 0.4);
    for (let i = 0; i < 7; i++) { const a = i * 0.9; k.ball(i % 2 ? '#ff7ab0' : '#fff06a', Math.cos(a) * 0.6, 0.25, Math.sin(a) * 0.6, 0.16, 0.16, 0.16, 1); k.ball('#3f9a4a', Math.cos(a) * 0.5, 0.12, Math.sin(a) * 0.5, 0.25, 0.18, 0.25, 1); }
  } },
  servo: { name: 'The Servo', build(k, g) {
    k.rbox('#d8d8e0', 0, 0.12, 0, 3.2, 0.24, 1.3, 0.08);
    for (const s of [-1, 1]) {
      k.rbox('#ffcf33', s * 0.8, 1.1, 0, 0.9, 1.8, 0.7, 0.1); k.rbox('#e8453c', s * 0.8, 2.1, 0, 1.0, 0.35, 0.8, 0.08);
      g.box('#bfffe8', s * 0.8, 1.5, 0.36, 0.6, 0.35, 0.03); k.box('#333344', s * 0.8 + 0.5, 1.1, 0.1, 0.14, 0.4, 0.2);
      k.add(G.torus(0.12, 12, PI), '#333344', s * 0.8 + 0.48, 0.9, 0.1, 0.3, 0.5, 0.4, 0, 0, -PI / 2 + PI);
    }
    k.cyl('#eeeeee', 0, 2.2, -0.4, 0.1, 0.1, 4.4); k.rbox('#e8453c', 0, 4.3, -0.2, 4.2, 0.4, 2.2, 0.1); g.box('#fff3c0', 0, 4.08, -0.2, 3.6, 0.05, 1.6);
    g.box('#ffcf33', 0, 4.3, 0.91, 4.0, 0.14, 0.03);
  } },
  kebab: { name: 'The Kebab Shop', build(k, g) {
    k.rbox('#f4f0e6', 0, 0.6, 0.3, 3.6, 1.2, 1.0, 0.08); k.rbox('#c0c8d0', 0, 1.25, 0.3, 3.8, 0.12, 1.2, 0.04);
    for (let i = 0; i < 6; i++) k.box(i % 2 ? '#e8453c' : '#f4f0e6', -1.5 + i * 0.6, 0.6, 0.81, 0.6, 0.9, 0.03);
    for (const s of [-1, 1]) k.cyl('#888899', s * 1.7, 1.7, -0.5, 0.07, 0.07, 3.4);
    k.rbox('#3a2a5a', 0, 1.9, -0.6, 3.6, 2.6, 0.2, 0.05);
    for (let i = 0; i < 8; i++) k.box(i % 2 ? '#ffffff' : '#e8453c', -1.75 + i * 0.5, 3.4, 0.1, 0.5, 0.1, 1.9, 0.3);
    // the spit
    k.cyl('#cccccc', -0.8, 2.1, 0.1, 0.03, 0.03, 1.7);
    k.add(G.lathe('meat', [[0.01, 0], [0.22, 0.02], [0.3, 0.4], [0.4, 0.9], [0.36, 1.15], [0.01, 1.18]], 12), v => (Math.sin(v.y * 30) > 0 ? '#b5652e' : '#8f4520'), -0.8, 1.5, 0.1);
    g.box('#ff7a2a', -0.8, 2.1, -0.42, 0.7, 1.2, 0.05);
    for (let i = 0; i < 3; i++) { k.box('#c0c8d0', 0.3 + i * 0.5, 1.36, 0.3, 0.42, 0.1, 0.6); k.box(['#7ac943', '#e8453c', '#f4e8c0'][i], 0.3 + i * 0.5, 1.42, 0.3, 0.34, 0.06, 0.5); }
    g.add(G.torus(0.12, 20), '#ff4fa8', 0.8, 2.4, -0.47, 0.5, 0.5, 0.5);
  } },
  laundry: { name: 'The Laundromat', build(k, g) {
    for (let i = 0; i < 3; i++) for (let j = 0; j < (i === 1 ? 2 : 1); j++) {
      const x = (i - 1) * 1.35, y = 0.7 + j * 1.4;
      k.rbox(j ? '#ffd1e8' : '#eef4ff', x, y, 0, 1.3, 1.36, 1.2, 0.1);
      k.add(G.torus(0.18, 20), '#9aa8c0', x, y - 0.08, 0.62, 0.42, 0.42, 0.42);
      g.add(G.cyl(1, 1, 18), ['#6fd8ff', '#c59bff', '#7dffcf'][(i + j) % 3], x, y - 0.08, 0.6, 0.38, 0.04, 0.38, PI / 2);
      k.box('#5a6a8a', x, y + 0.52, 0.61, 1.0, 0.16, 0.03); k.ball('#ff5f5f', x + 0.35, y + 0.52, 0.64, 0.06, 0.06, 0.04, 1);
    }
    k.cyl('#ff9a3c', 1.35, 1.65, 0, 0.45, 0.35, 0.5, 12); k.ball('#ffffff', 1.3, 1.95, 0, 0.35, 0.2, 0.3); k.ball('#7ab8ff', 1.5, 2.0, 0.1, 0.2, 0.15, 0.2);
  } },
  moon: { name: 'The Moon', build(k, g) {
    k.add(G.dode(), '#b8b4d8', 0, 0.3, -0.3, 1.8, 0.6, 1.2);
    k.limb('#eeeeee', [-0.6, 0.4, 0], [-0.6, 3.6, 0], 0.05);
    g.add(G.box(), '#ff5fa2', 0.05, 3.15, 0, 1.3, 0.8, 0.05); g.add(G.cyl(1, 1, 16), '#fff06a', 0.05, 3.15, 0.04, 0.25, 0.03, 0.25, PI / 2);
    // deck chair, because of course
    k.push(0.9, 0.6, 0.4, -0.5);
    k.box('#35d6c4', 0, 0.45, 0, 0.7, 0.05, 1.0, 0.2); k.box('#35d6c4', 0, 0.85, -0.6, 0.7, 0.05, 0.9, 1.1);
    for (const s of [-1, 1]) { k.limb('#f0f0f0', [s * 0.37, 0, 0.5], [s * 0.37, 0.5, -0.4], 0.03); k.limb('#f0f0f0', [s * 0.37, 0, -0.5], [s * 0.37, 0.4, 0.5], 0.03); }
    k.pop();
  } },
  throne: { name: 'The Mushroom Throne', build(k, g) {
    k.cyl('#f2d7b6', 0, 1.2, -0.4, 0.5, 0.8, 2.4, 14);
    k.add(G.hemi(18), '#e8457a', 0, 2.3, -0.4, 2.0, 1.4, 1.7);
    k.add(G.cyl(1, 1, 18), '#f8c8d8', 0, 2.3, -0.4, 2.0, 0.05, 1.7);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.5 + (i % 3) * 0.5, y = 2.3 + 1.4 * Math.sqrt(Math.max(0, 1 - (r / 2) ** 2)); g.ball('#fff3a0', Math.cos(a) * r, y, -0.4 + Math.sin(a) * r * 0.85, 0.2, 0.1, 0.2, 1); }
    k.rbox('#ffcf4a', 0, 0.5, 0.5, 1.4, 0.5, 1.0, 0.15);
  } },
  edge: { name: 'The Edge of Forever', build(k, g) {
    for (const s of [-1, 1]) { k.cyl('#fff0d8', s * 1.5, 1.6, 0, 0.28, 0.34, 3.2, 12); k.rbox('#ffcf70', s * 1.5, 0.15, 0, 0.9, 0.3, 0.9); k.rbox('#ffcf70', s * 1.5, 3.3, 0, 0.9, 0.3, 0.9); }
    k.add(G.torus(0.16, 24, PI), '#fff0d8', 0, 3.4, 0, 1.5, 1.2, 1.5);
    g.add(G.torus(0.08, 32), '#7dffe0', 0, 1.8, 0, 1.15, 1.5, 1.15);
    g.add(G.octa(), '#ffffff', 0, 4.9, 0, 0.35, 0.5, 0.35);
    // an incongruous armchair waiting at the end of everything
    k.rbox('#7b4bd1', 0, 0.4, 0.2, 1.3, 0.5, 1.0, 0.15); k.rbox('#6a3fc0', 0, 1.0, -0.2, 1.3, 1.1, 0.3, 0.14);
    for (const s of [-1, 1]) k.rbox('#6a3fc0', s * 0.65, 0.65, 0.2, 0.3, 0.6, 1.0, 0.12);
  } },
  telly: { name: 'The Telly', build(k, g) {
    k.rbox('#7a4a2a', 0, 0.4, 0, 2.2, 0.8, 1.0, 0.06); k.rbox('#c98a4a', 0, 1.6, 0, 2.0, 1.6, 1.2, 0.15);
    g.rbox('#8ff5ff', -0.15, 1.6, 0.6, 1.4, 1.15, 0.08, 0.04);
    for (let i = 0; i < 2; i++) k.ball('#222222', 0.78, 1.9 - i * 0.4, 0.62, 0.09, 0.09, 0.06, 1);
    for (const s of [-1, 1]) { k.limb('#cccccc', [0, 2.4, 0], [s * 0.7, 3.3, 0], 0.025); k.ball('#ff5f5f', s * 0.7, 3.3, 0, 0.07); }
  } },
  van: { name: 'The Van', build(k, g) {
    k.rbox('#ff8a3c', 0, 1.0, 0, 3.6, 1.2, 1.7, 0.3); k.rbox('#fff0d0', -0.1, 1.85, 0, 3.3, 0.9, 1.66, 0.35);
    for (let i = 0; i < 3; i++) g.rbox('#8fe8ff', -1.1 + i * 0.95, 1.9, 0.83, 0.75, 0.45, 0.04, 0.02);
    for (let i = 0; i < 5; i++) k.add(G.cyl(1, 1, 10), ['#ff5fa2', '#ffe14d', '#35d6c4'][i % 3], -1.3 + i * 0.65, 1.05 + (i % 2) * 0.15, 0.86, 0.2, 0.03, 0.2, PI / 2);
    for (const x of [-1.1, 1.1]) for (const z of [-0.8, 0.8]) { k.add(G.cyl(1, 1, 14), '#2a2a33', x, 0.4, z, 0.4, 0.25, 0.4, PI / 2); k.add(G.cyl(1, 1, 10), '#dddddd', x, 0.4, z * 1.02, 0.2, 0.26, 0.2, PI / 2); }
    k.rbox('#35d6c4', 0, 2.45, 0, 3.0, 0.1, 0.6, 0.05, 0, 0.1);
  } },
  bath: { name: 'The Hot Tub', build(k, g) {
    k.cyl('#a8683c', 0, 0.55, 0, 1.6, 1.5, 1.1, 18); g.cyl('#6ff0ff', 0, 1.08, 0, 1.42, 1.42, 0.06, 18);
    for (const y of [0.25, 0.85]) k.add(G.torus(0.04, 24), '#555566', 0, y, 0, 1.58, 1.58, 1.58, PI / 2);
    k.ball('#ffe14d', 0.5, 1.25, 0.3, 0.25, 0.2, 0.3); k.ball('#ffe14d', 0.5, 1.5, 0.45, 0.15); k.cone('#ff8a2a', 0.5, 1.48, 0.63, 0.06, 0.14, 6, PI / 2);
    for (let i = 0; i < 8; i++) k.ball('#ffffff', Math.cos(i * 2.1) * 0.9 * ((i % 3) / 3 + 0.3), 1.15, Math.sin(i * 2.1) * 0.8, 0.18, 0.14, 0.18, 1);
  } },
};

let GLOWMAT;
export const glowMat = () => GLOWMAT ??= new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const geoCache = new Map();
function built(key, fn) {
  let c = geoCache.get(key);
  if (!c) { const k = new Kit(), g = new Kit(); fn(k, g); c = { k: k.geometry(), g: g.empty ? null : g.geometry() }; geoCache.set(key, c); }
  const grp = new THREE.Group(); grp.add(new THREE.Mesh(c.k, mat()));
  if (c.g) grp.add(new THREE.Mesh(c.g, glowMat()));
  return grp;
}
export const makePlace = id => built('place' + id, (PLACES[id] ?? PLACES.couch).build);

// ---------- scenery ----------
const PROPS = {
  lava(k, g, r) { const c = r.pick(['#ff5fa2', '#c06bff', '#ff7a3c']); k.cyl('#b8b8d0', 0, 0.25, 0, 0.16, 0.3, 0.5, 14); g.add(G.lathe('lava', [[0.01, 0], [0.16, 0], [0.27, 0.25], [0.25, 0.5], [0.13, 1.05], [0.01, 1.05]], 16), c, 0, 0.5, 0); for (const [y, s, x] of [[0.78, 0.13, 0.2], [1.1, 0.09, -0.17], [1.3, 0.07, 0.12]]) g.ball('#fff0a0', x * 0.6, y, 0.2 - (y - 0.8) * 0.12, s, s * 1.2, s * 0.6, 1); k.cyl('#b8b8d0', 0, 1.68, 0, 0.07, 0.14, 0.28, 14); },
  plant(k, g, r) { k.cyl('#d8704a', 0, 0.3, 0, 0.38, 0.28, 0.6); for (let i = 0; i < 7; i++) { const a = i * 0.9; k.push(0, 0.55, 0, a, 0.5 + (i % 2) * 0.4); k.add(G.ball(1), i % 2 ? '#3fae5a' : '#58c96a', 0, 0.6, 0, 0.16, 0.65, 0.06); k.pop(); } },
  speaker(k, g) { k.rbox('#4a3040', 0, 0.7, 0, 0.9, 1.4, 0.7, 0.06); for (const [y, s] of [[0.5, 0.3], [1.08, 0.16]]) { k.add(G.cyl(1, 1, 14), '#1e1622', 0, y, 0.35, s, 0.05, s, PI / 2); g.add(G.torus(0.1, 16), '#ffb52e', 0, y, 0.38, s, s, s); } },
  beanbag(k, g, r) { const c = r.pick(['#7b4bd1', '#2fae9e', '#e0508f']); k.ball(c, 0, 0.35, 0, 0.75, 0.42, 0.7); k.ball(c, 0, 0.65, -0.3, 0.55, 0.45, 0.35); },
  books(k, g, r) { let y = 0; for (let i = 0; i < 5; i++) { const h = 0.14 + r() * 0.08; k.box(r.pick(['#e8453c', '#3f8fd8', '#f2c14e', '#3fbfae', '#f4f0e6']), 0, y + h / 2, 0, 0.8, h, 0.55, 0, r() - 0.5); y += h; } },
  shroom(k, g, r, th, s = 1) { const c = r.pick(['#ff5f7a', '#ff9a3c', '#b46bff', '#35c6d6']); const h = (0.7 + r() * 0.9) * s; k.limb('#f6e6cc', [0, 0, 0], [0.1, h, 0], 0.16 * s, 0.11 * s); k.add(G.hemi(12), c, 0.1, h - 0.05, 0, 0.6 * s, 0.45 * s, 0.6 * s); k.add(G.cyl(1, 1, 12), '#e8c8b0', 0.1, h - 0.05, 0, 0.58 * s, 0.03, 0.58 * s); for (let i = 0; i < 4; i++) g.ball('#fff6d0', 0.1 + Math.cos(i * 1.7) * 0.36 * s, h + 0.28 * s, Math.sin(i * 1.7) * 0.36 * s, 0.09 * s, 0.06 * s, 0.09 * s, 0); },
  bigshroom(k, g, r, th) { PROPS.shroom(k, g, r, th, 1.9); },
  gnome(k) { k.cyl('#3f6fd8', 0, 0.35, 0, 0.2, 0.3, 0.7); k.ball('#f0b898', 0, 0.85, 0, 0.2); k.cone('#ffffff', 0, 0.62, 0.12, 0.18, 0.4, 8, PI); k.cone('#e8453c', 0, 1.25, 0, 0.22, 0.6); },
  flamingo(k) { for (const s of [-1, 1]) k.limb('#333333', [s * 0.06, 0, 0], [s * 0.06, 0.8, 0], 0.02); k.ball('#ff7ab0', 0, 1.0, 0, 0.25, 0.25, 0.42); k.limb('#ff7ab0', [0, 1.05, 0.3], [0, 1.6, 0.4], 0.06); k.limb('#ff7ab0', [0, 1.6, 0.4], [0, 1.75, 0.3], 0.06); k.ball('#ff7ab0', 0, 1.8, 0.36, 0.12); k.cone('#222222', 0, 1.74, 0.54, 0.05, 0.2, 6, PI / 2 + 0.5); },
  flowers(k, g, r) { k.ball('#3f9a4a', 0, 0.3, 0, 0.7, 0.45, 0.6, 1); for (let i = 0; i < 7; i++) { const a = i * 2.4; k.ball(r.pick(['#ff7ab0', '#fff06a', '#ffffff', '#ff8a5c']), Math.cos(a) * 0.45, 0.55 + (i % 3) * 0.08, Math.sin(a) * 0.4, 0.13, 0.13, 0.13, 0); } },
  tree(k, g, r) { k.cyl('#7a5236', 0, 0.8, 0, 0.15, 0.22, 1.6, 8); const c = r.pick(['#3fae5a', '#ff9ac0', '#f2b53c']); k.add(G.ball(1), c, 0, 2.1, 0, 0.95, 0.85, 0.95); k.add(G.ball(1), c, 0.5, 1.7, 0.2, 0.6); k.add(G.ball(1), c, -0.5, 1.8, -0.1, 0.6); },
  cone(k) { k.box('#ff7a2a', 0, 0.04, 0, 0.6, 0.08, 0.6); k.cone('#ff7a2a', 0, 0.5, 0, 0.24, 0.9, 12); k.cyl('#ffffff', 0, 0.5, 0, 0.13, 0.17, 0.16, 12); },
  tyres(k) { for (let i = 0; i < 3; i++) k.add(G.torus(0.4, 14), '#2e2e3a', (i % 2) * 0.06, 0.18 + i * 0.33, 0, 0.42, 0.42, 0.42, PI / 2); },
  esky(k, g, r) { k.rbox(r.pick(['#2f7fd8', '#e8453c']), 0, 0.35, 0, 1.0, 0.7, 0.65, 0.08); k.rbox('#ffffff', 0, 0.76, 0, 1.04, 0.16, 0.7, 0.06); },
  sign(k, g, r) { k.cyl('#888899', 0, 1.1, 0, 0.06, 0.06, 2.2, 6); k.add(G.cyl(1, 1, 3), '#ffcf33', 0, 2.3, 0, 0.6, 0.08, 0.6, PI / 2, 0, 0); g.box('#222233', 0, 2.3, 0.05, 0.08, 0.3, 0.02); },
  bin(k, g, r) { k.cyl(r.pick(['#3f8f5a', '#5a6a8a']), 0, 0.5, 0, 0.4, 0.33, 1.0); k.cyl('#444455', 0, 1.03, 0, 0.43, 0.43, 0.08); },
  stool(k) { k.cyl('#e8453c', 0, 0.85, 0, 0.35, 0.35, 0.18, 14); k.cyl('#cccccc', 0, 0.42, 0, 0.05, 0.05, 0.8, 6); k.cyl('#cccccc', 0, 0.03, 0, 0.28, 0.3, 0.06); },
  neon(k, g, r) { k.rbox('#2a2040', 0, 0.9, 0, 0.2, 1.8, 0.2, 0.05); const c = r.pick(['#ff4fa8', '#4ff0ff', '#c6ff4f']); g.add(G.torus(0.1, 20), c, 0, 2.2, 0, 0.5, 0.5, 0.5); g.add(G.octa(), c, 0, 2.2, 0, 0.2, 0.28, 0.1); },
  crates(k, g, r) { for (let i = 0; i < 2; i++) { k.push(i * 0.1, i * 0.55, 0, i * 0.4); k.box(i ? '#f2a13c' : '#3fae5a', 0, 0.27, 0, 0.8, 0.54, 0.6); for (let j = 0; j < 4; j++) k.ball(r.pick(['#e8453c', '#ffcf33', '#ff8a2a']), -0.2 + (j % 2) * 0.4, 0.58, -0.13 + (j >> 1) * 0.26, 0.14, 0.14, 0.14, 0); k.pop(); } },
  washer(k, g, r) { k.rbox('#f4f8ff', 0, 0.55, 0, 1.0, 1.1, 0.9, 0.1); k.add(G.torus(0.18, 16), '#9aa8c0', 0, 0.5, 0.46, 0.3, 0.3, 0.3); g.add(G.cyl(1, 1, 14), r.pick(['#6fd8ff', '#ff9ad5']), 0, 0.5, 0.45, 0.27, 0.03, 0.27, PI / 2); },
  basket(k, g, r) { k.cyl('#6fb8ff', 0, 0.3, 0, 0.5, 0.4, 0.6); for (let i = 0; i < 4; i++) k.ball(r.pick(['#ff7ab0', '#ffffff', '#ffe14d', '#7ee05a']), Math.cos(i * 1.6) * 0.2, 0.65, Math.sin(i * 1.6) * 0.2, 0.26, 0.18, 0.24, 1); },
  bubbles(k, g, r) { k.cyl('#ff9ad5', 0, 0.3, 0, 0.2, 0.25, 0.6, 8); for (let i = 0; i < 5; i++) g.ball(r.pick(['#bff6ff', '#ffd1f0', '#e0d0ff']), Math.sin(i * 2) * 0.3, 0.9 + i * 0.38, Math.cos(i * 2) * 0.3, 0.12 + (i % 3) * 0.07, 0.12 + (i % 3) * 0.07, 0.12 + (i % 3) * 0.07, 1); },
  crystal(k, g, r, th) { const c = r.pick(['#7dffe0', '#ff7ac0', '#a89bff', '#7ac8ff']); for (let i = 0; i < 4; i++) { const h = i ? 0.5 + r() * 0.5 : 1.3; k.push(Math.cos(i * 2) * 0.25 * !!i, 0, Math.sin(i * 2) * 0.25 * !!i, i * 2, i ? 0.45 : 0.05); g.add(G.octa(), c, 0, h * 0.6, 0, 0.22 * (i ? 0.7 : 1.2), h * 0.75, 0.22 * (i ? 0.7 : 1.2)); k.pop(); } k.add(G.dode(), th.under, 0, 0.1, 0, 0.6, 0.3, 0.6); },
  rock(k, g, r, th) { k.add(G.dode(), th.side, 0, 0.35, 0, 0.7, 0.55, 0.6, r() * 3, r() * 3); k.add(G.dode(), th.top2, 0.55, 0.2, 0.2, 0.35, 0.3, 0.35, r() * 3); },
  dish(k, g) { k.limb('#dddddd', [0, 0, 0], [0, 1.2, 0], 0.06); k.push(0, 1.3, 0, 0.5, -0.7); k.add(G.hemi(14), '#f0f0ff', 0, 0.3, 0, 0.7, 0.35, 0.7, PI); k.limb('#888888', [0, 0, 0], [0, 0.7, 0], 0.03); k.pop(); g.ball('#ff5f5f', 0.25, 1.85, 0.4, 0.09); },
  pillar(k, g, r, th) { const h = 1 + r() * 1.6; k.cyl('#fff0d8', 0, h / 2, 0, 0.3, 0.34, h, 10); k.box(th.trim, 0, 0.1, 0, 0.85, 0.2, 0.85); k.box(th.trim, 0, h, 0, 0.8, 0.18, 0.8); g.add(G.octa(), '#7dffe0', 0, h + 0.6, 0, 0.22, 0.34, 0.22); },
  eye(k, g, r) { k.limb('#5a3a8a', [0, 0, 0], [0, 1.3, 0], 0.12, 0.06); k.ball('#ffffff', 0, 1.6, 0, 0.42); const c = r.pick(['#35d6c4', '#ff5fa2', '#ffb52e']); g.ball(c, 0, 1.62, 0.3, 0.22, 0.22, 0.14); k.ball('#111111', 0, 1.62, 0.42, 0.1, 0.14, 0.05, 1); },
  orb(k, g, r, th) { k.cyl(th.wall2, 0, 0.3, 0, 0.2, 0.4, 0.6, 6); g.add(G.torus(0.08, 20), th.trim, 0, 1.4, 0, 0.55, 0.55, 0.55, 0.4, 0.5); g.ball(r.pick(['#ff5fa2', '#7dffe0', '#ffffff']), 0, 1.4, 0, 0.25); },
};
const SETS = {
  lounge: ['lava', 'plant', 'speaker', 'beanbag', 'books', 'lava'],
  garden: ['gnome', 'flamingo', 'flowers', 'tree', 'shroom', 'flowers'],
  servo: ['cone', 'tyres', 'esky', 'sign', 'bin', 'cone'],
  kebab: ['stool', 'neon', 'crates', 'bin', 'plant', 'neon'],
  suds: ['washer', 'basket', 'bubbles', 'plant', 'bubbles', 'basket'],
  moon: ['crystal', 'rock', 'dish', 'crystal', 'rock', 'orb'],
  shroom: ['bigshroom', 'shroom', 'shroom', 'eye', 'crystal', 'flowers'],
  edge: ['pillar', 'orb', 'eye', 'crystal', 'pillar', 'orb'],
};
export const propSet = th => SETS[th.props] ?? SETS.edge;
export function addProp(name, k, g, r, th) { PROPS[name](k, g, r, th); }

// ---------- pickups ----------
export function snackGeo() {
  // a puffy, crinkled crisp
  const sub = new THREE.SphereGeometry(0.42, 14, 6).toNonIndexed();
  const p = sub.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x, y * 0.22 + (x * x - z * z) * 1.5 + Math.sin(x * 22) * 0.018, z * 0.85); }
  sub.computeVertexNormals();
  const k = new Kit(); k.add(sub, v => (Math.sin(v.x * 40 + v.z * 31) > 0.86 ? '#e08a1e' : '#ffd45a'), 0, 0, 0, 1, 1, 1, 1.1);
  return k.geometry();
}
export function makeDonut(gold = true) {
  return built('donut' + gold, (k, g) => {
    k.add(G.torus(0.42, 22), '#e0a050', 0, 0, 0, 0.5, 0.5, 0.5);
    g.add(G.torus(0.36, 22), gold ? '#ffcf2e' : '#ff6fb0', 0, 0, 0.09, 0.5, 0.5, 0.42);
    const r = rng(4);
    for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2, d = 0.5 + (r() - 0.5) * 0.18; k.box(['#ff4f8a', '#4fe0ff', '#ffffff', '#8f6bff'][i % 4], Math.cos(a) * d, Math.sin(a) * d, 0.25, 0.13, 0.045, 0.04, 0, 0, r() * 3); }
  });
}
// The contested prize in a race: one perfect pie.
export function makePie() {
  const grp = built('pie', (k, g) => {
    k.cyl('#d8dde8', 0, -0.12, 0, 0.75, 0.55, 0.36, 18);
    k.add(G.torus(0.25, 20), '#e8a040', 0, 0.08, 0, 0.68, 0.68, 0.6, PI / 2);
    k.ball('#f0b050', 0, 0.1, 0, 0.66, 0.24, 0.66);
    k.ball('#e8322a', 0, 0.31, 0, 0.26, 0.1, 0.26); k.ball('#e8322a', 0.2, 0.27, 0.1, 0.14, 0.08, 0.12);
    for (let i = 0; i < 8; i++) g.add(G.octa(), '#fff3a0', Math.cos(i * PI / 4) * 1.05, 0, Math.sin(i * PI / 4) * 1.05, 0.07, 0.12, 0.07);
  });
  return grp;
}

// ---------- buzzkills ----------
// Grumpy hovering eyeballs in tiny business attire. They hate fun in every dimension.
export function makeBuzzkill(kind) {
  const root = new THREE.Group(), bodyG = new THREE.Group(); root.add(bodyG);
  const tint = { slide: '#ff4f6a', loom: '#b45cff', orbit: '#ff8a2a' }[kind] ?? '#ff4f6a';
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color(tint).multiplyScalar(0.25), transparent: false });
  const key = 'buzz' + kind;
  let c = geoCache.get(key);
  if (!c) {
    const k = new Kit();
    k.ball('#fff4f0', 0, 0, 0, 0.8, 0.8, 0.8, 3);
    const r = rng(kind.length);
    for (let i = 0; i < 9; i++) { const a = r() * 6.28, b = (r() - 0.5) * 2; const d = new THREE.Vector3(Math.cos(a) * Math.cos(b), Math.sin(b), -Math.abs(Math.sin(a)) * 0.8 - 0.2).normalize(); const e = d.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, 0.3)).normalize(); k.limb('#ff6a7a', d.multiplyScalar(0.79).toArray(), e.multiplyScalar(0.8).toArray(), 0.025, 0.015, 4); }
    k.ball(tint, 0, 0, 0.62, 0.46, 0.46, 0.24, 2);
    k.ball('#16081c', 0, 0, 0.8, kind === 'loom' ? 0.12 : 0.24, kind === 'loom' ? 0.32 : 0.24, 0.1, 2);
    k.ball('#ffffff', 0.12, 0.14, 0.88, 0.08, 0.08, 0.04, 1);
    // angry lids
    for (const s of [-1, 1]) k.add(G.rbox(0.2), '#3a1840', s * 0.3, 0.47, 0.62, 0.62, 0.17, 0.3, 0.3, 0, s * 0.5);
    k.add(G.hemi(16), tint, 0, 0.18, -0.08, 0.86, 0.72, 0.84, -0.5);
    if (kind === 'slide') { for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; k.push(0, 0, 0, a, 0); k.cone('#3a1840', 0, 0, -0.95, 0.16, 0.5, 6, -PI / 2); k.pop(); } }
    if (kind === 'loom') { k.cyl('#2a1838', 0, 0.78, -0.1, 0.62, 0.62, 0.06, 16); k.cyl('#2a1838', 0, 1.1, -0.1, 0.38, 0.4, 0.6, 14); k.cyl(tint, 0, 0.9, -0.1, 0.41, 0.41, 0.12, 14); }
    if (kind === 'orbit') { k.add(G.torus(0.07, 24), '#3a1840', 0, 0, 0, 1.15, 1.15, 1.15, PI / 2 - 0.3); for (const s of [-1, 1]) k.cone('#3a1840', s * 0.45, 0.85, 0, 0.16, 0.5, 6, 0, 0, -s * 0.5); }
    // necktie
    k.box('#ffffff', 0, -0.72, 0.42, 0.4, 0.14, 0.1, 0.5); k.add(G.octa(), '#2a3a8a', 0, -1.0, 0.5, 0.13, 0.3, 0.05);
    c = { k: k.geometry() }; geoCache.set(key, c);
  }
  const mesh = new THREE.Mesh(c.k, m); bodyG.add(mesh);
  const glow = glowSprite(tint, 3.4, 0.55); root.add(glow);
  return { root, body: bodyG, mat: m, glow, tint };
}

// Lettered marker: a fat badge reading A or B.
export function badgeTex(letter, bg, fg = '#2a1030') {
  return canvasTex(256, 256, (g, w) => {
    g.translate(w / 2, w / 2);
    g.fillStyle = '#2a1030'; g.beginPath(); g.arc(0, 8, 108, 0, 7); g.fill();
    g.fillStyle = bg; g.strokeStyle = '#2a1030'; g.lineWidth = 14; g.beginPath(); g.arc(0, 0, 104, 0, 7); g.fill(); g.stroke();
    g.fillStyle = fg; g.font = '150px Shrikhand, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letter, 0, 12);
  });
}
