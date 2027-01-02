// Routes for running, wagon travel, crawling, driving, marching and flying. Each runs toward -z.
import { land, fbm } from './world.js';
import { SIZES } from './sizes.js';
import { smooth, clamp, rng, hashStr } from './util.js';

export const TWO_MOONS = [[-1.9, 0.42, 0.08, [0.85, 0.8, 0.75], 0], [-1.5, 0.28, 0.035, [0.9, 0.6, 0.45], 0]];

// A row of buildings facing a street that runs along z.
export function row(L, list, x, z0, z1, gap = 2, o = {}) {
  for (const s of o.side ? [o.side] : [-1, 1]) {
    let z = z0 + L.r() * 2;
    while (z < z1) {
      const m = L.r.pick(list), [hw, hd, off] = SIZES[m] || [4, 4, 0], w = hw * 2;
      if (!(o.skip && o.skip(s, z + hw))) {
        L.put(m, s * (x + hd + off), z + hw, { ry: -s * Math.PI / 2, y: o.y, solid: o.ghost ? false : undefined, many: o.ghost });
        if (o.smoke && L.r() < 0.3) L.emit('chimney', s * (x + hd), o.smoke, z + hw, 1.5);
      }
      z += w + gap + L.r() * gap;
    }
  }
}

// w: half width. wind: how far the line meanders. climb: metres gained per metre.
// surf: [[kind, share]] patches. obs: obstacle models per 100 m. crev: gullies per 100 m.
const PRAIRIE = { ground: { a: 'stubble', b: 'cracked', tintA: 0xe8dcb0, tintB: 0xc8b8a8, cap: 300 }, grass: { color: 0x6e7034, tip: 0xd8c478, tall: 0.75, radius: 42 }, grade: { bodies: TWO_MOONS, dens: 0.0007 } };
const GREEN = { ground: { a: 'turf', b: 'dirt', cap: 300 }, grass: { color: 0x3e5a1e, tip: 0x8aa048, tall: 0.45 } };
export const COURSES = {
  skies: { set: 'airfield', air: 1, w: 45, wind: 60, wave: 0.004, alt: 70, rise: 30, obs: [['pylon'], 0.7], every: 110 },
  lane: { set: 'bridge', air: 1, space: 1, w: 40, wind: 40, wave: 0.004, alt: 0, rise: 22, obs: [['debrisRock', 'debrisRock2', 'hulk'], 1.8], every: 140, goal: 'jumpGate',
    grade: { bodies: [[-1.1, 0.12, 0.3, [0.3, 0.5, 0.9], 1], [-2.0, 0.3, 0.05, [0.8, 0.7, 0.6], 0]], neb1: [0.1, 0.2, 0.5], neb2: [0.4, 0.15, 0.3], seed: 0.3 } },
  orbit: { set: 'bridge', air: 1, space: 1, w: 40, wind: 50, wave: 0.004, alt: 0, rise: 22, obs: [['debrisRock', 'debrisRock2'], 2.0], every: 140, goal: 'capsule',
    grade: { az: 1.0, el: 0.7, bodies: [[-1.6, -0.8, 0.8, [0.8, 0.5, 0.3], 1]], neb1: [0.3, 0.15, 0.4], neb2: [0.1, 0.3, 0.35], seed: 0.7 } },
  alleys: { set: 'bazaar', w: 5, wind: 0, town: 1, obs: [['crates', 'barrels', 'pots', 'cart', 'sacks'], 5] },
  prairie: { ...PRAIRIE, set: 'prairie', w: 20, wind: 26, amp: 1.5, mtn: 900, ahead: 1, hills: 25, obs: [['boulder', 'slab', 'deadtree', 'rubbleHeap'], 1.6], side: [['boulder', 'acacia', 'shrub', 'slab', 'acacia', 'deadtree'], 22], crev: 0.9, surf: [['sand', 0.12], ['hard', 0.12], ['rough', 0.1]], thirst: 1, forage: 6, shelter: 2, swell: 1.5 },
  coop: { ...PRAIRIE, set: 'prairie', w: 26, wind: 26, amp: 1.5, mtn: 900, ahead: 1, hills: 25, obs: [['boulder', 'slab', 'deadtree', 'rubbleHeap'], 1.8], side: [['boulder', 'acacia', 'shrub', 'slab', 'acacia', 'deadtree'], 22], crev: 1, surf: [['sand', 0.12], ['hard', 0.12], ['rough', 0.1]], thirst: 1, forage: 10, shelter: 3, swell: 1.5 },
  pasture: { ...GREEN, set: 'pasture', w: 12, wind: 14, amp: 1.5, hills: 60, obs: [['haystack', 'oak', 'boulder', 'log', 'trough'], 4], side: [['oak', 'elm', 'haystack', 'farmhouse', 'barn'], 30], goal: 'fence', woods: 'farOak' },
  county: { ...GREEN, ground: { ...GREEN.ground, tintB: 0xffe8c8 }, grade: { bodies: [[-1.9, 0.3, 0.02, [0.85, 0.85, 0.9], 0]] }, set: 'road', w: 6, wind: 30, wave: 0.005, road: 1, hills: 40, obs: [['wagonOpen', 'haybale', 'log'], 0.8], side: [['oak', 'elm', 'haystack', 'cornfield', 'farmhouse', 'barn', 'cabin'], 30], gates: 1, goal: 'rail', woods: 'farOak' },
  drill: { set: 'camp', w: 5, wind: 0, camp: 1 },
  noman: { set: 'noman', w: 12, wind: 14, amp: 1, freq: 0.06, hills: 10, obs: [['wire', 'hedgehog', 'wire', 'charred'], 4], side: [['charred', 'wire', 'hedgehog', 'crater'], 30], surf: [['mud', 0.35]], ground: { a: 'mud', b: 'mud', tintB: 0x706050, gloss: 0.12 }, war: 1, swell: 0.8 },
};

