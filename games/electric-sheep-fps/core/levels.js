// Every place in the story. Each builder lays out rooms, furniture, marks and spawn zones.
// The renderer dresses whatever is declared here (see js/gfx/sets*.js).
import { Level, N, S, E, W } from './world.js';
import { rng, smooth, lerp } from './util.js';

const B = {};
const cache = new Map();
export function level(id, variant = '') {
  const key = variant ? `${id}:${variant}` : id;
  const f = B[key] || B[id]; if (!f) throw new Error('no level ' + key);
  const L = new Level(B[key] ? key : id); L.base = id; L.variant = variant; f(L); return L.build();
}
export const LEVELS = () => Object.keys(B);
export function shared(id, variant = '') { const k = id + ':' + variant; if (!cache.has(k)) cache.set(k, level(id, variant)); return cache.get(k); }

const noise = (x, z) => Math.sin(x * 0.11 + Math.sin(z * 0.07) * 2) * 0.5 + Math.sin(z * 0.13 + x * 0.05) * 0.3 + Math.sin(x * 0.31 + z * 0.27) * 0.12 + Math.sin(x * 0.71 - z * 0.63) * 0.05;
function scatter(L, seed, n, [x0, z0, x1, z1], kinds, avoid = [], o = {}) {
  const r = rng(seed);
  for (let i = 0, k = 0; i < n * 6 && k < n; i++) {
    const x = r.range(x0, x1), z = r.range(z0, z1);
    if (avoid.some(([ax, az, d]) => Math.hypot(x - ax, z - az) < d)) continue;
    const kind = r.pick(kinds), s = r.range(o.s0 ?? 0.8, o.s1 ?? 1.6);
    L.prop(kind, x, z, r() * 6.28, { s, lift: -0.15 * s, k: 0.75, tint: o.tint }); avoid = [...avoid, [x, z, 2.5 * s]]; k++;
  }
}

// ------------------------------------------------------------------ wasteland
B.waste = L => {
  L.bounds = [-45, -75, 45, 25];
  L.terrain = (x, z) => {
    const rise = smooth((-z - 8) / 50) * 16, side = Math.min(Math.max(0, Math.abs(x) - 30), 20) * 0.35;
    const flat = smooth((Math.hypot(x, z - 8) - 6) / 12);
    return (rise + side + noise(x, z) * 1.6 + Math.min(Math.max(0, -z - 70), 30) * 0.2) * (0.15 + 0.85 * flat);
  };
  L.prop('hover', -3, 10, 0);
  L.use('car', -1.2, 10, -2.2, 10.2, 1.1); L.mark('dawn', 0.5, 11.5, N + 0.15); L.use('trunk', -3, 6.8, -3, 7.8, 0.8);
  L.mark('slope', 4, -28, N); L.mark('ridge', 0, -62, N);
  L.use('toad', 9, 2, 10.2, 0.8, 0.1, { thing: 'toad' });
  L.zone('slope', [-10, -34], [14, -36], [-4, -42], [10, -44], [0, -38], [-14, -28], [16, -26]);
  const keep = [[0, 9, 9], [9.5, 1.5, 4], [4, -28, 5], [0, -62, 6], [2, -10, 3], [3, -20, 3], [2, -40, 3], [1, -50, 3]];
  scatter(L, 4, 46, [-44, -74, 44, 24], ['rock', 'rock3', 'rock4', 'rock2'], keep, { s0: 0.7, s1: 2.2, tint: '#a8a098' });
  scatter(L, 9, 7, [-40, -60, 40, 20], ['deadtree', 'stump'], keep, { s0: 0.9, s1: 1.3 });
  L.meta.far = 'hills';
};
B['waste:memory'] = L => {
  L.bounds = [-30, -50, 30, 16];
  L.terrain = (x, z) => noise(x, z) * 0.8 + (smooth((Math.abs(x) - 26) / 40) + smooth((-z - 48) / 40)) * 6;
  L.mark('start', 0, 12, N);
  L.prop('hover', -6, 13, 0.3);
  // a ruined farmstead
  const ruin = (x0, z0, x1, z1, h) => L.block(x0, z0, x1, z1, h, { mat: 'damage', c: '#b0a898', ruin: 1 });
  ruin(-14, -22, -8, -21.6, 3); ruin(-14, -30, -13.6, -22, 2.4); ruin(-14, -30, -10, -29.6, 1.2); ruin(-8.4, -30, -8, -25, 1.1);
  ruin(8, -30, 15, -29.6, 3.2); ruin(14.6, -38, 15, -30, 2.6); ruin(8, -34, 8.4, -30, 1.1);
  L.prop('wreck', 6, -8, 1.2); L.prop('wreck', -9, -6, -0.6); L.prop('sandbags', 0, -14, 0); L.prop('sandbags', -3, -32, 0.3); L.prop('sandbags', 12, -18, -0.4);
  L.prop('barrel', 3, -22, 0); L.prop('barrel2', 3.7, -22.4, 1); L.prop('mcrate', -5, -24, 0.4); L.prop('crate2', 10, -12, 0.2);
  L.prop('rock3', -18, -12, 1, { s: 1.4, lift: -0.3, k: 0.75 }); L.prop('rock3', 18, -6, 2, { s: 1.2, lift: -0.3, k: 0.75 }); L.prop('rock3', 2, -42, 0, { s: 1.8, lift: -0.4, k: 0.75 });
  scatter(L, 2, 16, [-29, -49, 29, 15], ['rock', 'rock4', 'deadtree'], [[0, 12, 8], [0, -20, 16]], { s0: 0.8, s1: 1.5 });
  L.zone('-', [-10, -25], [11, -33], [0, -35], [-4, -40], [14, -22], [-16, -34], [5, -28], [-6, -44], [18, -40]);
  L.meta.far = 'hills';
};
B['waste:field'] = L => {
  L.bounds = [-25, -25, 25, 25];
  L.terrain = (x, z) => noise(x, z) * 0.6 * smooth((Math.hypot(x, z) - 5) / 10);
  L.prop('hover', -3.5, 3, 0);
  L.mark('car', 0, 2, N); L.mark('r1', 0.6, -2.2, S);
  scatter(L, 5, 14, [-24, -24, 24, 24], ['rock', 'rock4', 'deadtree', 'stump'], [[0, 0, 9]], { tint: '#908880' });
  L.meta.far = 'city';
};

// ------------------------------------------------------------------ Mercer's hill
B.hill = L => {
  L.bounds = [-22, -80, 22, 12];
  L.terrain = (x, z) => smooth((-z + 10) / 100) * 30 + Math.max(0, -z) * 0.12 + noise(x, z) * 1.2 + Math.max(0, Math.abs(x) - 14) * -0.25;
  L.mark('foot', 0, 8, N); L.mark('ahead', 0.5, -2, N); L.mark('mid', -2, -30, N); L.mark('high', 2, -66, N);
  L.zone('-', [-12, -40], [10, -42], [-6, -48], [13, -34], [-13, -32], [4, -50]);
  scatter(L, 7, 40, [-21, -79, 21, 11], ['rock', 'rock2', 'rock4', 'rock3'], [[0, 8, 5], [0, -2, 4], [-1, -15, 4], [-2, -30, 5], [0, -48, 4], [2, -66, 5]], { s0: 0.6, s1: 1.5, tint: '#b09a80' });
  L.meta.far = 'hills'; L.meta.path = [[0, 8], [-1, -15], [-2, -30], [0, -48], [2, -66]];
};
B['hill:desert'] = L => {
  L.bounds = [-30, -30, 30, 30];
  L.terrain = (x, z) => noise(x * 0.7, z * 0.7) * 1.0 * smooth((Math.hypot(x, z) - 4) / 10);
  L.mark('foot', -1.5, 3, N); L.mark('near', -1.5, -0.5, S);
  L.zone('-', [-14, -10], [14, -8], [-8, -18], [9, -17], [-16, 4], [16, 6]);
  scatter(L, 3, 22, [-29, -29, 29, 29], ['rock', 'rock2', 'rock4', 'deadtree'], [[0, 0, 8]], { tint: '#c0a080' });
  L.meta.far = 'hills';
};
B['hill:tomb'] = L => {
  L.bounds = [-28, -40, 28, 14];
  L.terrain = (x, z) => noise(x, z) * 1.0 + Math.max(0, Math.hypot(x, (z + 13) * 1.0) - 24) * 0.6;
  L.mark('deep', 0, 10, N); L.mark('far', 2, -14, S);
  L.use('crawl', 2, -12, 2.3, -13.2, 0.05, { thing: 'spider' }); L.mark('m1', 1, -16.5, S);
  L.zone('-', [-12, -24], [13, -22], [-14, -8], [15, -6], [0, -30], [-6, -28], [8, -28], [16, -16]);
  const r = rng(11);
  for (let i = 0; i < 26; i++) { const x = r.range(-24, 24), z = r.range(-36, 12); if (Math.abs(x - 1) < 3) continue; L.prop(i % 3 ? 'bones' : 'skull', x, z, r() * 6, { soft: 1, s: i % 3 ? r.range(0.8, 1.8) : r.range(1.5, 3) }); }
  scatter(L, 8, 18, [-27, -39, 27, 13], ['rock', 'rock3', 'deadtree'], [[1, -2, 6], [2, -13, 6], [1, -6, 4]], { tint: '#6a6460' });
  L.meta.far = 'hills';
};

