// Battlefields: scorched and broken ground strewn with the leavings of armies.
import * as THREE from './three.js';
import { fb, gn, ss, lerp, tint, template, rng } from './out-kit.js';
import { layLand, escarp } from './out-land.js';
import { DRESS } from '../core/dress.js';
import * as P from './out-props.js';
import { TAU, face, polar, ready, country, paintFor, around, anywhere, clusters, gravel, boulders, looseStones, strew, grey, stacks, outcrops, buds } from './out-field.js';
import { tableland, populate, margin } from './out-plains.js';
import { arena } from './out-camp.js';

const SIDES = ['#5e2620', '#2a3a5c', '#6a5428', '#34483a', '#5a585a'];

const litterT = k => template('litter' + k, g => {
  const R = rng(k + 500);
  if (k === 0) P.shield(g, 0, 0.06, 0, 0.4, '#6a4a3a', -Math.PI / 2 + 0.12);
  else if (k === 1) { P.spear(g, [-1.1, 0.04, 0], [1.1, 0.05, 0.1]); g.rod('wood', [-0.4, 0.03, 0.4], [0.5, 0.03, 0.7], 0.022, '#7a6450', 4); }
  else if (k === 2) { P.sword(g, [-0.5, 0.03, 0], [0.5, 0.04, 0.05]); }
  else if (k === 3) { for (let i = 0; i < 4; i++) g.box('planks', 0.18, 0.05, R.range(0.6, 1.4), R.range(-0.5, 0.5), 0, R.range(-0.5, 0.5), R.pick(P.CHAR), { ry: R() * 3, bev: 0 }); }
  else if (k === 4) { g.lathe('metal', [[0.16, 0], [0.15, 0.1], [0.08, 0.19], [0, 0.2]], 0, 0, 0, '#8a8478', 8); g.lathe('iron', [[0.2, 0], [0.16, 0.03]], 0, 0, 0, '#ffffff', 8); }
  else { for (let i = 0; i < 3; i++) { const a = R() * 3; g.tube('hide', [[Math.cos(a) * 0.3, 0.03, Math.sin(a) * 0.3], [0, 0.05, 0], [-Math.cos(a) * 0.3, 0.03, -Math.sin(a) * 0.3 + 0.1]], [0.04, 0.025, 0.04], '#a89c84', 5); } }
});
const stuckT = k => template('stuck' + k, g => {
  const R = rng(k + 700);
  for (let i = 0; i < 2 + (k % 2); i++) { const x = R.range(-0.8, 0.8), z = R.range(-0.8, 0.8); if (k === 2) P.sword(g, [x, -0.2, z], [x + R.range(-0.2, 0.2), 0.8, z + 0.1]); else P.spear(g, [x + R.range(0.3, 0.9), k ? -0.3 : 1.9, z], k ? [x, 2.0, z + 0.2] : [x, -0.2, z + 0.2]); }
  P.shield(g, 0.3, 0.3, 0.5, 0.4, SIDES[k % 5], -0.6, R() * 3);
});

/** Fallen soldier under a cloak, low to the ground. */
function fallen(g, R) {
  const c = R.pick(['#5a5048', '#4a4a50', '#5e4a40', '#6a6050']);
  const rows = []; for (let j = 0; j <= 8; j++) { const t = j / 8, w = 0.18 + 0.2 * Math.sin(Math.min(1, t * 1.3) * Math.PI) * (t < 0.2 ? 0.6 : 1), h = 0.1 + 0.14 * Math.sin(t * Math.PI) + (t > 0.6 && t < 0.85 ? 0.05 : 0); rows.push(Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * Math.PI; return [(t - 0.5) * 1.8, Math.sin(a) * h + gn(t * 9, i) * 0.02 - 0.02, Math.cos(a) * w * (i % 2 ? 1.05 : 1)]; })); }
  g.grid('canvas', rows, c, { uv: () => [0, 0.5], ao: i => 0.6 + 0.4 * Math.sin((i / 6) * Math.PI) });
  g.ball('metal', 0.13, 0.98, 0.1, 0.03, '#7a746c', [1.1, 0.9, 1], 7);
  if (R() < 0.6) P.shield(g, 0.2, 0.2, 0.45, 0.36, R.pick(SIDES), -1.2, 0.3); else P.spear(g, [-1, 0.04, -0.55], [1.3, 0.05, -0.45]);
}

