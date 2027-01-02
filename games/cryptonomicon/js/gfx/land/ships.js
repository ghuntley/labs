// The vessels the player walks on: a warship's foredeck, a freighter, a dive boat, a yacht,
// an outrigger and a raft. Bow toward -z, deck at y=0.
import * as THREE from '../three.js';
import { plain } from '../build.js';
import { rng, hash, smooth, clamp } from '../../../core/util.js';
import { Yard, mat, raw, rounded, glass, iron, chrome, brass } from './yard.js';
import { fronts } from './windows.js';
import { budget } from './budget.js';

const PI = Math.PI, H = PI / 2;
const yard = S => new Yard(S.b, budget().orn);
const dice = (S, k) => rng(hash(`${k}${S.seed}`));

// Lofted hull. half(z) half beam at the deck, top(z) sheer, keel(z). Sides run from z0 (bow) to z1 (stern).
function hull(Y, m, { z0, z1, half, top, keel, vee = () => 0.3, n = 40, rows = 8, k = 1, deck, inset = 0, deckY = top, transom = true, flare = 0.15 }) {
  const sec = (z, s) => { // s 0 keel .. 1 sheer
    const w = half(z), kb = keel(z), t = top(z), v = vee(z), a = s * H;
    const x = ((1 - v) * Math.sin(a) ** 0.5 + v * s ** 0.85) * (1 - flare * (1 - s) ** 1.5);
    const y = (1 - v) * ((1 - Math.cos(a)) ** 1.5 * 0.45 + s * 0.55) + v * s;
    return [w * x, kb + (t - kb) * y];
  };
  const nv = Y.lod ? n : n >> 1, sc = Y.pen(m).P.scale;
  for (const sd of [-1, 1]) Y.grid(m, rows, nv, (u, v) => { const z = z0 + (z1 - z0) * v, [x, y] = sec(z, sd > 0 ? u : 1 - u); return [sd * x, y, z]; }, { k, uv: (u, v, p) => [p[2] / sc, -p[1] / sc] });
  if (transom) Y.grid(m, 6, rows, (u, v) => { const [x, y] = sec(z1, v); return [(u * 2 - 1) * x, y, z1]; }, { k });
  if (deck) {
    const ds = Y.pen(deck).P.scale;
    Y.grid(deck, 4, nv, (u, v) => { const z = z0 + (z1 - z0) * v; return [(1 - u * 2) * Math.max(0, half(z) - inset), deckY(z), z]; }, { uv: (u, v, p) => [p[0] / ds, p[2] / ds] });
  }
  return sec;
}
// a bulwark following the sheer
function bulwark(Y, m, inner, cap, { z0, z1, half, top, base = top, h = 0.9, th = 0.12, n = 30, sides = [-1, 1] }) {
  const nv = Y.lod ? n : n >> 1, Z = v => z0 + (z1 - z0) * v, sc = Y.pen(m).P.scale;
  for (const sd of sides) {
    Y.grid(m, 1, nv, (u, v) => { const z = Z(v), q = sd > 0 ? u : 1 - u; return [sd * half(z), base(z) + q * (top(z) + h - base(z)), z]; }, { uv: (u, v, p) => [p[2] / sc, -p[1] / sc] });
    Y.grid(inner, 1, nv, (u, v) => { const z = Z(v), q = sd > 0 ? 1 - u : u; return [sd * Math.max(0, half(z) - th), base(z) + q * (top(z) + h - base(z)), z]; }, { uv: (u, v, p) => [p[2] / sc, -p[1] / sc], ao: (u, v, p) => 0.75 + 0.25 * clamp((p[1] - base(p[2])) / h, 0, 1) });
    const pts = []; for (let i = 0; i <= nv; i++) { const z = Z(i / nv); pts.push([sd * Math.max(0, half(z) - th / 2), top(z) + h, z]); }
    Y.tube(cap, pts, th * 0.75, 6);
  }
}
function port(Y, x, y, z, ry, r = 0.2) { Y.at(x, y, z, ry, () => { Y.ring(brass(), r, 0.035, 0, 0, 0.02, { n: 14 }); Y.add(glass(), new THREE.CircleGeometry(r, 14).translate(0, 0, 0.015)); }); }
function lifering(Y, x, y, z, ry, r = 0.3, col = 0xc85a20) {
  const a = mat('gelcoat', col, 0.3), w = mat('gelcoat', 0xe0dcd0, 0.5);
  Y.at(x, y, z, ry, () => { Y.ring(a, r, r * 0.26, 0, 0, 0, { n: 20 }); if (Y.lod) for (let i = 0; i < 4; i++) Y.ring(w, r, r * 0.275, 0, 0, 0, { n: 4, arc: 0.35, rz: i * H + 0.6 }); });
}
function door(Y, m, x, y, z, ry, w = 0.9, h = 1.95) {
  Y.at(x, y, z, ry, () => {
    Y.box(m, w + 0.16, h + 0.12, 0.1, 0, 0, 0.04, { k: 0.85 }); Y.box(m, w, h, 0.08, 0, 0.06, 0.1, { k: 1.05 });
    if (Y.lod) { for (const t of [0.25, 0.5, 0.78]) Y.bit(iron(), 0.14, 0.04, 0.06, w / 2 - 0.08, h * t, 0.16); for (const t of [0.2, 0.8]) Y.bit(iron(), 0.07, 0.2, 0.08, -w / 2 - 0.02, h * t, 0.12); port(Y, 0, h * 0.75, 0.14, 0, 0.15); }
  });
}
function winch(Y, m, rope, x, z, ry, s = 1, y = 0) {
  Y.at(x, y, z, ry, () => {
    Y.box(m, 2.2, 0.2, 1.1, 0, 0, 0, { k: 0.8 });
    for (const t of [-0.75, 0.75]) { Y.box(m, 0.14, 0.8, 0.8, t, 0.2, 0); Y.drum(m, 0.5, 0.05, t * 0.85, 0.75, 0, 'x', 18); }
    Y.drum(rope, 0.36, 1.25, 0, 0.75, 0, 'x', 16);
    Y.drum(iron(), 0.06, 2.4, 0, 0.75, 0, 'x', 6); Y.drum(m, 0.22, 0.35, 1.05, 0.75, 0, 'x', 12); Y.box(m, 0.5, 0.5, 0.5, -1.1, 0.2, 0.1, { k: 0.9 });
  }, s);
}
function capstan(Y, m, x, z, y = 0, s = 1) {
  Y.lathe(m, [[0.75, 0], [0.75, 0.15], [0.5, 0.2], [0.4, 0.5], [0.45, 0.75], [0.6, 0.8], [0.6, 0.92], [0.3, 1.0], [0, 1.05]].map(([r, h]) => [r * s, h * s]), x, y, z, 16);
}
function locker(Y, m, x, z, w, h, d, ry = 0) {
  Y.at(x, 0, z, ry, () => {
    Y.box(m, w, h - 0.1, d, 0, 0.1, 0); Y.box(m, w + 0.12, 0.06, d + 0.12, 0, h, 0, { k: 0.9 }); Y.bit(m, w - 0.1, 0.1, d - 0.1, 0, 0, 0, 0.6);
    if (!Y.lod) return;
    const n = Math.max(1, Math.round(w / 0.8));
    for (let i = 0; i < n; i++) { const cx = (i - (n - 1) / 2) * (w / n); Y.bit(m, w / n - 0.12, h - 0.3, 0.03, cx, 0.2, d / 2 + 0.01, 0.88); Y.bit(iron(), 0.04, 0.14, 0.05, cx + w / n * 0.3, h * 0.5, d / 2 + 0.04); for (let j = 0; j < 3; j++) Y.bit(iron(), w / n * 0.4, 0.02, 0.02, cx, h - 0.25 - j * 0.06, d / 2 + 0.03); }
  });
}
// open boat
function launch(Y, m, inner, x, y, z, L = 6, W = 1.8, D = 0.8, ry = 0, cover) {
  Y.at(x, y, z, ry, () => {
    const half = t => W / 2 * Math.max(0.03, Math.sin(PI * clamp(t, 0, 1)) ** 0.6), top = t => D + 0.25 * (2 * t - 1) ** 2;
    const o = { z0: -L / 2, z1: L / 2, half: q => half(q / L + 0.5), top: q => top(q / L + 0.5), keel: q => 0.3 * (2 * (q / L + 0.5) - 1) ** 4, n: 14, rows: 5, transom: false, vee: () => 0.4 };
    hull(Y, m, o);
    if (cover) Y.grid(cover, 6, 12, (u, v) => { const q = -L / 2 + L * v; return [(1 - u * 2) * o.half(q), o.top(q) + Math.sin(u * PI) * 0.3 * Math.sin(v * PI), q]; }, { relief: 0, uv: (u, v, p) => [p[0] / 2, p[2] / 2] });
    else { Y.grid(inner, 2, 12, (u, v) => { const q = -L / 2 + L * v; return [(1 - u * 2) * o.half(q) * 0.9, o.top(q) - 0.3, q]; }); for (let i = -2; i <= 2; i++) Y.bit(inner, o.half(i) * 1.9, 0.05, 0.25, 0, o.top(i) - 0.15, i); }
  });
}
function tub(Y, m, x, y, z, ry, r = 1.8) {
  Y.at(x, y, z, ry, () => {
    Y.lathe(m, [[r, 0], [r, 1.1], [r + 0.04, 1.1], [r + 0.04, 1.16], [r - 0.08, 1.16], [r - 0.08, 0.05]], 0, 0, 0, 24);
    Y.cyl(m, r - 0.08, 0.08, 0, 0, 0, 20, r - 0.08, 0.7);
    Y.lathe(m, [[0.45, 0], [0.3, 0.3], [0.25, 1.0], [0.35, 1.1], [0, 1.1]], 0, 0.05, 0, 12, 0.85);
    Y.box(m, 0.9, 0.5, 1.3, 0, 1.15, 0, { k: 0.85 }); Y.box(m, 1.9, 1.1, 0.06, 0, 0.95, 0.7, { rx: -0.25 });
    for (const s of [-0.25, 0.25]) { Y.rod(iron(), [s, 1.45, 0.3], [s, 2.6, 2.8], 0.07, 8, 0.045); Y.rod(iron(), [s, 1.5, 0.4], [s, 1.85, 1.15], 0.1, 8); Y.bit(m, 0.3, 0.4, 0.4, s * 2.6, 1.1, -0.2, 0.8); }
  });
}
function flags(Y, r, a, c, n) {
  const cols = [0xa02a24, 0xd8d0c0, 0x2a3a6a, 0xc8a030].map(q => mat('canvas', q, 0.25));
  Y.cable(iron(), a, c, 0.8, 0.015);
  for (let i = 1; i < n; i++) {
    const t = i / n, x = a[0] + (c[0] - a[0]) * t, y = a[1] + (c[1] - a[1]) * t - 0.8 * 4 * t * (1 - t), z = a[2] + (c[2] - a[2]) * t, m = cols[r.int(0, 3)], w = r() * 6;
    Y.grid(m, 3, 3, (u, v) => [x + Math.sin(u * 4 + w) * 0.06 * u + u * 0.1, y - v * 0.5, z + u * 0.65], { two: true, relief: 0, uv: (u, v) => [u * 0.3, v * 0.3] });
  }
}

