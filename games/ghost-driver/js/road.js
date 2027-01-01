// The coast road: chapters, centre line and deterministic traffic.
// Road space: s metres north along the highway, x metres right of centre.
// The Pacific is on the left.
import { T } from './tuning.js';
import { hash, hashf, rng } from './rules.js';

export const CHAPTERS = [
  { id: 'malibu', name: 'Malibu', sub: 'Pier lights and palm shadows', len: 5200, curve: 0.8, hill: 0.4, alt: 7,
    cops: ['cruiser'], maxCops: 2, blocks: 0.25, spikes: 0, heli: false, density: 0.8, rifts: 1 },
  { id: 'mugu', name: 'Point Mugu', sub: 'Sea stacks under a cold moon', len: 5800, curve: 1.1, hill: 0.8, alt: 16,
    cops: ['cruiser', 'interceptor', 'cruiser'], maxCops: 3, blocks: 0.8, spikes: 0.6, heli: false, density: 0.95, rifts: 1 },
  { id: 'bigsur', name: 'Big Sur', sub: 'Cliffs, arches and a searchlight', len: 6200, curve: 1.3, hill: 1.2, alt: 48,
    cops: ['cruiser', 'interceptor', 'cruiser'], maxCops: 3, blocks: 0.8, spikes: 0.7, heli: true, density: 1.0, rifts: 1 },
  { id: 'fog', name: 'Cypress Fog', sub: 'Something heavy waits in the mist', len: 6200, curve: 1.0, hill: 0.8, alt: 22,
    cops: ['heavy', 'cruiser', 'interceptor'], maxCops: 4, blocks: 1.0, spikes: 0.8, heli: false, density: 1.05, rifts: 2 },
  { id: 'last', name: 'The Last Fence', sub: 'Every unit on the coast', len: 6000, curve: 0.9, hill: 0.6, alt: 14,
    cops: ['interceptor', 'cruiser', 'heavy', 'cruiser'], maxCops: 4, blocks: 1.3, spikes: 1.0, heli: true, density: 1.1, rifts: 1 },
];
export const LOOP_LEN = CHAPTERS.reduce((a, c) => a + c.len, 0);
const STARTS = []; { let a = 0; for (const c of CHAPTERS) { STARTS.push(a); a += c.len; } }

export const chapterStart = n => Math.floor(n / CHAPTERS.length) * LOOP_LEN + STARTS[((n % 5) + 5) % 5];
export function chapterAt(s) {
  if (s < 0) return 0;
  const loop = Math.floor(s / LOOP_LEN), r = s - loop * LOOP_LEN;
  let i = 4; while (i > 0 && r < STARTS[i]) i--;
  return loop * 5 + i;
}
export const chapterInfo = n => CHAPTERS[((n % 5) + 5) % 5];
export const HALF_ROAD = T.laneWidthM * T.lanes / 2;
export const EDGE = HALF_ROAD + T.shoulderM;
export const laneX = i => (i - (T.lanes - 1) / 2) * T.laneWidthM;
export const laneOf = x => Math.max(0, Math.min(T.lanes - 1, Math.floor(x / T.laneWidthM + T.lanes / 2)));

const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

// Blend chapter parameters across boundaries.
export function blendAt(s, span = 500) {
  const n = chapterAt(s), a = chapterStart(n), b = a + chapterInfo(n).len;
  if (s - a < span && n > 0) return { a: (n - 1) % 5, b: n % 5, t: 0.5 + 0.5 * smooth((s - a) / span) };
  if (b - s < span) return { a: n % 5, b: (n + 1) % 5, t: 0.5 * smooth(1 - (b - s) / span) };
  return { a: n % 5, b: n % 5, t: 0 };
}
const param = (s, k) => { const m = blendAt(s, 700); return CHAPTERS[m.a][k] + (CHAPTERS[m.b][k] - CHAPTERS[m.a][k]) * m.t; };

// Bridges in Big Sur: the land falls away under an arch.
export function bridgeAt(s) {
  const n = chapterAt(s);
  if (n % 5 !== 2) return 0;
  const r = s - chapterStart(n);
  let v = 0;
  for (const c of [1500, 3700]) v = Math.max(v, smooth(1 - (Math.abs(r - c) - 110) / 70));
  return v;
}
export const BRIDGES = [1500, 3700];