function leavings(O, { r = 34, ok = () => true, n = 1 } = {}) {
  const { R, L } = O;
  clusters(O, Math.round(26 * n * O.k), 5, 3.5, anywhere(O, 6, r + 8), (x, z) => { if (!ok(x, z) || !O.open(x, z, 0.3)) return; strew(O, 'litter', litterT, 6, x, z, R.range(0.9, 1.15), { sink: 0, c: grey(R, 0.7, 1.05) }); });
  clusters(O, Math.round(12 * n * O.k), 5, 3, anywhere(O, 12, r + 6), (x, z) => { if (ok(x, z) && O.open(x, z)) strew(O, 'arrow', P.arrowT, 3, x, z, 1, { sink: 0.05 }); });
  clusters(O, Math.round(14 * n * Math.max(0.6, O.k)), 3, 2.5, anywhere(O, L.hx - 5, r + 10), (x, z) => { if (ok(x, z) && O.open(x, z, 0.5)) strew(O, 'stuck', stuckT, 3, x, z, 1, { sink: 0, shadow: O.hi }); });
  O.take('body', 'banner', 'weapon', 'bones');
  for (const d of O.decor('body', 'banner', 'weapon', 'bones')) {
    const e = Math.hypot(d.x, d.z) / L.hx;
    if (d.model === 'body') { if (e > 0.35) fallen(O.g.at(d.x, O.h(d.x, d.z), d.z, d.ry), R); }
    else if (d.model === 'bones') strew(O, 'litter', () => litterT(5), 1, d.x, d.z, 1.3, { sink: 0, tag: 'b' });
    else if (e > 0.72) { if (d.model === 'banner') P.standard(O.g.at(d.x, 0, d.z, d.ry), R.pick(SIDES), { h: R.range(3.5, 5), key: 'rag', lean: R.range(-0.3, 0.3), ph: R() }); else strew(O, 'stuck', stuckT, 3, d.x, d.z, 1.1, { sink: 0, shadow: true }); }
    else strew(O, 'litter', litterT, 3, d.x, d.z, 1, { sink: 0 });
  }
}

/** A knot of abandoned gear and torn colours. */
function lastStand(O, g, x, z) {
  const { R } = O, c = R.pick(SIDES);
  for (let i = 0; i < 3; i++) g.in(R.range(-1.5, 1.5), 0, R.range(-1.5, 1.5), R() * 3, g => P.standard(g, c, { h: R.range(3.5, 6), w: 1.3, len: 2.6, key: 'rag', lean: R.range(-0.35, 0.35), ph: R() }));
  for (let i = 0; i < 9; i++) { const [a, b] = polar(R() * TAU, R.range(0.5, 2.8)); P.spear(g, [a, -0.2, b], [a + R.range(-0.8, 0.8), R.range(1.4, 2.3), b + R.range(-0.8, 0.8)]); }
  for (let i = 0; i < 5; i++) { const [a, b] = polar(R() * TAU, R.range(1, 2.5)); P.shield(g, a, 0.3, b, 0.42, i % 2 ? c : '#5a4a3a', -0.5, R() * 6); }
  O.foot(x, z, 1.5, 1.5, 0, 0.3, true);
}