// ------------------------------------------------------------------ Deckard's apartment
B.home = L => {
  const st = { h: 2.8 };
  L.room(-4, -3, 4, 3, { ...st, style: 'home', name: 'living', join: 'h' });
  L.room(4, -3, 7.5, 3, { ...st, style: 'kitchen', name: 'kitchen', join: 'h' });
  L.room(-8.5, -2.5, -4, 2.5, { ...st, style: 'bedroom', name: 'bed' });
  L.gap('x', -4, -0.6, 0.6, { frame: 1 });
  // bedroom
  L.prop('bed', -7.4, -1.3, E); L.prop('bed', -7.4, 1.3, E);
  L.prop('nstand', -8.2, 0, E); L.prop('drawers', -5.2, -2.22, S, { s: 0.9 });
  L.mark('bed', -5.4, 1.0, -2.61); L.mark('bed2', -6.75, -1.3, 0.9, { seat: 0.05 });
  L.prop('organ', -5.3, 2.25, N); L.use('organ', -5.3, 1.4, -5.3, 2.2, 0.95); L.mark('organ2', -4.5, 1.3, -0.8);
  L.use('bedroom', -4.6, 0, -7.2, 1.3, 0.6);
  // living room
  L.prop('consoletv', 0, -2.7, S); L.use('tv', -0.3, -0.9, 0, -2.6, 0.6); L.mark('tvside', 1.3, -1.9, -1.2);
  L.prop('sofa', 0, 1.6, N); L.prop('ctable', 0, 0.2, E); L.mark('sofa', 0.9, 0.6, -2.2);
  L.prop('armchair', -2.4, 0.6, E + 0.4); L.prop('flamp', -3.5, 2.5); L.prop('shelf', 2.6, -2.68, S);
  L.use('window', -2.3, -2.2, -2.3, -3, 1.6);
  L.prop('stable', 3.4, 2.6, N); L.prop('vidphone', 3.4, 2.6, N, { lift: 0.55, soft: 1 });
  L.use('phone', 3.4, 1.7, 3.4, 2.6, 0.8); L.mark('phone2', 2.6, 2.2, 1.2);
  L.prop('stable', -3.6, -1.8, E, { s: 1.2 }); L.prop('ebox', -3.6, -1.8, E, { lift: 0.66, soft: 1 });
  L.use('ebox', -2.7, -1.8, -3.6, -1.8, 0.9); L.mark('ebox2', -2.9, -1.1, -2.3);
  L.use('door', 1.9, 2.2, 1.9, 3, 1.3, { door: [1.9, 3, N] }); L.use('knock', 1.7, 0.9, 1.9, 3, 1.3); L.mark('in1', 1.9, 2.55, N - 0.6);
  L.mark('living', -1, -0.6, 1.9);
  // kitchen
  for (const [x0, z0, z1] of [[4.3, -3, -2.4], [6.9, -2.4, -1.53], [6.9, -0.87, 0.1]]) L.block(x0, z0, 7.5, z1, 0.92, { kind: 'counter', mat: 'walnut', top: '#c8c0b0' });
  L.prop('range', 7.15, -1.2, W); L.prop('fridge', 7.1, 2.4, W); L.prop('kettle', 5.2, -2.7, 0.3, { lift: 0.92, soft: 1 });
  L.use('stove', 6.3, -1.2, 7.1, -1.2, 1.0);
  L.prop('rtable', 5.6, 0.6, 0, { s: 0.9 }); L.prop('chair', 5.6, -0.25, S, { soft: 1 }); L.prop('chair', 6.45, 0.6, W);
  L.mark('table', 5.6, -0.25, S, { seat: 0 });
  L.prop('toadbox', 5.5, 0.6, 0.4, { lift: 0.7, soft: 1, tag: 'toadbox' }); L.use('box', 4.7, 1.6, 5.5, 0.6, 0.85);
};

// ------------------------------------------------------------------ roof pasture
function roofEdge(L, x0, z0, x1, z1, style = 'roof') { return L.room(x0, z0, x1, z1, { open: true, edge: 1.1, style, h: 20 }); }
function penFence(L, x0, z0, x1, z1, gate) {
  const f = (a, b, c, d) => L.block(a, b, c, d, 1.1, { kind: 'fence', see: true });
  L.meta.pens = [...(L.meta.pens || []), [x0, z0, x1, z1]];
  f(x0, z0, x1, z0 + 0.08); f(x0, z0, x0 + 0.08, z1); f(x1 - 0.08, z0, x1, z1);
  if (gate) { f(x0, z1 - 0.08, gate - 0.7, z1); f(gate + 0.7, z1 - 0.08, x1, z1); } else f(x0, z1 - 0.08, x1, z1);
}
B.roof = L => {
  roofEdge(L, -16, -14, 16, 14);
  L.block(-3, 9, 1, 13, 3, { kind: 'hut', mat: 'concrete', c: '#8a847a' });
  L.mark('lift', -1, 7.6, N);
  penFence(L, -12, -10, -4, -3, -8); penFence(L, -4, -12, 6, -3);
  L.mark('pen', -8, -4.6, S); L.mark('fence', -3.2, -1.8, -1.9); L.mark('pen2', 0.5, -6.5, -0.6);
  L.prop('trough', -10.5, -9.3, 0); L.prop('trough', 3.5, -11.3, 0); L.prop('bale', 5, -4.2, 0.2); L.prop('bale', 5.2, -5, 1.4); L.prop('bucket', -5, -9.2);
  L.meta.sheds = [[-11.5, -9.9, -8.5, -8], [2, -11.9, 5.8, -9.6]];
  L.prop('pen', -10, 2.5, E, { see: true, tag: 'goatpen' }); L.use('crate', -8.6, 2.5, -10, 2.5, 0.7, { ax: -10, az: 2.5, ayaw: E });
  L.mark('i1', -6.8, 4.2, -2.4);
  L.prop('hover', 10, 4, 0); L.use('car', 8.2, 4.4, 9.2, 4.2, 1.1); L.mark('pad', 7, 7.5, -2.6);
  L.meta.pads = [[10, 4]];
  L.prop('vent', 11, -8, 0); L.prop('vent', 13, -3, E); L.prop('watertower', -13, 10, 0); L.prop('vent', 4, 10, 0); L.prop('antenna', 14, 12);
  L.prop('crate2', 3, 2, 0.3); L.prop('bale', -1, 3, 1.2); L.prop('sacks', 6, -1, 0.2);
  L.zone('-', [12, -11], [14, 0], [12, 10], [4, 12], [-8, 12], [-14, 5], [-14, -1], [8, -11], [0, 6], [-5, 8]);
  L.meta.far = 'city'; L.meta.drop = 60;
};
B['tenderloin:roof'] = L => {
  roofEdge(L, -14, -14, 14, 14, 'roof2');
  L.prop('hover', -6, 6, 0); L.use('car', -4.2, 6.4, -5.2, 6.2, 1.1); L.mark('pad', -2.5, 8.5, N + 0.3);
  L.mark('land', 7, -8, -0.7); L.mark('near', -1.2, 5.2, -0.4);
  L.prop('hover2', 10, -11.5, W);
  penFence(L, -12, -12, -5, -6, -8); L.meta.dead = 1;
  L.prop('trough', -9, -11, 0.1); L.prop('vent', 4, 2, 0.3); L.prop('vent', -6, -1, E); L.prop('vent', 10, 8, 0); L.prop('watertower', 11, -2, 0);
  L.block(-1, -13, 3, -10, 3, { kind: 'hut', mat: 'grime', c: '#a09890' });
  L.prop('crate2', 1, -3, 0.5); L.prop('barrel', 6, 9); L.prop('barrel2', 6.7, 9.5); L.prop('antenna', -12, 12);
  L.zone('-', [7, -8], [0, -6], [8, 4], [-8, -3], [2, -1]);
  L.meta.far = 'city'; L.meta.drop = 45;
};
B['opera:roof'] = L => {
  roofEdge(L, -12, -10, 12, 10, 'roof3');
  L.prop('patrol', -6, 3, 0.3); L.prop('hover', 7, -4, -0.8);
  L.prop('bench', 1, -3, S, { soft: 1 }); L.mark('r1', 1, -3, S, { seat: 0 }); L.mark('pad', 1, -1.2, N);
  L.prop('vent', -8, -6, 0); L.prop('crate2', 3, -3.2, 0.2);
  L.meta.far = 'city'; L.meta.drop = 30;
};

