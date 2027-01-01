// Procedural vehicles. Nose points toward -z, ground at y = 0.
import { Kit, THREE, spline } from './kit.js';

// Kit with a paint mask so one body can take any colour.
class CarKit extends Kit {
  constructor() { super(); this.pm = []; this.paint = 0; }
  mat(c, g = 0, e = 0, paint = 0) { super.mat(c, g, e); this.paint = paint; return this; }
  body(g = 0.8) { return this.mat([1, 1, 1], g, 0, 1); }
  vert(...a) { this.pm.push(this.paint); return super.vert(...a); }
  geometry() { const g = super.geometry(); g.setAttribute('paint', new THREE.Float32BufferAttribute(this.pm, 1)); return g; }
  both(fn) { for (const s of [-1, 1]) fn(s); return this; }
}

const BLACK = [0.012, 0.012, 0.015], TRIM = [0.03, 0.032, 0.036], GLASS = [0.01, 0.014, 0.022], CHROME = [0.5, 0.52, 0.56];
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Lofted lower body. keys: [z, halfWidth, yBottom, yTop, yShoulder]
function hull(k, keys, { n = 40, arches = [], crown = 0.03, tuck = 0.06, round = 0.08, inset = null, z0, z1 } = {}) {
  z0 ??= keys[0][0]; z1 ??= keys[keys.length - 1][0];
  const rows = [];
  const zs = [];
  for (let i = 0; i <= n; i++) zs.push(z0 + (z1 - z0) * i / n);
  for (const a of arches) for (let i = -6; i <= 6; i++) zs.push(a.z + a.r * 1.08 * i / 6);
  zs.sort((a, b) => a - b);
  const Z = zs.filter((z, i) => z >= z0 && z <= z1 && (i === 0 || z - zs[i - 1] > 0.012));
  for (const z of Z) {
    const [w, yb, yt, ys] = spline(keys, z);
    let arch = 0;
    for (const a of arches) { const d = Math.abs(z - a.z); if (d < a.r) arch = Math.max(arch, a.y + Math.sqrt(a.r * a.r - d * d)); }
    const lo = Math.max(yb, Math.min(arch, ys - 0.04));
    const cut = inset ? inset(z) : 0;
    const half = [
      [0, yb], [w * 0.55, yb], [w - 0.32, Math.max(yb, lo)], [w - tuck - (arch ? 0.02 : 0), lo],
      [w - 0.01 - cut, lo + (ys - lo) * 0.3], [w - cut, lo + (ys - lo) * 0.65], [w - 0.015 - cut * 0.3, ys],
      [w - round, yt - (yt - ys) * 0.25], [w * 0.62, yt], [w * 0.3, yt + crown * 0.8], [0, yt + crown],
    ];
    const ring = [];
    for (let i = 0; i < half.length; i++) ring.push([half[i][0], half[i][1], z]);
    for (let i = half.length - 2; i > 0; i--) ring.push([-half[i][0], half[i][1], z]);
    rows.push(ring);
  }
  // ring goes counter-clockwise seen from +z; rows advance in +z
  k.grid(rows, { closed: true });
  for (const [r, dir] of [[rows[0], -1], [rows[rows.length - 1], 1]]) {
    const cy = r.reduce((a, q) => a + q[1], 0) / r.length;
    for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], c = [0, cy, r[0][2]]; dir > 0 ? k.tri(c, a, b) : k.tri(c, b, a); }
  }
  return z => spline(keys, z);
}

// Greenhouse. keys [z, wBase, yBase, wTop, yTop]
function cabin(k, keys, n = 14, { capF = true, capB = true } = {}) {
  const rows = [], z0 = keys[0][0], z1 = keys[keys.length - 1][0];
  for (let i = 0; i <= n; i++) {
    const z = z0 + (z1 - z0) * i / n, [wb, yb, wt, yt] = spline(keys, z);
    const h = yt - yb;
    const half = [[wb, yb - 0.03], [wb + (wt - wb) * 0.5 + 0.015, yb + h * 0.5], [wt, yt - Math.min(0.03, h * 0.3)], [wt * 0.8, yt], [0, yt + Math.min(0.025, h * 0.3 + 0.005)]];
    rows.push([...half.map(q => [q[0], q[1], z]), ...half.slice(0, -1).reverse().map(q => [-q[0], q[1], z])]);
  }
  k.grid(rows);
  const cap = (r, dir) => { for (let i = 1; i < r.length - 1; i++) dir > 0 ? k.tri(r[0], r[i], r[i + 1]) : k.tri(r[0], r[i + 1], r[i]); };
  if (capF) cap(rows[0], -1); if (capB) cap(rows[rows.length - 1], 1);
  return z => spline(keys, z);
}

function panel(k, pts, s = 1) { // quad mirrored by side
  const q = pts.map(p => [p[0] * s, p[1], p[2]]);
  if (s > 0) k.quad(q[0], q[1], q[2], q[3]); else k.quad(q[3], q[2], q[1], q[0]);
}

