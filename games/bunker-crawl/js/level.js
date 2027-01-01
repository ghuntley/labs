// Deterministic floor generator. Same seed and floor give the same layout,
// props and enemy roster on every client.
import { rng, hash, clamp } from './util.js';
import { FOE, stratumOf, isBossFloor, floorFoes, floorLevel, SHRINES, LORE, ELITE_MODS, STRATA } from './bestiary.js';

export const TILE = 2;          // metres per cell
export const MAX_FOES = 60;     // networked roster cap
export const MAX_CHESTS = 12;

// Blocking props per stratum: [kind, radius, along-wall?]
const PROPS = {
  garage: { wall: [['crates', 0.8], ['barrels', 0.7], ['locker', 0.6], ['tires', 0.6], ['generator', 0.9]], mid: [['car', 1.5], ['car', 1.5], ['pillar', 0.6], ['barrier', 0.8]] },
  spa: { wall: [['cryo', 0.8], ['planter', 0.7], ['lounger', 0.9], ['cabinet', 0.6], ['statue', 0.7]], mid: [['fountain', 1.5], ['pillar', 0.6], ['hottub', 1.4], ['planter', 0.7]] },
  server: { wall: [['rack', 0.7], ['rack', 0.7], ['console', 0.8], ['coolant', 0.8], ['crates', 0.8]], mid: [['rackrow', 1.3], ['core', 1.2], ['pillar', 0.6], ['cables', 0.8]] },
  vault: { wall: [['statue', 0.7], ['bullion', 0.8], ['safe', 0.8], ['sofa', 1.0], ['planter', 0.7]], mid: [['pillar', 0.7], ['table', 1.4], ['statue', 0.8], ['bullion', 0.9]] },
};

