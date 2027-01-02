// Terrain, set layouts and collision. Pure data shared by simulation and renderer.
// Yaw 0 faces +Z; forward is (sin(yaw), cos(yaw)).
import { clamp, lerp, smooth, rng, makeNoise, hash } from './util.js';

const TAU = Math.PI * 2;
const rad = (d) => (d * Math.PI) / 180;
export const polar = (deg, r) => [Math.sin(rad(deg)) * r, Math.cos(rad(deg)) * r];
const faceTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
// local offset -> world
export const local = (o, lx, lz) => { const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0); return [o.x + lx * c + lz * s, o.z - lx * s + lz * c]; };

// ------------------------------------------------------------------ collision
// Shapes: {x,z,r} circle or {x,z,hw,hd,yaw} box.
export function pushOut(p, r, shapes) {
  let hit = null;
  for (const s of shapes) {
    const dx = p.x - s.x, dz = p.z - s.z;
    if (s.r !== undefined) {
      const m = s.r + r, d2 = dx * dx + dz * dz;
      if (d2 >= m * m) continue;
      const d = Math.sqrt(d2) || 1e-4;
      const nx = d2 ? dx / d : 1, nz = d2 ? dz / d : 0;
      p.x = s.x + nx * m; p.z = s.z + nz * m; hit = { nx, nz, s };
    } else {
      const lim = s.hw + s.hd + r;
      if (Math.abs(dx) > lim || Math.abs(dz) > lim) continue;
      const c = Math.cos(s.yaw || 0), sn = Math.sin(s.yaw || 0);
      const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
      const qx = clamp(lx, -s.hw, s.hw), qz = clamp(lz, -s.hd, s.hd);
      let ox = lx - qx, oz = lz - qz, d = Math.hypot(ox, oz), push;
      if (d >= r) continue;
      if (d > 1e-5) { ox /= d; oz /= d; push = r - d; }
      else {
        const px = s.hw - Math.abs(lx), pz = s.hd - Math.abs(lz);
        if (px < pz) { ox = Math.sign(lx) || 1; oz = 0; push = px + r; } else { ox = 0; oz = Math.sign(lz) || 1; push = pz + r; }
      }
      const nx = ox * c + oz * sn, nz = -ox * sn + oz * c;
      p.x += nx * push; p.z += nz * push; hit = { nx, nz, s };
    }
  }
  return hit;
}
export function blocked(x, z, r, shapes) { return !!pushOut({ x, z }, r, shapes); }

// ------------------------------------------------------------------ terrain
const BIOMES = {
  base: { amp: 5, freq: 0.006, rough: 0.35, rocks: 0.5, tint: [1, 0.97, 0.94], far: 90 },
  plain: { amp: 7, freq: 0.005, rough: 0.3, rocks: 0.35, tint: [1.02, 0.98, 0.95], far: 80 },
  valley: { amp: 6, freq: 0.006, rough: 0.35, rocks: 0.5, tint: [1, 0.96, 0.92], far: 120 },
  rocky: { amp: 8, freq: 0.008, rough: 0.6, rocks: 1.6, tint: [0.95, 0.93, 0.92], far: 160 },
  ares: { amp: 6, freq: 0.009, rough: 0.5, rocks: 1.5, tint: [0.96, 0.94, 0.93], far: 160 },
  canyon: { amp: 5, freq: 0.006, rough: 0.3, rocks: 0.6, tint: [0.93, 0.9, 0.88], far: 200 },
  crater: { amp: 10, freq: 0.007, rough: 0.6, rocks: 1.1, tint: [1.04, 0.97, 0.9], far: 180, craters: 26 },
  ramp: { amp: 6, freq: 0.01, rough: 0.8, rocks: 1.3, tint: [0.98, 0.93, 0.9], far: 220 },
  crash: { amp: 5, freq: 0.012, rough: 0.6, rocks: 1.2, tint: [0.98, 0.93, 0.9], far: 220 },
  basin: { amp: 4, freq: 0.006, rough: 0.3, rocks: 0.3, tint: [1.06, 1, 0.93], far: 200, dunes: 1 },
  mav: { amp: 4, freq: 0.007, rough: 0.3, rocks: 0.4, tint: [1.06, 1, 0.93], far: 200, dunes: 1 },
};
export const BIOME_NAMES = Object.keys(BIOMES);

function crater(d, R, depth) {
  // d: distance from centre
  const t = d / R;
  if (t > 2.2) return 0;
  const bowl = t < 1 ? -depth * (1 - t * t) : 0;
  const rim = depth * 0.32 * Math.exp(-((t - 1) * (t - 1)) / 0.03) + (t > 1 ? depth * 0.2 * Math.exp(-(t - 1) * 3.5) : depth * 0.2 * smooth(0.6, 1, t));
  return bowl + rim;
}
const hill = (x, z, cx, cz, r, h) => { const d = Math.hypot(x - cx, z - cz) / r; return d >= 1 ? 0 : h * (0.5 + 0.5 * Math.cos(d * Math.PI)); };

