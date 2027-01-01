// The camp outside the gates of Elysium Deep. Backdrop for every menu; each
// building grows in the scene as it is upgraded.
import { Mesh, MAT, F, lin } from './mesh.js';
import { PROPS } from './props.js';
import { kit } from './models.js';
import { SH, EL } from './fx.js';
import { play } from './anim.js';
import { gearLook } from './view.js';
import { randomLook } from './hero.js';
import { PETS, CAMP } from './content.js';
import { rng, clamp, damp, lerp, TAU } from './util.js';

const { M, GOLD } = kit;
const PI = Math.PI;
const FIRE = [-2.3, -1.6];
// Where each building stands: [x, z, facing]
const SPOTS = { fire: [...FIRE, 0], bench: [4.6, -2.6, -0.5], kitchen: [-5.6, -3.4, 0.6], library: [-7.6, 0.6, 1.1], garden: [7.4, 0.8, -1.0], market: [2.6, -6.6, -0.2], kennel: [3.3, 0.4, -0.9], radio: [-3.4, -7.2, 0.3] };

const wood = (m, c = '#9a7a5a') => m.mat(MAT.wood, c, { s: 1 });
const tarp = (m, c) => m.mat(MAT.cloth, c, { r: 0.8, s: 1 });
const sheet = (m, nu, nv, fn) => { m.patch(nu, nv, fn, { su: 3, sv: 3 }); m.patch(nu, nv, fn, { su: 3, sv: 3, flip: true }); };
const glow = (m, c, e = 4) => m.mat(MAT.glow, c, { e });

function tent(m, c, s = 1) {
  m.push().at(0, 0, 0, 0, 0, 0, s);
  tarp(m, c);
  sheet(m, 10, 6, (u, v) => { const a = u * PI, sag = Math.sin(v * PI) * 0.06; return [Math.cos(a) * 1.1, Math.sin(a) * (1.25 - sag) * (0.85 + 0.15 * Math.sin(v * PI)), (v - 0.5) * 2.2]; });
  m.mat(MAT.flat, '#120c08', { r: 1 }); m.extrude([[-0.5, 0], [0.5, 0], [0.3, 0.7], [0, 0.95], [-0.3, 0.7]], 0.02, 1.0);
  glow(m, '#ff9a40', 0.5); m.extrude([[-0.3, 0.02], [0.3, 0.02], [0.15, 0.5], [0, 0.62], [-0.15, 0.5]], 0.01, 1.03);
  M.metal(m, '#888888'); for (const z of [-1.1, 0, 1.1]) { const pts = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * PI; pts.push([Math.cos(a) * 1.12, Math.sin(a) * (z ? 1.08 : 1.21), z]); } m.tube(pts, 0.015, 4); }
  m.pop();
}
function shack(m, R, w, h, d, c) {
  m.mat(MAT.rust, c, { m: 0.4, r: 0.6, s: 0.7 });
  m.box(0, 0, 0, w, h, d);
  m.mat(MAT.grime, '#5a5048', { r: 0.6, m: 0.3 }); for (let x = -w / 2 + 0.1; x < w / 2; x += 0.25) m.box(x, 0, d / 2, 0.06, h, 0.04);
  wood(m, '#6a5040'); m.push().at(0, h + 0.1, 0.1, 0, 0.12); m.box(0, 0, 0, w + 0.5, 0.08, d + 0.7, 0, { bottom: true }); m.pop();
  m.mat(MAT.flat, '#15100c'); m.box(-w * 0.2, 0, d / 2 + 0.03, 0.8, 1.8, 0.02);
  glow(m, '#ffa850', R.range(1.5, 3)); m.box(w * 0.22, 1.0, d / 2 + 0.03, 0.6, 0.5, 0.02);
  wood(m); m.box(w * 0.22, 0.95, d / 2 + 0.05, 0.75, 0.06, 0.08); m.box(w * 0.22, 1.0, d / 2 + 0.05, 0.04, 0.5, 0.03);
}
function awning(m, w, d, h, c1, c2) {
  wood(m, '#6a5040'); for (const x of [-1, 1]) for (const z of [-1, 1]) m.rod([x * w / 2, 0, z * d / 2], [x * w / 2, h + (z < 0 ? 0.4 : 0), z * d / 2], 0.04);
  const n = 6;
  for (let i = 0; i < n; i++) { tarp(m, i % 2 ? c1 : c2); sheet(m, 1, 4, (u, v) => [((i + u) / n - 0.5) * (w + 0.3), h + 0.42 - v * 0.42 - Math.sin(v * PI) * 0.08, (v - 0.5) * (d + 0.3)]); }
}
function table(m, w = 1.8, d = 0.8, h = 0.85) { wood(m); m.box(0, h, 0, w, 0.07, d, 0, { bottom: true }); wood(m, '#6a5040'); for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(x * (w / 2 - 0.08), 0, z * (d / 2 - 0.08), 0.07, h, 0.07); }
function lantern(m, x, y, z, c = '#ffb060') { M.metal(m, '#333333'); m.cyl(x, y + 0.2, z, 0.1, 0.04, 8, 0.05); m.cyl(x, y - 0.03, z, 0.1, 0.04, 8); glow(m, c, 6); m.cyl(x, y, z, 0.07, 0.2, 8); }

