// Routes for running, riding, driving, dropping, climbing and flying.
// Ground courses run toward -z. Vertical ones map distance to height.
import { land, fbm } from './world.js';
import { smooth, clamp, rng, hashStr } from './util.js';

export const TURF = { a: 'turf', b: 'dirt', tintA: 0x78b050, tintB: 0xa89888, cap: 320 };
export const MEADOW = { color: 0x3a5a1c, tip: 0x8aa040, tall: 0.45 };
export const SNOW = { a: 'snow', b: 'drift' };
export const RED_EARTH = { a: 'mars', b: 'dirt', tintA: 0xf0d8c8, tintB: 0xd8c0b0, rock: 'redrock', tintR: 0xf0d8c8 };
const GREEN = { ground: TURF, green: 1, grass: MEADOW };
const SNOWY = { ground: SNOW, snowy: 1 };

// w half width. wind how far the line meanders. climb metres gained per metre.
// every: seconds between obstacles. obs: things to steer around. bars: things to vault.
export const COURSES = {
  shaft: { set: 'shaft', axis: 'down', w: 7, every: 1.5, obs: ['girder'], gates: 4, under: 1 },
  wall: { set: 'gate', axis: 'up', w: 5, every: 3.2, obs: ['ledge'], gust: 1, snowy: 1 },
  sky: { set: 'olympus', axis: 'air', w: 16, h: 10, wind: 40, wave: 0.005, climb: 0.35, every: 1.6, obs: ['floatRock'], gates: 3.5, hazard: 'bolt', gust: 1 },
  tunnel: { set: 'grave', w: 8, wind: 16, wave: 0.006, every: 2.2, obs: ['redrock1', 'redrock2', 'drums'], hazard: 'rock', under: 1, ground: RED_EARTH, gates: 6 },
  yorkton: { set: 'yorkton', w: 6, wind: 0, every: 2.6, obs: ['hoverCar', 'drums', 'crates'], bars: ['barrier'], town: 1, picks: 3, calm: 1 },
  sim: { set: 'gym', w: 7, wind: 10, every: 1.9, obs: ['simBlock'], bars: ['simBar'], sim: 1, gates: 6 },
  meadow: { ...GREEN, set: 'meadow', w: 10, wind: 18, every: 3, obs: ['rock1', 'haystack'], bars: ['hurdle'], side: [['oak', 'oak2', 'bush', 'rock2'], 14], low: ['flowers', 'tuftGrass'], coast: 1, mtn: 400, range: 'glen', gates: 5, road: 1, calm: 1 },
  highlands: { ...GREEN, set: 'highlands', w: 10, wind: 18, climb: 0.04, amp: 1.5, every: 2.6, obs: ['rock1', 'rock2', 'cairn'], bars: ['hurdle', 'stoneWall'], side: [['pine', 'pine2', 'fir', 'rock3', 'rock4'], 22], low: ['scrub', 'tuftGrass'], surf: [['mud', 0.2]], mtn: 700, range: 'glen', road: 1, goal: ['watchKeep', 30], picks: 3, ground: { ...TURF, a: 'grass', tintA: 0xa0c080 } },
  plains: { ...GREEN, set: 'plains', w: 12, wind: 14, every: 2.6, obs: ['haystack', 'cart', 'rock1'], bars: ['hurdle'], side: [['haystack', 'oak', 'fence', 'olive'], 10], low: ['grain'], mtn: 400, from: 700, goal: 'trees', picks: 2, ground: { a: 'stubble', b: 'dirt', tintA: 0xd8c090, tintB: 0xa89888, cap: 300 }, grass: { color: 0x7a6020, tip: 0xd8b050, tall: 0.7 } },
  woods: { ...GREEN, set: 'woods', w: 11, wind: 22, wave: 0.009, every: 2.2, obs: ['oak', 'rock2', 'stump'], bars: ['hurdle'], side: [['godtree', 'greatFir', 'oak2', 'oak'], 9], low: ['fern', 'fern', 'bush'], surf: [['brush', 0.2]], wood: 1, road: 1, gates: 5, picks: 3, ground: { a: 'forest', b: 'dirt', tintB: 0xa89888 }, grass: { color: 0x2e4a18, tip: 0x6a8a38, tall: 0.4 } },
  field: { ...GREEN, set: 'field', w: 12, wind: 8, every: 2.4, obs: ['palisade', 'cart', 'rock1'], bars: ['hurdle'], side: [['olive', 'tentWar', 'rock2'], 8], surf: [['mud', 0.3]], hazard: 'arrow', mtn: 500, range: 'glen', goal: ['gateMinerva', 14], picks: 2, ground: { ...TURF, b: 'mud', tintB: 0xffffff } },
  snow: { ...SNOWY, set: 'snow', w: 10, wind: 18, climb: 0.03, amp: 1.5, every: 2.4, obs: ['fir2', 'rock1', 'spruce'], bars: ['hurdle'], side: [['fir', 'fir2', 'spruce'], 40], surf: [['soft', 0.3]], mtn: 700, woods: 1, picks: 3, ground: { a: 'snow', b: 'trodden' } },
  snowfield: { ...SNOWY, set: 'field', w: 12, wind: 8, every: 2.6, obs: ['palisade', 'rock1', 'cart'], bars: ['hurdle'], side: [['bare', 'drift', 'fir2'], 10], surf: [['soft', 0.25]], hazard: 'arrow', mtn: 500, goal: ['gateCeres', 30], ramp: 1, picks: 2, ground: { a: 'snow', b: 'trodden' } },
  pass: { ...SNOWY, set: 'pass', w: 10, wind: 20, climb: 0.06, amp: 1.5, every: 2.4, obs: ['rock1', 'basalt1', 'rock4'], bars: ['hurdle'], side: [['rock3', 'basalt1', 'fir2', 'outcrop'], 16], surf: [['ice', 0.25]], hazard: 'bolt', gust: 1, mtn: 900, range: 'dolomites', valley: 1, picks: 3, ground: { a: 'snow', b: 'ice', gloss: 0.8 } },
  // the shared charge
  coop: { ...GREEN, set: 'siege', w: 16, wind: 20, wave: 0.008, every: 2, obs: ['palisade', 'haystack', 'rock2', 'cart'], bars: ['hurdle'], side: [['oak', 'oak2', 'tentWar', 'olive'], 12], low: ['flowers', 'tuftGrass'], hazard: 'arrow', mtn: 600, range: 'alps', road: 1, gates: 4.5, picks: 5, goal: ['gateJupiter', 24] },
};

