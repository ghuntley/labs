// The Shattered Plains: weathered tableland split by chasms, crusted with rockbuds and the worn stubs of old ruins.
import * as THREE from './three.js';
import { fracture, weather, edgeOf } from '../core/fracture.js';
import { fb, gn, vn, ss, clamp, lerp, hash1, mixc } from './out-kit.js';
import { floorMat, landMat, ringLand, upland, crag } from './out-land.js';
import * as P from './out-props.js';
import * as Fl from './out-flora.js';
import { TAU, polar, ready, paintFor, gravel, buds, boulders, looseStones, strew, grey, clusters } from './out-field.js';

const ROCK = { cr: '#8a705c', s1: [1.18, 1.0, 0.86], s2: [0.8, 0.78, 0.84] };

class Acc { constructor() { this.p = []; this.c = []; this.u = []; this.i = []; this.n = 0; }
  v(x, y, z, c, ao, a, b) { this.p.push(x, y, z); this.c.push(c, c, c, ao); this.u.push(a, b); return this.n++; }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); g.computeVertexNormals(); return g; } }

/** Relief on top of a plate nobody walks on: swells, scoured hollows and low shelves. */
const relief = (x, z, k) => { const a = fb(x * 0.025 + 3, z * 0.025, 3), b = fb(x * 0.09, z * 0.09 + 5, 2); const shelf = ss(0.15, 0.2, a) * 1.3 + ss(0.42, 0.46, a) * 1.2; return (a * 0.8 + shelf + b * 0.25) * k; };
const coverAt = (x, z) => ss(-0.05, 0.3, fb(x * 0.035 + 11, z * 0.035, 3));