export function wheelGeo(r = 0.33, w = 0.28, style = 'star', seg = 18) {
  const k = new CarKit();
  k.push(0, 0, 0, 0, 0, -Math.PI / 2); // local +y -> +x (outer face)
  k.mat([0.015, 0.015, 0.017], 0.15);
  const prof = [[r * 0.68, -w / 2], [r * 0.93, -w / 2], [r, -w * 0.36], [r, w * 0.36], [r * 0.93, w / 2], [r * 0.68, w / 2]];
  const rows = prof.map(([rr, y]) => Array.from({ length: seg }, (_, i) => { const a = -i / seg * Math.PI * 2; return [Math.cos(a) * rr, y, Math.sin(a) * rr]; }));
  k.grid(rows, { closed: true });
  k.mat(style === 'star' ? [0.3, 0.31, 0.34] : [0.25, 0.26, 0.28], 0.9);
  k.cyl(0, w * 0.2, 0, r * 0.7, r * 0.7, w * 0.28, seg, false);
  k.mat([0.02, 0.02, 0.02], 0.2); k.cyl(0, w * 0.1, 0, r * 0.68, r * 0.68, w * 0.12, seg, 'top');
  k.mat(style === 'cop' ? [0.05, 0.05, 0.06] : [0.2, 0.21, 0.23], 0.7);
  const spokes = style === 'star' ? 5 : style === 'cop' ? 8 : 6;
  if (style === 'cop') { k.cyl(0, w * 0.2, 0, r * 0.66, r * 0.5, w * 0.2, seg, 'top'); k.mat(CHROME, 1); k.cyl(0, w * 0.38, 0, r * 0.25, r * 0.2, w * 0.08, 10, 'top'); }
  else for (let i = 0; i < spokes; i++) {
    k.push(0, w * 0.36, 0, i / spokes * Math.PI * 2);
    k.box(r * 0.36, 0, 0, r * 0.62, 0.04, style === 'star' ? r * 0.24 : r * 0.14);
    k.pop();
  }
  k.mat([0.3, 0.3, 0.32], 0.8); k.cyl(0, w * 0.3, 0, r * 0.17, r * 0.13, w * 0.16, 8, 'top');
  if (style === 'star') { k.mat([0.6, 0.02, 0.02], 0.3); k.box(0, w * 0.26, r * 0.45, r * 0.3, 0.05, r * 0.16); }
  k.pop();
  return k.geometry();
}

// ------------------------------------------------------------ the hero
// A mid-engined 1980s wedge: 4.49 m long, 1.98 m wide, 1.13 m tall.
export const HERO = { wheels: [[-0.80, 0.32, -1.30, 0.32, 0.25], [0.80, 0.32, -1.30, 0.32, 0.25], [-0.84, 0.345, 1.25, 0.345, 0.32], [0.84, 0.345, 1.25, 0.345, 0.32]],
  tail: [[-0.62, 0.66, 2.25], [0.62, 0.66, 2.25]], head: [[-0.6, 0.66, -1.95], [0.6, 0.66, -1.95]], exhaust: [[-0.55, 0.27, 2.28], [0.55, 0.27, 2.28]], eye: [-0.27, 0.95, 0.02] };

