// The course is a pure function of (seed, row). Everything that moves on it
// is a pure function of (row, time), so every client sees the same traffic
// without sending any of it. Only +, -, *, / and Math.floor are used here.
import { T } from './tuning.js';

export const HALF = T.halfWidthTiles;
export const LOOP = T.loopTiles;
export const STAGE = T.stageRows;

export function hash(a, b = 0, c = 0) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ ((b | 0) + 0x7f4a7c15), 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h ^ Math.imul((c | 0) + 0x165667b1, 0x27d4eb2f), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
export function rng(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (a, b) => a + (b - a) * next();
  next.int = (a, b) => a + Math.floor(next() * (b - a + 1));
  next.pick = list => list[Math.floor(next() * list.length)];
  next.chance = p => next() < p;
  return next;
}
export const mod = (a, n) => a - Math.floor(a / n) * n;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;

// Vehicle catalogue. `tall` vehicles cannot be leapt over.
export const VEHICLES = {
  bug: { len: 1.35, tall: false, name: 'a bubble car' },
  sedan: { len: 1.7, tall: false, name: 'a family saloon' },
  taxi: { len: 1.7, tall: false, name: 'a taxi' },
  pickup: { len: 1.95, tall: false, name: 'a pickup' },
  racer: { len: 1.7, tall: false, name: 'a sports car' },
  scooter: { len: 1.0, tall: false, name: 'a pizza scooter' },
  tractor: { len: 1.6, tall: false, name: 'a tractor' },
  kart: { len: 1.1, tall: false, name: 'a quad bike' },
  van: { len: 2.2, tall: true, name: 'an ice-cream van' },
  bus: { len: 3.6, tall: true, name: 'the number 8 bus' },
  truck: { len: 4.2, tall: true, name: 'a lorry' },
  plow: { len: 2.6, tall: true, name: 'a snowplough' },
  tram: { len: 4.4, tall: true, name: 'a night tram' },
};

export const BIOMES = [
  {
    id: 'meadow', name: 'Clover Commons', blurb: 'Mind the milk float',
    mix: { road: 5, river: 3, pond: 2, rail: 1.2 },
    cars: ['bug', 'sedan', 'pickup', 'taxi'], fast: ['racer', 'scooter'], slow: ['tractor', 'pickup'], tall: ['van', 'bus'],
    float: 'log', speed: 1,
  },
  {
    id: 'autumn', name: 'Maple Hollow', blurb: 'Leaves on the line',
    mix: { road: 3, river: 3.5, pond: 2, rail: 2.4 },
    cars: ['pickup', 'sedan', 'bug'], fast: ['racer', 'scooter'], slow: ['tractor'], tall: ['truck', 'van'],
    float: 'log', speed: 1.04,
  },
  {
    id: 'city', name: 'Neon Junction', blurb: 'Rush hour never ends',
    mix: { road: 6, river: 2.2, pond: 0.6, rail: 2 },
    cars: ['taxi', 'taxi', 'sedan', 'bug'], fast: ['racer', 'scooter'], slow: ['sedan', 'pickup'], tall: ['bus', 'tram', 'truck'],
    float: 'raft', speed: 1.1,
  },
  {
    id: 'snow', name: 'Frostnip Pass', blurb: 'Toes are optional',
    mix: { road: 3.5, river: 4, pond: 1.2, rail: 1.8 },
    cars: ['pickup', 'bug', 'sedan'], fast: ['kart', 'racer'], slow: ['tractor', 'pickup'], tall: ['plow', 'truck'],
    float: 'floe', speed: 1.06,
  },
  {
    id: 'dunes', name: 'Sunbake Canyon', blurb: 'Hot sand, hotter hatchbacks',
    mix: { road: 4.5, river: 2, pond: 1.6, rail: 2.4 },
    cars: ['bug', 'pickup', 'kart'], fast: ['racer', 'kart'], slow: ['tractor', 'pickup'], tall: ['truck', 'bus', 'van'],
    float: 'raft', speed: 1.14,
  },
];

