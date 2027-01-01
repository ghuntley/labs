import { T } from './tuning.js';

export const TILE = {
  empty: 0,
  pillar: 1,
  brick: 2,
  wall: 3,
  conveyN: 4,
  conveyE: 5,
  conveyS: 6,
  conveyW: 7,
  trampoline: 8,
  warp: 9,
  arrowN: 10,
  arrowE: 11,
  arrowS: 12,
  arrowW: 13,
};

export const POWER = {
  bomb: 1,
  flame: 2,
  gold: 3,
  skate: 4,
  kick: 5,
  punch: 6,
  glove: 7,
  line: 8,
  jelly: 9,
  remote: 10,
  random: 11,
  disease: 12,
};

export const DISEASE = {
  none: 0,
  short: 1,
  long: 2,
  reverse: 3,
  diarrhea: 4,
  slow: 5,
  haste: 6,
  nobomb: 7,
};

export const ARENAS = [
  { id: 'garden', name: 'Blast Garden', theme: 'garden', brickChance: 0.72 },
  { id: 'factory', name: 'Conveyor Yard', theme: 'factory', brickChance: 0.62 },
  { id: 'bounce', name: 'Trampoline Park', theme: 'bounce', brickChance: 0.6 },
  { id: 'warp', name: 'Warp Foundry', theme: 'warp', brickChance: 0.64 },
  { id: 'arrows', name: 'Arrow Stadium', theme: 'arrows', brickChance: 0.58 },
  { id: 'chaos', name: 'Atomic Chaos', theme: 'chaos', brickChance: 0.66 },
];

export const SPAWNS = [
  [1, 1], [13, 1], [1, 9], [13, 9], [7, 1], [7, 9], [1, 5], [13, 5], [4, 1], [10, 9],
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function idx(x, y) {
  return y * T.cols + x;
}

export function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < T.cols && y < T.rows;
}

function clearPocket(tiles, sx, sy) {
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = sx + dx, y = sy + dy;
    if (inBounds(x, y) && tiles[idx(x, y)] === TILE.brick) tiles[idx(x, y)] = TILE.empty;
  }
}

function paintSpecials(tiles, arena, rng) {
  const put = (x, y, tile) => {
    if (tiles[idx(x, y)] === TILE.empty || tiles[idx(x, y)] === TILE.brick) tiles[idx(x, y)] = tile;
  };
  if (arena.theme === 'factory' || arena.theme === 'chaos') {
    for (let x = 3; x <= 11; x++) put(x, 5, x < 7 ? TILE.conveyE : TILE.conveyW);
    put(7, 3, TILE.conveyS);
    put(7, 7, TILE.conveyN);
  }
  if (arena.theme === 'bounce' || arena.theme === 'chaos') {
    put(3, 3, TILE.trampoline);
    put(11, 3, TILE.trampoline);
    put(3, 7, TILE.trampoline);
    put(11, 7, TILE.trampoline);
  }
  if (arena.theme === 'warp' || arena.theme === 'chaos') {
    put(1, 3, TILE.warp);
    put(13, 7, TILE.warp);
    put(13, 3, TILE.warp);
    put(1, 7, TILE.warp);
  }
  if (arena.theme === 'arrows' || arena.theme === 'chaos') {
    put(5, 1, TILE.arrowE);
    put(9, 1, TILE.arrowW);
    put(5, 9, TILE.arrowE);
    put(9, 9, TILE.arrowW);
    put(3, 5, TILE.arrowS);
    put(11, 5, TILE.arrowN);
  }
  if (arena.theme === 'garden') {
    put(7, 5, TILE.empty);
  }
  void rng;
}

export function buildArena(arenaId, seed, playerCount) {
  const arena = ARENAS.find(a => a.id === arenaId) ?? ARENAS[0];
  const rng = mulberry32(seed);
  const tiles = new Uint8Array(T.cols * T.rows);
  for (let y = 0; y < T.rows; y++) {
    for (let x = 0; x < T.cols; x++) {
      const border = x === 0 || y === 0 || x === T.cols - 1 || y === T.rows - 1;
      const pillar = x % 2 === 0 && y % 2 === 0;
      tiles[idx(x, y)] = border || pillar ? TILE.pillar : TILE.empty;
    }
  }
  for (let y = 1; y < T.rows - 1; y++) {
    for (let x = 1; x < T.cols - 1; x++) {
      if (tiles[idx(x, y)] !== TILE.empty) continue;
      if (rng() < arena.brickChance) tiles[idx(x, y)] = TILE.brick;
    }
  }
  paintSpecials(tiles, arena, rng);
  const spawns = SPAWNS.slice(0, playerCount);
  for (const [x, y] of spawns) clearPocket(tiles, x, y);
  const warps = [];
  for (let y = 0; y < T.rows; y++) {
    for (let x = 0; x < T.cols; x++) {
      if (tiles[idx(x, y)] === TILE.warp) warps.push([x, y]);
    }
  }
  return { arena, tiles, spawns, warps, rng };
}

export function solid(tile) {
  return tile === TILE.pillar || tile === TILE.brick || tile === TILE.wall;
}

export function walkable(tile) {
  return tile !== TILE.pillar && tile !== TILE.brick && tile !== TILE.wall;
}