// A terrain is a height function over a rectangle, sampled lazily into a grid for speed.
export function makeTerrain(biome, seed, o = {}) {
  const B = BIOMES[biome] || BIOMES.plain;
  const N = makeNoise(hash(biome + seed)), R = rng(biome + ':' + seed);
  const cx = o.cx || 0, cz = o.cz || 0, half = o.half || 400;
  const path = o.path || ((z) => 0);
  const craters = [];
  for (let i = 0; i < (B.craters || 5); i++) {
    const r = 10 + R() * (B.craters ? 45 : 18);
    const x = cx + (R() * 2 - 1) * half, z = cz + (R() * 2 - 1) * half;
    if (o.path && Math.abs(x - path(z)) < r + 22) continue;
    if (!o.path && Math.hypot(x - cx, z - cz) < r + 90) continue;
    craters.push([x, z, r, r * 0.22]);
  }
  const feats = o.feats || [];
  const flats = o.flats || [];
  const len = o.len || 600;

  const raw = (x, z) => {
    let h = N.fbm(x * B.freq, z * B.freq, 4) * B.amp * 2;
    h += N.fbm(x * 0.045 + 40, z * 0.045, 2) * B.rough * 1.6;
    h += N(x * 0.16, z * 0.16 + 9) * B.rough * 0.18;
    if (B.dunes) h += (Math.sin(x * 0.05 + z * 0.03 + N(x * 0.01, z * 0.01) * 3) * 0.5 + 0.5) ** 2 * 1.6;
    const side = x - path(z);
    switch (biome) {
      case 'valley': // Lewis Valley: a rise on the western side
        h += smooth(35, 150, -side + N(z * 0.01, 3) * 20) * 34 * smooth(len * 0.75, len * 0.45, z);
        h += crater(Math.hypot(side - 150, z - len * 0.62), 95, 22);
        break;
      case 'canyon': {
        const w = 95 + N(z * 0.004, 1) * 40, e = Math.abs(side) - w + N.fbm(x * 0.02, z * 0.02, 3) * 25;
        const wall = smooth(0, 110, e);
        const terr = wall * 70; const st = 14;
        h += terr + (Math.floor(terr / st) * st + smooth(0.3, 1, (terr / st) % 1) * st - terr) * 0.25 + N.ridge(x * 0.012, z * 0.012, 3) * 22 * wall;
        break;
      }
      case 'crater':
        if (o.path) { h += crater(Math.hypot(side - 260, z - len * 0.5), 170, 40) ; h += crater(Math.hypot(side + 280, z - len * 0.55), 180, 40); }
        break;
      case 'ramp':
        h -= clamp(z, -100, len + 100) * 0.09;
        h += smooth(45, 160, Math.abs(side) + N(z * 0.015, 5) * 25) * 45;
        h += N.ridge(x * 0.03, z * 0.03, 2) * 1.5;
        break;
      case 'crash':
        h -= clamp(z, -150, 150) * 0.08;
        h += smooth(70, 200, Math.abs(x) + N(z * 0.015, 5) * 25) * 50;
        break;
      case 'rocky': case 'ares':
        if (o.peaks) for (const s of [-1, 1]) h += hill(x + N(x * 0.02, z * 0.02) * 15, z, o.peaks[0] + s * 75, o.peaks[1], 85, 38 + s * 6);
        break;
      case 'basin': case 'mav': {
        const d = Math.hypot(x - cx, z - cz);
        h += smooth(half + 500, half + 1600, d) * 160 * (0.6 + N.ridge(x * 0.004, z * 0.004, 3) * 0.6);
        break;
      }
    }
    for (const c of craters) { if (Math.abs(x - c[0]) < c[2] * 2.2 && Math.abs(z - c[1]) < c[2] * 2.2) h += crater(Math.hypot(x - c[0], z - c[1]), c[2], c[3]); }
    // distant rim mountains
    const d = Math.hypot(x - cx, z - cz);
    const rim = smooth(half * 1.1, half * 1.1 + 1800, d);
    if (rim > 0) { const m = smooth(-0.25, 0.35, N(x * 0.0007 + 5, z * 0.0007)); h += rim * B.far * 1.6 * m * (0.2 + N.ridge(x * 0.0013, z * 0.0013, 4) * 1.2); }
    return h;
  };
  for (const f of flats) f.h ??= raw(f.x, f.z);
  const height = (x, z) => {
    let h = raw(x, z);
    for (const f of flats) {
      const d = Math.hypot(x - f.x, z - f.z);
      if (d < f.r + f.e) h = lerp(f.h, h, smooth(f.r, f.r + f.e, d));
    }
    for (const f of feats) h += f(x, z);
    return h;
  };
  return { biome, B, cx, cz, half, height, raw, craters, seed: hash(biome + seed) };
}