export function heroGeo(detail = 1) {
  const k = new CarKit();
  const n = detail ? 56 : 26;
  const arches = [{ z: -1.30, y: 0.32, r: 0.365 }, { z: 1.25, y: 0.345, r: 0.39 }];
  const keys = [
    [-2.24, 0.62, 0.30, 0.44, 0.40], [-2.18, 0.76, 0.24, 0.50, 0.44], [-1.95, 0.86, 0.19, 0.58, 0.50],
    [-1.30, 0.93, 0.17, 0.72, 0.66], [-0.80, 0.92, 0.16, 0.77, 0.70], [-0.20, 0.93, 0.16, 0.80, 0.73],
    [0.50, 0.985, 0.16, 0.85, 0.78], [1.25, 1.0, 0.18, 0.89, 0.82], [1.90, 0.98, 0.22, 0.89, 0.82], [2.20, 0.94, 0.26, 0.87, 0.80], [2.24, 0.90, 0.30, 0.84, 0.78],
  ];
  const intake = z => 0.09 * sm(-0.5, 0.7, z) * (1 - sm(0.80, 0.86, z));
  k.body(0.85);
  const H = hull(k, keys, { n, arches, crown: 0.015, tuck: 0.07, round: 0.1, inset: intake });

  // dark intake behind the strakes
  k.both(s => {
    k.mat(BLACK, 0.1);
    const rows = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10, z = -0.42 + t * 1.25, [w, , , ys] = H(z), c = intake(z);
      const x = (w - c * 0.8 + 0.016) * s;
      rows.push([[x, 0.50 - 0.13 * t, z], [x, Math.min(ys - 0.02, 0.56 + 0.19 * Math.sqrt(t)), z]]);
    }
    k.grid(rows, { flip: s < 0 });
    // the famous strakes
    for (let i = 0; i < 5; i++) {
      const y = 0.41 + i * 0.072, zs = [-0.05, -0.3, -0.45, -0.25, 0.1][i];
      const N = detail ? 8 : 3;
      k.body(0.85);
      const strip = [];
      for (let j = 0; j <= N; j++) {
        const z = zs + (0.86 - zs) * j / N, w = H(z)[0] + 0.006 - intake(z) * 0.35 - (j === 0 ? 0.04 : 0);
        strip.push([[(w - 0.12) * s, y - 0.02, z], [w * s, y - 0.02, z], [w * s, y + 0.02, z], [(w - 0.12) * s, y + 0.024, z]]);
      }
      k.grid(strip, { flip: s < 0, flat: true });
    }
    // black sill
    k.mat(TRIM, 0.3); k.box(s * 0.86, 0.2, -0.05, 0.1, 0.09, 1.75);
  });

  // glasshouse
  const cab = [[-0.98, 0.74, 0.74, 0.70, 0.765], [-0.80, 0.77, 0.765, 0.66, 0.86], [-0.22, 0.78, 0.79, 0.56, 1.115], [0.10, 0.78, 0.80, 0.555, 1.13], [0.42, 0.79, 0.82, 0.56, 1.10], [0.62, 0.80, 0.84, 0.58, 1.04]];
  k.mat(GLASS, 1.0); const C = cabin(k, cab, detail ? 16 : 8);
  // roof skin
  k.body(0.85);
  const roof = [];
  for (let i = 0; i <= 6; i++) { const z = -0.24 + i / 6 * 0.70, [, , wt, yt] = C(z); roof.push([[wt + 0.012, yt - 0.035, z], [wt * 0.8, yt + 0.008, z], [0, yt + 0.034, z], [-wt * 0.8, yt + 0.008, z], [-wt - 0.012, yt - 0.035, z]]); }
  k.grid(roof);
  const buttTop = t => 1.118 - 0.2 * Math.pow(t, 1.1);
  k.both(s => {
    // A pillar
    const a = C(-0.86), b = C(-0.22);
    k.body(0.85); k.rod([s * (a[2] + 0.02), a[3] - 0.02, -0.88], [s * (b[2] + 0.005), b[3] - 0.02, -0.22], 0.028, 0.03, 5);
    // flying buttress sweeping to the tail
    const rows2 = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12, z = 0.36 + t * 1.78;
      const top = buttTop(t), [w, , yt] = H(z);
      const xin = 0.44 + t * 0.12, xout = 0.57 + (w - 0.72) * Math.pow(t, 0.8), xb = 0.80 + (w - 0.88) * t;
      const sec = [[xb + 0.02, yt - 0.04], [xout + 0.04, top - 0.07 + t * 0.03], [xout, top - 0.01], [xout - 0.04, top + 0.005], [xin + 0.02, top], [xin - 0.02, top - 0.03], [xin - 0.03, yt - 0.03]];
      rows2.push(sec.map(q => [q[0] * s, q[1], z]));
    }
    k.grid(rows2, { flip: s < 0 });
    // mirror on its stalk
    k.body(0.85); k.rod([s * 0.74, 0.80, -0.72], [s * 0.93, 0.86, -0.66], 0.018, 0.018, 4);
    k.box(s * 0.98, 0.875, -0.65, 0.17, 0.085, 0.09, { tx: 0.85, tz: 0.7 });
  });
  // rear window and louvred engine lid fill the channel between the buttresses
  const dz = t => 0.36 + t * 1.78, dw = t => 0.45 + t * 0.12;
  const dy = t => Math.max(H(dz(t))[2] + 0.02, buttTop(t) - 0.012 - 0.07 * sm(0.05, 0.4, t) * (1 - sm(0.6, 1, t) * 0.6));
  const strip = (t0, t1, n, lift = 0, wk = 1) => Array.from({ length: n + 1 }, (_, i) => { const t = t0 + (t1 - t0) * i / n, y = dy(t) + lift, w = dw(t) * wk; return [[w, y, dz(t)], [0, y + 0.012, dz(t)], [-w, y, dz(t)]]; });
  k.mat(GLASS, 1); k.grid(strip(0.04, 0.36, 6));
  k.body(0.85); k.grid(strip(0.36, 1, 8));
  k.quad([-dw(1), H(dz(1))[2], dz(1)], [dw(1), H(dz(1))[2], dz(1)], [dw(1), dy(1), dz(1)], [-dw(1), dy(1), dz(1)]);
  k.mat(BLACK, 0.3);
  const NL = detail ? 9 : 5;
  for (let i = 0; i < NL; i++) { const t = 0.42 + i / NL * 0.52; k.grid(strip(t, t + (detail ? 0.03 : 0.05), 1, 0.006, 0.82)); }

  // tail: full-width black grille over the lamps
  k.mat(BLACK, 0.2); k.box(0, 0.665, 2.235, 1.74, 0.25, 0.04);
  k.both(s => {
    k.mat([1, 0.01, 0.005], 0, 1.7); k.box(s * 0.58, 0.665, 2.258, 0.5, 0.17, 0.01);
  });
  k.mat([0.5, 0.02, 0.02], 0, 0.5); k.box(0, 0.665, 2.257, 0.5, 0.04, 0.01);
  k.mat(BLACK, 0.3);
  for (let i = 0; i < 5; i++) k.box(0, 0.575 + i * 0.045, 2.268, 1.76, 0.02, 0.02);
  k.mat(TRIM, 0.3); k.box(0, 0.47, 2.22, 1.86, 0.09, 0.12); // bumper
  k.mat(BLACK, 0.1); k.box(0, 0.33, 2.16, 1.6, 0.2, 0.14);
  k.mat([0.3, 0.32, 0.36], 0.2, 0.12); k.box(0, 0.36, 2.235, 0.34, 0.12, 0.01); // plate
  k.mat([0.12, 0.12, 0.13], 0.5);
  for (const x of [-0.62, -0.49, 0.49, 0.62]) { k.push(x, 0.27, 2.12, 0, Math.PI / 2); k.cyl(0, 0, 0, 0.048, 0.048, 0.17, 10, false); k.pop(); }
  // ducktail lip
  k.body(0.85); k.box(0, 0.885, 2.17, 1.72, 0.03, 0.14);

  // nose
  k.mat(BLACK, 0.2); k.box(0, 0.335, -2.235, 1.0, 0.09, 0.05);
  k.mat(TRIM, 0.4); for (let i = 0; i < 3; i++) k.box(0, 0.31 + i * 0.025, -2.262, 0.96, 0.008, 0.01);
  k.mat(TRIM, 0.3); k.box(0, 0.2, -1.98, 1.5, 0.04, 0.36, { tx: 0.98 });
  k.both(s => {
    k.mat([1, 0.45, 0.1], 0, 1.6); k.box(s * 0.6, 0.37, -2.215, 0.2, 0.05, 0.06);
    // raised pop-up lamps
    const y = H(-1.86)[2];
    k.push(s * 0.56, y - 0.01, -1.84, 0, 0.0);
    k.body(0.85); k.slab([[-0.14, 0], [-0.14, 0.13], [0.16, 0.02], [0.16, -0.03]], -0.17, 0.17);
    k.mat([0.9, 0.95, 1], 0, 3); k.box(-0.075, 0.068, -0.145, 0.12, 0.085, 0.01); k.box(0.075, 0.068, -0.145, 0.12, 0.085, 0.01);
    k.pop();
  });
  // hood vents
  k.mat(BLACK, 0.2);
  k.both(s => { const y0 = H(-1.45)[2], y1 = H(-1.15)[2]; panel(k, [[0.18, y0 + 0.022, -1.45], [0.18, y1 + 0.022, -1.15], [0.36, y1 + 0.02, -1.15], [0.36, y0 + 0.02, -1.45]], s); });
  return k.geometry();
}

