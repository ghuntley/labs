import { Builder, MAT, spline, lerp, sectionPoint } from './mesh.js';

export const rows = (tbl, n, keys) => spline(tbl, n).map(r => Object.fromEntries(keys.map((k, i) => [k, r[i]])));
export const K = ['z', 'w', 'ht', 'hb', 'y', 'et', 'eb'];

export function missile(b, len = 3.2, r = 0.09, seg = 8) {
  const h = len / 2;
  b.set('store');
  b.lathe([[-h, 0.01], [-h + len * 0.06, r * 0.6], [-h + len * 0.14, r], [h - 0.05, r], [h, r * 0.8], [h, 0.01]], {
    seg, mat: (i) => (i === 0 ? MAT.glass : i === 4 ? MAT.dark : MAT.store),
  });
  if (b.lod < 0.5) return;
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
    b.set('paint2');
    b.wing([{ p: [c * r * 0.8, s * r * 0.8, h - len * 0.2], c: len * 0.17, t: 0.05 }, { p: [c * r * 3.2, s * r * 3.2, h - len * 0.08], c: len * 0.06, t: 0.05 }], { up: [-s, c, 0], n: 3 });
    b.wing([{ p: [c * r * 0.8, s * r * 0.8, -h + len * 0.25], c: len * 0.08, t: 0.05 }, { p: [c * r * 2.2, s * r * 2.2, -h + len * 0.31], c: len * 0.03, t: 0.05 }], { up: [-s, c, 0], n: 3 });
  }
}

export function nozzle(b, x, y, z, r, len) {
  // outer petals
  b.set('nozzle');
  const S = b.lod < 0.6 ? 10 : 24;
  const prof = [[z - 0.3, r * 1.04], [z, r * 1.04], [z + len * 0.5, r * 0.97], [z + len, r * 0.84]];
  if (b.lod >= 0.6) {
    const g = prof.map(([pz, pr], i) => Array.from({ length: S * 2 }, (_, k) => {
      const a = (k / (S * 2)) * Math.PI * 2, q = pr * (k % 2 && i > 0 ? 0.965 : 1);
      return [x + Math.cos(a) * q, y + Math.sin(a) * q, pz];
    }));
    b.surface(g, { closed: true, crease: 25, inside: [x, y, z] });
  } else b.lathe(prof, { x, y, seg: 16 });
  b.set('metal');
  b.lathe([[z - 0.45, r * 1.07], [z - 0.1, r * 1.075], [z - 0.05, r * 1.03]], { x, y, seg: S });
  // inner liner and flame holder
  b.set('dark');
  b.lathe([[z + len, r * 0.84], [z + len, r * 0.79], [z + len * 0.4, r * 0.76], [z, r * 0.8]], { x, y, seg: S, inward: true });
  b.set('burner');
  const n = b.seg(S, 5);
  const disc = [[z + 0.1, r * 0.8], [z + 0.05, r * 0.55], [z + 0.12, r * 0.3], [z + 0.3, 0.01]].map(([pz, pr]) => Array.from({ length: n }, (_, k) => [x + Math.cos(k / n * 6.2832) * pr, y + Math.sin(k / n * 6.2832) * pr, pz]));
  b.surface(disc, { closed: true, inside: [x, y, z - 5] });
}

export function intake(b, m, depth = 1.6, seg = 20) {
  const S = b.seg(seg, 6);
  const ring = s => Array.from({ length: S }, (_, k) => sectionPoint(s, (k / S) * Math.PI * 2));
  const lip = { ...m, w: m.w * 0.88, ht: m.ht * 0.88, hb: m.hb * 0.88, z: m.z + 0.04 };
  const back = { ...m, w: m.w * 0.75, ht: m.ht * 0.75, hb: m.hb * 0.75, z: m.z + depth, rake: 0, sweep: 0 };
  const c = [m.x || 0, m.y || 0, m.z];
  b.set('paint2');
  b.surface([ring(m), ring(lip)], { closed: true, inside: [c[0], c[1], c[2] + 3] });
  b.set('dark');
  b.surface([ring(lip), ring(back)], { closed: true, flip: true, inside: [c[0], c[1], c[2] + depth / 2] });
  b.cap(ring(back), [c[0], c[1], c[2] + depth + 3]);
}