// Cache heights on a grid so physics and the mesh agree exactly.
export function gridTerrain(T, cell = 2) {
  const n = Math.ceil((T.half * 2) / cell), x0 = T.cx - T.half, z0 = T.cz - T.half, W = n + 1;
  const H = new Float32Array(W * W);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) H[j * W + i] = T.height(x0 + i * cell, z0 + j * cell);
  const at = (x, z) => {
    const fx = (x - x0) / cell, fz = (z - z0) / cell;
    if (fx < 0 || fz < 0 || fx >= n || fz >= n) return T.height(x, z);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * W + i;
    const a = H[k], b = H[k + 1], c = H[k + W], d = H[k + W + 1];
    // same diagonal as the render mesh
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  };
  return Object.assign(T, { grid: { H, n, cell, x0, z0 }, at });
}

// ------------------------------------------------------------------ props
const FOOT = { // collision footprint per model: [hw, hd, ox, oz] or radius
  rover: [1.65, 3.0, 0, 0], trailer: [1.65, 3.0, 0, 0], mdv: [4.2, 3.3, 0.6, 0], lander: [0.95, 0.7, 0, 0],
  tent: 2.0, pathfinder: 1.1, rtg: 0.4, flag: 0.15, junk: 1.2, lockbox: [1.0, 1.3, 0, 0], solar: [1.0, 0.55, 0, 0],
  // interior
  oxygenator: [1.0, 0.38, 0, 0], regulator: [0.68, 0.4, 0, 0], reclaimer: [0.9, 0.35, 0.42, 0], console: [0.9, 0.4, 0, 0], bunk: [1.02, 0.5, 0, 0],
  table: [0.9, 0.45, 0, 0], med: [0.6, 0.27, 0.08, 0], galley: [0.82, 0.32, 0, 0], stores: [0.92, 0.32, 0, 0], suitrack: [1.1, 0.3, 0, 0],
  tanks: [0.85, 0.4, 0, 0], rig: [0.95, 0.4, -0.22, 0], crate: [0.4, 0.28, 0, 0], bin: 0.38, stool: 0.2, chair: 0.26,
};

function scene(kind) {
  const S = { kind, props: [], shapes: [], anchors: {}, spots: [] };
  S.add = (m, x, z, yaw = 0, extra = {}) => {
    const p = { m, x, z, yaw, ...extra }; S.props.push(p);
    const f = extra.foot !== undefined ? extra.foot : FOOT[m];
    if (f) {
      const k = extra.s || 1;
      if (typeof f === 'number') S.shapes.push({ x, z, r: f * k });
      else { const [cx, cz] = local(p, f[2] * k, f[3] * k); S.shapes.push({ x: cx, z: cz, hw: f[0] * k, hd: f[1] * k, yaw }); }
    }
    return p;
  };
  // anchor: where the player stands, what they face
  S.anchor = (name, x, z, lx = x, lz = z, extra = {}) => (S.anchors[name] = { x, z, lx, lz, ...extra });
  S.front = (name, p, d, extra) => { const [x, z] = local(p, extra?.ox || 0, d); return S.anchor(name, x, z, p.x, p.z, extra); };
  return S;
}

function addHab(S, x, z, yaw, st) {
  const down = st.has('breach');
  const hab = S.add(down ? 'habdown' : 'hab', x, z, yaw, { foot: null, parts: { lock1: !st.has('patched'), patch: st.has('patched'), dish: st.has('clean') }, lopsided: st.has('lopsided') });
  const P = (deg, r) => { const [a, b] = polar(deg, r); return local(hab, a, b); };
  if (!down) {
    S.shapes.push({ x, z, r: 6.4 });
    [0, 120, 240].forEach((d, i) => { if (i === 0 && st.has('patched')) return; const [a, b] = P(d, 7.3); S.shapes.push({ x: a, z: b, hw: 1.05, hd: 1.3, yaw: yaw + rad(d) }); });
    for (const [d, hw] of [[60, 0.9], [180, 1.7], [300, 1.7]]) { const [a, b] = P(d, 7.1); S.shapes.push({ x: a, z: b, hw, hd: 0.6, yaw: yaw + rad(d) }); }
    const [a, b] = P(90, 9); S.shapes.push({ x: a, z: b, r: 0.6 });
  } else {
    for (const d of [120, 240]) { const [a, b] = P(d, 7.3); S.shapes.push({ x: a, z: b, hw: 1.05, hd: 1.3, yaw: yaw + rad(d) }); }
  }
  return { hab, P };
}
function addMav(S, x, z, yaw, o = {}) {
  const m = S.add('mav', x, z, yaw, { foot: null, parts: { ascent: !!o.ascent && !o.stripped, plant: !o.stripped }, ...o });
  S.shapes.push({ x, z, r: 3.6 });
  for (let i = 0; i < 4; i++) { const [a, b] = polar(45 + i * 90, 6.3); const [px, pz] = local(m, a, b); S.shapes.push({ x: px, z: pz, r: 0.8 }); }
  if (o.stripped) S.add('mavtop', x, z, yaw, { y: 6.4, foot: null, parts: { tarp: o.tarp !== false } });
  return m;
}
function addRover(S, x, z, yaw, st, extra = {}) {
  return S.add('rover', x, z, yaw, { parts: { kit: st.has('rovermod') || st.has('rig2'), racks: st.has('rig2') }, ...extra });
}
function addTrailer(S, x, z, yaw, st, extra = {}) {
  return S.add('trailer', x, z, yaw, { parts: { lid: false, balloon: st.has('balloon') }, ...extra });
}

