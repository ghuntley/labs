import { rules } from './tuning.js';

export const cells = Array.from({ length: 81 }, (_, i) => i);
export const row = i => Math.floor(i / 9);
export const col = i => i % 9;
export const box = i => Math.floor(row(i) / 3) * 3 + Math.floor(col(i) / 3);
export const peers = cells.map(i => cells.filter(j => row(i) === row(j) || col(i) === col(j) || box(i) === box(j)));
export const groups = cells.map(i => [row, col, box].map(unit => cells.filter(j => unit(j) === unit(i))));
export const patch = cells.map(i => cells.filter(j => Math.abs(row(i) - row(j)) <= 1 && Math.abs(col(i) - col(j)) <= 1));
export const coord = i => 'ABCDEFGHI'[col(i)] + (row(i) + 1);

function random(seed) {
  return n => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * n);
  };
}
function shuffle(list, roll) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = roll(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function single(grid, i) {
  let mask = 0x3fe;
  for (const j of peers[i]) mask &= ~(1 << grid[j]);
  return mask & (mask - 1) ? 0 : 31 - Math.clz32(mask);
}

// We only accept puzzles solvable by forced singles. This is both a difficulty
// bound and a constructive proof of uniqueness: no guesses or search budget.
export function solve(grid) {
  if (grid.length !== 81 || !grid.every(n => Number.isInteger(n) && n >= 0 && n <= 9)) return null;
  const out = grid.slice();
  if (out.some((n, i) => n && peers[i].some(j => j !== i && out[j] === n))) return null;
  while (out.includes(0)) {
    let moved = false;
    for (const i of cells) if (!out[i]) {
      const n = single(out, i);
      if (n < 0) return null;
      if (n) { out[i] = n; moved = true; }
    }
    if (!moved) return null;
  }
  return out;
}

// Shuffle entire bands/stacks, then their interiors and the digits. Every
// racer gets a different orientation of the same logical problem.
export function transform({ clues, solution }, seed) {
  const roll = random(seed);
  const triple = () => shuffle([0, 1, 2], roll);
  const axis = () => triple().flatMap(g => triple().map(i => 3 * g + i));
  const rows = axis(), cols = axis(), transpose = roll(2);
  const digits = [0, ...shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], roll)];
  const map = cells.map(i => rows[transpose ? col(i) : row(i)] * 9 + cols[transpose ? row(i) : col(i)]);
  return { clues: map.map(i => digits[clues[i]]), solution: map.map(i => digits[solution[i]]) };
}

export function puzzle(seed) {
  const roll = random(seed);
  const base = cells.map(i => (row(i) * 3 + Math.floor(row(i) / 3) + col(i)) % 9 + 1);
  const { solution } = transform({ clues: base, solution: base }, roll(2 ** 32));
  const clues = solution.slice();
  let gaps = 0;
  for (const i of shuffle(cells.slice(), roll)) {
    clues[i] = 0;
    if (!solve(clues)) clues[i] = solution[i];
    else if (++gaps === rules.gaps) return { clues, solution };
  }
  // Bounded fallback for a particularly unfortunate removal order. Removing
  // all occurrences of each symbol from a different set of cells also needs
  // a proof, so use a fixed, verified mask on the canonical Latin square.
  const mask = cells.map(i => (i % 2 ? 0 : base[i]));
  return transform({ clues: mask, solution: base }, seed);
}