const BUILD = {
  fire(m, R, lv, out) {
    const r = 0.55 + lv * 0.09;
    m.mat(MAT.concrete, '#8a847c', { s: 1.5 });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; m.sphere(Math.cos(a) * r, 0.1, Math.sin(a) * r, 0.18, 0.15, 0.16, 6, 4); }
    glow(m, '#ff4a10', 4); m.disc(0, 0.06, 0, r * 0.85, 12);
    wood(m, '#3a2a20'); for (let i = 0; i < 5; i++) { const a = i * 1.3; m.rod([Math.cos(a) * r * 0.8, 0.05, Math.sin(a) * r * 0.8], [Math.cos(a) * 0.05, 0.5 + lv * 0.08, Math.sin(a) * 0.05], 0.07); }
    for (let i = 0; i < 1 + lv; i++) { const a = 2.2 + i * 0.95; m.push().at(Math.cos(a) * (r + 1.5), 0, Math.sin(a) * (r + 1.5), -a + PI / 2); if (i % 2) { wood(m, '#8a6a50'); m.rod([-0.7, 0.2, 0], [0.7, 0.2, 0], 0.2, 8); } else { wood(m); m.box(0, 0, 0, 0.6, 0.42, 0.45, 0.02); tarp(m, R.pick(['#7a2a20', '#2a4a6a', '#6a5a2a'])); m.box(0, 0.42, 0, 0.62, 0.08, 0.47, 0.03); } m.pop(); }
    if (lv >= 3) { M.metal(m, '#333333'); for (let i = 0; i < 3; i++) { const a = i * 2.09; m.rod([Math.cos(a) * (r + 0.3), 0, Math.sin(a) * (r + 0.3)], [0, 2.2, 0], 0.03); } m.rod([0, 2.2, 0], [0, 1.3, 0], 0.01); m.lathe(0, 0.95, 0, [[0, 0], [0.2, 0.03], [0.28, 0.2], [0.25, 0.35]], 12); }
    out.fire = 0.8 + lv * 0.15;
  },
  bench(m, R, lv, out) {
    table(m, 2, 0.9);
    M.metal(m, '#55585c'); m.box(-0.5, 0.92, 0, 0.5, 0.18, 0.2, 0.02); m.box(-0.5, 1.1, 0, 0.7, 0.1, 0.24, 0.02);
    M.paint(m, '#a02a20'); m.box(0.5, 0.92, 0.1, 0.5, 0.22, 0.25, 0.02);
    if (lv >= 2) { wood(m, '#7a6048'); m.box(0, 0.9, -0.42, 2, 1.1, 0.05); M.metal(m, '#aaaaaa'); for (let i = 0; i < 7; i++) m.box(-0.8 + i * 0.27, 1.3 + (i % 2) * 0.2, -0.38, 0.05, 0.35, 0.03); }
    if (lv >= 3) awning(m, 2.4, 1.4, 2.3, '#3a5a7a', '#4a6a8a');
    if (lv >= 4) { m.push().at(1.9, 0, 0, 0, 0, 0, 0.8); PROPS.generator(m, R); m.pop(); }
    if (lv >= 5) { m.push().at(-1.8, 0, 0); PROPS.safe(m, R); m.pop(); }
    lantern(m, 0.85, 0.95, -0.25); out.light = [0.8, 1.6, 0.6, '#ffb060', 5];
  },
  kitchen(m, R, lv, out) {
    m.mat(MAT.rust, '#8a7060', { m: 0.4 }); m.cyl(0, 0, 0, 0.4, 0.7, 12);
    M.metal(m, '#9a9a9a', 0.35); m.lathe(0, 0.7, 0, [[0, 0], [0.42, 0], [0.45, 0.45], [0.4, 0.45]], 14);
    m.mat(MAT.flat, '#b0602a', { r: 0.2, e: 0.3 }); m.disc(0, 1.1, 0, 0.4, 14);
    out.steam = [0, 1.2, 0];
    if (lv >= 2) { m.push().at(1.5, 0, 0.2); table(m, 1.4, 0.7); M.flat(m, '#d8d0c0'); for (let i = 0; i < 5; i++) m.cyl(-0.4 + (i % 3) * 0.3, 0.92 + (i > 2 ? 0.08 : 0), 0, 0.12, 0.07, 10, 0.15); m.pop(); }
    if (lv >= 3) { m.push().at(0.7, 0, 0); awning(m, 3.4, 1.8, 2.3, '#8a2a20', '#c8b8a0'); m.pop(); }
    if (lv >= 4) { m.push().at(-1.4, 0, -0.3); PROPS.barrels(m, R); m.pop(); }
    if (lv >= 5) { m.push().at(0.6, 0, -2.2); shack(m, R, 3, 2.4, 2, '#a08070'); m.pop(); }
    lantern(m, -0.6, 2.0, 0.6); wood(m); m.rod([-0.6, 0, 0.6], [-0.6, 2, 0.6], 0.03); out.light = [0, 2, 1, '#ffa050', 5];
  },
  library(m, R, lv, out) {
    for (let k = 0; k < Math.min(3, lv); k++) {
      m.push().at((k - (Math.min(3, lv) - 1) / 2) * 1.3, 0, 0);
      wood(m, '#7a5a40'); m.box(0, 0, -0.18, 1.2, 2, 0.05); for (const s of [-1, 1]) m.box(s * 0.6, 0, 0, 0.06, 2, 0.4);
      for (let r = 0; r < 4; r++) {
        wood(m, '#7a5a40'); m.box(0, 0.1 + r * 0.47, 0, 1.2, 0.04, 0.4);
        for (let x = -0.52; x < 0.5; x += 0.08) if (R() < 0.85) { m.mat(MAT.flat, R.pick(['#7a2a20', '#2a4a6a', '#3a6a3a', '#a08040', '#c8c0b0', '#5a3a5a']), { r: 0.7 }); m.box(x, 0.14 + r * 0.47, 0.02, 0.065, R.range(0.25, 0.36), 0.26); }
      }
      wood(m, '#7a5a40'); m.box(0, 2, 0, 1.3, 0.06, 0.45); m.pop();
    }
    if (lv >= 4) { m.push().at(0, 0, 1.6, PI, 0, 0, 0.8); PROPS.sofa(m, R); m.pop(); }
    if (lv >= 5) awning(m, 4.4, 2.6, 2.6, '#3a6a4a', '#c8b890');
    lantern(m, 0, 2.1, 0); out.light = [0, 2.4, 1, '#ffc070', 5];
  },
  garden(m, R, lv, out) {
    const plant = (x, y, z, s) => {
      for (let i = 0; i < 4; i++) { m.mat(MAT.flat, R.pick(['#2e5a24', '#3c6a2a', '#4a7a30']), { r: 0.6, f: F.foliage }); m.sphere(x + R.range(-0.15, 0.15) * s, y + (0.2 + i * 0.16) * s, z + R.range(-0.15, 0.15) * s, 0.2 * s, 0.14 * s, 0.2 * s, 6, 4); }
      m.mat(MAT.flat, '#d02a18', { r: 0.3 }); for (let i = 0; i < 4; i++) m.sphere(x + R.range(-0.22, 0.22) * s, y + R.range(0.2, 0.7) * s, z + 0.18 * s, 0.05, 0.05, 0.05, 6, 4);
    };
    wood(m, '#a07858'); m.lathe(0, 0, 0, [[1.2, 0], [1.25, 0.7], [1.1, 0.7], [1.08, 0.5]], 24); m.mat(MAT.flat, '#2a1e14', { r: 1 }); m.disc(0, 0.62, 0, 1.1, 20);
    for (let i = 0; i < 3 + lv; i++) { const a = i * 2.4, r = 0.25 + (i % 3) * 0.3; plant(Math.cos(a) * r, 0.6, Math.sin(a) * r, 1); }
    for (let i = 1; i < lv; i++) { const x = (i % 2 ? 1 : -1) * 2.1, z = i > 2 ? -1.6 : 0.2; wood(m); m.box(x, 0, z, 1.2, 0.45, 1.2); m.mat(MAT.flat, '#2a1e14', { r: 1 }); m.box(x, 0.45, z, 1.05, 0.02, 1.05); plant(x - 0.25, 0.45, z, 0.8); plant(x + 0.25, 0.45, z + 0.2, 0.9); }
    if (lv >= 3) { M.metal(m, '#444444'); m.rod([0, 0.6, 0], [0, 2.6, 0], 0.03); m.rod([-0.8, 2.6, 0], [0.8, 2.6, 0], 0.03); glow(m, '#ff60d0', 5); m.box(0, 2.5, 0, 1.5, 0.06, 0.12, 0, { bottom: true }); out.light = [0, 2.3, 0, '#ff70d0', 6]; }
    else out.light = [0, 2, 1, '#ffc080', 3];
  },
  market(m, R, lv, out) {
    for (let k = 0; k < Math.min(3, 1 + (lv >> 1)); k++) {
      m.push().at(k === 0 ? 0 : k === 1 ? 2.8 : -2.8, 0, k ? 0.8 : 0, k === 1 ? -0.4 : k === 2 ? 0.4 : 0);
      table(m, 2, 0.8); awning(m, 2.2, 1.3, 2.2, ['#a06a20', '#6a2a6a', '#2a6a6a'][k], '#c8b8a0');
      for (let i = 0; i < 4 + lv; i++) { const x = R.range(-0.85, 0.85), z = R.range(-0.25, 0.25); if (i % 3 === 0) { M.metal(m, GOLD, 0.3); m.lathe(x, 0.92, z, [[0.08, 0], [0.12, 0.12], [0.05, 0.25], [0.07, 0.3]], 8); } else if (i % 3 === 1) { glow(m, R.pick(['#60ffb0', '#60c0ff', '#ff8040']), 2); m.cyl(x, 0.92, z, 0.05, 0.2, 6); } else { tarp(m, R.pick(['#7a2a20', '#2a4a6a'])); m.box(x, 0.92, z, 0.3, 0.12, 0.25, 0.03); } }
      lantern(m, 0, 2.0, 0.4); m.pop();
    }
    out.light = [0, 2.2, 1, '#ffb860', 6];
  },
  kennel(m, R, lv, out) {
    const s = 0.8 + lv * 0.1; m.push().at(0, 0, 0, 0, 0, 0, s);
    wood(m, '#a08060'); m.box(0, 0, 0, 1.1, 0.8, 1.1);
    M.paint(m, lv >= 4 ? '#8a1a20' : '#5a6a4a'); m.extrude([[-0.7, 0.78], [0.7, 0.78], [0, 1.35]], 1.3);
    m.mat(MAT.flat, '#0c0806'); m.extrude([[-0.25, 0.02], [0.25, 0.02], [0.25, 0.4], [0, 0.62], [-0.25, 0.4]], 0.02, 0.56);
    if (lv >= 2) { M.metal(m, '#aaaaaa'); m.cyl(0.8, 0, 0.5, 0.15, 0.08, 10, 0.12); }
    if (lv >= 3) { tarp(m, '#c8a0b0'); m.box(0, 0, 0.9, 0.8, 0.1, 0.5, 0.04); }
    if (lv >= 5) { M.metal(m, GOLD, 0.3); m.sphere(0, 1.42, 0.6, 0.1, 0.1, 0.1, 8); }
    m.pop();
  },
  radio(m, R, lv, out) {
    const h = 3 + lv * 1.1; M.metal(m, '#8a8a8a');
    const leg = (i, y) => { const a = i * 2.094, r = 0.6 * (1 - y / h) + 0.08; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
    for (let i = 0; i < 3; i++) { m.rod(leg(i, 0), leg(i, h), 0.035); for (let y = 0; y < h - 0.8; y += 0.8) m.rod(leg(i, y), leg(i + 1, y + 0.8), 0.015, 4); }
    glow(m, '#ff2010', 10); m.sphere(0, h + 0.1, 0, 0.1, 0.1, 0.1, 8); out.beacon = [0, h + 0.1, 0];
    M.paint(m, '#3a4a3a'); m.box(0.9, 0, 0.4, 0.8, 0.9, 0.5, 0.03); m.mat(MAT.screen, '#60ff90', { e: 2.5 }); m.quad([0.6, 0.5, 0.66], [1.2, 0.5, 0.66], [1.2, 0.8, 0.66], [0.6, 0.8, 0.66], [0, 1, 1, 1, 1, 0, 0, 0]);
    if (lv >= 3) { M.flat(m, '#c8c8c8', 0.4); m.push().at(0.3, h * 0.7, 0.3, 0.4, 1.2); m.lathe(0, 0, 0, [[0, 0], [0.4, 0.08], [0.7, 0.3]], 14); m.lathe(0, 0, 0, [[0.7, 0.29], [0.4, 0.07], [0, -0.01]], 14); m.pop(); }
    out.light = [0.9, 1.2, 1.2, '#60ff90', 2.5];
  },
};