export function genLevel(seed, floor, opts = {}) {
  const R = rng(hash(seed, floor, 77));
  const st = stratumOf(floor), boss = isBossFloor(floor);
  const N = 52;
  const grid = new Uint8Array(N * N); // 0 solid, 1 floor
  const roomAt = new Int8Array(N * N).fill(-1);
  const rooms = [];
  const at = (x, z) => (x < 0 || z < 0 || x >= N || z >= N ? 0 : grid[z * N + x]);

  // Macro layout on a 4x4 lattice of cells, walked outward from a corner.
  const L = 4, C = 12, off = 2;
  const target = opts.small ? 4 : boss ? 6 : 7 + Math.min(2, floor >> 2);
  const used = new Map();
  const startCell = [R.int(0, 1), R.int(0, L - 1)];
  const cells = [{ cx: startCell[0], cz: startCell[1], d: 0, parent: -1 }];
  used.set(startCell.join(), 0);
  const links = [];
  let guard = 0;
  while (cells.length < target && guard++ < 500) {
    const pi = R.chance(0.6) ? cells.length - 1 : R.int(0, cells.length - 1), p = cells[pi];
    const [dx, dz] = R.pick([[1, 0], [0, 1], [0, -1], [1, 0], [-1, 0]]);
    const cx = p.cx + dx, cz = p.cz + dz;
    if (cx < 0 || cz < 0 || cx >= L || cz >= L || used.has(cx + ',' + cz)) continue;
    used.set(cx + ',' + cz, cells.length);
    links.push([pi, cells.length]);
    cells.push({ cx, cz, d: p.d + 1, parent: pi });
  }
  // One loop so the floor isn't a pure tree.
  for (let i = 1; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) {
    const a = cells[i], b = cells[j];
    if (Math.abs(a.cx - b.cx) + Math.abs(a.cz - b.cz) === 1 && b.parent !== i && a.parent !== j && links.length < cells.length + 1 && R.chance(0.5)) links.push([i, j]);
  }
  let endI = 0; cells.forEach((c, i) => { if (c.d > cells[endI].d) endI = i; });
  // Keep the boss arena a dead end.
  if (boss) for (let i = links.length - 1; i >= 0; i--) { const [a, b] = links[i]; if ((a === endI || b === endI) && cells[b].parent !== a) links.splice(i, 1); }

  cells.forEach((c, i) => {
    let w = R.int(7, 9), h = R.int(7, 9);
    if (i === 0) w = h = 6;
    if (i === endI && boss) w = h = 11;
    else if (i === endI) w = h = 9;
    const x0 = off + c.cx * C + Math.floor((C - w) / 2) + (w < 10 ? R.int(-1, 1) : 0);
    const z0 = off + c.cz * C + Math.floor((C - h) / 2) + (h < 10 ? R.int(-1, 1) : 0);
    const shape = i === endI && boss ? 'oct' : i === 0 ? 'rect' : R.pick(['rect', 'oct', 'L', 'cross', 'rect']);
    const room = { i, x0, z0, w, h, cx: x0 + w / 2, cz: z0 + h / 2, shape, d: c.d, kind: i === 0 ? 'start' : i === endI ? (boss ? 'boss' : 'end') : 'room' };
    const cut = R.int(0, 3);
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      const ex = Math.min(x, w - 1 - x), ez = Math.min(z, h - 1 - z);
      if (shape === 'oct' && ex + ez < (w > 9 ? 3 : 2)) continue;
      if (shape === 'cross' && ex < 2 && ez < 2) continue;
      if (shape === 'L' && (cut & 1 ? x < 3 && x < w / 2 - 1 : x >= w - 3) && (cut & 2 ? z < 3 : z >= h - 3) && w > 6 && h > 6) continue;
      grid[(z0 + z) * N + x0 + x] = 1; roomAt[(z0 + z) * N + x0 + x] = i;
    }
    rooms.push(room);
  });
  const carve = (x, z) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (a === 1 || b === 1) continue; const i = (z + b) * N + x + a; if (!grid[i]) grid[i] = 2; } };
  const halls = [];
  for (const [a, b] of links) {
    const A = rooms[a], B = rooms[b];
    let x = Math.round(A.cx), z = Math.round(A.cz); const tx = Math.round(B.cx), tz = Math.round(B.cz);
    const horiz = Math.abs(tx - x) > Math.abs(tz - z);
    // Prefer one straight run through the overlap of both rooms.
    const lo = horiz ? Math.max(A.z0, B.z0) + 3 : Math.max(A.x0, B.x0) + 3, hi = horiz ? Math.min(A.z0 + A.h, B.z0 + B.h) - 2 : Math.min(A.x0 + A.w, B.x0 + B.w) - 2;
    if (lo <= hi) {
      const m = clamp(horiz ? Math.round((z + tz) / 2) : Math.round((x + tx) / 2), lo, hi);
      if (horiz) { for (let i = Math.min(x, tx); i <= Math.max(x, tx); i++) carve(i, m); }
      else for (let i = Math.min(z, tz); i <= Math.max(z, tz); i++) carve(m, i);
      halls.push([a, b]); continue;
    }
    const mid = horiz ? Math.round((x + tx) / 2) : Math.round((z + tz) / 2);
    const walk = (gx, gz) => { while (x !== gx || z !== gz) { carve(x, z); if (x !== gx) x += Math.sign(gx - x); else z += Math.sign(gz - z); } carve(x, z); };
    if (horiz) { walk(mid, z); walk(mid, tz); } else { walk(x, mid); walk(tx, mid); }
    walk(tx, tz);
    halls.push([a, b]);
  }

  const lv = { seed, floor, N, grid, roomAt, rooms, halls, stratum: st.id, si: STRATA.indexOf(st), boss, level: floorLevel(floor), props: [], foes: [], chests: [], shrines: [], notes: [], barrels: [], pools: [], solids: [] };
  const W = v => v * TILE;
  lv.start = { x: W(rooms[0].cx), z: W(rooms[0].cz) };
  const end = rooms[endI];
  lv.end = endI;

  const open = (x, z, m = 0) => { for (let a = -m; a <= m; a++) for (let b = -m; b <= m; b++) if (!at(x + a, z + b)) return false; return true; };
  const taken = [];
  const free = (x, z, r) => taken.every(t => Math.hypot(t.x - x, t.z - z) > t.r + r);
  const claim = (x, z, r) => taken.push({ x, z, r });
  claim(lv.start.x, lv.start.z, 4);

  // Exit lift sits against the far wall of the last room.
  const spot = (room, margin = 1, r = 1.5, tries = 40) => {
    for (let t = 0; t < tries; t++) {
      const x = R.int(room.x0, room.x0 + room.w - 1), z = R.int(room.z0, room.z0 + room.h - 1);
      if (roomAt[z * N + x] !== room.i || !open(x, z, margin)) continue;
      const p = { x: W(x + 0.5), z: W(z + 0.5) };
      if (free(p.x, p.z, r)) { claim(p.x, p.z, r); return p; }
    }
    return null;
  };
  lv.exit = boss ? { x: W(end.cx), z: W(end.z0 + 2) } : { x: W(end.cx), z: W(end.cz) };
  if (!at(Math.floor(lv.exit.x / TILE), Math.floor(lv.exit.z / TILE))) lv.exit = { x: W(end.cx), z: W(end.cz) };
  claim(lv.exit.x, lv.exit.z, 3.5);
  if (boss) claim(W(end.cx), W(end.cz), 7);

  // Is this cell near a doorway? Keep those clear.
  const nearHall = (x, z) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (at(x + a, z + b) === 2) return true; return false; };
  const P = PROPS[st.id];
  for (const room of rooms) {
    // wall props
    const nWall = room.kind === 'boss' ? 8 : R.int(5, 9);
    for (let k = 0, t = 0; k < nWall && t < 120; t++) {
      const x = R.int(room.x0, room.x0 + room.w - 1), z = R.int(room.z0, room.z0 + room.h - 1);
      if (roomAt[z * N + x] !== room.i || nearHall(x, z)) continue;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => !at(x + a, z + b));
      if (dirs.length !== 1) continue;
      // Stay off inside corners so props never seal a pocket.
      const [wx, wz] = dirs[0];
      if (!at(x + wz, z + wx) || !at(x - wz, z - wx) || !at(x - wx, z - wz) || !at(x - wx + wz, z - wz + wx) || !at(x - wx - wz, z - wz - wx)) continue;
      const [dx, dz] = dirs[0], [kind, r] = R.pick(P.wall);
      const px = W(x + 0.5) + dx * (1 - r * 0.8), pz = W(z + 0.5) + dz * (1 - r * 0.8);
      if (!free(px, pz, r + 1.0)) continue;
      claim(px, pz, r + 0.6);
      lv.props.push({ kind, x: px, z: pz, r, rot: Math.atan2(-dx, -dz), v: R.int(0, 999), wall: 1 }); k++;
    }
    if (room.kind === 'room' && room.w >= 7 && room.h >= 7) {
      const n = room.w * room.h > 56 ? 3 : 2;
      for (let k = 0; k < n; k++) {
        const [kind, r] = R.pick(P.mid);
        const p = spot(room, 1, r + 1.3, 20); if (p && nearHall(Math.floor(p.x / 2), Math.floor(p.z / 2))) continue;
        if (p) lv.props.push({ kind, x: p.x, z: p.z, r, rot: R.int(0, 3) * Math.PI / 2 + (kind === 'car' ? R.range(-0.4, 0.4) : 0), v: R.int(0, 999) });
      }
    }
    if (room.kind === 'boss') for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const px = W(room.cx + a * 3.6), pz = W(room.cz + b * 3.6);
      if (at(Math.floor(px / TILE), Math.floor(pz / TILE)) && !nearHall(Math.floor(px / TILE), Math.floor(pz / TILE))) lv.props.push({ kind: 'pillar', x: px, z: pz, r: 0.7, rot: 0, v: 1 });
    }
    // puddles / pools (walkable)
    if (R.chance(st.id === 'spa' ? 0.8 : 0.55)) { const p = { x: W(room.cx + R.range(-1.5, 1.5)), z: W(room.cz + R.range(-1.5, 1.5)), r: R.range(1.8, 3.6) }; lv.pools.push(p); }
  }
  lv.solids = lv.props.map(p => ({ x: p.x, z: p.z, r: p.r * 0.85 }));

  // Interactive things.
  const others = rooms.filter(r => r.kind === 'room');
  const order = R.shuffle(others.slice());
  const chest = (room, tier) => { if (lv.chests.length >= MAX_CHESTS) return; const p = spot(room, 0, 1.4) || spot(room, 0, 0.5); if (p) lv.chests.push({ i: lv.chests.length, ...p, tier, rot: R.range(0, 6.28) }); };
  order.forEach((room, i) => { chest(room, i === 0 ? 1 : 0); if (R.chance(0.4)) chest(room, 0); });
  chest(end, boss ? 2 : 1);
  if (order[1] || order[0]) { const p = spot(order[1] || order[0], 1, 1.5); if (p) lv.shrines.push({ ...p, kind: R.int(0, SHRINES.length - 1) }); }
  if (order.length > 3 && R.chance(0.6)) { const p = spot(order[3], 1, 1.5); if (p) lv.shrines.push({ ...p, kind: R.int(0, SHRINES.length - 1) }); }
  { const room = order[2] || order[0] || end; const p = spot(room, 0, 1); if (p) lv.notes.push({ ...p, id: floor <= 12 ? Math.min(LORE.length - 1, (lv.si * 4) + ((floor - 1) % 3) + (R.chance(0.3) ? 1 : 0)) : R.int(0, LORE.length - 1) }); }
  if (floor % 4 === 2 && order[0]) { const p = spot(order[0], 0, 1); if (p) lv.notes.push({ ...p, id: 16 + ((floor / 4) | 0) % 2 }); }
  for (const room of others) if (R.chance(0.7)) { const p = spot(room, 1, 1); if (p) for (let k = 0; k < R.int(1, 3); k++) lv.barrels.push({ x: p.x + k * 0.9 - 0.5, z: p.z + (k % 2) * 0.8 }); }

  // Roster.
  const pool = floorFoes(floor);
  const add = (id, x, z, extra = {}) => { if (lv.foes.length < MAX_FOES) lv.foes.push({ i: lv.foes.length, id, x, z, elite: 0, mods: [], ...extra }); };
  if (boss) add(st.boss, W(end.cx), W(end.cz + 0.5), { boss: 1 });
  const depth = [...rooms].sort((a, b) => a.d - b.d);
  const heatElite = opts.elites ? 2 : 1;
  for (const room of depth) {
    if (room.kind === 'start' || room.kind === 'boss') continue;
    const packs = room.kind === 'end' ? 2 : (room.w * room.h > 60 && !opts.small ? 2 : 1);
    for (let k = 0; k < packs; k++) {
      const c = spot(room, 1, 1.5) || { x: W(room.cx), z: W(room.cz) };
      // The first pack of the first floor is a gentle one.
      const gentle = floor === 1 && room.d === 1;
      const main = gentle ? pool[0] : R.pick(pool);
      const size = (FOE[main].pack || R.int(2, 3)) + (gentle ? -1 : Math.min(2, floor >> 2)) - (opts.small ? 1 : 0);
      const elite = !gentle && ((room.kind === 'end' && k === 0) || R.chance(0.16 * heatElite + floor * 0.004));
      for (let n = 0; n < Math.max(1, size) + (k === 0 && !gentle && !FOE[main].pack ? 1 : 0); n++) {
        let id = n < size - (FOE[main].pack ? 0 : 1) || gentle ? main : R.pick(pool);
        if (FOE[id].ai === 'heal' && n === 0) id = pool[0];
        const a = (n / size) * 6.283 + R(), rr = n === 0 ? 0 : R.range(1.2, 2.6);
        let x = c.x + Math.cos(a) * rr, z = c.z + Math.sin(a) * rr;
        if (!walkable(lv, x, z, 0.5)) { x = c.x; z = c.z; }
        const isE = elite && n === 0;
        if (isE && (FOE[id].pack || FOE[id].ai === 'bomb')) id = pool.find(f => !FOE[f].pack && FOE[f].ai !== 'bomb' && FOE[f].ai !== 'turret') || id;
        add(id, x, z, isE ? { elite: 1, mods: R.shuffle(ELITE_MODS.map((_, i) => i)).slice(0, floor > 6 ? 2 : 1), title: R.int(0, 7), warden: room.kind === 'end' ? 1 : 0 } : {});
      }
    }
  }
  buildNav(lv);
  // Guarantee every important point is reachable; drop props until it is.
  const must = [lv.exit, ...lv.chests, ...lv.shrines, ...lv.notes, ...lv.foes, ...rooms.map(r => ({ x: W(r.cx), z: W(r.cz) }))];
  for (let pass = 0; pass < 6; pass++) {
    const f = flowField(lv, lv.start.x, lv.start.z, null, 1e9);
    const bad = must.filter(o => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (f[Math.floor(o.z + b) * lv.M + Math.floor(o.x + a)] < 1e9) return false; return true; });
    if (!bad.length) break;
    lv.props = pass > 3 ? [] : lv.props.filter(p => !bad.some(o => Math.hypot(o.x - p.x, o.z - p.z) < (p.wall ? 5 : 9) + pass * 6));
    lv.solids = lv.props.map(p => ({ x: p.x, z: p.z, r: p.r * 0.85 }));
    buildNav(lv);
  }
  return lv;
}