// ---------------------------------------------------------------- big ships
export function shipDeck(S, k) {
  const Y = yard(S), r = dice(S, 'deck'), cargo = k === 'cargo', lod = Y.lod;
  const plate = cargo ? mat('rustplate', 0x8a8078, 0.14, { desat: 0.3 }) : mat('hullplate', 0xa0acb8, 0.17);
  const upper = cargo ? mat('hullplate', 0xd0c8b8, 0.3, { age: 1.1 }) : plate;
  const deck = cargo ? mat('steeldeck', 0x9a8070, 0.12, { desat: 0.3 }) : mat('holystone', 0xd0c8bc, 0.17, { desat: 0.5, macro: 0.45 });
  const trimM = cargo ? mat('rustplate', 0x6a5a50, 0.1) : mat('hullplate', 0x707a84, 0.12);
  const rope = raw('rope', 0.25), canvas = mat('canvas', cargo ? 0x5a5a48 : 0x8a8a7c, 0.16), wood = mat('greywood', 0xa08868, 0.14);
  const mast = cargo ? mat('hullplate', 0xa88858, 0.2, { age: 1 }) : plate;
  const rail = cargo ? iron() : plain(0x8a9096, 0.5, 0.5);
  // hull
  const half = z => z > -30 ? (z > 44 ? 9 - (z - 44) * 0.3 : 9) : 9 * Math.max(0.01, 1 - ((-30 - z) / 38) ** 1.7) ** 0.9;
  const rise = z => z < -30 ? 1.6 * ((-30 - z) / 38) ** 2 : 0;
  const o = { z0: -68, z1: 52, half, top: rise, keel: z => -9 + (z < -55 ? (-55 - z) * 0.5 : 0), vee: z => 0.1 + 0.6 * smooth((-30 - z) / 30), n: 60, rows: 8, deck, flare: 0.1 };
  hull(Y, plate, o); Y.box(deck, 17, 0.2, 60, 0, -0.21, 0);
  for (const s of [-1, 1]) {
    const edge = []; for (let z = 50; z >= -67; z -= 3) edge.push([s * Math.max(0, half(z) - 0.1), rise(z), z]);
    if (cargo) bulwark(Y, plate, upper, trimM, { z0: -67.5, z1: 50, half, top: rise, h: 1.0, th: 0.1, n: 50, sides: [s] });
    else { Y.rail(rail, edge, 1.1, 2.2, 0.025, [0.37, 0.72, 1.05]); Y.tube(trimM, edge.map(p => [p[0] + s * 0.05, p[1] + 0.08, p[2]]), 0.1, 4); }
    if (!cargo) Y.grid(trimM, 1, 30, (u, v) => { const z = -60 + v * 108, w = half(z); return [s * (w - (s > 0 ? u : 1 - u) * 0.6), rise(z) + 0.012, z]; }, { relief: 0 });
    if (cargo && lod) for (let z = -28; z < 40; z += 2.5) { Y.bit(upper, 0.25, 0.9, 0.08, s * 8.8, 0, z, 0.8); Y.bit(iron(), 0.04, 0.2, 0.6, s * 8.89, 0.08, z + 1.2); }
  }
  // superstructure aft, its face at z=15
  const F = fronts(S);
  if (!cargo) {
    Y.house(plate, 12, 4, 16, 0, 0, 23, 0.6, { back: 2.5, lip: 0.08, lidM: trimM });
    Y.house(plate, 9.4, 3.6, 11, 0, 4, 23.5, 0.5, { back: 3, lidM: trimM });
    Y.sweep(plate, rounded(14.5, 6, 0, 20.5, 1.5, 2.5), [[0, 7.6], [0, 7.9]], { floor: true, lidM: trimM });
    for (const s of [-1, 1]) { Y.rod(plate, [s * 4.6, 5.6, 19], [s * 6.8, 7.6, 19], 0.12); Y.rod(plate, [s * 4.6, 5.6, 22], [s * 6.8, 7.6, 22], 0.12); }
    Y.sweep(plate, rounded(14.4, 5.9, 0, 20.5, 1.5, 2.5), [[0, 7.9], [0, 9.0], [0.08, 9.0], [0.08, 7.9]], { lid: false });
    // pilot house and tower
    Y.house(plate, 7, 1.5, 7, 0, 7.9, 22.5, 0.4, { back: 2.5, lid: false });
    Y.house(glass(), 6.8, 1.1, 6.8, 0, 9.4, 22.5, 0.4, { back: 2.4, taper: -0.1, lid: false });
    Y.house(plate, 7.6, 0.5, 7.6, 0, 10.5, 22.5, 0.5, { back: 2.7, floor: true, lidM: trimM });
    for (let i = -3; i <= 3; i++) Y.bit(plate, 0.12, 1.1, 0.3, i * 0.95, 9.4, 19.05);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) Y.bit(plate, 0.3, 1.1, 0.12, s * 3.45, 9.4, 19.6 + i * 1.1);
    Y.house(plate, 5.6, 5, 6, 0, 11, 23.5, 1, { back: 2, taper: 0.4 }); Y.sweep(plate, rounded(10, 5, 0, 23, 1, 2), [[0, 13], [0, 13.3]], { floor: true }); for (const s of [-1, 1]) { tub(Y, plate, s * 3.9, 13.3, 22.5, PI + s * 0.6, 1.1); Y.rod(plate, [s * 2.6, 11, 23], [s * 4.6, 13, 23], 0.12); }
    Y.sweep(plate, rounded(7.5, 7, 0, 23.3, 1.5, 3), [[0, 16], [0, 16.3]], { floor: true });
    Y.rail(rail, rounded(7.3, 6.8, 0, 23.3, 1.5, 3, 3).concat([rounded(7.3, 6.8, 0, 23.3, 1.5, 3, 3)[0]]).map(([x, z]) => [x, 16.3, z]), 1, 2);
    Y.house(plate, 3.6, 3, 4, 0, 16.3, 23.5, 1, { back: 1.5 });
    Y.cyl(plate, 1.6, 2.2, 0, 19.3, 23, 16); Y.box(plate, 8, 0.8, 1, 0, 20.4, 23); for (const s of [-1, 1]) Y.bit(glass(), 0.1, 0.4, 0.5, s * 4.02, 20.6, 23);
    Y.box(plate, 2.4, 1.8, 2.6, 0, 21.5, 23.2); Y.box(trimM, 4, 1.8, 0.2, 0, 24, 22.6, { rx: 0.2 }); Y.rod(plate, [0, 23, 23], [0, 24.5, 22.8], 0.15);
    // tripod mast
    Y.rod(plate, [0, 11, 26.5], [0, 32, 27], 0.4, 10, 0.15); for (const s of [-1, 1]) Y.rod(plate, [s * 3.5, 7.6, 28.5], [0, 22, 26.8], 0.25, 8);
    Y.rod(plate, [-6, 26, 26.9], [6, 26, 26.9], 0.14, 6); Y.rod(plate, [-3, 29.5, 27], [3, 29.5, 27], 0.1, 6); Y.cyl(plate, 1.8, 0.3, 0, 22, 26.8, 12);
    for (const s of [-1, 1]) { Y.cable(iron(), [s * 5.8, 26, 26.9], [s * 7, 9, 22], 0.1, 0.02, 1); Y.cable(iron(), [s * 0.2, 31, 27], [s * 8.6, 0, 38], 0.1, 0.03, 1); }
    flags(Y, r, [3.5, 26, 26.9], [6.5, 9, 21], 14); flags(Y, r, [-3.5, 26, 26.9], [-6.5, 9, 21], 14);
    Y.cable(iron(), [0, 31.5, 27], [0, 6, -67], 1.2, 0.03, 8);
    for (const s of [-1, 1]) { Y.cyl(plate, 0.4, 0.8, s * 6, 7.9, 19, 10); Y.drum(plate, 0.45, 0.8, s * 6, 9.2, 19, 'z', 12); Y.add(glass(), new THREE.CircleGeometry(0.38, 12).rotateY(PI).translate(s * 6, 9.2, 18.59)); }
  } else {
    Y.house(upper, 12, 4, 16, 0, 0, 23, 0.3, { back: 0.8, lidM: deck });
    Y.house(upper, 10, 3.4, 11, 0, 4, 23.5, 0.3, { back: 0.8, lidM: deck });
    Y.sweep(upper, rounded(16, 4, 0, 19.5, 0.3, 0.3), [[0, 7.4], [0, 7.7]], { floor: true, lidM: deck });
    Y.sweep(upper, rounded(15.9, 3.9, 0, 19.5, 0.3, 0.3), [[0, 7.7], [0, 8.8], [0.08, 8.8], [0.08, 7.7]], { lid: false });
    Y.house(upper, 8, 3, 5, 0, 7.7, 21, 0.3, { back: 0.6 }); Y.house(upper, 8.8, 0.25, 6, 0, 10.7, 20.8, 0.3, { back: 0.6, floor: true });
    for (let i = -2; i <= 2; i++) Y.box(glass(), 1.1, 1, 0.06, i * 1.45, 9.1, 18.48);
    for (const s of [-1, 1]) { Y.rod(upper, [s * 5, 5, 18.5], [s * 7.8, 7.4, 18.5], 0.12); Y.box(glass(), 0.06, 1, 2.5, s * 4.02, 9.1, 20.5); }
    Y.rod(mast, [0, 10.9, 22], [0, 24, 22.5], 0.2, 8, 0.08); Y.rod(mast, [-3, 19, 22.3], [3, 19, 22.3], 0.08);
    Y.cable(iron(), [0, 23.5, 22.5], [0, 18, -26], 1.0, 0.03, 8);
  }
  // funnel
  const fun = cargo ? mat('hullplate', 0xa88858, 0.2, { age: 1 }) : plate, soot = mat('hullplate', 0x303030, 0.03);
  const oval = (rx, rz, z) => Array.from({ length: 20 }, (_, i) => [rx * Math.cos(i / 20 * PI * 2), z + rz * Math.sin(i / 20 * PI * 2)]);
  Y.house(upper, 8, 3, 9, 0, 4, 33, 0.5, { back: 1.5 });
  Y.sweep(fun, oval(2.4, 3.4, 33), [[-0.3, 7], [0, 9], [0.15, 15]], { lid: false });
  Y.sweep(soot, oval(2.4, 3.4, 33), [[0.13, 15], [0.18, 17], [0.4, 17], [0.4, 15.5]], { lid: true });
  if (cargo) Y.sweep(mat('hullplate', 0x8a2a20, 0.12), oval(2.4, 3.4, 33), [[0.06, 12.5], [0.1, 14]], { lid: false });
  Y.sweep(fun, oval(2.4, 3.4, 33), [[-0.5, 11], [-0.5, 11.25], [0.1, 11.25]], { lid: false, floor: true });
  Y.rod(trimM, [0, 7, 29.4], [0, 17.5, 29.7], 0.15, 8); if (lod) Y.ladder(rail, 2.45, 7, 33, 9, H);
  // face of the deckhouse
  for (const s of [-1, 1]) {
    door(Y, upper, s * 3.4, 0.15, 15, PI); Y.box(upper, 1.5, 0.08, 0.5, s * 3.4, 2.35, 14.8);
    for (const x of [1.2, 2.1, 4.9]) port(Y, s * x, 2.6, 15, PI);
    lifering(Y, s * 4.9, 1.4, 14.9, PI, 0.3, cargo ? 0xc85a20 : 0xb8b8b0);
    Y.tube(trimM, [[s * 0.4, 0, 14.92], [s * 0.4, 3.3, 14.92], [s * 5.6, 3.3, 14.92]], 0.05, 6); Y.tube(trimM, [[s * 0.55, 0, 14.92], [s * 0.55, 3.15, 14.92], [s * 5.6, 3.15, 14.92]], 0.03, 5);
    Y.box(upper, 0.7, 0.9, 0.3, s * 1.6, 0.9, 14.85, { k: 0.9 });
    for (let i = 0; i < 2; i++) { const x = s * (1.2 + i * 1.8); Y.at(x, 5.4, 18, PI, () => { Y.box(upper, 1.3, 1.1, 0.12, 0, -0.1, 0, { k: 0.85 }); F.pane(S.b, 1.1, 0.9, 0, 0, 0.07, { room: 'office40', level: 0.12, bars: [2, 1] }); Y.box(upper, 1.5, 0.06, 0.3, 0, 1.05, 0.12); }); }
    Y.stair(rail, s * 6.5, 0, 15.6, PI, 4, 3.6);
    Y.rail(rail, [[s * 5.95, 4, 15.1], [s * 5.95, 4, 30]], 1, 2);
    if (lod) for (let z = 20; z < 30; z += 2.2) { port(Y, s * 6.01, 2.5, z, s * H); if (z < 27) port(Y, s * (cargo ? 5.01 : 4.71), 6, z + 1, s * H); }
    S.b.put('vent', s * 4.9, 4, 16.3, PI, 1, { paint: cargo ? 0xc8b898 : 0x8a929a });
    launch(Y, cargo ? upper : plate, wood, s * 7.6, 4.4, 25, 6.4, 2, 0.9, 0, canvas);
    for (const t of [-2.3, 2.3]) { Y.tube(upper, [[s * 6, 3.6, 25 + t], [s * 6.3, 5.8, 25 + t], [s * 7, 6.6, 25 + t], [s * 7.6, 6.7, 25 + t]], 0.09, 6); Y.rod(iron(), [s * 7.6, 6.7, 25 + t], [s * 7.6, 5.3, 25 + t], 0.02, 4); }
  }
  Y.rail(rail, [[-5.95, 4, 15.1], [5.95, 4, 15.1]], 1, 2);
  S.solid(0, 22, 12, 14); S.cols[S.cols.length - 1].tall = 4;
  Y.rod(iron(), [0, rise(-67), -67], [0, rise(-67) + 4.5, -67.5], 0.06, 6, 0.03);
  for (const s of [-1, 1]) { capstan(Y, trimM, s * 2.5, -52, rise(-52)); S.b.put('bollard', s * 6.5, rise(-34), -34, H); }

  if (cargo) {
    const hatch = (z, solid) => {
      Y.box(plate, 7, 1, 9, 0, 0, z); Y.box(trimM, 7.2, 0.12, 9.2, 0, 0.75, z);
      Y.grid(canvas, 10, 12, (u, v) => { const x = (1 - u * 2) * 3.56, q = z + (v * 2 - 1) * 4.56, e = Math.min(1 - Math.abs(u * 2 - 1), 1 - Math.abs(v * 2 - 1)); return [x, (e < 0.01 ? 0.8 : 1.05 + 0.3 * (1 - Math.abs(u * 2 - 1))) + 0.03 * Math.sin(u * 30 + v * 20), q]; }, { relief: 0, uv: (u, v, p) => [p[0] / 2, p[2] / 2] });
      if (lod) { for (let i = -2; i <= 2; i++) Y.rope(rope, [[-3.6, 0.8, z + i * 1.8], [-3.3, 1.12, z + i * 1.8], [0, 1.4, z + i * 1.8], [3.3, 1.12, z + i * 1.8], [3.6, 0.8, z + i * 1.8]], 0.025);
        for (const s of [-1, 1]) for (let i = -4; i <= 4; i += 1.5) Y.bit(plate, 0.15, 0.75, 0.08, s * 3.55, 0, z + i, 0.85); }
      if (solid) { S.solid(0, z, 7, 9, 0, true); S.cols[S.cols.length - 1].tall = 1; }
    };
    hatch(-8, true); hatch(-37, false);
    Y.box(upper, 6, 2.4, 3.5, 0, 0, -26); Y.box(trimM, 6.4, 0.15, 3.9, 0, 2.4, -26); door(Y, upper, 0, 0.15, -24.25, 0);
    Y.rod(mast, [0, 2.4, -26], [0, 19, -26], 0.45, 12, 0.18); Y.box(mast, 5, 0.25, 1.6, 0, 12, -26); Y.lathe(mast, [[0.5, 0], [0.9, 0.3], [0.9, 1.3], [0.82, 1.3], [0.82, 0.4]], 0, 14.5, -26, 14);
    for (const s of [-1, 1]) {
      for (const d of [1, -1]) {
        const a = [s * 1.6, 3, -26 + d * 1.2], e = [s * 1.4, 11, -26 + d * 12];
        Y.rod(mast, a, e, 0.16, 8, 0.1); Y.cable(iron(), [0, 12.2, -26], e, 0.1, 0.025, 1); Y.cable(iron(), e, [s * 8.5, 1, -26 + d * 9], 0.3, 0.02, 3);
        Y.cable(iron(), e, [e[0], 4, e[2]], 0, 0.02, 1); Y.box(iron(), 0.25, 0.4, 0.2, e[0], 3.6, e[2]);
      }
      for (const d of [-3, 0, 3]) Y.cable(iron(), [s * 0.3, 16, -26], [s * 8.7, 1, -26 + d], 0.05, 0.03, 1);
      Y.cyl(mast, 0.35, 9, s * 5, 0, -26, 10); S.b.put('vent', s * 5, 9, -26, PI, 1.3, { paint: 0xa88858 });
      winch(Y, trimM, rope, s * 2.6, -23.4, 0, 0.9);
      Y.crate(wood, s * 6.3, 0, -29.5, 2.4, 2, 2.4, 0.1); Y.crate(wood, s * 6.2, 2, -29.5, 1.6, 1.3, 1.6, 0.5, 0.85); Y.tarp(canvas, 2.6, 1.8, 4, s * 6.6, 0, -35, s);
      for (let i = 0; i < 6; i++) S.b.put(i % 2 ? 'barrel' : 'wbarrel', s * (5.6 + (i % 2) * 0.9), rise(-40 - i * 0.5), -40 - (i >> 1) * 0.9, i, 1.1);
      Y.coil(rope, s * 7.8, 0, -23); Y.coil(rope, s * 4.5, 0, 13.5);
      // deck cargo lashed along the bulwarks beyond the walked deck
      for (let i = 0; i < 4; i++) Y.crate(wood, s * 7.4, 0, 17 + i * 3.2, 2, 1.6 + (i % 2) * 0.6, 2.6, 0, 0.8 + i * 0.07);
    }
    Y.cable(iron(), [0, 18.5, -26], [0, 2, -66], 0.6, 0.03, 5);
    Y.tarp(canvas, 3, 1.6, 2.2, -5.8, 0, -46, 3); Y.tarp(mat('canvas', 0x6a5a40, 0.14), 3, 1.4, 2.4, 5.5, 0.3, -45, 5);
  } else {
    Y.cyl(plate, 3.6, 4.2, 0, 0, -44, 28); Y.cyl(trimM, 3.75, 0.2, 0, 0, -44, 28);
    for (const s of [-1, 1]) {
      Y.box(plate, 8.5, 1.0, 0.15, s * 3.6, rise(-49.5) - 0.1, -49.5, { ry: -s * 0.5 });
      tub(Y, plate, s * 6.4, 0, -25.5, PI + s * 0.8, 1.7); tub(Y, plate, s * 6.3, rise(-37), -37, PI + s * 1.2, 1.6); tub(Y, plate, s * 7.5, 0, 21, s * 2.4, 1.3);
      // anchor chain in its trough
      Y.grid(trimM, 1, 10, (u, v) => { const z = -51 + v * 28; return [s * 2.5 + (0.5 - u) * 0.7, rise(z) + 0.02, z]; }, { relief: 0 });
      if (lod) for (let z = -23.5, i = 0; z > -51; z -= 0.36, i++) Y.add(iron(), new THREE.TorusGeometry(0.14, 0.05, 4, 8).scale(1, 1.4, 1).rotateX(H).rotateZ(i % 2 ? H : 0).translate(s * 2.5, rise(z) + 0.12, z));
      // a stowed whaleboat on chocks and a ready locker share the old footprint
      if (s > 0) { for (const d of [-0.8, 0.8]) Y.box(wood, 1.3, 0.4, 0.2, s * 5.5, 0, -4 + d); launch(Y, plate, wood, s * 5.5, 0.3, -4, 3.6, 1.5, 0.75, 0, canvas); for (const d of [-0.8, 0.8]) Y.rope(rope, [[s * 5.5 - 0.8, 0, -4 + d], [s * 5.5 - 0.78, 1.05, -4 + d], [s * 5.5, 1.38, -4 + d], [s * 5.5 + 0.78, 1.05, -4 + d], [s * 5.5 + 0.8, 0, -4 + d]], 0.02); }
      else locker(Y, plate, s * 5.5, -4, 2.4, 1.2, 1.6, -s * H);
      S.solid(s * 5.5, -4, 1.6, 2.4, 0, true); S.cols[S.cols.length - 1].tall = 1.2;
      // hose reels and fire mains along the side
      Y.tube(trimM, [[s * 8.75, 0.3, 40], [s * 8.75, 0.3, -28]], 0.06, 6);
      if (lod) for (let z = -26; z < 14; z += 8) { Y.rod(trimM, [s * 8.75, 0.3, z], [s * 8.75, 0.8, z], 0.05, 6); Y.ring(plain(0x8a2a20, 0.5, 0.3), 0.1, 0.02, s * 8.75, 0.85, z, { flat: true, n: 10 }); }
      Y.coil(rope, s * 7.9, 0, -9.5); Y.coil(rope, s * 7.9, 0, 1.5);
      for (const z of [-31, -32.1, -41]) Y.box(plate, 0.6, 0.9, 0.9, s * 8.0, rise(z), z, { k: 0.9 });
      lifering(Y, s * 8.85, 0.75, -6, -s * H, 0.3, 0xb8b8b0);
      for (const z of [-9, 1.5, 10.5]) { if (!S.ornate || !S.free(s * 7.4, z, 0.8)) continue; locker(Y, plate, s * 7.6, z, 1.6, 1.0, 0.8, -s * H); S.solid(s * 7.6, z, 0.8, 1.6, 0, true); }
      for (const z of [-14, 6]) { Y.house(trimM, 1.1, 0.08, 1.3, s * 3.6, 0, z, 0.2); Y.house(plate, 0.95, 0.05, 1.15, s * 3.6, 0.08, z, 0.18, { k: 0.8, lip: 0.03 }); Y.ring(iron(), 0.16, 0.02, s * 3.6, 0.16, z, { flat: true, n: 12 }); }
      if (S.ornate && !S.arena) { S.b.put('vent', s * 4.2, 0, -12.5 + s, PI, 1.2); S.post(s * 4.2, -12.5 + s, 0.45); winch(Y, plate, rope, s * 3.2, -21, 0, 0.9); S.solid(s * 3.2, -21, 2, 1.1, 0, true); }
      // rafts stowed upright against the deckhouse
      for (const z of [22, 26.5]) S.b.put('liferaft', s * 6.05, 1.6, z, 0, 0.6, { rz: -s * 1.4 });
    }
    capstan(Y, trimM, 0, -57, rise(-57), 1.1);
    // splinter bulwark around the forward turret and a raised forecastle step
    Y.sweep(plate, [[-5.5, -38], [5.5, -38], [5.2, -46], [0, -50], [-5.2, -46]], [[0, 0], [0, 0.5], [0.1, 0.5], [0.1, 0]], { lid: false, k: 0.9 });
    for (const s of [-1, 1]) { Y.cyl(plate, 0.5, 0.7, s * 4.2, 0, -27.5, 12); Y.cyl(trimM, 0.7, 0.12, s * 4.2, 0.7, -27.5, 12); }
  }
}