const RAD = { rock1: 1.4, rock2: 1.5, rock4: 1.6, basalt1: 1.6, redrock1: 1.6, redrock2: 1.4, cairn: 0.7, cart: 1.4, haystack: 1.7, drums: 0.9, crates: 1, hoverCar: 1.4, simBlock: 1.4, oak: 0.8, fir2: 0.9, spruce: 0.8, stump: 0.6, palisade: 2.2 };
const BAR = { hurdle: [2.2, 0.8, 1], barrier: [2, 0.9, 1], simBar: [2.2, 0.85, 1], stoneWall: [2.8, 0.85, 0.7] };

export function buildCourse(L, id, o) {
  const C = COURSES[id], len = o.len || 300, r = rng(hashStr(id) + (o.seed || 0)), seed = (hashStr(id) % 97) + (o.seed || 0);
  const pace = o.pace || 8;
  const wave = C.wave || 0.012, ph = r() * 6;
  const cx = d => (C.wind ? (Math.sin(d * wave + ph) - Math.sin(ph)) * C.wind + (Math.sin(d * wave * 2.3 + ph * 2) - Math.sin(ph * 2)) * C.wind * 0.3 : 0) * smooth(d / 60);
  const K = L.course = { id, C, len, w: C.w, h: C.h || 0, cx, axis: C.axis || 'ground', obs: [], patches: [], items: [], gates: [], at: d => ({ x: cx(d), z: -d }) };
  K.surfAt = (off, d) => { for (const p of K.patches) { const a = (off - p.off) / p.rx, b = (d - p.d) / p.rz; if (a * a + b * b < 1) return p.kind; } return C.road && Math.abs(off) < 2.5 ? 'road' : 'firm'; };
  K.pos = (d, off, up, out) => { out.x = cx(clamp(d, 0, len)) + off; out.z = -d; out.y = L.height(out.x, out.z) + (up || 0); return out; };
  L.r = r; L.snowy = !!C.snowy; L.green = !!C.green; L.under = !!C.under; L.wood = !!C.wood;
  const gap = (C.every || 3) * pace, first = Math.max(12, pace * 3), last = len - (C.ramp ? 40 : pace * 2);
  const add = (b) => { K.pos(b.d, b.off, b.up || 0, b); K.obs.push(b); return b; };
  const gates = (spread = 0.6) => { if (C.gates) for (let d = first + gap * 0.5; d < last; d += C.gates * pace) K.gates.push({ d, off: r.range(-C.w, C.w) * spread, up: C.h ? r.range(-C.h, C.h) * 0.6 : 0 }); };
  const clearGates = (pad, wide) => { K.obs = K.obs.filter(b => !K.gates.some(g => Math.abs(g.d - b.d) < pad && Math.abs(g.off - b.off) < (b.hw || b.r) + wide)); };

  if (C.axis === 'down') return shaft(L, K, r, { gap, first, last, add, gates, clearGates });
  if (C.axis === 'up') return wall(L, K, r, { gap, first, last, add });
  if (C.axis === 'air') return sky(L, K, r, { gap, first, last, add, gates });

  for (const [kind, share] of C.surf || []) {
    const n = Math.max(1, Math.round(len * share / 16));
    for (let i = 0; i < n; i++) K.patches.push({ kind, d: r.range(25, len - 20), off: r.range(-C.w, C.w), rx: r.range(4, 8), rz: r.range(6, 12) });
  }

  // ---- ground
  const climb = C.climb || 0, amp = C.amp ?? 0.8;
  const grade = d => climb * (d < 0 ? 0 : d > len ? len + (d - len) * 0.2 : d);
  const side = (x, z) => Math.abs(x - cx(clamp(-z, 0, len)));
  const along = z => Math.max(0, z - 40, -z - len - 80);
  if (C.town || C.sim) L.height = () => 0;
  else if (C.under) L.height = (x, z) => grade(-z) + (fbm(x * 0.05, z * 0.05, seed, 2) - 0.5) * 0.6 + smooth((side(x, z) - C.w - 1) / 6) * 4;
  else {
    const base = land({ amp: 0, seed, mtn: C.mtn || 0, range: C.range || 'alps', from: C.from || 250, to: (C.from || 250) + 900, span: 5000, hills: C.mtn ? 50 : 20,
      dist: (x, z) => Math.max(side(x, z), along(z) * 0.8), mask: C.coast ? (x, z) => smooth((cx(clamp(-z, 0, len)) - x) / 300) : undefined });
    L.height = (x, z) => {
      const d = -z, off = x - cx(clamp(d, 0, len)), a = Math.abs(off);
      let h = grade(d) + (fbm(x * 0.02, z * 0.02, seed, 3) - 0.5) * 2 * amp * (0.4 + 0.6 * smooth((a - C.w) / 15));
      h += (fbm(x * 0.01, z * 0.01, seed + 3, 3) - 0.3) * 12 * smooth((a - C.w - 6) / 60);
      if (C.valley) h += smooth((a - C.w - 6) / 120) * 60 * (0.5 + fbm(z * 0.012, x * 0.012, 2));
      if (C.coast && off > 0) h -= smooth((a - C.w - 12) / 50) * 30;
      return h + base(x, z);
    };
  }
  if (C.ramp) {
    // the last stretch climbs Pax's timber ramp onto the wall
    const g0 = L.height; L.surface = g0;
    L.height = (x, z) => { const d = -z, u = clamp((d - (len - 24)) / 24, 0, 1); return g0(x, z) + (Math.abs(x - cx(len)) < C.w + 3 ? u * 11 : 0); };
  }
  const surf = L.surface || L.height;
  const pmask = (x, z) => { const d = -z, off = x - cx(d); let m = 0; for (const p of K.patches) { if (Math.abs(d - p.d) > p.rz * 1.3) continue; const a = (off - p.off) / p.rx, b = (d - p.d) / p.rz; m = Math.max(m, 1 - smooth((Math.sqrt(a * a + b * b) - 0.7) / 0.5)); } return m; };
  const box = { cx: 0, cz: -len / 2, inner: C.w + (C.wind || 0) * 1.3 + 30, innerZ: len / 2 + 40, n: 150 };
  const road = (x, z) => (z < 30 && z > -len - 40 ? 1 - smooth((side(x, z) - 2) / 2) : 0);
  if (C.town) L.ground = { ...box, a: 'floor', b: 'paving', tintA: 0xc0c8d8, mask: x => smooth((Math.abs(x) - 7) / 1.5) };
  else if (C.sim) L.box('grid', 0, -1, -len / 2, 400, 1, len + 400, { tint: 0x1a4a80, tile: 8 });
  else L.ground = { ...C.ground, ...box, mask: C.under ? undefined : (x, z) => Math.max(C.road ? road(x, z) : 0, pmask(x, z) * (C.snowy && C.ground.b === 'trodden' ? 0.5 : 1)) };
  if (C.grass) L.grass = { ...C.grass, mask: (x, z) => (C.road ? smooth((side(x, z) - 3) / 3) : 1) * (1 - pmask(x, z) * 0.8) * (C.coast && L.height(x, z) < -8 ? 0 : 1) };
  if (C.coast) L.water = { y: -14, color: 0x0a2a38, shallow: 0x1a6070, wave: 0.3, chop: 0.8 };

  // ---- obstacles in a loose rhythm, never walling off the whole width
  gates();
  let lane = 0, i = 0;
  for (let d = first; d < last; d += gap * r.range(0.8, 1.25), i++) {
    lane = clamp(lane + r.range(-5, 5), -C.w * 0.6, C.w * 0.6);
    const teach = i < 2;
    if (C.bars && (i % 3 === 1 || r() < 0.25)) {
      const m = r.pick(C.bars), [hw, h, s] = BAR[m];
      const n = teach || r() < 0.5 ? 1 : 2, off0 = n === 1 ? lane : r.range(-C.w + hw * 2, C.w - hw * 2);
      for (let k = 0; k < n; k++) add({ m, d, off: off0 + (k - (n - 1) / 2) * hw * 2, hw, h, bar: true, r: hw, s });
      continue;
    }
    const n = teach ? 1 : C.w > 11 && r() < 0.6 ? 2 : r() < 0.3 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const m = r.pick(C.obs), s = m === 'stump' ? 1.6 : m === 'drums' || m === 'crates' ? 1.4 : r.range(0.85, 1.15), rad = RAD[m] * s;
      const dir = (i + k) % 2 ? 1 : -1; let off = lane + dir * (rad + r.range(2.5, 6));
      if (Math.abs(off) > C.w) off = lane - dir * (rad + 3 + k * 5);
      if (Math.abs(off) > C.w + 0.5 || K.obs.some(b => Math.abs(b.d - d) < 6 && Math.abs(b.off - off) < b.r + rad + 3)) continue;
      add({ m, d: d + k * 3, off, r: rad * 0.85, s });
    }
  }
  clearGates(pace * 0.9, 4);
  K.obs.sort((a, b) => a.d - b.d);
  for (const b of K.obs) L.put(b.m, b.x, b.z, { s: b.s, ry: b.bar || b.m === 'palisade' || b.m === 'hoverCar' ? 0 : r() * 6.28, solid: false, many: true, dy: C.town || C.sim ? 0 : -0.1 });
  for (const g of K.gates) K.pos(g.d, g.off, 0, g);
  const free = (off, d, pad) => !K.obs.some(b => Math.abs(b.d - d) < pad + 2 && Math.abs(b.off - off) < b.r + pad);
  for (let k = 0; k < (C.picks || 0); k++) {
    let d = (k + 0.7) / (C.picks + 0.5) * (last - 10), off = r.range(-C.w, C.w) * 0.7, t = 0;
    while (!free(off, d, 3) && t++ < 20) { d += 3; off = r.range(-C.w, C.w) * 0.7; }
    K.items.push(K.pos(d, off, 0, { d, off, i: k }));
  }
  for (const p of K.patches) if (p.kind === 'brush') for (let k = 0; k < 14; k++) { const a = r() * 6.28, q = Math.sqrt(r()), d = p.d + Math.sin(a) * p.rz * q; L.put('fern', cx(d) + p.off + Math.cos(a) * p.rx * q, -d, { s: r.range(1.2, 1.8), ry: r() * 6.28, solid: false, many: true, shadow: false }); }

  // ---- scenery
  const per = n => Math.round(n * len / 100);
  const X = (d, off) => cx(clamp(d, 0, len)) + off;
  if (C.under) {
    L.extras.push({ k: 'tube', from: -60, to: len + 120, w: C.w + 6, h: 11, mat: 'cave', tint: 0xe8d0c0 });
    for (let d = -20; d < len + 100; d += 30) {
      L.light(X(d, 0), grade(d) + 8, -d, 0xffa050, 40, 34);
      L.put('lamps', X(d, 0), -d, { y: grade(d) + 1, s: 0.9, solid: false, many: true });
      for (const s of [-1, 1]) L.put(r.pick(['redrock1', 'redrock2']), X(d + 10, s * (C.w + 3.5)), -d - 10, { s: r.range(1, 2), ry: r() * 6, solid: false, many: true });
    }
    L.put('gravLift', X(len, 0), -len - 30, { solid: false }); L.light(X(len, 0), 8, -len - 24, 0x60c0ff, 80, 50);
  }
  if (C.town) street(L, r, 40, -len - 80, 10);
  if (C.sim) {
    for (let d = -20; d < len + 60; d += 12) for (const s of [-1, 1]) L.put('simBlock', X(d, s * (C.w + 3 + r() * 2)), -d, { s: r.range(1, 2.6), solid: false, many: true });
    L.grade = { sky: 'grad', hor: [0.02, 0.06, 0.14], zen: [0.0, 0.01, 0.04], ground: [0.01, 0.02, 0.05], fog: 0x06101e, dens: 0.012, fall: 0, power: 1.2, sun: 0x80c0ff, exp: 1.2, amb: 1, hemi: 1, hemiC: 0x6090d0, bounce: 0x102040, fill: 0.3, rim: 0.8, glow: 0, rays: 0, flare: 0, noShadow: true, bloom: 0.14, stars: 1 };
    L.void = true;
  }
  if (C.side) for (let k = 0, n = Math.min(500, per(C.side[1])); k < n; k++) {
    const d = r.range(-40, len + 80), s = r() < 0.5 ? -1 : 1, m = r.pick(C.side[0]);
    if (C.coast && s > 0) continue;
    const big = m === 'godtree' || m === 'greatFir' || m === 'outcrop';
    const off = s * (C.w + (big ? 8 : 3.5) + r() ** 1.5 * (C.wood ? 60 : 80));
    L.put(m, X(d, off), -d, { s: m.startsWith('pine') ? r.range(1.2, 2.2) : m === 'fence' ? 1 : r.range(0.8, 1.4), ry: m === 'fence' ? Math.PI / 2 : r() * 6.28, solid: false, many: true, dy: -0.2 });
  }
  if (C.low) for (let k = 0, n = Math.min(400, per(C.wood ? 60 : 30)); k < n; k++) {
    const d = r.range(-10, len + 20), m = r.pick(C.low), s = r() < 0.5 ? -1 : 1;
    const off = s * (m === 'bush' || m === 'grain' ? C.w + 1 + r() * 20 : r.range(C.road ? 3.5 : 0, C.w + 12));
    if (free(off, d, 1)) L.put(m, X(d, off), -d, { s: r.range(0.8, 1.5), ry: r() * 6.28, solid: false, many: true, shadow: false, dy: -0.05 });
  }
  if (!C.under && !C.town && !C.sim) for (let k = 0, n = Math.min(400, per(C.wood || C.woods ? 50 : 18)); k < n; k++) {
    const d = r.range(-40, len + 120), s = r() < 0.5 ? -1 : 1; if (C.coast && s > 0) continue;
    L.put(C.snowy || id === 'highlands' ? 'farPine' : 'farTree', X(d, s * (C.w + 50 + r() * 180)), -d, { s: r.range(0.8, 1.5), ry: r() * 6.28, solid: false, many: true, dy: -0.5, shadow: false });
  }
  if (C.wood) L.extras.push({ k: 'shafts', n: 14, x: 0, z: -len / 2, r: len / 2, narrow: 30 });
  if (C.coast) { L.put('stable', -22, 6, { ry: Math.PI / 2, solid: false }); L.put('yacht', 160, -len * 0.6, { y: 40, ry: 2, solid: false }); }
  if (id === 'coop' || id === 'field') for (let d = 30; d < len; d += 60) for (const s of [-1, 1]) L.put('standard', X(d, s * (C.w + 2)), -d, { tint: id === 'coop' ? 0xc02a20 : 0x2a4a9a, solid: false, many: true });
  if (!C.under && !C.town && !C.sim && !C.road && id !== 'coop' && id !== 'field') for (let d = 30; d < last; d += 40) L.put('marker', X(d, (d / 40 | 0) % 2 ? C.w + 1 : -C.w - 1), -d, { solid: false, many: true });

  // ---- what waits at the end
  if (C.goal === 'trees') for (let k = 0; k < 60; k++) L.put(r.pick(['oak', 'oak2', 'fir']), X(len, r.range(-70, 70)), -len - r.range(14, 70), { s: r.range(1, 1.5), ry: r() * 6, solid: false, many: true });
  else if (C.goal) {
    const [m, far] = C.goal, x = cx(len), z = -len - far, y = surf(x, z);
    if (m.startsWith('gate')) {
      const house = m.slice(4);
      if (C.ramp) {
        for (let k = -3; k <= 3; k++) L.put('wall' + house, x + k * 20, -len - 14, { y, solid: false });
        L.put(m, x + 40, -len - 14, { y, solid: false });
        for (const o2 of [-9, -4.5, 0, 4.5, 9]) L.put('ramp', x + o2, -len + 12, { y, solid: false });
        L.box('rubble', x, y - 2, -len - 6, 30, 13, 14, { tile: 4 });
      } else {
        L.put(m, x, z, { y, solid: false });
        for (const s of [-1, 1]) for (let k = 0; k < 3; k++) L.put('wall' + house, x + s * (23 + k * 20), z, { y, solid: false });
        for (const s of [-1, 1]) L.put('brazier', x + s * 5, z + 7, { solid: false });
      }
      L.put('castle' + house, x + (C.ramp ? -10 : 0), z - 70, { y: y + (house === 'Jupiter' ? 4 : 0), solid: false });
    } else L.put(m, x, z, { solid: false });
  }
  if (C.town) L.put('dragonDoor', 0, -len - 16, { solid: false });
  if (id === 'highlands' || id === 'plains' || id === 'coop') L.put('olympus', cx(len) + 500, -len - 1600, { y: grade(len) + 700, s: 1.3, solid: false });
  L.area(-C.w - (C.wind || 0) * 2 - 10, C.w + (C.wind || 0) * 2 + 10, -len - 10, 10);
  L.cluster(0, 0, 0); L.mark('start', 0, 0, Math.PI); L.look(cx(len), grade(len) + 10, -len);
}