// ------------------------------------------------------------ traffic and police
function addWheels(k, list, style = 'plain') {
  for (const [x, y, z, r, w] of list) {
    const s = Math.sign(x);
    k.push(x, y, z, 0, 0, -s * Math.PI / 2);
    k.mat([0.015, 0.015, 0.017], 0.1); k.cyl(0, -w / 2, 0, r, r, w, 12, true);
    k.mat(style === 'cop' ? [0.3, 0.3, 0.32] : [0.4, 0.42, 0.45], 0.8); k.cyl(0, w / 2, 0, r * 0.6, r * 0.55, 0.015, 10, 'top');
    k.pop();
  }
}
const four = (x, zf, zr, r = 0.33, w = 0.24) => [[-x, r, zf, r, w], [x, r, zf, r, w], [-x, r, zr, r, w], [x, r, zr, r, w]];

function lamps(k, w, yF, zF, yR, zR, o = {}) {
  k.both(s => {
    k.mat([1, 0.92, 0.8], 0, o.head ?? 4); k.box(s * (w - 0.3), yF, zF, 0.36, 0.13, 0.06);
    k.mat([1, 0.05, 0.03], 0, o.tail ?? 2.6); k.box(s * (w - 0.28), yR, zR, o.tw ?? 0.4, o.th ?? 0.14, 0.06);
  });
  k.mat([0.5, 0.52, 0.55], 0.1, 0.15); k.box(0, yR - 0.12, zR + 0.01, 0.34, 0.14, 0.04);
}

function sedan(k, { L = 4.6, W = 0.92, H = 1.42, belt = 0.92, cabF = -0.9, cabB = 1.3, roofF = -0.3, roofB = 0.8, wagon = false, n = 18 } = {}) {
  const f = -L / 2, b = L / 2, zf = f + 0.95, zr = b - 1.0;
  const arches = [{ z: zf, y: 0.33, r: 0.39 }, { z: zr, y: 0.33, r: 0.39 }];
  k.body(0.6);
  hull(k, [[f, W * 0.86, 0.32, belt - 0.2, belt - 0.28], [f + 0.12, W * 0.97, 0.26, belt - 0.12, belt - 0.2], [zf, W, 0.24, belt - 0.04, belt - 0.12], [0, W, 0.24, belt, belt - 0.08],
    [zr, W, 0.25, belt + 0.03, belt - 0.06], [b - 0.1, W * 0.97, 0.3, belt + 0.02, belt - 0.08], [b, W * 0.9, 0.36, belt - 0.06, belt - 0.14]], { n, arches, crown: 0.03 });
  const wb = W * 0.9, wt = W * 0.72;
  const cb = wagon ? b - 0.15 : cabB, rb = wagon ? b - 0.3 : roofB;
  k.mat(GLASS, 1);
  cabin(k, [[cabF, wb, belt - 0.02, wb * 0.97, belt + 0.01], [roofF, wb, belt - 0.02, wt, H - 0.02], [(roofF + rb) / 2, wb, belt - 0.02, wt, H], [rb, wb, belt, wt, H - 0.03], [cb, wb, belt, wb * 0.95, belt + 0.03]], 10);
  k.body(0.6); k.box(0, H + 0.005, (roofF + rb) / 2, wt * 1.9, 0.05, rb - roofF - 0.05, { tx: 0.95, tz: 0.96 });
  k.both(s => {
    k.rod([s * wb * 0.97, belt, cabF + 0.05], [s * wt, H - 0.03, roofF + 0.03], 0.04, 0.035, 4);
    k.rod([s * wb, belt, (roofF + rb) / 2], [s * wt, H - 0.03, (roofF + rb) / 2], 0.05, 0.04, 4);
    k.rod([s * wb * 0.96, belt, cb - 0.08], [s * wt, H - 0.04, rb - 0.05], 0.08, 0.05, 4);
  });
  k.mat(TRIM, 0.3); k.box(0, 0.38, f + 0.02, W * 1.9, 0.16, 0.14); k.box(0, 0.42, b - 0.02, W * 1.94, 0.16, 0.14);
  k.mat(BLACK, 0.3); k.box(0, belt - 0.3, f - 0.005, 0.7, 0.13, 0.04);
  lamps(k, W, belt - 0.28, f + 0.01, belt - 0.17, b - 0.005);
  return { zf, zr, f, b };
}