export const solidAt = (lv, x, z) => { const tx = Math.floor(x / TILE), tz = Math.floor(z / TILE); return tx < 0 || tz < 0 || tx >= lv.N || tz >= lv.N || !lv.grid[tz * lv.N + tx]; };

export function walkable(lv, x, z, r = 0.3) {
  if (solidAt(lv, x - r, z - r) || solidAt(lv, x + r, z - r) || solidAt(lv, x - r, z + r) || solidAt(lv, x + r, z + r)) return false;
  for (const s of lv.solids) { const dx = x - s.x, dz = z - s.z, m = s.r + r; if (dx * dx + dz * dz < m * m) return false; }
  return true;
}

// Push a circle out of walls and props. Mutates and returns o.
export function collide(lv, o, r) {
  for (const s of lv.solids) {
    const dx = o.x - s.x, dz = o.z - s.z, m = s.r + r;
    if (Math.abs(dx) > m || Math.abs(dz) > m) continue;
    const d = Math.hypot(dx, dz);
    if (d < m) { const k = d > 1e-4 ? (m - d) / d : 0; if (d > 1e-4) { o.x += dx * k; o.z += dz * k; } else o.x += m; }
  }
  const tx = Math.floor(o.x / TILE), tz = Math.floor(o.z / TILE);
  for (let j = tz - 1; j <= tz + 1; j++) for (let i = tx - 1; i <= tx + 1; i++) {
    if (i >= 0 && j >= 0 && i < lv.N && j < lv.N && lv.grid[j * lv.N + i]) continue;
    const nx = clamp(o.x, i * TILE, i * TILE + TILE), nz = clamp(o.z, j * TILE, j * TILE + TILE);
    const dx = o.x - nx, dz = o.z - nz, d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; o.x += dx * k; o.z += dz * k; }
    }
  }
  return o;
}