// ------------------------------------------------------------------ hero
export function heroJet(lod = 1) {
  const b = new Builder(lod);
  const hi = lod >= 0.6;
  const N = n => b.seg(n, 4);

  // forward fuselage and spine
  const fus = rows([
    [-9.8, 0.02, 0.02, 0.02, -0.25, 2, 2],
    [-9.2, 0.24, 0.22, 0.2, -0.22, 2, 2],
    [-8.2, 0.46, 0.44, 0.38, -0.15, 2.1, 2.1],
    [-7.0, 0.62, 0.62, 0.5, -0.08, 2.2, 2.3],
    [-5.6, 0.72, 0.72, 0.58, 0.0, 2.3, 2.5],
    [-4.0, 0.8, 0.78, 0.62, 0.02, 2.4, 2.6],
    [-2.4, 0.95, 0.86, 0.6, 0.05, 2.4, 2.8],
    [-0.5, 1.15, 0.86, 0.5, 0.08, 2.3, 3],
    [2.0, 1.2, 0.72, 0.42, 0.08, 2.2, 3],
    [4.5, 1.1, 0.55, 0.36, 0.06, 2.2, 3],
    [6.8, 0.8, 0.4, 0.3, 0.05, 2.2, 2.6],
    [8.6, 0.42, 0.28, 0.24, 0.05, 2, 2],
    [9.5, 0.2, 0.16, 0.14, 0.05, 2, 2],
  ], N(44), K);
  b.set('paint');
  b.loft(fus, { seg: 28, caps: [false, true], mat: r => (fus[r].z < -7.3 ? MAT.radome : MAT.paint) });

  // canopy
  const can = rows([
    [-6.5, 0.05, 0.02, 0.5], [-6.0, 0.36, 0.36, 0.52], [-5.2, 0.52, 0.66, 0.56], [-4.3, 0.56, 0.78, 0.6],
    [-3.4, 0.54, 0.74, 0.66], [-2.4, 0.46, 0.56, 0.72], [-1.2, 0.34, 0.3, 0.78], [0.2, 0.12, 0.05, 0.86],
  ], N(22), ['z', 'w', 'ht', 'y']).map(s => ({ ...s, hb: 0.3, et: 2.3 }));
  b.set('glass');
  b.loft(can, { seg: 16, arc: [-0.15, Math.PI + 0.15], mat: r => (can[r].z > -2.5 ? MAT.paint : MAT.glass) });
  if (hi) {
    // canopy bows and sill
    b.set('paint2');
    for (const z of [-5.25, -3.0]) {
      const s = can.reduce((a, c) => (Math.abs(c.z - z) < Math.abs(a.z - z) ? c : a));
      b.loft([{ ...s, z: s.z - 0.06, w: s.w + 0.025, ht: s.ht + 0.025 }, { ...s, z: s.z + 0.06, w: s.w + 0.025, ht: s.ht + 0.025 }], { seg: 16, arc: [0, Math.PI] });
    }
    b.set('dark');
    b.loft(can.filter(s => s.z < -2.4).map(s => ({ ...s, w: s.w + 0.03, ht: 0.1, y: s.y + 0.02 })), { seg: 12, arc: [0, Math.PI] });
  }

  const hinges = {};
  b.mirror((b, side) => {
    const tag = side > 0 ? 'R' : 'L';
    // engine nacelle with raked intake
    const nac = rows([
      [-3.3, 0.56, 0.5, 0.52, -0.28, 1.45, 4.5],
      [-2.6, 0.6, 0.54, 0.56, -0.28, 1.45, 4.5],
      [-0.5, 0.68, 0.6, 0.62, -0.25, 1.42, 3.6],
      [2.0, 0.74, 0.66, 0.68, -0.18, 1.38, 2.8],
      [4.5, 0.76, 0.7, 0.72, -0.1, 1.35, 2.2],
      [6.5, 0.72, 0.7, 0.7, -0.05, 1.33, 2],
      [7.6, 0.68, 0.68, 0.68, -0.03, 1.32, 2],
    ], N(20), ['z', 'w', 'ht', 'hb', 'y', 'x', 'e']);
    nac.forEach((s, i) => { s.rake = -0.55 * Math.max(0, 1 - i / (nac.length * 0.25)); });
    b.set('paint');
    b.loft(nac, { seg: 20, mat: r => (nac[r].z > 6.6 ? MAT.metal : MAT.paint) });
    const m = nac[0];
    intake(b, m);
    nozzle(b, 1.32, -0.03, 7.75, 0.64, 1.35);

    // leading-edge root extension blending into the glove
    b.set('paint');
    b.wing([
      { p: [0.55, 0.22, -5.6], c: 11.5, t: 0.035 },
      { p: [1.1, 0.24, -4.3], c: 10.6, t: 0.045 },
      { p: [1.7, 0.24, -2.9], c: 9.4, t: 0.05 },
      { p: [2.3, 0.22, -1.5], c: 7.6, t: 0.055 },
      { p: [2.75, 0.2, -0.6], c: 6.0, t: 0.055 },
    ], { n: 10 });

    // outer wing, fixed portion + flaperon
    const W = u => ({ p: [lerp(2.6, 6.9, u), lerp(0.2, 0.02, u), lerp(-0.75, 2.75, u)], c: lerp(5.9, 1.9, u), t: lerp(0.055, 0.04, u) });
    b.set('paint');
    b.wing([W(0), W(0.5), W(0.86)], { n: 9, to: 0.74, capTip: false });
    b.wing([W(0.86), W(1)], { n: 9, capRoot: true });
    b.wing([W(0), W(0.06)], { n: 3, from: 0.74, to: 1, capRoot: false });
    const hp = s => [s.p[0], s.p[1], s.p[2] + s.c * 0.75];
    const a0 = hp(W(0.06)), a1 = hp(W(0.86));
    b.set('paint2');
    hinges['flap' + tag] = b.hinge(a0, [a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]], () => b.wing([W(0.065), W(0.855)], { n: 4, from: 0.745, to: 1, capRoot: true }));

    // wingtip rail + missile
    b.set('metal');
    b.box([6.95, 0.02, 3.4], [0.12, 0.16, 2.9], { ch: 0.03 });
    b.at([7.12, 0.02, 3.0], () => missile(b, 3.0, 0.075));
    b.set('light', side > 0 ? 1 : 0);
    b.ellipsoid([7.0, 0.12, 2.2], [0.05, 0.04, 0.12], 6, 4);

    // underwing pylons and stores
    for (const [u, kind] of [[0.22, 0], [0.52, 1]]) {
      const s = W(u);
      b.set('paint2');
      b.box([s.p[0], s.p[1] - 0.32, s.p[2] + s.c * 0.45], [0.1, 0.5, 2.2], { taper: [1, 1.3] });
      if (kind === 0 && hi) {
        b.set('paint');
        b.lathe([[-2.6, 0.02], [-2.0, 0.24], [-1.2, 0.36], [0.8, 0.36], [1.8, 0.22], [2.5, 0.03]].map(([z, r]) => [z + s.p[2] + s.c * 0.42, r]), { x: s.p[0], y: s.p[1] - 0.9, seg: 14 });
      } else b.at([s.p[0], s.p[1] - 0.7, s.p[2] + s.c * 0.4], () => missile(b, 3.6, 0.11));
    }
    if (hi) b.at([0.45, -0.62, 2.2], () => missile(b, 3.6, 0.11));

    // tail boom and stabilator
    b.set('paint');
    b.loft(rows([[2.5, 0.1, 0.1, 0.1, 0.1], [4, 0.3, 0.2, 0.2, 0.08], [7.5, 0.3, 0.2, 0.18, 0.05], [8.9, 0.12, 0.1, 0.1, 0.05]], N(8), ['z', 'w', 'ht', 'hb', 'y']).map(s => ({ ...s, x: 2.15 })), { seg: 10, caps: [false, true] });
    const st = [{ p: [2.3, 0.05, 5.9], c: 3.3, t: 0.045 }, { p: [4.9, -0.12, 8.1], c: 1.25, t: 0.035 }];
    hinges['stab' + tag] = b.hinge([2.3, 0.05, 7.4], [1, -0.06, 0], () => { b.set('paint'); b.wing(st, { n: 8, capRoot: true }); });

    // canted fin with rudder
    const cant = 0.36, fx = Math.sin(cant), fy = Math.cos(cant);
    const F = u => ({ p: [1.75 + fx * 3.5 * u, 0.45 + fy * 3.5 * u, lerp(3.6, 6.9, u)], c: lerp(3.9, 1.35, u), t: lerp(0.05, 0.035, u) });
    const up = [fy, -fx, 0];
    b.set('paint');
    b.wing([F(0), F(0.12)], { up, n: 8, capTip: false });
    b.wing([F(0.12), F(0.7)], { up, n: 7, to: 0.72, capTip: false });
    b.wing([F(0.7), F(0.9)], { up, n: 8 });
    b.set('accent');
    b.wing([F(0.9), F(1.0)], { up, n: 8 });
    const r0 = F(0.12), r1 = F(0.7);
    const q0 = [r0.p[0], r0.p[1], r0.p[2] + r0.c * 0.72], q1 = [r1.p[0], r1.p[1], r1.p[2] + r1.c * 0.72];
    hinges['rud' + tag] = b.hinge(q0, [q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]], () => { b.set('paint2'); b.wing([F(0.125), F(0.695)], { up, n: 3, from: 0.725, to: 1, capRoot: true }); });
    // ventral strake
    b.set('paint');
    b.wing([{ p: [1.6, -0.7, 4.6], c: 2.2, t: 0.05 }, { p: [2.0, -1.45, 5.9], c: 0.9, t: 0.04 }], { up: [0.88, 0.47, 0], n: 5 });

    if (hi) {
      b.set('light', 2);
      const t = F(1.0);
      b.ellipsoid([t.p[0], t.p[1] + 0.03, t.p[2] + 1.2], [0.05, 0.05, 0.1], 6, 4);
      // formation light strips
      b.set('glow', 0.5);
      b.box([0.74, 0.15, -5.0], [0.03, 0.08, 0.7]);
      const f5 = F(0.55);
      b.frame([f5.p[0], f5.p[1], f5.p[2] + 1.0], up, [fx, fy, 0], [0, 0, 1], () => b.box([0, 0, 0], [0.16, 0.09, 0.8]));
    }
  });

  if (hi) {
    b.set('metal');
    b.tube([0, -0.25, -9.7], [0, -0.25, -10.5], 0.025, 0.008, { seg: 5 });
    b.set('paint2');
    b.wing([{ p: [0, 0.9, -0.2], c: 0.6, t: 0.08 }, { p: [0, 1.3, 0.25], c: 0.25, t: 0.08 }], { up: [1, 0, 0], n: 4 });
    b.wing([{ p: [0, -0.55, -5.5], c: 0.5, t: 0.08 }, { p: [0, -0.85, -5.2], c: 0.2, t: 0.08 }], { up: [1, 0, 0], n: 4 });
    // gun port
    b.set('dark');
    b.ellipsoid([0.78, 0.3, -4.6], [0.06, 0.07, 0.3], 8, 4);
    // dorsal spine fairing
    b.set('paint');
    b.loft(rows([[0, 0.2, 0.05, 0.9], [1.5, 0.4, 0.16, 0.78], [4, 0.4, 0.16, 0.6], [6.5, 0.15, 0.05, 0.45]], 8, ['z', 'w', 'ht', 'y']).map(s => ({ ...s, hb: 0.2 })), { seg: 10, arc: [0, Math.PI] });
  }
  const m = b.build({ aoRes: hi ? 72 : 40 });
  return Object.assign(m, { rig: hinges, nozzles: [[1.32, -0.03, 9.1, 0.52], [-1.32, -0.03, 9.1, 0.52]], tips: [[7.1, 0.02, 4.4], [-7.1, 0.02, 4.4]], gun: [0.8, 0.3, -5], rails: [[3.6, -0.6, 2.5], [-3.6, -0.6, 2.5], [4.8, -0.6, 3], [-4.8, -0.6, 3]], span: 14, len: 20 });
}
