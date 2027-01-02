// Wild country, villages and the floor of the chasms.
import * as THREE from './three.js';
import { fb, gn, vn, ss, clamp, lerp, tint, mixc, curve } from './out-kit.js';
import { layLand, landMat, floorMat, crag, escarp, Paint } from './out-land.js';
import { DRESS } from '../core/dress.js';
import * as P from './out-props.js';
import * as F from './out-flora.js';
import { wareMats } from './out-mats.js';
import { cottage, house, shellHut, stall, STYLES } from './out-build.js';
import { TAU, face, polar, ready, country, paintFor, around, anywhere, clusters, gravel, buds, boulders, looseStones, strew, grey, stacks, outcrops } from './out-field.js';

// ------------------------------------------------------------------ shared planting
/**
 * Ground cover wherever `dens(x, z)` allows. Each kind keeps to drifts of its own, and what grows
 * where people fight stays below the knee.
 */
export function meadow(O, dens, { n = 5000, r = 60, h = 0.45, c = [1, 1, 1], dry = [1.15, 1.05, 0.85], tall = 0.15, bloom = 0, arid = 0, blooms = [[1.0, 0.98, 0.95], [1.15, 1.0, 0.6], [0.95, 0.8, 1.05]] } = {}) {
  const { R } = O, N = Math.round(n * O.q.grass * (O.hi ? 1.1 : 0.7)), per = O.hi ? 8 : 5, H = Math.round(clamp(h * 0.62, 0.16, 0.3) * 50) / 50;
  const put = (fam, cell, cnt, hh, sp, x, z, s, cc) => { const k = fam === 'sward' && R() < 0.5 ? 1 : 0; O.put(`${fam}${k}-${hh}`, F.coverT(k, cell, cnt, hh, sp), x, O.h(x, z), z, R() * TAU, s, cc); };
  for (let i = 0; i < N; i++) {
    const a = R() * TAU, d = r * R() ** 0.7, x = Math.cos(a) * d, z = Math.sin(a) * d; let k = dens(x, z); if (k <= 0.02) continue;
    const clump = vn(x * 0.45 + 11, z * 0.45), kind = vn(x * 0.11 + 5, z * 0.11), parched = clamp(ss(0.5, 0.8, vn(x * 0.07 + 3, z * 0.07)) + arid, 0, 1);
    k *= 0.3 + 1.0 * ss(0.3, 0.7, clump); if (R() > k) continue;
    const out = ss(-8, 6, O.out(x, z)), cc = mixc(c, dry, parched).multiplyScalar(R.range(0.85, 1.08)), s = R.range(0.8, 1.25) * (0.65 + 0.35 * Math.min(1, k)) * (0.85 + 0.35 * out);
    const u = R();
    if (u < bloom * ss(0.55, 0.75, vn(x * 0.15, z * 0.15 + 7)) * 3) put('posy', F.POSY, 3, 0.3, 0.5, x, z, s, blooms[Math.floor(vn(x * 0.1, z * 0.1) * 9) % blooms.length]);
    else if (u > 1 - tall * (0.3 + out) * ss(0.4, 0.7, 1 - kind) * 2) put('seed', F.SEED, 4, 0.34, 0.6, x, z, s * (0.8 + 0.4 * out), cc);
    else if (parched > 0.55 && R() < 0.7) R() < 0.5 ? put('straw', F.STRAW, per, H, 0.7, x, z, s, c) : put('tussock', F.TUSSOCK, 2, 0.3, 0.5, x, z, s, c);
    else if (kind > 0.66 && R() < 0.4) put('herb', F.HERB, 4, 0.24, 0.6, x, z, s, cc);
    else if (kind < 0.4 && R() < 0.25) put('tussock', F.TUSSOCK, 2, 0.3, 0.5, x, z, s, cc);
    else put('sward', F.SWARD, per, H, 0.7, x, z, s, cc);
    if (O.hi && R() < 0.06) { const q = kind > 0.6 ? F.CLOVER : F.MAT; O.put('mat' + q, F.matT(0, q), x, O.h(x, z) - 0.03, z, R() * TAU, R.range(0.8, 1.3), cc); }
  }
}
/** Plants one tree; those near the arena cast shadows. */
export function plant(O, kind, x, z, s = 1, o = {}) {
  const { R } = O, d = Math.hypot(x, z), near = d < (o.near || 62), lod = near && O.hi ? 0 : 1, k = Math.floor(R() * 2);
  // Rosharan trees all lean away from the storms
  const ry = o.ry ?? (kind === 'shin' || kind === 'palm' ? R() * TAU : Math.PI + R.range(-0.5, 0.5));
  const one = lod && O.q.cascades?.length > 2; O.put(`tree-${kind}${k}-${lod}${near && !one ? 'n' : 'f'}`, F.treeT(kind, k, lod), x, (o.y ?? O.h(x, z)) - 0.1, z, ry, s, o.c || grey(R, 0.85, 1.1), { shadow: near, keep: true, receive: near });
  if (near) O.foot(x, z, 0.6 * s, 0.6 * s, 0, 0.5, true);
}
export function woods(O, kinds, n, e0, e1, { s = [0.8, 1.4], grove = 0.02, gap = 0.45, skip, c } = {}) {
  const { R } = O; let left = Math.round(n * Math.max(0.5, O.k));
  for (let t = 0; t < n * 8 && left > 0; t++) {
    const a = R() * TAU, e = lerp(e0, e1, R() ** 1.5), x = Math.cos(a) * (O.L.hx + e), z = Math.sin(a) * (O.L.hz + e);
    if (vn(x * grove + O.seed, z * grove) < gap || skip?.(x, z) || !O.claim(x, z, 2.2)) continue;
    left--; plant(O, R.pick(kinds), x, z, R.range(...s) * (1 + e / 400), { c: c && tint(c, R.range(0.85, 1.1)) });
  }
}
export function undergrowth(O, { bush = 60, fern = 0, ros = 0, shale = 0, frill = 0, creep = 0, e0 = 0, e1 = 50, mask = () => 1, c = [1, 1, 1], cell = F.LEAF } = {}) {
  const { R, L } = O, pick = (a, b) => () => polar(R() * TAU, L.hx + lerp(a, b, R() ** 1.4)), ok = (x, z) => R() < mask(x, z) && O.free(x, z, 0.3) && O.open(x, z, 0.3);
  const q = v => Math.round(v * O.k);
  clusters(O, q(bush / 3), 3, 2.5, pick(e0 + 1, e1), (x, z) => { if (!ok(x, z) || O.out(x, z) < e0) return; const lod = Math.hypot(x, z) > 55 || !O.hi ? 1 : 0; strew(O, `bush${lod}${cell}`, k => F.bushT(k, lod, cell), 2, x, z, R.range(0.7, 1.6), { c: tint(c, R.range(0.8, 1.1)), shadow: !lod, keep: true }); });
  clusters(O, q(fern / 5), 5, 2.5, pick(e0 - 3, e1 * 0.6), (x, z) => { if (!ok(x, z)) return; const inn = O.out(x, z) < 0, lod = O.hi ? 0 : 1; strew(O, 'fern' + lod, k => F.fernT(k, lod), 2, x, z, R.range(0.7, 1.3) * (inn ? 0.5 : 1), { c: tint(c, R.range(0.8, 1.1)) }); });
  clusters(O, q(ros / 4), 4, 2, pick(-14, 20), (x, z) => { if (ok(x, z)) strew(O, 'ros', F.rosetteT, 3, x, z, R.range(0.6, 1.2) * (O.out(x, z) < 0 ? 0.7 : 1), { sink: 0 }); });
  clusters(O, q(shale / 3), 3, 2, pick(e0, 25), (x, z) => { if (ok(x, z) && O.out(x, z) > -1) strew(O, 'shale' + !O.hi, k => P.shaleT(k, !O.hi), 3, x, z, R.range(0.7, 1.5)); });
  clusters(O, q(frill / 4), 4, 2, pick(e0 - 4, 25), (x, z) => { if (ok(x, z)) strew(O, 'frill' + !O.hi, k => F.frillT(k, !O.hi), 4, x, z, R.range(0.6, 1.3) * (O.out(x, z) < 0 ? 0.55 : 1), { sink: 0.02 }); });
  clusters(O, q(creep / 5), 5, 2.5, pick(-L.hx + 6, 15), (x, z) => { if (ok(x, z)) strew(O, 'creep', F.creepT, 2, x, z, R.range(0.8, 1.6), { c: tint(c, R.range(0.8, 1.05)), sink: 0 }); });
}
/** Swaps the layout's trees and loose plants for grown ones. */
export function replant(O, kinds, { s = 1, c } = {}) {
  for (const t of O.take('tree', 'tree2')) { const kind = kinds[(t.model === 'tree2' ? 1 : 0) % kinds.length]; plant(O, kind, t.x, t.z, s * (t.model === 'tree2' ? 0.9 : 1.05), { c }); for (let i = 0; i < 6 * O.k; i++) { const [dx, dz] = polar(O.R() * TAU, O.R.range(0.8, 2.2)); strew(O, 'rootturf', k => F.turfT(k, F.GRASS, 6, 0.35), 2, t.x + dx, t.z + dz, O.R.range(0.8, 1.3), { sink: 0 }); } }
  O.take('grass', 'rockbud', 'shalebark', 'frillbloom');
  for (const d of O.decor('rockbud', 'shalebark', 'frillbloom')) {
    if (d.model === 'rockbud') strew(O, `budtrue${!O.hi}`, q => P.budT(q, true, !O.hi), 4, d.x, d.z, d.s * 0.8, { sink: 0.05, sy: 0.8, keep: true });
    else if (d.model === 'shalebark') strew(O, 'shale' + !O.hi, k => P.shaleT(k, !O.hi), 3, d.x, d.z, d.s * 0.6);
    else strew(O, 'frill' + !O.hi, k => F.frillT(k, !O.hi), 4, d.x, d.z, d.s * 0.55, { sink: 0.02 });
  }
}