export function civGeo(kind) {
  const k = new CarKit();
  if (kind === 0) { const c = sedan(k, {}); addWheels(k, four(0.8, c.zf, c.zr)); }
  else if (kind === 1) { const c = sedan(k, { L: 4.9, H: 1.5, wagon: true, cabF: -1.0, roofF: -0.4 }); addWheels(k, four(0.8, c.zf, c.zr)); k.mat(TRIM, 0.3); k.both(s => k.box(s * 0.55, 1.56, 0.9, 0.04, 0.05, 2.2)); }
  else if (kind === 2) { // 80s van
    k.body(0.5);
    hull(k, [[-2.5, 0.9, 0.4, 1.05, 0.95], [-2.35, 1.0, 0.35, 1.2, 1.1], [-1.9, 1.02, 0.35, 1.25, 1.15], [2.4, 1.02, 0.35, 1.25, 1.15], [2.5, 0.98, 0.4, 1.22, 1.12]], { n: 10, arches: [{ z: -1.6, y: 0.36, r: 0.42 }, { z: 1.5, y: 0.36, r: 0.42 }] });
    k.body(0.5); k.slab([[-2.05, 1.2], [-1.55, 2.02], [2.45, 2.05], [2.5, 1.2]], -0.96, 0.96);
    k.mat(GLASS, 1); k.quad([0.85, 1.3, -2.0], [-0.85, 1.3, -2.0], [-0.85, 1.92, -1.625], [0.85, 1.92, -1.625]);
    k.both(s => { k.box(s * 0.965, 1.62, -1.2, 0.02, 0.5, 0.7); k.box(s * 0.965, 1.62, 0.6, 0.02, 0.45, 2.2); k.box(s * 0.45, 1.62, 2.49, 0.7, 0.5, 0.03); });
    k.mat([0.7, 0.7, 0.72], 0.3); k.both(s => k.box(s * 1.025, 0.95, 0.2, 0.02, 0.12, 4.2));
    k.mat(CHROME, 0.8); k.box(0, 0.5, -2.52, 1.95, 0.18, 0.12); k.box(0, 0.5, 2.52, 1.95, 0.18, 0.12);
    lamps(k, 1.05, 0.9, -2.5, 0.95, 2.5, { tw: 0.16, th: 0.4 });
    addWheels(k, four(0.88, -1.6, 1.5, 0.36));
  } else if (kind === 3) { // pickup
    k.body(0.5);
    hull(k, [[-2.6, 0.9, 0.45, 1.1, 1.0], [-2.45, 1.0, 0.42, 1.2, 1.12], [-1.2, 1.0, 0.42, 1.25, 1.17], [2.6, 1.0, 0.45, 1.25, 1.17]], { n: 10, arches: [{ z: -1.7, y: 0.4, r: 0.47 }, { z: 1.6, y: 0.4, r: 0.47 }] });
    k.mat(GLASS, 1); cabin(k, [[-1.25, 0.92, 1.22, 0.9, 1.26], [-0.75, 0.92, 1.22, 0.76, 1.82], [0.25, 0.92, 1.22, 0.76, 1.82], [0.32, 0.92, 1.22, 0.78, 1.78]], 6);
    k.body(0.5); k.box(0, 1.84, -0.22, 1.5, 0.06, 1.05); k.both(s => k.box(s * 0.84, 1.52, 0.27, 0.1, 0.6, 0.12));
    k.mat(BLACK, 0.1); k.box(0, 1.275, 1.5, 1.7, 0.03, 2.0);
    k.mat(CHROME, 0.8); k.box(0, 0.58, -2.62, 2.0, 0.2, 0.14); k.box(0, 0.6, 2.62, 2.0, 0.2, 0.14);
    lamps(k, 1.05, 1.0, -2.6, 1.0, 2.6, { tw: 0.16, th: 0.36 });
    addWheels(k, four(0.88, -1.7, 1.6, 0.4, 0.28));
  } else if (kind === 4) { // box truck
    k.mat(TRIM, 0.2); k.box(0, 0.75, 0.3, 1.6, 0.4, 10.4);
    k.body(0.5); k.box(0, 1.75, -4.5, 2.4, 2.1, 1.9, { tx: 0.95, tz: 0.92, sz: 0.06 });
    k.mat(GLASS, 1); k.box(0, 2.25, -5.42, 2.1, 0.75, 0.06); k.both(s => k.box(s * 1.19, 2.25, -4.7, 0.04, 0.7, 0.9));
    k.mat([0.26, 0.28, 0.32], 0.25); k.box(0, 2.5, 1.05, 2.5, 2.9, 8.8);
    k.body(0.3); k.both(s => k.box(s * 1.255, 2.3, 1.05, 0.02, 0.5, 8.6));
    k.mat([0.2, 0.21, 0.24], 0.3); k.box(0, 2.5, 5.46, 0.05, 2.8, 0.03); for (const x of [-0.7, -0.3, 0.3, 0.7]) k.box(x, 2.5, 5.47, 0.04, 2.7, 0.03);
    k.mat([1, 0.05, 0.03], 0, 3); k.both(s => { k.box(s * 0.95, 0.95, 5.47, 0.4, 0.16, 0.05); for (let i = 0; i < 3; i++) k.box(s * (1.1 - i * 0.0), 3.85, 5.47, 0.12, 0.08, 0.04); });
    k.mat([1, 0.3, 0.05], 0, 2.5); for (const x of [-0.3, 0, 0.3]) k.box(x, 3.85, 5.47, 0.12, 0.08, 0.04);
    k.both(s => { for (let i = 0; i < 6; i++) k.box(s * 1.26, 1.15, -2.8 + i * 1.6, 0.03, 0.07, 0.14); });
    k.mat([0.8, 0.8, 0.8], 0.2, 0.35); for (let i = 0; i < 8; i++) { if (i % 2) k.mat([0.8, 0.05, 0.05], 0.2, 0.5); else k.mat([0.8, 0.8, 0.8], 0.2, 0.4); k.box(-1.05 + i * 0.3, 1.2, 5.465, 0.3, 0.08, 0.02); }
    k.mat([1, 0.92, 0.8], 0, 4); k.both(s => k.box(s * 0.85, 1.1, -5.46, 0.4, 0.2, 0.05));
    k.mat(TRIM, 0.3); k.box(0, 0.6, 5.3, 2.3, 0.15, 0.15);
    addWheels(k, [...four(1.05, -4.4, 3.2, 0.5, 0.35), [-1.05, 0.5, 4.3, 0.5, 0.35], [1.05, 0.5, 4.3, 0.5, 0.35]]);
  } else { // camper
    k.mat([0.36, 0.36, 0.35], 0.4);
    k.slab([[-3.7, 0.5], [-3.7, 1.3], [-3.2, 2.2], [-3.6, 2.35], [-3.5, 3.0], [-3.1, 3.2], [3.7, 3.2], [3.8, 0.6]], -1.18, 1.18);
    k.body(0.4); k.both(s => { k.box(s * 1.185, 1.35, 0.1, 0.02, 0.3, 7.3); k.box(s * 1.185, 1.05, 0.3, 0.02, 0.1, 6.8); }); k.box(0, 1.35, 3.79, 2.3, 0.3, 0.04);
    k.mat(GLASS, 1); k.quad([1.05, 1.4, -3.66], [-1.05, 1.4, -3.66], [-1.05, 2.1, -3.27], [1.05, 2.1, -3.27]);
    k.both(s => { k.box(s * 1.19, 2.1, -0.8, 0.02, 0.6, 1.4); k.box(s * 1.19, 2.1, 2.0, 0.02, 0.6, 1.2); }); k.box(0, 2.2, 3.77, 1.3, 0.6, 0.06);
    k.mat(CHROME, 0.8); for (let i = 0; i < 7; i++) k.box(0.85, 1.0 + i * 0.32, 3.84, 0.4, 0.03, 0.03);
    k.mat([1, 0.05, 0.03], 0, 2.6); k.both(s => k.box(s * 0.95, 0.95, 3.81, 0.3, 0.2, 0.05));
    k.mat([1, 0.92, 0.8], 0, 4); k.both(s => k.box(s * 0.8, 0.95, -3.71, 0.4, 0.18, 0.05));
    addWheels(k, four(1.08, -2.6, 2.2, 0.42, 0.28));
  }
  return k.geometry();
}