const RAD = { crates: 1, barrels: 0.9, pots: 0.9, cart: 1.3, sacks: 0.9, boulder: 1.7, slab: 2.3, deadtree: 0.8, rubbleHeap: 1.8, haystack: 1.8, oak: 0.9, log: 1.6, trough: 1.3, wagonOpen: 1.8, haybale: 1.1, wire: 2.2, hedgehog: 1, stump: 0.6, charred: 0.7 };

export function buildCourse(L, id, o) {
  const C = COURSES[id], len = o.len || C.len || 300, r = rng(hashStr(id) + (o.seed || 0)), seed = (hashStr(id) % 97) + (o.seed || 0);
  const wave = C.wave || 0.012, ph = r() * 6;
  const cx = d => (C.wind ? (Math.sin(d * wave + ph) - Math.sin(ph)) * C.wind + (Math.sin(d * wave * 2.3 + ph * 2) - Math.sin(ph * 2)) * C.wind * 0.3 : 0) * smooth(d / 60);
  const K = L.course = { id, C, len, w: C.w, cx, obs: [], crev: [], patches: [], items: [], gates: [], at: d => ({ x: cx(d), z: -d }) };
  L.r = r; L.grade = C.grade;
  const per = n => Math.round(n * len / 100);
  const done = () => {
    L.area(-C.w - C.wind * 2 - 10, C.w + C.wind * 2 + 10, -len - 10, 10);
    L.cluster(0, 0, 0); L.mark('start', 0, 0, Math.PI); L.look(cx(len), L.height(cx(len), -len) + 10, -len);
  };

  if (C.air) { airway(L, K, C, len, r, per); return done(); }

  // ---- hazards
  if (C.crev) {
    const n = Math.max(1, Math.min(per(C.crev), Math.floor((len - 90) / 60))); let prev = 0;
    for (let i = 0; i < n; i++) {
      const d = 60 + (i + r() * 0.3) / n * (len - 100), gapX = clamp(prev + r.range(-9, 9), -C.w * 0.5, C.w * 0.5), gap = 6; prev = gapX;
      const c = { d, gapX, gap, half: r.range(2, 2.6), tilt: r.range(-0.12, 0.12) };
      c.x0 = i % 3 === 2 ? gapX + gap : -C.w - 30; c.x1 = i % 3 === 1 ? gapX - gap : C.w + 30;
      K.crev.push(c);
    }
  }
  K.crevAt = (off, d) => {
    for (const c of K.crev) {
      if (d < c.d - 16 || d > c.d + 16) continue;
      const dd = d - (c.d + off * c.tilt);
      if (Math.abs(dd) < c.half + 3 && off > c.x0 && off < c.x1 && Math.abs(off - c.gapX) > c.gap) return { c, dd, edge: Math.min(Math.abs(off - c.gapX) - c.gap, off - c.x0, c.x1 - off) };
    }
    return null;
  };
  for (const [kind, share] of C.surf || []) {
    const n = Math.max(1, Math.round(len * share / 18));
    for (let i = 0; i < n; i++) K.patches.push({ kind, d: r.range(30, len - 20), off: r.range(-C.w, C.w), rx: r.range(6, 12), rz: r.range(8, 16) });
  }
  K.surfAt = (off, d) => { for (const p of K.patches) { const a = (off - p.off) / p.rx, b = (d - p.d) / p.rz; if (a * a + b * b < 1) return p.kind; } return 'firm'; };

  // ---- ground
  const along = d => cx(clamp(d, 0, len));
  if (C.town || C.camp) {
    L.height = () => 0;
    L.ground = C.town ? { a: 'paving', b: 'sand', tintA: 0xe0c8a8, mask: x => smooth((Math.abs(x) - 5) / 2) * 0.6, inner: 30, innerZ: len / 2 + 60, cz: -len / 2 }
      : { a: 'dirt', b: 'stubble', tintA: 0xc0b0a0, mask: x => smooth((Math.abs(x) - 22) / 8), inner: 50, innerZ: len / 2 + 60, cz: -len / 2 };
  } else {
    const amp = C.amp ?? (C.road ? 0.5 : 1), freq = C.freq || 0.02, swell = C.swell || 0;
    const side = (x, z) => Math.abs(x - along(-z)), beyond = z => Math.max(0, z - 40, -z - len - 60);
    const base = land({ amp: 0, seed, mtn: C.mtn || 0, from: 500, to: 1800, hills: C.hills ?? 20, dist: (x, z) => Math.max(side(x, z), beyond(z) * (C.ahead ? 1.2 : 0.8)), mask: C.ahead ? (x, z) => smooth((-z - len * 0.5) / 600) : undefined });
    L.surface = L.height = (x, z) => {
      const d = -z, off = x - along(d), a = Math.abs(off);
      let h = (fbm(x * freq, z * freq, seed, 3) - 0.5) * 2 * amp * (C.road ? smooth((a - C.w) / 15) : 1);
      if (C.road) h += (fbm(x * 0.01, z * 0.01, seed + 3, 3) - 0.3) * 14 * smooth((a - C.w - 4) / 60);
      if (swell) h += (Math.sin(d * 0.045 + off * 0.02 + ph) * 0.6 + Math.sin(d * 0.11 - off * 0.05) * 0.25) * swell + smooth((a - C.w - 2) / 40) * swell * 2.5 * (0.4 + fbm(x * 0.015, z * 0.015, seed + 7, 2));
      return h + base(x, z);
    };
    const pmask = (x, z) => { const d = -z, off = x - cx(d); let m = 0; for (const p of K.patches) { if (Math.abs(d - p.d) > p.rz * 1.3) continue; const a = (off - p.off) / p.rx, b = (d - p.d) / p.rz; m = Math.max(m, 1 - smooth((Math.sqrt(a * a + b * b) - 0.7) / 0.5)); } return m; };
    const mask = C.road ? (x, z) => (z < 30 && z > -len - 20 ? 1 - smooth((Math.abs(x - along(-z)) - 4.5) / 1.5) : 0)
      : C.surf ? (x, z) => { const d = -z, off = x - cx(d); let rim = 0; for (const c of K.crev) { const dd = Math.abs(d - (c.d + off * c.tilt)); if (dd < 9 && off > c.x0 && off < c.x1 && Math.abs(off - c.gapX) > c.gap) rim = 1 - smooth((dd - 3) / 5); } return Math.max(pmask(x, z), rim); }
        : (x, z) => smooth((fbm(x * 0.08, z * 0.08, seed + 2, 2) - 0.62) * 5) * 0.8;
    L.ground = { ...C.ground, cx: 0, cz: -len / 2, inner: C.w + C.wind * 1.3 + 30, innerZ: len / 2 + 40, n: 150, mask };
    if (C.grass) L.grass = { ...C.grass, mask: (x, z) => 1 - mask(x, z) };
  }
  L.green = true;

  // ---- obstacles
  const clearOf = (off, d, pad) => !K.crev.some(c => Math.abs(c.d - d) < 12) && !K.obs.some(b => Math.hypot(b.off - off, b.d - d) < b.r + pad);
  if (C.obs) for (let i = 0, n = per(C.obs[1]), t = 0; i < n && t < n * 8; t++) {
    const m = r.pick(C.obs[0]), s = m === 'wire' ? 0.7 : r.range(0.9, 1.2), rad = RAD[m] * s;
    const d = r.range(30, len - 15), off = r.range(-C.w, C.w) * (C.road ? 0.7 : 1);
    if (!clearOf(off, d, rad + (C.road ? 30 : C.thirst ? 10 : 5))) continue;
    const x = cx(d) + off;
    K.obs.push({ m, d, off, x, z: -d, r: rad * 0.85, s }); i++;
    L.put(m, x, -d, { s, ry: m === 'wagonOpen' ? Math.PI : m === 'wire' ? r.range(-0.3, 0.3) : r() * 6.28, solid: false, many: true, dy: C.town ? 0 : -0.1 });
  }
  K.obs.sort((a, b) => a.d - b.d);
  const place = (kind, n, spread = 0.7) => { for (let i = 0; i < n; i++) { let d = (i + 0.6 + r() * 0.3) / (n + 0.4) * len, off = r.range(-C.w, C.w) * spread, t = 0; while (!clearOf(off, d, 4) && t++ < 20) { d += 4; off = r.range(-C.w, C.w) * spread; } K.items.push({ kind, d, off, x: cx(d) + off, z: -d, i: K.items.length }); } };
  if (C.forage) place('forage', C.forage);
  if (C.shelter) place('shelter', C.shelter, 0.5);
  if (C.gates) for (let d = 70; d < len - 30; d += 70) { const off = r.range(-C.w, C.w) * 0.4; K.obs = K.obs.filter(b => { const hit = Math.abs(b.d - d) < 15; if (hit) L.items = L.items.filter(it => !(it.x === b.x && it.z === b.z)); return !hit; }); K.gates.push({ d, off, x: cx(d) + off, z: -d }); }

  // ---- scenery
  const put = (m, x, z, o = {}) => L.put(m, x, z, { solid: false, many: true, ...o });
  if (C.town) {
    row(L, ['souk', 'adobe', 'souk'], 8, -len - 60, 40, 0.5, { ghost: 1 });
    for (let i = 0, z = 10; z > -len; z -= 16, i++) { const sd = i % 2 ? 1 : -1; put(r() < 0.5 ? 'stall2' : 'stall', sd * 7, z, { ry: -sd * Math.PI / 2 }); if (i % 3 === 1) put('awning', 0, z - 8, { s: 1.3, dy: 1.5 }); put('brazier', -sd * 6.5, z - 4); }
    for (let i = 0; i < 12; i++) put(r.pick(['minaret', 'dome', 'souk']), (i % 2 ? 1 : -1) * r.range(40, 120), r.range(-len - 150, 40), { s: r.range(1, 1.8), ry: r() * 6 });
    L.put('gate', 0, -len - 8, { s: 1.3, solid: false }); L.put('libbyParked', 0, -len - 50, { s: 1.6, ry: 0.5, solid: false });
    L.grade = { az: 1.2, exp: 1.3, bodies: [[-1.2, 0.35, 0.12, [0.9, 0.7, 0.5], 1]] };
  }
  if (C.camp) {
    for (let z = 40; z > -len - 80; z -= 14) for (const s of [-1, 1]) { put('barracks', s * 40, z, { ry: Math.PI / 2 }); put('armyTent', s * 18, z + 3, { ry: -s * Math.PI / 2 }); }
    put('flagpole', -12, -len * 0.5); put('waterTower', 20, -len - 60); put('tourer', 12, -20, { ry: Math.PI }); put('crates', -13, -40); put('haybale', 13, -60);
    for (let i = 0; i < 60; i++) put('farOak', (i % 2 ? 1 : -1) * r.range(90, 250), r.range(-len - 200, 100), { s: r.range(1.2, 2), shadow: false });
  }
  if (C.side) for (let i = 0, n = Math.min(500, per(C.side[1])); i < n; i++) {
    const d = r.range(-40, len + 80), s = r() < 0.5 ? -1 : 1, m = r.pick(C.side[0]);
    const big = /farmhouse|barn|cabin/.test(m);
    if (big && r() < 0.85) continue;
    if (m === 'cornfield' && r() < 0.7) continue;
    const off = s * (C.w + (big ? 14 : m === 'cornfield' ? 10 : 5) + r() ** 1.5 * 70);
    put(m, along(d) + off, -d, { s: big || m === 'cornfield' ? 1 : r.range(0.8, 1.4), ry: big ? -s * Math.PI / 2 : r() * 6.28, dy: -0.15 });
  }
  if (C.road) for (let d = 0; d < len + 40; d += 6.2) {
    if (d % 31 < 6.2) put('telegraph', along(d) - C.w - 4, -d);
    if ((d / 60 | 0) % 2) put('fence', along(d) + C.w + 3, -d, { ry: Math.PI / 2 - Math.atan2(cx(d + 3) - cx(d), 3) });
  }
  for (const c of K.crev) for (let off = Math.max(c.x0, -C.w - 8) + 3; off < Math.min(c.x1, C.w + 8) - 3; off += r.range(6, 10)) {
    if (Math.abs(off - c.gapX) < c.gap + 3) continue;
    const d = c.d + off * c.tilt + c.half * 1.5 + 1; put('boulder', cx(d) + off, -d, { s: r.range(0.4, 0.7), ry: r() * 6.28, dy: -0.3 });
  }
  // flags mark the way over each gully
  for (const c of K.crev) for (const s of [-1, 1]) { const off = c.gapX + s * (c.gap - 1), d = c.d + off * c.tilt - 4; L.put('marker', cx(d) + off, -d, { s: 1.5, solid: false }); }
  if (C.woods) for (let i = 0; i < per(40); i++) { const d = r.range(-40, len + 150), s = r() < 0.5 ? -1 : 1; put(C.woods, along(d) + s * (C.w + 60 + r() * 200), -d, { s: r.range(1.2, 2), ry: r() * 6.28, dy: -0.5, shadow: false }); }
  if (C.war) {
    for (let i = 0; i < per(5); i++) { const d = r.range(0, len); put('crater', cx(d) + r.range(-C.w, C.w), -d, { s: r.range(0.5, 0.8), dy: -0.15, shadow: false }); }
    for (let i = -8; i <= 8; i++) { put('wire', along(len) + i * 6.2, -len - 8); put('sandbags', along(0) + i * 4, 8); }
    for (let i = 0; i < 5; i++) L.emit('smoke', (i % 2 ? 1 : -1) * r.range(40, 90), 0, -r.range(0, len + 80), 4);
    L.extras.push({ k: 'barrage' });
  }
  const end = K.at(len + 6);
  if (C.goal === 'fence') { for (let i = -6; i <= 6; i++) put('fence', end.x + i * 6, end.z - 6); put('farmhouse', end.x + 10, end.z - 40); put('barn', end.x - 20, end.z - 50, { ry: 0.4 }); }
  if (C.goal === 'rail') {
    const y = L.height(end.x, end.z - 14);
    for (let i = -10; i <= 10; i++) put('track', end.x + i * 20, end.z - 14, { ry: Math.PI / 2, y });
    L.put('loco', end.x + 6, end.z - 14, { ry: -Math.PI / 2, y: y + 0.2, solid: false }); L.emit('steam', end.x + 2, y + 5.5, end.z - 14, 3);
    for (let i = 0; i < 5; i++) put('boxcar', end.x + 19 + i * 12, end.z - 14, { ry: Math.PI / 2, y: y + 0.2 });
    put('waterTower', end.x - 20, end.z - 26); L.light(end.x, y + 5, end.z - 8, 0xffb060, 40, 30);
  }
  if (C.ahead) {
    // tussocks and scrub beside the trail, and a few lone trees
    for (let i = 0; i < per(70); i++) { const d = r.range(-20, len + 40), s = r() < 0.5 ? -1 : 1, off = s * (C.w + 3 + r() ** 1.4 * 40); put(r() < 0.6 ? 'grain' : 'scrub', along(d) + off, -d, { s: r.range(0.8, 1.6), ry: r() * 6.28, dy: -0.1, shadow: false }); }
    for (let i = 0; i < per(5); i++) { const d = r.range(0, len + 200), s = r() < 0.5 ? -1 : 1; put(r() < 0.7 ? 'farOak' : 'bluff', along(d) + s * r.range(110, 320), -d, { s: r.range(1.2, 2), ry: r() * 6.28, dy: -1, shadow: false }); }
    // the Rampart Range, with the pass between two shoulders
    const p = K.at(len + 1500);
    L.put('crag', p.x - 650, p.z, { s: 4.5, y: -20, solid: false }); L.put('crag', p.x + 650, p.z - 100, { s: 4.5, y: -20, ry: 3, solid: false });
    L.put('crag2', p.x - 1600, p.z + 300, { s: 4, y: -20, solid: false }); L.put('crag2', p.x + 1600, p.z + 300, { s: 4, y: -20, solid: false });
    for (let i = 0; i < 8; i++) put(i % 2 ? 'oak' : 'acacia', end.x + (i - 4) * 9 + 4, end.z - 20 - (i % 3) * 8, { ry: i });
    L.put('spring', end.x, end.z - 12, { s: 2, solid: false });
  }
  done();
}

