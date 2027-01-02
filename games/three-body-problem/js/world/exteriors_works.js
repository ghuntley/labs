// Engineered things outdoors: the deck of Judgment Day, the works along the canal, and country fittings.
import * as THREE from '../gfx/three.js';
import { model } from './exteriors_arch.js';
import { windowIn, gableRoof } from './exteriors_civic.js';
import { floorMark, wallMark } from '../gfx/marks.js';
import * as X from './exteriors_kit.js';
import { rng, lerp, smooth } from '../util.js';

const PI = Math.PI, E = PI / 2;
const put = (S, n, x, z, ry = 0, o = {}) => S.prop(n, x, z, ry, o.c, { solid: false, ...o });

// Half breadth of the hull at z; the bow points to -z.
export const beam = z => (z > -55 ? (z > 70 ? lerp(15, 12, smooth(70, 80, z)) : 15) : 15 * Math.sqrt(Math.max(0, 1 - ((-55 - z) / 47) ** 2.2)));

// The foredeck, hull and accommodation of a converted tanker.
export function tanker(S) {
  const k = S.k;
  for (const s of [-1, 1]) { put(S, 'container', s * 8, 28, E, { c: s > 0 ? 0x7a4a30 : 0x3a5a6a }); put(S, 'barrel', s * 9.4, 22); put(S, 'barrel', s * 9.6, 22.8, 0, { c: 0x7a2a20 }); put(S, 'crate', s * 6, -40, 0.3); }
  put(S, 'generator', 9, -38, 0.2); put(S, 'fieldkit', -5.4, -29, E); put(S, 'crate', 6, -29.5, -E, { s: 0.8 }); put(S, 'gastanks', -8.5, -44, 0.4); put(S, 'inflightcase', -4.6, -31.6, 0.2);
  if (S.dry) return;
  model(k, 0, 0, 0, 0, m => {
    const R = rng(6), lo = m.lo;
    const hull = m.c('painted', 0x30353c), boot = m.c('painted', 0x6e2a20), deck = m.c('painted', 0x6c4c44), white = m.c('painted', 0xc8c6bc), grey = m.c('painted', 0x6a706c), green = m.c('painted', 0x4e6458), yellow = m.c('matte', 0xa88a3a), dark = m.c('matte', 0x1a1a1a), red = m.c('painted', 0x7c3a30);
    const Z = []; for (let z = -101; z <= 80; z += z < -55 ? 2 : 5) Z.push(z); if (Z[Z.length - 1] < 80) Z.push(80);
    const sheer = z => smooth(-60, -100, z) * 2.5;
    // hull plating in strakes, flaring out toward the bow
    for (const s of [1, -1]) {
      const P = (u, v) => { const z = lerp(-102, 80, s > 0 ? 1 - u : u), top = sheer(z), y = lerp(-16, top, v), fl = smooth(-55, -95, z) * (1 - v) * 0.5; return [s * beam(z) * (1 - fl) * (v < 0.15 ? 0.9 + v / 1.5 : 1), y, z]; };
      const n = lo ? 40 : 90;
      boot.grid(n, 2, (u, v) => P(u, v * 0.36), { uvf: (u, v, p) => [p[2], -p[1]] });
      hull.grid(n, 6, (u, v) => P(u, 0.36 + v * 0.64), { uvf: (u, v, p) => [p[2], -p[1]], shade: (u, v, p) => 0.85 + 0.25 * X.vn(p[2] * 0.3, p[1] * 0.1) + (X.vn(p[2] * 1.5, 2) > 0.7 ? 0.2 : 0) * v });
      // rubbing strake and bulwark
      const edge = Z.map(z => [s * beam(z), sheer(z), z]);
      hull.beam(edge.map(p => [p[0], p[1] - 0.3, p[2]]), 0.3, 0.5);
      // rust weeping from the scuppers
      if (!lo) for (let z = -50; z < 70; z += R.range(6, 14)) { const L = R.range(3, 7); dark.box(s * 15.01, -0.9, z, 0.04, 0.25, 0.6); wallMark(k, 'rustleak', s * 15.02, -0.8 - L / 2, z, 2.5, L, s * E, 1); }
      // guard rails
      const rail = Z.filter(z => z > -100).map(z => [s * (beam(z) - 0.2), sheer(z), z]);
      for (const h of [0.55, 1.1]) white.tube(rail.map(p => [p[0], p[1] + h, p[2]]), 0.03, 4);
      for (let z = -98; z < 80; z += 2.5) white.rod([s * (beam(z) - 0.2), sheer(z), z], [s * (beam(z) - 0.2), sheer(z) + 1.1, z], 0.025, 4);
      // anchor and hawse
      m.at(s * (beam(-88) * 0.93 + 0.05), -2, -88, s * (E + 0.5), () => { dark.arc(0, 0, 0, 0, 0.9, 0.1, 0, PI * 2, 12); m.c('metal', 0x2a2a2a).box(0, -2.2, 0.2, 0.4, 2.2, 0.4, 1, ''); m.c('metal', 0x2a2a2a).bar([-0.9, -1.8, 0.2], [0, -2.4, 0.2], 0.4); m.c('metal', 0x2a2a2a).bar([0.9, -1.8, 0.2], [0, -2.4, 0.2], 0.4); });
    }
    hull.q([-beam(80), -16, 80], [beam(80), -16, 80], [beam(80), 0, 80], [-beam(80), 0, 80]);
    // deck plating with camber and patches of fresh paint
    deck.grid(lo ? 6 : 16, lo ? 40 : 90, (u, v) => { const z = lerp(80, -102, v); return [(u * 2 - 1) * beam(z), sheer(z), z]; }, { uvf: (u, v, p) => [p[0], p[2]], shade: (u, v, p) => 0.8 + 0.35 * X.fbm(p[0] * 0.15 + 9, p[2] * 0.08) });
    m.foot(0, -2, 0, 30, 2, 150);
    if (!lo) for (let i = 0; i < 70; i++) floorMark(k, R.pick(['oil', 'dirt', 'scuff', 'dirt']), R.range(-10, 10), 0.002, R.range(-55, 25), R.range(2, 5), undefined, R() * 6, 0.7);
    // painted walkway lines
    for (const s of [-1, 1]) { yellow.box(s * 1.8, 0, -10, 0.12, 0.01, 32, 0.9, 'bfklr'); m.c('matte', 0xa8a69c).box(s * 9.9, 0, -25, 0.15, 0.01, 60, 0.8, 'bfklr'); }
    // cargo lines down both sides on stools, with flanges and valves
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const x = s * (10.6 + i * 0.75), r = [0.3, 0.22, 0.3, 0.15][i], G = [grey, green, grey, red][i], y = 0.9 + (i % 2) * 0.1;
        G.rod([x, y, -62], [x, y, 60], r, lo ? 6 : 12);
        if (!lo) for (let z = -60; z < 60; z += 8) G.rod([x, y, z], [x, y, z + 0.12], r * 1.3, 12);
      }
      for (let z = -60; z <= 60; z += 6) { grey.box(s * 11.7, 0, z, 3.2, 0.6, 0.2); }
      // catwalk over the lines
      grey.box(s * 11.7, 2.0, -1, 1.1, 0.08, 122, 1, '');
      for (let z = -60; z <= 60; z += 6) for (const o of [-0.5, 0.5]) grey.rod([s * 11.7 + o, 0.6, z], [s * 11.7 + o, 3.0, z], 0.04, 4);
      for (const o of [-0.5, 0.5]) white.rod([s * 11.7 + o, 3.0, -62], [s * 11.7 + o, 3.0, 60], 0.03, 4);
      // manifolds amidships
      for (let i = 0; i < 4; i++) { const z = -6 + i * 1.2; grey.tube([[s * 10.6, 0.9, z], [s * 10.6, 1.6, z], [s * 14, 1.6, z]], 0.22, 10); red.rod([s * 13, 1.6, z], [s * 13, 2.3, z], 0.04, 4); red.lathe(s * 13, 2.3, z, [[0.3, 0], [0.3, 0.04], [0, 0.04]], 10); }
      // hose crane
      white.cyl(s * 9.4, 0, 14, 0.7, 7, 14); white.cbox(s * 9.4, 7, 14, 2, 2, 2.6, 0.15); white.box(s * 9.4, 7, 14, 2, 0.05, 2.6, 0.6, 'tfklr'); dark.box(s * 9.4, 7.9, 12.69, 1.2, 0.7, 0.02); white.bar([s * 9.4, 7.6, 13], [s * 9.4, 9.5, -2], 0.7, 0.9, 1, { w2: 0.4, h2: 0.4 }); dark.rod([s * 9.4, 9, 14], [s * 9.4, 9.7, -2], 0.03, 3); dark.rod([s * 9.4, 9.4, -1.5], [s * 9.4, 6, -1.5], 0.03, 3); yellow.box(s * 9.4, 5.5, -1.5, 0.4, 0.5, 0.4, 1, '');
      // tank hatches, vents and bollards
      for (let z = -50; z < 55; z += 15) {
        if (Math.abs(z - 14) < 4 || (z > 30 && z < 50)) continue;
        const x = s * 7.5;
        if (z > -26 && z < 22) { green.cyl(s * 13.9, 0, z, 0.5, 0.7, 12); continue; }
        green.lathe(x, 0, z, [[1.0, 0], [1.0, 0.7], [1.15, 0.7], [1.15, 0.8], [0.9, 0.95], [0, 1.0]], 16);
        grey.cyl(x + s * 1.8, 0, z + 2, 0.15, 2.2, 8); red.lathe(x + s * 1.8, 2.2, z + 2, [[0.15, 0], [0.35, 0.2], [0.35, 0.5], [0, 0.6]], 10);
      }
      for (let z = -70; z < 70; z += 22) { const x = s * (beam(z) - 1.0); dark.box(x, sheer(z), z, 0.7, 0.1, 1.8); for (const o of [-0.5, 0.5]) dark.lathe(x, sheer(z), z + o, [[0.22, 0], [0.2, 0.6], [0.28, 0.65], [0.28, 0.72], [0, 0.72]], 10); }
    }
    // windlasses and the foremast on the forecastle
    for (const s of [-1, 1]) {
      const z = -78, y = sheer(z);
      green.box(s * 4, y, z, 3, 1.2, 2.4); m.with(new THREE.Matrix4().makeRotationZ(E).setPosition(s * 4, y + 1.6, z), () => { green.lathe(0, -1.8, 0, [[0, 0], [0.9, 0], [0.9, 0.2], [0.6, 0.2], [0.6, 1.4], [1.0, 1.4], [1.0, 1.6], [0.5, 1.6], [0.5, 3.2], [0.7, 3.4], [0, 3.6]], 14); });
      dark.bar([s * 4, y + 0.8, z - 1], [s * 6.5, sheer(-88) + 0.1, -88], 0.3, 0.2);
    }
    { const z = -84, y = sheer(z); white.cyl(0, y, z, 0.55, 18, 12, 1, 0.3); white.box(0, y + 12, z, 2.4, 0.2, 2.4, 1, ''); white.rod([-3, y + 15, z], [3, y + 15, z], 0.1, 6); white.rod([0, y + 18, z], [0, y + 22, z], 0.08, 5); for (const s of [-1, 1]) dark.rod([0, y + 16, z], [s * 8, sheer(-70), -70], 0.025, 3); m.g(3, 0xfff0d0).ball(0, y + 22, z, 0.2, 6); }
    // breakwater
    for (const s of [-1, 1]) hull.bar([0, 1.0, -66], [s * 12, 1.0, -58], 0.2, 2.0);
    // accommodation block aft
    const z0 = 62;
    for (let i = 0; i < 5; i++) {
      const w = i === 4 ? 30 : 24 - i * 1.5, d = i === 4 ? 8 : 14 - i, y = i * 3.3, zc = z0 + 7 - (i === 4 ? 2 : 0) + i * 0.4;
      m.faces(w, d, (len, s) => {
        const n = Math.floor(len / (i === 4 ? 1.8 : 3)), hs = [];
        for (let j = 0; j < n; j++) hs.push(i === 4 ? { x: -len / 2 + (j + 0.5) * len / n, y: 1.1, w: len / n - 0.3, h: 1.5 } : { x: -len / 2 + (j + 0.5) * len / n, y: 1.2, w: 1.1, h: 1.1 });
        white.wall(-len / 2, 0, len / 2, 3.3, 0, hs, 0.15);
        for (const o of hs) windowIn(m, o, { depth: 0.13, kind: i === 4 ? 'win0' : R.pick(['win0', 'win1', 'win2']), glow: R() < 0.3 ? 1.2 : 0 });
      }, 'frkl', 0, y, zc);
      grey.box(0, y + 3.3, zc, w + 0.8, 0.15, d + 0.8, 1, '');
      if (i < 4 && !lo) { white.rod([-w / 2, y + 4.4, zc - d / 2 - 0.3], [w / 2, y + 4.4, zc - d / 2 - 0.3], 0.03, 4); }
    }
    white.box(0, 0, 69.5, 18, 13.2, 8, 1, 'bt'); white.box(0, 13.2, 68.6, 28, 3.3, 7, 1, 'bt');
    // funnel and radar mast
    hull.taper(0, 13, 76, 7, 8, 12, 5, 6, 1, { oz: 1.5 }); red.taper(0, 20, 76.9, 6.0, 7.0, 2.5, 5.6, 6.6, 1, { oz: 0.3, skip: 'tb' });
    white.cyl(0, 16.6, 66, 0.4, 9, 10, 1, 0.2); white.box(0, 22, 66, 6, 0.2, 0.4, 1, ''); white.box(0, 25.6, 66, 4, 0.3, 0.5, 1, '');
    for (const s of [-1, 1]) white.ball(s * 6, 17.7, 68, 1.1, 12);
    for (const s of [-1, 1]) m.with(new THREE.Matrix4().makeRotationX(E).setPosition(s * 13.2, 8, 70), () => m.c('satin', 0xd0601c).lathe(0, 0, 0, [[0, -4], [0.9, -3], [1.3, -1], [1.3, 1.5], [0.8, 3.3], [0, 4]], 12));
    // the dais: a steel stage with a truss carrying the screen and lamps
    grey.box(0, 0, -30, 8, 0.9, 5); m.c('planks', 0x5a4a3c).box(0, 0.9, -30, 8, 0.01, 5, 1, 'bfklr');
    m.c('fabric', 0x1c2028).box(0, 0, -27.48, 8, 0.85, 0.02, 1, 'k');
    const truss = (a, b) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), t = B.clone().sub(A), L = t.length(); t.normalize(); const u = new THREE.Vector3(0, 0, 1).multiplyScalar(0.18), v = t.clone().cross(u).normalize().multiplyScalar(0.18); const C = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => u.clone().multiplyScalar(i).addScaledVector(v, j)); const T = m.c('metal', 0xa0a4a8); for (const c of C) T.rod(A.clone().add(c).toArray(), B.clone().add(c).toArray(), 0.025, 4); if (!lo) for (let d = 0; d < L - 0.4; d += 0.5) for (let i = 0; i < 4; i += 2) T.rod(A.clone().addScaledVector(t, d).add(C[i]).toArray(), A.clone().addScaledVector(t, d + 0.5).add(C[(i + 1) % 4]).toArray(), 0.012, 3); };
    for (const s of [-1, 1]) truss([s * 3.6, 0.9, -32.4], [s * 3.6, 7.6, -32.4]);
    truss([-3.8, 7.6, -32.4], [3.8, 7.6, -32.4]);
    dark.box(0, 1.6, -32.55, 3.7, 4.8, 0.2, 1, ''); for (const s of [-1, 1]) grey.rod([s * 1.5, 0.9, -32.7], [s * 1.5, 7.5, -32.6], 0.05, 5);
    for (let i = -2; i <= 2; i++) { dark.cyl(i * 1.4, 7.0, -32.2, 0.15, 0.35, 8); m.g(3, 0xfff0d8).cyl(i * 1.4, 6.98, -32.2, 0.12, 0.02, 8); }
    for (const s of [-1, 1]) { dark.cbox(s * 4.5, 0, -27.6, 0.8, 1.2, 0.7, 0.03); dark.cbox(s * 4.5, 1.2, -27.6, 0.7, 1.0, 0.6, 0.03); dark.cbox(s * 4.5, 2.2, -27.6, 0.6, 0.8, 0.5, 0.03); }
  });
}