export function moveBy(lv, o, dx, dz, r) {
  const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.4) || 1;
  for (let i = 0; i < steps; i++) {
    const px = o.x, pz = o.z;
    o.x += dx / steps; o.z += dz / steps; collide(lv, o, r);
    if (solidAt(lv, o.x, o.z)) { o.x = px; o.z = pz; return false; }
  }
  return true;
}

export function los(lv, ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.8);
  for (let i = 1; i < n; i++) { const t = i / n; if (solidAt(lv, ax + (bx - ax) * t, az + (bz - az) * t)) return false; }
  return true;
}
export function clearPath(lv, ax, az, bx, bz, r = 0.35) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.7);
  for (let i = 1; i <= n; i++) { const t = i / n; if (!walkable(lv, ax + (bx - ax) * t, az + (bz - az) * t, r)) return false; }
  return true;
}

// Navigation on a 1 m grid.
function buildNav(lv) {
  const M = lv.N * TILE; lv.M = M;
  const nav = new Uint8Array(M * M);
  for (let z = 0; z < M; z++) for (let x = 0; x < M; x++) nav[z * M + x] = walkable(lv, x + 0.5, z + 0.5, 0.3) ? 1 : 0;
  lv.nav = nav;
}
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

// Breadth-first distance field toward a point; shared by every chaser.
export function flowField(lv, x, z, out, limit = 60) {
  const M = lv.M, f = out || new Float32Array(M * M);
  f.fill(1e9);
  const q = lv._q || (lv._q = new Int32Array(M * M * 2));
  let s = clamp(Math.floor(z), 0, M - 1) * M + clamp(Math.floor(x), 0, M - 1);
  let h = 0, t = 0; f[s] = 0; q[t++] = s;
  while (h < t) {
    const c = q[h++], cx = c % M, cz = (c / M) | 0, d = f[c];
    if (d > limit) continue;
    for (let k = 0; k < 8; k++) {
      const [dx, dz, w] = DIRS[k], nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= M || nz >= M) continue;
      const n = nz * M + nx;
      if (!lv.nav[n] || (k > 3 && (!lv.nav[cz * M + nx] || !lv.nav[nz * M + cx]))) continue;
      if (d + w < f[n] - 0.01) { f[n] = d + w; if (t < q.length) q[t++] = n; }
    }
  }
  return f;
}
export function flowDir(lv, f, x, z) {
  const M = lv.M, cx = Math.floor(x), cz = Math.floor(z);
  let best = f[cz * M + cx] ?? 1e9, bx = 0, bz = 0;
  for (let k = 0; k < 8; k++) {
    const [dx, dz] = DIRS[k], v = f[(cz + dz) * M + cx + dx];
    if (v === undefined) continue;
    if (k > 3 && (!lv.nav[cz * M + cx + dx] || !lv.nav[(cz + dz) * M + cx])) continue;
    if (v < best) { best = v; bx = dx; bz = dz; }
  }
  if (!bx && !bz) return null;
  const tx = cx + bx + 0.5 - x, tz = cz + bz + 0.5 - z, d = Math.hypot(tx, tz) || 1;
  return [tx / d, tz / d];
}
// Waypoints from a to b, string-pulled along a field seeded at b.
export function findPath(lv, ax, az, bx, bz) {
  if (clearPath(lv, ax, az, bx, bz)) return [{ x: bx, z: bz }];
  const M = lv.M, f = flowField(lv, bx, bz, lv._pf || (lv._pf = new Float32Array(M * M)), 400);
  let cx = Math.floor(ax), cz = Math.floor(az);
  const raw = [];
  if (!(f[cz * M + cx] < 1e9)) { // standing in a blocked cell: hop to the best neighbour
    let best = 1e9, bx0 = cx, bz0 = cz;
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const v = f[(cz + j) * M + cx + i]; if (v !== undefined && v + Math.hypot(i, j) < best && v < 1e9) { best = v + Math.hypot(i, j); bx0 = cx + i; bz0 = cz + j; } }
    if (best < 1e9) { cx = bx0; cz = bz0; raw.push({ x: cx + 0.5, z: cz + 0.5 }); }
  }
  for (let i = 0; i < 500; i++) {
    let best = f[cz * M + cx], nx = -1, nz = -1;
    for (let k = 0; k < 8; k++) {
      const [dx, dz] = DIRS[k], v = f[(cz + dz) * M + cx + dx];
      if (v === undefined || (k > 3 && (!lv.nav[cz * M + cx + dx] || !lv.nav[(cz + dz) * M + cx]))) continue;
      if (v < best) { best = v; nx = cx + dx; nz = cz + dz; }
    }
    if (nx < 0) break;
    cx = nx; cz = nz; raw.push({ x: cx + 0.5, z: cz + 0.5 });
  }
  if (!raw.length) return [];
  const out = []; let px = ax, pz = az, i = 0;
  while (i < raw.length) {
    let j = Math.min(raw.length - 1, i + 12);
    while (j > i && !clearPath(lv, px, pz, raw[j].x, raw[j].z, 0.3)) j--;
    out.push(raw[j]); px = raw[j].x; pz = raw[j].z; i = j + 1;
  }
  return out;
}
export function nearestOpen(lv, x, z) {
  if (walkable(lv, x, z, 0.4)) return { x, z };
  for (let r = 0.5; r < 12; r += 0.5) for (let a = 0; a < 12; a++) {
    const px = x + Math.cos(a * 0.5236) * r, pz = z + Math.sin(a * 0.5236) * r;
    if (walkable(lv, px, pz, 0.4)) return { x: px, z: pz };
  }
  return { ...lv.start };
}