// Shopfronts, stalls and towers along a street of Yorkton running down -z.
export function street(L, r, z0, z1, x, o = {}) {
  const W = { shop1: 12, shop2: 14, shop3: 10 }, NEON = [0xff3a6a, 0x30c8ff, 0xffb030, 0xc060ff];
  for (const s of [-1, 1]) for (let z = z0, i = 0; z > z1; i++) {
    const m = r.pick(Object.keys(W)), w = W[m], c = z - w / 2;
    L.put(m, s * (x + 6), c, { ry: -s * Math.PI / 2, solid: o.solid ? undefined : false });
    if (i % 2 === (s > 0 ? 1 : 0)) L.light(s * (x - 2), 4.5, c, NEON[(i + (s > 0 ? 1 : 0)) % 4], 30, 22);
    if (r() < 0.45) L.put('bazaarStall', s * (x - 2.2), c, { ry: -s * Math.PI / 2, solid: o.solid ? undefined : false, light: false });
    else if (r() < 0.4) L.put(r.pick(['drums', 'crates', 'kiosk']), s * (x - 1.8), c + 2, { ry: -s * Math.PI / 2, solid: o.solid ? undefined : false });
    z -= w + 0.5;
  }
  for (let z = z0 - 10; z > z1; z -= 28) L.put('lamps', 0, z, { s: x / 15, y: 3, solid: false, many: true });
  for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1; L.put(r.pick(['sky1', 'sky2', 'sky3']), s * r.range(70, 320), r.range(z1 - 300, z0 + 100), { s: r.range(0.7, 1.3), ry: r() * 6, solid: false, many: true }); }
  for (let i = 0; i < 8; i++) L.put('hoverCar', r.range(-5, 5), r.range(z1, z0), { y: r.range(16, 40), ry: i % 2 ? 0 : Math.PI, solid: false, many: true });
  L.grade = { dens: 0.006, fall: 0.01, fog: 0x2a2038, wet: 0.35, glowK: 0.8, bloom: 0.1, hemi: 1.8, hemiC: 0x9088c0, bounce: 0x403040, power: 1.2, exp: 1.6, fill: 0.35 };
}