// A prop that settles onto the drawn ground once that ground is known.
function seat(S, n, x, z, ry = 0, o = {}) { const p = put(S, n, x, z, ry, o); X.later(S, () => { p.y = S.land.h(x, z) + (o.dy || 0); }, 1); return p; }

// ---------------------------------------------------------------- the canal
// The cut runs along x. Beyond the works the channel bends away.
export const bend = x => smooth(300, 1400, Math.abs(x)) * (x < 0 ? -320 : 260);
// How far the shore stands back from its mean line at x, on side s.
function recess(x, s) {
  const near = smooth(8, 40, Math.abs(x));
  // the wreck drives into the north bank downstream, so that shore only gives way
  const wreck = s < 0 ? smooth(10, 40, x) * smooth(320, 260, x) : 0;
  const w = (X.fbm(x * 0.011, s * 7.1, 3) - 0.5) * 22 + (X.fbm(x * 0.045, s * 3.3, 2) - 0.5) * 6 + (X.vn(x * 0.2, s) - 0.5) * 1.2;
  return near * lerp(Math.max(-6, w), 4 + Math.abs(w) * 0.6, wreck);
}
// Metres inland from the water's edge.
export const bankD = (x, z) => { const q = z - bend(x); return Math.abs(q) - 45 - smooth(300, 1200, Math.abs(x)) * 40 - recess(x, q < 0 ? -1 : 1); };
export const shoreZ = (x, s, d = 0) => bend(x) + s * (45 + smooth(300, 1200, Math.abs(x)) * 40 + recess(x, s) + d);