// Police. Light positions returned for the flasher sprites.
export const COP_LIGHTS = {
  cruiser: [[-0.38, 1.56, 0.2], [0.38, 1.56, 0.2]],
  interceptor: [[-0.3, 1.36, 0.25], [0.3, 1.36, 0.25]],
  heavy: [[-0.7, 2.95, -1.6], [0.7, 2.95, -1.6]],
  enforcer: [[-0.9, 3.5, -2.6], [0.9, 3.5, -2.6]],
};

export function copGeo(kind) {
  const k = new CarKit();
  const WHITE = [0.62, 0.65, 0.7], NAVY = [0.015, 0.018, 0.028];
  if (kind === 'cruiser') {
    k.body = (g = 0.6) => k.mat(NAVY, g);
    const c = sedan(k, { L: 5.0, W: 0.97, H: 1.42, belt: 0.93, cabF: -0.95, roofF: -0.35, roofB: 0.85, cabB: 1.45, n: 20 });
    k.mat(WHITE, 0.6);
    k.both(s => { k.box(s * 0.972, 0.6, 0.05, 0.02, 0.5, 1.95); });
    k.box(0, 1.445, 0.25, 1.3, 0.04, 1.1);
    k.mat([0.05, 0.12, 0.5], 0.3, 0.4); k.both(s => k.box(s * 0.985, 0.62, 0.05, 0.02, 0.08, 1.9));
    k.mat(TRIM, 0.4); k.box(0, 1.48, 0.2, 1.3, 0.06, 0.3);
    k.mat([1, 0.05, 0.08], 0, 3); k.box(-0.36, 1.56, 0.2, 0.56, 0.12, 0.26);
    k.mat([0.1, 0.3, 1], 0, 4); k.box(0.36, 1.56, 0.2, 0.56, 0.12, 0.26);
    k.mat(BLACK, 0.4); k.both(s => k.box(s * 0.4, 0.6, c.f - 0.14, 0.08, 0.55, 0.1)); k.box(0, 0.72, c.f - 0.16, 1.1, 0.08, 0.08); k.box(0, 0.5, c.f - 0.16, 1.1, 0.08, 0.08);
    k.rod([0.5, 0.95, 2.1], [0.5, 1.9, 2.2], 0.01, 0.005, 3);
    addWheels(k, four(0.84, c.zf, c.zr, 0.34), 'cop');
  } else if (kind === 'interceptor') {
    k.body = (g = 0.7) => k.mat(NAVY, 0.8);
    const c = sedan(k, { L: 4.8, W: 0.98, H: 1.28, belt: 0.86, cabF: -0.7, roofF: 0.0, roofB: 0.7, cabB: 1.9, n: 20 });
    k.mat(WHITE, 0.7); k.box(0, 0.905, -1.5, 0.5, 0.03, 1.5); k.both(s => k.box(s * 0.985, 0.62, 0, 0.02, 0.14, 2.2));
    k.mat(NAVY, 0.7); k.box(0, 1.08, 2.2, 1.8, 0.05, 0.35); k.both(s => k.box(s * 0.6, 0.98, 2.2, 0.06, 0.2, 0.2));
    k.mat([1, 0.05, 0.08], 0, 3); k.box(-0.3, 1.34, 0.25, 0.5, 0.08, 0.2); k.box(-0.3, 0.6, c.f - 0.03, 0.2, 0.07, 0.04);
    k.mat([0.1, 0.3, 1], 0, 4); k.box(0.3, 1.34, 0.25, 0.5, 0.08, 0.2); k.box(0.3, 0.6, c.f - 0.03, 0.2, 0.07, 0.04);
    k.mat([1, 0.05, 0.03], 0, 3); k.box(0, 0.72, c.b + 0.01, 1.6, 0.08, 0.05);
    addWheels(k, four(0.86, c.zf, c.zr, 0.34, 0.28), 'cop');
  } else {
    const big = kind === 'enforcer', S = big ? 1.22 : 1;
    k.push(0, 0, 0, 0, 0, 0, S);
    const ARM = big ? [0.03, 0.03, 0.04] : [0.04, 0.05, 0.08];
    k.mat(ARM, 0.5);
    k.slab([[-3.3, 0.6], [-3.3, 1.5], [-2.4, 1.75], [-1.8, 2.75], [3.2, 2.8], [3.35, 2.5], [3.35, 0.6]], -1.25, 1.25);
    k.mat(big ? [0.3, 0.32, 0.38] : WHITE, 0.4); k.both(s => k.box(s * 1.26, 1.5, 0.6, 0.03, 0.4, 5.0)); k.box(0, 1.4, 3.36, 2.4, 0.16, 0.03);
    k.mat(GLASS, 1); k.quad([1.05, 1.9, -2.33], [-1.05, 1.9, -2.33], [-1.05, 2.55, -1.94], [1.05, 2.55, -1.94]);
    k.both(s => { for (let i = 0; i < 4; i++) k.box(s * 1.26, 2.2, -1.2 + i * 1.2, 0.03, 0.22, 0.6); });
    k.mat(TRIM, 0.5); for (let i = -3; i <= 3; i++) k.rod([i * 0.33, 1.85, -2.4], [i * 0.33, 2.6, -1.95], 0.025, 0.025, 4);
    // ram prow
    k.mat([0.2, 0.21, 0.24], 0.7); k.slab([[-3.9, 0.35], [-3.5, 1.4], [-3.25, 1.4], [-3.25, 0.4]], -1.3, 1.3);
    for (let i = 0; i < 6; i++) { k.mat(i % 2 ? [0.9, 0.9, 0.9] : [0.9, 0.08, 0.05], 0.2, 0.6); k.box(-1.05 + i * 0.42, 0.95, 3.37, 0.42, 0.25, 0.03); }
    k.mat([1, 0.05, 0.03], 0, 3); k.both(s => k.box(s * 1.0, 2.4, 3.37, 0.3, 0.3, 0.04));
    k.mat([1, 0.92, 0.8], 0, 5); k.both(s => k.box(s * 0.9, 1.55, -3.3, 0.4, 0.15, 0.08));
    k.mat([1, 0.05, 0.08], 0, 3); k.box(-0.7, 2.9, -1.5, 0.8, 0.18, 0.35);
    k.mat([0.1, 0.3, 1], 0, 4); k.box(0.7, 2.9, -1.5, 0.8, 0.18, 0.35);
    if (big) {
      k.mat(ARM, 0.6); k.cyl(0, 2.8, 1.0, 0.8, 0.6, 0.5, 8); k.rod([0, 3.1, 0.6], [0, 3.15, -1.2], 0.12, 0.1, 6);
      k.mat([0.2, 0.5, 1], 0, 2); k.both(s => k.box(s * 1.27, 2.6, 0.7, 0.04, 0.08, 5));
      for (let i = 0; i < 4; i++) k.box(0, 1.85 + i * 0.16, 3.37, 1.3 - i * 0.15, 0.06, 0.04);
      k.mat(TRIM, 0.5); k.box(0, 1.7, 3.37, 0.06, 2.0, 0.05);
      k.mat([0.2, 0.21, 0.24], 0.7); k.both(s => k.box(s * 1.35, 1.0, 0.5, 0.2, 0.7, 5.4));
    }
    addWheels(k, [...four(1.15, -2.2, 2.0, 0.58, 0.45), ...(big ? [[-1.15, 0.58, 0.6, 0.58, 0.45], [1.15, 0.58, 0.6, 0.58, 0.45]] : [])], 'cop');
    k.pop();
  }
  return k.geometry();
}