function shaft(L, K, r, { gap, first, last, add, gates, clearGates }) {
  const C = K.C, len = K.len;
  K.pos = (d, off, up, o) => { o.x = off; o.y = len - d; o.z = 0; return o; };
  L.height = () => -20;
  gates(0.7);
  let lane = 0;
  for (let d = first, i = 0; d < last; d += gap * r.range(0.85, 1.2), i++) {
    lane = clamp(lane + (i % 2 ? 1 : -1) * r.range(2.5, 5), -C.w + 1.5, C.w - 1.5);
    // struts close in from either side of the open lane
    for (const s of [-1, 1]) {
      if (i < 2 && s > 0) continue;
      const edge = lane + s * 3.2, outer = s * (C.w + 4), hw = Math.abs(outer - edge) / 2;
      if (edge * s > C.w) continue;
      add({ m: 'girder', d, off: (edge + outer) / 2, hw, hd: 0.6, r: hw, side: s, edge });
    }
  }
  clearGates(8, 3);
  for (const g of K.gates) K.pos(g.d, g.off, 0, g);
  for (const b of K.obs) {
    // the girder's tip sits at local x = 3
    const s = 1.2; L.put('girder', b.edge + b.side * 3 * s, 0, { y: b.y, s, ry: b.side < 0 ? 0 : Math.PI, solid: false, many: true });
    for (let o = 12; Math.abs(b.edge + b.side * o) < 30; o += 9) L.put('girder', b.edge + b.side * o, 0, { y: b.y, s, ry: b.side < 0 ? 0 : Math.PI, solid: false, many: true });
  }
  L.extras.push({ k: 'well', x: 0, z: -8, r: 24, y0: -30, y1: len + 80, mat: 'cave', tint: 0xe8d0c0 });
  for (let y = 0; y < len + 60; y += 16) {
    const a = r.range(-2.9, -0.2); L.put('vein', Math.cos(a) * 23, -8 + Math.sin(a) * 23, { y, ry: Math.atan2(-Math.cos(a), -Math.sin(a)), s: r.range(1, 2), solid: false, many: true });
  }
  for (let y = 10; y < len + 40; y += 35) L.light(r.range(-8, 8), y, -6, 0xffa060, 60, 45);
  L.grade = { vol: 0 };
  // the drills bite far below
  for (let i = 0; i < 6; i++) { const x = -15 + i * 6, z = -10 - (i % 2) * 8; L.put('drillHead', x, z, { y: -20, s: 1.3, solid: false, light: false }); }
  L.box('lava', 0, -21, -8, 60, 1, 60);
  L.light(0, -8, 0, 0xff6020, 200, 80, true);
  L.area(-10, 10, -10, 10); L.cluster(0, 0); L.mark('start', 0, 0, 0, len); L.mark('a', 0, 0, 0, len); L.look(0, 0, -10);
}