// ---------------------------------------------------------------- small craft
function tank(Y, m, x, y, z) {
  Y.lathe(m, [[0.09, 0], [0.1, 0.05], [0.1, 0.6], [0.08, 0.68], [0.03, 0.72]], x, y, z, 10);
  Y.cyl(iron(), 0.103, 0.1, x, y, z, 10); Y.cyl(chrome(), 0.025, 0.1, x, y + 0.72, z, 6); Y.bit(iron(), 0.05, 0.05, 0.05, x + 0.05, y + 0.76, z);
}
function fender(Y, m, rope, x, y, z, tx, ty) { Y.lathe(m, [[0, -0.4], [0.1, -0.36], [0.16, -0.25], [0.16, 0.25], [0.1, 0.36], [0, 0.4]], x, y, z, 10); Y.rope(rope, [[x, y + 0.4, z], [tx, ty, z]], 0.012); }
function bench(Y, frame, pad, x, z, len, ry, w = 0.6) {
  Y.at(x, 0, z, ry, () => { Y.box(frame, len, 0.38, w, 0, 0, 0); Y.house(pad, len - 0.04, 0.12, w - 0.02, 0, 0.38, 0, 0.08, { lip: 0.04 }); Y.box(pad, len - 0.04, 0.4, 0.12, 0, 0.5, -w / 2 + 0.06, { rx: -0.15 }); });
}