// ------------------------------------------------------------------ conapt 3967-C
// Isidore's flat, north of the upper hall. Origin at the middle of its south wall.
function isidoreFlat(L, ox, oz, oy, hunt) {
  L.at(ox, oz, oy);
  const st = { style: 'flat', h: 2.9, join: 'flat' };
  L.room(-4, -6, 4, 0, { ...st, name: 'flat' });
  L.room(4, -6, 7, -1, { style: 'flatk', h: 2.9, join: 'flat', name: 'flatk' });
  L.room(-7.5, -5, -4, -1, { style: 'flat', h: 2.9, name: 'flatb' });
  L.gap('x', -4, -3.6, -2.4, { frame: 1 });
  if (hunt) L.door('door', 'z', 0, -0.7, 0.7); else L.gap('z', 0, -0.7, 0.7, { frame: 1 });
  L.prop('consoletv', -1.5, -5.7, S); L.use('tv', -1.5, -4.6, -1.5, -5.6, 0.6);
  L.prop('armchair', -1.6, -2.6, N, { soft: 1 }); L.mark('chair', -1.6, -2.6, N, { seat: 0 });
  L.prop('stable', -3.6, -5.2, E, { s: 1.2 }); L.prop('ebox', -3.6, -5.2, E, { lift: 0.66, soft: 1 });
  L.use('ebox', -2.8, -5.0, -3.6, -5.2, 0.9); L.mark('eboxside', -2.7, -4.4, 1.9);
  L.prop('shelf', -2.6, -0.32, N);
  L.prop('sofa', 2.4, -5.5, S); L.prop('cab2', 2.6, -0.35, N);
  L.prop('tv', 2.6, -0.35, N, { lift: 1.18, soft: 1, tag: 'pristv2' }); L.use('tvspot', 2.6, -1.4, 2.6, -0.35, 1.4);
  L.prop('vidphone', 3.0, -0.4, N, { lift: 1.18, soft: 1, s: 0.8 }); L.use('phone', 3.1, -1.3, 3.0, -0.4, 1.35);
  L.mark('home', 0.5, -2.5, N - 0.5); L.mark('home2', 0.3, -1.3, N); L.mark('window', 0.6, -5.2, S - 0.3);
  L.mark('r1', 2.3, -3.7, -1.2); L.mark('p4', -0.3, -4.0, 0.3); L.mark('p5', 1.1, -3.9, -0.3); L.mark('after', 1.6, -3.4, -0.6);
  L.mark('door3', 0.2, -0.7, N);
  if (hunt) L.use('door', 0, 0.9, 0, 0, 1.4); else L.use('door', 0, -0.8, 0, 0, 1.4);
  // kitchen
  L.block(6.4, -6, 7, -2.6, 0.92, { kind: 'counter', mat: 'planks', top: '#8a8478' }); L.prop('fridge', 6.6, -1.6, W);
  L.use('sink', 5.7, -4.6, 6.7, -4.6, 0.95); L.use('fridge', 5.6, -1.6, 6.5, -1.6, 1.2);
  L.prop('rtable', 5.0, -3.3, 0, { s: 0.75 }); L.use('ktable2', 4.1, -3.3, 5.0, -3.3, 0.65);
  // bedroom
  L.prop('bed', -6.4, -4.3, E); L.prop('drawers', -6, -1.28, N, { s: 0.9 }); L.mark('bedroom', -5.6, -2.6, E);
  L.zone('home', [-5.5, -2.8], [5.5, -5.2], [-2.8, -1.6], [1, -4.5], [3, -4.3], [-0.5, -4.8]);
  L.at(0, 0, 0);
}
function junkFlat(L, x0, z0, x1, z1, y, seed, o = {}) {
  const r = rng(seed); L.room(x0, z0, x1, z1, { style: r.pick(['ruin', 'ruin2', 'ruin3']), h: 2.9, y, name: o.name });
  const kinds = ['mattress', 'sofa', 'drawers', 'shelf', 'armchair', 'box', 'wchair', 'cab2', 'bedframe', 'case', 'rocking'];
  const n = o.n ?? 6, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  for (let i = 0; i < n; i++) {
    const side = i % 4, t = r.range(0.2, 0.8), k = r.pick(kinds), inset = 0.9;
    let x = lerp(x0 + 1, x1 - 1, t), z = lerp(z0 + 1, z1 - 1, t), ry = 0;
    if (side === 0) { z = z0 + inset; ry = S; } else if (side === 1) { x = x1 - inset; ry = W; } else if (side === 2) { z = z1 - inset; ry = N; } else { x = x0 + inset; ry = E; }
    if ((o.keep || []).some(([a, b]) => Math.hypot(a - x, b - z) < 2.2)) continue;
    L.prop(k, x, z, ry + (r() < 0.3 ? r.range(-0.5, 0.5) : 0), { tint: '#a09888' });
  }
  return [cx, cz];
}
B.conapt = L => {
  // upper hall runs along x at y=0; stairs descend eastward to the lower hall at y=-3.6
  const H = { style: 'hall', h: 2.9 };
  L.room(-16, 0, 14, 3, { ...H, name: 'upper', link: 1 });
  isidoreFlat(L, 0, 0, 0, false);
  L.mark('hall', 0, 1.5, E);
  L.zone('upper', [-12, 1.5], [-8, 1.2], [8, 1.6], [11, 1.4], [-5, 1.8], [5, 1.2], [-14, 1.5], [12.5, 1.5]);
  L.zone('-', [-2.8, -1.6], [1, -4.5], [3, -4.3], [5.5, -5.2], [-0.5, -4.8], [-5.5, -2.8], [3.2, -2.2]);
  [[-10, 0.9, -10, 0], [9, 2.1, 9, 3], [-4, 2.1, -4, 3]].forEach(([x, z, tx, tz], i) => { L.use('wire' + (i + 1), x, z, tx, tz + (tz ? -0.1 : 0.1), 0.2, { thing: 'sensor' }); });
  junkFlat(L, -15, 3, -8, 9, 0, 1, { keep: [[-11.5, 3.5]] }); L.gap('z', 3, -12.1, -10.9, { frame: 1 });
  L.stairs(14, 0, 22, 3, 'x', 0, -3.6, { ...H, link: 1, name: 'stairs' });
  L.mark('stairs', 23.5, 1.5, E);
  L.use('spider', 24.5, 1.2, 25.2, 0.4, 0.05, { thing: 'spider' });
  // lower hall
  const y = -3.6; L.at(0, 0, y);
  L.room(22, 0, 52, 3, { ...H, name: 'lower', link: 1 });
  L.mark('lower', 30, 1.5, E);
  L.zone('lower', [34, 1.5], [40, 1.2], [46, 1.8], [50, 1.5], [28, 1.5], [37, 5], [48.5, -3], [31, -2], [48, 5]);
  // Pris's flat to the north
  const P = { style: 'ruin2', h: 2.9, join: 'pris' };
  L.room(34, -7, 41, 0, { ...P, name: 'pris' }); L.room(41, -7, 44.5, -2, { style: 'flatk', h: 2.9, join: 'pris', name: 'prisk' });
  L.door('prisdoor', 'z', 0, 36.8, 38.2, { open: true });
  L.use('prisdoor', 37.5, 0.9, 37.5, 0, 1.4); L.use('prisdoor2', 37.5, -1.0, 37.5, 0, 1.4);
  L.mark('prisin', 37.5, -0.9, S); L.mark('out1', 37.1, 1.0, N); L.mark('out2', 38.1, 1.3, N);
  L.mark('prisroom', 37.5, -3, N); L.mark('gather', 37.6, -2.2, N); L.mark('p1', 36.4, -4.9, 0.4); L.mark('p2', 37.7, -5.5, 0); L.mark('p3', 39.0, -4.9, -0.5);
  L.prop('mattress', 35, -5.6, 0.1); L.prop('box', 40.3, -6.4, 0.3, { s: 1.4 }); L.prop('tv2', 40.3, -6.4, -0.5, { lift: 0.47, soft: 1, s: 1.3, tag: 'pristv' });
  L.use('pristv', 39.6, -5.6, 40.3, -6.4, 0.7);
  L.prop('flamp', 34.5, -1, 0, { tag: 'furn' }); L.prop('wchair', 35.2, -1.6, 2.2, { tag: 'furn' }); L.prop('stable', 34.5, -2.4, E, { tag: 'furn' });
  L.block(43.9, -7, 44.5, -2, 0.92, { kind: 'counter', mat: 'planks', top: '#7a7468' });
  L.prop('rtable', 42.3, -4.5, 0, { s: 0.85 }); L.prop('meal', 42.3, -4.5, 0.5, { lift: 0.66, soft: 1, tag: 'meal' });
  L.mark('kitchen', 41.2, -3.2, 2.4); L.use('ktable', 41.4, -4.5, 42.3, -4.5, 0.7); L.mark('table2', 42.4, -5.6, -0.4);
  L.zone('prisapt', [35, -3.5], [39.5, -1.5], [43, -6.2], [43, -2.8], [37.5, -6.2], [39, -3.5], [36.2, -2.2]);
  L.at(0, 0, 0);
  // salvage flats
  junkFlat(L, 27, -6, 33, 0, y, 2, { keep: [[30, -0.5], [28.5, -4.5]] }); L.gap('z', 0, 29.4, 30.6, { frame: 1 });
  L.prop('flamp', 28.3, -5, 0, { tag: 'take:lamp' }); L.use('lamp', 29.2, -4.3, 28.3, -5, 1.2);
  junkFlat(L, 33, 3, 40, 9, y, 3, { keep: [[36.5, 3.5], [38.5, 7.5]] }); L.gap('z', 3, 35.9, 37.1, { frame: 1 });
  L.prop('wchair', 38.8, 7.8, -2.3, { tag: 'take:chair' }); L.use('chair', 37.9, 7, 38.8, 7.8, 0.7);
  junkFlat(L, 44, 3, 51, 9, y, 4, { keep: [[47.5, 3.5], [49, 7.5]] }); L.gap('z', 3, 46.9, 48.1, { frame: 1 });
  L.prop('stable', 49.3, 8, N, { tag: 'take:table', s: 1.3 }); L.use('table', 48.4, 7.2, 49.3, 8, 0.7);
  junkFlat(L, 45.5, -6, 51.5, 0, y, 5, { keep: [[48.5, -0.5]] }); L.gap('z', 0, 47.9, 49.1, { frame: 1 });
  // down to the garden
  L.stairs(52, 0, 60, 3, 'x', y, -7.2, { ...H, link: 1, name: 'stairs2' });
  L.room(60, -1, 64, 5, { ...H, y: -7.2, link: 1, name: 'foyer' });
  L.room(64, -10, 84, 14, { open: true, edge: 1.2, y: -7.2, style: 'garden', h: 30, link: 1, name: 'garden' });
  L.mark('garden', 68, 2, E); L.use('weeds', 75, -3, 76, -4, 0.1, { thing: 'weeds' }); L.mark('g2', 72.5, 0.5, 2.3);
  L.prop('deadtree', 80, -7); L.prop('deadtree', 78, 10, 2); L.prop('bench', 70, 8, N); L.prop('wreck', 80, 4, 0.4); L.prop('bin', 66, -6);
  L.meta.far = 'city'; L.meta.drop = 0;
};
B['conapt:hunt'] = L => {
  const H = { style: 'hall', h: 3.2, link: 1 };
  // ground floor lobby
  L.room(-10, -8, 10, 8, { style: 'lobby', h: 4.5, name: 'lobby', link: 1 });
  L.mark('lobby', 0, 6.5, N); L.use('scan1', 0, 1, 0, -4, 2.5);
  for (const [x, z] of [[-5, -3], [5, -3], [-5, 3], [5, 3]]) L.block(x - 0.5, z - 0.5, x + 0.5, z + 0.5, 4.5, { kind: 'pillar', mat: 'concrete', c: '#7a766e' });
  L.block(-3, -6.5, 3, -5.7, 1.1, { kind: 'counter', mat: 'panels', top: '#4a4640' });
  L.prop('sofa', -7.5, 0, E, { tint: '#807868' }); L.prop('armchair', 7, 5, -2, { tint: '#807868' }); L.prop('crate2', 2.5, -1, 0.4); L.prop('mcrate', -2.5, -2.5, 0.2); L.prop('sandbags', 7, -6, 0);
  L.prop('wheelchair', -8, 6, 1); L.prop('drawers', 9.6, 5, W);
  L.zone('ground', [-8, -6], [8, -5], [0, -7.3], [-8, -2], [8, 2], [3, -4], [-3, -4.5], [8.5, -1.5]);
  L.stairs(10, -1.5, 20, 1.5, 'x', 0, 4.5, { ...H, name: 's1' });
  // middle floor
  L.at(20, 0, 4.5);
  L.room(0, -2, 30, 2, { ...H, name: 'mid' });
  L.mark('landing', 1.5, 0, E);
  L.prop('sandbags', 12, -0.8, E); L.prop('mcrate', 20, 1, 1.3); L.prop('sofa', 6, 1.4, N, { tint: '#807868' }); L.prop('drawers', 25, -1.6, S);
  L.at(0, 0, 0);
  const y = 4.5;
  [[24, -9, 32, -2, -2], [36, -9, 44, -2, -2], [26, 2, 34, 9, 2], [38, 2, 46, 9, 2]].forEach(([a, b, c, d, g], i) => {
    const m = (a + c) / 2; junkFlat(L, a, b, c, d, y, 20 + i, { keep: [[m, g + (g < 0 ? -1 : 1)]], n: 5 }); L.gap('z', g, m - 0.9, m + 0.9, { frame: 1, h: 2.5 });
  });
  L.zone('mid', [28, -5.5], [40, -5.5], [30, 5.5], [42, 5.5], [46, 0], [36, 0], [48, 1], [33, -0.5]);
  // stairs up, turning north
  L.room(50, -2, 54, 2, { ...H, y });
  L.stairs(50.5, -12, 53.5, -2, 'z', 9, y, { ...H, name: 's2' });
  L.room(44, -15, 70, -12, { ...H, y: 9, name: 'top' });
  L.mark('upper', 52, -13.5, S); L.mark('shadow', 55, -14, -1.3); L.mark('below', 52, -8, N);
  L.zone('-', [52, -7], [52, -5], [52, 0]);
  isidoreFlat(L, 62, -15, 9, true);
};