// ------------------------------------------------------------------ wilds
const WILDS = {
  wilds: { a: 'trail', b: 'sward', cover: 0.47, amp: 16, trees: ['stump', 'spread', 'scrub'], n: 150, turf: 7000, bush: 90, fern: 15, arid: 0.15, ros: 80, shale: 20, creep: 12, buds: 22, crag: 10, green: [0.07, 0.09, 0.03] },
  barren: { a: 'ground', b: 'cracked', cb: [0.6, 0.58, 0.58], cover: 0.4, amp: 18, trees: ['scrub'], n: 14, turf: 900, tc: [1.3, 1.05, 0.7], dryOnly: true, bush: 14, ros: 70, shale: 16, buds: 40, crag: 22, step: 4 },
  snow: { a: 'bedrock', b: 'snow', ca: [0.9, 0.95, 1.05], cb: [1, 1, 1], cover: 0.85, amp: 14, trees: [], n: 0, turf: 0, crag: 16, snow: true },
  forest: { a: 'litter', b: 'sward', ca: [1.1, 1.05, 1.0], cb: [0.8, 0.92, 0.8], cover: 0.55, amp: 14, trees: ['tall', 'stump', 'tall', 'spread'], n: 320, gap: 0.2, turf: 4500, tc: [0.85, 1.0, 0.8], bush: 160, fern: 200, creep: 15, frill: 20, crag: 4, green: [0.05, 0.08, 0.03], fog: 1.6 },
  jungle: { a: 'turf', b: 'litter', ca: [0.8, 0.98, 0.78], cb: [0.9, 0.88, 0.85], cover: 0.3, amp: 18, trees: ['palm', 'tall', 'palm', 'spread'], n: 280, gap: 0.2, turf: 5000, tc: [0.8, 1.1, 0.75], bush: 180, fern: 240, frill: 120, shale: 60, creep: 15, crag: 5, green: [0.04, 0.09, 0.03], fog: 2, cell: F.BROAD, lush: true },
  meadow: { a: 'turf', b: 'trail', ca: [1, 1.03, 1], cb: [0.95, 0.95, 0.95], cover: 0.1, amp: 12, trees: ['shin', 'shin'], n: 130, turf: 11000, th: 0.4, tc: [1.0, 1.04, 0.95], bloom: 0.06, bush: 70, cell: F.BROAD, crag: 0, shin: true },
};

