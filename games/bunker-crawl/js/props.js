// Set dressing. Each builder works at the origin, facing +z, sitting on y=0.
import { MAT, F, spline } from './mesh.js';

const GOLD = '#e8b04a', STEEL = '#8c9096';
const metal = (m, c = STEEL, r = 0.38) => m.mat(MAT.metal, c, { m: 1, r, s: 1 });
const paint = (m, c, r = 0.5) => m.mat(MAT.grime, c, { r, s: 0.8 });
const flat = (m, c, r = 0.5, k = 0) => m.mat(MAT.flat, c, { r, m: k });
const glow = (m, c, e = 4) => m.mat(MAT.glow, c, { e, r: 0.3 });
const cloth = (m, c) => m.mat(MAT.cloth, c, { r: 0.95, s: 1.5 });
const wood = (m, c = '#b08868') => m.mat(MAT.wood, c, { s: 0.8 });

export const PROPS = {
  crates(m, R) {
    const crate = (x, y, z, s, a) => {
      m.push().at(x, y, z, a);
      wood(m, R.pick(['#c0a080', '#a08870', '#8c8478'])); m.box(0, 0, 0, s, s, s, 0.02);
      wood(m, '#6a5040'); const t = s * 0.1;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(sx * (s / 2 - t / 2 + 0.012), -0.0, sz * (s / 2 - t / 2 + 0.012), t, s + 0.01, t);
      for (const y of [0, s - t]) { m.box(0, y, 0, s + 0.03, t, s + 0.03); }
      m.pop();
    };
    crate(-0.3, 0, 0, 0.95, R.range(-0.2, 0.2)); crate(0.55, 0, 0.15, 0.7, R.range(-0.5, 0.5));
    if (R() < 0.7) crate(-0.25, 0.95, 0, 0.65, R.range(-0.6, 0.6));
  },
  barrel(m, R, c) {
    c ||= R.pick(['#7a2a20', '#2c4a6a', '#8a6a20', '#3c5a3a']);
    m.mat(R() < 0.5 ? MAT.rust : MAT.grime, c, { r: 0.5, m: 0.4, s: 1 });
    m.lathe(0, 0, 0, [[0.3, 0], [0.32, 0.03], [0.32, 0.3], [0.345, 0.32], [0.32, 0.35], [0.32, 0.62], [0.345, 0.65], [0.32, 0.68], [0.32, 0.95], [0.3, 0.98]], 14);
    metal(m, '#555555', 0.6); m.disc(0, 0.95, 0, 0.3, 14); m.cyl(0.15, 0.95, 0.05, 0.04, 0.03, 6);
  },
  barrels(m, R) {
    for (const [x, z] of [[-0.36, 0], [0.36, 0.05], [0, 0.6]]) if (z < 0.5 || R() < 0.6) { m.push().at(x, 0, z, R() * 6); PROPS.barrel(m, R); m.pop(); }
  },
  xbarrel(m, R, st) {
    const c = st === 'spa' ? '#3a8ab0' : st === 'server' ? '#c8a020' : '#b02818';
    m.mat(MAT.grime, c, { r: 0.4, m: 0.3, s: 1 });
    m.lathe(0, 0, 0, [[0.3, 0], [0.34, 0.05], [0.36, 0.5], [0.34, 0.95], [0.3, 1]], 14);
    flat(m, '#e8c020', 0.5); m.cyl(0, 0.42, 0, 0.365, 0.16, 14, 0.365, false);
    flat(m, '#151515'); for (let i = 0; i < 6; i++) { m.push().at(0, 0.42, 0, i * 1.047); m.box(0, 0, 0.362, 0.12, 0.16, 0.012); m.pop(); }
    metal(m, '#444444'); m.disc(0, 1, 0, 0.3, 14);
    glow(m, st === 'spa' ? '#60d0ff' : st === 'server' ? '#ffd040' : '#ff5020', 5); m.cyl(0, 1, 0, 0.1, 0.06, 8);
  },
  locker(m, R) {
    const c = R.pick(['#4a5a66', '#5a6650', '#6a4a40']);
    for (let i = -1; i <= 1; i++) {
      paint(m, c, 0.45); m.box(i * 0.46, 0, 0, 0.45, 1.95, 0.5, 0.015);
      flat(m, '#15171a'); for (let k = 0; k < 4; k++) m.box(i * 0.46, 1.55 + k * 0.06, 0.25, 0.26, 0.025, 0.01);
      metal(m); m.box(i * 0.46 + 0.14, 1.0, 0.26, 0.03, 0.14, 0.03);
      if (R() < 0.3) { m.push().at(i * 0.46 - 0.22, 0, 0.25, -R.range(0.6, 1.6)); paint(m, c, 0.45); m.box(0.22, 0.05, 0, 0.43, 1.85, 0.03); m.pop(); flat(m, '#0c0c0c'); m.box(i * 0.46, 0.05, 0.252, 0.4, 1.85, 0.005); }
    }
  },
  tires(m, R) {
    const n = R.int(2, 4);
    for (let i = 0; i < n; i++) { m.mat(MAT.leather, '#2a2a2a', { r: 0.8, s: 2 }); m.torus(R.range(-0.05, 0.05), 0.14 + i * 0.27, R.range(-0.05, 0.05), 0.36, 0.14, 16, 8); }
    m.push().at(0.75, 0.42, 0.1, 0.3, 1.25); m.torus(0, 0, 0, 0.36, 0.14, 16, 8); m.pop();
  },
  generator(m, R) {
    metal(m, '#3a3a3a'); m.box(0, 0, 0, 1.7, 0.15, 0.9);
    m.mat(MAT.rust, '#c8a060', { r: 0.55, m: 0.3, s: 0.8 }); m.box(0, 0.15, 0, 1.5, 0.95, 0.8, 0.05);
    flat(m, '#18181a'); for (let i = 0; i < 7; i++) m.box(-0.55 + i * 0.09, 0.35, 0.4, 0.05, 0.5, 0.02);
    m.box(0.4, 0.5, 0.4, 0.4, 0.35, 0.03);
    glow(m, '#40ff70', 5); m.box(0.3, 0.72, 0.42, 0.05, 0.05, 0.02); glow(m, '#ff4020', 5); m.box(0.42, 0.72, 0.42, 0.05, 0.05, 0.02);
    m.mat(MAT.rust, '#aaaaaa'); m.tube(spline([[0.5, 1.1, -0.2], [0.5, 1.5, -0.2], [0.6, 1.7, -0.3], [0.6, 2.6, -0.4]]), 0.06, 8);
  },
  car(m, R) {
    const c = R.pick(['#6a0c10', '#101418', '#b8b4a8', '#0e2a50', '#8a6a1a', '#1e3a2a', '#c04a10']);
    const burnt = R() < 0.25;
    const body = () => burnt ? m.mat(MAT.rust, '#6a5a50', { r: 0.8, m: 0.3 }) : m.mat(MAT.flat, c, { r: 0.22, m: 0.55 });
    // Hull as a lofted shell along z.
    const L = 2.25;
    const sec = (t, a) => { // t 0..1 rear->front
      const z = (t - 0.5) * 2 * L, end = Math.min(t, 1 - t);
      const w = 0.93 * (0.82 + 0.18 * Math.min(1, end * 7)), top = 0.82 - 0.2 * Math.max(0, t - 0.6) * 2.2 - 0.12 * Math.max(0, 0.25 - t) * 3 - (end < 0.06 ? (0.06 - end) * 4 : 0);
      const ca = Math.cos(a), sa = Math.sin(a), sq = v => Math.sign(v) * Math.abs(v) ** 0.45;
      return [sq(ca) * w, 0.28 + (sq(sa) * 0.5 + 0.5) * (top - 0.28) + 0.0, z];
    };
    body(); m.patch(20, 16, (u, v) => sec(v, u * Math.PI * 2), { wrap: true, su: 4, sv: 4 });
    for (const t of [0, 1]) { const z = (t - 0.5) * 2 * L; m.push().at(0, 0.3, z); m.rbox(0, 0.14, 0, 1.5, 0.3, 0.08, 0.04); m.pop(); }
    // cabin
    m.mat(MAT.flat, burnt ? '#0a0a0a' : '#0c1014', { r: 0.08, m: 0.6 });
    m.patch(16, 8, (u, v) => { const a = u * Math.PI, z = -1.25 + v * 2.1, k = Math.sin(Math.min(1, v * 1.0) * Math.PI) ** 0.6; const h = 0.46 * Math.min(1, k * 1.5); return [Math.cos(a) * (0.8 - 0.12 * Math.sin(a)) * (0.9 + 0.1 * k), 0.78 + Math.max(0, Math.sin(a)) ** 0.7 * h, z]; });
    body(); m.rbox(0, 1.235, -0.25, 1.05, 0.05, 1.0, 0.025);
    for (const sx of [-1, 1]) for (const sz of [-1.4, 1.4]) {
      m.push().at(sx * 0.86, 0.36, sz, 0, 0, Math.PI / 2);
      m.mat(MAT.leather, '#1c1c1c', { r: 0.85 }); m.cyl(0, -0.14, 0, 0.36, 0.28, 16, 0.36, 2);
      if (!burnt) { metal(m, '#c8c8c8', 0.25); m.cyl(0, -0.15, 0, 0.23, 0.3, 10, 0.23, 2); }
      m.pop();
    }
    if (!burnt) {
      for (const sx of [-1, 1]) { (R() < 0.5 ? glow(m, '#fff0d0', 2.5) : flat(m, '#aaa8a0', 0.1, 1)); m.rbox(sx * 0.58, 0.6, L - 0.06, 0.36, 0.1, 0.12, 0.03); glow(m, '#ff2010', R() < 0.4 ? 3 : 0.3); m.rbox(sx * 0.6, 0.68, -L + 0.08, 0.4, 0.08, 0.1, 0.02); }
      metal(m, '#cccccc', 0.2); m.box(0, 0.42, L - 0.01, 0.7, 0.14, 0.06);
    }
  },
  pillar(m, R, st) {
    if (st === 'vault' || st === 'spa') {
      const c = st === 'vault' ? '#d8d0c0' : '#e0e4e0';
      m.mat(MAT.marble, c, { s: 0.5, f: F.wall });
      m.box(0, 0, 0, 1.3, 0.35, 1.3, 0.04);
      const top = R.range(1.6, 3.2), k = R() * 6;
      m.lathe(0, 0.35, 0, [[0.6, 0], [0.6, 0.1], [0.5, 0.2], [0.46, 0.3], [0.45, 0.4], [0.43, top], [0.3, top + 0.12], [0, top + 0.05]], 48, { fn: (a, t, y) => (y > 0.35 && y <= top ? 1 + 0.05 * Math.cos(a * 12) : 1) * (y > top ? 1 + 0.3 * Math.sin(a * 3 + k) : 1) });
      metal(m, st === 'vault' ? GOLD : '#c0c8c8', 0.28); m.flag = F.wall; m.torus(0, 0.68, 0, 0.47, 0.04, 20, 6); m.torus(0, 1.7, 0, 0.46, 0.035, 20, 6);
      g2(m, R, c);
      return;
    }
    if (st === 'server') {
      m.mat(MAT.panel, '#70767e', { m: 0.6, f: F.wall }); m.box(0, 0, 0, 1.1, 0.3, 1.1, 0.04); m.box(0, 0, 0, 0.8, 2.8, 0.8, 0.06); m.box(0, 2.8, 0, 1.0, 0.2, 1.0, 0.04);
      glow(m, '#30a0ff', 4); m.flag = F.wall; for (const s of [-1, 1]) { m.box(s * 0.405, 0.5, 0, 0.02, 2.1, 0.08); m.box(0, 0.5, s * 0.405, 0.08, 2.1, 0.02); }
      return;
    }
    const top = R.range(1.8, 3.0);
    m.mat(MAT.wall, '#b0aca4', { s: 0.4, f: F.wall }); m.box(0, 0, 0, 1, top, 1, 0.06);
    m.mat(MAT.concrete, '#8a857e', { s: 1, f: F.wall });
    for (let i = 0; i < 5; i++) { m.push().at(R.range(-0.25, 0.25), top, R.range(-0.25, 0.25), R() * 3, R.range(-0.5, 0.5), R.range(-0.5, 0.5)); m.box(0, -0.2, 0, 0.5, R.range(0.3, 0.6), 0.45); m.pop(); }
    m.mat(MAT.rust, '#a08070', { m: 0.6, f: F.wall });
    for (const [a, b] of [[-0.35, -0.35], [0.35, -0.35], [0.35, 0.35], [-0.35, 0.35]]) m.tube(spline([[a, top - 0.1, b], [a, top + 0.4, b], [a * 1.5 + R.range(-0.2, 0.2), top + R.range(0.6, 1.1), b * 1.5]], 3), 0.025, 5);
    g2(m, R, '#8a847c');
    paint(m, '#c89a18', 0.6); m.box(0, 0, 0, 1.03, 1.1, 1.03);
    flat(m, '#1a1a1a', 0.7); for (let i = 0; i < 4; i++) { m.push().at(0, 0, 0, i * Math.PI / 2); for (let k = -1; k <= 1; k++) { m.push().at(k * 0.32, 0.55, 0.518, 0, 0, 0.7); m.box(0, -0.3, 0, 0.1, 0.6, 0.005); m.pop(); } m.pop(); }
  },
  barrier(m, R) {
    m.mat(MAT.concrete, '#c8c0b8', { s: 0.6 });
    m.push().at(0, 0, 0, Math.PI / 2); m.extrude([[-0.35, 0], [0.35, 0], [0.3, 0.25], [0.14, 0.45], [0.1, 0.95], [-0.1, 0.95], [-0.14, 0.45], [-0.3, 0.25]], 2.0); m.pop();
    paint(m, '#c8c0b0'); m.box(0, 0.6, 0, 0.6, 0.2, 0.275);
    paint(m, '#b02a20'); m.box(0.65, 0.6, 0, 0.5, 0.2, 0.275); m.box(-0.65, 0.6, 0, 0.5, 0.2, 0.275);
  },
  cone(m) { flat(m, '#e0561a', 0.5); m.box(0, 0, 0, 0.4, 0.04, 0.4); m.lathe(0, 0.04, 0, [[0.15, 0], [0.03, 0.6], [0, 0.6]], 10); flat(m, '#dddddd', 0.4); m.lathe(0, 0.3, 0, [[0.102, 0], [0.08, 0.11]], 10); },

  cryo(m, R) {
    const on = R() < 0.75, c = R.pick(['#50d8ff', '#50ffc0', '#ff5060']);
    flat(m, '#c8ccd0', 0.35, 0.3); m.cyl(0, 0, 0, 0.62, 0.4, 18); m.cyl(0, 2.3, 0, 0.6, 0.35, 18, 0.5, 2);
    m.box(0, 0.3, -0.42, 0.9, 2.1, 0.3, 0.08);
    m.mat(MAT.flat, on ? c : '#203038', { e: on ? 0.9 : 0, r: 0.08, m: 0.3 }); m.lathe(0, 0.4, 0, [[0.5, 0], [0.53, 1], [0.5, 1.9]], 18, { a0: -0.3, arc: Math.PI + 0.6 });
    if (on) { flat(m, '#1a3038', 0.6); m.sphere(0, 1.75, 0.36, 0.13, 0.16, 0.2, 8); m.sphere(0, 1.2, 0.38, 0.24, 0.42, 0.18, 8); }
    metal(m, '#aab0b8', 0.3); m.torus(0, 0.42, 0, 0.53, 0.04, 18); m.torus(0, 2.3, 0, 0.53, 0.04, 18);
    glow(m, c, on ? 5 : 0.5); m.box(0, 0.15, 0.6, 0.3, 0.08, 0.05);
    m.mat(MAT.flat, '#222222', { r: 0.6 }); m.tube(spline([[0.3, 2.6, -0.2], [0.4, 3.1, -0.4], [0.2, 3.6, -0.7]]), 0.06, 6);
  },
  planter(m, R, st) {
    if (st === 'vault') { metal(m, GOLD, 0.3); m.lathe(0, 0, 0, [[0.3, 0], [0.25, 0.1], [0.45, 0.5], [0.5, 0.8], [0.44, 0.8]], 16); }
    else { m.mat(MAT.concrete, '#d0ccc4'); m.lathe(0, 0, 0, [[0.42, 0], [0.55, 0.7], [0.48, 0.7]], 14); }
    flat(m, '#2a1e14', 1); m.disc(0, 0.68, 0, 0.47, 12);
    const dead = R() < 0.35, n = 11;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + R(), len = R.range(0.7, 1.4), up = R.range(0.6, 1.5);
      m.mat(MAT.flat, dead ? R.pick(['#6a5430', '#5a4428', '#7a6038']) : R.pick(['#2e5a24', '#3c6a2a', '#24501e', '#4a7a30']), { r: 0.55, f: F.foliage });
      const ca = Math.cos(a), sa = Math.sin(a);
      const leaf = (u, v) => { const w = Math.sin(v * Math.PI) * 0.16 * (u - 0.5) * 2, r = v * len * 0.7, y = 0.68 + up * Math.sin(v * 2.2) * (dead ? 0.5 : 0.9) - (dead ? v * 0.5 : 0); return [ca * r - sa * w, y + Math.abs(w) * 0.4, sa * r + ca * w]; };
      m.patch(2, 5, leaf); m.patch(2, 5, leaf, { flip: true });
    }
  },
  lounger(m, R) {
    wood(m, '#d0b090'); m.push().at(0, 0, 0.2, Math.PI / 2 + R.range(-0.2, 0.2));
    m.box(0, 0.25, 0, 0.75, 0.08, 1.9, 0.02); for (const x of [-0.32, 0.32]) for (const z of [-0.8, 0.8]) m.box(x, 0, z, 0.07, 0.26, 0.07);
    cloth(m, R.pick(['#e8e4da', '#d8c8b0', '#a8c8c0'])); m.box(0, 0.33, 0.25, 0.68, 0.1, 1.35, 0.04);
    m.push().at(0, 0.36, -0.4, 0, 0.75); m.box(0, 0, -0.35, 0.68, 0.1, 0.75, 0.04); m.pop(); m.pop();
  },
  cabinet(m, R) {
    flat(m, '#d8dcd8', 0.3, 0.2); m.box(0, 0, 0, 1.2, 1.0, 0.55, 0.03); m.box(0, 1.0, -0.22, 1.2, 1.1, 0.1);
    metal(m); for (const y of [1.35, 1.75]) m.box(0, y, -0.05, 1.15, 0.03, 0.35);
    for (const y of [1.0, 1.38, 1.78]) for (let i = 0; i < 7; i++) if (R() < 0.75) { glow(m, R.pick(['#60ffb0', '#60c0ff', '#ffcc60', '#ff70c0']), R.range(0.6, 2.5)); const h = R.range(0.12, 0.26); m.cyl(-0.48 + i * 0.16, y, -0.02 + R.range(-0.05, 0.1), 0.045, h, 8); }
  },
  statue(m, R, st) {
    m.mat(MAT.marble, st === 'vault' ? '#40383a' : '#cfcac0', { s: 0.7 }); m.box(0, 0, 0, 1, 0.9, 1, 0.04); m.box(0, 0.9, 0, 1.1, 0.1, 1.1, 0.02);
    const g = () => (st === 'vault' ? metal(m, GOLD, 0.3) : m.mat(MAT.marble, '#f0ece4', { s: 1.2, r: 0.35 }));
    g(); // a heroic founder, hand on hip, other fist raised
    m.push().at(0, 1, 0, R.range(-0.4, 0.4));
    m.tube([[-0.14, 0, 0], [-0.15, 0.5, 0.03], [-0.12, 0.95, 0]], [0.08, 0.1, 0.13], 8); m.tube([[0.16, 0, 0.08], [0.17, 0.5, 0.12], [0.12, 0.95, 0]], [0.08, 0.1, 0.13], 8);
    m.lathe(0, 0.85, 0, [[0.16, 0], [0.24, 0.15], [0.27, 0.35], [0.25, 0.55], [0.27, 0.68], [0.1, 0.8]], 12, { sz: 0.72 });
    m.sphere(0, 1.8, 0.02, 0.13, 0.16, 0.14, 10); m.sphere(0, 1.78, 0.15, 0.03, 0.04, 0.04, 6);
    m.tube(spline([[0.26, 1.5, 0], [0.45, 1.75, 0.05], [0.48, 2.1, 0.1]], 3), [0.09, 0.07, 0.06], 8); m.sphere(0.48, 2.17, 0.1, 0.08, 0.09, 0.08, 8);
    m.tube(spline([[-0.26, 1.5, 0], [-0.48, 1.25, 0], [-0.26, 1.08, 0.05]], 3), [0.09, 0.07, 0.06], 8);
    m.pop();
  },
  fountain(m, R) {
    m.mat(MAT.marble, '#e4e0d8', { s: 0.6 });
    m.lathe(0, 0, 0, [[1.5, 0], [1.55, 0.5], [1.6, 0.55], [1.6, 0.62], [1.38, 0.62], [1.35, 0.3]], 28);
    m.lathe(0, 0.3, 0, [[0.35, 0], [0.2, 0.3], [0.16, 0.9], [0.8, 1.15], [0.85, 1.25], [0.7, 1.22], [0.15, 1.2], [0.1, 1.7], [0.4, 1.85], [0.42, 1.92], [0, 1.9]], 20);
    m.mat(MAT.flat, '#1e6a68', { r: 0.05, m: 0.2, e: 0.25 }); m.disc(0, 0.5, 0, 1.37, 28); m.disc(0, 1.5, 0, 0.72, 20);
    metal(m, GOLD, 0.25); m.sphere(0, 2.4, 0, 0.18, 0.24, 0.18, 12);
  },
  hottub(m, R) {
    wood(m, '#a07858'); m.lathe(0, 0, 0, [[1.35, 0], [1.4, 0.7], [1.42, 0.78], [1.2, 0.78], [1.18, 0.4]], 32, { fn: a => 1 + 0.012 * Math.sin(a * 40) });
    m.mat(MAT.flat, R.pick(['#1a6a68', '#4a6a20', '#2a5a80']), { r: 0.05, e: 0.18, m: 0.1 }); m.disc(0, 0.66, 0, 1.2, 28);
    metal(m); m.torus(0, 0.2, 0, 1.375, 0.025, 28, 4); m.torus(0, 0.55, 0, 1.4, 0.025, 28, 4);
  },
  rack(m, R, st, lit = true) {
    m.mat(MAT.panel, '#3c4046', { m: 0.7, r: 0.45 }); m.box(0, 0, 0, 1.0, 2.3, 0.9, 0.02);
    m.mat(MAT.tech, '#c0c0c0', { m: 0.5, s: 0.5 }); m.quad([-0.45, 0.1, 0.455], [0.45, 0.1, 0.455], [0.45, 2.2, 0.455], [-0.45, 2.2, 0.455], [0, 1, 0.5, 1, 0.5, 0, 0, 0]);
    if (lit) { const c = R.pick(['#30ff80', '#30a0ff', '#30a0ff', '#ff3020', '#ffb030']); for (let i = 0; i < 12; i++) if (R() < 0.6) { glow(m, R() < 0.85 ? c : '#ff3020', R.range(2, 6)); m.box(R.range(0.12, 0.36), 0.2 + i * 0.165, 0.46, 0.035, 0.025, 0.01); } glow(m, c, 3); m.box(-0.44, 0.1, 0.462, 0.02, 2.1, 0.01); }
  },
  rackrow(m, R, st) {
    for (let i = -1; i <= 1; i++) for (const s of [1, -1]) { m.push().at(i * 1.02, 0, s * 0.46, s > 0 ? 0 : Math.PI); PROPS.rack(m, R, st); m.pop(); }
    metal(m, '#555a60'); m.box(0, 2.3, 0, 3.1, 0.08, 0.5);
    for (let i = 0; i < 4; i++) { flat(m, ['#151515', '#1a3a7a', '#7a6a10', '#151515'][i], 0.5); m.tube(spline([[-1.5, 2.42, -0.15 + i * 0.1], [0, 2.45, -0.15 + i * 0.1 + R.range(-0.05, 0.05)], [1.5, 2.42, -0.15 + i * 0.1]]), 0.035, 5); }
  },
  console(m, R) {
    m.mat(MAT.panel, '#50565e', { m: 0.6 }); m.box(0, 0, 0, 1.8, 0.8, 0.7, 0.03);
    m.push().at(0, 0.85, 0.1, 0, 0.35); m.box(0, -0.05, 0, 1.8, 0.08, 0.6); glow(m, '#ff9030', 2); for (let i = 0; i < 10; i++) if (R() < 0.7) m.box(-0.7 + i * 0.15, 0.03, R.range(-0.15, 0.15), 0.07, 0.02, 0.05); m.pop();
    for (let i = -1; i <= 1; i++) {
      m.push().at(i * 0.62, 1.35 + (i ? 0 : 0.1), -0.2 + Math.abs(i) * 0.1, -i * 0.3);
      flat(m, '#111214', 0.4); m.box(0, -0.25, 0, 0.6, 0.45, 0.05);
      m.mat(MAT.screen, R.pick(['#40c0ff', '#40ff90', '#ff5040']), { e: R() < 0.2 ? 0.1 : 2.2 }); m.quad([-0.27, -0.22, 0.03], [0.27, -0.22, 0.03], [0.27, 0.17, 0.03], [-0.27, 0.17, 0.03], [0, 1, 1, 1, 1, 0, 0, 0].map(v => v + i * 0.37));
      m.pop();
    }
  },
  coolant(m, R) {
    for (const x of [-0.42, 0.42]) {
      metal(m, '#8890a0', 0.35); m.lathe(x, 0, 0, [[0.3, 0], [0.38, 0.1], [0.38, 1.7], [0.3, 1.95], [0.1, 2.05], [0.08, 2.8]], 16);
      glow(m, '#30b0ff', 3.5); m.cyl(x, 0.5, 0, 0.385, 0.9, 16, 0.385, false);
      metal(m, '#444a50'); for (const y of [0.5, 0.95, 1.4]) m.torus(x, y, 0, 0.39, 0.03, 16, 4);
    }
  },
  core(m, R) {
    m.mat(MAT.panel, '#4a4e56', { m: 0.8 }); m.cyl(0, 0, 0, 1.2, 0.4, 8, 1.1); m.cyl(0, 3.0, 0, 0.9, 0.5, 8, 1.1, 2); m.cyl(0, 3.5, 0, 0.5, 2, 8);
    glow(m, R.pick(['#ff3020', '#30a8ff', '#b050ff']), 5); m.cyl(0, 0.4, 0, 0.42, 2.6, 16, 0.42, false);
    metal(m, '#2a2c30', 0.3); for (let i = 0; i < 6; i++) { const a = i * 1.047; m.rod([Math.cos(a) * 0.85, 0.4, Math.sin(a) * 0.85], [Math.cos(a) * 0.7, 3, Math.sin(a) * 0.7], 0.06); }
    for (const y of [0.9, 1.7, 2.5]) m.torus(0, y, 0, 0.6, 0.06, 20, 6);
  },
  cables(m, R) {
    wood(m, '#907860'); m.cyl(0, 0, 0, 0.75, 0.08, 16); m.cyl(0, 0.9, 0, 0.75, 0.08, 16, 0.75, 2);
    flat(m, '#18181a', 0.45); for (let i = 0; i < 8; i++) m.torus(0, 0.14 + i * 0.1, 0, 0.5, 0.055, 16, 5);
    flat(m, '#8a2a1a', 0.5); m.tube(spline([[0.5, 0.5, 0], [0.9, 0.05, 0.3], [1.6, 0.04, 0.2], [2.2, 0.04, 0.9]], 5), 0.04, 5);
  },
  bullion(m, R) {
    wood(m, '#806048'); m.box(0, 0, 0, 1.4, 0.14, 1.0);
    metal(m, GOLD, 0.26);
    const layers = R.int(3, 6);
    for (let l = 0; l < layers; l++) for (let i = 0; i < 4 - (l >> 1); i++) for (let j = 0; j < 4; j++) {
      if (l === layers - 1 && R() < 0.4) continue;
      const n = 4 - (l >> 1); m.push().at((i - (n - 1) / 2) * 0.3, 0.14 + l * 0.13, (j - 1.5) * 0.22 + 0, 0);
      if (l < layers - 1 && i > 0 && i < n - 1 && j > 0 && j < 3) { m.pop(); continue; }
      m.push().at(0, 0, 0, 0, 0, 0, 1, 1, 0.7); m.lathe(0, 0, 0, [[0.19, 0], [0.15, 0.13], [0, 0.13]], 4, { a0: Math.PI / 4 }); m.pop(); m.pop();
    }
  },
  safe(m, R) {
    m.mat(MAT.panel, '#3a4a44', { m: 0.7, r: 0.4 }); m.box(0, 0, 0, 1.3, 1.6, 1.0, 0.06);
    m.push().at(0, 0.85, 0.5, 0, Math.PI / 2); metal(m, '#707a78', 0.35); m.cyl(0, 0, 0, 0.52, 0.08, 20); metal(m, GOLD, 0.3); m.torus(0, 0.14, 0, 0.25, 0.03, 16);
    for (let i = 0; i < 3; i++) { const a = i * 2.09; m.rod([0, 0.14, 0], [Math.cos(a) * 0.25, 0.14, Math.sin(a) * 0.25], 0.02); } m.cyl(0, 0.08, 0, 0.07, 0.1, 8); m.pop();
  },
  sofa(m, R) {
    const c = R.pick(['#6a1420', '#1e4a3a', '#c8b898', '#2a2a50']);
    m.mat(MAT.leather, c, { r: 0.5, s: 1.5 });
    m.box(0, 0.15, 0, 2.2, 0.3, 0.95, 0.06); m.rbox(0, 0.72, -0.36, 2.2, 0.7, 0.28, 0.1, 2);
    for (const s of [-1, 1]) { m.rbox(s * 1.05, 0.5, 0, 0.3, 0.55, 0.98, 0.12, 2); m.rbox(s * 0.46, 0.52, 0.08, 0.9, 0.18, 0.72, 0.08, 2); }
    metal(m, GOLD, 0.3); for (const s of [-1, 1]) for (const z of [-0.38, 0.38]) m.cyl(s * 1.0, 0, z, 0.04, 0.16, 6);
  },
  table(m, R) {
    wood(m, '#704030'); m.lathe(0, 0, 0, [[0.6, 0], [0.5, 0.08], [0.15, 0.2], [0.12, 0.7], [0.4, 0.82]], 14); m.cyl(0, 0.82, 0, 1.35, 0.08, 28, 1.35, 2);
    cloth(m, '#d8d0c0'); m.lathe(0, 0.45, 0, [[1.42, 0], [1.38, 0.46]], 40, { fn: (a, t) => 1 + 0.025 * Math.sin(a * 14) * (1 - t) }); m.disc(0, 0.91, 0, 1.38, 28);
    metal(m, GOLD, 0.25); m.lathe(0, 0.91, 0, [[0.15, 0], [0.04, 0.1], [0.03, 0.5], [0.08, 0.55]], 10);
    for (let i = 0; i < 5; i++) { const a = i * 1.2566, x = Math.cos(a) * 0.95, z = Math.sin(a) * 0.95; flat(m, '#eeeeee', 0.2); m.cyl(x, 0.91, z, 0.17, 0.02, 12); metal(m, GOLD, 0.25); if (R() < 0.6) m.lathe(x, 0.93, z, [[0.14, 0], [0.12, 0.08], [0.05, 0.13], [0, 0.14]], 10); m.lathe(x * 0.75 + z * 0.2, 0.91, z * 0.75 - x * 0.2, [[0.04, 0], [0.01, 0.03], [0.01, 0.1], [0.045, 0.14], [0.05, 0.22]], 8); }
    for (let i = 0; i < 3; i++) { const a = i * 2.09; flat(m, '#f0e8d0'); m.cyl(Math.cos(a) * 0.12, 1.42, Math.sin(a) * 0.12, 0.025, 0.2, 6); glow(m, '#ffa040', 8); m.sphere(Math.cos(a) * 0.12, 1.67, Math.sin(a) * 0.12, 0.025, 0.05, 0.025, 6); }
  },

  // ---- interactables ----
  chest(m, R, tier, open) {
    const c = ['#5a5048', '#2c4a6a', '#5a1018'][tier], t = ['#777777', '#c0c0c0', GOLD][tier], s = [0.8, 1, 1.3][tier];
    m.push().at(0, 0, 0, 0, 0, 0, s);
    (tier ? paint(m, c, 0.4) : wood(m, '#a08060')); m.box(0, 0, 0, 1.1, 0.55, 0.7, 0.03);
    metal(m, t, 0.3); for (const x of [-0.4, 0.4]) m.box(x, 0, 0, 0.1, 0.57, 0.73); m.box(0, 0, 0, 1.13, 0.07, 0.73);
    if (open) { flat(m, '#0a0806', 1); m.box(0, 0.55, 0, 1.0, 0.012, 0.6); }
    m.push().at(0, 0.56, -0.35, 0, open ? -1.9 : 0);
    (tier ? paint(m, c, 0.4) : wood(m, '#a08060')); m.box(0, 0, 0.35, 1.12, 0.2, 0.72, 0.05);
    metal(m, t, 0.3); for (const x of [-0.4, 0.4]) m.box(x, 0, 0.35, 0.1, 0.215, 0.74); m.box(0, -0.12, 0.72, 0.16, 0.2, 0.05);
    if (!open) { glow(m, ['#ffcf80', '#60b0ff', '#ffb030'][tier], 5); m.box(0, -0.06, 0.75, 0.07, 0.07, 0.02); }
    m.pop(); m.pop();
  },
  shrine(m, R, kind, color, used) {
    const e = used ? 0 : 3.5;
    if (kind === 2) { // fountain
      m.mat(MAT.marble, '#e8e0d0'); m.cyl(0, 0, 0, 0.7, 0.8, 18, 0.6);
      for (let l = 0; l < 3; l++) for (let i = 0; i < 6 - l * 2 + (l === 2 ? -1 : 0); i++) { const n = l === 2 ? 1 : 6 - l * 2, a = i / n * 6.283, r = l === 2 ? 0 : 0.42 - l * 0.18; m.mat(MAT.flat, color, { e: e * 0.5, r: 0.1 }); m.lathe(Math.cos(a) * r, 0.8 + l * 0.26, Math.sin(a) * r, [[0.06, 0], [0.015, 0.04], [0.015, 0.14], [0.13, 0.2], [0.14, 0.26], [0, 0.25]], 8); }
      return;
    }
    paint(m, ['#8a1c1c', '#2a3a4a', '', '#3a5a48', '#4a4a50'][kind], 0.4);
    const h = kind === 4 ? 1.2 : 2.1; m.box(0, 0, 0, 1.2, h, 0.8, 0.05);
    flat(m, '#0c0c0e', 0.2); m.box(-0.12, h * 0.35, 0.4, 0.75, h * 0.5, 0.02);
    m.mat(MAT.screen, used ? '#222222' : color, { e: e * 0.7 }); m.quad([-0.47, h * 0.37, 0.415], [0.23, h * 0.37, 0.415], [0.23, h * 0.83, 0.415], [-0.47, h * 0.83, 0.415], [0, 1, 1, 1, 1, 0, 0, 0]);
    glow(m, used ? '#333333' : color, e * 1.4); m.box(0, h, 0, 1.0, 0.12, 0.6); m.box(0.42, h * 0.5, 0.41, 0.14, 0.3, 0.03);
    metal(m); m.box(-0.12, 0.2, 0.41, 0.7, 0.2, 0.04);
  },
  note(m) {
    metal(m, '#444444'); m.cyl(0, 0, 0, 0.25, 0.05, 10); m.cyl(0, 0, 0, 0.03, 1.0, 6);
    m.push().at(0, 1.05, 0, 0, 0.5); m.box(0, -0.02, 0, 0.5, 0.03, 0.38); m.mat(MAT.flat, '#f0e6c8', { e: 0.8 }); m.box(0, 0.01, 0, 0.42, 0.012, 0.3); m.pop();
  },
  lift(m, R, open) {
    m.mat(MAT.tread, '#a0a0a0', { m: 0.8, s: 0.7 }); m.cyl(0, 0, 0, 2.1, 0.12, 8, 2.0);
    paint(m, '#c89a18'); m.lathe(0, 0.125, 0, [[2.0, 0], [1.75, 0]], 8);
    flat(m, '#080808', 0.9); m.disc(0, 0.13, 0, 1.6, 8);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, x = Math.cos(a) * 1.95, z = Math.sin(a) * 1.95; m.mat(MAT.panel, '#777b80', { m: 0.7 }); m.push().at(x, 0, z, -a); m.box(0, 0, 0, 0.3, 3.2, 0.3, 0.03); glow(m, open ? '#40ff90' : '#ff2a1a', 6); m.box(0, 3.2, 0, 0.22, 0.25, 0.22); m.box(0, 0.5, 0, 0.32, 0.08, 0.32); m.pop(); }
    metal(m, '#666a70'); for (let i = 0; i < 9; i++) m.box(-1.2 + i * 0.3, 0.13, 0, 0.08, 0.03, 2.3 - Math.abs(i - 4) * 0.25);
    if (open) { glow(m, '#40ff90', 3); m.torus(0, 0.16, 0, 1.55, 0.04, 8, 4); }
  },
  // ---- clutter (no collision) ----
  rubble(m, R, c = '#8a847c') {
    m.mat(MAT.concrete, c, { s: 1.5 });
    for (let i = 0; i < 7; i++) { const s = R.range(0.06, 0.28); m.push().at(R.range(-0.7, 0.7), s * 0.25, R.range(-0.7, 0.7), R() * 6, R() * 3, R() * 3); m.sphere(0, 0, 0, s, s * 0.7, s * 0.9, 5, 3, (x, y, z) => 0.8 + 0.3 * Math.sin(x * 5 + y * 3 + i)); m.pop(); }
  },
  papers(m, R) { for (let i = 0; i < 4; i++) { m.mat(MAT.grime, R.pick(['#8a8478', '#77705f', '#948e84']), { r: 0.9, s: 3 }); m.push().at(R.range(-0.8, 0.8), 0.012 + i * 0.003, R.range(-0.8, 0.8), R() * 6, R.range(-0.05, 0.05)); m.box(0, 0, 0, 0.21, 0.004, 0.3); m.pop(); } },
  trash(m, R) {
    for (let i = 0; i < R.int(2, 4); i++) { m.mat(MAT.flat, R.pick(['#16181a', '#1c2420', '#202428']), { r: 0.35 }); const s = R.range(0.25, 0.4), k = R() * 9; m.sphere(R.range(-0.5, 0.5), s * 0.7, R.range(-0.4, 0.4), s, s * 0.85, s, 9, 6, (x, y, z) => 1 + 0.12 * Math.sin(x * 6 + k) * Math.cos(z * 5 + y * 4 + k)); }
  },
  cardboard(m, R) { for (let i = 0; i < 2; i++) { m.mat(MAT.grime, '#a07c50', { r: 0.9, s: 1.5 }); const s = R.range(0.3, 0.55); m.push().at(i * 0.6 - 0.3, 0, R.range(-0.3, 0.3), R() * 3); m.box(0, 0, 0, s * 1.2, s * 0.8, s, 0.01); m.pop(); } },
  cableRun(m, R, len) {
    for (let i = 0; i < 3; i++) { flat(m, R.pick(['#141414', '#1a1a1c', '#5a1a14', '#1a2a4a']), 0.5); const pts = []; let z = R.range(-0.3, 0.3); for (let k = 0; k <= 6; k++) { z += R.range(-0.35, 0.35); pts.push([(k / 6 - 0.5) * len, 0.03 + i * 0.012, z + i * 0.08]); } m.tube(spline(pts, 3), 0.03, 5, { cap: false }); }
  },
};

function g2(m, R, c) { for (let i = 0; i < 3; i++) { m.push().at(Math.cos(i * 2.1) * 0.9, 0, Math.sin(i * 2.1) * 0.9, i, 0, 0, 0.8); PROPS.rubble(m, R, c); m.pop(); } }