function wall(L, K, r, { gap, first, last, add }) {
  const C = K.C, len = K.len;
  K.pos = (d, off, up, o) => { o.x = off; o.y = d; o.z = 0.45; return o; };
  L.height = () => 0;
  let lane = 0;
  for (let d = first, i = 0; d < last; d += gap * r.range(0.85, 1.2), i++) {
    const off = clamp(lane + r.range(-1, 1), -C.w + 1, C.w - 1);
    add({ m: 'ledge', d, off, hw: 1.9, hd: 0.6, r: 1.9 });
    lane = off > 0 ? off - 3.6 : off + 3.6;
    L.put('ledge', off, 0, { y: d, solid: false, many: true });
  }
  for (let i = 0; i < len * 2.5; i++) {
    const x = r.range(-C.w - 1, C.w + 1), y = r.range(0.5, len + 3), s = r.range(0.5, 1);
    if (!K.obs.some(b => Math.abs(b.off - x) < 2.4 && y > b.d - 2.2 && y < b.d + 1.2)) L.put('hold', x, 0.05, { y, s, solid: false, many: true });
  }
  // string courses, slit windows and the banners of Mars
  for (let y = 12; y < len; y += 14) L.box('castle', 0, y, 0.08, 80, 0.35, 0.2, { tile: 3, tint: 0xa89890 });
  for (let y = 10, i = 0; y < len + 4; y += 14, i++) for (const s of [-1, 1]) {
    if ((i + (s > 0 ? 1 : 0)) % 2) L.put('wallBanner', s * (C.w + 6.5), 0, { y: y + 1, solid: false, many: true });
    else { L.box('castle', s * (C.w + 6.5), y - 3.3, 0.1, 1.4, 3.2, 0.3, { tile: 3, tint: 0x908078 }); L.box('glow', s * (C.w + 6.5), y - 3, 0.27, 0.5, 2.6, 0.05, { tint: 0xff9040 }); L.light(s * (C.w + 5), y - 1.5, 3, 0xff9040, 14, 18, true); }
  }
  L.box('castle', 0, -5, -3, 80, len + 9, 6, { tile: 4, tint: 0xc8b8b0 });
  L.box('snow', 0, len + 4, -3, 60, 0.3, 6.2);
  for (let x = -29; x < 30; x += 2.4) L.box('castle', x, len + 4, -0.4, 1.3, 1.3, 0.8, { tile: 3, tint: 0xc8b8b0 });
  for (const s of [-1, 1]) { const k = Math.max(1.4, (len + 10) / 20); L.put('towerMars', s * (C.w + 6 + k * 5.6), -4, { s: k, ry: s > 0 ? Math.PI : 0, solid: false }); L.box('castle', s * (C.w + 2.5), -5, 0.6, 2, len + 9, 1.6, { tile: 4, tint: 0xb0a098 }); }
  L.ground = { ...SNOW, inner: 60 };
  for (let i = 0; i < 80; i++) L.put(r.pick(['fir', 'fir2', 'spruce']), r.range(-120, 120), r.range(25, 200), { s: r.range(1, 1.6), ry: r() * 6, solid: false, many: true });
  L.area(-10, 10, -10, 10); L.cluster(0, 0); L.mark('start', 0, 0.45, Math.PI, 0); L.mark('a', 0, 0.45, Math.PI, 0); L.look(0, len, 0);
}

