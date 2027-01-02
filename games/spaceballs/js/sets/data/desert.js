import { fbm, noise, smooth, clamp } from '../../core/util.js';
import { E, S, N, box, cyl, many, shot, toward } from './util.js';

// The moon of Vega: rolling dunes with flat clearings for the camp, the landing site and the temple door.
export const DUNES = { camp: [0, 0], landing: [-40, -30], temple: [45, 40], field: [0, 90], lure: [53, 24] };
const RAD = { camp: 14, landing: 14, temple: 14, field: 40, lure: 9 };
// The route the travellers walk. Dunes along it stay gentle.
export const TRAIL = [[-40, -26], [-25, -15], [0, 0], [15, 15], [30, 28], [45, 40]];
// The patrol route across the western dunes.
export const ROUTE = [[-20, 70], [10, 100], [30, 130], [-10, 140], [-60, 110], [-80, 50], [-70, -20]];

export const trailDist = (x, z) => Math.min(lineDist(TRAIL, x, z), lineDist(ROUTE, x, z) - 6);
function lineDist(L, x, z) {
  let best = 1e9;
  for (let i = 0; i < L.length - 1; i++) {
    const [ax, az] = L[i], [bx, bz] = L[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
const KEYS = Object.keys(DUNES);
export function clearing(x, z) {
  let flat = 1;
  for (const k of KEYS) { const [cx, cz] = DUNES[k]; flat = Math.min(flat, smooth(clamp((Math.hypot(x - cx, z - cz) - RAD[k]) / 24, 0, 1))); }
  return flat;
}
// One train of dunes: a long windward slope and a short slip face.
function crest(u) { const f = u - Math.floor(u); return f < 0.72 ? smooth(f / 0.72) : 1 - smooth((f - 0.72) / 0.28) * 0.999; }
// The same train with a sharp brink, for dunes nobody walks.
function brink(u) {
  const f = u - Math.floor(u), w = f < 0.72 ? f / 0.72 : 1 + (f - 0.72) / 0.28, t = f < 0.72 ? 0 : (f - 0.72) / 0.28;
  const h = f < 0.72 ? w * w * (1.6 - 0.6 * w) : (1 - t) * (1 - t * 0.6);
  // a little rounding keeps the crest from breaking into teeth on the mesh
  const e = Math.abs(f - 0.72) / 0.035; return e < 1 ? h - 0.03 * (1 - e) * (1 - e) : h;
}

export function dune(x, z) {
  const flat = clearing(x, z);
  const far = smooth(clamp((Math.hypot(x, z - 20) - 130) / 200, 0, 1));
  let h = 0;
  if (flat > 0) {
    const w = fbm(x * 0.012, z * 0.012, 7, 3), amp = 0.45 + fbm(x * 0.02, z * 0.02, 11, 2) * 1.1;
    const ua = (x * 0.8 - z * 0.6) / 58 + w * 2.2, b = crest((x * 0.3 + z * 0.95) / 70 + w * 2.5 + 0.3);
    const td = trailDist(x, z), trail = smooth(clamp((td - 4) / 26, 0, 1)), sharp = smooth(clamp((td - 12) / 20, 0, 1)) * smooth(clamp((flat - 0.5) * 2, 0, 1)) * (1 - smooth(clamp((Math.max(Math.abs(x), Math.abs(z - 30)) - 110) / 60, 0, 1)));
    let a = crest(ua); if (sharp > 0) a += (brink(ua) * 1.15 - a) * sharp;
    const roll = (fbm(x * 0.018, z * 0.03, 7, 3) - 0.4) * 9;
    h = flat * (roll * 0.5 + (a * 5.5 + b * 1.8) * amp * (0.35 + 0.65 * trail) - 0.8 * trail);
  }
  // the skid furrow behind the landing site
  if (x < -44 && x > -110 && Math.abs(z + 30) < 6) { const k = smooth(clamp((x + 110) / 30, 0, 1)) * smooth(clamp((-44 - x) / 8, 0, 1)), d = Math.abs(z + 30); h += k * (-0.35 * (1 - smooth(clamp(d / 2.5, 0, 1))) + 0.3 * Math.exp(-((d - 3.2) ** 2) * 1.5)); }
  if (far <= 0) return h;
  // ships come in low from the west
  const lane = x < 0 ? 0.15 + 0.85 * smooth((Math.abs(z + 30) - 90) / 150) : 1;
  const w2 = noise(x * 0.005, z * 0.005, 5) * 2;
  const u3 = (x * 0.7 + z * 0.7) / 280 + w2, soft = smooth(clamp((Math.hypot(x, z - 20) - 350) / 500, 0, 1));
  return h + far * lane * (fbm(x * 0.004, z * 0.004, 3, 3) * 30 + (brink(u3) * (1 - soft) + crest(u3) * soft) * 26 + crest((x * 0.95 - z * 0.3) / 190 + w2 * 1.5) * 8);
}

const [lx, lz] = DUNES.landing, [tx, tz] = DUNES.temple, [fx, fz] = DUNES.field;
const on = (x, z, yaw) => [x, +dune(x, z).toFixed(3), z, yaw];
const up = (x, y, z) => [x, +(dune(x, z) + y).toFixed(2), z];

// Rock outcrops, kept off the trail and out of the clearings: [x, z, radius]
export const ROCKS = [[-108, 20, 6], [-30, 48, 4], [40, -50, 6], [88, -10, 7], [90, 80, 7], [-108, 100, 8], [-20, -75, 5]];

export const desert = {
  look: { base: 'desert', el: 0.62, az: -2.3 }, amb: 'desert',
  bounds: [-110, -90, 110, 150], terrain: dune, cam: { dist: 5 }, place: { ground: 0xc0a088, age: 0.8 },
  walls: [box(tx, tz + 7, 10, 9, 4), ...ROCKS.map(([x, z, r]) => cyl(x, z, r * 0.7, 20, { y0: -50, y1: 60 }))],
  marks: {
    camp: [0, 0, 0, N], fire: [0, 0, 0, N], sit1: [0.55, 0, 2.2, S], sit2: [-0.55, 0, 2.2, S], sit3: [-4, 0, -1.5, 1.2], sit4: [4, 0, -1, -1.3],
    landing: [lx, 0, lz, E], shipDoor: [lx, 0, lz + 3.5, N], trek1: on(-25, -15, 0.9), trek2: on(15, 15, 0.8), trek3: on(30, 28, 0.8),
    temple: [tx, 0, tz, S], templeOut: [tx, 0, tz - 6, N], lure: [tx + 8, 0, tz - 16, -2.6], field: [fx, 0, fz, N], cruiser: [fx - 20, 0, fz - 20, 0.6],
    ...many('row', 4, i => [fx - 18 + i * 12, 0, fz + 5, S]),
    // additions
    hatchDoor: [tx, 0, tz + 1.6, S], hatchIn: [tx, 0, tz + 4, S], campEdge: [8, 0, -8, toward(8, -8, 0, 0)], ridge: on(-30, 20, 2.2), overlook: on(55, -20, -1.9),
    shipTail: [lx - 8, 0, lz + 2, E], fieldEdge: [fx + 30, 0, fz - 25, -0.8],
  },
  props: {
    fire: { at: [0, 0, 0], size: [1, 0.5, 1], visible: false, st: { on: 1 } },
    hatch: { at: [tx, 0, tz + 2.5], size: [3, 2.4, 1], st: { open: 0, found: 0 } },
    // additions: skid shows the furrow dressing at the landing site; wind scales the blowing sand
    fx: { at: [0, 0, 0], size: [1, 1, 1], st: { wind: 1, wreck: 1 } },
  },
  shots: {
    est: shot(up(20, 8, -30), [0, 1, 0], 50), camp: shot([4, 1.6, -4], [0, 0.8, 0.5], 45), sky: shot([0, 1.2, 0], [10, 30, 40], 55),
    landing: shot([lx + 14, 3, lz + 14], [lx, 1.5, lz], 50), skid: shot([lx + 12, 1.2, lz - 6], [lx - 20, 1, lz], 50),
    hatch: shot([tx + 3, 1.8, tz - 5], [tx, 1.1, tz + 2.5], 45), temple: shot([tx - 9, 4, tz - 12], [tx, 1, tz + 2], 50),
    lure: shot([tx + 2, 1.7, tz - 4], [tx + 8, 1.3, tz - 16], 45), field: shot([fx + 25, 12, fz - 35], [fx, 0, fz], 55),
    rows: shot([fx, 2.5, fz - 18], [fx, 2, fz + 5], 55), dunes: shot(up(-60, 14, 60), up(20, 0, 0), 50), trek: shot(up(5, 2, 22), up(25, 1.5, 22), 45),
    horizon: shot(up(-10, 3, -50), [-200, 20, -300], 45),
  },
  variants: {
    night: { look: { base: 'night', el: 0.45, neb: 0, stars: 1.1, horGlow: [0.006, 0.02, 0.06], horGlowFall: 8, haze: 0.001 }, amb: 'night' },
    harsh: { look: 'desertHarsh' }, dusk: { look: 'dusk' }, golden: { look: 'golden' },
  },
};