function buildCamp(levels, quality) {
  const R = rng(2087), m = new Mesh(32768), fl = new Mesh(64), far = new Mesh(16384);
  const lights = [], out = { glows: [], steam: [], beacon: null, fire: 0.7 };
  const S = 60;
  fl.mat(MAT.asphalt, '#9a9690', { f: F.floor });
  fl.quad([-S, 0, S], [S, 0, S], [S, 0, -S], [-S, 0, -S], [0, 24, 24, 24, 24, 0, 0, 0]);
  const place = (x, z, r, fn, s = 1) => { m.push().at(x, 0, z, r, 0, 0, s); m.ao = (px, py) => 0.55 + 0.45 * clamp(py / 0.9); fn(); m.ao = null; m.pop(); };

  // ---- the gate of Elysium Deep ----
  place(0, -17, 0, () => {
    m.mat(MAT.wall, '#8a8680', { s: 0.2 });
    m.box(-9, 0, 0, 10, 9, 5); m.box(9, 0, 0, 10, 9, 5); m.box(0, 6.2, 0, 8, 2.8, 5, 0, { bottom: true });
    m.extrude([[-22, 0], [-14, 0], [-14, 9]], 5); m.extrude([[14, 0], [22, 0], [14, 9]], 5);
    m.mat(MAT.marble, '#3a3436', { s: 0.4 }); for (const s of [-1, 1]) { m.box(s * 4.6, 0, 2.6, 1.4, 7.6, 1.2, 0.05); m.box(s * 4.6, 0, 2.7, 1.8, 0.8, 1.5, 0.05); }
    m.box(0, 6.4, 2.7, 11.4, 1.6, 1.3, 0.05, { bottom: true });
    m.mat(MAT.metal, GOLD, { m: 1, r: 0.3 }); m.box(0, 6.35, 3.3, 11.5, 0.15, 0.2); m.box(0, 7.95, 3.3, 11.5, 0.15, 0.2);
    for (const s of [-1, 1]) m.box(s * 3.95, 0, 3.0, 0.15, 6.4, 0.3);
    // gilded crest: a crown over a coin
    m.push().at(0, 9.6, 2.6, 0, PI / 2); m.cyl(0, -0.2, 0, 1.7, 0.4, 32, 1.7, 2); m.pop();
    m.mat(MAT.marble, '#2a2426'); m.push().at(0, 9.6, 2.82, 0, PI / 2); m.cyl(0, 0, 0, 1.35, 0.05, 32); m.pop();
    glow(m, '#ffb840', 3); m.extrude([[-0.8, 9.0], [0.8, 9.0], [1.0, 10.3], [0.45, 9.8], [0, 10.6], [-0.45, 9.8], [-1.0, 10.3]], 0.1, 2.88);
    for (let i = -4; i <= 4; i++) { glow(m, '#ffc060', i === 2 || i === -3 ? 0.3 : 2.5); m.box(i * 1.05, 6.95, 3.37, 0.6, 0.5, 0.04); }
    // blast doors, one forced ajar
    m.mat(MAT.flat, '#050505', { r: 1 }); m.box(0, 0, -1.5, 8, 6.2, 0.2);
    m.mat(MAT.panel, '#6a6e74', { m: 0.8, s: 0.4 }); m.box(-2.3, 0, 0.5, 3.6, 6.2, 0.8, 0.05);
    m.push().at(3.4, 0, 0.2, -0.5); m.box(-1.2, 0, 0, 3.4, 6.2, 0.8, 0.05); m.pop();
    m.mat(MAT.grime, '#c89a18', { r: 0.6 }); for (let i = 0; i < 6; i++) { m.push().at(-3.7 + i * 0.6, 0.6, 0.91, 0, 0, 0.6); m.box(0, -0.4, 0, 0.25, 0.8, 0.02); m.pop(); }
    glow(m, '#ff3a20', 0.9); m.box(0.6, 0, -1.3, 2.5, 5.5, 0.05); glow(m, '#ff5020', 4); for (let i = 0; i < 5; i++) m.box(0.6, 0.6 + i * 1.1, -1.25, 2.2, 0.06, 0.05);
    // graffiti-ish survivors' banner across the gate
    tarp(m, '#8a2a20'); sheet(m, 10, 3, (u, v) => [-12 + u * 5.5, 5.6 - v * 1.8 - Math.sin(u * PI) * 0.3, 2.62 + Math.sin(u * 20) * 0.04]);
    tarp(m, '#d8d0b8'); m.extrude([[-10.2, 4.0], [-8.3, 4.0], [-9.25, 5.1]], 0.02, 2.7);
  }, 0.72);
  lights.push({ x: 0.6, z: -14, c: lin('#ff4020'), r: 14, i: 4 }, { x: 0, z: -13, c: lin('#ffb050'), r: 10, i: 2.5 });
  for (const s of [-1, 1]) { place(s * 6, -13.5, s * -0.3, () => PROPS.statue(m, R, 'vault'), 1.3); lights.push({ x: s * 6, z: -12, c: lin('#ffc070'), r: 6, i: 2 }); }
  place(-10, -11, 0.4, () => PROPS.barrier(m, R)); place(11, -11, -0.5, () => PROPS.barrier(m, R)); place(-15, -7, 1.2, () => PROPS.car(m, rng(3)));
  place(15, -7, -0.8, () => PROPS.car(m, rng(11)));

  // ---- overpass ----
  far.mat(MAT.concrete, '#6a6662', { s: 0.15 });
  far.push().at(0, 0, -34, 0.25); far.box(0, 15, 0, 160, 2.2, 12, 0, { bottom: true }); far.box(0, 17.2, 5.8, 160, 1.2, 0.5);
  for (let x = -60; x <= 60; x += 24) { far.box(x, 0, 0, 3, 15, 3); far.box(x, 13.5, 0, 4, 1.5, 10, 0, { bottom: true }); }
  for (let x = -70; x <= 70; x += 14) if (R() < 0.6) { glow(far, '#ffa040', 6); far.box(x, 18.6, 6, 1.2, 0.3, 0.3, 0, { bottom: true }); }
  far.pop();
  // ---- skyline ----
  for (let i = 0; i < 46; i++) {
    const a = -1.5 + (i / 45) * 3 + R.range(-0.03, 0.03), d = R.range(70, 120), w = R.range(8, 18), h = R.range(25, 95) * (Math.abs(a) < 0.3 ? 1.3 : 1);
    far.push().at(Math.sin(a) * d, -5, -Math.cos(a) * d, -a);
    far.mat(MAT.flat, R.pick(['#1a1c24', '#20222c', '#16181e']), { r: 0.6 }); far.box(0, 0, 0, w, h, w);
    if (R() < 0.5) far.box(0, h, 0, w * 0.6, h * 0.15, w * 0.6);
    const wc = R.pick(['#ffb060', '#ffd090', '#80c0ff', '#ff6080']);
    for (let y = 14; y < h - 3; y += 4) for (let x = -w / 2 + 1.5; x < w / 2 - 1; x += 3) if (R() < 0.16) { glow(far, wc, R.range(1, 3.5)); far.quad([x, y, w / 2 + 0.1], [x + 1.6, y, w / 2 + 0.1], [x + 1.6, y + 1.8, w / 2 + 0.1], [x, y + 1.8, w / 2 + 0.1]); }
    if (R() < 0.18) { far.mat(MAT.screen, R.pick(['#ff3080', '#30c0ff', '#ffb020', '#a050ff']), { e: 3 }); const y = R.range(25, h - 12); far.quad([-w * 0.4, y, w / 2 + 0.3], [w * 0.4, y, w / 2 + 0.3], [w * 0.4, y + 8, w / 2 + 0.3], [-w * 0.4, y + 8, w / 2 + 0.3], [0, 1, 1, 1, 1, 0, 0, 0]); }
    if (h > 70) { glow(far, '#ff2010', 12); far.box(0, h + (h * 0.15), 0, 0.8, 0.8, 0.8); }
    far.pop();
  }
  // dusk sky dome
  const sky = new Mesh(2048);
  sky.mat(MAT.glow, '#ffffff', { e: 1, f: F.sky });
  const base = sky.n;
  sky.patch(24, 10, (u, v) => { const a = u * TAU, e = -0.1 + v * 1.6; return [Math.cos(a) * Math.cos(e) * 180, Math.sin(e) * 180, Math.sin(a) * Math.cos(e) * 180]; });
  for (let i = base; i < sky.n; i++) {
    const o = i * 20, y = clamp(sky.v[o + 1] / 120), x = sky.v[o] / 180;
    const hor = [0.95, 0.42, 0.22], mid = [0.36, 0.2, 0.36], top = [0.05, 0.07, 0.16], k = 0.75 + 0.35 * clamp(0.5 - x);
    const c = y < 0.3 ? hor.map((h, j) => lerp(h, mid[j], y / 0.3)) : mid.map((h, j) => lerp(h, top[j], (y - 0.3) / 0.7));
    sky.v[o + 8] = c[0] * k; sky.v[o + 9] = c[1] * k; sky.v[o + 10] = c[2] * k; sky.v[o + 11] = 0.9;
  }

  // ---- always-there shelters ----
  const total = levels.reduce((a, b) => a + b, 0);
  const homes = [[-10, -1, 1.3, '#b0602a'], [10.5, -2, -1.2, '#3a6a8a'], [-8.5, -7.5, 0.8, '#5a7a3a'], [9, -8.5, -0.7, '#8a3a3a'], [-11.5, 4, 1.6, '#a08a30'], [12, 5, -1.7, '#5a4a7a']];
  homes.forEach(([x, z, r, c], i) => { if (i < 3 + (total >> 2)) place(x, z, r, () => (total > 12 + i * 3 ? shack(m, R, 2.6, 2.2, 2.2, c) : tent(m, c, 1.1))); });
  place(9.5, 3.5, 0.5, () => PROPS.crates(m, R), 0.8); place(-9.5, 5, 0, () => PROPS.tires(m, R), 0.9); place(-9, 2.8, 1, () => PROPS.barrels(m, R));
  place(6.5, -5.5, 0.2, () => PROPS.sofa(m, R));
  for (let i = 0; i < 26; i++) { const a = R() * TAU, d = R.range(6, 18), x = Math.cos(a) * d, z = Math.sin(a) * d; if (z < -13 || (z > 2 && Math.abs(x) < 7)) continue; place(x, z, R() * 6, () => PROPS[R.pick(['rubble', 'rubble', 'cardboard', 'trash', 'papers'])](m, R)); }

  // ---- buildings ----
  CAMP.forEach((c, i) => {
    const lv = levels[i] || 0, [x, z, r] = SPOTS[c.id];
    if (!lv && c.id !== 'fire') { // a marked-out plot
      place(x, z, r, () => { wood(m); for (const [a, b] of [[-0.8, -0.6], [0.8, -0.6], [-0.8, 0.6], [0.8, 0.6]]) m.box(a, 0, b, 0.06, 0.4, 0.06); M.flat(m, '#c8a020'); m.box(0, 0.3, 0.6, 1.6, 0.02, 0.02); m.box(0, 0.3, -0.6, 1.6, 0.02, 0.02); });
      return;
    }
    const o = {}; place(x, z, r, () => BUILD[c.id](m, rng(i * 31 + 1), lv, o));
    const W = (a, y, b) => [x + a * Math.cos(r) + b * Math.sin(r), y, z - a * Math.sin(r) + b * Math.cos(r)];
    if (o.light) { const p = W(o.light[0], o.light[1], o.light[2]); lights.push({ x: p[0], z: p[2], c: lin(o.light[3]), r: 7, i: o.light[4] * 0.45 }); out.glows.push({ p, c: lin(o.light[3]) }); }
    if (o.steam) out.steam.push(W(...o.steam));
    if (o.beacon) out.beacon = W(...o.beacon);
    if (o.fire) out.fire = o.fire;
  });
  lights.push({ x: FIRE[0], z: FIRE[1], c: lin('#ff7a28'), r: 11, i: 3.2 * out.fire });

  // festoon lights strung between poles as the camp grows
  const poles = [[-6.5, 2.5], [-4.5, -5.5], [1, -4.5], [6, -0.5], [4.5, 3.5]];
  const nP = Math.min(poles.length, 2 + (total >> 2));
  for (let i = 0; i < nP; i++) { wood(m, '#5a4434'); m.rod([poles[i][0], 0, poles[i][1]], [poles[i][0], 3.6, poles[i][1]], 0.06); }
  for (let i = 0; i + 1 < nP; i++) {
    const [ax, az] = poles[i], [bx, bz] = poles[i + 1], pts = [];
    for (let k = 0; k <= 12; k++) { const u = k / 12; pts.push([lerp(ax, bx, u), 3.5 - Math.sin(u * PI) * 0.6, lerp(az, bz, u)]); }
    m.mat(MAT.flat, '#111111'); m.tube(pts, 0.012, 3, { cap: false });
    for (let k = 1; k < 12; k++) { const c = total > 10 ? ['#ffb050', '#ff7050', '#ffe0a0', '#80d0ff'][k % 4] : '#ffb050'; glow(m, c, 7); m.sphere(pts[k][0], pts[k][1] - 0.08, pts[k][2], 0.05, 0.06, 0.05, 6, 4); }
    lights.push({ x: (ax + bx) / 2, z: (az + bz) / 2, c: lin('#ffb060'), r: 6, i: 1.2 });
  }

  // ---- baked light ----
  const n = quality === 'low' ? 64 : 128, size = 64, x0 = -32, light = new Uint8Array(n * n * 4), dir = new Uint8Array(n * n * 4), mask = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) / n * size, z = x0 + (j + 0.5) / n * size, k = (j * n + i) * 4;
    let r = 0, g = 0, b = 0, dx = 0, dz = 0, w = 0;
    for (const L of lights) {
      const ex = L.x - x, ez = L.z - z, d2 = ex * ex + ez * ez; if (d2 > L.r * L.r) continue;
      const f = (1 - d2 / (L.r * L.r)) ** 2 * L.i * 4 / (d2 * 0.5 + 3), l = Math.sqrt(d2 + 4);
      r += L.c[0] * f; g += L.c[1] * f; b += L.c[2] * f; dx += ex / l * f; dz += ez / l * f; w += f;
    }
    light[k] = Math.min(255, Math.sqrt(r / 8) * 255); light[k + 1] = Math.min(255, Math.sqrt(g / 8) * 255); light[k + 2] = Math.min(255, Math.sqrt(b / 8) * 255); light[k + 3] = 255;
    const l = Math.hypot(dx, dz, w * 0.6) || 1;
    dir[k] = (dx / l * 0.5 + 0.5) * 255; dir[k + 1] = (w * 0.6 / l * 0.5 + 0.5) * 255; dir[k + 2] = (dz / l * 0.5 + 0.5) * 255; dir[k + 3] = w > 0.01 ? 200 : 0;
    const dc = Math.hypot(x, z + 2);
    mask[k] = clamp(0.42 + 0.3 * Math.sin(x * 0.45 + z * 0.3) * Math.cos(z * 0.5 - x * 0.2) + (dc < 6 ? -0.15 : 0.1)) * 255;
    mask[k + 1] = clamp(1.1 - dc / 9) * 255; mask[k + 2] = 255 * clamp(z < -14.5 ? 0.5 : 1); mask[k + 3] = 255;
  }
  const box = [-200, -10, -200, 200, 200, 200];
  return { chunks: [{ mesh: m, box, floor: false }, { mesh: far, box, floor: false, far: true }, { mesh: sky, box, floor: false, far: true }, { mesh: fl, box: [-S, 0, -S, S, 0.1, S], floor: true }], maps: { n, size, x0, z0: x0, light, dir, mask, fn: 1, fog: new Uint8Array([255]) }, ...out };
}