function sky(L, K, r, { gap, first, last, add, gates }) {
  const C = K.C, len = K.len, alt = d => 120 + C.climb * clamp(d, 0, len + 200);
  K.alt = alt;
  K.pos = (d, off, up, o) => { o.x = K.cx(clamp(d, 0, len)) + off; o.y = alt(d) + (up || 0); o.z = -d; return o; };
  L.height = land({ amp: 20, freq: 0.004, seed: 7, mtn: 700, from: 500, to: 2000, range: 'alps', dist: (x, z) => Math.abs(x - K.cx(clamp(-z, 0, len))) });
  L.surface = L.height; L.air = true; L.snowy = true;
  L.ground = { ...SNOW, cx: 0, cz: -len / 2, inner: 200, innerZ: len / 2, n: 100 };
  gates(0.7);
  for (let d = first; d < last; d += gap * r.range(0.8, 1.3)) {
    const g = K.gates.find(q => Math.abs(q.d - d) < 40);
    const s = r.range(0.6, 1.0), off = r.range(-C.w, C.w), up = r.range(-C.h, C.h);
    if (g && Math.hypot(g.off - off, g.up - up) < 14) continue;
    const b = add({ m: 'floatRock', d, off, up, r: 6 * s, s });
    L.put('floatRock', b.x, b.z, { y: b.y + 3 * s, s, ry: r() * 6, solid: false, many: true });
  }
  for (const g of K.gates) K.pos(g.d, g.off, g.up, g);
  for (let i = 0; i < 40; i++) { const d = r.range(0, len + 200), s = i % 2 ? 1 : -1; L.put('floatRock', K.cx(Math.min(d, len)) + s * r.range(35, 160), -d, { y: alt(d) + r.range(-60, 50), s: r.range(1, 3.5), ry: r() * 6, solid: false, many: true }); }
  L.put('olympus', K.cx(len), -len - 420, { y: alt(len) + 40, s: 1.4, solid: false });
  L.grade = { dens: 0.0012, fall: 0.002 };
  L.area(-60, 60, -len, 10); L.cluster(0, 0); L.mark('start', 0, 0, Math.PI, alt(0)); L.mark('a', 0, 0, Math.PI, alt(0)); L.look(K.cx(len), alt(len), -len);
}