function plate(A, S, Pl, top, { step, rings, K, wobble, round, home, k = 1, depth = 75, tone = 1, keep = 0 }) {
  const O = weather(Pl.poly, step, round), n = O.length, N = [];
  for (let i = 0; i < n; i++) { const a = O[(i + n - 1) % n], b = O[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; N.push([(b[1] - a[1]) / l, -(b[0] - a[0]) / l]); }
  const E = O.map(([x, z], i) => {
    const w = fb(x * 0.03 + 40, z * 0.03, 3) * wobble * 1.6, v = fb(x * 0.03, z * 0.03 + 70, 3) * wobble * 1.6; const chip = gn(x * 0.25, z * 0.25) * wobble * 0.5 - Math.max(0, gn(x * 0.08 + 7, z * 0.08)) * wobble;
    let px = x + w + N[i][0] * chip, pz = z + v + N[i][1] * chip;
    if (keep) { const d = Math.hypot(px, pz); if (d < keep) { px *= keep / d; pz *= keep / d; } }
    return [px, pz];
  });
  const hAt = (x, z, inset) => (home ? 0 : top + relief(x, z, k) * ss(0, 10, inset));
  // cap
  if (!home) {
    const c0 = A.v(Pl.x, hAt(Pl.x, Pl.z, 99), Pl.z, tone, 1, coverAt(Pl.x, Pl.z), 0);
    for (let r = 1; r <= K + 1; r++) for (let i = 0; i < n; i++) {
      const [ex, ez] = E[i], dx = ex - Pl.x, dz = ez - Pl.z, l = Math.hypot(dx, dz) || 1, lip = Math.min(1.5, l * 0.1);
      const f = r > K ? 1 : (1 - (1 - r / K) ** 1.3) * (1 - lip / l), x = Pl.x + dx * f, z = Pl.z + dz * f, inset = (1 - f) * l, y = r > K ? top - 0.7 : hAt(x, z, inset);
      A.v(x, y, z, tone * (r > K ? 0.8 : 0.9 + 0.2 * vn(x * 0.1, z * 0.1)) * (0.92 + 0.1 * clamp(y - top, -1, 2)), r > K ? 0.8 : 1, coverAt(x, z) + (r >= K ? 0.2 : 0), r > K ? 1 : ss(1.2, 2.6, y - top) * 0.5);
    }
    for (let i = 0; i < n; i++) { const m = (i + 1) % n; A.i.push(c0, c0 + 1 + m, c0 + 1 + i); for (let r = 1; r <= K; r++) { const a = c0 + 1 + (r - 1) * n + i, b = c0 + 1 + (r - 1) * n + m; A.i.push(a, b, a + n, b, b + n, a + n); } }
  }
  // cliff: an overhanging lip, then buttresses and ledges
  const base = S.n, W = n + 1, lipY = home ? 0.5 : 0.7;
  const fl = E.map(([x, z]) => fb(x * 0.11 + 3, z * 0.11, 3)), bt = E.map(([x, z]) => Math.max(0, gn(x * 0.05 + 20, z * 0.05)) );
  for (let j = 0; j <= rings; j++) {
    const t = (j / rings) ** 1.6, y = top - lipY - t * depth, band = Math.floor((y + 400) / 4.5), ledge = (hash1(band) - 0.5) * 1.6;
    for (let i = 0; i <= n; i++) {
      const q = i % n, [x, z] = E[q], on = Math.min(1, t * 14);
      const o = j === 0 ? 0.15 : j === 1 ? 0.5 : (fl[q] * 3.2 + ledge + bt[q] * 5 * ss(0, 0.3, t)) * on + gn(x * 0.4 + y * 0.3, z * 0.4) * 0.4 + t * t * 4 - 0.3;
      S.v(x + N[q][0] * o, y, z + N[q][1] * o, tone, clamp(0.8 + fl[q] * 0.6 + ledge * 0.15, 0.45, 1), 0, 1);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < n; i++) { const a = base + j * W + i, b = a + W; S.i.push(a, a + 1, b, a + 1, b + 1, b); }
  return { E, N, hAt };
}

/** Builds the broken tableland. Returns the fracture with each plate's outline and surface. */
export async function tableland(O, { top = 0, main = true, floor = {}, paint } = {}) {
  const { W, L, R } = O, hi = O.hi, q = hi ? 1 : 1.6;
  const fm = main ? floorMat('ground', 'cracked', paint, { ca: [0.95, 0.93, 0.92], cb: [0.6, 0.58, 0.58], rough: 1.3, stain: [0.72, 0.66, 0.62], ...floor }) : null;
  const [gm, lm, cm] = await Promise.all([fm, landMat({ a: 'ground', b: 'cracked', ca: floor.ca || [0.95, 0.93, 0.92], cb: floor.cb || [0.6, 0.58, 0.58], ...ROCK, tile: main ? 6 : 12, rtile: 14, big: true, fog: main ? 0.9 : 1.1, slope: [0.5, 0.7], ...(main ? {} : { air: 3, cb: [0.62, 0.6, 0.56] }) }),
    landMat({ solid: true, ...ROCK, rtile: 14, slope: [2, 3], deep: [top, 62, main ? 12 : 16], top: [0.07, 0.08, 0.03], topK: 0.5 })]);
  const reach = main ? (hi ? 700 : 550) : hi ? 1000 : 800;
  const F = fracture(L.seed + (main ? 0 : 50), main ? { home: L.hx + 3, size: 78, reach, gap: 10 } : { size: 95, reach, gap: 14, grow: 1 });
  const A = new Acc(), S = new Acc();
  for (const Pl of F.plates) {
    const near = Pl.d < (main ? 170 : 300), y = Pl.home ? 0 : top + R.range(-1.5, 1.5) + (Pl.d > 300 ? R.range(-3, 5) : 0), k = (R() < 0.3 ? 0.4 : R.range(0.8, 1.8)) * (main ? 1 : 1.5);
    const g = Pl.home ? plate(A, S, Pl, 0, { step: 1.6 * q, rings: hi ? 18 : 10, wobble: 1.2, round: 10, home: true, keep: L.hx + 1.5 })
      : plate(A, S, Pl, y, { step: (near ? 3 : 8 + Pl.d / 60) * q, rings: near ? (hi ? 12 : 7) : 4, K: near ? (hi ? 9 : 5) : 3, wobble: 3, round: near ? 9 : 14, tone: R.range(0.88, 1.06), k });
    Object.assign(Pl, { y, E: g.E, N: g.N, hAt: g.hAt, near });
    if (Pl.home) {
      W.edge = edgeOf(0, 0, g.E);
      // the home cap, finely divided so that its rim can crumble
      const pos = [0, 0, 0], uv = [0, 0], c = [1, 1, 1], sp = [0.3], idx = [], n = g.E.length, KK = hi ? 22 : 12;
      for (let r = 1; r <= KK + 1; r++) for (let i = 0; i < n; i++) {
        const [ex, ez] = g.E[i], l = Math.hypot(ex, ez), f = r > KK ? 1 : (r / KK) * (1 - 1.3 / l), x = ex * f, z = ez * f, e = Math.hypot(x, z) - L.hx;
        const yy = r > KK ? -0.5 : e > 0.5 ? ss(0.5, 4, e) * (fb(x * 0.2, z * 0.2, 2) * 0.35 - 0.05) : 0;
        pos.push(x, yy, z); uv.push(x / 5, z / 5); const d = r > KK ? 0.75 : 0.92 + 0.16 * vn(x * 0.15, z * 0.15); c.push(d, d, d); sp.push(paint.at(0, x, z));
      }
      for (let i = 0; i < n; i++) { const m = (i + 1) % n; idx.push(0, 1 + m, 1 + i); for (let r = 1; r <= KK; r++) { const a = 1 + (r - 1) * n + i, b = 1 + (r - 1) * n + m; idx.push(a, b, a + n, b, b + n, a + n); } }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); G.setAttribute('splat', new THREE.Float32BufferAttribute(sp, 1)); G.setIndex(idx); G.computeVertexNormals();
      const m = new THREE.Mesh(G, gm); m.receiveShadow = true; W.add(m); O.paint = paint; W.groundTex = 'ground';
    }
  }
  const caps = new THREE.Mesh(A.geo(), lm); caps.receiveShadow = main; W.add(caps); W.add(new THREE.Mesh(S.geo(), cm));
  O.K.mist(W, top - 34, 2400, 0.35, 0.006, 0.35); O.K.mist(W, top - 55, 2400, 0.6, 0.004, 0.2);
  const fl = new THREE.Mesh(new THREE.CircleGeometry(1600, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0c0a09 })); fl.position.y = top - 70; W.add(fl);
  // beyond the last plates: unbroken land, then worn highlands on one horizon
  const hz = await landMat({ a: 'ground', b: 'cracked', ca: [0.9, 0.88, 0.88], cb: [0.6, 0.58, 0.58], ...ROCK, tile: 20, rtile: 40, big: true, fog: 0.55, haze: [top, 80, 0.4] });
  const side = R() * TAU;
  ringLand(O, hz, (x, z, r) => { const a = Math.atan2(z, x), m = ss(-0.2, 0.8, Math.cos(a - side)); return top - 3 + ss(reach, reach + 500, r) * (8 + 20 * fb(x * 0.003, z * 0.003)) + ss(reach + 300, 1900, r) * (10 + 120 * m) * upland(x * 0.0014, z * 0.0014, O.seed, 5); }, { r0: reach - 120, r1: 2100, cover: (x, z) => coverAt(x * 0.2, z * 0.2) });
  return F;
}