// Levelled sites where the canal is being widened: [x, side, metres inland, half length, half depth].
const SITES = [[150, -1, 34, 55, 20], [-210, -1, 30, 45, 18], [-150, 1, 30, 40, 18], [330, 1, 36, 50, 22]];
const siteZ = q => shoreZ(q[0], q[1], q[2]);
const SITEZ = SITES.map(siteZ);
export function siteAt(x, z, soft = 14) {
  let w = 0;
  for (let i = 0; i < SITES.length; i++) {
    const q = SITES[i], dx = Math.abs(x - q[0]) - q[3], dz = Math.abs(z - SITEZ[i]) - q[4];
    if (dx > soft + 8 || dz > soft + 8) continue;
    w = Math.max(w, smooth(soft, 0, Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + (X.vn(x * 0.06, z * 0.06) - 0.5) * 8));
  }
  return w;
}
export const SITE_Y = 4;

export function canalWorks(S, Y) {
  const at = (i, dx, dz, n, ry, o) => { const q = SITES[i]; return put(S, n, q[0] + dx, SITEZ[i] + dz * q[1], ry, { y: SITE_Y, shadow: i === 0 || i === 2, ...o }); };
  // facing the water
  const toW = i => (SITES[i][1] < 0 ? 0 : PI);
  SITES.forEach((q, i) => {
    const f = toW(i), j = i * 0.7;
    at(i, -18, -12, 'exexcavator', f + 0.5 + j * 0.2, { s: 1.5 }); at(i, -6, -8, 'exdumper', E + 0.3, { s: 1.4 });
    at(i, 20, 2, 'exexcavator', f - 1.1, { s: 1.5 }); at(i, 30, -6, 'exdumper', -E - 0.4 + j * 0.3, { s: 1.4 });
    at(i, 6, 12, 'excabin', f); at(i, 6, 12, 'excabin', f, { y: SITE_Y + 2.75 }); at(i, 13, 13, 'excabin', f + 0.1);
    if (i % 2 === 0) { at(i, -30, 8, 'container', E, { c: 0x7a4a30 }); at(i, -30, 11, 'container', E + 0.05, { c: 0x3a5a6a }); at(i, -2, 10, 'expipes', 0.4, { s: 1.3 }); }
  });
  // channel markers and a tug laid up out of the tanker's way
  for (const [x, s] of [[-120, -1], [-330, 1], [290, -1], [420, 1], [-520, -1]]) seat(S, 'exbeacon', x, shoreZ(x, s, 6), 0.3, { shadow: false, dy: -0.3 });
  put(S, 'extug', 560, shoreZ(560, 1, -14), -E + 0.15, { y: 0, shadow: false });
  put(S, 'extug', -620, shoreZ(-620, -1, -14), E - 0.2, { y: 0, shadow: false });
  // the observation post
  put(S, 'generator', -9, 109, 0.5, { y: Y }); put(S, 'crate', 8, 107, 0.4, { y: Y }); put(S, 'crate', 8.3, 108.4, 1.1, { y: Y, s: 0.8 });
  seat(S, 'van', -15, 111.5, E + 0.15, { c: 0x5a6048 });
  put(S, 'barrel', 9.5, 105.5, 0, { y: Y, c: 0x4a5040 });
  if (S.dry) return;
  const k = S.k;
  X.later(S, () => {
    const g = S.land.h, R = rng(17), lo = k.lo;
    // riprap armouring the banks
    for (const s of [-1, 1]) for (let x = -260; x < 300; x += R.range(0.9, 1.8) * (lo ? 2 : 1)) {
      const keep = X.fbm(x * 0.03, s * 9, 2); if (keep < 0.47 && Math.abs(x) > 20) continue;
      for (let j = 0; j < (lo || Math.abs(x) > 120 ? 1 : 2); j++) {
      const d = R.range(-1.5, 5), px = x + R.range(-0.6, 0.6), z = shoreZ(px, s, d), r = R.range(0.35, 1.1) * (0.7 + keep * 0.6), v = R.range(0.7, 1.25) * (d < 1 ? 0.55 : 1);
      X.stoneAt(S, R, px, g(px, z) - r * 0.25, z, r, { c: new THREE.Color(v * 0.85, v * 0.92, v * 1.02), sy: 0.8, det: lo ? 0 : Math.abs(x) < 60 && j === 0 ? 2 : 1, tilt: 0.5 });
    } }
    model(k, 0, 0, 0, 0, m => {
      const C = m.c('concrete', 0x7a766c), D = m.c('painted', 0x4a4e50), Yl = m.c('painted', 0xb08a2a);
      // footings and anchor blocks for the pillars
      for (const s of [-1, 1]) {
        C.taper(0, -1, s * 55, 16, 16, 3.6, 14, 14, 0.8);
        for (let i = -2; i <= 2; i++) C.cbox(i * 3, 2.6, s * 61, 1.2, 0.8, 1.2, 0.08);
        for (const o of [-1, 1]) { C.cbox(o * 9.5, -0.5, s * 58, 3, 4, 3, 0.1); D.rod([o * 9.5, 3.4, s * 58], [o * 4, 2.8, s * 55], 0.12, 6); }
        for (let i = 0; i < 6; i++) Yl.cyl(-6 + i * 2.4, 2.6, s * 48.6, 0.15, 1, 8);
      }
      // spoil heaps and a haul ramp at each site
      const dirt = m.c('dirt', 0x8a6a48);
      SITES.forEach((q, i) => {
        for (const [dx, dz, r, h] of [[-36, -8, 9, 5], [40, 8, 10, 6], [0, 2, 5, 2.5]]) {
          const cx = q[0] + dx, cz = SITEZ[i] + dz * q[1];
          dirt.grid(lo ? 10 : 20, lo ? 5 : 10, (u, v) => { const a = u * PI * 2, rr = r * (1 - v) * (0.85 + 0.3 * X.vn(Math.cos(a) * 1.5 + cx, Math.sin(a) * 1.5 + v * 2)); return [cx + Math.sin(a) * rr * 1.3, SITE_Y - 0.5 + h * (1 - (1 - v) ** 1.6) + (X.vn(u * 20, v * 6 + i) - 0.5) * 0.6 * (1 - v), cz + Math.cos(a) * rr]; }, { uvf: (u, v, p) => [p[0], p[2]], shade: (u, v) => 0.75 + 0.3 * v });
        }
      });
      // a low rail of posts and rope along the lip of the post, and a cable run to the generator
      const T = m.c('wood', 0x6a5440), rope = m.c('matte', 0x8a7a5a);
      for (const [x0, x1] of [[-8, -3.5], [4.5, 8]]) {
        const n = Math.round((x1 - x0) / 2.2), pts = [];
        for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n); T.rod([x, Y - 0.3, 99.3], [x + 0.03, Y + 0.95, 99.3], 0.06, 6); if (i) for (let j = 0; j <= 6; j++) { const t = j / 6; pts.push([lerp(x - (x1 - x0) / n, x, t), Y + 0.88 - Math.sin(t * PI) * 0.15, 99.3]); } }
        rope.tube(pts, 0.015, 4);
      }
      m.c('matte', 0x151515).tube([[-8.6, Y + 0.3, 108.6], [-8, Y + 0.03, 108.2], [-6, Y + 0.03, 108.6], [-4, Y + 0.03, 107.6], [-3.2, Y + 0.03, 106.8], [-3.1, Y + 0.75, 106.6]], 0.02, 4);
      // sandbags weighting the canopy
      const bag = m.c('fabric', 0x8a7c60);
      for (const [x, z] of [[-4.6, 104.4], [-1.4, 104.4], [-4.6, 107.6], [-1.4, 107.6]]) bag.ball(x + 0.2, Y + 0.1, z, 0.28, 8, 1, 0.45);
    });
  }, 3);
}

