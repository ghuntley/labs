import { tuning } from './tuning.js';

// Dungeon generation: rooms joined by L-shaped corridors, billabongs, and
// the cast of the billabong placed by depth.
export const W = 48, H = 34;
export const WALL = 0, FLOOR = 1, WATER = 2, STAIRS = 3;

export const KINDS = {
  dropbear: { ch: "b", name: "drop bear", hp: 6, atk: 3, xp: 4, min: 1 },
  snake:    { ch: "s", name: "brown snake", hp: 4, atk: 2, xp: 3, min: 1 },
  dingo:    { ch: "d", name: "dingo", hp: 8, atk: 3, xp: 5, min: 2 },
  hoopsnake:{ ch: "S", name: "hoop snake", hp: 7, atk: 4, xp: 6, min: 3 },
  yowie:    { ch: "Y", name: "yowie", hp: 20, atk: 6, xp: 14, min: 4 },
  bunyip:   { ch: "B", name: "BUNYIP", hp: 60, atk: 8, xp: 120, min: 8 },
};

const rnd = (n) => Math.floor(Math.random() * n);
const ri = (a, b) => a + rnd(b - a + 1);
const pick = (a) => a[rnd(a.length)];

export const idx = (x, y) => y * W + x;
export const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

// Repeats are for exploration, not auto-combat. Don't even bump a wall
// repeatedly, and give the player the next decision on spotting a critter.
export function canKeepWalking({ level, vis, p, throwAim }, dx, dy) {
  const x = p.x + dx, y = p.y + dy;
  if (throwAim || !inside(x, y) || ![FLOOR, STAIRS].includes(level.m[idx(x, y)])) return false;
  return !level.monsters.some(m => m.hp > 0 && (vis[idx(m.x, m.y)] || (m.x === x && m.y === y)));
}

// The guide and the throw must agree about water, range and the first hit.
export function traceThrow(level, p, dx, dy) {
  const path = [];
  for (let s = 1; s <= tuning.throwRangeTiles; s++) {
    const x = p.x + dx * s, y = p.y + dy * s;
    if (!inside(x, y) || level.m[idx(x, y)] === WALL) break;
    path.push([x, y]);
    const hit = level.monsters.find(m => m.hp > 0 && m.x === x && m.y === y);
    if (hit) return { path, hit };
  }
  return { path, hit: null };
}

function carveRoom(m, r) {
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) m[idx(x, y)] = FLOOR;
}
function carveCorridor(m, a, b) {
  let [x, y] = [a.x, a.y];
  const horizFirst = Math.random() < 0.5;
  const stepX = () => { while (x !== b.x) { x += Math.sign(b.x - x); m[idx(x, y)] = FLOOR; } };
  const stepY = () => { while (y !== b.y) { y += Math.sign(b.y - y); m[idx(x, y)] = FLOOR; } };
  if (horizFirst) { stepX(); stepY(); } else { stepY(); stepX(); }
}

// Flood fill over walkable tiles; returns the set of reached indices.
export function flood(m, sx, sy, passWater = false) {
  const seen = new Set([idx(sx, sy)]), q = [[sx, sy]];
  while (q.length) {
    const [x, y] = q.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inside(nx, ny)) continue;
      const i = idx(nx, ny), t = m[i];
      if (seen.has(i) || t === WALL || (t === WATER && !passWater)) continue;
      seen.add(i); q.push([nx, ny]);
    }
  }
  return seen;
}

export function generate(depth) {
  for (let tries = 0; tries < 50; tries++) {
    const lvl = attempt(depth);
    if (lvl) return lvl;
  }
  throw new Error("could not generate a level");
}