export function boatDeck(S, k) {
  const Y = yard(S), r = dice(S, 'boat'), lod = Y.lod, rope = raw('rope', 0.28);
  if (k === 'pamboat') return outrigger(S, Y, r, rope);
  const yacht = k === 'yacht', w = yacht ? 9 : 6.5, L = yacht ? 30 : 18, W = w / 2, bow = yacht ? 11 : 8;
  const white = mat('gelcoat', 0xf0eee8, yacht ? 0.55 : 0.42), hullM = mat('gelcoat', yacht ? 0x1c2a40 : 0x2a4a78, yacht ? 0.04 : 0.08), stripe = mat('gelcoat', yacht ? 0xc8a860 : 0xe0e0d8, 0.4);
  const teak = raw('teak', yacht ? 0.2 : 0.16, yacht ? {} : { desat: 0.35 }), varnish = mat('wood', 0xa86a3a, 0.12, { desat: 0.3, rough: 0.5 }), ch = chrome();
  const half = z => z < -L / 2 ? W * Math.max(0.005, 1 - ((-L / 2 - z) / bow) ** 1.8) ** 0.75 : z > L / 2 - 4 ? W - (z - L / 2 + 4) * 0.04 : W;
  const sheer = z => 0.5 * smooth((-L / 2 + 2 - z) / (bow + 2));
  const z0 = -L / 2 - bow, z1 = L / 2 + 0.1;
  const o = { z0, z1, half, top: z => sheer(z) + 0.05, keel: z => -2.6 + 1.6 * smooth((-L / 2 - z) / bow), vee: z => 0.25 + 0.5 * smooth((-L / 2 + 3 - z) / bow), n: 44, rows: 8, deck: teak, deckY: sheer };
  hull(Y, hullM, o);
  Y.box(teak, w - 0.4, 0.2, L, 0, -0.205, 0); // under the planking, so that dressing finds a floor
  for (const s of [-1, 1]) {
    const line = (dy, out = 0.01) => { const p = []; for (let i = 0; i <= 24; i++) { const z = z0 + 0.3 + (z1 - z0 - 0.3) * i / 24; p.push([s * (half(z) + out), sheer(z) + dy, z]); } return p; };
    Y.tube(stripe, line(-0.35), 0.05, 4);
    if (yacht) {
      Y.tube(varnish, line(0.06, -0.05), 0.08, 6); Y.rail(ch, line(0.05, -0.08).filter((_, i) => i % 2 === 0), 1.0, 1.8, 0.025);
      for (let z = -L / 2 + 2; z < 8; z += 2.2) port(Y, s * (half(z) + 0.0), -0.75, z, s * H, 0.16);
    } else {
      bulwark(Y, hullM, white, varnish, { z0, z1, half, top: sheer, h: 0.9, th: 0.14, n: 40, sides: [s] });
      if (lod) for (let z = -L / 2 + 1; z < L / 2; z += 1.5) { Y.bit(white, 0.1, 0.88, 0.1, s * (half(z) - 0.18), sheer(z), z, 0.9); if (z > -2 && (Math.round(z) % 3 === 0)) Y.bit(iron(), 0.03, 0.12, 0.5, s * (half(z) - 0.145), 0.03, z + 0.75); }
      for (let z = -5; z < 8; z += 4) fender(Y, mat('gelcoat', 0x2a3a60, 0.06), rope, s * (half(z) + 0.25), 0.1, z, s * half(z), 0.95);
    }
  }
  const sw = half(z1);
  if (yacht) { Y.rail(ch, [[-sw + 0.08, 0, z1 - 0.1], [sw - 0.08, 0, z1 - 0.1]], 1, 1.8); Y.box(teak, sw * 2, 0.15, 1.2, 0, -0.9, z1 + 0.6); }
  else { Y.box(white, sw * 2, 0.9, 0.14, 0, 0, z1 - 0.07); Y.box(hullM, sw * 2 + 0.02, 0.9, 0.02, 0, 0, z1 + 0.005); Y.box(varnish, sw * 2 + 0.1, 0.07, 0.26, 0, 0.9, z1 - 0.07); }
  // cabin
  const cz = -L / 2 + 4, cw = w - 1.6, aft = cz + 3, F = fronts(S), room = yacht ? 'salon' : 'office90', lv = yacht ? 0.35 : 0.16;
  const plan = (ins = 0, ext = 0) => rounded(cw - ins * 2, 6 - ins * 2 + ext, 0, cz + ext / 2, 0.25, yacht ? 2.2 : 1.2);
  Y.sweep(white, plan(), [[0, 0], [0, 1.25], [0.04, 1.3]], { lid: false });
  Y.sweep(glass(), plan(0.06), [[0, 1.3], [0.12, 2.25]], { lid: false });
  Y.sweep(white, plan(0.18), [[0, 2.25], [0, 2.6]], { lid: false });
  Y.sweep(white, plan(-0.2, yacht ? 3 : 1.8), [[0, 2.6], [0, 2.78], [0.08, 2.84]], { floor: true });
  if (lod) {
    for (const s of [-1, 1]) for (let z = aft - 0.3; z > cz - 1.6; z -= 1.15) Y.box(white, 0.16, 1.0, 0.14, s * (cw / 2 - 0.1), 1.28, z, { rz: s * 0.12 });
    for (let i = -1; i <= 1; i++) Y.box(white, 0.14, 1.0, 0.16, i * cw * 0.22, 1.28, cz - 2.9, { rx: 0.12 });
  }
  // aft bulkhead: solid, with a door and windows into the saloon
  Y.box(white, cw - 0.4, 1.35, 0.2, 0, 1.28, aft - 0.1);
  S.solid(0, cz, cw, 6); S.cols[S.cols.length - 1].tall = 2.6;
  const win = (x, ww, y = 1.35, h = 0.85) => { Y.box(yacht ? ch : varnish, ww + 0.14, h + 0.14, 0.05, x, y - 0.07, aft + 0.01); F.pane(S.b, ww, h, x, y, aft + 0.04, { room, level: lv, sill: 1.1, bars: yacht ? [1, 1] : [2, 1], curtain: yacht ? 1 : -1 }); };
  if (yacht) {
    Y.box(ch, 3.2, 2.2, 0.05, 0, 0.05, aft + 0.01); F.pane(S.b, 3.0, 2.05, 0, 0.1, aft + 0.04, { room, level: lv, sill: 0.1, bars: [3, 1] });
    win(-2.5, 1.2); win(2.5, 1.2);
  } else {
    Y.box(varnish, 0.95, 2.05, 0.06, 0.6, 0.08, aft + 0.02); F.pane(S.b, 0.6, 0.7, 0.6, 1.25, aft + 0.06, { room, level: lv, sill: 1.2 }); Y.bit(ch, 0.14, 0.04, 0.06, 0.28, 1.05, aft + 0.08);
    win(-1.0, 1.3); lifering(Y, 1.75, 1.6, aft + 0.1, 0, 0.26);
    Y.ladder(ch, -cw / 2 + 0.3, 0, aft + 0.12, 3.3);
  }
  const ext = yacht ? 3 : 1.8;
  for (const s of [-1, 1]) { Y.rod(ch, [s * (cw / 2 - 0.1), 0, aft + ext - 0.2], [s * (cw / 2 - 0.1), 2.6, aft + ext - 0.2], 0.04, 8); Y.rail(ch, [[s * (cw / 2 + 0.1), 2.84, cz - 1.5], [s * (cw / 2 + 0.1), 2.84, aft + ext - 0.1], [0, 2.84, aft + ext - 0.1]], 0.7, 1.5); }
  if (lod) for (const s of [-1, 1]) Y.cyl(plain(0xffe0b0, 0.5, 0, 0.6), 0.1, 0.03, s * 1.2, 2.57, aft + ext / 2, 8);
  winch(Y, ch, rope, 0, -L / 2 - 2, 0, 0.45, sheer(-L / 2 - 2));
  if (yacht) {
    const up = rounded(w - 3, 9, 0, cz + 1.5, 0.4, 2.6), up2 = rounded(w - 3.2, 8.8, 0, cz + 1.5, 0.4, 2.5);
    Y.sweep(white, up, [[0, 2.84], [0, 3.8]], { lid: false }); Y.sweep(glass(), up2, [[0, 3.8], [0.25, 4.9]], { lid: false }); Y.sweep(white, rounded(w - 3.7, 8.3, 0, cz + 1.5, 0.4, 2.3), [[0, 4.9], [0, 5.2]], { lid: false });
    Y.sweep(white, rounded(w - 2.6, 11, 0, cz + 2.3, 0.6, 2.8), [[0, 5.2], [0, 5.4], [0.1, 5.48]], { floor: true });
    Y.box(white, w - 3.6, 1.4, 0.3, 0, 3.8, cz + 5.86); F.pane(S.b, 3.6, 1.0, 0, 3.95, cz + 6.02, { room: 'salon', level: lv, bars: [3, 1] });
    // radar arch
    for (const s of [-1, 1]) Y.box(white, 0.3, 2.2, 1.2, s * 2.2, 5.4, cz + 3, { rx: 0.4 });
    Y.house(white, 5, 0.3, 1.4, 0, 7.3, cz + 3.9, 0.5, { floor: true });
    for (const s of [-1, 1]) { Y.cyl(white, 0.15, 0.4, s * 1.4, 7.6, cz + 3.9, 8); Y.ball(white, 0.5, s * 1.4, 8.4, cz + 3.9, [1, 1, 1], 1, 14); }
    Y.rod(white, [0, 7.6, cz + 3.9], [0, 10.5, cz + 4.3], 0.1, 8, 0.05); Y.box(white, 2.4, 0.15, 0.25, 0, 8.8, cz + 4);
    const pad = mat('canvas', 0xe8e0d0, 0.45), navy = mat('canvas', 0x2a3a5a, 0.08);
    for (const s of [-1, 1]) { bench(Y, white, pad, s * (W - 0.55), 11.5, 5, -s * H, 0.7); for (let i = 0; i < 3; i++) Y.box(navy, 0.4, 0.4, 0.12, s * (W - 0.4), 0.52, 10 + i * 1.5, { ry: H + 0.2 * i, rx: -0.2 }); }
    Y.house(white, 3, 1, 0.7, -2, 0, aft + 0.5, 0.2); Y.house(varnish, 3.1, 0.06, 0.8, -2, 1, aft + 0.5, 0.2);
    for (let i = 0; i < 3; i++) Y.lathe(ch, [[0.18, 0], [0.03, 0.05], [0.03, 0.65], [0.18, 0.68], [0.18, 0.74], [0, 0.74]], -3 + i, 0, aft + 1.3, 10);
    Y.sheet(mat('canvas', 0xf0ece0, 0.5), [-3.6, 3.0, 8.5], [3.6, 3.0, 8.5], [3.6, 2.8, 14.3], [-3.6, 2.8, 14.3], 0.25, 8);
    for (const s of [-1, 1]) for (const z of [8.5, 14.3]) Y.rod(ch, [s * 3.6, 0, z], [s * 3.6, z < 10 ? 3.0 : 2.8, z], 0.035, 6);
    launch(Y, white, teak, 0, sheer(-L / 2 - 5), -L / 2 - 5.5, 4, 1.6, 0.6);
  } else {
    // wheelhouse on the cabin roof
    Y.house(white, 3, 0.9, 3, 0, 2.84, cz - 0.8, 0.2, { back: 0.8, lid: false }); Y.house(glass(), 2.9, 0.8, 2.9, 0, 3.74, cz - 0.8, 0.2, { back: 0.8, taper: -0.08, lid: false });
    Y.house(white, 3.5, 0.2, 3.6, 0, 4.54, cz - 0.8, 0.3, { back: 1, floor: true });
    for (const s of [-1, 1]) for (const d of [-1, 1]) Y.bit(white, 0.12, 0.8, 0.12, s * (d > 0 ? 1.4 : 1.1), 3.74, cz - 0.8 + d * (d > 0 ? 1.4 : 1.25));
    Y.box(white, 1.6, 0.8, 0.1, 0, 3.74, cz + 0.66);
    Y.rod(white, [0, 4.7, cz - 0.6], [0, 8.4, cz - 0.3], 0.1, 8, 0.05); Y.rod(white, [-1.3, 7, cz - 0.4], [1.3, 7, cz - 0.4], 0.05, 6);
    Y.box(white, 0.4, 0.35, 0.4, 0, 5.6, cz - 0.8); Y.box(white, 2.2, 0.16, 0.25, 0, 6.0, cz - 0.8, { ry: 0.5 });
    Y.cyl(white, 0.12, 0.6, 1.4, 2.84, cz + 1.6, 8); Y.ball(white, 0.38, 1.4, 3.7, cz + 1.6, [1, 0.9, 1], 1, 14);
    for (const s of [-1, 1]) Y.rod(white, [s * 1.9, 2.84, cz + 3.5], [s * 2.2, 8, cz + 3.9], 0.025, 4, 0.01);
    Y.cable(ch, [0, 8, cz - 0.3], [0, 1.4, z0 + 0.5], 0.05, 0.012, 1);
    Y.drum(white, 0.38, 1.3, -1.1, 3.35, cz + 2.2, 'x', 14); for (const s of [-0.35, 0.35]) Y.drum(iron(), 0.39, 0.04, -1.1 + s, 3.35, cz + 2.2, 'x', 14); Y.box(ch, 1.1, 0.2, 0.5, -1.1, 2.84, cz + 2.2);
    // A-frame and dive gear
    const yel = mat('hullplate', 0xd0a020, 0.28, { age: 0.9 }), tk = mat('gelcoat', 0xd8c020, 0.35), tk2 = mat('gelcoat', 0xb0b4b8, 0.35);
    for (const s of [-1, 1]) { Y.rod(yel, [s * 2.8, 0, L / 2 - 1], [s * 2.6, 3.9, L / 2 + 0.2], 0.12, 10); Y.rod(yel, [s * 2.8, 0, L / 2 - 2.4], [s * 2.7, 2.2, L / 2 - 0.33], 0.06, 8); Y.box(yel, 0.4, 0.3, 0.5, s * 2.8, 0, L / 2 - 1); }
    Y.rod(yel, [-2.7, 3.9, L / 2 + 0.2], [2.7, 3.9, L / 2 + 0.2], 0.12, 10); Y.drum(iron(), 0.2, 0.12, 0, 3.65, L / 2 + 0.2, 'x', 12); Y.rod(iron(), [0, 3.6, L / 2 + 0.2], [0, 1.7, L / 2 + 0.2], 0.015, 4); Y.box(yel, 0.18, 0.3, 0.14, 0, 1.4, L / 2 + 0.2);
    for (const [s, z] of [[-1, -1.62], [1, 0.88]]) {
      for (let i = 0; i < 5; i++) tank(Y, i % 3 === 1 ? tk2 : tk, s * 2.92, 0, z - 0.5 + i * 0.25);
      Y.box(varnish, 0.06, 0.12, 1.4, s * 2.8, 0.45, z); Y.box(varnish, 0.06, 0.12, 1.4, s * 2.8, 0.15, z); for (const d of [-0.7, 0.7]) Y.box(varnish, 0.3, 0.6, 0.05, s * 2.93, 0, z + d);
    }
    if (S.ornate) { winch(Y, yel, rope, 2.3, -1.2, H, 0.7); S.post(2.3, -1.2, 0.6); S.b.put('compressor', -2.7, 0, 5.4, 0, 0.8); S.solid(-2.7, 5.4, 0.5, 1.3, 0, true); }
    Y.coil(rope, -2.5, 0, 7.6); Y.coil(rope, 2.5, 0, 7.4, 0.3);
    for (let i = 0; i < 4; i++) S.b.put('pcrate', -1.5 + (i % 2) * 0.7, (i >> 1) * 0.3, aft + 0.4, i * 0.1, 1.2);
    bench(Y, white, mat('canvas', 0x3a5a7a, 0.12), 2.75, 3.2, 1.8, -H, 0.5);
    Y.box(iron(), 1.4, 0.05, 1.4, 0, 0, 2.5); Y.box(mat('tread', 0xb0b0b0, 0.2), 1.25, 0.07, 1.25, 0, 0, 2.5);
  }
}