// ---------------------------------------------------------------- country fittings
// A wattle fence of stakes and woven withies.
function wattle(k, pts, g, { h = 1.1, seed = 1 } = {}) {
  const R = rng(seed), W = X.woodOf(k, 'darkbark'), o = { n: 4, col: () => [1.1, 1.0, 0.9], ext: () => [0, 0.01, 0, 0] };
  for (let s = 0; s < pts.length - 1; s++) {
    const [ax, az] = pts[s], [bx, bz] = pts[s + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 0.8)), nx = -(bz - az) / L, nz = (bx - ax) / L;
    const P = i => [lerp(ax, bx, i / n), lerp(az, bz, i / n)];
    for (let i = 0; i <= n; i++) { const [x, z] = P(i), y = g(x, z); X.tube(W, [[x, y - 0.2, z], [x + R.range(-0.04, 0.04), y + h + R.range(0, 0.15), z + R.range(-0.04, 0.04)]], t => 0.04 - t * 0.01, o); }
    const rows = k.lo ? 4 : 9;
    for (let r = 0; r < rows; r++) {
      const line = []; for (let i = 0; i <= n; i++) { const [x, z] = P(i), w = ((i + r) % 2 ? 1 : -1) * 0.04; line.push([x + nx * w, g(x, z) + 0.15 + r * (h - 0.25) / rows + R.range(-0.02, 0.02), z + nz * w]); }
      X.tube(W, line, () => (k.lo ? 0.06 : 0.03), { ...o, n: 3 });
    }
  }
}
// Strings of drying maize and chillies hung from a pole.
function drying(m, x, y, z, n, R) {
  for (let i = 0; i < n; i++) {
    const red = R() < 0.35, G = m.c('satin', red ? 0x8a1c12 : R.pick([0xc8962a, 0xb8842a, 0xd0a040])), L = R.range(0.6, 1.1), px = x + i * 0.28;
    m.c('matte', 0x6a5a40).rod([px, y, z], [px, y - 0.15, z], 0.008, 3);
    const k = m.lo ? 3 : 9;
    for (let j = 0; j < k; j++) { const a = j * 2.4, yy = y - 0.15 - (j / k) * L; if (red) G.rod([px + Math.cos(a) * 0.03, yy, z + Math.sin(a) * 0.03], [px + Math.cos(a) * 0.08, yy - 0.14, z + Math.sin(a) * 0.08], 0.022, 4, 1, 0.004); else G.rod([px + Math.cos(a) * 0.04, yy, z + Math.sin(a) * 0.04], [px + Math.cos(a) * 0.09, yy - 0.2, z + Math.sin(a) * 0.09], 0.03, 5, R.range(0.85, 1.1), 0.018); }
  }
}
// A rammed-earth yard wall with a tiled cap, along x in the current frame.
function earthWall(m, len, { h = 1.8, t = 0.45, seed = 1 } = {}) {
  const W = m.c('adobe', 0x9a8668), B = m.c('ashlar', 0x7a746a), Rf = m.c('rooftile', 0x55565a), n = Math.max(2, Math.round(len / (m.lo ? 2 : 0.6)));
  const top = x => h + (X.fbm(x * 0.4 + seed, seed, 2) - 0.5) * 0.12;
  for (const s of [-1, 1]) W.grid(n, 4, (u, v) => { const x = (u - 0.5) * len * s, y = lerp(0.3, top(x), v); return [x, y, s * (t / 2 - v * 0.05 + (X.vn(x * 1.7, y * 2 + seed) - 0.5) * 0.05)]; }, { uvf: (u, v, p) => [p[0] * s, -p[1]], shade: (u, v, p) => (0.75 + 0.25 * smooth(0, 0.6, v)) * (0.9 + 0.15 * X.vn(p[0] * 0.8, seed)) * (v > 0.9 ? 0.85 : 1) });
  B.box(0, -0.2, 0, len, 0.6, t + 0.1);
  for (const s of [-1, 1]) W.qn([s * len / 2, 0.3, -t / 2], [s * len / 2, 0.3, t / 2], [s * len / 2, h, t / 2], [s * len / 2, h, -t / 2], [s, 0, 0], 0.9);
  for (const s of [-1, 1]) {
    Rf.grid(n, 1, (u, v) => { const x = (u - 0.5) * (len + 0.2) * s; return [x, top(x) - 0.02 + v * 0.28, s * (t / 2 + 0.22) * (1 - v)]; }, { su: len, sv: 0.5 });
    Rf.grid(n, 1, (u, v) => { const x = (u - 0.5) * (len + 0.2) * s; return [x, top(x) - 0.1 + v * 0.08, s * (t / 2 + 0.22)]; }, { su: len, sv: 0.1, shade: () => 0.6 });
    Rf.qn([-len / 2 - 0.1, h - 0.1, s * (t / 2 + 0.22)], [len / 2 + 0.1, h - 0.1, s * (t / 2 + 0.22)], [len / 2 + 0.1, h - 0.1, 0], [-len / 2 - 0.1, h - 0.1, 0], [0, -1, 0], 0.4);
  }
  Rf.beam(Array.from({ length: n + 1 }, (_, i) => { const x = (i / n - 0.5) * (len + 0.2); return [x, top(x) + 0.27, 0]; }), 0.16, 0.1);
  m.foot(0, 0, 0, len, h, t);
}
// A thick thatched roof over a w by d house whose walls end at y = 0.
function thatch(m, w, d, rh, W, { o = 0.6, th = 0.35, seed = 2 } = {}) {
  const T = m.c('thatch', 0x8a7a5c), wood = m.c('wood', 0x4a3828), nu = m.lo ? 6 : 28, nv = m.lo ? 3 : 10;
  for (const s of [-1, 1]) {
    const P = (u, v, off) => {
      const x = (u - 0.5) * (w + 2 * o) * s, edge = Math.min(u, 1 - u) * (w + 2 * o), round = smooth(0, 0.5, edge);
      const lump = (X.fbm(x * 0.8 + seed * s, v * 3, 3) - 0.5) * 0.16, sag = Math.sin(u * PI) * 0.12;
      const y = rh * v - o * rh / (d / 2) * (1 - v) - sag + Math.sin(v * PI) * 0.1;
      return [x, y + off * (0.45 + 0.55 * round) * (0.7 + 0.3 * smooth(0, 0.15, v)) + (off ? lump : 0), s * ((d / 2 + o) * (1 - v) + (off ? 0.1 * (1 - v) + lump : 0))];
    };
    T.grid(nu, nv, (u, v) => P(u, v, th), { su: w + 1, sv: d * 0.7, shade: (u, v, p) => { const q = X.fbm(p[0] * 0.5, v * 2 + s * 5, 3); return [0.75 + q * 0.5, 0.75 + q * 0.55, 0.7 + q * 0.4]; } });
    T.grid(nu, 2, (u, v) => { const a = P(u, 0, 0), b = P(u, 0, th); return [a[0], lerp(a[1], b[1], v), lerp(a[2], b[2], v) + s * Math.sin(v * PI) * 0.08]; }, { su: w, sv: th, shade: () => 0.75 });
    wood.grid(2, 1, (u, v) => P(u, v, 0), { flip: true, shade: () => 0.6 });
    for (const e of [0, 1]) T.grid(nv, 1, (u, v) => P(e, u, v * th), { flip: e === 0, su: 4, sv: th, shade: () => 0.8 });
    W.tn([s * w / 2, -0.05, -d / 2], [s * w / 2, -0.05, d / 2], [s * w / 2, rh, 0], [s, 0, 0]);
    if (!m.lo) for (let x = -w / 2 + 0.3; x < w / 2; x += 0.6) wood.rod([x, 0.05, s * (d / 2 - 0.2)], [x, -o * rh / (d / 2) + 0.02, s * (d / 2 + o - 0.1)], 0.045, 5);
  }
  const ridge = []; for (let i = 0; i <= 12; i++) { const u = i / 12; ridge.push([(u - 0.5) * (w + 2 * o - 0.2), rh + th * 0.8 - Math.sin(u * PI) * 0.12, 0]); }
  m.c('thatch', 0x6e6048).tube(ridge, 0.26, 8, 1, { cap: true });
  if (!m.lo) for (let i = 1; i < 12; i++) { const p = ridge[i]; for (const s of [-1, 1]) wood.rod([p[0], p[1] + 0.45, -s * 0.35], [p[0], p[1] - 0.5, s * 0.8], 0.03, 4); }
}