export const onPlate = (R, Pl, lo = 0.1, hi = 0.85) => { const i = Math.floor(R() * Pl.E.length), [ex, ez] = Pl.E[i], f = R.range(lo, hi), x = lerp(Pl.x, ex, f), z = lerp(Pl.z, ez, f); return [x, Pl.hAt(x, z, (1 - f) * Math.hypot(ex - Pl.x, ez - Pl.z)), z]; };

/** Worn stubs that were walls once, half swallowed by crem. */
function oldWorks(O, g, R, s = 1) {
  const n = R.int(3, 6);
  for (let i = 0; i < n; i++) { const a = (i / n) * 2.5; g.in(Math.cos(a) * 7 * s, -0.5, Math.sin(a) * 7 * s, -a, g => crag(g, { r: 1.6 * s, h: R.range(1.5, 5) * s, sx: 0.7, sz: 2.2, top: 0.75, seed: R.int(1, 999), seg: 10, rings: 7, beds: 1.2, rough: 0.15, skirt: 0.5 })); }
}

/** Life and landmarks on the surrounding plates. */
export function populate(O, F, { reach = 280, k = 1, war = false } = {}) {
  const { R, B } = O; let laid = 0, works = 0;
  for (const c of F.chasms) {
    const A = F.plates[c.a], Bp = F.plates[c.b], home = A.home;
    if (c.len < 14 || Math.hypot(c.x, c.z) > reach * 0.85 || R() > (home ? 0.5 : 0.22) || (home && laid++ > 2)) continue;
    const len = c.gap + 12, y = Math.max(A.y, Bp.y) + 0.25, ry = Math.atan2(c.nx, c.nz);
    if (!home && R() < 0.4) { // a permanent span on trestles
      const g = O.far.at(c.x, y + 0.3, c.z, ry, 1); g.box('planks', 4, 0.4, len + 4, 0, -0.4, 0, '#a08870', { bev: 0 });
      for (const s of [-1, 1]) { g.box('wood', 0.15, 0.15, len + 4, s * 2, 1, 0, '#8a7058', { bev: 0 }); for (let z = -len / 2; z <= len / 2; z += 3) g.box('wood', 0.15, 1.1, 0.15, s * 2, 0, z, '#8a7058', { bev: 0 }); g.beam('wood', [s * 1.6, -0.4, 0], [s * 1.6, -7, -c.gap / 2 - 1], 0.35, 0.35, '#7a6450'); g.beam('wood', [s * 1.6, -0.4, 0], [s * 1.6, -7, c.gap / 2 + 1], 0.35, 0.35, '#7a6450'); }
      for (const e of [-1, 1]) g.box('stone', 5.5, 4, 4, 0, -4.2, e * (len / 2 + 1), '#a09888', { bev: 0 });
    } else B.add('bridge', c.x, y, c.z, ry + R.range(-0.12, 0.12), [1.2 * k, 1.2 * k, len / 12]);
    if (home) O.taken.push([c.x - c.nx * (c.gap / 2 + 3), c.z - c.nz * (c.gap / 2 + 3), 4]);
  }
  for (const Pl of F.plates) {
    if (Pl.home || Pl.d > reach) continue;
    const lodF = Pl.d > 130 || !O.hi, g = Pl.d < 75 ? O.g : O.far;
    // shelves and knuckles of harder rock
    const nk = R.int(0, 3);
    for (let i = 0; i < nk; i++) {
      const [x, y, z] = onPlate(R, Pl, 0.1, 0.7), big = R() < 0.18, r = R.range(2.5, 6) * (big ? 1.3 : 1) * k;
      crag(g.at(x, y - 0.8, z, R() * TAU), { r, h: (big ? R.range(4, 9) : R.range(1, 2.6)) * k, sx: R.range(1.4, 3), sz: 0.8, top: R.range(0.7, 0.95), crown: r * 0.08, pow: 2, seed: R.int(1, 9999), seg: lodF ? 10 : 18, rings: lodF ? 6 : 10, beds: R.range(0.8, 1.6), skirt: 0.25, sink: 2, cuts: 5 });
      if (!lodF) for (let j = 0; j < 5; j++) { const [dx, dz] = polar(R() * TAU, r * R.range(1.2, 2.2)); strew(O, 'stoneF', q => P.stoneT(q + 4), 3, x + dx, z + dz, R.range(0.5, 1.3), { y: y - 0.3, c: grey(R) }); }
    }
    if (works < 4 && Pl.d > 90 && R() < 0.3) { works++; const [x, y, z] = onPlate(R, Pl, 0, 0.4); oldWorks(O, O.far.at(x, y, z, R() * TAU), R, R.range(1, 1.8) * k); }
    if (R() < 0.1 && Pl.d > 150) { const [x, y, z] = onPlate(R, Pl, 0, 0.5); crag(O.far.at(x, y - 2, z, R() * TAU), { r: R.range(9, 15), h: R.range(12, 26), sx: 1.6, top: R.range(0.4, 0.7), seed: R.int(1, 999), seg: 14, rings: 14, beds: 4, sink: 4 }); }
    // colonies of rockbud gathered in the lee of things
    const nc = Math.round((lodF ? 2 : 6) * O.k);
    for (let i = 0; i < nc; i++) { const [cx, , cz] = onPlate(R, Pl, 0.1, 0.85); for (let j = 0; j < (lodF ? 4 : 6); j++) { const x = cx + R.range(-5, 5), z = cz + R.range(-5, 5); strew(O, 'budF', q => P.budT(q, true, true), 3, x, z, R.range(1.2, 2.6) * k, { y: Pl.hAt(x, z, 8) - 0.1, c: grey(R, 0.8, 1.1), keep: true }); } }
    if (war && Pl.d < 160 && R() < 0.5) { const [x, y, z] = onPlate(R, Pl, 0.3, 0.7); for (let i = 0; i < 3; i++) P.standard(O.far.at(x + i * 5 + R() * 3, y - 0.3, z + R.range(-5, 5), R() * 3), R.pick(['#2a3a5c', '#34483a', '#5e2620']), { h: 5, w: 1.2, len: 2.4, ph: R(), key: i % 2 ? 'rag' : 'flag', lean: R.range(-0.2, 0.2) }); }
  }
  // needles of rock left standing in the wider chasms
  let needles = 0;
  for (const c of F.chasms) { const d = Math.hypot(c.x, c.z); if (c.gap < 13 || d > reach * 1.3 || d < 70 || R() > 0.35 || needles > 14) continue; needles++; const y = F.plates[c.a].y; crag(O.far.at(c.x, y - 45, c.z, Math.atan2(c.nx, c.nz)), { r: c.gap * 0.22, h: 45 + R.range(-6, 8), sx: 1.8, top: 0.6, seed: needles * 7, seg: 10, rings: 12, beds: 5, skirt: 0.2 }); }
  O.g.at(0, 0, 0);
}