// The centre line is fixed for everyone, so live drivers share one coast.
// Straighten near the final fence and over bridges.
function calm(s) {
  const n = chapterAt(s), r = s - chapterStart(n), c = chapterInfo(n);
  let k = 1;
  if (n % 5 === 4) k = Math.min(k, smooth((c.len - 250 - r) / 500) * 0.8 + 0.2);
  if (n % 5 === 0) k = Math.min(k, 0.3 + 0.7 * smooth(r / 500));
  return k;
}
function rawX(s) {
  const c = param(s, 'curve') * calm(s);
  return c * (70 * Math.sin(s / 410 + 1.3) + 38 * Math.sin(s / 233 + 0.4) + 12 * Math.sin(s / 131 + 2.1)) + 120 * Math.sin(s / 1700);
}
function rawY(s) {
  const h = param(s, 'hill');
  return param(s, 'alt') + h * (5 * Math.sin(s / 290 + 0.7) + 2.2 * Math.sin(s / 157 + 1.9));
}

// Cached samples every 4 m.
const STEP = 4;
const cache = new Map();
function sample(i) {
  let v = cache.get(i);
  if (!v) {
    if (cache.size > 20000) cache.clear();
    const s = i * STEP;
    v = [rawX(s), rawY(s)];
    cache.set(i, v);
  }
  return v;
}
export function centre(s, out = [0, 0]) {
  const f = s / STEP, i = Math.floor(f), t = f - i, a = sample(i), b = sample(i + 1);
  out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t;
  return out;
}
const _a = [0, 0], _b = [0, 0];
export function slopeX(s) { return (centre(s + 6, _a)[0] - centre(s - 6, _b)[0]) / 12; }
export function slopeY(s) { return (centre(s + 6, _a)[1] - centre(s - 6, _b)[1]) / 12; }
export function curvature(s) { return (slopeX(s + 20) - slopeX(s - 20)) / 40; }

// ---------------------------------------------------------------- traffic
// Every civilian drives at the same speed, so the gaps laid out between rows
// never close. Row k sits at base = k * ROW in "traffic space".
export const ROW = 70;
export const CIV = [
  { id: 'sedan', hw: 0.95, hl: 2.3, h: 1.45 },
  { id: 'wagon', hw: 0.98, hl: 2.5, h: 1.55 },
  { id: 'van', hw: 1.05, hl: 2.6, h: 2.1 },
  { id: 'pickup', hw: 1.02, hl: 2.6, h: 1.85 },
  { id: 'truck', hw: 1.25, hl: 5.5, h: 3.9 },
  { id: 'camper', hw: 1.2, hl: 3.8, h: 3.2 },
];

// The guaranteed open lane wanders by at most one lane per row.
function openLane(seed, k) {
  const seg = Math.floor(k / 6), f = k - seg * 6;
  const a = hash(seed, seg, 11) % 4, b = hash(seed, seg + 1, 11) % 4;
  const d = b - a, steps = Math.min(Math.abs(d), Math.max(0, f - 2));
  return a + Math.sign(d) * steps;
}

const rowCache = new Map();
export function trafficRow(seed, k, density = 1) {
  const key = `${seed}:${k}:${density}`;
  let row = rowCache.get(key);
  if (row) return row;
  if (rowCache.size > 4000) rowCache.clear();
  const r = rng(hash(seed, k, 5));
  row = { k, cars: [], wisps: [], open: openLane(seed, k) };
  const phrase = Math.floor(k / 8), inPhrase = k - phrase * 8;
  const rest = inPhrase === 7 || (hashf(seed, phrase, 3) < 0.15 && inPhrase > 4);
  const busy = r() < 0.72 * density;
  if (!rest && busy) {
    const prevOpen = openLane(seed, k - 1);
    const want = 1 + (r() < 0.55 * density ? 1 : 0) + (r() < 0.22 * density ? 1 : 0);
    const lanes = [0, 1, 2, 3].filter(l => l !== row.open && l !== prevOpen);
    for (let i = lanes.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [lanes[i], lanes[j]] = [lanes[j], lanes[i]]; }
    for (let i = 0; i < Math.min(want, lanes.length); i++) {
      const q = r();
      const kind = q < 0.34 ? 0 : q < 0.52 ? 1 : q < 0.68 ? 2 : q < 0.84 ? 3 : q < 0.93 ? 4 : 5;
      row.cars.push({ id: k * 4 + i, kind, lane: lanes[i], x: laneX(lanes[i]) + (r() - 0.5) * 0.5, base: k * ROW + (r() - 0.5) * 16, tint: Math.floor(r() * 6) });
    }
  }
  // Wisps trace the open line, or tempt you alongside a car.
  if (hashf(seed, Math.floor(k / 3), 21) < 0.28) {
    let x = laneX(row.open);
    const c = row.cars[0];
    if (c && Math.abs(c.lane - row.open) === 1 && hashf(seed, k, 22) < 0.6) x = (laneX(row.open) + c.x) / 2 + (laneX(row.open) - c.x) * 0.12;
    for (let i = 0; i < 4; i++) row.wisps.push({ id: k * 8 + i, x, base: k * ROW - 24 + i * 12 });
  }
  rowCache.set(key, row);
  return row;
}
export const trafficShift = t => t * T.trafficMps;