// A hand-built rick of straw around a centre pole.
export function rick(k, x, y, z, s = 1) {
  model(k, x, y, z, x * 1.7, m => {
    const R = rng(Math.abs(Math.round(x * 13 + z * 7)) + 3), T = m.c('thatch', 0x9a8458), prof = t => (t < 0.35 ? lerp(1.15, 1.45, smooth(0, 0.35, t)) : 1.45 * Math.max(0, 1 - ((t - 0.35) / 0.65) ** 1.5) ** 0.8) * s;
    const P = (u, v) => { const a = u * PI * 2, c = Math.cos(a), n = Math.sin(a), r = prof(v) * (0.9 + 0.2 * X.fbm(c * 1.5 + 3, n * 1.5 + v * 3, 3)) + (X.vn(c * 8 + 9, n * 8 + v * 20) - 0.5) * 0.08 * s; return [n * r, v * 3 * s - 0.05, c * r]; };
    T.grid(m.lo ? 12 : 36, m.lo ? 6 : 18, P, { uvf: (u, v) => [u * 8 * s, -v * 3.5 * s], shade: (u, v) => (0.6 + 0.45 * smooth(0, 0.5, v)) * (0.85 + 0.25 * X.vn(u * 30, v * 5)) });
    m.c('wood', 0x5a4634).rod([0, 2.6 * s, 0], [0.05, 3.6 * s, 0], 0.04, 5);
    if (!m.lo) for (let i = 0; i < 160; i++) { const u = R(), v = R.range(0.05, 0.9), p = P(u, v), q = P(u + R.range(-0.01, 0.01), Math.max(0, v - 0.1)); T.rod(p, [q[0] * 1.06, q[1] - 0.05, q[2] * 1.06], 0.012, 3, R.range(0.8, 1.3), 0.004); }
    m.foot(0, 0, 0, 2.4 * s, 2.5 * s, 2.4 * s);
  });
}