export async function battlefield(O) {
  const { W, L, R } = O, kind = O.kind || 'field';
  if (kind === 'arena') {
    W.style = {}; W.tint = new THREE.Color(W.site.tint || '#2c4c9a');
    W.dressAs = { ...DRESS.warcamp, floor: ['steps', 'steps', 'gouge', 'stain'], flat: ['pebble'], pile: ['pebble'], age: [0.4, 0.5, 0, 0.6], ground: 'sand' };
    await ready(O, { cr: '#8a7462' }); return arena(O, 37);
  }
  W.style = { fog: 1.0, vol: 1.2 };
  if (kind === 'plains') {
    await ready(O, { cr: '#8a705c', s1: [1.18, 1.0, 0.86], s2: [0.8, 0.78, 0.84] });
    const paint = paintFor(O, (x, z, o) => { o[0] = ss(0, 0.35, fb(x * 0.05 + O.seed, z * 0.05, 4)) * 0.8; o[1] = ss(0.0, 0.5, fb(x * 0.08, z * 0.08 + 4, 3)) * 0.7; });
    for (let i = 0; i < 10; i++) { const [x, z] = polar(R() * TAU, R.range(5, 30)); paint.blot(1, x, z, R.range(2, 4.5), 1); }
    const F = await tableland(O, { paint, floor: { stain: [0.4, 0.36, 0.34] } }); W.flat = true;
    populate(O, F, { war: true }); margin(O, F, { war: true }); boulders(O); looseStones(O);
    const ok = (x, z) => Math.hypot(x, z) < W.edge(Math.atan2(z, x)) - 1.5;
    leavings(O, { r: 32, ok });
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + R() * 0.3, e = W.edge(a) - L.hx; if (e < 4) continue; const [x, z] = polar(a, L.hx + Math.min(e - 1.8, 3.5)); if (!O.claim(x, z, 3)) continue; const g = O.g.at(x, -0.1, z, face(x, z)); if (i % 3 === 0) lastStand(O, g, x, z); else if (i % 3 === 1) P.cheval(g, R, 3.5, R() < 0.5); else { P.wreck(g, R); } }
    gravel(O, { n: 800, r: 40, mask: (x, z) => (ok(x, z) ? 0.8 : 0) });
    buds(O, { n: 10, per: 5, r0: 20, r1: 40, vines: false, mask: (x, z) => (ok(x, z) ? 1 : 0) });
    return;
  }
  const walled = kind === 'siege' || kind === 'thaylen', rockC = kind === 'thaylen' ? '#7c746c' : '#6e625a';
  await ready(O, { cr: rockC, s1: [1.12, 1.0, 0.92], s2: [0.75, 0.75, 0.8], top: [0.06, 0.055, 0.05], topK: 0.5 });
  // gouges torn through the field by something vast
  const scars = Array.from({ length: 4 }, () => { const a = R() * TAU, [x, z] = polar(a, R.range(8, 26)), b = R() * TAU, l = R.range(8, 16); return [[x, z], [x + Math.cos(b) * l * 0.5 + R.range(-2, 2), z + Math.sin(b) * l * 0.5], [x + Math.cos(b) * l, z + Math.sin(b) * l]]; });
  const h = country(O, { flat: walled ? 30 : 8, rise: 45, amp: walled ? 8 : 16, far: 340, mount: 240, step: 5, f: 0.014,
    shape: (x, z, y, e) => (walled && z < 0 ? y * lerp(1, 0.25, ss(-30, -60, z) * (1 - ss(150, 260, -z)) * (1 - ss(120, 220, Math.abs(x)))) + ss(-90, -200, z) * 25 * (1 - ss(100, 200, Math.abs(x))) : y) });
  const paint = paintFor(O, (x, z, o) => { const n = fb(x * 0.05 + O.seed, z * 0.05, 4); o[0] = ss(0.15, 0.5, n) * 0.7; o[1] = ss(0.0, 0.45, fb(x * 0.07 + 3, z * 0.07, 3)) * 0.8; });
  for (const s of scars) { paint.track(1, s, 1.6, 1); paint.track(0, s, 2.6, 0.9); paint.track(3, s, 0.5, 0.45); }
  const burns = [];
  for (let i = 0; i < 9; i++) { const [x, z] = polar((i / 9) * TAU + R() * 0.5, R.range(L.hx + 5, L.hx + 22)); if (walled && z < -50) continue; burns.push([x, z]); paint.blot(1, x, z, 7, 1); paint.blot(3, x, z, 3.5, 1); }
  for (let i = 0; i < 6; i++) { const [x, z] = polar(R() * TAU, R.range(10, 30)); paint.blot(1, x, z, R.range(2.5, 5), 1); paint.blot(3, x, z, 1.3, 0.6); }
  await layLand(O, { h, paint, floor: { a: 'ash', b: kind === 'thaylen' ? 'ground' : 'cracked', ca: [1.05, 1.0, 0.97], cb: kind === 'thaylen' ? [0.8, 0.8, 0.8] : [0.3, 0.31, 0.34], rough: 1.5, stain: [0.38, 0.35, 0.34], glow: [1.6, 0.38, 0.06] },
    land: { cr: rockC, s1: [1.12, 1.0, 0.92], s2: [0.75, 0.75, 0.8], fog: 0.6, haze: [0, 90, 0.45], rtile: 16 }, cover: (x, z) => 0.4 + fb(x * 0.02, z * 0.02, 2), rock: (x, z, y) => ss(6, 16, y) * 0.7 });
  // embers only smoulder in earnest when the field burns
  O.moods.push((g, mood) => { const k = mood === 'fire' ? 1 : mood === 'night' || mood === 'dusk' || mood === 'everstorm' ? 0.5 : 0.12; paint.ember.setRGB(1.3 * k, 0.3 * k, 0.05 * k); });

  boulders(O); looseStones(O);
  for (const s of O.take('ruinwall', 'ruin')) {
    const g = O.g.at(s.x, 0, s.z, s.ry);
    if (s.model === 'ruinwall') { P.ruinWall(g, R, { len: 7, h: 3.4, c: '#8e867c', lod: O.hi ? 0 : 1 }); O.foot(s.x, s.z, 3.5, 0.6, s.ry, 0.6); }
    else { P.brokenColumn(g, R, { h: R.range(2.2, 4), c: '#a09890', fallen: false }); g.in(0.9, 0, 0.5, 1, g => g.box('ashlar', 0.8, 0.5, 0.7, 0, -0.05, 0, '#908880', { rx: 0.2 })); O.foot(s.x, s.z, 0.9, 0.9, 0, 0.6, true); }
  }
  leavings(O, { r: 36 });
  gravel(O, { n: O.hi ? 800 : 500, r: 50, slabs: 0.2, c: [0.8, 0.78, 0.76] });
  // slabs heaved up along the scars
  for (const s of scars) for (let i = 0; i < 10 * O.k; i++) { const t = R(), k = t < 0.5 ? 0 : 1, u = (t * 2) % 1, x = lerp(s[k][0], s[k + 1][0], u) + R.range(-2, 2), z = lerp(s[k][1], s[k + 1][1], u) + R.range(-2, 2); if (O.open(x, z)) strew(O, 'slab', P.slabT, 3, x, z, R.range(0.3, 0.6), { sy: 0.8, tilt: [R.range(-0.25, 0.25), R.range(-0.25, 0.25)], c: [0.7, 0.68, 0.66] }); }

  burns.forEach(([x, z], i) => {
    O.taken.push([x, z, 4]); const y = O.h(x, z), g = O.at(x, z, R() * TAU, 1, -0.1), t = i % 4;
    if (t === 0) P.siegeEngine(g, R); else if (t === 1) P.wreck(g, R); else if (t === 2) P.burntTent(g, R); else P.pyre(g, R, 2.2);
    O.fire(x, y + 0.2, z, t === 0 ? 3 : 2.4, { smoke: true, I: i < 5 ? 80 : 0, d: 40, c: '#ff6020' });
  });
  const put = (n, e0, e1, r, fn) => around(O, n, e0, e1, (x, z, a, i) => fn(O.at(x, z, face(x, z) + R.range(-0.5, 0.5), 1, -0.1), x, z, i), { r });
  put(5, 2, 8, 3, (g, x, z) => lastStand(O, g, x, z));
  put(O.n(9), 1.5, 6, 2.5, g => P.cheval(g, R, R.range(3, 4.5), R() < 0.6));
  put(4, 6, 16, 3, g => P.wreck(g, R, R() < 0.7));
  put(3, 8, 18, 3.5, g => P.burntTent(g, R, R.pick(['#5a4a3c', '#4a4048', '#5e5444'])));
  put(O.n(6), 5, 25, 2, g => P.deadTree(g, R, R.range(5, 9)));
  put(O.n(5), 3, 12, 3, g => P.stakes(g, R, 5, 2.6, true));

  if (walled) siege(O, kind);
  else {
    // the bones and shell of things that should not have walked
    put(2, 12, 30, 10, (g, x, z) => P.greatRibs(O.at(x, z, face(x, z) + 1.3, 1, -0.3), R, { len: R.range(14, 20), r: R.range(4, 5.5) }));
    put(3, 8, 30, 5, g => P.carapace(g, R, { r: R.range(2.5, 4), c: R.pick(['#5e4640', '#4e4a48', '#6a5444']) }));
    put(6, 8, 40, 6, (g, x, z) => { P.ruinWall(g, R, { len: R.range(8, 14), h: R.range(4, 8), d: 1.6, c: '#857d74', lod: 1, arch: true }); });
    put(2, 14, 30, 8, g => { for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; g.in(Math.cos(a) * 6, -0.5, Math.sin(a) * 6, a, g => P.brokenColumn(g, R, { r: 0.8, h: R.range(2, 9), c: '#968e86' })); } });
    // shattered escarpments stepping up out of the field
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + R() * 0.6, r0 = R.range(62, 95), span = R.range(0.5, 0.9), path = Array.from({ length: 28 }, (_, j) => polar(a + (span * j) / 27, r0 + gn(j * 0.15, i) * 8));
      escarp(O.far.at(0, 0, 0), path, { h: R.range(8, 18), d: 10, seed: i * 3 + 1, base: (x, z) => O.h(x, z), beds: 2.5, rough: 1.2, rows: O.hi ? 10 : 6 });
    }
    stacks(O, 16, 45, 230, { h: [14, 45], r: [4, 9], top: [0.15, 0.6], lean: 0.25 });
  }
  outcrops(O, 26, 4, 60, { s: [0.7, 2.2] });
  // colours still standing further off
  for (let i = 0; i < 10; i++) { const [x, z] = polar(R() * TAU, R.range(60, 100)); if (walled && z < -40) continue; P.standard(O.far.at(x, O.h(x, z) - 0.3, z, R() * 3, 1.4), R.pick(SIDES), { key: 'rag', lean: R.range(-0.3, 0.3), ph: R() }); }
}