export function heliGeo() {
  const k = new CarKit();
  k.mat([0.02, 0.025, 0.04], 0.7); k.blob(0, 0, 0, 1.1, 1.1, 2.4, 12, 8);
  k.mat(GLASS, 1); k.blob(0, 0.1, -1.3, 0.95, 0.85, 1.4, 12, 8);
  k.mat([0.6, 0.62, 0.68], 0.5); k.blob(0, -0.45, 0.3, 1.05, 0.6, 1.9, 10, 6);
  k.mat([0.02, 0.025, 0.04], 0.6); k.rod([0, 0.3, 1.5], [0, 0.6, 6.5], 0.45, 0.15, 8);
  k.box(0, 1.2, 6.4, 0.1, 1.6, 0.8, { tz: 0.5, sz: 0.4 }); k.box(0, 0.6, 5.6, 2.4, 0.08, 0.5);
  k.cyl(0, 0.9, 0.2, 0.5, 0.3, 0.6, 8);
  k.mat(TRIM, 0.4); k.both(s => { k.rod([s * 1.1, -1.5, -1.6], [s * 1.1, -1.5, 1.6], 0.06, 0.06, 5); k.rod([s * 1.1, -1.5, -0.8], [s * 0.6, -0.8, -0.8], 0.05); k.rod([s * 1.1, -1.5, 0.8], [s * 0.6, -0.8, 0.8], 0.05); });
  k.mat([0.9, 0.95, 1], 0, 10); k.blob(0.5, -1.05, -1.6, 0.25, 0.25, 0.25, 8, 6);
  k.mat([1, 0.05, 0.05], 0, 6); k.box(-1.2, 0.6, 5.6, 0.15, 0.15, 0.15);
  k.mat([0.1, 0.3, 1], 0, 6); k.box(1.2, 0.6, 5.6, 0.15, 0.15, 0.15);
  return k.geometry();
}
export function rotorGeo() {
  const k = new CarKit(); k.mat([0.02, 0.02, 0.02], 0.3);
  for (let i = 0; i < 4; i++) { k.push(0, 0, 0, i * Math.PI / 2); k.box(2.8, 0, 0, 5.4, 0.04, 0.35); k.pop(); }
  return k.geometry();
}