// ------------------------------------------------------------------ streets
B.row = L => {
  L.room(-7, -50, 7, 14, { open: true, edge: 0, style: 'street', h: 40 });
  L.mark('start', 0, 10, N);
  const cage = (name, x, z, w, d, h) => {
    const sx = Math.sign(x); L.block(x - w / 2, z - d / 2, x + w / 2, z + d / 2, h, { kind: 'cage', see: true });
    L.use(name, x - sx * (w / 2 + (h > 2.5 ? 1.8 : 1.1)), z, x, z, Math.min(1.5, h * 0.6)); Object.assign(L.marks[name], { ax: x + sx * (h > 2.5 ? 0.4 : 0), az: z + (h > 2.5 ? 0.3 : 0), ayaw: sx > 0 ? W + 0.6 : E - 0.6 });
  };
  cage('cage', 5.4, -6, 2.6, 3.2, 3); cage('cage2', -5.6, -16, 2.2, 2.6, 2.2); cage('cage3', -5.9, -11, 1.6, 2, 1.6);
  cage('cage4', 5.8, -26, 1.8, 2.4, 1.8); cage('cage5', -5.8, 4, 1.8, 2.4, 1.8);
  L.mark('shop', 5.6, -10, W); L.meta.shop = [7, -8];
  L.prop('car', -3.5, -2, 0.05, { tint: '#6a645c' }); L.prop('hover2', 3.6, -20, 3.0); L.prop('wreck', -3.4, -32, 0.3); L.prop('car', 3.5, -40, 3.1, { tint: '#5a5e60' });
  L.prop('barrier', 0, -28, 0.2); L.prop('barrier', 1.5, -12, -0.3); L.prop('dumpster', -6, -24, E); L.prop('bin', 6.3, 4); L.prop('hydrant', -5, 8); L.prop('hydrant', 5, -34);
  L.prop('bale', 6, -2.5, 1.5); L.prop('crate2', -6.2, -20, 0); L.prop('sacks', 6.2, -31, E);
  for (const z of [11, -6, -28, -42]) L.prop('slamp', -5.2, z, E); for (const z of [8, -15, -37]) L.prop('slamp', 5.2, z, W);
  L.zone('-', [0, -44], [-3, -40], [4, -36], [-4, -28], [2, -24], [-1, -36], [5, -46], [-5, -46], [0, -18]);
  L.meta.far = 'city';
};
B['row:side'] = L => {
  L.room(-12, -16, 12, 12, { open: true, edge: 0, style: 'lot', h: 40 });
  L.prop('truck', -4, 6, 0.2); L.mark('start', -1, 5, N);
  L.prop('crate2', -1.2, 2.6, 1.4); L.prop('carrier', -1.2, 2.6, 1.2, { lift: 0.46, soft: 1 }); L.use('carrier', -0.4, 1.6, -1.2, 2.6, 0.7);
  L.prop('dumpster', 10.5, -6, W); L.prop('dumpster', -10.5, -10, E); L.prop('wreck', 7, -11, 1.1); L.prop('sacks', -6, -13, 0.1); L.prop('barrel', 10, 6); L.prop('barrel2', 10.6, 6.8);
  L.prop('crate2', 3, -5, 0.6); L.prop('mcrate', -5, -6, -0.3); L.prop('bin', 11, 0); L.prop('gen', 6, 8, 0.5);
  L.zone('-', [0, -12], [8, -4], [-8, -2], [4, -9], [-3, -10], [9, 3], [-9, -7]);
  L.meta.far = 'city';
};