const ENV = { sky: [0.16, 0.15, 0.24], ground: [0.08, 0.06, 0.05], key: [0.9, 0.5, 0.32], keyDir: [-0.62, 0.42, -0.66], fog: [0.16, 0.08, 0.1], fogP: [18, 0.012, 0.75, 1], envA: [0.3, 0.16, 0.14], envB: [0.12, 0.12, 0.22], rim: 0.8, floor: [MAT.concrete, 0.8, 1, 0.6], exposure: 1.25, bloom: 0.6, lift: [0.006, 0.004, 0.012], gain: [1.05, 1, 0.97], sat: 1.08, vig: 0.6, lightK: 1, bg: [0.1, 0.06, 0.08], staticShadow: true };

// Camera framings: distance, height, yaw, and where on screen the hero sits.
const SHOTS = {
  title: { d: 6.5, y: 1.3, ty: 1.6, yaw: 0.28, sx: -0.38, sy: 0, pd: 8.5, psx: 0, psy: -0.02 },
  create: { d: 4.6, y: 1.35, ty: 1.05, yaw: 0.15, panel: 640, sy: 0, pd: 10.2, psx: 0, psy: -0.62 },
  camp: { d: 13, y: 4.4, ty: 1.2, yaw: 0.2, sx: -0.1, sy: -0.05, pd: 15, psx: 0, psy: -0.3, wide: 1 },
  build: { d: 15, y: 6, ty: 0.6, yaw: 0.2, panel: 600, sy: 0, pd: 20, psx: 0, psy: -0.64, wide: 1 },
  side: { d: 5.2, y: 1.5, ty: 1.05, yaw: 0.2, panel: 600, sy: 0, pd: 10.4, psx: 0, psy: -0.62 },
};