// Life about the caves and the farmyard in the loess valley.
export function loessYard(S, felled) {
  // before the caves, whose face lies at x = -17.5
  put(S, 'exvat', -16.6, 12.4); put(S, 'exvat', -16.7, 22.8, 1); put(S, 'extools', -17.1, 17.6, E); put(S, 'exmillstone', -14.2, 25.5, 0.6, { s: 0.9 });
  put(S, 'exsheaves', -15.5, 4.2, 0.3); put(S, 'exsheaves', -14.6, 3.2, 2); put(S, 'stool', -15.8, 9.5); put(S, 'bucket', -16, 20.5);
  // the farmyard across the way
  put(S, 'exsheaves', 14.5, 8.5); put(S, 'exsheaves', 15.6, 7.6, 1.4); put(S, 'exsheaves', 14.2, 7.2, 3); put(S, 'extools', 17.1, 11.2, -E); put(S, 'exvat', 16.8, 17, 2);
  put(S, 'exsawhorse', 15, 20.5, 1.3);
  if (felled) { seat(S, 'extractor', 17, -20, 2.6); seat(S, 'extractor', -17, -18, -2.2); }
  else { seat(S, 'bucket', -5.5, -9.5); seat(S, 'bucket', -5.1, -9.1, 1); seat(S, 'extools', -5.2, -35.2, 0.6 + E); }
  if (S.dry) return;
  X.later(S, () => {
    const g = S.land.h, R = rng(23);
    wattle(S.k, [[13.2, 18], [13.2, 27], [24, 27]], g, { seed: 3 });
    wattle(S.k, [[13.2, 11], [13.5, 5], [20, -3], [30, -4]], g, { seed: 4 });
    X.logStack(S.k, -16.6, 0, 6.5, E, { len: 1.2, rows: 5, r: 0.08, bark: 'darkbark', seed: 3 });
    model(S.k, 0, 0, 0, 0, m => {
      // a drying rack in the farmyard
      const T = m.c('wood', 0x5a4634);
      m.at(22, 0, 21, 0.3, () => { for (const s of [-1, 1]) { T.rod([s * 1.6, -0.2, -0.5], [s * 1.6, 2.3, 0.1], 0.04); T.rod([s * 1.6, -0.2, 0.5], [s * 1.6, 2.3, -0.1], 0.04); } T.rod([-1.9, 2.15, 0], [1.9, 2.15, 0], 0.04); drying(m, -1.3, 2.15, 0, 10, R); });
    });
  });
}

// The forestry crew's camp at the edge of the felling site.
export function forestCamp(S) {
  seat(S, 'extent', -19.5, -4, E + 0.2); seat(S, 'extent', -17.5, -11.5, E - 0.5); seat(S, 'extent', 20.5, -7, -E - 0.3);
  seat(S, 'exsawhorse', -9.5, -1.5, 0.4); S.solid(-9.5, -1.5, 2.6, 0.8, 0.4);
  seat(S, 'exsawhorse', 16.5, 4, 1.8); seat(S, 'campfire', -15.5, -6.5); seat(S, 'crate', -16.5, -1.5, 0.5); seat(S, 'lumber', -12, -17.5, 0.3);
  seat(S, 'lorry', 19.5, -27, 0.65); seat(S, 'bucket', -16.2, -8); seat(S, 'extools', -17.8, -0.5, E);
  if (S.dry) return;
  X.later(S, () => {
    const g = S.land.h, R = rng(41);
    // chips and sawdust about the sawhorses and the stump
    for (const [x, z] of [[-9.5, -1.5], [-3, -9], [16.5, 4], [9, -6], [-9, -4]]) { S.land.blob(x, z, 2.2, 1, 0.8); }
    model(S.k, 0, 0, 0, 0, m => {
      const chip = m.c('wood', 0xb89868);
      for (const [cx, cz, r] of [[-9.5, -1.5, 1.8], [-3, -9, 2], [9, -6, 1.5], [-9, -4, 1.5], [16.5, 4, 1.6]]) for (let i = 0; i < (m.lo ? 15 : 60); i++) {
        const a = R() * 6.28, d = Math.sqrt(R()) * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, b = R() * 6.28, l = R.range(0.04, 0.12), w = l * 0.5, y = g(x, z) + 0.012, c = Math.cos(b), s = Math.sin(b);
        chip.tn([x - c * l, y, z - s * l], [x + c * l, y + 0.01, z + s * l], [x - s * w, y + 0.015, z + c * w], [0, 1, 0], R.range(0.7, 1.1));
      }
    });
    // a chopping block with split billets
    X.stumpAt(S.k, -15.2, g(-15.2, -9), -9, 0.3, 0.5, { seed: 4 });
    for (let i = 0; i < 12; i++) { const x = -15.2 + R.range(-1.2, 1.2), z = -9 + R.range(-1.2, 1.2), a = R() * 6; X.log(S.k, [x, g(x, z) + 0.06, z], [x + Math.cos(a) * 0.45, g(x, z) + 0.06, z + Math.sin(a) * 0.45], 0.07, 0.06, { n: 5 }); }
  }, 3);
}