/** The breached wall of a city, with its roofs burning behind. */
function siege(O, kind) {
  const { R } = O, C = kind === 'thaylen' ? '#a8a49c' : '#9a9084', zAt = x => -64 - (x * x) / 400;
  const seg = 12;
  for (let i = -11; i <= 11; i++) {
    const x = i * seg, z = zAt(x), ry = Math.atan((2 * x) / 400), y = O.h(x, z) - 1, g = (Math.abs(x) < 40 ? O.g : O.far).at(x, y, z, ry), breach = i === 1 || i === -4 || i === 6;
    if (breach) { P.ruinWall(g, R, { len: seg, h: 6, d: 4, c: C, lod: 1 }); for (let k = 0; k < 14; k++) g.box('stone', R.range(1, 2.4), R.range(0.8, 1.5), R.range(1, 2), R.range(-7, 7), R.range(0, 1.5), R.range(2, 12), tint(C, R.range(0.7, 1)), { ry: R() * 3, rx: R.range(-0.4, 0.4), bev: 0 }); O.fire(x, y + 3, z, 3, { smoke: true, I: 0 }); continue; }
    const H = 15;
    g.grid('stone', [[[-seg / 2, 0, 3.2], [seg / 2, 0, 3.2]], [[-seg / 2, 4, 2], [seg / 2, 4, 2]], [[-seg / 2, H, 1.8], [seg / 2, H, 1.8]]], C, { ao: (a, j) => [0.6, 0.9, 1][j], uv: (a, j, p) => [p[0] + x, -p[1]] });
    g.box('stone', seg, H, 3.6, 0, 0, -0.05, tint(C, 0.9), { bev: 0, skip: 'f' });
    g.box('ashlar', seg, 0.7, 4.6, 0, H, 0.2, tint(C, 1.05), { bev: 0 });
    for (let k = 0; k < 6; k++) if (R() < 0.85) g.box('stone', 1.2, 1.4, 0.7, -seg / 2 + 1 + k * 2, H + 0.7, 2.1, C, { bev: 0 });
    g.box('stone', 1.8, H * 0.8, 2, -seg / 2, 0, 2.4, tint(C, 0.92), { bev: 0 });
    if (i % 3 === 0) { g.lathe('stone', [[6, -2], [5, 4], [4.6, H + 8], [5.4, H + 9], [5.4, H + 11], [4.4, H + 11], [4.4, H + 10]], 0, 0, 2, C, 16); if (R() < 0.6) g.lathe('roof', [[4.8, H + 10.5], [2.5, H + 15], [0, H + 21]], 0, 0, 2, '#8a8480', 16); else O.fire(x, y + H + 10, z + 2, 3, { smoke: true, I: 0 });
      for (const yy of [8, 14, 19]) P.pane(g, 0, yy, 6.9, 0.8, 2.2, R() < 0.5 ? '#ff8030' : null, 0.5); P.banner(g, 0, H + 7, 7.2, 3, 7, O.W.site.tint || '#7a2a24', { key: 'rag', ph: R() }); }
    else if (R() < 0.4) for (const s of [-0.5, 0.5]) { g.beam('wood', [s + 2, 0, 9], [s + 2, H + 1, 2.6], 0.12, 0.12, '#5a4a3a'); if (s > 0) for (let k = 1; k < 16; k++) g.box('wood', 1, 0.08, 0.08, 2, k, lerp(9, 2.6, k / 16), '#5a4a3a', { bev: 0 }); }
  }
  // the city behind
  for (let i = 0; i < 70 * Math.max(0.5, O.k); i++) {
    const x = R.range(-150, 150), z = zAt(x) - R.range(18, 130), w = R.range(7, 13), hh = R.range(10, 26), g = O.far.at(x, O.h(x, z) - 2, z, R.range(-0.3, 0.3)), c = tint(C, R.range(0.75, 1.05));
    if (i % 6 === 0) { g.lathe('stone', [[w * 0.4, 0], [w * 0.33, hh * 1.6], [w * 0.4, hh * 1.65], [w * 0.4, hh * 1.75]], 0, 0, 0, c, 10); g.lathe('roof', [[w * 0.42, hh * 1.75], [0, hh * 2.4]], 0, 0, 0, '#7a7470', 10); }
    else { g.box('stone', w, hh, w, 0, 0, 0, c, { bev: 0, skip: 'b' }); if (R() < 0.5) g.lathe('roof', [[w * 0.5, hh], [w * 0.42, hh + w * 0.25], [w * 0.2, hh + w * 0.42], [0, hh + w * 0.48]], 0, 0, 0, '#8a7a70', 10, { smooth: true }); else g.prism('roof', [[-w / 2 - 0.4, hh], [w / 2 + 0.4, hh], [0, hh + w * 0.4]], -w / 2, w / 2, '#7a706a'); }
    for (let k = 0; k < 4; k++) P.pane(g, R.range(-w / 3, w / 3) * (i % 6 ? 0.5 : 1), R.range(hh * 0.4, hh * 0.85), i % 6 === 0 ? w * 0.37 : w / 2 + 0.05, 1.2, 2, R() < 0.5 ? '#ff7028' : '#d09050', 0.4);
  }
  around(O, 8, 6, 24, (x, z) => { P.ruinWall(O.at(x, z, R() * 3, 1, -0.3), R, { len: 9, h: 5, d: 1.4, c: C, lod: 1 }); }, { r: 5 });
  around(O, 3, 10, 22, (x, z) => { if (z > -20) return false; P.siegeEngine(O.at(x, z, 0.2), R, false); }, { r: 6, tries: 20 });
  stacks(O, 8, 80, 220, { h: [15, 40], r: [6, 12], skip: (x, z) => z < 0 });
}