export class Camp {
  constructor(view) {
    this.v = view; this.key = null; this.spin = 0.35; this.spinV = 0; this.cam = null; this.shot = 'title';
    const R = rng(77);
    this.folk = [[-4.1, -2.4, 2], [-1.2, -3.6, 3], [-3.6, 0.2, 1], [5.6, -4.6, 4], [-6.6, -1.2, 5]].map(([x, z, cls]) => ({ x, z, cls, look: randomLook(R, cls), t: R() * 5 }));
  }
  load(levels) {
    const key = levels.join('');
    if (this.key === key && this.v.stage === this) return;
    const v = this.v, w = this.w = buildCamp(levels, v.level);
    v.r.setLevel(w.chunks, w.maps); w.chunks = null;
    Object.assign(v.r.env, ENV, { keyDir: ENV.keyDir.map(c => c / Math.hypot(...ENV.keyDir)) });
    Object.assign(v.r.post, { desat: 0, hurt: 0, fade: 1, pulse: 0 });
    if (v.stage !== this) { v.fx.reset(); v.actors.clear(); v.flyers = []; this.cam = null; }
    v.stage = this; v.g = null; this.key = key; this.total = levels.reduce((a, b) => a + b, 0);
  }
  cheer(act = 'shout') { const a = this.v.actors.get('me'); if (a) play(a.A, act, 0.8, 0.3); }
  built(i) { const [x, z] = SPOTS[CAMP[i].id]; this.v.fx.motes(x, 0.2, z, [1, 0.75, 0.3], 50, 1.5, { up: 4, life: 1.5, h: 1.5 }); this.v.fx.ring(x, z, 4, [1, 0.7, 0.3], 0.8); this.v.fx.smoke(x, 0.2, z, 10, { r: 1.2, s: 1, c: [0.4, 0.35, 0.3], a: 0.4, v: 2 }); }