// ------------------------------------------------------------------ Hall of Justice, Lombard Street
B.hall = L => {
  const st = { style: 'office', h: 3.2 };
  L.room(-8, -6, 8, 8, { ...st, name: 'bullpen', join: 'o' });
  L.room(-1.5, -16, 1.5, -6, { ...st, join: 'o', name: 'corr' });
  L.room(-5, -24, 5, -16, { style: 'chief', h: 3.2, name: 'chief' });
  L.gap('z', -16, -0.9, 0.9, { frame: 1 });
  L.mark('entry', 0, 6.8, N); L.mark('corridor', 0.6, 3.2, -0.2);
  for (const x of [-5, 5]) for (const z of [-3, 1, 5]) {
    if (x === 5 && z === 1) continue;
    L.prop('desk', x, z, x < 0 ? E : W); L.prop('ochair', x + Math.sign(x) * 0.9, z, x < 0 ? E : W); L.prop(z === 1 ? 'typer' : 'terminal', x, z + 0.3, x < 0 ? W : E, { lift: 0.79, soft: 1 });
  }
  // Ann's desk and Holden's desk
  L.prop('desk', 4.5, 1, W); L.prop('files', 4.4, 0.7, 1, { lift: 0.79, soft: 1 }); L.prop('vidphone', 4.6, 1.6, W, { lift: 0.79, soft: 1 });
  L.use('desk', 3.4, 0.6, 4.4, 0.7, 0.85, { ax: 5.6, az: 0.5, ayaw: W });
  L.use('phone', 3.5, 1.8, 4.6, 1.6, 1.0);
  for (let i = 0; i < 8; i++) L.prop('cabinet', -7.6, -5.5 + i * 0.5 + (i > 3 ? 9 : 0), E);
  for (let i = 0; i < 6; i++) L.prop('cabinet', 2.5 + i * 0.5, -5.6, S);
  L.prop('plant', -2.2, -5.5, 0, { s: 1.5 }); L.prop('bench', -5, -5.5, S);
  // Bryant's office
  L.mark('office', 0, -18.5, N); L.mark('chief', 0, -22.3, S);
  L.block(-1.3, -21.6, 1.3, -20.6, 0.8, { kind: 'desk', mat: 'walnut' }); L.prop('ochair', 0.9, -22.9, -0.3); L.prop('files', -0.5, -21.1, 0.2, { lift: 0.8, soft: 1 }); L.prop('vidphone', 0.8, -21.2, N, { lift: 0.8, soft: 1 });
  L.prop('shelf', -4.68, -20, E); L.prop('shelf', -4.68, -22, E); L.prop('cabinet', 4.6, -23, W); L.prop('cabinet', 4.6, -22.5, W); L.prop('gchair', -2, -19.6, N - 0.5); L.prop('sofa', 4.5, -19, W);
};

// ------------------------------------------------------------------ yards
B.yard = L => {
  L.room(-26, -50, 26, 14, { open: true, edge: 4, style: 'yard', h: 40 });
  L.mark('gate', 0, 11, N);
  L.block(-22, -2, -14, 6, 3.4, { kind: 'shed', mat: 'rcorr' });
  L.prop('locker', -13.7, 1, E); L.prop('locker', -13.7, 2.4, E); L.use('locker', -12.6, 1.7, -13.6, 1.7, 1.3);
  const S_ = [[-6, -8, 0.1], [6, -6, 1.5], [14, -14, 0.2], [-14, -16, 1.6], [0, -20, 0.4], [-20, -28, 0], [18, -28, 1.4], [-8, -32, 1.5], [10, -32, 0.1], [20, 2, 0.3], [-20, -40, 1.2], [20, -42, 0.5]];
  for (const [x, z, r] of S_) L.prop('scrap', x, z, r);
  L.prop('wreck', 8, 4, 0.8); L.prop('wreck', -4, -14, 2); L.prop('dumpster', 4, -12, 0.3); L.prop('dumpster', -10, -24, 1.2); L.prop('barrier', 2, -28, 0); L.prop('barrier', 12, -22, 1);
  L.prop('gen', -11, 5, 0.4); L.prop('barrel', 10, -2); L.prop('barrel2', 10.7, -1.6); L.prop('barrel', -2, 0); L.prop('tcart', -12, -1, 0.3);
  L.prop('crusher', 0, -42, 0); L.prop('scrap', 0, -42, 0, { lift: 1, s: 0.6, soft: 1 });
  L.use('crusher', 4.4, -39.5, 3.3, -39.5, 1.4);
  for (const [x, z] of [[-24, 10], [24, 10], [-24, -46], [24, -46], [24, -18]]) L.prop('floodlight', x, z, Math.atan2(-x, -18 - z));
  L.zone('-', [0, -34], [-12, -36], [12, -38], [-16, -22], [16, -20], [6, -24], [-4, -26], [22, -10], [-22, -10], [8, -44], [-8, -45]);
  L.meta.far = 'city';
};
B['yard:wedge'] = L => {
  L.room(-24, -50, 24, 14, { open: true, edge: 1.2, style: 'road', h: 40 });
  L.mark('start', 0, 10, N); L.mark('post', 4, 3, -0.6);
  L.prop('booth', 7, 2, W); L.prop('patrol', -6, 6, 0.3); L.prop('patrol', 9, -6, -0.5); L.prop('hover', -3, 12.5, E);
  for (const x of [-10, -7, 3, 12]) L.prop('barrier', x, -4, 0);
  L.prop('sandbags', -2, -8, 0.1); L.prop('sandbags', 5, -14, -0.3); L.prop('sandbags', -9, -18, 0.4);
  L.prop('wreck', 0, -24, 0.7); L.prop('wreck', 12, -26, 2.2); L.prop('truck', -13, -30, 1.2, { tint: '#807870' }); L.prop('car', 6, -34, 0.2, { tint: '#6a645c' });
  L.prop('barrier', -4, -32, 0.5); L.prop('barrier', 14, -16, 1.2); L.prop('mcrate', 2, -2, 0.2); L.prop('gen', 10, 6);
  for (const [x, z] of [[-16, -2], [16, -2], [-18, -40], [18, -40]]) L.prop('floodlight', x, z, Math.atan2(-x, -20 - z));
  L.zone('-', [0, -44], [-8, -40], [8, -42], [-18, -30], [18, -32], [4, -38], [-14, -44], [16, -44], [-2, -36]);
  L.meta.far = 'hills';
};