// ------------------------------------------------------------------ Ares 3 site
export const BASE = { mav: [30, 62], mdv: [-44, -26], crest: [-22, 44], gully: [-40, 58] };
const terrainCache = new Map();
function cached(key, make) {
  if (!terrainCache.has(key)) { if (terrainCache.size > 3) terrainCache.delete(terrainCache.keys().next().value); terrainCache.set(key, make()); }
  return terrainCache.get(key);
}

function baseTerrain() {
  return cached('base', () => gridTerrain(makeTerrain('base', 1, {
    half: 256,
    flats: [{ x: 0, z: 0, r: 48, e: 50, h: 0 }, { x: 30, z: 62, r: 14, e: 25, h: 0.4 }, { x: -44, z: -26, r: 12, e: 20, h: 0 }],
    feats: [
      (x, z) => hill(x, z, -22, 44, 26, 2.6),
      (x, z) => -hill(x, z, -44, 58, 30, 3.2),
      (x, z) => hill(x, z, -75, 70, 45, 9),
      (x, z) => crater(Math.hypot(x - 120, z + 90), 30, 6),
    ],
  }), 2));
}

function baseScene(st, beat) {
  const S = scene('base');
  S.terrain = baseTerrain(); S.bound = { x: 0, z: 0, r: 150 };
  const { P } = addHab(S, 0, 0, 0, st);
  const driving = beat.kind === 'drive';
  const A = (n, d, r, lr = 6) => { const [x, z] = P(d, r), [lx, lz] = P(d, lr); S.anchor(n, x, z, lx, lz); };
  A('airlock1', 0, st.has('breach') || st.has('patched') ? 7.8 : 9.6);
  A('airlock2', 120, 9.6); A('arec', 60, 8.8, 7);
  S.anchor('inhab', 0.5, 2.5, 0.5, 1); S.anchor('inhab2', -2.6, -1.5, -3.4, -2.2);

  const mav = addMav(S, BASE.mav[0], BASE.mav[1], faceTo(...BASE.mav, 0, 9), { ascent: st.has('mav') });
  S.front('mav', mav, 8.6, { tall: 14 });
  const mdv = S.add('mdv', BASE.mdv[0], BASE.mdv[1], 2.4);
  S.front('mdv', mdv, 4.8);

  // rovers west of Airlock 1
  const r2 = { x: -13, z: 17, yaw: -1.9 }, r1 = { x: -21, z: 12, yaw: -2.2 };
  const buried = beat.id === '2.survey' || beat.id.startsWith('1.') ? -0.35 : 0;
  if (!driving) {
    addRover(S, r2.x, r2.z, r2.yaw, st, { id: 'rover2', y: buried });
    if (st.has('trailer')) addTrailer(S, r1.x, r1.z, r1.yaw, st, { id: 'rover1' });
    else if (beat.fx === 'drill') addTrailer(S, r1.x, r1.z, r1.yaw, new Set(), { id: 'rover1', parts: { lid: true, balloon: false } });
    else S.add('rover', r1.x, r1.z, r1.yaw, { id: 'rover1', y: buried, parts: { kit: false, racks: false }, num: 1 });
  } else if (!beat.tow) {
    if (st.has('trailer')) addTrailer(S, r1.x, r1.z, r1.yaw, st, { id: 'rover1' }); else S.add('rover', r1.x, r1.z, r1.yaw, { id: 'rover1', parts: { kit: false, racks: false } });
  }
  S.front('rover2', r2, 0, { ox: 2.7 }); S.front('rover1', r1, 0, { ox: 2.7 });
  if (st.has('bedroom') || beat.fx === 'inflate') { const [x, z] = local(r2, 0, -5.6); S.add('tent', x, z, r2.yaw, { id: 'bedroom', s: 1.15, foot: driving ? null : 2, hidden: driving }); }

  // pop tents beside Airlock 2
  const t1 = { x: 17, z: -9, yaw: faceTo(17, -9, 8, -4.7) }, t2 = { x: 18.5, z: -2.5, yaw: faceTo(18.5, -2.5, 8, -4.7) };
  const tents = st.has('tents') && !st.has('breach') && !st.has('patched');
  if (tents || beat.id === '3.tents') {
    S.add('tent', t1.x, t1.z, t1.yaw, { id: 'tent1', later: tents ? 0 : 1, foot: tents ? 2 : null });
    S.add('tent', t2.x, t2.z, t2.yaw, { id: 'tent2', later: tents ? 0 : 5, foot: tents ? 2 : null });
  }
  S.front('tent1', t1, 3.4);

  // solar farm, three banks
  const banks = [['solar', 22, 8], ['solar2', 22, 17], ['solar3', 33, 12.5]];
  for (const [n, bx, bz] of banks) {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) S.add('solar', bx + (i - 1) * 2.3, bz + (j - 1) * 2.2, 0, { bank: n, foot: null, dusty: st.has('dusty') });
    S.shapes.push({ x: bx, z: bz, hw: 3.3, hd: 2.8, yaw: 0 });
    S.anchor(n, bx, bz + 3.8, bx, bz + 2.2);
  }
  S.anchor('weather', -8, 30, -30, 120, { far: true });
  S.anchor('waste', -16, -12, -16, -12);
  S.anchor('dig', -5, 20, -5.5, 21);
  S.add('mound', -5.8, 21.6, 0, { foot: null });
  if (st.has('bin') && !st.has('patched') && !st.has('breach') && !st.has('crops')) S.add('bin', 1.9, 9.2, 0);

  // Pathfinder bench
  const bench = { x: 9, z: 20, yaw: faceTo(9, 20, 0, 9) };
  if (st.has('pf')) {
    S.add('lander', bench.x, bench.z, bench.yaw, { id: 'lander', live: st.has('pflive') });
    S.add('sojourner', bench.x + 1.8, bench.z + 1.2, 0.6, { foot: null });
  }
  S.front('bench', bench, 2.0);
  if (st.has('cards')) for (let i = 0; i < 16; i++) {
    const a = rad(-80 + i * 10.6); const [x, z] = local(bench, Math.sin(a) * 4.2, Math.cos(a) * 4.2);
    S.add('card', x, z, bench.yaw + a + Math.PI, { foot: null, text: i.toString(16).toUpperCase() });
  }
  S.anchor('rocks', -2, 34, -2, 37, { stones: true });

  // the walk to the MAV and the search west
  S.anchor('path1', 9, 24, 30, 62); S.anchor('path2', 17, 38, 30, 62);
  S.anchor('west1', 6, 40, -20, 42); S.anchor('west2', -5, 42, -20, 44); S.anchor('west3', -14, 43, -30, 50);
  S.anchor('east1', 26, 32, 27, 33); S.anchor('east2', 40, 28, 41, 29);
  S.anchor('crest', BASE.crest[0], BASE.crest[1], 0, 0);
  S.anchor('gully', BASE.gully[0], BASE.gully[1], ...BASE.crest);
  S.anchor('locksite', 4, 46, 0, 0); S.anchor('locknear', 3, 22, 0, 0);
  if (st.has('breach') || st.has('patched')) {
    const k = st.has('breach') && !st.has('rolled') ? 'locksite' : 'locknear';
    const a = S.anchors[k];
    S.add('lockbox', a.x + 2.2, a.z + 1, 0.3, { id: 'lockbox', y: 1.0, roll: Math.PI / 2, foot: [1.3, 1.3, 0, 0] });
    S.add('debris', 1, 13, 0, { foot: null }); S.add('debris', 3, 17, 2, { foot: null });
  }
  if (st.has('wreck')) { S.add('strut', -30, 47, 0.7, { foot: null }); S.add('debris', 12, 4, 1, { foot: null }); S.add('strut', 13, -1, 2.2, { foot: null }); }
  S.add('crate', -9.5, -6, 0.4); S.add('crate', -10.3, -5.2, 1.1);
  if (st.has('spuds')) for (let i = 0; i < 5; i++) S.add('sack', -9 + (i % 3) * 0.8, 6 + ((i / 3) | 0) * 0.7, i, { foot: null });
  S.spawn = 'airlock1';
  S.park = { x: -8, z: 30, yaw: -0.6 };
  return S;
}