  draw(hero, dt, o = {}) {
    const v = this.v, r = v.r, fx = v.fx, w = this.w;
    v.time += dt; v.frame = (v.frame || 0) + 1; const t = v.time;
    fx.flash = v.comfort.flash;
    r.begin(t); r.cut = [0, 0, 0, 0];
    const S = SHOTS[this.shot] || SHOTS.title, port = v.w / v.h < 1;
    // Beside a side panel the hero sits in the middle of the free space.
    const panel = S.panel ? Math.min(S.panel, v.h <= 520 ? Math.min(560, v.w * 0.62) : v.w) / v.w : 0;
    const want = { d: port ? S.pd : S.d * (S.panel && !S.wide && v.h <= 520 ? 1.15 : 1), y: S.y * (port ? 1.15 : 1), ty: S.ty, yaw: S.yaw, sx: port ? S.psx : S.panel ? panel : S.sx, sy: port ? S.psy : S.sy, tx: S.wide ? -0.5 : 0, tz: S.wide ? -2.5 : 0 };
    if (!this.cam) this.cam = { ...want };
    const k = o.snap ? 1 : damp(5, dt); for (const q in want) this.cam[q] += (want[q] - this.cam[q]) * k;
    const C = this.cam, sway = Math.sin(t * 0.13) * 0.12 * v.comfort.motion, yaw = C.yaw + sway, cam = r.cam;
    cam.fov = (port ? 44 : 36) * PI / 180; cam.near = 0.3; cam.far = 420; cam.up = null; cam.shadowR = 14;
    cam.at = [C.tx, C.ty, C.tz]; cam.eye = [C.tx + Math.sin(yaw) * C.d, C.y, C.tz + Math.cos(yaw) * C.d]; cam.shift = [C.sx, C.sy];
    if (o.camera) o.camera(cam, v, dt);
    r.setCamera();

    // fire and hero lighting
    const fl = 0.85 + 0.15 * Math.sin(t * 11) * Math.sin(t * 7.3), F = w.fire;
    r.light(FIRE[0], 1.3, FIRE[1], 14, 16 * fl * F, 6.5 * fl * F, 1.8 * fl * F, 10, 0);
    r.light(2.2, 2.8, 3.2, 9, 5.5, 4.6, 4.0, 9, 0);
    r.light(-1.5, 3, -3, 8, 2.5, 3.5, 7, 8, 0);
    r.light(0.6, 2.5, -15, 14, 10, 2, 0.8, 5, 0);

    if (hero && !o.hideHero) {
      this.spin += this.spinV * dt; this.spinV *= Math.exp(-4 * dt);
      const hm = v.heroModel(hero.cls, hero.look, gearLook(hero)), a = v.actor('me', hm);
      v.drawActor(a, 0, 0, 0, this.spin, 1.05, dt, { speed: 0, hold: hm.hold, shield: hm.shield, calm: true });
      v.blob(0, 0, 0.7, 0.7);
      const P = PETS[hero.pet];
      if (P && P.id !== 'none') { const pm = v.foe(P.id), pa = v.actor('pet', pm); v.drawActor(pa, 1.05, 0, 0.45, -0.5, P.id === 'rat' || P.id === 'cat' ? 1.3 : 0.85, dt, { speed: 0 }); v.blob(1.05, 0.45, 0.45, 0.5); }
    }
    const nF = Math.min(this.folk.length, 2 + (this.total >> 2));
    for (let i = 0; i < nF; i++) {
      if (i === 1 && S.panel && !S.wide && !o.camera) continue; // keep the backdrop behind the hero clear
      const f = this.folk[i], hm = v.heroModel(f.cls, f.look), a = v.actor('f' + i, hm);
      if ((f.t -= dt) < 0) { f.t = 4 + fx.R(0, 6); play(a.A, ['strum', 'cast', 'shout', 'raise'][i % 4], 1.4, 0.5); a.A.slow = true; }
      v.drawActor(a, f.x, 0, f.z, Math.atan2(FIRE[0] - f.x, FIRE[1] - f.z), 1, dt, { speed: 0, hold: hm.hold, calm: true });
      v.blob(f.x, f.z, 0.6);
    }
    for (let i = 0; i < 5; i++) { const a = i * 1.26; v.sprite(FIRE[0] + Math.cos(a) * 0.2 * F, 0.55 * F + (i ? 0 : 0.2), FIRE[1] + Math.sin(a) * 0.2 * F, (i ? 0.55 : 0.8) * F, EL.fire, 1.3, 0.9, SH.flame, { seed: i * 0.31, cover: 0.5 }); }
    v.sprite(FIRE[0], 0.8, FIRE[1], 2.6 * F, EL.fire, 0.22, fl);
    if (fx.rand() < dt * 14) fx.add({ x: FIRE[0] + fx.R(-0.3, 0.3), y: 0.6, z: FIRE[1] + fx.R(-0.3, 0.3), vx: fx.R(-0.4, 0.8), vy: fx.R(1.5, 3.2), vz: fx.R(-0.4, 0.4), life: fx.R(1.2, 3), s0: 0.03, s1: 0.01, c: [1, 0.5, 0.15], i: 9, flutter: 1 });
    if (fx.rand() < dt * 3) fx.smoke(FIRE[0], 1.6, FIRE[1], 1, { s: 0.8, up: 1.3, v: 0.3, life: 3.5, c: [0.06, 0.05, 0.05], a: 0.3, drag: 0.2 });
    for (const s of w.steam) if (fx.rand() < dt * 4) fx.smoke(s[0], s[1], s[2], 1, { s: 0.4, up: 0.8, v: 0.2, life: 2, c: [0.5, 0.48, 0.46], a: 0.2 });
    if (w.beacon && Math.sin(t * 3) > 0) v.sprite(...w.beacon, 0.8, [1, 0.1, 0.05], 3);
    if (fx.rand() < dt * 6) fx.add({ x: fx.R(-8, 8), y: fx.R(0.5, 5), z: fx.R(-8, 5), vx: fx.R(0.2, 0.6), vy: fx.R(-0.2, 0.1), vz: fx.R(-0.1, 0.2), life: 6, s0: 0.025, s1: 0.025, c: [1, 0.7, 0.5], i: 2, a: 0.6, fin: 0.3 });
    r.quad(1, 0, 1.2, -8, 22, 0.05, 0.03, 0.035, 0.8, 0, 0, 0, 0, SH.mist, 2);
    v.sprite(0.6, 2, -15.5, 4, [1, 0.2, 0.08], 0.35);
    fx.update(dt); fx.draw(0, 0, 60);
    if (!o.noRender) r.render();
  }
}