/** The crumbling margin of the home plate. */
export function margin(O, F, { war } = {}) {
  const { R, L } = O, H = F.plates[0];
  for (let i = 0; i < H.E.length; i++) {
    const [x, z] = H.E[i], l = Math.hypot(x, z), room = l - L.hx; if (room < 1.5 || !O.free(x * 0.95, z * 0.95, 1)) continue;
    const clump = vn(i * 0.15, O.seed);
    if (R() < 0.5 * O.k * (0.4 + clump)) { const f = 1 - R.range(0.3, 1.6) / l; strew(O, 'stone', P.stoneT, 4, x * f, z * f, R.range(0.25, 0.7) * Math.min(1.5, room / 2), { y: -0.1, c: grey(R), sy: 0.8 }); }
    if (room > 4.5 && clump > 0.62 && i % 5 === 0) { const f = (L.hx + 2.5 + (room - 2.5) * 0.4) / l; if (O.claim(x * f, z * f, 3)) crag(O.g.at(x * f, -0.4, z * f, -Math.atan2(z, x) + Math.PI / 2), { r: Math.min(2.2, room * 0.3), h: R.range(0.8, 2.2), sx: 2, top: 0.7, seed: i, seg: 14, rings: 6, beds: 0.8, skirt: 0.4 }); }
    // vines trailing over the lip
    if (!war && clump < 0.4 && R() < 0.5 * O.k) { const [nx, nz] = H.N[i]; for (let v = 0; v < 4; v++) { const o = R.range(-1, 1), len = R.range(1.5, 6), px = x - nz * o + nx * 0.75, pz = z + nx * o + nz * 0.75; O.low.at(0, 0, 0); const pts = Array.from({ length: 6 }, (_, j) => { const t = j / 5, w = 0.12 * (1 - t * 0.7); const cx = px + nx * (0.2 + t * 0.6) + Math.sin(t * 5 + v) * 0.15, cz = pz + nz * (0.2 + t * 0.6); return [[cx - nz * w, -0.2 - t * len, cz + nx * w], [cx + nz * w, -0.2 - t * len, cz - nx * w]]; }); O.low.grid('vine', pts, R.pick(['#4e5e2a', '#5e6a30', '#6a5a30']), { uv: (a, j) => [0.1, j / 5] }); } }
  }
  O.g.at(0, 0, 0);
}