// ------------------------------------------------------------------ Hab interior
export const HAB_IN = { r: 6.0, h: 4.4 };
function habScene(st, beat) {
  const S = scene('hab'); S.indoor = true; S.bound = { x: 0, z: 0, r: 5.5 };
  const gone = st.has('gone') || beat.id === '21.farewell';
  // wall fittings, facing the centre
  const wall = (m, deg, r, name, d = 1.15, extra) => {
    const [x, z] = polar(deg, r); const p = S.add(m, x, z, rad(deg) + Math.PI, extra);
    if (name) S.front(name, p, d);
    return p;
  };
  [0, 120, 240].forEach((d, i) => {
    const patched = i === 0 && st.has('patched');
    const p = wall(patched ? 'patchwall' : 'hatch', d, 5.75, 'lock' + (i + 1), 1.3, { foot: null });
    S.shapes.push({ x: p.x, z: p.z, hw: 0.85, hd: 0.3, yaw: p.yaw });
  });
  wall('suitrack', 32, 5.3, 'suits');
  wall('med', 58, 5.35, 'med', 1.1);
  wall('console', 88, 5.15, 'console', 1.25);
  wall('stores', 146, 5.25, 'stores');
  wall('galley', 172, 5.3, 'galley');
  wall('bunk', 203, 5.0, 'bunks', 1.3);
  wall('bunk', 268, 5.0, 'bunk', 1.3);
  if (!gone) { wall('oxygenator', 298, 5.05, 'oxygenator', 1.25); wall('regulator', 323, 5.1, 'regulator', 1.25); }
  else { S.anchor('oxygenator', ...polar(298, 3.8), ...polar(298, 5)); S.anchor('regulator', ...polar(323, 3.85), ...polar(323, 5)); }
  wall('reclaimer', 341, 5.15, 'reclaimer', 1.2, { foot: gone ? null : undefined, hidden: gone });
  if (gone) S.props.pop();
  wall('tanks', 222, 5.05, 'o2tanks', 1.2);
  S.anchor('wall', ...polar(74, 4.4), ...polar(74, 6));

  // lab tables
  const lab = S.add('table', 2.3, -0.6, -Math.PI / 2 - 0.2, { id: 'lab' });
  S.front('lab', lab, 1.15);
  S.add('table', 1.2, -2.9, Math.PI * 0.9, { id: 'table2' });
  if (st.has('soj') && !st.has('pf')) S.add('sojourner', lab.x, lab.z, 0.8, { y: 0.93, foot: null });
  else if (st.has('soj') && beat.id === '10.sojourner') S.add('sojourner', lab.x, lab.z, 0.8, { y: 0.93, foot: null });
  const rig = { x: 1.9, z: 2.3, yaw: faceTo(1.9, 2.3, 0, 0) };
  if (st.has('rig')) S.add('rig', rig.x, rig.z, rig.yaw, { id: 'rig' });
  S.front('rig', rig, 1.2);
  S.anchor('center', 0, 0.3, 0, -2);
  S.anchor('farm', -2.6, -1.4, -3.3, -1.8);
  S.anchor('farm2', -0.6, -2.2, -0.9, -3.0);
  S.anchor('farm3', -3.0, 0.9, -3.8, 1.0);
  S.add('lamp', 0, 0, 0, { y: 3.1, foot: null });
  if (st.has('bin') && !st.has('crops') && !st.has('dead')) S.add('bin', 1.3, 4.3, 0, { foot: null });
  if (st.has('spuds') && !gone) { S.add('spuds', 2.6, 2.4, 0, { foot: null }); S.add('spuds', 3.1, 1.9, 2, { foot: null }); S.add('sack', 2.2, 3.0, 1, { foot: null }); }
  if (st.has('blast')) S.add('debris', 0, 1.5, 0.5, { foot: null, s: 0.8 });

  // farm beds
  const lvl = st.has('soil3') ? 3 : st.has('soil2') ? 2 : st.has('soil1') ? 1 : 0;
  S.farm = { lvl, grow: st.has('dead') ? 'dead' : st.has('crops') ? (st.has('field') ? 'field' : 'crops') : (lvl === 3 && !st.has('rig') ? 'none' : lvl === 3 ? 'sprout' : 'none') };
  if (st.has('patched')) S.farm = { lvl: 0, grow: 'none' };
  S.spawn = 'lock1';
  // gathering spots for the crew
  S.spots = [[0, 1.5], [-1.1, 0.9], [0.9, 0.6], [-1.2, -0.4], [0.2, -1.1], [-0.1, 0.2]].map(([x, z]) => ({ x, z }));
  return S;
}