// A corridor through the air or through space, strung with rings.
function airway(L, K, C, len, r, per) {
  K.cy = d => C.alt + (Math.sin(d * 0.006) * C.rise * 0.5) * smooth(d / 100);
  K.crevAt = () => null; K.surfAt = () => 0;
  L.height = () => C.alt; L.air = true;
  let off = 0, up = 0;
  for (let d = 120; d < len - 60; d += C.every) {
    off = clamp(off + r.range(-22, 22), -C.w * 0.7, C.w * 0.7); up = clamp(up + r.range(-10, 10), -C.rise * 0.6, C.rise * 0.6);
    K.gates.push({ d, off, up, x: K.cx(d) + off, y: K.cy(d) + up, z: -d });
  }
  for (let i = 0, n = per(C.obs[1]); i < n; i++) {
    const m = r.pick(C.obs[0]), d = r.range(150, len - 80), o = r.range(-C.w, C.w), u = r.range(-C.rise, C.rise);
    if (K.gates.some(g => Math.abs(g.d - d) < 45 && Math.hypot(g.off - o, g.up - u) < 22)) continue;
    const x = K.cx(d) + o;
    if (m === 'pylon') { const s = 1.6 + r() * 0.6; K.obs.push({ m, d, off: o, up: 0, x, y: 0, z: -d, r: 5 * s, top: 62 * s, col: true }); L.put(m, x, -d, { y: 0, s, solid: false, many: true }); continue; }
    const s = m === 'hulk' ? 2.6 : r.range(0.8, 1.8), y = K.cy(d) + u;
    K.obs.push({ m, d, off: o, up: u, x, y, z: -d, r: (m === 'hulk' ? 2.2 : 5) * s });
    L.put(m, x, -d, { y, s, ry: r() * 6.28, solid: false, many: true });
  }
  K.obs.sort((a, b) => a.d - b.d);
  if (C.space) {
    L.void = true;
    for (let i = 0; i < per(4); i++) { const d = r.range(-100, len + 300), a = r() * 6.28, q = r.range(110, 450); L.put(r.pick(['asteroid', 'asteroid2', 'debrisRock']), K.cx(clamp(d, 0, len)) + Math.cos(a) * q * 1.4, -d, { y: Math.sin(a) * q * 0.6, s: r.range(0.4, 1.8), ry: r() * 6, solid: false, many: true, shadow: false }); }
    for (let i = 0; i < 3; i++) L.put('wreckage', K.cx(len * (0.3 + i * 0.25)) + (i % 2 ? 110 : -120), -len * (0.3 + i * 0.25), { y: r.range(-40, 30), s: 2.5, ry: i * 2, solid: false });
    const d = len + 60; L.put(C.goal, K.cx(len), -d, { y: K.cy(len), s: C.goal === 'capsule' ? 3 : 1.2, tag: 'goal', solid: false });
    return;
  }
  // a bay scattered with islands
  L.water = { y: 0, color: 0x0c2a3a, shallow: 0x2a5a6a, wave: 0.4 };
  L.ground = { a: 'turf', b: 'sand', inner: 100, cx: 0, cz: -len / 2, innerZ: len / 2, n: 100, mask: (x, z) => 1 - smooth((L.surface(x, z) - 2) / 4) };
  const shore = (x, z) => Math.abs(x - K.cx(clamp(-z, 0, len))) - 260 + (fbm(z * 0.003, x * 0.003, 5) - 0.5) * 300;
  L.surface = (x, z) => { const s = Math.max(shore(x, z), z - 60); return s < 0 ? Math.max(-20, s * 0.3) : Math.min(s * 0.15, 6) + smooth((s - 60) / 500) * 160 * fbm(x * 0.004, z * 0.004, 7, 4); };
  L.green = true;
  for (let i = 0; i < 260; i++) { const x = r.range(-900, 900), z = r.range(-len - 400, 400), y = L.surface(x, z); if (y > 6) L.put('farOak', x, z, { y: y - 1, s: r.range(1.5, 2.5), ry: i, solid: false, many: true, shadow: false }); }
  for (let i = 0; i < 6; i++) { const d = len * (i + 0.5) / 6; L.put('island', K.cx(d) + (i % 2 ? 1 : -1) * 190, -d, { y: 0, s: 0.5, ry: i, solid: false }); }
  L.put('lighthouse', K.cx(len * 0.42) + 190, -len * 0.42, { y: 8, s: 1.5, solid: false });
  L.put('hangar', -40, 160, { y: L.surface(-40, 160), solid: false }); L.put('hangar', 40, 180, { y: L.surface(40, 180), solid: false });
  L.put('carrier', K.cx(len), -len - 260, { y: -4, solid: false });
  for (let i = 0; i < 4; i++) L.put('barge', K.cx(len * i / 4) + r.range(-100, 100), -len * (i + 0.3) / 4, { y: 0, ry: r() * 6, solid: false });
}
