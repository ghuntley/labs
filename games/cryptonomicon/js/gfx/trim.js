// Ornament for the sparser sets: fittings, rigging, cargo and planting around the
// edges. It draws on its own random stream, so the layout of each set stays put.
import * as THREE from './three.js';
import { plain } from './build.js';
import { grove, density } from './nature.js';
import { rng, hash } from '../../core/util.js';
import { sf } from './land/surfaces.js';

const PI = Math.PI, H = PI / 2;
const P = (c, r = 0.6, m = 0) => plain(c, r, m);
const IRON = () => P(0x2c2e30, 0.55, 0.6), GLASS = () => P(0x121a22, 0.1, 0.6), ROPE = () => P(0x8a7a58, 0.95), WIRE = () => P(0x1e1e1e, 0.7);
const TIMBER = ['planks', { desat: 0.45, alb: 0.13 }];

// a line sagging between two points
export function cable(b, a, c, sag = 0.5, r = 0.02, mat = WIRE(), n = 6) {
  let p = a;
  for (let i = 1; i <= n; i++) {
    const t = i / n, q = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t];
    b.rod(mat, p, q, r, { n: 4, open: true }); p = q;
  }
}
function railing(b, mat, a, c, h = 1, step = 1.8) {
  const L = Math.hypot(c[0] - a[0], c[2] - a[2]), n = Math.max(1, Math.round(L / step));
  for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (c[0] - a[0]) * t, y = a[1] + (c[1] - a[1]) * t, z = a[2] + (c[2] - a[2]) * t; b.rod(mat, [x, y, z], [x, y + h, z], 0.025, { n: 4, open: true }); }
  for (const k of [0.5, 1]) b.rod(mat, [a[0], a[1] + h * k, a[2]], [c[0], c[1] + h * k, c[2]], 0.022, { n: 4, open: true });
}
// a braced packing case
function crate(b, x, y, z, w, h, d, ry = 0, k = 1) {
  b.at(x, y, z, ry, () => {
    b.box(TIMBER, w, h, d, 0, 0, 0, { k });
    const e = { k: k * 0.75, bevel: 0 };
    for (const s of [-1, 1]) {
      for (const t of [0, h - 0.12]) { b.box(TIMBER, w + 0.04, 0.12, 0.05, 0, t, s * d / 2, e); b.box(TIMBER, 0.05, 0.12, d + 0.04, s * w / 2, t, 0, e); }
      for (const t of [-1, 1]) b.box(TIMBER, 0.14, h, 0.14, s * (w / 2 - 0.04), 0, t * (d / 2 - 0.04), e);
      const L = Math.hypot(w, h) - 0.3; b.box(TIMBER, 0.1, L, 0.04, -w / 2 + 0.15, 0.12, s * d / 2, { ...e, rz: -Math.atan2(w - 0.3, h - 0.24) });
    }
  });
}
// a heap of cargo, some of it under canvas
function cargo(b, r, x, z, ry) {
  b.at(x, 0, z, ry, () => {
    const kind = r.int(0, 3);
    if (kind === 0) { crate(b, 0, 0, 0, 2.2, 1.8, 1.8, 0, r.range(0.7, 1.1)); crate(b, 2.1, 0, 0.2, 1.6, 1.4, 1.6, 0.2, r.range(0.7, 1.1)); crate(b, 0.1, 1.8, 0, 1.5, 1.2, 1.4, r.range(-0.3, 0.3), r.range(0.7, 1.1)); }
    else if (kind === 1) {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if (r() < 0.85) b.put(r() < 0.5 ? 'barrel' : 'wbarrel', i * 0.85 - 1.2, 0, j * 0.85 - 0.8, r() * 6, 1.05);
      for (let i = 0; i < 2; i++) b.put('barrel', i * 0.85 - 0.8, 0.94, -0.4, r() * 6, 1.05);
    } else if (kind === 2) { // tarpaulin over a stack
      const g = new THREE.BoxGeometry(3.6, 2, 2.4, 10, 6, 8), p = g.attributes.position, ph = r() * 9;
      for (let i = 0; i < p.count; i++) { const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), t = (py + 1) / 2, w = Math.sin(px * 5 + pz * 4 + ph) * 0.05 + Math.sin(px * 11 - pz * 9) * 0.02, f = 1.08 - t * 0.12 + w; p.setXYZ(i, px * f, py + 1 + (t > 0.99 ? Math.sin(px * 2 + ph) * 0.08 : 0), pz * f); }
      g.computeVertexNormals(); b.add(g, sf('canvas', { alb: 0.3 }), { relief: 0, color: r.pick([0x8a9068, 0xb0a888, 0x90988a]) });
      for (const t of [-1.1, 0, 1.1]) { b.box(ROPE(), 0.04, 0.04, 2.4, t, 2.06, 0); for (const s of [-1, 1]) b.rod(ROPE(), [t, 2.05, s * 1.2], [t, 0, s * 1.4], 0.02, { n: 4 }); }
    } else {
      for (let l = 0; l < 5; l++) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) if (l < 3 || r() < 0.6) b.put('mcrate', i * 1.05 - 1.05, l * 0.39, j * 0.55 - 0.27, r.range(-0.04, 0.04), 1.3);
    }
  });
}
// lattice dockside crane
function crane(b, x, z, ry, mat) {
  b.at(x, 0, z, ry, () => {
    const leg = (i, j, y) => [i * (3.5 - y * 0.1), y, j * (3.5 - y * 0.1)];
    const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    C.forEach(([i, j], k) => {
      const [i2, j2] = C[(k + 1) % 4];
      b.rod(mat, leg(i, j, 0), leg(i, j, 12), 0.28, { n: 4 }); b.box(IRON(), 1, 0.7, 1.6, i * 3.5, 0, j * 3.5);
      for (const y of [5, 8.5]) { b.rod(mat, leg(i, j, y), leg(i2, j2, y), 0.14, { n: 4 }); b.rod(mat, leg(i, j, y), leg(i2, j2, y + 3.5), 0.1, { n: 4 }); b.rod(mat, leg(i2, j2, y), leg(i, j, y + 3.5), 0.1, { n: 4 }); }
    });
    b.box(mat, 5.6, 0.8, 5.6, 0, 12, 0); b.cyl(IRON(), 2, 0.8, 0, 12.8, 0, { n: 12 });
    b.box(mat, 4, 3.2, 6, 0, 13.6, 1); b.box(IRON(), 3.6, 2.4, 1.6, 0, 13.6, 4.6); b.box(GLASS(), 2.4, 1, 0.1, 0, 15.2, -2.02); b.box(mat, 4.4, 0.25, 6.4, 0, 16.8, 1);
    for (const s of [-1, 1]) { b.rod(mat, [s * 1.5, 17, 0], [0, 23, 1.5], 0.15, { n: 4 }); b.rod(mat, [s * 1.5, 17, 3.5], [0, 23, 1.5], 0.15, { n: 4 }); }
    const jib = (t, s, u) => [s * (1.1 - t * 0.8), 14.5 + t * 13 + u * (1.2 - t * 0.9), -2 - t * 20];
    for (const s of [-1, 1]) for (const u of [0, 1]) b.rod(mat, jib(0, s, u), jib(1, s, u), 0.12, { n: 4 });
    for (let i = 0; i < 10; i++) { const t = i / 10, t2 = t + 0.1; for (const s of [-1, 1]) b.rod(mat, jib(t, s, i % 2), jib(t2, s, 1 - i % 2), 0.06, { n: 4 }); b.rod(mat, jib(t, -1, 0), jib(t2, 1, 0), 0.06, { n: 4 }); }
    b.rod(WIRE(), [0, 23, 1.5], jib(0.8, 0, 1), 0.05, { n: 4 }); b.rod(WIRE(), jib(1, 0, 0), [0, 9, -22], 0.04, { n: 4 });
    b.box(IRON(), 0.6, 0.7, 0.4, 0, 8.4, -22); crate(b, 0, 5.6, -22, 2, 1.6, 1.6, 0.4);
    for (const s of [-1, 1]) b.rod(ROPE(), [0, 8.4, -22], [s * 0.8, 7.2, -22], 0.03, { n: 4 });
  });
}
// a low far shore
function shore(S, x, z, R, h, col = 0x5a7a50) {
  const g = new THREE.SphereGeometry(1, 48, 12, 0, PI * 2, 0, H), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), n = S.n.fbm(px * 3 + x, pz * 3 + z, 4); p.setXYZ(i, px * R * (0.8 + n * 0.5), py * py * h * (0.2 + n * 2) - 6, pz * R * 0.5 * (0.8 + n * 0.5)); }
  g.computeVertexNormals(); g.translate(x, 0, z); S.far.add(g, ['forest', { color: col, desat: 1, alb: 0.14 }], { scale: 30, shade: q => 0.6 + 0.8 * S.n.fbm(q.x * 0.03, q.z * 0.03 + q.y * 0.05, 3) });
}
function plant(S, r, kind, n, pick, o = {}) {
  const l = [];
  for (let i = 0, t = 0; i < density(n) && t < n * 10; t++) {
    const [x, z] = pick(); const y = S.height(x, z);
    if (o.ok && !o.ok(x, z, y)) continue;
    l.push({ x, z, y: y - (o.sink || 0.05), s: r.range(o.s0 || 0.8, o.s1 || 1.3), sy: o.sy ? r.range(...o.sy) : 1, ry: r() * 6.28 }); i++;
  }
  if (l.length) S.add(grove(kind, l, { shadow: o.shadow ?? false, tint: o.tint }));
}
function driftwood(b, r, x, y, z, len, rad, col = 0x8a8070) {
  const a = r() * 6.28, dx = Math.cos(a) * len / 2, dz = Math.sin(a) * len / 2, m = P(col, 0.95);
  b.rod(m, [x - dx, y + rad * 0.6, z - dz], [x + dx, y + rad * 0.5, z + dz], rad, { r2: rad * 0.55, n: 7, cls: 2 });
  for (let i = 0; i < 3; i++) { const t = r.range(-0.6, 0.8), c = a + r.range(0.5, 1.2) * (i % 2 ? 1 : -1), l = len * r.range(0.15, 0.3); b.rod(m, [x + dx * t, y + rad * 0.6, z + dz * t], [x + dx * t + Math.cos(c) * l, y + rad + r.range(0, 0.5), z + dz * t + Math.sin(c) * l], rad * 0.35, { r2: rad * 0.1, n: 5, cls: 2 }); }
}