// ------------------------------------------------------------------ trail sites
function trailScene(st, beat) {
  const b = beat.biome || 'plain';
  const S = scene('trail'); S.biome = b;
  const L = TRAIL[b] || TRAIL.plain;
  S.terrain = cached('site:' + b, () => gridTerrain(makeTerrain(b, 'site', {
    half: 192, flats: [{ x: 0, z: 0, r: 16, e: 30 }], feats: L.feats || [], peaks: b === 'ares' ? [0, 230] : null,
  }), 1.5));
  S.bound = { x: 0, z: 0, r: 130 };
  const crash = b === 'crash';
  const rv = { x: 0, z: 0, yaw: 0.35 };
  const towed = st.has('rig2');
  if (crash && !st.has('righted')) addRover(S, rv.x, rv.z, rv.yaw, st, { id: 'rover2', y: 1.6, roll: Math.PI / 2, parts: { kit: false, racks: false }, foot: [1.6, 3, 1.5, 0] });
  else addRover(S, rv.x, rv.z, rv.yaw, st, { id: 'rover2', cargo: st.has('cargo') });
  S.front('rover', rv, 0, { ox: -2.8 });
  if (towed) {
    let tr;
    if (crash && !st.has('flipped')) {
      tr = addTrailer(S, 14, 16, 1.2, st, { id: 'trailer', y: 3.4, roll: Math.PI, foot: [1.6, 3, 0, 0] });
      S.front('trailer', tr, 0, { ox: -2.8 });
    } else if (crash) { tr = addTrailer(S, 14, 16, 1.2, st, { id: 'trailer' }); S.front('trailer', tr, 0, { ox: -2.8 }); }
    else { const [x, z] = local(rv, 0, -7.4); tr = addTrailer(S, x, z, rv.yaw, st, { id: 'trailer' }); S.front('trailer', tr, 0, { ox: -2.8 }); }
    if (!crash && b !== 'mav') { const [x, z] = local(rv, -5.5, 3); S.add('tent', x, z, rv.yaw + Math.PI / 2, { id: 'bedroom', s: 1.1 }); }
  } else S.anchor('trailer', 6, -6, 6, -8);
  if (b === 'rocky' || b === 'crater' || b === 'canyon' || (crash && st.has('righted'))) {
    for (let i = 0; i < 6; i++) S.add('solar', 6 + (i % 3) * 2.3, -3 + ((i / 3) | 0) * 2, 0.3, { foot: null });
    S.shapes.push({ x: 8.3, z: -2, hw: 3.4, hd: 1.7, yaw: 0 });
  }
  S.anchor('camp', -10, -8, -10, -11, { stones: true });
  S.anchor('panels', 8, 8, 8, 9);
  const an = L.anchors;
  for (const k in an) S.anchor(k, ...an[k].slice(0, 4), an[k][4] || {});
  S.anchors.ridge ??= { x: 30, z: 20, lx: 60, lz: 30 };
  S.anchors.far ??= { x: -40, z: 40, lx: -80, lz: 80 };
  S.anchors.rock ??= { x: 10, z: 12, lx: 11, lz: 13 };
  if (an.rock) S.add('boulder', an.rock[2], an.rock[3], 1, { s: b === 'ares' ? 1.6 : 0.9, foot: b === 'ares' ? 0.8 : 0.4 });
  if (b === 'ares') {
    const s = S.anchors.site, s2 = S.anchors.site2;
    if (!st.has('ramp')) {
      S.add('pathfinder', s.lx, s.lz, 0.4, { id: 'pf', foot: 1.2 });
      S.add('sojourner', s2.lx, s2.lz, 2, { id: 'soj', foot: null });
    } else {
      const [x, z] = local(rv, 0, -4.4); S.add('lander', x, z, 0, { id: 'pf2', y: -0.62, core: true, foot: 0.7 });
    }
    if (st.has('ramp')) { const [x, z] = local(rv, 2.9, 0); S.add('ramp', x, z, rv.yaw, { id: 'ramp', foot: null }); }
  }
  if (b === 'mav') {
    const m = S.anchors.mav;
    addMav(S, m.lx, m.lz, faceTo(m.lx, m.lz, m.x, m.z), { ascent: true, stripped: st.has('stripped'), id: 'mav' });
    const j = S.anchors.junk; S.add('junk', j.lx, j.lz, 0.5, { id: 'junk', later: st.has('stripped') ? 0 : 1 });
    const c = S.anchors.cache; S.add('crate', c.lx, c.lz, 0.3, { later: 1 }); S.add('cairn', c.lx + 1, c.lz, 0, { foot: null });
  }
  S.spawn = 'rover';
  return S;
}
const TRAIL = {
  plain: { anchors: {} },
  rocky: { feats: [(x, z) => hill(x, z, 30, 22, 22, 4.5)], anchors: { ridge: [30, 22, 80, 50], rock: [14, 26, 14.6, 26.6], far: [-20, 58, -40, 120] } },
  ares: { anchors: { site: [8, 13.5, 8.5, 15.5], site2: [12, 16, 12.6, 16.8], far: [20, 8, 22, 8], rock: [-9, 8, -10.5, 9] } },
  crater: { feats: [(x, z) => hill(x, z, 62, 10, 55, 14) - hill(x, z, 230, 20, 150, 40)], anchors: { ridge: [60, 10, 200, 20], far: [200, 20, 200, 20, { far: true }] } },
  crash: { anchors: {} },
  mav: { feats: [(x, z) => hill(x, z, -40, 30, 26, 5)], anchors: { mav: [12, 20, 17, 27, { tall: 14 }], junk: [22, 12, 23.5, 13.5], cache: [-30, -14, -31, -15], ridge: [-40, 30, -120, 80] } },
};