// Harvest at the edge of the wheat: a reaped corner with stooks, a scarecrow and a walking tractor.
export const reaped = (x, z) => smooth(1.5, -1.5, Math.max(Math.abs(x + 24) - 9, Math.abs(z + 4) - 13) + (X.vn(x * 0.4, z * 0.4) - 0.5) * 2);
export function harvest(S) {
  const R = rng(9);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) if (R() < 0.8) put(S, 'exsheaves', -30 + i * 4 + R.range(-0.8, 0.8), -14 + j * 5 + R.range(-1, 1), R() * 6.28, { s: R.range(0.9, 1.2) });
  for (const [x, z] of [[5.5, 8.9], [6.8, 8.6], [-9, 8.9]]) put(S, 'exsheaves', x, z, R() * 6.28);
  put(S, 'exscarecrow', 9, -19, -0.5, { s: 1.1 }); S.solid(9, -19, 0.3, 0.3); put(S, 'exscarecrow', -11, -36, 0.4, { s: 1.15 });
  put(S, 'extractor', -19, 6.5, 1.2); rick(S.k, -27, 0, 4, 1.2);
  if (S.dry) return;
  X.meadow(S, { box: [-34, -18, -14, 9], n: 5000, cell: X.CELL.dry, h: [0.15, 0.28], wide: 1.6, at: reaped, c0: [1.1, 0.95, 0.7], c1: [1.3, 1.1, 0.8], seed: 12 });
  X.later(S, () => {
    const g = S.land.h, Q = rng(5);
    // a lone tree by the track and a brick pump house
    X.plant(S.k, 'elm', 26, g(26, -52), -52, { s: 1.0, R: Q }); X.plant(S.k, 'elm', -40, g(-40, -8), -8, { s: 0.9, R: Q });
    model(S.k, -40, g(-40, -30), -30, 0.2, m => {
      const B = m.c('brick', 0x8a5a48), C = m.c('concrete', 0x8a8880);
      B.box(0, -0.5, 0, 3, 3.1, 2.6); C.box(0, 2.6, 0, 3.5, 0.15, 3.1, 1, ''); m.o().pic('door2', 0.4, 0, 1.31, 1, 2); m.o().pic('win3', -0.8, 1.2, 1.31, 0.7, 0.7);
      C.box(0, -0.3, 12, 0.8, 0.6, 22); m.c('matte', 0x2a3030).box(0, 0.3, 12, 0.5, 0.01, 22);
    });
    // brick kilns on the horizon
    model(S.k, 0, 0, 0, 0, m => { for (const [x, z] of [[140, -520], [-320, -640], [380, -300]]) { const y = g(x, z); m.c('brick', 0x7a5a4a).cyl(x, y - 2, z, 2.6, 42, 10, 1, 1.2); m.c('brick', 0x6a5040).taper(x, y - 2, z, 40, 16, 8, 34, 12); } });
  });
}

// The farmhouse and walled yard at Qijiatun. The house is centred on (0, -8), 8 by 6, walls 3.2 high.
export function farmyard(S) {
  put(S, 'exmillstone', -8.6, 9.6, 0.4); S.solid(-8.6, 9.6, 2, 2);
  put(S, 'exvat', 3.4, -4.2); put(S, 'exvat', 4.5, -6.2, 1); S.solid(3.4, -4.2, 0.9, 0.9);
  put(S, 'extools', -3.3, -4.5, 0); put(S, 'extools', 6.5, -6.5, 0);
  put(S, 'exsawhorse', -9.8, 3.2, E); S.solid(-9.8, 3.2, 0.8, 2.6);
  put(S, 'bucket', -4.7, 6.9); put(S, 'basket', 3.9, -3.4, 0.5); put(S, 'stool', -5.6, 1.4, 0.3);
  for (const [x, z] of [[9.8, 5.5], [9.6, -0.8], [-9.8, -5.6], [5.8, -6.2]]) put(S, 'exsheaves', x, z, x + z);
  for (const [x, z] of [[-18, 10], [-19, 11.2], [18, 4], [12, 24], [-6, 24]]) put(S, 'exsheaves', x, z, x);
  rick(S.k, -17, 0, -4, 1.1); rick(S.k, 17.5, 0, 11, 1);
  if (S.dry) return;
  const k = S.k, R = rng(14);
  model(k, 0, 0, 0, 0, m => {
    const W = m.c('oldplaster', 0xa89878), B = m.c('ashlar', 0x6e6a62), T = m.c('wood', 0x4a3626);
    // the house: outer faces at x = ±4.2, z = -4.8 and -11.2; door at x = 1.5, window at x = -2
    const door = { x: 1.5, y: 0.01, w: 1.6, h: 2.29 }, win = { x: -2, y: 1.1, w: 1.8, h: 1.2 };
    m.at(0, 0, -8, 0, () => {
      m.faces(8.44, 6.44, (len, s) => {
        const hs = s === 'f' ? [door, win] : [];
        W.wall(-len / 2, 0, len / 2, 3.25, 0, hs, 0.1);
        if (s === 'f') { B.box(-1.76, -0.1, 0.04, 4.92, 0.6, 0.12); B.box(3.26, -0.1, 0.04, 1.92, 0.6, 0.12); } else B.box(0, -0.1, 0.04, len + 0.2, 0.6, 0.12);
        T.box(0, 3.0, 0.05, len + 0.3, 0.2, 0.16, 1, '');
        for (const e of [-1, 1]) T.box(e * (len / 2 - 0.08), 0, 0.04, 0.18, 3.0, 0.14);
      });
      m.at(0, 3.25, 0, 0, () => thatch(m, 8.44, 6.44, 2.4, W));
      // chimney of fieldstone at the gable
      B.taper(-4.6, -0.1, -1.5, 1.0, 1.0, 6.4, 0.7, 0.7); B.box(-4.6, 6.3, -1.5, 0.9, 0.15, 0.9, 1, '');
    });
    m.at(0, 0, -4.78, 0, () => {
      T.surround(door, 0, 0.12, 0.1, 1, 8, false); T.box(1.5, 2.4, 0.08, 2.3, 0.16, 0.2, 1, '');
      B.cbox(1.5, -0.1, 0.4, 2.2, 0.14, 0.8, 0.03);
      // door leaves folded back against the wall
      for (const s of [-1, 1]) m.at(1.5 + s * 0.92, 0, 0.12, -s * 1.9, () => { T.box(-s * 0.4, 0.05, 0, 0.8, 2.2, 0.05, 0.9, ''); for (const y of [0.4, 1.8]) T.box(-s * 0.4, y, 0.04, 0.75, 0.1, 0.04, 0.8, ''); });
      T.surround(win, 0, 0.1, 0.1); B.box(-2, 0.92, 0.1, 2.2, 0.1, 0.25, 1, '');
      for (let i = 1; i < 8; i++) T.box(-2.9 + i * 0.225, 1.1, -0.05, 0.03, 1.2, 0.04, 1, 'tb');
      for (let i = 1; i < 5; i++) T.box(-2, 1.1 + i * 0.24, -0.05, 1.8, 0.03, 0.04, 1, 'lr');
      m.o().pic('s_couplet', 1.5, 2.58, 0.02, 0.4, 0.4, 0.8);
      T.rod([-4, 2.85, 0.35], [-0.4, 2.85, 0.35], 0.03, 5); drying(m, -3.9, 2.85, 0.35, 3, R); drying(m, -0.95, 2.85, 0.35, 2, R); drying(m, 3.0, 2.95, 0.3, 4, R); T.rod([2.8, 2.95, 0.3], [4.1, 2.95, 0.3], 0.03, 5);
    });
    // yard walls and a roofed gate
    for (const [x, z, len, a] of [[-11, 3, 20, E], [11, 3, 20, E], [-6.6, 13, 9, 0], [6.6, 13, 9, 0], [-7.6, -7, 7, 0], [7.6, -7, 7, 0]]) m.at(x, 0, z, a, () => earthWall(m, len, { seed: x + z }));
    m.at(0, 0, 13, 0, () => {
      for (const s of [-1, 1]) { T.box(s * 2.05, 0, 0, 0.22, 2.7, 0.22); B.cbox(s * 2.05, 0, 0, 0.4, 0.4, 0.4); m.at(s * 1.95, 0, 0, -s * 1.4, () => T.box(-s * 0.9, 0.1, 0, 1.8, 2.1, 0.06, 0.9, '')); }
      T.box(0, 2.6, 0, 4.6, 0.2, 0.3, 1, ''); m.at(0, 2.85, 0, 0, () => gableRoof(m.c('rooftile', 0x55565a), T, 4.6, 1.4, 0.7, 0.4));
    });
    // a lean-to woodshed against the east wall
    m.at(9.6, 0, -3.8, -E, () => {
      for (const s of [-1, 1]) T.rod([s * 1.6, 0, 1], [s * 1.6, 2.0, 1], 0.06);
      T.rod([-1.8, 2.0, 1], [1.8, 2.0, 1], 0.06);
      const th = m.c('thatch', 0x7a6c50); th.qn([-1.9, 2.6, -1.3], [1.9, 2.6, -1.3], [1.9, 2.05, 1.3], [-1.9, 2.05, 1.3], [0, 1, 0]); th.qn([-1.9, 2.5, -1.3], [1.9, 2.5, -1.3], [1.9, 1.95, 1.3], [-1.9, 1.95, 1.3], [0, -1, 0], 0.5);
    });
    // stepping stones from the door
    for (let i = 0; i < 6; i++) B.cbox(1.4 - i * 0.12 + R.range(-0.1, 0.1), -0.05, -3.6 + i * 0.9, R.range(0.7, 1), 0.08, R.range(0.5, 0.65), 0.03, R.range(0.8, 1));
  });
  X.logStack(k, 10.1, 0, -3.8, E, { len: 2.8, rows: 6, r: 0.1, bark: 'darkbark', seed: 6 });
  X.logStack(k, -10.2, 0, 0.2, E, { len: 2.4, rows: 5, r: 0.1, bark: 'greybark', seed: 7 });
  X.later(S, () => {
    const g = S.land.h;
    wattle(k, [[-15, 14], [-15, 0], [-16, -10]], g, { seed: 8 }); wattle(k, [[15, 14], [15.5, 6]], g, { seed: 9 }); wattle(k, [[-20, -14], [0, -16], [20, -14]], g, { seed: 10 });
  });
}