const TRIM = {
  docks(S, r) {
    const R = S.arena ? 24 : 15, b = S.b, E = R + 4;
    // cargo stacked beyond either end of the quay
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) cargo(b, r, s * (E + 3 + (i % 2) * 5 + r()), -R + 9 + i * ((2 * R - 8) / 7), r.range(-0.4, 0.4));
    for (let x = -R; x <= R; x += 6) if (Math.abs(x) > 3) cargo(b, r, x + r.range(-1, 1), R + 3, r.range(-0.2, 0.2));
    crane(b, -E - 14, -R + 9, -0.5, sf('rustplate', { color: 0xc0a070, alb: 0.14 }));
    b.at(40, 0, -R + 10, 0.3, () => crane(b, 0, 0, 0, sf('rustplate', { color: 0xc0a070, alb: 0.14 })), 1.3);
    crane(S.far, 75, -R + 9, 0.4, sf('rustplate', { color: 0xc0a070, alb: 0.14 }));
    if (!S.arena) for (const [x, z] of [[-7, -4], [8, 2], [-9, 6], [6, -7]]) if (S.free(x, z, 3)) { cargo(b, r, x, z, r.range(-0.3, 0.3)); S.solid(x + 0.4, z, 3.6, 2.4, 0, true); S.cols[S.cols.length - 1].tall = 2; }
    // floodlight masts
    for (const [x, z] of [[-E - 1.5, -R + 7], [E + 1.5, -R + 7], [-E - 1.5, R], [E + 1.5, R]]) {
      b.cyl(IRON(), 0.18, 12, x, 0, z, { r2: 0.1, n: 8 }); b.box(IRON(), 2.4, 0.15, 0.15, x, 12, z);
      for (const t of [-0.9, 0, 0.9]) { b.box(IRON(), 0.5, 0.4, 0.35, x + t, 12.1, z); b.box(S.v.night ? plain(0xffd8a0, 0.5, 0, 3) : GLASS(), 0.4, 0.3, 0.05, x + t, 12.15, z - 0.19); }
    }
    // loading doors on the sheds
    for (let i = -2; i <= 2; i++) for (const t of [-5, 5]) { b.box(sf('roller', { color: 0x8a949a, desat: 0.8, alb: 0.12 }), 5, 4.5, 0.2, i * 26 + t, 0, R + 5.9); b.box(IRON(), 5.6, 0.3, 0.4, i * 26 + t, 4.5, R + 5.8); }
    b.put('truck', E + 10, 2, 0.2); b.put('jeep', -E - 11, 6, 1.2);
    if (S.v.burn) for (const [x, z] of [[-E - 1.2, 0], [E + 1.2, -4], [E + 1.2, 8]]) b.put('sandbags', x, 0, z, H);
    // the far side of the harbour
    shore(S, -500, -900, 500, 90); shore(S, 300, -1000, 600, 70); shore(S, 900, -500, 400, 60);
    S.far.box('concrete', 1600, 6, 200, 0, -5, -700, { k: 0.5 });
    for (let i = 0; i < 22; i++) { const x = -700 + i * 65 + r() * 20, z = -630 - r() * 60; S.far.box('concrete', r.range(30, 55), r.range(8, 20), 25, x, 0, z, { k: r.range(0.4, 0.7) }); if (i % 4 === 1) S.far.cyl('brick', 3, 50, x, 0, z, { r2: 2, n: 8 }); }
    S.far.put('workboat', 70, -3, -R - 110, 1.1, 1.2, { tint: 0x707880 }); S.far.put('warship', -260, -2.5, -330, 1.8, 0.8);
  },

  deck(S) {
    if ((S.v.kind || 'ship') === 'ship') { S.far.put('warship', 60, -6, -520, 1.3, 0.9); S.far.put('warship', -420, -6, -120, 0.2, 0.8); }
  },

  fortress(S, r) {
    const b = S.b, FORT = ['concrete', { desat: 0.8, alb: 0.14, macro: 0.6, seam: 4 }], bar = ['rust', { color: 0x6a5040, desat: 0.5, alb: 0.08 }];
    // the stump of the fire-control tower
    const tx = -10, tz = -36;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const top = 9 + (i + j) * 1.5; b.rod(bar, [tx + i * 2.5, 0, tz + j * 2.5], [tx + i * 1.6, top, tz + j * 1.6], 0.18, { n: 5 });
      b.rod(bar, [tx + i * 1.6, top, tz + j * 1.6], [tx + i * 1.6 + 2.5, top + 1.5 - j, tz + j * 1.6 + 1], 0.14, { n: 5 });
      b.rod(bar, [tx + i * 2.5, 0.5, tz + j * 2.5], [tx - i * 2, 5, tz + j * 2], 0.08, { n: 4 }); b.rod(bar, [tx + i * 2.5, 0.5, tz + j * 2.5], [tx + i * 2, 5, tz - j * 2], 0.08, { n: 4 });
      b.rod(bar, [tx + i * 2, 5, tz + j * 2], [tx - i * 2, 5, tz + j * 2], 0.1, { n: 4 }); b.rod(bar, [tx + i * 2, 5, tz + j * 2], [tx + i * 2, 5, tz - j * 2], 0.1, { n: 4 });
    }
    b.box(bar, 5, 0.2, 5, tx + 6, 1.2, tz + 1, { rz: 0.4, rx: 0.2 });
    // broken casemates along the flanks
    for (const s of [-1, 1]) for (let z = -24; z <= 16; z += 13) {
      const x = s * 15.6, zz = z + r.range(-2, 2); b.cyl(FORT, 2.2, 1.1, x, 0, zz, { n: 14, r2: 2 }); b.cyl(P(0x0a0a0a, 1), 1.8, 0.04, x, 1.1, zz, { n: 14, cls: 0 }); b.rod(bar, [x, 0.8, zz], [x + s * 2.5, 2.4, zz - 1], 0.1);
    }
    for (const [x, z] of [[9, -34], [-11, 24], [11, 25], [-7, -46]]) { b.cyl(FORT, 2.2, 1.2, x, 0, z, { n: 16 }); b.cyl(P(0x0c0c0c, 1), 1.8, 0.05, x, 1.2, z, { n: 16, cls: 0 }); b.rod(bar, [x, 1, z], [x + 1.5, 3.2, z - 2], 0.12); }
    for (let i = 0; i < 9; i++) { const s = i % 2 ? 1 : -1, x = s * r.range(13.5, 15), z = r.range(-28, 20), q = r.range(0.8, 1.8); b.box(FORT, q * 1.5, q * 0.5, q, x, -0.1, z, { ry: r() * 3, rz: r.range(-0.5, 0.5), rx: r.range(-0.3, 0.3) }); }
    for (const [x, z] of [[6, -33], [-5, 23], [12, -31]]) b.put('rubblepile', x, 0, z, r() * 3, 1.4);
    // scorch and shell scars on the deck
    for (let i = 0; i < 10; i++) {
      const x = r.range(-11, 11), z = r.range(-28, 12), q = r.range(0.8, 1.8), g = new THREE.CircleGeometry(q, 14).rotateX(-H), p = g.attributes.position;
      for (let j = 1; j < p.count; j++) { const f = 0.6 + S.n(p.getX(j) * 2 + i * 7, p.getZ(j) * 2) * 0.9; p.setXYZ(j, p.getX(j) * f, 0, p.getZ(j) * f); }
      b.add(g.translate(x, 0.012 + i * 0.001, z), ['burnt', { alb: 0.05 }], { relief: 0 });
      for (let j = 0; j < 7; j++) { const a = r() * 6.28, s = r.range(0.1, 0.3); b.box(FORT, s * 1.3, s * 0.6, s, x + Math.cos(a) * q, -0.02, z + Math.sin(a) * q, { ry: a, rz: 0.3, bevel: 0 }); }
    }
    S.far.put('warship', 40, -12, -420, 1.2); S.far.put('warship', -120, -12, -330, 1.0, 0.8);
    shore(S, 500, -700, 400, 90, 0x6a6a58);
  },

  bluff(S, r) {
    const b = S.b;
    plant(S, r, 'grass', 260, () => [r.range(-30, 30), r.range(-14, 25)], { ok: (x, z) => Math.abs(z + 10) > 1.8 && (Math.abs(x) > 8 || z < -11.5), s0: 0.5, s1: 0.9, tint: 0x8a9a70 });
    plant(S, r, 'bush', 60, () => [r.range(-50, 50), r.range(-12, 40)], { ok: (x, z) => Math.abs(x) > 18 || z > 13, s0: 1, s1: 2, shadow: true });
    plant(S, r, 'broad', 20, () => [r.range(-70, 70), r.range(18, 70)], { shadow: true });
    plant(S, r, 'bush', 30, () => [r.range(-40, 40), r.range(-15, -13.5)], { s0: 0.5, s1: 0.9 });
    for (const x of [-12, 12]) { b.put('lamppost', x, 0, -11.8); S.post(x, -11.8, 0.2); }
    b.cyl(P(0x2e4a3a, 0.6, 0.3), 0.28, 0.85, 10, 0, -9.2, { n: 12 }); S.post(10, -9.2, 0.3);
    // coin telescope
    b.cyl(P(0x3a5a7a, 0.5, 0.4), 0.08, 1.2, 2, 0, -12.2, { n: 8 }); b.box(P(0x3a5a7a, 0.5, 0.4), 0.35, 0.25, 0.5, 2, 1.2, -12.2);
    for (let x = -40; x <= 40; x += 3) b.box('wood', 0.16, 0.06, 0.16, x, 1.08, -12.8);
    // amusements on the pier
    const f = S.far;
    for (let i = 0; i < 9; i++) { const z = -90 - i * 26; if (Math.abs(z + 260) < 20) continue; const s = i % 2 ? 1 : -1, c = [0xc8b8a0, 0x8aa0b0, 0xc09080][i % 3]; f.box(P(c, 0.7), 6, 4, 12, 60 + s * 3.5, -17, z); f.roof(P([0x8a3a30, 0x3a5a7a][i % 2], 0.7), 6, 2, 12, 60 + s * 3.5, -13, z); }
    for (let i = 0; i < 24; i++) { const t = i / 23, t2 = (i + 1) / 23, y = u => -8 + Math.sin(u * 9) * 5 * (1 - u * 0.5); f.rod(P(0xd8d0c0, 0.6), [62, y(t), -290 - t * 45], [62, y(t2), -290 - t2 * 45], 0.4, { n: 4 }); if (i % 2) f.rod(P(0xd8d0c0, 0.6), [62, -17, -290 - t * 45], [62, y(t), -290 - t * 45], 0.25, { n: 4 }); }
    f.cyl(P(0xc8a040, 0.6), 1.2, 30, 58, -17, -200, { n: 8 }); f.cyl(P(0xa03030, 0.6), 3, 2, 58, 0, -200, { n: 10 });
    for (let i = 0; i < 6; i++) f.put('workboat', r.range(-400, 300), -24, r.range(-700, -300), r() * 6, 1.2);
    shore(S, -700, -900, 500, 80); shore(S, 700, -500, 300, 60);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = s * (45 + i * 22), z = 10 + r() * 20; f.box('plaster', 12, 6, 10, x, S.height(x, z) - 1, z, { k: 0.8 }); f.roof('roof', 12, 3, 10, x, S.height(x, z) + 5, z); }
  },

  beach(S, r) {
    const b = S.b, R = S.arena ? 26 : 16, cold = S.v.cold, line = x => -R * 0.6 - Math.sin(x * 0.05) * 4;
    const side = (m = 2) => { const s = r() < 0.5 ? -1 : 1, x = s * r.range(R + m, R + 45); return [x, line(x) + r.range(3, 30)]; };
    for (let i = 0; i < 12; i++) { const [x, z] = side(); driftwood(b, r, x, S.height(x, z), z, r.range(2.5, 6), r.range(0.12, 0.3), cold ? 0x7a746a : 0x9a8a70); }
    for (let i = 0; i < 6; i++) { const [x, z] = side(4); b.put('rock', x, S.height(x, z) - 0.4, z - 6, r() * 6, r.range(1.5, 4)); }
    if (cold) {
      plant(S, r, 'grass', 300, () => side(0), { ok: (x, z, y) => y > 0.6, tint: 0xc0b080, sy: [1.5, 2.5] });
      plant(S, r, 'grass', 200, () => [r.range(-R, R), r.range(R, R + 20)], { tint: 0xc0b080, sy: [1.5, 2.5] });
      for (const [x, z, s] of [[-30, -45, 9], [-42, -60, 14], [-22, -70, 6], [35, -55, 11], [48, -75, 16], [20, -90, 7], [-14, -12, 2], [13, -13, 2.5], [15, -10, 1.5]]) b.put('rock', x, -s * 0.25, z, x, [s, s * 1.5, s]);
      for (let x = -40; x < 40; x += 3) { const z = R + 14 + Math.sin(x * 0.2) * 2; b.box(TIMBER, 0.1, 1.2, 0.1, x, S.height(x, z) - 0.1, z); }
    } else {
      plant(S, r, 'palm', 26, () => side(1), { ok: (x, z, y) => y > 0.4, shadow: true, s0: 0.9, s1: 1.4 });
      if (!S.arena) { // palms and rocks framing the cove
        const l = [[-11, 9], [-13, 1], [12, 11], [13.5, 3], [-9, 15], [10, 16], [-15, -3]].filter(([x, z]) => S.free(x, z, 2)).map(([x, z]) => ({ x, z, y: S.height(x, z) - 0.1, s: r.range(1, 1.4), ry: r() * 6 }));
        for (const t of l) S.post(t.x, t.z, 0.3); S.add(grove('palm', l));
        for (const [x, z, s] of [[-12, -6, 1.6], [-13.5, -4.5, 1], [12, -5, 1.8], [10.5, -6.5, 0.9], [-3, -16, 1.5], [14, -14, 2.5]]) { b.put('rock', x, S.height(x, z) - 0.3 * s, z, x, s); if (z > -9) S.post(x, z, 0.7 * s); }
        driftwood(b, r, 5, S.height(5, 0), 0, 3.5, 0.16, 0x9a8a70);
      }
      plant(S, r, 'bush', 60, () => { const [x, z] = side(0); return [x, z + 12]; }, { ok: (x, z, y) => y > 0.9, s0: 1, s1: 2 });
      plant(S, r, 'grass', 160, () => side(0), { ok: (x, z, y) => y > 0.7 });
      shore(S, -450, -800, 350, 110); shore(S, 500, -900, 300, 70);
      if (S.era === 40) { // landing stores left on the sand
        const x = R + 5, z = 6, y = S.height(x, z);
        for (let i = 0; i < 8; i++) b.put('mcrate', x + (i % 3) * 1.1, y + Math.floor(i / 3) * 0.39, z, r.range(-0.1, 0.1), 1.3);
        for (let i = 0; i < 4; i++) b.put('jerrycan', x - 1.2, y, z + i * 0.3, 0.2);
        b.put('sandbags', -R - 4, S.height(-R - 4, 2), 2, 0.8); b.put('wire', -R - 6, S.height(-R - 6, -3), -3, 0.3); b.put('wire', R + 8, S.height(R + 8, -2), -2, -0.3);
        b.put('tent', -R - 10, S.height(-R - 10, 14), 14, 0.6);
      }
      if (S.v.kind === 'citadel') { // Tom's compound on the headland
        const x = -55, z = -75, y = 0, C = ['concrete', { desat: 0.8, alb: 0.16 }];
        b.box(C, 30, 14, 30, x - 10, -6, z); b.box(C, 18, 7, 14, x - 10, y + 8, z); b.box(GLASS(), 18.2, 1.2, 10, x - 10, y + 12, z); b.box(C, 10, 5, 8, x - 12, y + 15, z - 2);
        b.put('antenna', x - 12, y + 20, z - 2, 0, 1.5); b.put('tower', x + 2, y + 8, z + 10, 0, 1.2);
        for (let i = 0; i < 7; i++) { b.put('rock', x + 6, -2, z - 16 + i * 5.5, i, r.range(5, 8)); b.put('rock', x - 26 + i * 5.5, -2, z + 16, i, r.range(5, 8)); }
      }
    }
  },

  lake(S, r) {
    const b = S.b, edge = (a, d) => [Math.cos(a) * d, -70 + Math.sin(a) * d / 1.1];
    plant(S, r, 'grass', 500, () => edge(r.range(0, 6.28), r.range(60, 70)), { ok: (x, z, y) => y > -0.4 && y < 0.9 && !(Math.abs(x) < 6 && z > -20), sy: [2, 3.4], s0: 0.8, s1: 1.3, tint: 0xb0b080 });
    plant(S, r, 'grass', 260, () => [r.range(-16, 16), r.range(-8, 14)], { ok: (x, z, y) => y > 0.5 && Math.abs(x) > 3, s0: 0.6, s1: 1.1 });
    plant(S, r, 'fern', 60, () => [r.range(-20, 20), r.range(-6, 16)], { ok: (x, z, y) => y > 0.9 && Math.abs(x) > 7 });
    plant(S, r, 'jungle', 60, () => edge(r.range(PI * 0.9, PI * 2.1), r.range(72, 110)), { shadow: false, s0: 1.2, s1: 2 });
    plant(S, r, 'under', 50, () => edge(r.range(PI * 0.8, PI * 2.2), r.range(70, 85)), { s0: 1.2, s1: 2 });
    for (let i = 0; i < 14; i++) { const [x, z] = edge(r.range(0.2, 2.9), r.range(63, 70)); if (Math.abs(x) < 15) continue; b.put('rock', x, S.height(x, z) - 0.3, z, r() * 6, r.range(0.8, 2.5)); }
    for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, x = s * r.range(16, 26), z = r.range(-12, -4); driftwood(b, r, x, S.height(x, z), z, r.range(3, 6), 0.2, 0x5a4a3a); }
    // a landing stage
    for (let i = 0; i < 16; i++) b.box(TIMBER, 1.8, 0.06, 0.36, 17, 0.7, -9 - i * 0.42, { k: r.range(0.7, 1), ry: r.range(-0.03, 0.03) });
    for (let z = -9; z > -16; z -= 2) for (const s of [-1, 1]) b.cyl(TIMBER, 0.1, 4, 17 + s * 0.9, -2.8, z, { n: 6 });
  },

  road(S, r) {
    const k = S.v.kind || 'tropic', b = S.b; if (k === 'airfield') return;
    const poles = (x, z0, z1, step) => {
      let prev = null;
      for (let z = z0; z < z1; z += step) {
        const y = S.height(x, z); if (k !== 'highway') { b.cyl('pine', 0.14, 9, x, y - 0.3, z, { n: 6, r2: 0.1 }); b.box('pine', 2.2, 0.14, 0.14, x, y + 8.1, z); }
        const top = k === 'highway' ? 8.6 : y + 8.3;
        for (const t of [-0.9, 0.9]) { b.cyl(P(0xc8c8c0, 0.3), 0.05, 0.15, x + t, top - 0.05, z, { n: 6 }); if (prev) cable(b, [x + t, prev[0], prev[1]], [x + t, top + 0.1, z], 0.7, 0.015, WIRE(), 5); }
        prev = [top + 0.1, z];
      }
    };
    if (k === 'highway') {
      poles(-10, -200, 100, 40);
      for (let z = -120; z < 60; z += 4) { b.box(TIMBER, 0.15, 0.8, 0.15, -5.6, 0, z); }
      b.box(P(0x9a9ea0, 0.45, 0.7), 0.06, 0.3, 180, -5.5, 0.45, -30);
      for (const s of [-1, 1]) b.box(P(0xc8c8c0, 0.8), 0.12, 0.012, 400, s * 4.1, 0.04, -50, { bevel: 0 });
      b.box(P(0x1e5a3a, 0.5), 3, 1.6, 0.06, 9, 2, -40); for (const t of [-1, 1]) b.box(IRON(), 0.1, 2, 0.1, 9 + t, 0, -40.05);
      for (let i = 0; i < 3; i++) b.box(P(0xd8d8d0, 0.6), 2.2 - i * 0.5, 0.14, 0.02, 9, 3.1 - i * 0.4, -39.96);
      plant(S, r, 'grass', 300, () => [(r() < 0.5 ? -1 : 1) * r.range(6, 25), r.range(-50, 30)], { tint: 0xd8c080, s0: 1, s1: 1.8 });
    } else if (k !== 'palouse') poles(-7.5, -160, 60, 30);
    if (k === 'quake') {
      for (const s of [-1, 1]) b.box(P(0xc8c8c0, 0.8), 0.12, 0.012, 400, s * 4.1, 0.04, -50, { bevel: 0 });
      for (let i = 0; i < 8; i++) { const x = r.range(15, 24), z = r.range(-30, 20); b.put('rubblepile', x, S.height(x, z), z, r() * 6, r.range(0.8, 1.6)); }
      for (let i = 0; i < 5; i++) { const z = -24 - i * 3; b.cyl(P(0xd85a18, 0.6), 0.16, 0.7, 3.5, 0.04, z, { r2: 0.03, n: 10 }); }
      b.box(P(0xd8d0c0, 0.6), 3, 0.25, 0.05, 2, 0.9, -40); for (const t of [-1.2, 1.2]) b.box(IRON(), 0.06, 1.1, 0.06, 2 + t, 0, -40);
      for (let i = 0; i < 5; i++) b.box(P(0xd85a18, 0.6), 0.25, 0.25, 0.06, 0.8 + i * 0.6, 0.9, -40);
    }
    if (k === 'tropic') {
      for (let z = -60; z < 40; z += 2.5) for (const s of [-1, 1]) { if (Math.abs(z + 10) < 5 && s < 0 || Math.abs(z - 4) < 5 && s > 0) continue; const x = s * 15.5; b.cyl('bamboo', 0.06, 1.3, x, S.height(x, z) - 0.1, z, { n: 5 }); for (const y of [0.5, 1]) b.rod('bamboo', [x, S.height(x, z) + y, z], [x, S.height(x, z + 2.5) + y, z + 2.5], 0.03, { n: 4 }); }
      plant(S, r, 'grass', 300, () => [(r() < 0.5 ? -1 : 1) * r.range(5, 20), r.range(-50, 30)]);
      plant(S, r, 'banana', 20, () => [(r() < 0.5 ? -1 : 1) * r.range(18, 30), r.range(-60, 30)], { shadow: true });
    }
    if (k === 'palouse') {
      poles(-24, -160, 60, 35);
      // porch, fence, barn and silo
      b.box(TIMBER, 10, 0.4, 2.5, 0, 0, -18.8); b.box('slate', 10.4, 0.15, 3, 0, 3.2, -18.7, { rx: 0.12 });
      for (const x of [-4.8, -1.6, 1.6, 4.8]) b.box(P(0xd8d4c8, 0.7), 0.18, 3, 0.18, x, 0.3, -17.7);
      for (const s of [-1, 1]) { b.box(P(0xd8d4c8, 0.7), 3.2, 0.08, 0.08, s * 3.2, 1.2, -17.7); for (let i = 0; i < 12; i++) b.box(P(0xd8d4c8, 0.7), 0.05, 0.8, 0.05, s * (1.75 + i * 0.26), 0.4, -17.7); }
      for (let x = -60; x <= 60; x += 3) { if (Math.abs(x) < 22) continue; const z = -17, y = S.height(x, z); b.box(TIMBER, 0.12, 1.3, 0.12, x, y - 0.1, z); for (const h of [0.5, 1]) b.rod(TIMBER, [x, y + h, z], [x + 3, S.height(x + 3, z) + h, z], 0.04, { n: 4 }); }
      const bx = -45, bz = -60, by = S.height(bx, bz), red = ['planks', { color: 0xa04a38, desat: 0.8, alb: 0.15 }];
      b.box(red, 12, 9, 18, bx, by - 3, bz); b.roof('iron', 12, 5, 18, bx, by + 6, bz, { gable: red, detail: 1 }); b.box(P(0xd8d4c8, 0.7), 4, 4, 0.1, bx, by, bz + 9.02);
      b.cyl('concrete', 3, 18, bx + 11, by - 3, bz, { n: 16 }); b.add(new THREE.SphereGeometry(3, 16, 8, 0, PI * 2, 0, H).translate(bx + 11, by + 15, bz), 'iron');
      b.put('car90', 24, S.height(24, 4), 4, 0.3, 1, { tint: 0xc08060 }); b.put('car90', 25, S.height(25, -4), -4, -0.2, 1, { tint: 0x80a080 }); b.put('truck', -26, S.height(-26, 0), 0, 0.1, 1, { tint: 0xb0b0b0 });
      plant(S, r, 'grass', 400, () => [r.range(-60, 60), r.range(-60, 40)], { ok: (x, z) => (Math.abs(x) > 21 || Math.abs(z) > 16) && Math.abs(x) > 5 && !(Math.abs(x) < 10 && z < -16 && z > -32), tint: 0xd8c080, s0: 1.2, s1: 2 });
    }
  },

  jail(S, r) {
    const b = S.b, k = S.v.kind, dado = ['concrete', { color: 0x7a8a78, desat: 1, alb: 0.1, seam: 0 }], steel = P(0x5a6260, 0.5, 0.5), dark = P(0x2a2c2c, 0.5, 0.7);
    const band = (w, d, h = 1.2) => { // painted lower walls
      for (const [x, z, ry, len] of [[0, -d / 2, 0, w], [0, d / 2, PI, w], [-w / 2, 0, H, d], [w / 2, 0, -H, d]]) b.at(x, 0, z, ry, () => { b.box(dado, len, h, 0.02, 0, 0, 0.01, { bevel: 0 }); b.box(dark, len, 0.05, 0.03, 0, h, 0.015, { bevel: 0 }); b.box(dark, len, 0.12, 0.04, 0, 0, 0.02, { bevel: 0 }); });
    };
    const clock = (x, y, z, ry) => b.at(x, y, z, ry, () => { b.add(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 20).rotateX(H).translate(0, 0, 0.03), dark); b.add(new THREE.CircleGeometry(0.19, 20).translate(0, 0, 0.065), P(0xd8d8d0, 0.6)); b.box(dark, 0.015, 0.15, 0.01, 0, 0, 0.07); b.box(dark, 0.015, 0.1, 0.01, 0, 0, 0.07, { rz: -1.8 }); });
    const ventG = (x, y, z, ry) => b.at(x, y, z, ry, () => { b.box(steel, 0.7, 0.4, 0.04, 0, 0, 0.02); for (let i = 0; i < 6; i++) b.box(dark, 0.6, 0.025, 0.05, 0, 0.05 + i * 0.055, 0.03); });
    const conduit = (a, c) => b.rod(steel, a, c, 0.025, { n: 6 });
    if (k === 'room' || k === 'visit') {
      band(10, 9);
      b.box(steel, 1.4, 0.1, 0.16, 3.5, 2.3, 4.43); for (const s of [-1, 1]) b.box(steel, 0.1, 2.3, 0.16, 3.5 + s * 0.65, 0, 4.43); b.box(GLASS(), 0.3, 0.5, 0.04, 3.5, 1.4, 4.39); b.box(dark, 0.15, 0.05, 0.1, 3.05, 1.05, 4.36);
      conduit([-4.95, 2.95, -4.4], [-4.95, 2.95, 4.4]); conduit([4.95, 2.95, -4.4], [4.95, 2.95, 4.4]); conduit([-4.95, 2.95, 1], [-4.95, 1.5, 1]); b.box(steel, 0.08, 0.2, 0.15, -4.95, 1.35, 1);
      conduit([2.6, 3.2, 4.45], [2.6, 1.4, 4.45]); b.box(steel, 0.12, 0.16, 0.06, 2.6, 1.3, 4.46);
      ventG(4.99, 2.3, 2, -H); ventG(-4.99, 2.3, -1, H); clock(-4.99, 2.3, 2.5, H);
      b.box(P(0xc8c8c0, 0.5), 0.2, 0.2, 0.4, 4.6, 2.85, 4.1, { ry: 0.7, rx: 0.4 }); // camera
      for (let x = -4; x <= 4; x += 1) b.box(steel, 0.03, 0.02, 9, x, 3.18, 0, { bevel: 0 }); for (let z = -4; z <= 4; z += 1) b.box(steel, 10, 0.02, 0.03, 0, 3.18, z, { bevel: 0 });
      if (k === 'visit') {
        b.box(steel, 10, 0.05, 0.9, 0, 0.9, -2); b.box(steel, 10, 0.1, 0.12, 0, 2.1, -2.2); b.box(['plaster', { color: 0xb8c0b0, desat: 1, alb: 0.3, grime: 0.03 }], 10, 1.05, 0.15, 0, 2.15, -2.25);
        for (let x = -4; x <= 4; x += 2) { b.box(steel, 0.1, 1.2, 0.1, x, 0.9, -2.2); b.box(dark, 0.08, 0.25, 0.08, x + 0.12, 1.25, -1.95); b.box(dark, 0.06, 0.12, 0.14, x + 0.07, 1.32, -1.95); cable(b, [x + 0.12, 1.25, -1.95], [x + 0.06, 1.0, -2.1], 0.25, 0.012, WIRE(), 5); b.box(dark, 0.5, 0.03, 0.1, x + 1, 0.95, -2.15); }
        b.put('bench', -4.7, 2, H); S.solid(-4.7, 2, 0.5, 1.2, 0, true);
      } else {
        for (const [w, h, x, y] of [[4.2, 0.1, 0, 0.92], [4.2, 0.1, 0, 2.38], [0.1, 1.5, -2.05, 0.95], [0.1, 1.5, 2.05, 0.95]]) b.box(steel, w, h, 0.1, x, y, -4.45);
        b.add(new THREE.TorusGeometry(0.06, 0.012, 5, 10, PI).translate(0.3, 0.99, -0.3), steel);
        b.put('filecab', 4.5, -4, 0); b.put('filecab', 3.95, -4, 0); S.solid(4.2, -4, 1.1, 0.7);
        b.box(P(0x8a6a48, 0.95), 0.05, 0.9, 1.3, 4.97, 1.4, -1, { cls: 0 }); for (let i = 0; i < 6; i++) b.box(P(0xc8c4b8, 0.95), 0.06, 0.28, 0.21, 4.96, 1.5 + (i % 2) * 0.4, -1.4 + (i >> 1) * 0.4, { cls: 0 });
        b.box(steel, 0.1, 0.3, 0.2, -4.95, 1.3, -2.5); b.box(dark, 0.06, 0.22, 0.06, -4.88, 1.34, -2.5);
      }
      return;
    }
    band(12, 20, 1.5);
    for (const y of [4.5, 4.7]) b.rod(y > 4.6 ? steel : P(0x7a3a2a, 0.6, 0.3), [-5.8, y, -10], [-5.8, y, 10], 0.06, { n: 8 });
    b.rod(steel, [-5.8, 4.5, -9.8], [2.4, 4.5, -9.8], 0.06, { n: 8 }); b.rod(steel, [-5.85, 0, -9.8], [-5.85, 4.5, -9.8], 0.06, { n: 8 });
    for (let z = -8; z <= 8; z += 4) b.box(['concrete', { color: 0xd8d4cc, desat: 1, alb: 0.2 }], 8.4, 0.35, 0.4, -1.8, 4.65, z + 2);
    for (let i = 0; i < 5; i++) {
      const z = -8 + i * 4;
      b.box(dark, 0.12, 3, 0.12, 2.5, 0, z - 2); b.box(dark, 0.1, 0.2, 0.25, 2.5, 1.1, z + 0.7); b.box(steel, 0.04, 0.2, 0.3, 2.45, 3.05, z);
      b.box(steel, 0.4, 0.15, 0.5, 5.8, 0.85, z + 1.4); b.cyl(steel, 0.2, 0.42, 5.6, 0, z + 1.5, { n: 10 }); b.rod(steel, [5.9, 0, z + 1.8], [5.9, 3, z + 1.8], 0.03);
      railing(b, dark, [2.45, 3.3, z - 2], [2.45, 3.3, z + 2], 0.9, 1);
    }
    // gate at the end of the block
    b.box(P(0x080808, 1), 2, 2.6, 0.05, -1.8, 0, -9.97, { cls: 0 });
    for (let i = 0; i <= 10; i++) b.box(dark, 0.04, 2.6, 0.04, -2.8 + i * 0.2, 0, -9.9);
    for (const y of [0.1, 1.2, 2.55]) b.box(dark, 2.1, 0.08, 0.08, -1.8, y, -9.9);
    b.box(['concrete', { color: 0xd8d4cc, desat: 1, alb: 0.2 }], 2.6, 0.3, 0.2, -1.8, 2.65, -9.9);
    b.box(plain(0xff5030, 0.5, 0, 2), 0.5, 0.18, 0.08, -1.8, 3.1, -9.95);
    b.box(dark, 0.3, 0.02, 18, 1.8, 0, 0, { bevel: 0 });
    for (let i = 0; i < 4; i++) b.box(P(0x8a8478, 0.95), 0.02, 0.3, 0.22, -5.98, 1.7 + r() * 0.5, 1 + i * 0.5 + r() * 0.2, { cls: 0, rx: r.range(-0.1, 0.1) });
  },
};

export function trim(S) {
  const f = TRIM[S.name]; if (!f || !S.ornate) return;
  f(S, rng(hash(`trim${S.seed}${S.name}`)));
}