// ------------------------------------------------------------------ routes
export function makeRoute(beat) {
  const R = rng('route' + beat.id), n = beat.items.length, len = (beat.len || 600) * (beat.route === 'loop' ? 1 : beat.crawl ? 0.6 : 0.8);
  const pts = [];
  if (beat.route === 'loop') {
    // a lap of the plain around the base, clear of the MAV and MDV
    const dir = R() < 0.5 ? 1 : -1, start = dir > 0 ? { x: 12, z: 30 } : { x: -12, z: 34 };
    const rad0 = clamp(len / TAU + 20, 100, 150);
    for (let i = 1; i < n; i++) {
      const u = (i - 1) / (n - 1), a = dir > 0 ? 1.15 + u * 4.7 : -0.3 - u * 4.7, r = rad0 * (0.9 + R() * 0.2);
      pts.push({ x: Math.sin(a) * r, z: Math.cos(a) * r });
    }
    pts.push({ x: start.x, z: start.z });
    return { start: { ...start, yaw: Math.atan2(pts[0].x - start.x, pts[0].z - start.z) }, pts, len };
  }
  const ph = R() * TAU, amp = 40 + R() * 40, f = (TAU / len) * (1 + R() * 0.6);
  const path = (z) => amp * (Math.sin(z * f + ph) - Math.sin(ph)) * smooth(0, 120, z);
  for (let i = 1; i <= n; i++) { const z = (len * i) / n; pts.push({ x: path(z), z }); }
  return { start: { x: 0, z: 0, yaw: Math.atan2(pts[0].x, pts[0].z) }, pts, len, path };
}

