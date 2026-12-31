// Pure deterministic rules, imported unchanged by the hub, preview and solo game.
import { T, clamp } from './tuning.js';

export const LANTERN = 6;
const { columns: cols, rows, diameterPx: d, muzzleXpx: x0, muzzleYpx: y0 } = T;
const left = (T.widthPx - (cols - 1) * d) / 2,
  right = T.widthPx - left,
  top = T.ceilingPx + d / 2;
export const cells = Array.from({ length: cols * rows }, (_, i) => {
  const r = Math.floor(i / cols),
    c = i % cols,
    odd = r & 1;
  return { i, r, x: left + (c + odd / 2) * d, y: top + r * d * Math.sqrt(0.75), valid: c < cols - odd };
});
export const slots = cells.filter(p => p.valid);
for (const a of slots) {
  a.near = slots.filter(b => b !== a && Math.hypot(a.x - b.x, a.y - b.y) < d + 0.01).map(b => b.i);
}
const anchors = slots.slice(0, cols).map(p => p.i);

// Hanging garlands: wide shoulders, colour bridges and detachable pendants.
// The first one teaches a direct blossom shot and a bank into either wing.
const garlands = [
  ['2233445522', '233445512', '1142253311', '145662351', '5531142255', '532114225', ' 22 11 33 ', ' 3     4 '],
  ['1122334422', '142513342', ' 444 5551 ', ' 26   63 ', ' 22   33  ', '1322 3344', '1155332244', ' 55   21 '],
  ['3445112443', '344512243', ' 33566211 ', ' 2334441 ', '  25  41  ', ' 225 411 ', ' 53351224 ', ' 55 5 44 '],
  ['2253311455', '245313145', ' 44166533 ', ' 112 253 ', '3352  5441', '352   411', ' 22    44 ', ' 1     3 '],
  ['5113344225', '551324255', ' 11244433 ', ' 621 136 ', ' 225  335 ', '4435  2511', ' 42255331 ', '  4   2  '],
];
function random(g, n) {
  g.seed = (Math.imul(g.seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((g.seed / 4294967296) * n);
}
function deal(g) {
  const pattern = garlands[(g.stage - 1) % garlands.length];
  const colours = [1, 2, 3, 4, 5];
  if (g.stage > 1)
    for (let i = colours.length - 1; i; i--) {
      const j = random(g, i + 1);
      [colours[i], colours[j]] = [colours[j], colours[i]];
    }
  colours.push(LANTERN);
  const flip = g.stage > garlands.length && random(g, 2);
  g.board = cells.map(({ i, r, valid }) => {
    const c = i % cols,
      k = flip ? cols - 1 - (r & 1) - c : c;
    return (valid && colours[Number(pattern[r]?.[k]) - 1]) || 0;
  });
  g.current = g.stage === 1 ? 1 : draw(g);
  g.next = g.stage === 1 ? 2 : draw(g, g.current);
}
export function start() {
  const g = { stage: 1, score: 0, lives: T.maxLives, combo: 0, shots: 0, seed: 528 };
  deal(g);
  return g;
}
// Draw only remaining pigments. Favour exposed pairs over buried singletons.
function draw(g, other) {
  const bag = new Set(),
    pairs = new Set();
  for (const p of slots) {
    const k = g.board[p.i];
    if (!k || k === LANTERN) continue;
    bag.add(k);
    if (p.near.some(i => !g.board[i] && cells[i].y >= p.y) && p.near.some(i => g.board[i] === k)) pairs.add(k);
  }
  if (bag.size > 1) {
    bag.delete(other);
    pairs.delete(other);
  }
  const list = [...(pairs.size && random(g, 4) ? pairs : bag)];
  return list.length ? list[random(g, list.length)] : 1;
}

// Sweep analytically between cushions. Use the exact same polyline for dots,
// the flying orb and judgement; no frame-dependent tunnelling or pixel reads.
export function trace(board, angle) {
  const a = clamp(angle, -T.angleLimitMrad, T.angleLimitMrad) / 1000;
  let dx = Math.sin(a),
    dy = -Math.cos(a),
    x = x0,
    y = y0,
    length = 0,
    target;
  const path = [{ x, y, at: 0 }];
  for (;;) {
    const wall = dx ? ((dx > 0 ? right : left) - x) / dx : Infinity;
    const ceiling = (top - y) / dy;
    let travel = Math.min(wall, ceiling),
      hit;
    for (const p of slots) {
      if (!board[p.i]) continue;
      const u = p.x - x,
        v = p.y - y,
        across = u * dy - v * dx;
      const h2 = (d * T.contactRatio) ** 2 - across * across;
      if (h2 < 0) continue;
      const t = u * dx + v * dy - Math.sqrt(h2);
      if (t >= 0 && t < travel) {
        travel = t;
        hit = p;
      }
    }
    x += dx * travel;
    y += dy * travel;
    length += travel;
    path.push({ x, y, at: length });
    if (!hit && wall < ceiling) {
      dx = -dx;
      continue;
    }
    let best = Infinity;
    for (const i of hit ? hit.near : anchors) {
      if (board[i]) continue;
      const p = cells[i],
        dist = Math.hypot(x - p.x, y - p.y);
      // Prefer the approach side when two pockets are nearly tied.
      const cost = dist + (((p.x - x) * dx + (p.y - y) * dy) * T.snapBiasPx) / d;
      if (cost < best) {
        best = cost;
        target = p;
      }
    }
    break;
  }
  return { path, target, length, duration: length / T.shotPxPerSec };
}
export function along(ray, dist) {
  const { path } = ray;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    if (dist > b.at) continue;
    const t = (dist - a.at) / (b.at - a.at || 1);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }
  return path.at(-1);
}
function flood(seeds, accepts) {
  const seen = new Set(seeds.filter(accepts));
  for (const i of seen) for (const j of cells[i].near) if (accepts(j)) seen.add(j);
  return seen;
}
export function shoot(before, angle, swap = false) {
  if (!before.lives) return null;
  const g = { ...before, board: before.board.slice(), shots: before.shots + 1 };
  const { board } = g,
    colour = swap ? g.next : g.current,
    reserve = swap ? g.current : g.next;
  const ray = trace(board, angle),
    { target } = ray;
  const popped = [],
    dropped = [];
  if (target) {
    board[target.i] = colour;
    const match = flood([target.i], i => board[i] === colour);
    if (match.size < 3) match.clear();
    // Touching a lantern directly, or popping its neighbour, lights the ring.
    const lamps = new Set();
    for (const i of [target.i, ...match]) for (const j of cells[i].near) if (board[j] === LANTERN) lamps.add(j);
    for (const i of lamps) {
      match.add(i);
      for (const j of cells[i].near) {
        if (board[j] === LANTERN) lamps.add(j);
        if (board[j]) match.add(j);
      }
    }
    for (const i of match) {
      popped.push(i);
      board[i] = 0;
    }
    if (popped.length) {
      const attached = flood(anchors, i => board[i]);
      for (const { i } of slots)
        if (board[i] && !attached.has(i)) {
          dropped.push(i);
          board[i] = 0;
        }
    }
  }
  const cleared = !board.some(Boolean),
    bank = ray.path.length > 2 && !!popped.length;
  if (!target || (board[target.i] && target.r === rows - 1)) g.lives = 0;
  else if (!popped.length) {
    g.combo = 0;
    g.lives--;
  } else {
    g.combo++;
    if (g.combo % T.healStreak === 0) g.lives = Math.min(g.lives + 1, T.maxLives);
    g.score +=
      popped.length * (T.matchPoints + Math.min(10, g.combo - 1) * T.streakPoints) +
      dropped.length * T.dropPoints +
      (bank ? T.bankPoints : 0);
  }
  if (cleared) {
    g.score += T.clearPoints;
    g.stage++;
    g.lives = Math.min(T.maxLives, g.lives + T.stageHeal);
    deal(g);
  } else {
    g.current = board.includes(reserve) ? reserve : draw(g);
    g.next = draw(g, g.current);
  }
  return { g, ray, popped, dropped, colour, bank, cleared, points: g.score - before.score };
}