export const stageOf = row => Math.max(0, Math.floor(row / STAGE));
// The first lap visits every biome in order; later laps reshuffle.
export function biomeIndex(seed, stage) {
  const n = BIOMES.length;
  if (stage < n) return stage;
  const lap = Math.floor(stage / n);
  const order = [0, 1, 2, 3, 4];
  const r = rng(hash(seed, lap, 77));
  for (let i = n - 1; i > 0; i--) {
    const j = r.int(0, i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  // Never repeat across the seam with the fixed first lap.
  if (lap === 1 && order[0] === n - 1) [order[0], order[1]] = [order[1], order[0]];
  return order[stage % n];
}
export const difficulty = stage => clamp(stage / 7, 0, 1);
// Beyond the first lap the same roads keep tightening.
export const overtime = stage => clamp((stage - 6) / 10, 0, 1);

// ---------------------------------------------------------------- lanes

// Stop-and-go lanes follow a trapezoidal speed profile, integrated exactly.
export function laneTravel(lane, t) {
  if (!lane.pulse) return lane.speed * t;
  const { period, go, ramp, phase } = lane.pulse;
  const u = t + phase;
  const cycles = Math.floor(u / period);
  const p = u - cycles * period;
  const per = go - ramp; // distance factor covered in one cycle
  let d;
  if (p < ramp) d = (p * p) / (2 * ramp);
  else if (p < go - ramp) d = ramp / 2 + (p - ramp);
  else if (p < go) {
    const q = go - p;
    d = per - (q * q) / (2 * ramp);
  } else d = per;
  return lane.speed * (cycles * per + d);
}
// 0 when halted, 1 at full speed.
export function laneFlow(lane, t) {
  if (!lane.pulse) return 1;
  const { period, go, ramp, phase } = lane.pulse;
  const p = mod(t + phase, period);
  if (p < ramp) return p / ramp;
  if (p < go - ramp) return 1;
  if (p < go) return (go - p) / ramp;
  return 0;
}
export function itemX(lane, item, t) {
  return mod(item.off + lane.dir * laneTravel(lane, t), LOOP) - LOOP / 2;
}

function fillLane(r, kinds, gapMin, gapMax, make) {
  const items = [];
  let at = r.range(0, 6);
  const start = at;
  for (;;) {
    const item = make(r.pick(kinds), items.length);
    if (at + item.len + gapMin > start + LOOP) break;
    item.off = at + item.len / 2;
    item.i = items.length;
    items.push(item);
    at += item.len + r.range(gapMin, gapMax);
  }
  return items;
}

function roadLane(r, biome, d, style, dir, ot = 0) {
  let kinds, speed, gapMin, gapMax, pulse = null;
  const k = biome.speed;
  if (style === 'calm') {
    kinds = biome.cars; speed = r.range(1.5, 2.1); gapMin = 5; gapMax = 9;
  } else if (style === 'fast') {
    kinds = biome.fast; speed = r.range(4.6, 5.6) + d * 2.2; gapMin = mix(11, 8, d); gapMax = mix(19, 14, d);
  } else if (style === 'heavy') {
    kinds = [...biome.tall, ...biome.tall, biome.cars[0]]; speed = r.range(1.5, 2.2) + d * 0.8;
    gapMin = mix(5, 3.6, d); gapMax = mix(9, 6.5, d);
  } else if (style === 'slow') {
    kinds = biome.slow; speed = r.range(1.0, 1.4) + d * 0.4; gapMin = mix(3.6, 2.6, d); gapMax = mix(6.5, 4.5, d);
  } else if (style === 'jam') {
    kinds = [...biome.cars, biome.tall[0]]; speed = r.range(3.2, 3.8) + d; gapMin = 2.6; gapMax = 4.6;
    const period = r.range(4.2, 5.4);
    pulse = { period, go: period * 0.55, ramp: 0.45, phase: r.range(0, period) };
  } else {
    kinds = d > 0.15 ? [...biome.cars, biome.tall[0], 'scooter'] : biome.cars;
    speed = r.range(2.0, 3.0) + d * 1.5; gapMin = mix(4.6, 3.2, d); gapMax = mix(9, 6.4, d);
  }
  speed *= k * (1 + ot * 0.3);
  // Keep every gap crossable by a clean hop.
  const floorGap = style === 'jam' ? 2.4 : Math.max(gapMin * (1 - ot * 0.2), speed * (mix(1.15, 0.8, d) - ot * 0.15), 2.6);
  gapMax = Math.max(gapMax * (1 - ot * 0.25), floorGap + mix(2.5, 1.2, ot));
  const items = fillLane(r, kinds, floorGap, gapMax, kind => ({
    kind, len: VEHICLES[kind].len, tall: VEHICLES[kind].tall, tint: r.int(0, 7),
  }));
  return { type: 'road', style, dir, speed, pulse, items };
}

function riverLane(r, biome, d, dir, style, ot = 0) {
  const speed = (style === 'calm' ? r.range(0.9, 1.2) : r.range(1.1, 1.9) + d * 1.0 + ot * 0.5) * (style === 'swift' ? 1.35 : 1);
  let items;
  if (style === 'turtles') {
    const period = r.range(4.5, 5.5);
    items = fillLane(r, [2, 3, 3], 1.6, mix(2.6, 3.6, d), (n, i) => ({
      kind: 'turtles', len: n, n, tint: 0,
      dive: i % 2 === 0 ? { period, phase: r.range(0, period), under: 1.3 } : null,
    }));
  } else {
    const lens = style === 'calm' ? [3, 4, 4] : d < 0.3 ? [3, 3, 4, 4] : d < 0.65 ? [2, 3, 3, 4] : ot > 0.4 ? [2, 2, 3] : [2, 2, 3, 3];
    const gapMin = style === 'calm' ? 1.5 : mix(1.5, 2.2, d);
    const gapMax = style === 'calm' ? 2.6 : mix(3.0, 4.4, d) + ot;
    items = fillLane(r, lens, gapMin, gapMax, len => ({ kind: biome.float, len, tint: r.int(0, 3), dive: null }));
  }
  // A few passengers: flies riding along.
  for (const it of items) if (r.chance(0.16)) it.fly = true;
  return { type: 'river', style, dir, speed, pulse: null, items };
}

// Turtles: 0 afloat, rising to 1 when fully under. `warn` precedes the dive.
export function diveDepth(item, t) {
  const v = item.dive;
  if (!v) return 0;
  const p = mod(t + v.phase, v.period);
  const downAt = v.period - v.under;
  if (p < downAt) return 0;
  return 1;
}
export function diveWarn(item, t) {
  const v = item.dive;
  if (!v) return 0;
  const p = mod(t + v.phase, v.period);
  const downAt = v.period - v.under;
  if (p >= downAt) return 1;
  return clamp((p - (downAt - 1.1)) / 1.1, 0, 1);
}

function railLane(r, d, dir, calm, ot = 0) {
  const cars = r.int(3, 5);
  const carLen = 3.2;
  const period = calm ? 7.5 : Math.max(4.2, r.range(6.5, 8.5) - d * 2 - ot);
  return {
    type: 'rail', dir, cars, carLen, len: cars * carLen, period, phase: r.range(0, period),
    speed: T.trainSpeed + d * 8, items: [],
  };
}
// Seconds until the next train's nose reaches the near edge of the field.
const RAIL_EDGE = 16;
export function trainPhase(lane, t) {
  return mod(t + lane.phase, lane.period);
}
export function trainX(lane, t) {
  // Centre of the whole train, or null when it is elsewhere.
  const p = trainPhase(lane, t) - T.trainWarnSec;
  if (p < 0) return null;
  const nose = -RAIL_EDGE + p * lane.speed;
  const centre = nose - lane.len / 2;
  if (centre - lane.len / 2 > RAIL_EDGE + 14) return null;
  return centre * lane.dir;
}
// 0 idle, (0..1] warning, 2 passing.
export function trainSignal(lane, t) {
  const p = trainPhase(lane, t);
  if (p < T.trainWarnSec) return Math.max(0.001, p / T.trainWarnSec);
  const clear = (RAIL_EDGE * 2 + lane.len) / lane.speed;
  return p < T.trainWarnSec + clear ? 2 : 0;
}

// ---------------------------------------------------------------- queries

export function vehicleAt(lane, x, t, pad = T.hurtHalfTiles) {
  if (lane.type === 'rail') {
    const c = trainX(lane, t);
    return c !== null && Math.abs(x - c) < lane.len / 2 + pad ? TRAIN : null;
  }
  if (lane.type !== 'road') return null;
  const travel = lane.dir * laneTravel(lane, t);
  for (const it of lane.items) {
    const c = mod(it.off + travel, LOOP) - LOOP / 2;
    if (Math.abs(x - c) < it.len / 2 + pad) return it;
  }
  return null;
}
export const TRAIN = { kind: 'train', tall: true, i: 99, len: 10 };

// Seconds until a vehicle covers x (0 if covered now), searching up to `limit`.
export function timeToHit(lane, x, t, limit = 1.5, pad = T.hurtHalfTiles) {
  if (lane.type !== 'road' && lane.type !== 'rail') return Infinity;
  if (vehicleAt(lane, x, t, pad)) return 0;
  if (lane.type === 'road' && !lane.pulse) {
    let best = Infinity;
    const travel = lane.dir * laneTravel(lane, t);
    for (const it of lane.items) {
      const c = mod(it.off + travel, LOOP) - LOOP / 2;
      const gap = mod((x - c) * lane.dir, LOOP) - it.len / 2 - pad;
      const s = Math.max(0, gap) / lane.speed;
      if (s < best) best = s;
    }
    return best <= limit ? best : Infinity;
  }
  const stepN = lane.type === 'rail' ? 0.02 : 0.05;
  for (let s = stepN; s <= limit + 1e-9; s += stepN) if (vehicleAt(lane, x, t + s, pad)) return s;
  return Infinity;
}
// Seconds since a vehicle last covered x.
export function timeSinceHit(lane, x, t, limit = 1) {
  if (lane.type === 'road' && !lane.pulse) {
    let best = Infinity, who = null;
    const travel = lane.dir * laneTravel(lane, t);
    for (const it of lane.items) {
      const c = mod(it.off + travel, LOOP) - LOOP / 2;
      const gap = mod((c - x) * lane.dir, LOOP) - it.len / 2 - T.hurtHalfTiles;
      const s = Math.max(0, gap) / lane.speed;
      if (s < best) { best = s; who = it; }
    }
    return best <= limit ? { s: best, item: who } : null;
  }
  for (let s = 0.03; s <= limit; s += 0.03) {
    const it = vehicleAt(lane, x, t - s);
    if (it) return { s, item: it };
  }
  return null;
}
export function nextVehicle(lane, x, t) {
  if (lane.type === 'rail') return TRAIN;
  let best = Infinity, who = null;
  const travel = lane.dir * laneTravel(lane, t);
  for (const it of lane.items) {
    const c = mod(it.off + travel, LOOP) - LOOP / 2;
    const gap = mod((x - c) * lane.dir, LOOP);
    if (gap < best) { best = gap; who = it; }
  }
  return who;
}

export const isWater = lane => lane.type === 'river' || lane.type === 'pond';
export const isHazard = lane => lane.type === 'road' || lane.type === 'rail';

// The floating thing under x, if any.
export function floatAt(lane, x, t, grace = T.rideGraceTiles) {
  if (lane.type === 'pond') {
    let best = null, bd = Infinity;
    for (const p of lane.pads) {
      const dd = Math.abs(p.x - x);
      if (dd <= 0.5 + grace * 0.5 && dd < bd) { best = p; bd = dd; }
    }
    return best;
  }
  if (lane.type !== 'river') return null;
  const travel = lane.dir * laneTravel(lane, t);
  let best = null, bd = Infinity;
  for (const it of lane.items) {
    const c = mod(it.off + travel, LOOP) - LOOP / 2;
    const dd = Math.abs(x - c) - it.len / 2;
    if (dd <= grace && dd < bd && !diveDepth(it, t)) { best = it; bd = dd; }
  }
  return best;
}

// ---------------------------------------------------------------- stages

function grass(r, extra = {}) {
  return { type: 'grass', blocks: [], items: [], speed: 0, dir: 0, ...extra };
}

function scatterBlocks(r, lane, count, keep = []) {
  const cols = [];
  for (let x = -HALF; x <= HALF; x++) if (!keep.includes(x)) cols.push(x);
  for (let i = 0; i < count && cols.length > 4; i++) {
    const x = cols.splice(r.int(0, cols.length - 1), 1)[0];
    lane.blocks.push(x);
  }
  lane.blocks.sort((a, b) => a - b);
}
export const blocked = (lane, x) => lane.type === 'grass' && lane.blocks.includes(Math.round(x));

function pondLane(r, d, prev, sinkers) {
  const pads = [];
  const want = Math.round(mix(5, 3.6, d));
  const cols = new Set();
  // Two guaranteed threads run straight through every pond, so plain hops
  // always suffice. Each thread steps at most one column per row.
  let threads;
  if (prev?.type === 'pond') {
    threads = prev.threads.map(([x]) => x);
    threads = threads.map((x, i) => {
      const nx = clamp(x + (i ? 1 : -1) * r.int(-1, 1), i ? 1 : -HALF + 1, i ? HALF - 1 : -1);
      cols.add(x);
      if (nx !== x && r.chance(0.5)) { cols.add(nx); return [nx, x]; }
      return [x, x];
    });
  } else {
    const a = r.int(-3, -1), b = r.int(1, 3);
    threads = [[a, a], [b, b]];
    cols.add(a); cols.add(b);
  }
  const thread = new Set(cols);
  let guard = 0;
  while (cols.size < want && guard++ < 50) {
    const x = r.int(-HALF, HALF);
    if (!cols.has(x - 1) && !cols.has(x + 1)) cols.add(x); // keep stepping stones apart
  }
  const sorted = [...cols].sort((a, b) => a - b);
  sorted.forEach((x, i) => pads.push({
    kind: 'pad', x, len: 1, i, sink: !!sinkers && r.chance(thread.has(x) ? mix(0.1, 0.35, d) : mix(0.35, 0.7, d)), tint: r.int(0, 3),
  }));
  return { type: 'pond', pads, threads, items: [], speed: 0, dir: 0 };
}

function buildStage(seed, stage) {
  const r = rng(hash(seed, stage, 1));
  const bi = biomeIndex(seed, stage);
  const biome = BIOMES[bi];
  const d = difficulty(stage), ot = overtime(stage);
  const rows = [];
  const base = stage * STAGE;
  const push = lane => {
    lane.row = base + rows.length;
    lane.stage = stage;
    lane.biome = bi;
    lane.flies = [];
    lane.anchor = null;
    lane.seed = hash(seed, lane.row, 5);
    rows.push(lane);
    return lane;
  };
  let dir = r.chance(0.5) ? 1 : -1;
  const flip = () => (dir = r.chance(0.8) ? -dir : dir);
  const flipAlways = () => (dir = -dir);

  const rest = (n = 1, blocks = 2) => {
    for (let i = 0; i < n; i++) {
      const g = push(grass(r));
      if (blocks) scatterBlocks(r, g, r.int(0, blocks));
    }
    return rows[rows.length - 1];
  };
  const road = (n, styles) => {
    for (let i = 0; i < n; i++) {
      const style = typeof styles === 'string' ? styles : styles[i] ?? pickStyle();
      push(roadLane(r, biome, d, style, flip(), ot));
    }
  };
  const pickStyle = () => {
    const q = r();
    if (q < 0.16 + d * 0.08) return 'fast';
    if (q < 0.36 + d * 0.06) return 'heavy';
    if (q < 0.5) return 'slow';
    if (q < 0.62 && stage >= 1) return 'jam';
    return 'mixed';
  };
  const river = (n, style) => {
    for (let i = 0; i < n; i++) {
      let s = style;
      if (!s) {
        const q = r();
        s = q < 0.25 && biome.float === 'log' ? 'turtles' : q < 0.42 && stage > 0 ? 'swift' : 'logs';
      }
      push(riverLane(r, biome, d, flipAlways(), s, ot));
    }
  };
  const pond = (n, sinkers) => {
    let prev = null;
    for (let i = 0; i < n; i++) prev = push(pondLane(r, d, prev, sinkers));
  };
  const rail = n => { for (let i = 0; i < n; i++) push(railLane(r, d, flip(), stage === 0, ot)); };
  // A grapple bloom on the bank just laid, reaching back over the hazard.
  const anchor = (x = r.int(-3, 3)) => {
    const g = rows[rows.length - 1];
    g.blocks = g.blocks.filter(b => b !== x);
    g.anchor = { x, row: g.row };
    return g;
  };

  // Opening verge. Row 0 of each later stage sits just past the gate.
  if (stage === 0) {
    for (let i = 0; i < 4; i++) push(grass(r, { start: true }));
    rows[2].flies.push({ x: 0, kind: 'fly' }, { x: -2, kind: 'fly' }, { x: 2, kind: 'fly' });
    rows[3].flies.push({ x: 1, kind: 'fly' });
    // 1. A quiet lane.
    road(2, 'calm');
    rows[4].flies.push({ x: -1, kind: 'fly' });
    rest(2, 0).hint = 'leap';
    // 2. One lane of dawdling farm traffic: hop through a gap or leap clean over.
    road(1, 'slow');
    rest(2, 1);
    // 3. A busier road.
    road(3, ['mixed', 'slow', 'mixed']);
    rest(1, 1);
    // 4. First river, with a bloom on the far bank.
    river(3, 'calm');
    rest(1, 0);
    anchor(r.pick([-2, 0, 2]));
    rest(1, 1);
    pond(2, false);
    rest(2, 1);
    // 5. First railway.
    rail(1);
    rest(2, 1);
    road(4, ['mixed', 'heavy', 'calm', 'fast']);
    rest(1, 1);
    river(3, 'logs');
    rest(1, 0);
    anchor();
    road(3, ['slow', 'mixed', 'fast']);
    rest(1, 1);
    road(2, ['mixed', 'heavy']);
  } else {
    push(grass(r, { start: true }));
    push(grass(r, { start: true }));
    let last = '';
    let sinceAnchor = 0;
    const kinds = Object.keys(biome.mix);
    const total = kinds.reduce((s, k) => s + biome.mix[k], 0);
    const limit = STAGE - 2;
    let guard = 0;
    while (rows.length < limit - 2 && guard++ < 60) {
      let q = r() * total, kind = kinds[0];
      for (const k of kinds) { if ((q -= biome.mix[k]) <= 0) { kind = k; break; } }
      if (kind === last) continue;
      const room = limit - rows.length - 1;
      let n;
      if (kind === 'road') {
        n = Math.min(room, r.int(2 + Math.round(ot * 2), 3 + Math.round(d * 3 + ot * 2)));
        if (n < 1) break;
        road(n, []);
      } else if (kind === 'river') {
        n = Math.min(room, r.int(2, 3 + Math.round(d * 2)));
        if (n < 2) { if (room >= 1) { road(1, 'mixed'); rest(1, 1); } break; }
        river(n);
      } else if (kind === 'pond') {
        n = Math.min(room, r.int(2, 3));
        pond(n, true);
      } else {
        n = Math.min(room, d > 0.3 && r.chance(0.45) ? 2 : 1);
        rail(n);
      }
      last = kind;
      sinceAnchor++;
      const breather = r.chance(mix(0.55, 0.25, d) * (1 - ot)) ? 2 : 1;
      rest(1, kind === 'rail' ? 0 : 3);
      if ((kind === 'river' || kind === 'pond' || n >= 3) && sinceAnchor >= 2 && r.chance(0.7)) {
        anchor();
        sinceAnchor = 0;
      }
      if (breather > 1 && rows.length < limit - 3) rest(1, 3);
    }
  }
  // No long empty run-ups to the gate.
  for (let spare = STAGE - 3 - rows.length; spare >= 1; spare = STAGE - 3 - rows.length) {
    if (spare >= 2 && rows[rows.length - 1].blocks.length === 0 && rows.length > STAGE - 8 && r.chance(0.3)) rest(1, 2);
    else road(Math.min(spare, 3), spare === 1 ? 'fast' : []);
    rest(1, 0);
  }
  while (rows.length < STAGE - 1) rest(1, rows.length < STAGE - 3 ? 2 : 0);
  rows.length = STAGE - 1;
  // Never leave a hazard without a bank, and keep the approach to the gate open.
  if (rows[STAGE - 2].type !== 'grass') {
    const g = grass(r);
    Object.assign(g, { row: base + STAGE - 2, stage, biome: bi, flies: [], anchor: null, seed: hash(seed, base + STAGE - 2, 5) });
    rows[STAGE - 2] = g;
  }
  rows[STAGE - 2].blocks = [];
  push(grass(r, { gate: true }));

  // Flies, power-ups and the stage's golden dragonfly.
  for (let i = stage === 0 ? 5 : 1; i < STAGE - 1; i++) {
    const lane = rows[i];
    if (lane.flies.length || lane.type === 'river' || lane.type === 'rail') continue;
    const p = lane.type === 'road' ? 0.3 : lane.type === 'pond' ? 0.4 : 0.42;
    if (!r.chance(p)) continue;
    let x;
    if (lane.type === 'pond') x = r.pick(lane.pads).x;
    else {
      x = r.int(-HALF + 1, HALF - 1);
      if (lane.type === 'grass' && (lane.blocks.includes(x) || lane.anchor?.x === x)) continue;
    }
    lane.flies.push({ x, kind: 'fly' });
  }
  const open = rows.filter((l, i) => i > 8 && i < STAGE - 6 && l.type === 'grass' && !l.anchor);
  const spots = rows.filter((l, i) => i > STAGE * 0.4 && i < STAGE - 5 && (l.type === 'road' || l.type === 'pond'));
  const goldRow = spots.length ? r.pick(spots) : rows[20];
  const gx = goldRow.type === 'pond' ? r.pick(goldRow.pads).x : r.int(-3, 3);
  goldRow.flies = [{ x: gx, kind: 'gold' }];
  if (open.length) {
    const l = r.pick(open);
    const free = [-3, -2, -1, 0, 1, 2, 3].filter(x => !l.blocks.includes(x));
    if (free.length) l.flies = [{ x: r.pick(free), kind: stage % 2 === 0 ? 'frenzy' : r.chance(0.5) ? 'bubble' : 'frenzy' }];
    if (stage > 0 && open.length > 2) {
      const m = r.pick(open);
      if (m !== l) {
        const f2 = [-3, -1, 1, 3].filter(x => !m.blocks.includes(x));
        if (f2.length) m.flies = [{ x: r.pick(f2), kind: 'bubble' }];
      }
    }
  }
  rows.forEach((lane, i) => {
    if (lane.type !== 'grass' || !lane.blocks.length) return;
    for (const n of [rows[i - 1], rows[i + 1]]) {
      if (n?.type === 'pond') lane.blocks = lane.blocks.filter(b => !n.pads.some(p => p.x === b));
    }
  });
  for (const lane of rows) {
    lane.flies.forEach((f, i) => { f.row = lane.row; f.id = lane.row * 8 + i; });
  }
  return rows;
}

export class Course {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.stages = new Map();
    this.behind = [];
    for (let i = 1; i <= 40; i++) {
      const g = grass(null, { start: true, back: true });
      Object.assign(g, { row: -i, stage: 0, biome: 0, flies: [], anchor: null, seed: hash(this.seed, -i, 5) });
      this.behind.push(g);
    }
  }
  stage(s) {
    let rows = this.stages.get(s);
    if (!rows) {
      rows = buildStage(this.seed, s);
      this.stages.set(s, rows);
      if (this.stages.size > 24) this.stages.delete(this.stages.keys().next().value);
    }
    return rows;
  }
  row(i) {
    if (i < 0) return this.behind[Math.min(39, -i - 1)];
    return this.stage(Math.floor(i / STAGE))[i % STAGE];
  }
  biome(i) { return BIOMES[this.row(i).biome]; }
  // Closest open grass row at or before `i`.
  safeBefore(i, min = 0) {
    for (let k = Math.floor(i); k >= min; k--) if (this.row(k).type === 'grass') return k;
    return this.safeAfter(min);
  }
  safeAfter(i) {
    for (let k = Math.max(0, Math.ceil(i)); ; k++) if (this.row(k).type === 'grass') return k;
  }
  freeCol(i, x) {
    const lane = this.row(i);
    const c = clamp(Math.round(x), -HALF, HALF);
    for (let o = 0; o <= HALF * 2; o++) {
      for (const k of [c + o, c - o]) if (k >= -HALF && k <= HALF && !blocked(lane, k)) return k;
    }
    return 0;
  }
}