export async function wilds(O) {
  const { W, L, R } = O, kind = WILDS[O.kind] ? O.kind : 'wilds', K = WILDS[kind];
  W.style = { vol: 1.3, fog: K.fog || 0.9 };
  const rockC = K.snow ? '#6e7480' : K.shin ? '#7a7670' : '#85705c';
  await Promise.all([ready(O, { cr: rockC, top: K.snow ? [0.7, 0.74, 0.82] : K.green || [0.16, 0.13, 0.1], topK: K.snow ? 1 : K.green ? 0.7 : 0.3 }), grow(O)]);
  const green = !K.dryOnly && !K.snow;
  // a trodden way through
  const wa = R() * TAU, wc = Math.cos(wa), ws = Math.sin(wa), way = (x, z) => { const al = x * wc + z * ws; return Math.abs(-x * ws + z * wc - 6 - gn(al * 0.025, 3.3) * 14); };
  const cover = (x, z) => {
    const n = fb(x * 0.045 + O.seed, z * 0.045, 4) + fb(x * 0.2, z * 0.2, 2) * 0.25, e = O.out(x, z);
    if (K.shin) return clamp((1 - ss(0.8, 2.2, way(x, z))) + ss(0.28, 0.45, n) * 0.85, 0, 1);
    if (K.lush) return clamp((1 - ss(1, 3, way(x, z))) * 0.9 + ss(0.2, 0.5, n), 0, 1);
    if (K.snow) return 0.55 + ss(-0.4, -0.1, n);
    return clamp(ss(-0.1, 0.2, n + (K.cover - 0.5) * 1.5 + (green ? ss(-10, 20, e) * 0.4 - (1 - ss(1, 3.5, way(x, z))) * 0.6 : 0)), 0, 1);
  };
  const grassy = K.shin || K.lush ? (x, z) => 1 - cover(x, z) : green ? cover : (x, z) => ss(0.55, 0.75, vn(x * 0.1, z * 0.1)) * 0.5;
  const paint = paintFor(O, (x, z, o) => { o[0] = cover(x, z); o[1] = green && !K.shin ? (1 - ss(0.5, 2.5, way(x, z))) * 0.35 : ss(0.2, 0.6, fb(x * 0.1, z * 0.1, 2)) * 0.3; if (green) o[3] = grassy(x, z) * 0.2; });
  if (green && !K.shin) for (const s of L.solids) paint.blot(0, s.x - 1, s.z, s.r + 2.5, 0.95);
  const h = country(O, { flat: 3, rise: 50, amp: K.amp, far: K.snow ? 300 : 320, mount: K.snow ? 420 : K.shin ? 220 : 250, step: K.step || 0, f: K.shin ? 0.008 : 0.013,
    shape: K.snow ? (x, z, y) => y * (1 - 0.9 * (1 - ss(160, 320, Math.hypot(x + 170, z + 480)))) : undefined });
  const gc = K.shin || K.lush;
  await layLand(O, { h, paint, floor: { a: K.a, b: K.b, ca: K.ca, cb: K.cb, stain: [0.7, 0.64, 0.58], tile: K.a === 'ground' ? 5 : 3.2, lush: K.shin ? 1 : kind === 'wilds' ? 2 : 0 },
    land: { cr: rockC, fog: K.fog ? 0.8 : 0.6, haze: [0, 140, 0.35], snow: K.snow ? [-60, 1] : [240, 0.9], rtile: 16 },
    cover: (x, z, y, ny) => (gc ? 0.15 + fb(x * 0.01, z * 0.01, 2) * 0.5 : K.snow ? 1 : green ? 0.75 + fb(x * 0.01, z * 0.01, 2) * 0.6 - ss(80, 200, y) : 0.4 + fb(x * 0.02, z * 0.02, 2)) });
  if (K.snow) {
    W.style.fog = 0.6; W.dressAs = { ...DRESS.wilds, floor: ['steps', 'crack'], flat: ['pebble'], pile: ['rubble'], age: [0.3, 0.8, 0, 0.5], dust: '#d8e0f0' };
    const Mk = await import('./out-marks.js'); await Mk.markMats(O); Mk.urithiru(O.far.at(-170, 10, -480, 0.35, 1.4), { lo: true });
  }
  boulders(O); looseStones(O);
  if (K.trees.length) replant(O, K.trees, { s: kind === 'forest' || K.lush ? 0.85 : 1 }); else O.take('grass');
  const clear = (x, z) => way(x, z) < 5;
  // laits: shelves of rock with life crowded in their lee
  if (!K.shin && !K.snow) for (let i = 0; i < (K.crag > 8 ? 6 : 3); i++) {
    const a = (i / 6) * TAU + R() * 0.7, r0 = L.hx + R.range(14, 40), span = R.range(0.35, 0.7), n = 20;
    const path = Array.from({ length: n }, (_, j) => polar(a + (span * j) / (n - 1), r0 + gn(j * 0.2, i * 3) * 5));
    if (path.some(([x, z]) => clear(x, z))) continue;
    escarp((r0 < 60 ? O.g : O.far).at(0, 0, 0), path, { h: R.range(4, 10), d: 7, seed: i + O.seed, base: (x, z) => O.h(x, z), beds: 1.6, rows: O.hi ? 9 : 6, topRock: green ? 0 : 0.7 });
    for (const [x, z] of path) { O.taken.push([x * 1.06, z * 1.06, 5]); if (K.trees.length && R() < 0.5 * O.k) { const f = 1 - R.range(3, 7) / r0; if (green) strew(O, 'bush0' + (K.cell || 0), k => F.bushT(k, O.hi ? 0 : 1, K.cell || 0), 2, x * f, z * f, R.range(0.8, 1.5), { shadow: O.hi, keep: true, tag: O.hi ? '' : 'l' }); else strew(O, 'shale' + !O.hi, k => P.shaleT(k, !O.hi), 3, x * f, z * f, R.range(1, 2)); } }
  }
  O.g.at(0, 0, 0);
  if (K.n) woods(O, K.trees, K.n, K.gap ? 3 : 6, 260, { gap: K.gap ?? 0.45, skip: clear, s: K.shin ? [0.9, 1.5] : [0.8, 1.5] });
  if (K.crag) { if (K.snow) stacks(O, 8, 60, 260, { h: [8, 22], r: [12, 22], top: [0.3, 0.6], sz: 0.75, rough: 0.4, skip: (x, z) => Math.abs(x + 0.35 * -z) < 60 && z < 0 }); else stacks(O, K.crag, 50, 260, { h: [10, 34], r: [6, 14], top: [0.3, 0.75], sz: 0.75, rough: 0.4 }); outcrops(O, 10 + K.crag, 3, 80); }
  const dens = (x, z) => (Math.abs(x) < 62 && Math.abs(z) < 62 ? (gc ? 1 - paint.at(0, x, z) : green ? paint.at(0, x, z) : grassy(x, z)) : grassy(x, z));
  if (K.turf) meadow(O, (x, z) => ss(0.35, 0.7, dens(x, z)), { n: K.turf * 1.3, h: K.th || 0.32, c: K.tc || [1.0, 1.0, 0.95], bloom: K.bloom || 0, tall: K.shin ? 0.4 : 0.2, arid: K.dryOnly ? 1 : K.arid || 0 });
  if (!K.snow) undergrowth(O, { bush: K.bush, fern: K.fern, ros: K.ros, shale: K.shale, frill: K.frill, creep: K.creep, c: K.tc || [0.85, 0.88, 0.75], cell: K.cell || F.LEAF, mask: (x, z) => (clear(x, z) ? 0 : 1) });
  if (K.buds) buds(O, { n: K.buds, per: 5, r0: 10, r1: 60 });
  gravel(O, { n: K.shin ? 150 : 700, r: 45, mask: (x, z) => (green ? 1 - dens(x, z) * 0.8 : 1) });
  if (kind === 'forest' || K.lush) around(O, 8, 2, 25, (x, z) => { const g = O.at(x, z, R() * TAU); g.tube('bark', curve([[-4, 0.3, 0], [0, 0.45, 0.3], [4, 0.25, 0]], 6), [0.45, 0.3], '#8a7c6c', 8, { cap: true }); for (let i = 0; i < 6; i++) g.in(R.range(-3, 3), 0.6, 0, 0, g => g.stamp(F.cushionT(i % 2)), 0.8); }, { r: 4 });
  if (K.lush) W.motes = { color: '#a0ffa0', n: 80, y: [0.5, 6], r: 24 };
  if (K.shin) { // field walls of a gentler land
    for (let i = 0; i < 3; i++) { const a = wa + 1 + i * 2; for (let k = 0; k < 8; k++) { const [x, z] = polar(a, 60 + k * 6); P.drystone(O.at(x, z, -a, 1, -0.1), R, 6.1, 0.9, 0.6, '#a8a49c', 1); } }
  }
}
const grow = O => F.grow(O);