// ------------------------------------------------------------------ Rosen Association
B.rosen = L => {
  roofEdge(L, -18, -22, 18, 16, 'rosenroof');
  L.prop('patrol', 0, 11, E); L.mark('pad', 0, 8, N); L.mark('meet', 0.5, 4, S); L.meta.pads = [[0, 11]];
  const cage = (name, x, z, w, d, h) => { const sx = Math.sign(x); L.block(x - w / 2, z - d / 2, x + w / 2, z + d / 2, h, { kind: 'cage', see: true, fine: 1 });
    L.use(name, x - sx * (w / 2 + 0.8), z, x, z, 1.0); Object.assign(L.marks[name], { ax: x - sx * 0.5, az: z, ayaw: sx > 0 ? W : E }); };
  cage('cage1', -7, -2, 3, 3.4, 2.6); cage('cage2', 8, -10, 3, 3, 3); cage('cage3', -8, -11, 3.4, 4, 3); cage('cage4', 8, -1, 3, 3, 2.6);
  L.prop('perch', 7.5, -10, W, { soft: 1 }); L.marks.cage2.ay = 1.03; L.marks.cage2.t[1] = 1.25;
  L.prop('stump', -7.8, -2.6, 0, { soft: 1, s: 0.8 });
  L.mark('g1', -4, -6, E); L.mark('g2', 5, -5, W);
  L.block(-5, -22, 5, -17, 5, { kind: 'hut', mat: 'marble', c: '#c4c4c0', fine: 1 }); L.use('lift', 0, -15.8, 0, -17, 1.4);
  for (const [x, z] of [[-14, 8], [14, 8], [-14, -16], [14, -16], [-3, -8], [3, 0]]) L.block(x - 1, z - 1, x + 1, z + 1, 0.6, { kind: 'planter' });
  L.meta.far = 'seattle'; L.meta.drop = 80;
};
B['rosen:inside'] = L => {
  L.room(-8, -4, 8, 8, { style: 'rosen', h: 4.5, join: 'r', name: 'lounge' });
  L.room(-5, -14, 5, -4, { style: 'rosen2', h: 3.6, join: 'r', name: 'test' });
  L.mark('lounge', 0, 5, N); L.mark('r1', -1.2, 1.8, 0.3); L.mark('e1', 1.4, 1.2, -0.4);
  L.prop('lounge', -4.5, 2, E); L.prop('lounge', -4.5, 4.5, E + 0.3); L.prop('ctable', -2.8, 3.3, 0); L.prop('book', -2.8, 3.3, 0.4, { lift: 0.39, soft: 1, s: 0.8 });
  L.use('mag', -1.9, 3.3, -2.8, 3.3, 0.45);
  L.prop('sofa', 5.5, 3, W, { s: 1.2 }); L.prop('marm', 4, 5.6, N - 0.6);
  for (const [x, z] of [[-7, -3], [7, -3], [-7, 7], [7, 7]]) L.prop('plant', x, z, x, { s: 2 });
  L.block(5, -2.5, 6, 0.5, 1.05, { kind: 'pedestal' }); L.prop('statue', 5.5, -1, W, { lift: 1.05, soft: 1, s: 0.7 });
  L.use('exit', 0, 7, 0, 8, 1.4, { door: [0, 8, N] });
  // testing room
  L.block(-1.2, -10, 1.2, -9, 0.76, { kind: 'desk', mat: 'plain', c: '#d8d8d4' });
  L.prop('vk', -0.75, -9.45, N + 0.5, { lift: 0.76, soft: 1 });
  L.prop('marm', 0, -11, S, { soft: 1 }); L.prop('marm', 2.8, -11.6, -0.7, { soft: 1 });
  L.mark('subject', 0, -11, S, { seat: 0 }); L.mark('e2', 2.8, -11.6, -0.7, { seat: 0 });
  L.mark('seat', 0, -8.2, N, { eye: 1.25 }); L.use('table', 0, -8.1, -0.75, -9.45, 0.9);
  L.mark('door', -0.8, -5.2, N); L.mark('door2', 0.9, -4.8, N);
  L.prop('chassis', -4, -13, 0.6); L.prop('cab', 0, -13.7, S);
};
B['rosen:proving'] = L => {
  L.room(-18, -22, 18, 18, { style: 'proving', h: 9 });
  L.mark('start', 0, 15, N);
  const cov = (x, z, w, d, h) => L.block(x - w / 2, z - d / 2, x + w / 2, z + d / 2, h, { kind: 'cover', mat: 'plain', c: '#c8ccd0' });
  cov(-5, 6, 3, 0.8, 1.2); cov(5, 6, 3, 0.8, 1.2); cov(0, -2, 1.6, 1.6, 4); cov(-10, -4, 0.8, 4, 1.2); cov(10, -4, 0.8, 4, 1.2);
  cov(-6, -10, 1.6, 1.6, 4); cov(6, -10, 1.6, 1.6, 4); cov(0, -14, 4, 0.8, 1.2); cov(-13, 8, 1.6, 1.6, 4); cov(13, 8, 1.6, 1.6, 4); cov(0, 9, 2, 0.8, 1.2);
  for (let i = 0; i < 6; i++) { const x = -12.5 + i * 5; L.prop('pod', x, -20.5, 0); L.prop('chassis', x, -20.5, 0, { lift: 0.3, soft: 1 }); }
  for (const z of [-12, 0, 12]) { L.prop('pod', -16.8, z, E); L.prop('pod', 16.8, z, W); }
  L.zone('-', [-10, -18], [0, -18], [10, -18], [-15, -6], [15, -6], [-14, -16], [14, -16], [-4, -12], [4, -12]);
};