function outrigger(S, Y, r, rope) {
  const L = 18, W = 1.75, lod = Y.lod;
  const hullM = mat('peel', 0x6a9ab0, 0.22, { desat: 0.5 }), band = mat('peel', 0xa86a58, 0.14, { desat: 0.7 }), band2 = mat('peel', 0xc8b080, 0.24, { desat: 0.7 });
  const wood = mat('greywood', 0xa08868, 0.15), dark = mat('boards', 0x8a6a50, 0.08), bam = raw('culm', 0.3), weave = raw('weave', 0.22);
  const half = z => Math.abs(z) < 7 ? W : W * Math.max(0.02, 1 - ((Math.abs(z) - 7) / 6) ** 1.5);
  const sheer = z => 0.1 + 1.1 * smooth((Math.abs(z) - 6) / 7);
  const o = { z0: -13, z1: 13, half, top: sheer, keel: z => -2 + 1.8 * smooth((Math.abs(z) - 7) / 6), vee: () => 0.55, n: 44, rows: 6, transom: false, flare: 0.2 };
  hull(Y, hullM, o); Y.box(wood, 3, 0.2, 16, 0, -0.205, 0);
  Y.grid(wood, 4, 40, (u, v) => { const z = -12.5 + v * 25; return [(1 - u * 2) * Math.max(0, half(z) - 0.08), Math.abs(z) > 8.5 ? (Math.abs(z) - 8.5) * 0.3 : 0, z]; }, { uv: (u, v, p) => [p[0] / 2.4, p[2] / 2.4] });
  bulwark(Y, band, wood, dark, { z0: -13, z1: 13, half, top: sheer, base: z => Math.min(sheer(z) - 0.1, Math.abs(z) > 8.5 ? (Math.abs(z) - 8.5) * 0.3 : -0.02), h: 0.75, th: 0.1, n: 44 });
  for (const s of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 30; i++) { const z = -12.8 + i / 30 * 25.6; pts.push([s * (half(z) + 0.01), sheer(z) + 0.25, z]); } Y.tube(band2, pts, 0.06, 4);
    if (lod) for (let z = -8; z <= 8; z += 1.2) Y.bit(dark, 0.08, 0.85, 0.1, s * (half(z) - 0.14), 0, z);
  }
  for (const d of [-1, 1]) Y.tube(band, [[0, -0.4, d * 12.6], [0, 1.2, d * 13.05], [0, 2.2, d * 13.3], [0, 2.8, d * 13.7]], 0.12, 6, 0.05);
  // outriggers
  for (const s of [-1, 1]) {
    for (const off of [-0.16, 0.16]) Y.tube(bam, [[s * 5 + off, -0.5, -8.6], [s * 5 + off, -1.0, -7.6], [s * 5 + off, -1.2, -6], [s * 5 + off, -1.2, 6], [s * 5 + off, -1.0, 7.6], [s * 5 + off, -0.6, 8.4]], 0.15, 8);
    for (const z of [-5.5, -1.8, 1.8, 5.5]) {
      Y.tube(bam, [[s * 1.6, 0.95, z], [s * 2.6, 1.15, z], [s * 3.8, 0.9, z], [s * 4.6, 0.1, z], [s * 5, -1.1, z]], 0.08, 6, 0.06);
      for (const d of [-0.9, 0.9]) Y.rod(bam, [s * 4.2, 0.6, z], [s * 5, -1.1, z + d], 0.045, 5);
      if (lod) Y.ring(rope, 0.1, 0.03, s * 1.75, 0.95, z, { n: 8 });
    }
    for (const x of [2.6, 3.6]) Y.rod(bam, [s * x, x < 3 ? 1.22 : 1.05, -5.8], [s * x, x < 3 ? 1.22 : 1.05, 5.8], 0.05, 6);
    if (lod) for (let i = 0; i < 7; i++) Y.rod(bam, [s * (2.0 + i * 0.16), 1.12 + Math.sin(i / 6 * 2) * 0.12, -1.9], [s * (2.0 + i * 0.16), 1.12 + Math.sin(i / 6 * 2) * 0.12, 1.9], 0.06, 5);
  }
  // canopy
  for (const s of [-1, 1]) { for (const z of [-6, -3, 0]) Y.rod(bam, [s * 1.55, 0.6, z], [s * 1.6, 2.35, z], 0.055, 6); Y.rod(bam, [s * 1.6, 2.35, -6.6], [s * 1.6, 2.35, 0.6], 0.055, 6); }
  for (const z of [-6, -4.5, -3, -1.5, 0]) Y.tube(bam, Array.from({ length: 9 }, (_, i) => { const u = i / 8; return [(u - 0.5) * 3.8, 2.25 + 0.75 * Math.sin(u * PI), z]; }), 0.035, 5);
  Y.grid(weave, 12, 10, (u, v) => [(u - 0.5) * 4.0, 2.28 + 0.78 * Math.sin(u * PI) - 0.05 * Math.abs(Math.sin(v * PI * 4)), -6.7 + v * 7.4], { two: true, relief: 0, uv: (u, v) => [u * 2.8, v * 4.6] });
  S.b.put('lantern', 0, 2.55, -3);
  for (const z of [-8.6, 8.6]) Y.box(wood, half(z) * 1.9, 0.07, 0.45, 0, 0.5, z);
  Y.box(iron(), 0.4, 0.45, 0.5, 0.9, 1.0, 10); Y.rod(iron(), [0.9, 1.0, 10.1], [1.1, -1.6, 11.5], 0.05, 6);
  Y.coil(rope, 0.3, 0.45, -10, 0.28); S.b.put('jerrycan', 1.1, 0, 8.0, 0.3); S.b.put('basket2', -1.0, 0, -7.9, 0.4, 1.6); S.b.put('bucket', 1.2, 0, 7.2);
  // mast and furled sail
  Y.rod(bam, [0, 0, -7.4], [0, 8, -7.6], 0.09, 8, 0.05); Y.rod(bam, [0, 3.3, -7.4], [0.3, 3.6, -1], 0.05, 6);
  Y.tube(mat('canvas', 0xc8b898, 0.3), [[0, 3.45, -7.2], [0.1, 3.6, -5], [0.2, 3.68, -3], [0.3, 3.72, -1.2]], 0.16, 8, 0.08);
  for (const s of [-1, 1]) Y.rope(rope, [[0, 7.5, -7.6], [s * 1.7, 0.95, -5.5]], 0.015); Y.rope(rope, [[0, 7.5, -7.6], [0, 2.2, -13.2]], 0.015);
}