function attempt(depth) {
  const m = new Uint8Array(W * H);
  const rooms = [];
  for (let i = 0; i < 60 && rooms.length < 9; i++) {
    const w = ri(4, 9), h = ri(3, 7), x = ri(1, W - w - 2), y = ri(1, H - h - 2);
    if (rooms.some((r) => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y)) continue;
    const r = { x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) };
    carveRoom(m, r);
    if (rooms.length) carveCorridor(m, rooms[rooms.length - 1], r);
    rooms.push(r);
  }
  if (rooms.length < 5) return null;
  // A loop or two so the level isn't a single chain.
  for (let i = 0; i < 2; i++) carveCorridor(m, pick(rooms), pick(rooms));

  // Billabongs: blobs of water inside rooms, never cutting the level in two.
  for (const r of rooms.slice(1)) {
    if (Math.random() > 0.35) continue;
    const cx = ri(r.x + 1, r.x + r.w - 2), cy = ri(r.y + 1, r.y + r.h - 2);
    const before = m.slice();
    for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 2; x <= cx + 2; x++) {
      if (m[idx(x, y)] === FLOOR && Math.hypot((x - cx) / 2, y - cy) < 1.1) m[idx(x, y)] = WATER;
    }
    const start = rooms[0];
    if (flood(m, start.cx, start.cy).size < flood(before, start.cx, start.cy).size - 0) {
      // Water may pinch a room; keep it only if everything is still reachable.
      const reach = flood(m, start.cx, start.cy);
      let ok = true;
      for (let i = 0; i < m.length; i++) if ((m[i] === FLOOR || m[i] === STAIRS) && !reach.has(i)) ok = false;
      if (!ok) m.set(before);
    }
  }

  const start = rooms[0];
  // Stairs in the room farthest from the start.
  let far = rooms[1], fd = 0;
  for (const r of rooms.slice(1)) {
    const d = Math.abs(r.cx - start.cx) + Math.abs(r.cy - start.cy);
    if (d > fd && m[idx(r.cx, r.cy)] === FLOOR) { fd = d; far = r; }
  }
  m[idx(far.cx, far.cy)] = STAIRS;

  const occupied = new Set([idx(start.cx, start.cy), idx(far.cx, far.cy)]);
  const spot = (roomList) => {
    for (let i = 0; i < 40; i++) {
      const r = pick(roomList);
      const x = ri(r.x, r.x + r.w - 1), y = ri(r.y, r.y + r.h - 1);
      if (m[idx(x, y)] === FLOOR && !occupied.has(idx(x, y))) { occupied.add(idx(x, y)); return { x, y }; }
    }
    return null;
  };

  const monsters = [];
  const pool = Object.entries(KINDS).filter(([k, v]) => depth >= v.min && k !== "bunyip").map(([k]) => k);
  const count = Math.min(16, 5 + depth * 2);
  for (let i = 0; i < count; i++) {
    const p = spot(rooms.slice(1));
    if (!p) break;
    monsters.push(makeMonster(pick(pool), p.x, p.y));
  }
  if (depth === 8) {
    const p = spot([far]);
    if (p) monsters.push(makeMonster("bunyip", p.x, p.y));
  } else if (depth > 8 && depth % 4 === 0) {
    const p = spot(rooms.slice(1));
    if (p) monsters.push(makeMonster("bunyip", p.x, p.y));
  }

  const items = [];
  const add = (kind) => { const p = spot(rooms.slice(1)); if (p) items.push({ kind, ...p }); };
  for (let i = 0, n = ri(2, 4); i < n; i++) add("gold");
  for (let i = 0, n = ri(1, 2); i < n; i++) add("tea");
  if (Math.random() < 0.7) add("rang");
  if (Math.random() < 0.45) add("damper");
  if (Math.random() < 0.35) add("scroll");
  if (depth % 3 === 0) add("armour");
  if (depth % 3 === 2) add("axe");

  return { m, rooms, start: { x: start.cx, y: start.cy }, stairs: { x: far.cx, y: far.cy }, monsters, items, depth };
}

export function makeMonster(kind, x, y) {
  const k = KINDS[kind];
  return { kind, x, y, px: x, py: y, hp: k.hp, max: k.hp, awake: kind !== "dropbear", asleep: kind === "dropbear", turn: 0, flash: -Infinity, stun: 0, windup: 0 };
}