// ------------------------------------------------------------------ vet, tenderloin
B.vet = L => {
  L.room(-5, -4, 5, 5, { style: 'vet', h: 3.2, join: 'v', name: 'front' });
  L.room(-5, -12, 5, -4, { style: 'shop', h: 3.6, name: 'shop' });
  L.gap('z', -4, 1.5, 3.5, { frame: 1, h: 2.5 });
  L.mark('entry', -1, 4, N);
  L.block(-3.5, -1.2, 0.5, -0.5, 1.05, { kind: 'counter', mat: 'walnut', top: '#d0ccc0' }); L.mark('desk', -1.5, -1.9, S);
  L.prop('carrier', -1.2, -0.85, 1.3, { lift: 1.05, soft: 1 }); L.prop('register', -3, -0.85, N, { lift: 1.05, soft: 1, s: 0.8 });
  L.prop('bench', -4.6, 2.5, E); L.prop('plastic', 4.4, 3.5, W); L.prop('plastic', 4.4, 2.7, W); L.prop('plant', 4.4, 4.4, 0, { s: 1.6 });
  L.prop('stable', 4.6, 0.5, W, { s: 1.3 }); L.prop('vidphone', 4.6, 0.5, W, { lift: 0.72, soft: 1 }); L.use('phone', 3.7, 0.5, 4.6, 0.5, 0.95);
  L.mark('shopdoor', 2.5, -4.6, -0.6);
  L.prop('workbench', -2, -11.5, S); L.use('bench', -2, -10.3, -2, -11.5, 1.1);
  L.prop('examtable', -1.5, -7.5, 0); L.prop('stray', -1.5, -7.5, 1.2, { lift: 0.92, soft: 1, s: 0.9 });
  for (const z of [-6.5, -7.6, -8.7, -9.8]) L.prop('rack', 4.65, z, W);
  L.prop('tcart', 2.5, -10.5, 0.2); L.prop('chest', -4.6, -6, E); L.prop('pen', -4.2, -9.8, E, { see: true }); L.prop('micro', -3.2, -11.4, 0.3, { lift: 0.935, soft: 1 });
};
B.tenderloin = L => {
  const st = { style: 'ruin3', h: 2.8 };
  L.room(-1.4, -30, 1.4, 4, { ...st, name: 'hall' });
  L.room(1.4, -14, 6, -9, { ...st, name: 'a' }); L.gap('x', 1.4, -12.2, -10.8, { frame: 1 });
  L.room(-6, -22, -1.4, -17, { ...st, name: 'b' }); L.gap('x', -1.4, -20.2, -18.8, { frame: 1 });
  L.room(-4, -38, 4, -30, { style: 'ruin', h: 2.8, name: 'apt' }); L.door('door', 'z', -30, -0.7, 0.7);
  L.mark('lift', 0, 3, N); L.mark('hallmid', 0, -12, N); L.use('door', 0, -29, 0, -30, 1.4); L.mark('inside', 0, -32.5, N);
  L.prop('mattress', -2.8, -36.5, 0.2); L.prop('wchair', 2, -36, 1, { rx: 1.5, lift: 0.2 }); L.prop('wchair', -1, -37, 2); L.prop('box', 3.2, -32, 0.4, { s: 1.3 }); L.prop('drawers', 3.7, -34.5, W);
  L.prop('bag', 1, -37, 0, { soft: 1, s: 1.1 }); L.prop('case', -3, -31.5, 1, { soft: 1 }); L.prop('shelf', 0, -37.68, S);
  L.prop('sofa', 5.4, -11.5, W); L.prop('box', -5, -20, 0.3, { s: 1.5 }); L.prop('armchair', -4.5, -18, 2.5);
  L.zone('hall', [0, -27], [4, -11.5], [-4, -19.5], [0, -24], [3, -13], [-3.5, -21], [0.5, -20]);
};

// ------------------------------------------------------------------ opera house
B.opera = L => {
  L.room(-11, -14, 11, 12, { style: 'opera', h: 13, name: 'house', join: 'op' });
  L.room(-9, -26, 9, -14, { style: 'stage', h: 12, name: 'stage', join: 'op' });
  L.room(9, -24, 16, -16, { style: 'back', h: 6, name: 'wing', join: 'op' });
  L.room(11, -44, 14, -24, { style: 'back', h: 3.2, name: 'corr', join: 'op' });
  L.room(14, -38, 22, -28, { style: 'back', h: 5, name: 'store', join: 'op' });
  L.room(4, -40, 11, -32, { style: 'back', h: 5, name: 'store2', join: 'op' });
  L.mark('entry', 0, 10.5, N);
  for (let z = 7; z > -10; z -= 1.15) for (const x of [-7.6, -5.2, -2.8, 2.8, 5.2, 7.6]) L.prop('seatrow', x, z, N, { k: 0.95 });
  L.mark('seat', 0.6, -6, N);
  L.meta.stage = [-9, -26, 9, -15];
  L.mark('stage', -1.5, -19, 0.2); L.mark('stage2', 1.8, -19.5, -0.4);
  L.block(-7, -24, -4, -23.6, 5, { kind: 'flat', i: 0 }); L.block(4, -24.5, 7.5, -24.1, 5, { kind: 'flat', i: 1 }); L.block(-1, -23, 1, -22, 1, { kind: 'altar' });
  L.mark('wing', 10.5, -18, W);
  L.prop('costumes', 15.4, -20, W); L.prop('crate2', 12.5, -22.5, 1.2); L.prop('ladder', 15.5, -17.2, W);
  L.block(16, -33.2, 19.5, -32.8, 3.5, { kind: 'flat', i: 2 }); L.block(6, -36.2, 9, -35.8, 3.5, { kind: 'flat', i: 3 });
  L.prop('costumes', 21.4, -30, W); L.prop('costumes', 18, -37.4, S); L.prop('mcrate', 20, -35.5, 0.3); L.prop('crate2', 5, -38.5, 0); L.prop('gchair', 9.5, -39, 0.4); L.prop('statue', 5, -33.5, 1, { s: 1.2 });
  L.zone('back', [12.5, -42], [20, -30], [17, -36], [5.5, -37.5], [8, -33.5], [20.5, -34], [12.5, -39]);
  L.use('dressing', 12.5, -43, 12.5, -44, 1.4, { door: [12.5, -44, S] });
};
B['opera:room'] = L => {
  L.room(-3, -3, 3, 3, { style: 'dressing', h: 3 });
  L.mark('door', 0, 2.3, N); L.mark('door2', 1.2, 2.2, N + 0.5);
  L.prop('vanity', -0.5, -2.72, S); L.prop('chair', -0.5, -1.9, 0.3, { soft: 1 }); L.mark('mirror', -0.5, -1.9, 0.2, { seat: 0 });
  L.prop('costumes', 2.7, -1.2, W); L.prop('sofa', -2.55, 0.8, E);
  L.prop('stable', 2.6, 1, W, { s: 1.2 }); L.prop('vidphone', 2.6, 1, W, { lift: 0.66, soft: 1 }); L.use('phone', 1.8, 1, 2.6, 1, 0.9);
};

// ------------------------------------------------------------------ Mission Street
B.mission = L => {
  L.room(-12, -8, 12, 12, { style: 'mission', h: 9, name: 'lobby', join: 'm' });
  L.room(-2.5, -14, 2.5, -8, { style: 'mission2', h: 4, name: 'pass', join: 'm' });
  L.room(-12, -32, 12, -14, { style: 'mission2', h: 4, name: 'bullpen', join: 'm' });
  L.room(-5, -41, 5, -32, { style: 'chief2', h: 3.6, name: 'office' }); L.gap('z', -32, -1, 1, { frame: 1, h: 2.6 });
  L.room(12, -27, 24, -19, { style: 'freight', h: 4, name: 'freight', join: 'm' });
  L.mark('lobby', 0, 9, N); L.mark('c1', 1.4, 7.6, -0.6);
  L.block(-4, -3, 4, -2, 1.15, { kind: 'counter', mat: 'panels', top: '#2a2622' }); L.mark('desk', 0.5, -3.7, S);
  L.prop('terminal', -1.5, -2.5, N, { lift: 1.15, soft: 1 }); L.prop('files', 1.5, -2.5, 0, { lift: 1.15, soft: 1 });
  L.mark('p1', -6, 4, 1.2); L.mark('p2', 7, -1, -1.2); L.mark('g1', -2.5, 3.5, 1.0);
  for (const [x, z] of [[-7, -4], [7, -4], [-7, 3], [7, 3], [-7, 9], [7, 9]]) L.block(x - 0.6, z - 0.6, x + 0.6, z + 0.6, 9, { kind: 'column' });
  L.prop('scanner', -10.5, 0, E); L.use('scanner', -9.2, 0, -10.5, 0, 1.4);
  L.prop('payphone', 11.85, 5, W, { lift: 1.0, soft: 1, s: 1.2 }); L.use('payphone', 10.9, 5, 11.9, 5, 1.45);
  for (const z of [-5, 8]) { L.prop('bench', -11.5, z, E); L.prop('bench', 11.5, z + 1, W); }
  L.block(-4, 4, -2.5, 5, 1.0, { kind: 'pedestal' }); L.block(3, 0.5, 4.5, 1.5, 1.0, { kind: 'pedestal' });
  // bullpen
  for (const x of [-8, -3.5, 3.5, 8]) for (const z of [-18, -23, -28]) {
    if (x === 8 && z === -23) continue;
    L.prop('desk', x, z, S); L.prop('ochair', x + 0.3, z - 0.9, S); L.prop((x + z) % 2 ? 'typer' : 'terminal', x - 0.3, z, N, { lift: 0.79, soft: 1 });
  }
  for (let i = 0; i < 10; i++) L.prop('cabinet', -11.6, -16 - i * 0.5 - (i > 4 ? 8 : 0), E);
  for (let i = 0; i < 4; i++) L.prop('locker', 6 + i * 1.3, -31.7, S);
  // office
  L.mark('office', 0, -35, N); L.mark('odoor', 0.3, -32.8, N); L.mark('r1', 1.8, -35.6, -2.4);
  L.block(-1.4, -38.2, 1.4, -37.2, 0.8, { kind: 'desk', mat: 'wood' }); L.prop('gchair', 0, -39, S, { soft: 1 }); L.mark('gdesk', 0, -39, S, { seat: 0 });
  L.prop('files', 0.3, -37.7, 0.3, { lift: 0.8, soft: 1 }); L.prop('lamp', -1, -37.8, 0.5, { lift: 0.8, soft: 1, s: 0.7 });
  L.prop('shelf', -4.68, -36, E); L.prop('shelf', -4.68, -38.5, E); L.prop('sofa', 4.5, -38, W); L.prop('cconsole', 0, -40.68, S);
  // freight
  L.mark('lift', 21, -23, W); L.prop('mcrate', 16, -25.5, 0.2); L.prop('crate2', 17, -20.5, 1.3); L.prop('htruck', 23, -26, 1); L.prop('sacks', 22.5, -20, 0);
  L.zone('bullpen', [-10, -16], [10, -16], [0, -16], [-6, -20.5], [6, -20.5], [-10, -25], [0, -21], [10, -30]);
  L.zone('lobby', [-9, 10], [9, 10], [0, 10.5], [-10, 2], [10, 0], [-5, 6], [5, 6], [0, 2]);
  L.zone('lift', [6, -21], [6, -25.5], [0, -20], [10, -16], [10, -30], [0, -26], [-5, -25.5], [1, -16]);
};