export function raft(S) {
  const Y = yard(S), r = dice(S, 'raft'), wood = mat('greywood', 0x9a8a78, 0.14), dark = mat('boards', 0x8a7a68, 0.08), rope = raw('rope', 0.22);
  for (let i = 0; i < 20; i++) { const x = -2.375 + i * 0.25, l = 6 + r.range(-0.3, 0.3); Y.box(wood, 0.23, 0.06, l, x, -0.06 + r.range(-0.008, 0.004), r.range(-0.15, 0.15), { k: r.range(0.75, 1.15), ry: r.range(-0.01, 0.01) }); }
  for (const z of [-2.4, 0, 2.4]) Y.box(dark, 5.3, 0.14, 0.2, 0, -0.2, z);
  for (const [x, z] of [[-2, -2.3], [2, -2.3], [-2, 2.3], [2, 2.3], [0, -2.3], [0, 2.3]]) { S.b.put(x ? 'wbarrel' : 'barrel', x, -0.45, z - 0.5, 0, 1, { rx: H }); if (Y.lod) for (const d of [-0.2, 0.2]) Y.rope(rope, [[x - 0.4, -0.3, z + d], [x - 0.3, 0.02, z + d], [x + 0.3, 0.02, z + d], [x + 0.4, -0.3, z + d]], 0.02); }
  Y.rod(dark, [2.2, 0, -2.6], [2.1, 2.6, -2.7], 0.05, 6, 0.035);
  Y.grid(mat('canvas', 0xc8c0a8, 0.35), 6, 4, (u, v) => [2.1 - u * 1.1, 2.55 - v * (0.7 - u * 0.4) - u * 0.15, -2.7 + Math.sin(u * 7) * 0.08 * u + u * 0.3], { two: true, relief: 0, uv: (u, v) => [u * 0.5, v * 0.4] });
  Y.coil(rope, -1.8, 0, 2.2, 0.25, 3); Y.crate(wood, 1.9, 0, 2.3, 0.6, 0.45, 0.5, 0.3);
}