// ---------------------------------------------------------------- the rally platform
// Lashed poles, plank decking and a pleated valance over the platform centred on (0, -14).
export function platform(S) {
  put(S, 'trestle', -4.6, -15.6, 0.1, { y: 1.2 }); put(S, 'crate', 5.6, -16.2, 0.3, { y: 1.2, s: 0.7 }); put(S, 'crate', -8.2, -12, 0.4); put(S, 'lumber', 9, -18.5, 0.2);
  if (S.dry) return;
  model(S.k, 0, 0, 0, 0, m => {
    const R = rng(8), lo = m.lo, P = m.c('wood', 0x6e5a44), pole = m.c('wood', 0x8a7454), rope = m.c('matte', 0x9a8a68), cloth = m.c('fabric', 0x7a1814);
    // decking of separate boards
    if (!lo) for (let z = -17; z < -11; z += 0.2) { const cut = R.range(-4, 4); P.box((-7 + cut) / 2, 1.2, z + 0.1, cut + 7 - 0.01, 0.012, 0.19, R.range(0.75, 1.1), 'b'); P.box((7 + cut) / 2, 1.2, z + 0.1, 7 - cut - 0.01, 0.012, 0.19, R.range(0.75, 1.1), 'b'); }
    P.box(0, 1.1, -10.95, 14.1, 0.12, 0.2, 0.9, '');
    // scaffold of lashed poles carrying the backdrop
    const lash = (x, y, z) => { if (!lo) for (let i = 0; i < 4; i++) rope.cyl(x, y - 0.08 + i * 0.045, z, 0.13, 0.035, 8); };
    for (const s of [-1, 1]) {
      pole.rod([s * 6.8, 0, -16.8], [s * 6.75, 7.8, -16.8], 0.13, 8, 1, 0.09); lash(s * 6.78, 6.95, -16.8); lash(s * 6.8, 1.4, -16.8);
      pole.rod([s * 6.8, 5.5, -16.8], [s * 9.5, 0, -18.5], 0.07, 6); pole.rod([s * 6.8, 5.5, -16.8], [s * 9.8, 0, -16.6], 0.07, 6);
      rope.rod([s * 6.75, 7.6, -16.8], [s * 12, 0, -20], 0.012, 3);
      // side wings of cloth
      cloth.grid(lo ? 8 : 30, 3, (u, v) => [s * (6.9 - u * 0.0) + Math.sin(u * 40) * 0.05, lerp(1.2, 6.8, v), lerp(-16.9, -15.6, s > 0 ? u : 1 - u)], { su: 1.3, sv: 5.6, shade: u => 0.7 + 0.3 * Math.sin(u * 40) });
      cloth.grid(lo ? 8 : 30, 3, (u, v) => [s * 6.9 + Math.sin(u * 40) * 0.05, lerp(1.2, 6.8, v), lerp(-16.9, -15.6, s > 0 ? u : 1 - u)], { flip: true, su: 1.3, sv: 5.6, shade: u => 0.7 + 0.3 * Math.sin(u * 40) });
    }
    pole.rod([-7.6, 7.0, -16.75], [7.6, 7.05, -16.75], 0.1, 8); pole.rod([-7.2, 7.5, -16.75], [7.2, 7.45, -16.75], 0.07, 6);
    for (let x = -6; x < 6; x += 2) pole.rod([x, 7.0, -16.75], [x + 2, 7.48, -16.75], 0.035, 4);
    // swagged valance under the banner
    cloth.grid(lo ? 24 : 96, 3, (u, v) => { const f = (u * 8) % 1, sag = Math.sin(f * PI) * 0.28; return [(u - 0.5) * 13.4, lerp(5.3 - sag, 5.36, v) , -16.78 + Math.sin(v * PI * 3) * 0.02 + 0.04]; }, { su: 13, sv: 0.4, shade: (u, v) => 0.75 + 0.25 * Math.sin(v * 9) });
    // a row of lamps on the cross pole
    for (let i = -2; i <= 2; i++) { const x = i * 2.6; m.c('metal', 0x2a2a2a).rod([x, 7.0, -16.7], [x, 6.95, -16.3], 0.02, 4); m.c('metal', 0x3a4038).rod([x, 7.05, -16.35], [x, 6.9, -16.1], 0.06, 8, 1, 0.16); }
    // cloth-covered table
    cloth.box(-4.6, 1.5, -15.6, 1.9, 0.48, 0.9, 1, 'b');
    // framed poster boards on legs
    for (let i = 0; i < 6; i++) {
      const x = (i % 2 ? 1 : -1) * 24, z = -20 + (i >> 1) * 16, s = Math.sign(x);
      for (const o of [-4, 0, 4]) { pole.rod([x + s * 0.12, 0, z + o], [x + s * 0.12, 2.9, z + o], 0.07, 6); pole.rod([x + s * 0.12, 2.2, z + o], [x + s * 1.6, 0, z + o], 0.05, 5); }
      P.box(x, 2.6, z, 0.5, 0.08, 8.4, 0.9, ''); P.box(x, 0.3, z, 0.2, 0.1, 8.1, 0.9, '');
    }
  });
}