// ------------------------------------------------------------------ museum
B.museum = L => {
  const st = { style: 'museum', h: 5.5, join: 'g' };
  L.room(-6, 0, 6, 10, { ...st, name: 'entry' });
  L.room(-14, -18, 14, 0, { ...st, name: 'g1' });
  L.room(-3, -24, 3, -18, { ...st, name: 'pass' });
  L.room(-12, -40, 12, -24, { ...st, name: 'g2' });
  L.room(6, 2, 14, 9, { ...st, name: 'shop', style: 'giftshop' });
  L.mark('entry', 0, 8.5, N); L.mark('r0', 1.5, 7.5, N);
  L.block(-8, -9.3, -3, -8.7, 3.6, { kind: 'gwall' }); L.block(3, -9.3, 8, -8.7, 3.6, { kind: 'gwall' });
  L.block(-0.3, -35, 0.3, -29, 3.6, { kind: 'gwall' });
  L.use('scream', -12.2, -9, -14, -9, 1.9); L.meta.scream = [-14, -9, E]; L.meta.sea = [6, -40, S];
  L.mark('far', 6, -37.6, N); L.mark('v1', -6, -31, W); L.mark('v2', 9, -30, E); L.mark('v3', 3, -27, 2.5);
  for (const [x, z, r] of [[-5.5, -5, 0], [5.5, -13, 0], [-6, -32, E], [6, -32, E], [10, -5, E]]) L.prop('bench', x, z, r, { s: 1.3 });
  for (const [x, z] of [[-10, -3], [10, -15], [-9, -37], [-9, -27], [0, -14]]) { L.block(x - 0.5, z - 0.5, x + 0.5, z + 0.5, 1.1, { kind: 'pedestal' }); L.prop(x ? 'bust' : 'statue', x, z, x, { lift: 1.1, soft: 1, s: x ? 1.4 : 0.8 }); }
  L.block(11.5, 3.5, 12.2, 7.5, 1.0, { kind: 'counter', mat: 'walnut', top: '#d8d4cc' }); L.mark('shop', 10.3, 5.5, W); L.mark('clerk', 13, 5.5, W);
  L.prop('display', 9, 2.3, E); L.prop('display', 9, 8.7, E); L.prop('books', 11.85, 4.5, E, { lift: 1, soft: 1 });
  L.zone('gallery', [-10, -38], [-10, -26], [10, -26], [0, -21], [-4, -38], [10, -36], [-2, -26]);
  L.zone('gallery2', [-12, -15], [12, -12], [-12, -6], [12, -3], [0, -3], [-5, -16], [6, -16], [0, 4]);
};
B['museum:lift'] = L => {
  L.room(-1.8, -1.8, 1.8, 1.8, { style: 'lift', h: 2.8 });
  L.mark('inside', -0.9, 1.0, 2.4); L.mark('l1', -1.0, -1.0, 0.6); L.mark('l2', 1.0, -0.6, -1.0);
  L.use('book', -0.5, 0.6, 0.5, 0.3, 0.05, { thing: 'book' });
};

// ------------------------------------------------------------------ St. Francis
B.hotel = L => {
  L.room(-5, -5, 5, 4, { style: 'hotel', h: 3.4, name: 'suite' });
  L.room(-2, 4, 2, 7, { style: 'hotel', h: 3.4, join: 'x' }); L.rooms[0].join = 'x';
  L.room(-22, 7, 22, 10.5, { style: 'hcorr', h: 3.2, name: 'corr', join: 'x' });
  L.room(22, 4, 30, 14, { style: 'hcorr', h: 4, name: 'lifts', join: 'x' });
  L.room(-16, 10.5, -9, 17, { style: 'hotel', h: 3.2, name: 'r2' }); L.gap('z', 10.5, -13.3, -11.7, { frame: 1 });
  L.room(9, 0, 16, 7, { style: 'hotel', h: 3.2, name: 'r3' }); L.gap('z', 7, 11.7, 13.3, { frame: 1 });
  L.prop('rtable', 0, -1, 0, { s: 1.2 }); L.prop('files', 0, -0.9, 0.2, { lift: 0.94, soft: 1 });
  L.mark('table', 0, 0.6, N); L.use('files', 0, 0.3, 0, -0.9, 0.95); L.mark('t2', 1.3, -1.2, W);
  L.mark('door', 0, 5.5, N); L.mark('window', -2.5, -4.2, 0.5);
  L.prop('sofa2', -4.5, 0, E); L.prop('gchair', 3.8, -3.6, -0.8); L.prop('gchair', 1.2, -2.3, -0.6);
  L.prop('stable', 4.5, 1, W, { s: 1.3 }); L.prop('bag2', 4.5, 1, W, { lift: 0.72, soft: 1 }); L.use('purse', 3.6, 1, 4.5, 1, 0.85);
  L.prop('cconsole', 2.5, 3.68, N); L.prop('flamp', -4.4, -4.3); L.prop('flamp', 4.4, 3.3);
  L.prop('cconsole', -7, 7.32, S); L.prop('cconsole', 7, 10.18, N); L.prop('cconsole', -18, 10.18, N); L.prop('cconsole', 18, 7.32, S);
  L.prop('tcart', 5, 7.6, 0.1); L.prop('sofa', -5, 10, N); L.prop('armchair', 15, 10, N + 0.3); L.prop('case', -10, 7.5, 0.3);
  L.prop('bed', -12.5, 15.8, N, { s: 1.1 }); L.prop('bed', 12.5, 1.2, S, { s: 1.1 }); L.prop('drawers', 15.7, 4, W); L.prop('armchair', -15, 12, 2);
  L.prop('sofa', 26, 13.4, N); L.prop('plant', 29.3, 4.7, 0, { s: 2 }); L.block(25.5, 8.5, 26.5, 9.5, 4, { kind: 'column' });
  L.zone('corridor', [28, 7], [28, 11], [20, 9], [-20, 9], [-12.5, 13.5], [12.5, 4], [-17, 8.5], [16, 8.5], [24, 12]);
};

// ------------------------------------------------------------------ sky
B.sky = L => { L.bounds = [-2000, -4000, 2000, 500]; L.terrain = () => 0; for (const m of ['truck', 'patrol', 'escape', 'home', 'night']) L.mark(m, 0, 0, N); L.meta.sky = 1; };