export function barrierGeo() {
  const k = new CarKit();
  for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) {
    k.mat(i % 2 ? [0.85, 0.85, 0.85] : [1, 0.12, 0.04], 0.2, i % 2 ? 0.5 : 1.1);
    k.box(-1.75 + i * 0.5, 0.75 + r * 0.42, 0, 0.5, 0.28, 0.06);
  }
  k.mat([0.5, 0.5, 0.52], 0.3);
  for (const x of [-1.6, 0, 1.6]) { k.rod([x, 0, -0.45], [x, 1.35, 0], 0.04); k.rod([x, 0, 0.45], [x, 1.35, 0], 0.04); }
  k.mat([1, 0.5, 0.1], 0, 6); for (const x of [-1.6, 1.6]) k.box(x, 1.45, 0, 0.22, 0.22, 0.15);
  return k.geometry();
}
export function spikesGeo() {
  const k = new CarKit();
  k.mat([0.05, 0.05, 0.06], 0.5); k.box(0, 0.04, 0, 3.8, 0.08, 0.5);
  k.mat([0.8, 0.85, 0.9], 0.6, 0.9);
  for (let i = 0; i < 19; i++) for (const z of [-0.13, 0.13]) k.cyl(-1.8 + i * 0.2, 0.08, z, 0.05, 0, 0.2, 4, false);
  k.mat([1, 0.5, 0.05], 0, 5); for (const x of [-1.9, 1.9]) k.box(x, 0.15, 0, 0.15, 0.3, 0.5);
  return k.geometry();
}
export function fenceGeo(w = 26) {
  const k = new CarKit(), H = 4.6;
  k.mat([0.3, 0.32, 0.36], 0.6);
  for (let x = -w / 2; x <= w / 2 + 0.01; x += w / 6) if (Math.abs(x) > 1) k.cyl(x, 0, 0, 0.1, 0.1, H + 0.3, 6);
  for (const y of [0.15, H]) k.rod([-w / 2, y, 0], [w / 2, y, 0], 0.06, 0.06, 5);
  // barbed top
  for (let x = -w / 2; x < w / 2; x += 0.5) k.rod([x, H, 0], [x + 0.25, H + 0.5, 0.2], 0.015, 0.015, 3);
  k.mat([0.45, 0.5, 0.58], 0.5, 0.18);
  const cl = (xa, ya, xb, yb) => { if (xa < -w / 2) { ya += (yb - ya) * (-w / 2 - xa) / (xb - xa); xa = -w / 2; } if (xa > w / 2) { ya += (yb - ya) * (w / 2 - xa) / (xb - xa); xa = w / 2; } return [xa, ya]; };
  for (let x = -w / 2 - H; x < w / 2; x += 0.6) for (const d of [1, -1]) {
    let x0 = d > 0 ? x : x + H, x1 = d > 0 ? x + H : x, y0 = 0.1, y1 = H;
    [x0, y0] = cl(x0, y0, x1, y1); [x1, y1] = cl(x1, y1, x0, y0);
    if (Math.abs(x1 - x0) > 0.05) k.quad([x0, y0, 0], [x0 + 0.035, y0, 0], [x1 + 0.035, y1, 0], [x1, y1, 0]);
  }
  // hazard boards on the outer panels, leaving the middle clear
  for (const x of [-9, -5.5, 5.5, 9]) for (let i = 0; i < 6; i++) {
    k.mat(i % 2 ? [0.8, 0.8, 0.8] : [1, 0.1, 0.05], 0.1, i % 2 ? 0.35 : 1.2); k.box(x - 1.25 + i * 0.5, 1.1, 0.08, 0.5, 0.4, 0.04);
  }
  // gate towers
  for (const s of [-1, 1]) {
    k.mat([0.12, 0.12, 0.15], 0.3); k.box(s * (w / 2 - 2), 4, 0, 2.4, 8, 2.4);
    k.mat([0.05, 0.05, 0.07], 0.5); k.box(s * (w / 2 - 2), 8.6, 0, 3.2, 1.4, 3.2);
    k.mat([0.9, 0.95, 1], 0, 5); k.box(s * (w / 2 - 2), 8.6, 1.62, 2.2, 0.6, 0.05);
  }
  k.mat([0.1, 0.1, 0.13], 0.4); k.box(0, 7.6, 0, w - 4, 0.7, 0.7);
  for (let i = -5; i <= 5; i++) { k.mat(i % 2 ? [1, 0.05, 0.08] : [0.1, 0.3, 1], 0, 4); k.box(i * 2, 7.1, 0.3, 1.0, 0.25, 0.3); }
  return k.geometry();
}