function driveScene(st, beat) {
  const route = makeRoute(beat);
  let S;
  if (beat.set === 'base') { S = baseScene(st, beat); S.bound = { x: 0, z: 0, r: 245 }; }
  else {
    S = scene('trail'); S.biome = beat.biome || 'plain';
    const end = route.pts[route.pts.length - 1], prev = route.pts[route.pts.length - 2] || route.start;
    const yaw = Math.atan2(end.x - prev.x, end.z - prev.z);
    const ahead = (d, s = 0) => local({ x: end.x, z: end.z, yaw }, s, d);
    const flats = [];
    let goal = null;
    if (beat.goal === 'mav') { goal = ahead(30); flats.push({ x: goal[0], z: goal[1], r: 20, e: 40 }); }
    if (beat.goal === 'hab') { goal = ahead(60); flats.push({ x: goal[0], z: goal[1], r: 30, e: 40 }); }
    if (beat.goal === 'pathfinder') { goal = ahead(18); flats.push({ x: goal[0], z: goal[1], r: 8, e: 20 }); }
    if (beat.goal === 'rtg') goal = ahead(16);
    const feats = beat.goal === 'rtg' ? [(x, z) => hill(x, z, goal[0], goal[1], 60, 10)] : [];
    S.terrain = cached('route:' + beat.id, () => gridTerrain(makeTerrain(S.biome, beat.id, {
      cx: 0, cz: route.len / 2, half: route.len / 2 + 160, path: route.path, len: route.len, flats, feats, peaks: beat.goal === 'pathfinder' ? ahead(260) : null,
    }), 4));
    S.bound = { x: 0, z: route.len / 2, r: route.len / 2 + 140 };
    if (beat.goal === 'mav') addMav(S, goal[0], goal[1], yaw + Math.PI, { ascent: true });
    if (beat.goal === 'hab') addHab(S, goal[0], goal[1], yaw + Math.PI, st);
    if (beat.goal === 'pathfinder') S.add('pathfinder', goal[0], goal[1], 0.5);
    if (beat.goal === 'rtg') { S.add('flag', goal[0], goal[1], 0.5); S.add('mound', goal[0] + 1, goal[1], 0, { foot: null }); }
    if (beat.id === '23.probe') S.add('logger', 5, 6, 0, { foot: null });
  }
  S.route = route;
  S.goal = beat.goal;
  // boulders that matter for driving
  const R = rng('b' + beat.id), dens = (S.terrain.B.rocks || 0.5) * (beat.biome === 'rocky' ? 1.6 : 1);
  S.boulders = [];
  const count = Math.round((route.len / 10) * dens);
  const chain = [route.start, ...route.pts];
  for (let i = 0; i < count; i++) {
    const k = (R() * (chain.length - 1)) | 0, a = chain[k], b = chain[k + 1], t = R();
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    let off = (R() * 2 - 1) * 60;
    const onLine = beat.biome === 'rocky' || beat.biome === 'ramp' || beat.biome === 'crater';
    if (!onLine || t < 0.15 || t > 0.85 || (k === 0 && t < 0.3)) off = Math.sign(off || 1) * (14 + Math.abs(off));
    const x = a.x + dx * t + (dz / l) * off, z = a.z + dz * t - (dx / l) * off;
    const s = 2.2 + R() * 2.6;
    if (chain.some((p) => Math.hypot(p.x - x, p.z - z) < 24)) continue;
    if (beat.set === 'base' && Math.hypot(x, z) < 80) continue;
    if (S.boulders.some((o) => Math.hypot(o.x - x, o.z - z) < 16)) continue;
    S.boulders.push({ x, z, s, k: (R() * 4) | 0, yaw: R() * TAU });
    S.shapes.push({ x, z, r: s * 0.42, rock: true });
  }
  return S;
}

// ------------------------------------------------------------------ entry
export function buildScene(beat, flags) {
  const st = new Set(flags || beat.st || []);
  let S;
  if (beat.kind === 'drive') S = driveScene(st, beat);
  else if (beat.set === 'base') S = baseScene(st, beat);
  else if (beat.set === 'hab') S = habScene(st, beat);
  else if (beat.set === 'trail') S = trailScene(st, beat);
  else { S = scene(beat.set); S.indoor = !['space', 'pad'].includes(beat.set); }
  S.st = st; S.set = beat.set; S.look = beat.look || 'day';
  S.ground = S.terrain ? S.terrain.at : () => 0;
  return S;
}

// Remote look targets: "look toward the landing site" from the crest.
export function isRemote(beat, i) {
  const it = beat.items[i];
  return it.verb === 'look' && (beat.id === '1.climb' || beat.id === '22.haze' || it.at === 'weather');
}