export async function plains(O) {
  const { W, L, R } = O; W.style = { fog: 0.8 };
  await Promise.all([ready(O, { ...ROCK, top: [0.2, 0.15, 0.11], topK: 0.3 }), Fl.grow(O)]);
  const paint = paintFor(O, (x, z, o) => {
    const d = Math.hypot(x, z), n = fb(x * 0.05 + O.seed, z * 0.05, 4);
    // wind-scoured streaks run east to west
    const streak = fb(x * 0.02 + 5, z * 0.16, 3);
    o[0] = clamp(ss(0.0, 0.35, n + streak * 0.4) * 0.85 + ss(L.hx - 4, L.hx + 4, d) * 0.3, 0, 1);
    o[1] = clamp(ss(0.15, 0.5, -streak + fb(x * 0.1, z * 0.1, 2) * 0.6) * 0.5, 0, 1);
  });
  for (const s of L.solids) { paint.blot(1, s.x - s.r, s.z, s.r * 1.6, 0.7, { sx: 1.8 }); paint.blot(3, s.x, s.z, s.r * 1.5, 0.5); }
  const F = await tableland(O, { paint });
  populate(O, F); margin(O, F);
  boulders(O); looseStones(O);
  for (const s of O.take('chrysalis')) { P.chrysalis(O.g.at(s.x, 0, s.z, s.ry), R); O.foot(s.x, s.z, 2.1, 2.6, s.ry, 0.65, true); }
  O.take('rockbud', 'grass');
  // growth shelters in the lee (west) of every boulder and gathers toward the rim
  buds(O, { n: L.solids.length * 2, per: 7, pick: i => { const s = L.solids[i >> 1]; return [s.x - s.r - 1.2, s.z + R.range(-1.5, 1.5)]; }, inner: 0.95 });
  const on = (x, z) => Math.hypot(x, z) < W.edge(Math.atan2(z, x)) - 1.2;
  buds(O, { n: 30, per: 5, r0: 8, r1: 40, inner: 0.85, mask: (x, z) => (on(x, z) ? 0.45 + ss(12, 32, Math.hypot(x, z)) * 0.55 : 0) });
  for (const d of O.decor('rockbud', 'grass')) if (O.open(d.x, d.z, 0.5)) strew(O, `budtrue${!O.hi}`, q => P.budT(q, true, !O.hi), 4, d.x, d.z, d.s * (d.model === 'grass' ? 0.6 : 0.9), { sink: 0.05, sy: 0.8, keep: true });
  // grass in the cracks around each colony
  const tufts = (x, z, n, s) => { for (let i = 0; i < n; i++) { const [dx, dz] = polar(R() * TAU, R.range(0.3, 2.2) * s), px = x + dx, pz = z + dz; if (!on(px, pz) || !O.open(px, pz, 0)) continue;
    strew(O, 'pturf', q => Fl.turfT(q, Fl.GRASS, 5, 0.3), 2, px, pz, R.range(0.7, 1.3), { sink: 0, c: mixc([0.95, 0.95, 0.75], [1.25, 1.05, 0.7], R()) }); } };
  for (const s of L.solids) tufts(s.x - s.r, s.z, 14 * O.q.grass + 4, 1.5);
  for (const d of O.decor('rockbud', 'grass')) tufts(d.x, d.z, 6 * O.q.grass + 2, 1);
  for (let i = 0; i < 40; i++) { const [x, z] = polar(R() * TAU, R.range(8, 38)); tufts(x, z, 8 * O.q.grass + 2, 1.3); }
  gravel(O, { n: 1000, r: 40, slabs: 0.08, mask: (x, z) => (Math.hypot(x, z) > W.edge(Math.atan2(z, x)) - 1 ? 0 : 0.5 + 0.5 * (1 - paint.at(0, x, z))) });
  // spent arrows from the last assault
  clusters(O, 2, 3, 2, () => polar(R() * TAU, R.range(24, 30)), (x, z) => { if (O.open(x, z)) strew(O, 'arrow', P.arrowT, 2, x, z, 1, { sink: 0 }); });
}