// ------------------------------------------------------------------ chasms
export async function chasm(O) {
  const { W, L, R, B, K } = O, hi = O.hi;
  W.style = { fog: 1.4, vol: 1.0, volH: 30, shut: 0.5, fogK: 0.55, rays: 0.3, elev: 58, amb: 1.5 };
  const rock = { cr: '#7a6a5c', s1: [1.15, 1.02, 0.9], s2: [0.78, 0.8, 0.86] };
  await Promise.all([ready(O, { ...rock, top: [0.05, 0.065, 0.03], topK: 0.6 }), F.grow(O, { tree: { near: 1.5, sway: 0.05, lift: 0.05 } })]);
  const cx = z => { const e = Math.max(0, Math.abs(z) - 46); return Math.sign(z) * (e * e * 0.012 + Math.sin(e * 0.08) * 2); };
  // a rill wanders down the floor, widening into pools
  const rill = z => cx(z) + Math.sin(z * 0.09 + O.seed) * 3.5 + gn(z * 0.05, 1.7) * 3;
  const pool = (x, z) => { const d = Math.abs(x - rill(z)) + fb(x * 0.35, z * 0.35, 2) * 1.6, w = 2.6 * ss(0.0, 0.6, gn(z * 0.11 + O.seed, 5.5)); return w < 0.2 ? 0 : (1 - ss(w * 0.3, w + 0.6, d)) * ss(0.2, 1.2, w); };
  W.h = (x, z) => gn(x * 0.3, z * 0.3) * 0.04 + ss(8.3, 13, Math.abs(x - cx(z))) * (1.6 + fb(x * 0.2, z * 0.2, 2));
  const paint = new Paint(128, hi ? 256 : 160).fill((x, z, o) => { const e = Math.abs(x - cx(z)), p = pool(x, z); o[0] = clamp(ss(0.15, 0.5, fb(x * 0.12, z * 0.12, 3)) * 0.7 + ss(5.5, 9.5, e) * 0.6, 0, 1) * (1 - p); o[1] = ss(0.1, 0.5, fb(x * 0.2 + 4, z * 0.2, 2)) * 0.5; o[2] = p * 0.75; o[3] = ss(6, 11, e) * 0.8; });
  const [gm, cm] = await Promise.all([floorMat('mud', 'moss', paint, { tile: 4, ca: [1.05, 1.0, 0.97], cb: [0.62, 0.72, 0.58], stain: [0.6, 0.55, 0.5] }),
    landMat({ solid: true, ...rock, rtile: 10, slope: [2, 3], top: [0.045, 0.06, 0.025], topK: 0.7, strata: 1 })]);
  W.groundTex = 'mud'; O.paint = paint;
  W.add(K.mesh(K.terrain(260, hi ? 200 : 120, W.h, { tile: 4, warp: 1.6, splat: (x, z) => paint.at(0, x, z) }), gm));

  // walls: undercut at the foot, buttressed, with ledges where softer beds wore back
  const wallAt = (s, y, z) => {
    const az = Math.abs(z), pinch = az > 44 ? -Math.min(6.5, (az - 44) * 0.3) : 0;
    const by = (y + gn(z * 0.04, s * 3) * 2.5) / 5, bi = Math.floor(by), bf = by - bi;
    const bed = (vn(bi * 3.1 + s * 7, 7.7) - 0.5) * 2.2, bed2 = (vn((bi + 1) * 3.1 + s * 7, 7.7) - 0.5) * 2.2, step = (lerp(bed, bed2, ss(0.8, 1, bf)) + bf * 0.7) * ss(2, 7, y);
    const flute = fb(z * 0.13 + s * 5, y * 0.025, 3) * 2.6 * ss(0, 6, y), broad = fb(z * 0.035 + s * 9, y * 0.05, 3) * 4 * ss(0, 8, y + 2);
    const cleft = Math.max(0, 1 - Math.abs(gn(z * 0.06 + s * 11, 2.5)) * 7) * 3 * ss(1, 10, y);
    return Math.max(10.4 + pinch + step + flute + broad + cleft + y * 0.04 + gn(z * 0.7, y * 0.7) * 0.15, az < 44 ? 9.9 : 2.5);
  };
  const wx = (s, y, z) => cx(z) + s * wallAt(s, y, z);
  for (const s of [-1, 1]) {
    const nz = hi ? 260 : 150, ny = hi ? 70 : 40, pos = [], c = [], uv = [], idx = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nz; i++) {
      let z = (i / nz) * 2 - 1; z = Math.sign(z) * Math.abs(z) ** 1.3 * 120; const y = (j / ny) ** 1.5 * 66 - 1, off = wallAt(s, y, z);
      const avg = (wallAt(s, y, z - 2.5) + wallAt(s, y, z + 2.5) + wallAt(s, y + 2, z) + wallAt(s, Math.max(0, y - 2), z)) / 4;
      pos.push(cx(z) + s * off, y, z); const k = 0.75 + 0.35 * ss(0, 40, y); c.push(k, k, k, clamp((0.85 - (off - avg) * 0.35) * (0.6 + 0.4 * ss(0, 6, y)), 0.3, 1)); uv.push(0, 1);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nz; i++) { const a = j * (nz + 1) + i, b = a + nz + 1; s < 0 ? idx.push(a, b, a + 1, a + 1, b, b + 1) : idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx); G.computeVertexNormals();
    W.add(K.mesh(G, cm, true));
  }
  const g = O.g.at(0, 0, 0), lo = O.low.at(0, 0, 0);
  // curtains of vine and moss hanging from the ledges
  const greens = [[0.62, 0.78, 0.6], [0.55, 0.72, 0.65], [0.8, 0.78, 0.58], [0.6, 0.7, 0.55]];
  for (let i = 0; i < 60 * Math.max(0.5, O.k); i++) {
    const s = i % 2 ? 1 : -1, y0 = R.range(4, 26), z0 = R.range(-70, 70), n = R.int(2, 6), c = R.pick(greens);
    for (let k = 0; k < n; k++) {
      const z = z0 + (k - n / 2) * R.range(0.7, 1.2), len = R.range(2.5, 8) * (1 - Math.abs(k - n / 2) / n), w = R.range(0.8, 1.4), yy = y0 + R.range(-1, 1); let out = 1e9; const pts = [];
      for (let j = 0; j <= 5; j++) { const y = Math.max(0.3, yy - (len * j) / 5); out = Math.min(out + 0.3, wallAt(s, y, z) - 0.35, wallAt(s, y, z + w) - 0.3, wallAt(s, y, z - w) - 0.3); pts.push([cx(z) + s * out, y, z]); }
      F.strip(lo, 'flora', F.VINE, pts, [s * 0.25 * (k % 2 ? 1 : -1), 0, w], tint(c, R.range(0.8, 1.1)), { hang: true, n: [-s, 0.5, 0], ao: [0.7, 1], sw: [0, 1] });
    }
    for (let k = 0; k < n + 2; k++) { const z = z0 + R.range(-0.6, 0.6) * n, y = y0 + R.range(-0.5, 0.5), r = R.range(0.5, 0.9); F.card(lo, 'flora', F.LEAF, [wx(s, y, z) - s * 0.5, y, z], [s * 0.4, 0, r], [-s * 0.5, r * 1.6, 0], c, { mid: true, n: [-s, 0.6, 0], ao: 0.6, ao1: 1, sw: 0.2, sw1: 0.5 }); }
  }
  // long lianas swinging across the gap, and roots reaching down
  for (let i = 0; i < 9 * Math.max(0.5, O.k); i++) {
    const z = R.range(-55, 55), y = R.range(12, 30), z2 = z + R.range(-8, 8), a = [wx(-1, y, z), y, z], b = [wx(1, y + R.range(-4, 4), z2), 0, z2]; b[1] = y + R.range(-3, 3);
    const pts = Array.from({ length: 12 }, (_, j) => { const t = j / 11; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - 16 * t * (1 - t) * 0.9, lerp(a[2], b[2], t)]; });
    g.tube('bark', pts, R.range(0.05, 0.12), [1.1, 1.1, 1.0], 5);
    for (let j = 2; j < 10; j += 1) if (R() < 0.6) { const p = pts[j], l = R.range(1.5, 4); F.strip(lo, 'flora', F.VINE, [p, [p[0], p[1] - l / 2, p[2]], [p[0] + 0.2, p[1] - l, p[2]]], [0.7, 0, 0.5], R.pick(greens), { hang: true, n: [0, 1, 0.3] }); }
  }
  // boulders wedged overhead, bridges far above, and a fallen span
  for (let i = 0; i < 3; i++) { const z = -50 + i * 45 + R.range(-8, 8), w = wallAt(-1, 58, z) + wallAt(1, 58, z); B.add('bridge', cx(z) + (wallAt(1, 58, z) - wallAt(-1, 58, z)) / 2, 60, z, Math.PI / 2 + R.range(-0.2, 0.2), [1.5, 1.5, (w + 8) / 12]); }
  for (const z of [-58, 62, R() < 0.5 ? -24 : 26]) { const y = Math.abs(z) > 50 ? 16 : 30, w = wallAt(-1, y, z) + wallAt(1, y, z); g.at(cx(z), y - 4, z, R() * 3, [w * 0.42, 5, 5]); g.stamp(P.stoneT(5)); }
  { const z = R.range(-30, 30) > 0 ? 47 : -47; g.at(cx(z) + 3, 5, z, 0.4, 1, 0.9, 0.2).model('bridge'); }
  g.at(0, 0, 0);
  // knobs and fallen blocks along the walls
  for (let i = 0; i < 26 * O.k; i++) { const s = i % 2 ? 1 : -1, y = R.range(5, 35), z = R.range(-60, 60); strew(O, 'stoneW', q => P.stoneT(q + 4), 3, wx(s, y, z) + s * 0.6, z, R.range(1.2, 2.6), { y, c: grey(R) }); }
  for (let i = 0; i < 40 * Math.max(0.6, O.k); i++) { const s = R() < 0.5 ? -1 : 1, z = R.range(-70, 70), x = cx(z) + s * (Math.abs(z) > 46 ? R.range(3, 7) : R.range(10, 11.5)); strew(O, 'lrock', P.longRockT, 3, x, z, R.range(0.5, 1.1), { sink: 0.2, c: grey(R), shadow: Math.abs(z) < 45, tag: Math.abs(z) < 45 ? 'n' : 'f', ry: Math.PI / 2 + R.range(-0.5, 0.5) }); }
  boulders(O); looseStones(O);
  O.take('frillbloom', 'shalebark', 'rockbud', 'bones');
  const lodF = !hi;
  const life = (x, z, s) => { const u = R(); if (u < 0.4) strew(O, 'frill' + lodF, k => F.frillT(k, lodF), 5, x, z, s, { sink: 0.02 }); else if (u < 0.6) strew(O, 'tubes', F.tubesT, 3, x, z, s * 1.2, { sink: 0 }); else if (u < 0.8) strew(O, 'fern' + (lodF ? 1 : 0), k => F.fernT(k, lodF ? 1 : 0), 2, x, z, s * 1.2, { c: [0.7, 0.85, 0.72] }); else strew(O, 'shale' + lodF, k => P.shaleT(k, lodF), 3, x, z, s); };
  for (const d of O.decor('frillbloom', 'shalebark', 'rockbud')) life(d.x, d.z, d.s * 0.5);
  clusters(O, Math.round(60 * O.k), 6, 1.8, () => { const z = R.range(-65, 65), s = R() < 0.5 ? -1 : 1; return [cx(z) + s * R.range(7.5, 10), z]; }, (x, z) => { const e = Math.abs(x - cx(z)); if (e > 11.5 || !O.open(x, z, 0)) return; life(x, z, lerp(0.45, 1.5, ss(7, 10, e)) * R.range(0.7, 1.2)); });
  for (const s of L.solids) for (let i = 0; i < 6 * O.k; i++) { const [dx, dz] = polar(R() * TAU, s.r + R.range(0, 0.8)); if (R() < 0.5) life(s.x + dx, s.z + dz, R.range(0.35, 0.6)); else strew(O, 'cush', F.cushionT, 2, s.x + dx, s.z + dz, R.range(0.6, 1.2)); }
  // growth on ledges up the walls
  for (let i = 0, m = 0; i < 600 && m < 70 * O.k; i++) { const s = R() < 0.5 ? -1 : 1, y = R.range(2.5, 20), z = R.range(-55, 55); if (wallAt(s, y + 0.8, z) < wallAt(s, y - 0.4, z) + 0.5) continue; m++; for (let k = 0; k < 3; k++) { const zz = z + R.range(-1, 1); strew(O, 'fernW', q => F.fernT(q, 1), 2, wx(s, y, zz) - s * 0.1, zz, R.range(0.8, 1.5), { y: y - 0.2, c: [0.65, 0.8, 0.7], tilt: [0, s * 0.5], ry: 0 }); } }
  for (let i = 0; i < 400 * O.q.grass; i++) { const z = R.range(-48, 48), x = R.range(-10, 10); if (paint.at(0, x, z) > 0.55) strew(O, 'moss', k => F.turfT(k, F.GRASS, 5, 0.25), 2, x, z, R.range(0.7, 1.3), { c: [0.6, 0.75, 0.6], sink: 0 }); }
  // flood wrack: timber, bones and lost gear piled against the walls
  for (let i = 0; i < 12 * Math.max(0.6, O.k); i++) {
    const s = i % 2 ? 1 : -1, z = -40 + i * (80 / 12) + R.range(-2, 2), x = s * R.range(9.3, 10); g.at(x, W.h(x, z) - 0.1, z, R() * TAU);
    const t = i % 4;
    if (t === 0) for (let k = 0; k < 7; k++) g.beam('wood', [R.range(-1.5, 1.5), 0, R.range(-1.5, 1.5)], [R.range(-1, 1), R.range(0.3, 1.6), R.range(-1, 1)], 0.3, 0.08, tint('#8a7860', R.range(0.6, 1)));
    else if (t === 1) { for (let k = 0; k < 5; k++) P.spear(g, [R.range(-1, 1), 0, R.range(-1, 1)], [R.range(-1, 1), R.range(0.5, 1.8), R.range(-1, 1)]); P.shield(g, 0.3, 0.3, 0, 0.4, '#4a4038', -0.7, 1); P.shield(g, -0.5, 0.1, 0.5, 0.4, '#3a4458', -1.4, 2); }
    else if (t === 2) g.in(0, 0, 0, 0, g => P.carapace(g, R, { r: 1.3, c: '#5a4a50', n: 4 }));
    else { g.tube('bark', curve([[-2.5, 0.2, 0], [0, 0.5, 0.4], [2.5, 0.9, 0]], 6), [0.3, 0.15], [1.1, 1.05, 1], 7, { cap: true }); for (let k = 0; k < 4; k++) g.rod('bark', [k - 1.5, 0.5, 0.2], [k - 1 + R(), 1.5, R.range(-1, 1)], 0.08, [1.1, 1.05, 1], 4, 0.02); }
  }
  for (let i = 0; i < 500 * O.k; i++) { const z = R.range(-50, 50), x = R.range(-10, 10), e = Math.abs(x); if (R() > 0.25 + ss(4, 9, e)) continue; strew(O, e > 7 ? 'stone' : 'chip', e > 7 ? P.stoneT : P.chipT, 3, x, z, e > 7 ? R.range(0.15, 0.4) : R.range(0.06, 0.18), { c: grey(R) }); }
  g.at(0, 0, 0);
  for (let i = 0; i < 5; i++) { const z = -36 + i * 18 + R.range(-4, 4), x = R.range(-4, 4); K.beamOf(W, [x + 4, 45, z - 14], [x, 0, z], 1.5, 3.5, '#fff0d0', 0.004); }
  W.box = { x: 9.5, z: 60, h: 50 }; W.sunAz = Math.PI / 2 + 0.22;
  for (let i = 0; i < 6; i++) K.lamp(W, (i % 2 ? 1 : -1) * 8, 2, -35 + i * 14, i % 3 ? '#70ffa0' : '#60c8ff', 5, 10);
  W.motes = { color: '#80ffa0', n: 50, y: [0.3, 4], r: 14 };
}