// ---------------------------------------------------------------- quay
export function quay(S, R) {
  const Y = yard(S), stone = mat('ashlar', 0xa8a090, 0.16), wood = mat('greywood', 0x6a5a48, 0.08), rope = raw('rope', 0.22);
  Y.box(stone, 300, 4.2, 1.0, 0, -4.1, -R + 0.5); Y.box(stone, 300, 0.12, 1.3, 0, 0, -R + 0.6, { k: 1.1 });
  for (let x = -60; x <= 60; x += 4) Y.box(wood, 0.4, 3.2, 0.4, x, -3.2, -R - 0.2);
  Y.box(wood, 124, 0.35, 0.3, 0, -1.2, -R - 0.5);
  for (let x = -60; x <= 60; x += 16) Y.coil(rope, x + 1.6, 0.1, -R + 0.9);
  // mooring lines out to the ship
  for (const [x, tx] of [[-44, -70], [-12, -30], [20, 25], [36, 40]]) Y.rope(rope, Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [x + (tx - x) * t, 0.4 + t * 3.2 - 2.2 * 4 * t * (1 - t), -R + 0.8 + (-R - 28 - (tx + 30) * 0.15 + R - 0.8) * t]; }), 0.06);
  for (const z of [-R + 4, -R + 5.5]) { Y.bit(iron(), 300, 0.012, 0.34, 0, 0, z); Y.bit(iron(), 300, 0.05, 0.08, 0, 0, z); }
}
