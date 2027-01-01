// Arena themes, their floor extras and a few layout schemes.
import { T } from './tuning.js';

export const W = T.cols, H = T.rows, N = W * H;
export const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0]; // up, right, down, left
export const idx = (x, y) => y * W + x;
export const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

export const EMPTY = 0, SOLID = 1, BRICK = 2, BURNING = 3, WALL = 4;
export const NONE = 0, ARROW = 1, BELT = 2, WARP = 3, TRAMP = 4;

export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = n => Math.floor(next() * n);
  next.pick = list => list[Math.floor(next() * list.length)];
  next.shuffle = list => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = next.int(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  return next;
}

// Order matters: the first seats are the most spread out.
export const SPAWNS = [[0, 0], [14, 10], [14, 0], [0, 10], [6, 4], [8, 6], [8, 0], [6, 10], [0, 6], [14, 4]];

const loop = (x0, y0, x1, y1, cw = true) => {
  const out = [];
  const f = d => (cw ? d : (d + 2) % 4);
  for (let x = x0; x <= x1; x++) {
    out.push([x, y0, BELT, cw ? (x === x1 ? 2 : 1) : (x === x0 ? 2 : 3)]);
    out.push([x, y1, BELT, cw ? (x === x0 ? 0 : 3) : (x === x1 ? 0 : 1)]);
  }
  for (let y = y0 + 1; y < y1; y++) {
    out.push([x1, y, BELT, f(2)]);
    out.push([x0, y, BELT, f(0)]);
  }
  return out;
};
const line = (x, y, d, n) => Array.from({ length: n }, (_, i) => [x + DX[d] * i, y + DY[d] * i, BELT, d]);
const arrows = list => list.map(([x, y, d]) => [x, y, ARROW, d]);
const tramps = list => list.map(([x, y]) => [x, y, TRAMP, 0]);
const warps = pairs => pairs.flatMap(([a, b], i) => [[a[0], a[1], WARP, i], [b[0], b[1], WARP, i]]);

export const ARENAS = [
  { id: 'meadow', name: 'Clover Commons', blurb: 'The classic. Grass, bricks and bad intentions.', extras: [] },
  {
    id: 'temple', name: 'Sunken Temple', blurb: 'Arrows steer kicked bombs. Everyone starts with a boot.',
    born: { kick: 1 },
    extras: arrows([[2, 2, 1], [12, 2, 2], [12, 8, 3], [2, 8, 0], [4, 6, 0], [4, 4, 1], [10, 4, 2], [10, 6, 3], [7, 2, 2], [7, 8, 0]]),
  },
  {
    id: 'foundry', name: 'Rustbelt Works', blurb: 'Conveyor belts carry bombers and bombs.',
    extras: [...loop(4, 2, 10, 8, true), ...line(2, 2, 2, 7), ...line(12, 8, 0, 7)],
  },
  {
    id: 'mine', name: 'Crystal Deep', blurb: 'Paired warp holes link distant corners.',
    extras: warps([[[2, 2], [12, 8]], [[12, 2], [2, 8]], [[7, 2], [7, 8]]]),
  },
  {
    id: 'jungle', name: 'Canopy Bounce', blurb: 'Trampolines fling you somewhere nearby.',
    extras: tramps([[3, 2], [11, 2], [3, 8], [11, 8], [7, 4], [7, 6], [4, 5], [10, 5]]),
  },
  { id: 'rink', name: 'Frostbite Rink', blurb: 'Slippery ice. Stopping takes a moment.', ice: true, extras: [] },
  { id: 'manor', name: 'Gloom Manor', blurb: 'Broken blocks grow back in the dark.', regrow: true, extras: [] },
  {
    id: 'reactor', name: 'Meltdown Core', blurb: 'Everything at once. Good luck.',
    born: { kick: 1, bombs: 2 },
    extras: [
      ...line(4, 2, 1, 7), ...line(10, 8, 3, 7),
      ...arrows([[2, 2, 2], [2, 8, 1], [12, 8, 0], [12, 2, 3]]),
      ...warps([[[4, 4], [10, 6]], [[10, 4], [4, 6]]]),
      ...tramps([[7, 4], [7, 6]]),
    ],
  },
];

// Layouts: '#' solid, ':' brick candidate, '.' open.
const grid = fn => {
  const rows = [];
  for (let y = 0; y < H; y++) {
    let r = '';
    for (let x = 0; x < W; x++) r += fn(x, y);
    rows.push(r);
  }
  return rows;
};
const classic = (x, y) => (x % 2 && y % 2 ? '#' : ':');

export const SCHEMES = [
  { id: 'classic', name: 'Classic', density: 0.78, map: grid(classic) },
  {
    id: 'ring', name: 'Open Ring', density: 0.85,
    map: grid((x, y) => (classic(x, y) === '#' ? '#' : (x === 4 || x === 10) && y >= 2 && y <= 8 || (y === 2 || y === 8) && x >= 4 && x <= 10 ? '.' : ':')),
  },
  {
    id: 'brawl', name: 'Bomb Brawl', density: 0.6, map: grid(classic),
    born: { bombs: 4, flame: 4, kick: 1, skates: 1 },
  },
  {
    id: 'mayhem', name: 'Total Mayhem', density: 0.7, map: grid(classic),
    born: { bombs: 5, flame: 4, kick: 1, punch: 1, glove: 1, skates: 2 },
  },
  {
    id: 'crossfire', name: 'Crossfire', density: 0.8,
    map: grid((x, y) => (x === 7 || y === 5 ? '.' : classic(x, y))),
    born: { bombs: 2, line: 1 },
  },
  {
    id: 'forts', name: 'Four Forts', density: 0.8,
    map: grid((x, y) => {
      const fx = Math.min(x, W - 1 - x), fy = Math.min(y, H - 1 - y);
      if ((fx === 3 && fy <= 3 && fy !== 2) || (fy === 3 && fx <= 3 && fx !== 2)) return '#';
      if (fx < 3 && fy < 3) return fx === 1 && fy === 1 ? '#' : ':';
      return classic(x, y);
    }),
  },
];

// Closing-wall order: clockwise spiral inward from the top-left.
export const SPIRAL = (() => {
  const out = [];
  let x0 = 0, y0 = 0, x1 = W - 1, y1 = H - 1;
  while (x0 <= x1 && y0 <= y1) {
    for (let x = x0; x <= x1; x++) out.push(idx(x, y0));
    for (let y = y0 + 1; y <= y1; y++) out.push(idx(x1, y));
    if (y1 > y0) for (let x = x1 - 1; x >= x0; x--) out.push(idx(x, y1));
    if (x1 > x0) for (let y = y1 - 1; y > y0; y--) out.push(idx(x0, y));
    x0++; y0++; x1--; y1--;
  }
  return out;
})();
export const SPIRAL_AT = (() => {
  const at = new Int16Array(N);
  SPIRAL.forEach((c, i) => { at[c] = i; });
  return at;
})();
export function wallLimit(depth) {
  if (depth <= 0) return 0;
  if (depth >= 3) return N;
  const r = depth * 2;
  return N - (W - 2 * r) * (H - 2 * r);
}