// ------------------------------------------------------------------ villages
export async function village(O) {
  const { W, L, R, B } = O, kind = O.kind || 'village', alien = kind === 'listener', ruin = kind === 'ruin';
  W.style = { fog: 0.9 }; wareMats(O);
  await Promise.all([ready(O, { cr: '#85705c', top: alien ? [0.16, 0.13, 0.1] : [0.07, 0.09, 0.03], topK: alien ? 0.3 : 0.6 }), F.grow(O)]);
  // Highstorms come out of the east (+x): every house turns its back that way, in the lee of a ridge.
  const lanes = [R.range(2.6, 3.6), R.range(-0.5, 0.5) + (R() < 0.5 ? 1.6 : -1.6)];
  const lane = (x, z) => { let b = 1e9; for (const a of lanes) { const c = Math.cos(a), s = Math.sin(a), al = x * c + z * s; if (al > 0) b = Math.min(b, Math.abs(-x * s + z * c + gn(al * 0.04, a) * 6)); } return b; };
  const cover = (x, z) => { const e = O.out(x, z); return clamp(ss(-0.15, 0.25, fb(x * 0.06 + O.seed, z * 0.06, 3) + lerp(-0.15, 0.5, ss(-16, 10, e))) - (1 - ss(1.5, 3.5, lane(x, z))), 0, 1); };
  const h = country(O, { flat: 22, rise: 60, amp: 12, far: 320, mount: 220, shape: (x, z, y, e) => y + (alien ? 0 : ss(45, 75, x + gn(z * 0.02, 4) * 10) * (1 - ss(120, 220, x)) * (16 + 10 * fb(z * 0.02, 1.3)) * (1 - ss(80, 160, Math.abs(z)))) });
  const paint = paintFor(O, (x, z, o) => { o[0] = alien ? cover(x, z) * 0.7 : cover(x, z); o[1] = (1 - ss(0.5, 2.5, lane(x, z))) * 0.4 + (1 - ss(3, 9, Math.hypot(x, z))) * 0.2; });
  for (const s of L.solids) paint.blot(1, s.x, s.z, s.r + 1.5, 0.4);
  await layLand(O, { h, paint, floor: alien ? { a: 'ground', b: 'cracked', cb: [0.6, 0.58, 0.58], stain: [0.65, 0.58, 0.52] } : { a: 'trail', b: 'sward', ca: [1.0, 1.0, 1.05], stain: [0.68, 0.63, 0.58], tile: 3.2, lush: 2 },
    land: { cr: '#85705c', fog: 0.6, haze: [0, 120, 0.35], snow: [250, 0.8], rtile: 16 }, cover: (x, z, y) => (alien ? 0.4 : 0.8 - ss(60, 160, y) * 0.6) + fb(x * 0.01, z * 0.01, 2) * 0.5 });
  const lee = -Math.PI / 2;
  for (const s of O.take('house', 'hut')) {
    const ry = alien ? s.ry : lee + (((s.x * 7) % 1) - 0.5) * 0.5, g = O.g.at(s.x, 0, s.z, ry);
    if (alien) { shellHut(g, R, { r: 2.9 }); O.foot(s.x, s.z, 3, 3.3, ry, 0.6, true); }
    else { cottage(g, R, { w: 6.2, d: 6.2, h: 3.9, ruin, porch: false }); O.foot(s.x, s.z, 3, 3, ry, 0.6); if (!ruin) { const p = g.w(-0.9, 2.6, 4); O.lamp(p.x, p.y, p.z, '#ffb070', 14, 12); } }
  }
  if (alien) {
    boulders(O); looseStones(O); O.take('rockbud');
    around(O, 26, 5, 50, (x, z) => { if (lane(x, z) < 5) return false; const r = R.range(2.2, 4.2), lod = Math.hypot(x, z) > 55 || !O.hi ? 1 : 0, g = O.at(x, z, face(x, z) + R.range(-0.6, 0.6), [1, R.range(0.85, 1.35), R.range(0.9, 1.3)], -0.1); shellHut(g, R, { r, lod }); if (R() < 0.5) g.in(r * 1.05, 0, -r * 0.3, 0.6, g => shellHut(g, R, { r: r * 0.6, lod: 1 })); }, { r: 5.5 });
    // crem-crusted towers of old Narak
    around(O, 9, 30, 140, (x, z) => { const r = R.range(5, 10), hh = R.range(14, 40); crag(O.at(x, z, R() * 3, 1, -2), { r: r * 1.3, h: hh * 0.8, sx: 1.4, top: R.range(0.5, 0.8), seed: R.int(1, 999), seg: 16, rings: 16, beds: 3.5, rough: 0.15, cuts: 6 }); for (let k = 0; k < 3; k++) { const [dx, dz] = polar(R() * TAU, r * 1.5); shellHut(O.at(x + dx, z + dz, Math.atan2(dx, dz), 1, -0.3), R, { r: R.range(2, 3.5), lod: 1 }); } }, { r: 10 });
    around(O, 4, 3, 8, (x, z) => { P.firepit(O.at(x, z), R, 0.9); O.fire(x, 0.15, z, 1.2); }, { r: 2 });
    buds(O, { n: 40, per: 6, r0: 12, r1: 70 }); undergrowth(O, { bush: 0, shale: 40, ros: 40 }); gravel(O, { n: 800 }); outcrops(O, 20, 20, 100);
    return;
  }
  replant(O, ['stump', 'spread'], { s: 0.95 });
  O.take('fence');
  // houses in loose rows down the lee of the ridge
  let built = 0;
  for (let row = 0; row < 9; row++) for (let k = -6; k <= 6; k++) {
    const x = 40 - row * 13 + R.range(-2, 2), z = k * 12 + (row % 2) * 6 + R.range(-2, 2), d = Math.hypot(x, z);
    if (d < L.hx + 7 || d > 95 || lane(x, z) < 6 || R() < 0.15 || !O.claim(x, z, 5.5)) continue; built++;
    const near = d < 50, w = R.range(5.5, 8);
    if (!ruin && R() < 0.15) house(O.at(x - 4, z, lee + R.range(-0.15, 0.15)), R, STYLES.village, { w: 7, d: 8, floors: 2, top: 'slope', lod: near && O.hi ? 0 : 1, shop: 0 });
    else cottage(O.at(x, z, lee + R.range(-0.2, 0.2), 1, -0.1), R, { w, d: R.range(6, 8), h: R.range(3.3, 4.4), lod: near && O.hi ? 0 : 1, ruin: ruin && R() < 0.8 });
    if (near) { O.foot(x, z, 3.5, 3.5, 0, 0.5); if (!ruin && built % 3 === 0) O.lamp(x - 5, 2.8, z, '#ffb070', 18, 14); }
    if (!ruin && near && R() < 0.5) { const g = O.at(x - 6, z + R.range(-2, 2), lee); R() < 0.5 ? P.line(g, R, 4) : P.stores(g, R, 3); }
  }
  // walled plots of lavis polyps
  for (let i = 0; i < 7; i++) around(O, 1, 8, 60, (x, z) => {
    if (lane(x, z) < 9) return false; const ry = R.range(-0.3, 0.3), g = O.at(x, z, ry), c = Math.cos(ry), s = Math.sin(ry);
    for (const q of [-1, 1]) { g.in(0, -0.1, q * 5, 0, g => P.drystone(g, R, 12, 0.7, 0.6, '#a89c8c', 1)); g.in(q * 6, -0.1, 0, Math.PI / 2, g => P.drystone(g, R, 10, q > 0 ? 1.5 : 0.7, 0.7, '#a89c8c', 1)); }
    if (!ruin) for (let a = -4.5; a <= 4.5; a += 1.5) for (let b = -3.8; b <= 3.8; b += O.hi ? 1.1 : 1.8) strew(O, 'lavis', k => P.budT(k, true, true), 2, x + a * c + b * s, z - a * s + b * c, R.range(0.7, 0.95), { keep: true, c: [1.05, 1.0, 0.85] });
  }, { r: 8, tries: 30 });
  // fences and clutter at the edge of the green
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + R() * 0.2; for (let k = 0; k < 3; k++) { const b = a + k * 0.115, [x, z] = polar(b, L.hx + 2.5); if (lane(x, z) < 4 || (ruin && R() < 0.6)) continue; B.add('fence', x, O.h(x, z) - 0.05, z, -b + Math.PI / 2, 1); } }
  if (!ruin) {
    around(O, 12, 4, 10, (x, z, a, i) => { if (lane(x, z) < 4) return false; const g = O.at(x, z, face(x, z)); [() => P.stores(g, R, 4), () => stall(g, R, R.pick(STYLES.village.cloth)), () => { P.logs(g, R, 3, 3); }, () => { for (let k = 0; k < 5; k++) P.jar(g, R.range(-1, 1), 0, R.range(-0.6, 0.6), R.range(1, 1.6), '#9a6040'); }, () => B.add('cart', x, O.h(x, z), z, a, 1), () => { P.table(g); g.in(0, 0, 1, 0, g => P.bench(g)); g.in(0, 0, -1, 0, g => P.bench(g)); }][i % 6](); }, { r: 2.5 });
    for (const a of lanes) for (const d of [30, 48]) { const x = Math.cos(a) * d - Math.sin(a) * 3.5, z = Math.sin(a) * d + Math.cos(a) * 3.5; P.lampPost(O.at(x, z, R() * 3), '#ffb060', 3); }
  } else around(O, 8, 4, 40, (x, z) => P.deadTree(O.at(x, z), R, R.range(4, 7)), { r: 2 });
  const ok = (x, z) => lane(x, z) > 4;
  woods(O, ['stump', 'spread', 'scrub'], ruin ? 50 : 110, 8, 220, { skip: (x, z) => !ok(x, z), gap: 0.4 });
  meadow(O, (x, z) => ss(0.4, 0.75, Math.hypot(x, z) < 60 ? paint.at(0, x, z) : 1) * (O.free(x, z) ? 1 : 0.3), { n: 6000, h: 0.3, r: 60, bloom: 0.04, arid: 0.1 });
  undergrowth(O, { bush: 70, ros: 30, shale: 14, creep: 8, fern: 0, e0: 3, mask: (x, z) => (ok(x, z) ? 1 : 0) });
  gravel(O, { n: 400, r: 35, mask: (x, z) => 1 - paint.at(0, x, z) });
  stacks(O, 5, 110, 260, { h: [10, 22], r: [10, 16], sz: 0.7 });
}
