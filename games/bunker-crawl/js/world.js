// Turns a generated floor into static geometry and bakes its lighting.
import { Mesh, MAT, F, lin, spline } from './mesh.js';
import { PROPS } from './props.js';
import { TILE } from './level.js';
import { rng, hash, clamp } from './util.js';

export const THEMES = {
  garage: {
    floor: MAT.concrete, floorC: '#a8a49c', fs: 0.25, alt: MAT.asphalt, wall: MAT.wall, wallC: '#a09c96', trim: '#c89a18', H: 4.2,
    lamps: ['#ffc890', '#ffe2c0', '#ffa860', '#80b0ff'], accent: '#ff4020', lair: '#ff5a28', fillc: '#6a90d0', wet: 1.0, grime: 0.8,
    env: { sky: [0.05, 0.06, 0.08], ground: [0.03, 0.025, 0.02], key: [0.16, 0.18, 0.24], fog: [0.012, 0.012, 0.014], envA: [0.05, 0.045, 0.04], envB: [0.12, 0.11, 0.1], gain: [1.05, 1.0, 0.95], lift: [0.004, 0.006, 0.01], sat: 1.05, exposure: 1.5 },
    clutter: ['rubble', 'trash', 'cone', 'papers', 'cardboard', 'rubble'],
  },
  spa: {
    floor: MAT.marble, floorC: '#8c9894', fs: 0.25, alt: MAT.tile, wall: MAT.tile, wallC: '#90a8a0', trim: '#c0c8c8', H: 4.2,
    lamps: ['#90ffe0', '#c0f0ff', '#ffd0a0', '#a0ffc0'], accent: '#ff60c0', lair: '#c060ff', fillc: '#ffb890', wet: 1.25, grime: 0.5,
    env: { sky: [0.04, 0.07, 0.075], ground: [0.02, 0.035, 0.035], key: [0.14, 0.22, 0.24], fog: [0.01, 0.025, 0.025], envA: [0.04, 0.08, 0.08], envB: [0.1, 0.18, 0.18], gain: [0.97, 1.03, 1.02], lift: [0.0, 0.008, 0.01], sat: 1.05, exposure: 1.25 },
    clutter: ['rubble', 'papers', 'trash', 'towels'],
  },
  server: {
    floor: MAT.tread, floorC: '#9aa0a8', fs: 0.5, alt: MAT.concrete, wall: MAT.panel, wallC: '#7c848e', trim: '#30a0ff', H: 4.4,
    lamps: ['#70b4ff', '#a0d8ff', '#ff5040', '#c0c8ff'], accent: '#ff3020', lair: '#ff3040', fillc: '#ff8040', wet: 0.85, grime: 0.6,
    env: { sky: [0.035, 0.05, 0.085], ground: [0.02, 0.02, 0.03], key: [0.12, 0.16, 0.28], fog: [0.008, 0.012, 0.025], envA: [0.03, 0.05, 0.1], envB: [0.08, 0.12, 0.22], gain: [0.96, 1.0, 1.08], lift: [0.002, 0.004, 0.014], sat: 1.1, exposure: 1.6 },
    clutter: ['cableRun', 'papers', 'cardboard', 'cableRun', 'rubble'],
  },
  vault: {
    floor: MAT.marble, floorC: '#8a8078', fs: 0.2, alt: MAT.wood, wall: MAT.paper, wallC: '#d0b8a8', trim: '#e8b04a', H: 4.6,
    lamps: ['#ffc888', '#ffdcb0', '#ffb070', '#ffe8c8'], accent: '#ff5030', lair: '#ff9a30', fillc: '#7090d0', wet: 0.55, grime: 0.5,
    env: { sky: [0.07, 0.055, 0.045], ground: [0.04, 0.025, 0.02], key: [0.24, 0.18, 0.13], fog: [0.02, 0.012, 0.008], envA: [0.1, 0.07, 0.04], envB: [0.25, 0.18, 0.1], gain: [1.06, 1.0, 0.92], lift: [0.008, 0.004, 0.004], sat: 1.08, exposure: 1.4 },
    clutter: ['papers', 'coins', 'rubble', 'coins'],
  },
};

const CH = 8; // cells per chunk side

export function buildWorld(lv, quality = 'high') {
  const th = THEMES[lv.stratum], R = rng(hash(lv.seed, lv.floor, 5)), N = lv.N, st = lv.stratum;
  const detail = quality === 'low' ? 0.5 : 1;
  const at = (x, z) => (x < 0 || z < 0 || x >= N || z >= N ? 0 : lv.grid[z * N + x]);
  const chunks = new Map();
  const chunk = (x, z, floor) => {
    const cx = Math.floor(x / TILE / CH), cz = Math.floor(z / TILE / CH), k = cx + ',' + cz + (floor ? 'f' : '');
    let c = chunks.get(k);
    if (!c) { const s = CH * TILE; c = { mesh: new Mesh(4096), box: [cx * s - 3, -0.5, cz * s - 3, cx * s + s + 3, 7, cz * s + s + 3], floor }; chunks.set(k, c); }
    return c.mesh;
  };
  const lights = [], fixtures = [], emitters = [];
  const H = th.H;

  // ---- floors ----
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    if (!at(x, z)) continue;
    const X = x * TILE, Z = z * TILE, m = chunk(X, Z, true), s = th.fs;
    m.mat(th.floor, th.floorC, { f: F.floor });
    m.quad([X, 0, Z + 2], [X + 2, 0, Z + 2], [X + 2, 0, Z], [X, 0, Z], [X * s, (Z + 2) * s, (X + 2) * s, (Z + 2) * s, (X + 2) * s, Z * s, X * s, Z * s]);
  }

  // ---- bedrock around the rooms, fading into the dark ----
  {
    const far = new Float32Array(N * N).fill(9), q = [];
    for (let i = 0; i < N * N; i++) if (lv.grid[i]) { far[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % N, z = (i / N) | 0; if (far[i] >= 4) continue;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Z = z + b, j = Z * N + X; if (X >= 0 && Z >= 0 && X < N && Z < N && far[j] > far[i] + 1) { far[j] = far[i] + 1; q.push(j); } }
    }
    const dAt = (x, z) => (x < 0 || z < 0 || x >= N || z >= N ? 9 : far[z * N + x]);
    const sh = (x, z) => { const d = Math.min(dAt(x, z), dAt(x - 1, z), dAt(x, z - 1), dAt(x - 1, z - 1)); return Math.max(0, 1 - d / 3) ** 2; };
    const col = { garage: '#6a645c', spa: '#4c5a58', server: '#4a505c', vault: '#6a5a4c' }[st];
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      if (at(x, z) || far[z * N + x] > 4) continue;
      const X = x * TILE, Z = z * TILE, m = chunk(X, Z, true), s = 0.2, y = 0.5;
      m.mat(st === 'server' ? MAT.panel : MAT.asphalt, col, { f: F.bedrock });
      m.quad([X, y, Z + 2], [X + 2, y, Z + 2], [X + 2, y, Z], [X, y, Z], [X * s, (Z + 2) * s, (X + 2) * s, (Z + 2) * s, (X + 2) * s, Z * s, X * s, Z * s], [sh(x, z + 1), sh(x + 1, z + 1), sh(x + 1, z), sh(x, z)]);
    }
  }

  // ---- walls ----
  // Camera looks toward -x,-z, so faces pointing +x or +z are backdrops and stay
  // tall; faces pointing away would hide the room and are cut to a stub.
  const edges = [];
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    if (!at(x, z)) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!at(x + dx, z + dz)) edges.push({ x, z, dx, dz });
  }
  // A tall wall hides floor lying just behind it from the camera, so those drop to half height.
  const heightAt = (x, z, dx, dz) => {
    if (!(dx < 0 || dz < 0)) return 0.55;
    const wx = x + dx, wz = z + dz;
    if (at(wx + dx, wz + dz) || at(wx - 1, wz - 1)) return 1.2;
    if (at(wx + dx * 2, wz + dz * 2) || at(wx - 2, wz - 2)) return 2.4;
    return H;
  };
  for (const e of edges) {
    const h = heightAt(e.x, e.z, e.dx, e.dz), cx = (e.x + 0.5 + e.dx * 0.5) * TILE, cz = (e.z + 0.5 + e.dz * 0.5) * TILE;
    const m = chunk(cx - e.dx, cz - e.dz, false);
    const rot = Math.atan2(-e.dx, -e.dz); // local +z faces into the room
    e.cx = cx; e.cz = cz; e.rot = rot; e.h = h;
    m.push().at(cx, 0, cz, rot);
    const along = e.dx ? cz : cx;
    const sgn = e.dz < 0 || e.dx > 0 ? 1 : -1, ua = (along * sgn - 1) / 4, ub = (along * sgn + 1) / 4;
    const fl = h > 2 ? F.wall : 0;
    m.mat(th.wall, th.wallC, { f: fl, m: st === 'server' ? 0.5 : 0 });
    // two bands so baked grime can darken the foot
    const segs = h > 3 ? [0, 0.5, 1.5, h] : h > 2 ? [0, 0.5, h] : [0, h];
    for (let i = 0; i < segs.length - 1; i++) {
      const y0 = segs[i], y1 = segs[i + 1], s0 = 0.55 + 0.45 * Math.min(1, y0 / 1.2), s1 = (0.55 + 0.45 * Math.min(1, y1 / 1.2)) * (y1 >= H ? 0.6 : 1);
      m.quad([-1, y0, 0], [1, y0, 0], [1, y1, 0], [-1, y1, 0], [ua, -y0 / 4, ub, -y0 / 4, ub, -y1 / 4, ua, -y1 / 4], [s0, s0, s1, s1]);
    }
    // thickness cap
    const T = 0.5;
    m.mat(MAT.concrete, h > 2 ? '#3a3836' : '#6a6660', { f: fl, s: 0.5 });
    m.quad([-1, h, 0], [1, h, 0], [1, h, -T], [-1, h, -T]);
    // end caps where the neighbour along the wall differs
    for (const sd of [-1, 1]) {
      // local +x in world
      const lx = Math.round(Math.cos(rot)) * sd, lz = Math.round(-Math.sin(rot)) * sd;
      const nb = edgesAt(e.x + lx, e.z + lz, e.dx, e.dz);
      const open = at(e.x + lx + e.dx, e.z + lz + e.dz); // convex corner
      if (open || (nb && nb !== h)) {
        m.mat(th.wall, th.wallC, { f: fl, k: 0.8 });
        const X = sd;
        if (sd > 0) m.quad([X, 0, 0], [X, 0, -T], [X, h, -T], [X, h, 0]); else m.quad([X, 0, -T], [X, 0, 0], [X, h, 0], [X, h, -T]);
      }
      if (!open && !at(e.x + lx, e.z + lz)) { m.mat(MAT.concrete, h > 2 ? '#3a3836' : '#6a6660', { f: fl }); const a = sd, b = sd * 1.5; sd > 0 ? m.quad([a, h, 0], [b, h, 0], [b, h, -T], [a, h, -T]) : m.quad([b, h, 0], [a, h, 0], [a, h, -T], [b, h, -T]); }
    }
    dressWall(m, e, h, th, st, R, fl);
    m.pop();
  }
  function edgesAt(x, z, dx, dz) { return !at(x, z) || at(x + dx, z + dz) ? 0 : heightAt(x, z, dx, dz); }

  // ---- props ----
  for (const p of lv.props) {
    const m = chunk(p.x, p.z, false), r = rng(p.v * 7 + 1);
    m.push().at(p.x, 0, p.z, p.rot);
    m.ao = (x, y) => 0.6 + 0.4 * clamp(y / 0.8);
    PROPS[p.kind](m, r, st);
    m.ao = null; m.pop();
    const L = { cryo: ['#50d8ff', 5, 1.6, 1.4], core: ['#ff4030', 9, 4, 2], coolant: ['#30b0ff', 5, 1.6, 1.2], console: ['#40c0ff', 4, 1.2, 1.5], rack: ['#3080ff', 3.5, 0.8, 1.4], rackrow: ['#3080ff', 5, 1.2, 1.5], hottub: ['#40e0c0', 5, 1.6, 1.2], fountain: ['#40c0b0', 5, 1.0, 1.5], table: ['#ffa040', 6, 2.2, 2.2], generator: ['#ffb040', 3, 0.6, 1.5], cabinet: ['#60ffb0', 3.5, 0.8, 1.6] }[p.kind];
    if (L) lights.push({ x: p.x + Math.sin(p.rot) * (p.wall ? 1.1 : 0), z: p.z + Math.cos(p.rot) * (p.wall ? 1.1 : 0), y: L[3], c: lin(L[0]), r: L[1] + 2, i: L[2] * 2.2, soft: 1 });
    if (p.kind === 'hottub' || p.kind === 'fountain') emitters.push({ k: 'steam', x: p.x, y: 0.8, z: p.z });
    if (p.kind === 'cryo') emitters.push({ k: 'mist', x: p.x, y: 0.3, z: p.z });
  }

  // ---- lamps ----
  const tallEdges = edges.filter(e => e.h > 2);
  const byRoom = new Map();
  for (const e of tallEdges) { const ri = lv.roomAt[e.z * N + e.x]; if (!byRoom.has(ri)) byRoom.set(ri, []); byRoom.get(ri).push(e); }
  const lampAt = (e, c, power = 1) => {
    const nx = -e.dx, nz = -e.dz, y = Math.min(3.0, e.h - 0.5);
    const m = chunk(e.cx + nx, e.cz + nz, false);
    m.push().at(e.cx, y, e.cz, e.rot);
    fixture(m, st, c);
    m.pop();
    const flick = R() < 0.12;
    lights.push({ x: e.cx + nx * 0.9, z: e.cz + nz * 0.9, y, c: lin(c), r: 13, i: 15 * power * (flick ? 0.5 : 1) });
    fixtures.push({ x: e.cx + nx * 0.35, y, z: e.cz + nz * 0.35, c: lin(c), flick, nx, nz });
  };
  for (const room of lv.rooms) {
    const list = byRoom.get(room.i) || [];
    const base = room.kind === 'boss' ? th.lair : R.pick(th.lamps);
    const n = Math.max(1, Math.round(list.length / 4.5));
    const used = [];
    for (let i = 0; i < list.length; i++) {
      const e = list[Math.floor(((i * 0.618034 + R() * 0.1) % 1) * list.length)];
      if (used.length >= n) break;
      if (used.some(u => Math.hypot(u.cx - e.cx, u.cz - e.cz) < 6.5)) continue;
      if (lv.props.some(p => p.wall && Math.hypot(p.x - e.cx, p.z - e.cz) < 1.6 && ['cryo', 'rack', 'locker'].includes(p.kind))) continue;
      used.push(e); lampAt(e, R() < 0.75 ? base : R.pick(th.lamps));
    }
    const cx = room.cx * TILE, cz = room.cz * TILE;
    // Free-standing work lights where walls are too low to carry a lamp.
    if (used.length < 2) for (let t = 0, n = used.length; t < 30 && n < 2; t++) {
      const gx = R.int(room.x0, room.x0 + room.w - 1), gz = R.int(room.z0, room.z0 + room.h - 1);
      if (lv.roomAt[gz * N + gx] !== room.i) continue;
      const open4 = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => !at(gx + a, gz + b));
      if (open4.length !== 2 || open4[0][0] + open4[1][0] === 0 && open4[0][1] + open4[1][1] === 0) continue;
      const x = gx * 2 + 1 + (open4[0][0] + open4[1][0]) * 0.5, z = gz * 2 + 1 + (open4[0][1] + open4[1][1]) * 0.5;
      if (lv.solids.some(s => Math.hypot(s.x - x, s.z - z) < s.r + 0.6)) continue;
      const c = n ? th.fillc : base, m = chunk(x, z, false);
      m.push().at(x, 0, z, Math.atan2(cx - x, cz - z)); standLamp(m, st, c); m.pop();
      lights.push({ x: x + (cx - x) * 0.08, z: z + (cz - z) * 0.08, y: 2.2, c: lin(c), r: 12, i: 13 });
      fixtures.push({ x, y: 2.25, z, c: lin(c), flick: false, nx: 0, nz: 0 }); n++;
    }
    // overhead pool in the middle of each room, as if from a ceiling fixture or a breach
    const oc = room.kind === 'start' ? '#ffc890' : room.kind === 'boss' ? th.lamps[0] : R() < 0.5 ? base : th.lamps[1];
    lights.push({ x: cx + R.range(-1, 1), z: cz + R.range(-1, 1), y: 6, c: lin(oc), r: Math.max(room.w, room.h) * 1.1 + 2, i: room.kind === 'boss' ? 22 : 9, pool: 1 });
    if (R() < 0.7) lights.push({ x: cx + R.range(2, 5) * (R() < 0.5 ? -1 : 1), z: cz + R.range(2, 5) * (R() < 0.5 ? -1 : 1), y: 3.5, c: lin(th.fillc), r: 9, i: 6, pool: 1 });
    if (room.kind !== 'start' && R() < 0.45 || room.kind === 'boss') emitters.push({ k: 'shaft', x: cx + R.range(-2, 2), y: 0, z: cz + R.range(-2, 2), c: lin(oc) });
    if (room.kind === 'boss') for (const [a, b] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) lights.push({ x: cx + a, z: cz + b, y: 3, c: lin(th.lair), r: 10, i: 7 });
  }
  // sparse hall lights
  let hc = 0;
  for (const e of byRoom.get(-1) || []) if (hc++ % 5 === 2) lampAt(e, R() < 0.3 ? th.accent : th.lamps[0], 0.6);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (at(x, z) === 2 && (x * 7 + z * 13) % 23 === 0) lights.push({ x: x * 2 + 1, z: z * 2 + 1, y: 4, c: lin(th.lamps[3]), r: 7, i: 3.5 });
  lights.push({ x: lv.exit.x, z: lv.exit.z, y: 3, c: lin('#ff6040'), r: 8, i: 5 });

  // burning barrels for warmth and motion
  for (const room of lv.rooms) {
    if ((st === 'garage' || st === 'server' || room.kind === 'start') && (room.kind === 'start' || R() < 0.4)) {
      for (let t = 0; t < 12; t++) {
        const x = (room.x0 + R.range(1, room.w - 1)) * 2, z = (room.z0 + R.range(1, room.h - 1)) * 2;
        const nearWall = !at(Math.floor(x / 2) - 1, Math.floor(z / 2)) || !at(Math.floor(x / 2), Math.floor(z / 2) - 1);
        if (!nearWall || !at(Math.floor(x / 2), Math.floor(z / 2)) || lv.solids.some(s => Math.hypot(s.x - x, s.z - z) < s.r + 1) || [...lv.chests, ...lv.shrines, lv.exit].some(s => Math.hypot(s.x - x, s.z - z) < 2.5)) continue;
        const m = chunk(x, z, false); m.push().at(x, 0, z); m.mat(MAT.rust, '#8a7060', { m: 0.4, s: 1 });
        m.lathe(0, 0, 0, [[0.32, 0], [0.34, 0.3], [0.33, 0.33], [0.34, 0.36], [0.34, 0.95], [0.3, 0.95], [0.3, 0.8]], 14);
        m.mat(MAT.glow, '#ff5010', { e: 5 }); m.disc(0, 0.85, 0, 0.3, 10); m.pop();
        emitters.push({ k: 'fire', x, y: 0.9, z });
        lights.push({ x, z, y: 1.6, c: lin('#ff7a28'), r: 9, i: 7 });
        break;
      }
    }
  }

  // ---- floor dressing: rugs, markings, clutter ----
  for (const room of lv.rooms) {
    const cx = room.cx * 2, cz = room.cz * 2, m = chunk(cx, cz, false);
    if (st === 'vault' && room.kind !== 'start') {
      const w = Math.min(room.w, room.h) * 0.9, d = w * (R() < 0.5 ? 1 : 0.6);
      if (lv.roomAt[Math.floor(cz / 2) * N + Math.floor(cx / 2)] === room.i && at(Math.floor((cx - w) / 2), Math.floor((cz - d) / 2)) && at(Math.floor((cx + w) / 2), Math.floor((cz + d) / 2)) && at(Math.floor((cx - w) / 2), Math.floor((cz + d) / 2)) && at(Math.floor((cx + w) / 2), Math.floor((cz - d) / 2))) {
        const hw = w * 0.8, hd = d * 0.8;
        m.mat(MAT.carpet, R.pick(['#ffffff', '#c0c0ff', '#ffe0c0']), {}); m.quad([cx - hw, 0.015, cz + hd], [cx + hw, 0.015, cz + hd], [cx + hw, 0.015, cz - hd], [cx - hw, 0.015, cz - hd], [0, hd, hw, hd, hw, 0, 0, 0]);
        m.mat(MAT.metal, '#c8983c', { m: 1, r: 0.4 }); for (const s of [-1, 1]) { m.box(cx, 0, cz + s * hd, hw * 2 + 0.1, 0.025, 0.1); m.box(cx + s * hw, 0, cz, 0.1, 0.025, hd * 2); }
      }
    }
    if (st === 'garage' && room.kind === 'room') {
      m.mat(MAT.grime, R() < 0.7 ? '#b8b0a0' : '#c8a020', { r: 0.7 });
      for (let i = room.x0 + 1; i < room.x0 + room.w - 1; i += 1.5) { const x = i * 2, z = room.z0 * 2; if (at(Math.floor(i), room.z0) && at(Math.floor(i), room.z0 + 2) && !at(Math.floor(i), room.z0 - 1)) m.box(x, 0, z + 2.6, 0.12, 0.008, 4.6); }
    }
    if (st === 'server' && room.kind !== 'start') { m.mat(MAT.glow, th.lamps[0], { e: 1.2 }); const w = room.w - 3; if (room.shape === 'rect') for (const s of [-1, 1]) m.box(cx, 0, cz + s * (room.h - 1.5), w * 1.6, 0.01, 0.05); }
    const nC = Math.floor((room.w * room.h) / 3.5 * detail);
    for (let i = 0; i < nC; i++) {
      const gx = R.int(room.x0, room.x0 + room.w - 1), gz = R.int(room.z0, room.z0 + room.h - 1);
      if (!at(gx, gz)) continue;
      const wallN = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => !at(gx + a, gz + b));
      const k = R.pick(th.clutter);
      if (!wallN && !['papers', 'cableRun', 'coins', 'rubble'].includes(k)) continue;
      if (!wallN && k === 'rubble' && R() < 0.7) continue;
      const x = gx * 2 + 1 + (wallN ? wallN[0] * 0.45 : R.range(-0.6, 0.6)), z = gz * 2 + 1 + (wallN ? wallN[1] * 0.45 : R.range(-0.6, 0.6));
      if (Math.hypot(x - lv.exit.x, z - lv.exit.z) < 3) continue;
      const cm = chunk(x, z, false); cm.push().at(x, 0, z, R() * 6.28);
      clutter(cm, k, R, st); cm.pop();
    }
  }

  const maps = bake(lv, lights, th, R, quality);
  return { chunks: [...chunks.values()].filter(c => c.mesh.ni), maps, fixtures, emitters, theme: th, lights };
}

function clutter(m, k, R, st) {
  if (k === 'cableRun') return PROPS.cableRun(m, R, R.range(3, 6));
  if (k === 'coins') { m.mat(MAT.metal, '#e8b04a', { m: 1, r: 0.3 }); for (let i = 0; i < 14; i++) m.cyl(R.range(-0.6, 0.6), 0, R.range(-0.6, 0.6), 0.05, 0.015 + (R() < 0.2 ? R() * 0.1 : 0), 7); return; }
  if (k === 'towels') { m.mat(MAT.cloth, R.pick(['#e0dcd0', '#c8d8d8', '#d8c0c0']), { s: 2 }); m.sphere(0, 0.05, 0, 0.4, 0.1, 0.3, 8, 4, (x, y, z) => 1 + 0.2 * Math.sin(x * 7 + z * 5)); return; }
  if (k === 'rubble') return PROPS.rubble(m, R, st === 'spa' ? '#c0c8c8' : st === 'vault' ? '#a89880' : '#8a847c');
  PROPS[k](m, R);
}

function standLamp(m, st, c) {
  if (st === 'vault' || st === 'spa') {
    m.mat(MAT.metal, st === 'vault' ? '#d8a040' : '#b0b8b8', { m: 1, r: 0.3 });
    m.lathe(0, 0, 0, [[0.3, 0], [0.28, 0.06], [0.06, 0.2], [0.04, 1.9], [0.2, 2.05], [0.24, 2.15], [0, 2.15]], 10);
    m.mat(MAT.glow, c, { e: 6 }); m.sphere(0, 2.32, 0, 0.17, 0.2, 0.17, 10);
    return;
  }
  m.mat(MAT.metal, '#3a3c40', { m: 1, r: 0.5 });
  for (let i = 0; i < 3; i++) { const a = i * 2.094; m.rod([Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4], [0, 0.9, 0], 0.025, 5); }
  m.rod([0, 0.8, 0], [0, 2.1, 0], 0.03, 6);
  m.push().at(0, 2.2, 0, 0, 0.35); m.mat(MAT.grime, '#b08a20', { r: 0.5 }); m.rbox(0, 0, 0, 0.6, 0.4, 0.22, 0.03);
  m.mat(MAT.glow, c, { e: 9 }); m.box(0, -0.15, 0.115, 0.5, 0.3, 0.02); m.pop();
}

function fixture(m, st, c) {
  if (st === 'vault') {
    m.mat(MAT.metal, '#e8b04a', { m: 1, r: 0.3, f: F.wall }); m.box(0, -0.3, 0.03, 0.25, 0.6, 0.06, 0.02);
    m.tube(spline([[0, -0.1, 0.05], [0, -0.15, 0.3], [0, 0.05, 0.38]]), 0.03, 6);
    m.mat(MAT.glow, c, { e: 7, f: F.wall }); m.lathe(0, 0.05, 0.38, [[0.06, 0], [0.16, 0.25], [0.13, 0.3]], 10);
  } else if (st === 'spa') {
    m.mat(MAT.metal, '#c0c8c8', { m: 1, r: 0.3, f: F.wall }); m.box(0, -0.7, 0.05, 0.3, 1.4, 0.1, 0.03);
    m.mat(MAT.glow, c, { e: 6, f: F.wall }); m.box(0, -0.62, 0.11, 0.16, 1.24, 0.06, 0.02);
  } else if (st === 'server') {
    m.mat(MAT.panel, '#333840', { m: 0.8, f: F.wall }); m.box(0, -0.12, 0.1, 1.7, 0.24, 0.2, 0.02);
    m.mat(MAT.glow, c, { e: 8, f: F.wall }); m.box(0, -0.06, 0.21, 1.55, 0.1, 0.04);
  } else {
    m.mat(MAT.metal, '#444444', { m: 1, r: 0.5, f: F.wall }); m.box(0, -0.2, 0.04, 0.3, 0.4, 0.08); m.rod([0, 0.1, 0], [0, 0.25, 0.4], 0.03);
    m.lathe(0, 0.12, 0.42, [[0.3, 0], [0.08, 0.2], [0, 0.22]], 12); m.lathe(0, 0.12, 0.42, [[0.07, 0.19], [0.29, 0.005]], 12);
    m.mat(MAT.glow, c, { e: 10, f: F.wall }); m.sphere(0, 0.1, 0.42, 0.1, 0.1, 0.1, 8);
  }
}

function dressWall(m, e, h, th, st, R, fl) {
  const idx = e.dx ? e.z : e.x, o = { f: fl };
  const tall = h > 3;
  if (st === 'garage') {
    m.mat(MAT.concrete, '#77736c', { ...o, s: 0.5 }); m.box(0, 0, 0.06, 2, Math.min(h, 0.3), 0.12);
    if (tall) {
      m.mat(MAT.concrete, '#e0b040', { ...o, r: 0.6, s: 0.5 }); m.box(0, 1.0, 0.006, 2, 0.22, 0.012);
      if (idx % 3 === 0) { m.mat(MAT.wall, '#8c8880', { ...o, s: 0.25 }); m.box(-0.8, 0, 0.18, 0.45, h, 0.36, 0.03); }
      m.mat(MAT.concrete, '#55524e', o); m.box(0, h - 0.4, 0.15, 2, 0.4, 0.3);
      if ((idx >> 2) % 2 === 0) { for (let i = 0; i < 2; i++) { m.mat(i ? MAT.rust : MAT.grime, i ? '#a08878' : '#4c6068', { ...o, m: 0.4, r: 0.5, s: 1 }); const y = 2.2 + i * 0.32, r = i ? 0.07 : 0.11; m.tube([[-1, y, 0.45], [1, y, 0.45]], r, 8, { cap: false }); m.mat(MAT.metal, '#555555', { ...o, m: 1 }); m.tube([[-0.05, y, 0.45], [0.05, y, 0.45]], r * 1.3, 8); } }
      else if (R() < 0.15) { m.mat(MAT.panel, '#6a6e72', { ...o, m: 0.6 }); m.box(0.2, 1.3, 0.1, 0.7, 0.9, 0.2, 0.02); m.mat(MAT.glow, '#ffb020', { e: 3, f: fl }); m.box(0.4, 2.0, 0.21, 0.06, 0.06, 0.02); }
    }
  } else if (st === 'spa') {
    m.mat(MAT.marble, '#d8dcd8', { ...o, s: 0.5 }); m.box(0, 0, 0.05, 2, 0.25, 0.1);
    if (tall) {
      m.mat(MAT.marble, '#c8d0cc', { ...o, s: 0.5 }); m.box(0, 1.2, 0.04, 2, 0.12, 0.08); m.box(0, h - 0.3, 0.12, 2, 0.3, 0.24);
      if (idx % 4 === 0) m.box(-0.8, 0, 0.15, 0.4, h, 0.3, 0.04);
      else if (idx % 4 === 2 && R() < 0.6) { m.mat(MAT.wood, '#c09870', o); for (let i = 0; i < 8; i++) m.box(-0.85 + i * 0.24, 1.35, 0.04, 0.14, 2.4, 0.06); }
      if (R() < 0.12) { m.mat(MAT.glow, '#60ffd0', { e: 2.5, f: fl }); m.box(0, 0.27, 0.06, 2, 0.03, 0.03); }
    }
  } else if (st === 'server') {
    m.mat(MAT.panel, '#40454c', { ...o, m: 0.7 }); m.box(0, 0, 0.08, 2, 0.4, 0.16);
    if (tall) {
      m.box(-0.92, 0, 0.12, 0.16, h, 0.24, 0.02); m.box(0, h - 0.5, 0.2, 2, 0.5, 0.4);
      if (idx % 3 === 1) { m.mat(MAT.tech, '#a0a8b0', { ...o, m: 0.5 }); m.quad([-0.7, 0.6, 0.03], [0.8, 0.6, 0.03], [0.8, 2.4, 0.03], [-0.7, 2.4, 0.03], [0, 1, 0.75, 1, 0.75, 0, 0, 0]); for (let i = 0; i < 6; i++) { m.mat(MAT.glow, R.pick(['#30ff80', '#30a0ff', '#ff3020']), { e: 4, f: fl }); m.box(R.range(-0.6, 0.7), R.range(0.7, 2.3), 0.04, 0.05, 0.03, 0.01); } }
      for (let i = 0; i < 3; i++) { m.mat(MAT.flat, ['#121214', '#1c2c50', '#121214'][i], { r: 0.5, f: fl }); const y = 3.55 - i * 0.07; m.tube([[-1, y, 0.3], [-0.5, y - 0.12 - i * 0.03, 0.32], [0, y - 0.16 - i * 0.03, 0.33], [0.5, y - 0.12 - i * 0.03, 0.32], [1, y, 0.3]], 0.03, 5, { cap: false }); }
    } else if (R() < 0.3) { m.mat(MAT.glow, '#30a0ff', { e: 2 }); m.box(0, h, -0.1, 2, 0.02, 0.05); }
  } else {
    m.mat(MAT.wood, '#6a4030', { ...o, s: 0.6 }); m.box(0, 0, 0.04, 2, Math.min(h, 1.2), 0.08);
    m.mat(MAT.metal, '#d8a040', { ...o, m: 1, r: 0.32 });
    if (tall) {
      m.box(0, 1.2, 0.07, 2, 0.07, 0.14); m.box(0, h - 0.35, 0.12, 2, 0.12, 0.24); m.box(0, 0, 0.09, 2, 0.12, 0.04);
      for (const s of [-0.5, 0.5]) { m.mat(MAT.wood, '#8a5a40', o); m.box(s, 0.3, 0.09, 0.75, 0.7, 0.04, 0.015); }
      m.mat(MAT.marble, '#d8d0c0', o); m.box(0, h - 0.23, 0.15, 2, 0.23, 0.3);
      if (idx % 4 === 0) { m.box(-0.8, 0, 0.15, 0.42, h, 0.3, 0.03); m.mat(MAT.metal, '#d8a040', { ...o, m: 1, r: 0.3 }); m.box(-0.8, 3.9, 0.18, 0.52, 0.25, 0.38, 0.03); }
      else if (R() < 0.22) { // gilded portrait of somebody important
        m.mat(MAT.metal, '#e8b04a', { ...o, m: 1, r: 0.3 }); m.box(0.1, 1.6, 0.05, 1.2, 1.5, 0.1, 0.04);
        m.mat(MAT.grime, R.pick(['#2a3020', '#30201a', '#1a2030']), { ...o, s: 1 }); m.box(0.1, 1.72, 0.1, 0.96, 1.26, 0.02);
        m.mat(MAT.flat, '#1a1414', { ...o, r: 0.8 }); m.sphere(0.1, 1.95, 0.11, 0.36, 0.24, 0.02, 10); m.mat(MAT.flat, '#b08868', { ...o, r: 0.8 }); m.sphere(0.1, 2.42, 0.115, 0.15, 0.19, 0.02, 10);
        m.mat(MAT.metal, '#e8b04a', { ...o, m: 1, r: 0.3 }); m.box(0.1, 2.58, 0.13, 0.26, 0.1, 0.02);
      } else if (R() < 0.2) { m.mat(MAT.cloth, '#7a1018', { ...o, s: 1 }); m.patch(12, 4, (u, v) => [-0.7 + u * 1.4, h - 0.4 - v * 3.4, 0.16 + Math.sin(u * 25) * 0.05 + 0.02], { flip: true, su: 2, sv: 3 }); }
    } else m.box(0, h, -0.05, 2, 0.04, 0.14);
  }
}

// ---- light baking ----
function bake(lv, lights, th, R, quality) {
  const size = lv.N * TILE, res = quality === 'low' ? 2 : 3, n = size * res;
  // occupancy at 0.5 m: 1 = wall, 0..1 = prop shadow
  const O = size * 2, occ = new Float32Array(O * O);
  for (let j = 0; j < O; j++) for (let i = 0; i < O; i++) occ[j * O + i] = lv.grid[(j >> 2) * lv.N + (i >> 2)] ? 0 : 1;
  const tallK = { pillar: 1, car: 0.75, core: 0.9, rackrow: 0.9, rack: 0.8, cryo: 0.8, locker: 0.7, statue: 0.6 };
  for (const p of lv.props) {
    const k = tallK[p.kind] ?? 0.5, r = p.r * 0.8;
    for (let j = Math.floor((p.z - r) * 2); j <= (p.z + r) * 2; j++) for (let i = Math.floor((p.x - r) * 2); i <= (p.x + r) * 2; i++) if (Math.hypot(i / 2 - p.x, j / 2 - p.z) < r && i >= 0 && j >= 0 && i < O && j < O) occ[j * O + i] = Math.max(occ[j * O + i], k * 0.6);
  }
  const acc = new Float32Array(n * n * 3), dir = new Float32Array(n * n * 4);
  for (const L of lights) {
    const i0 = Math.max(0, Math.floor((L.x - L.r) * res)), i1 = Math.min(n - 1, Math.ceil((L.x + L.r) * res)), j0 = Math.max(0, Math.floor((L.z - L.r) * res)), j1 = Math.min(n - 1, Math.ceil((L.z + L.r) * res));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = (i + 0.5) / res, z = (j + 0.5) / res, dx = L.x - x, dz = L.z - z, d2 = dx * dx + dz * dz;
      if (d2 > L.r * L.r) continue;
      const oi = (x * 2) | 0, oj = (z * 2) | 0;
      if (occ[oj * O + oi] === 1) continue;
      const d = Math.sqrt(d2), D2 = d2 + L.y * L.y;
      let w = 1 - (d2 / (L.r * L.r)) ** 2; w *= w;
      let att = L.i * w / (D2 * (L.pool ? 0.5 : 0.42) + 1.2) * (L.pool ? 2.6 : 1.25) * 0.6;
      // visibility
      let vis = 1; const steps = Math.ceil(d / 0.45);
      for (let s = 1; s < steps; s++) {
        const t = s / steps, q = occ[(((z + dz * t) * 2) | 0) * O + (((x + dx * t) * 2) | 0)];
        if (q === 1) { vis = 0; break; }
        if (q > 0 && !(L.soft && (1 - t) * d < 2.2) && t * d > 0.3) vis = Math.min(vis, 1 - q * (L.pool ? 0.6 : 1.1));
      }
      if (vis <= 0) continue;
      att *= vis;
      const k = j * n + i, l3 = Math.sqrt(D2);
      acc[k * 3] += L.c[0] * att; acc[k * 3 + 1] += L.c[1] * att; acc[k * 3 + 2] += L.c[2] * att;
      dir[k * 4] += dx / l3 * att; dir[k * 4 + 1] += L.y / l3 * att; dir[k * 4 + 2] += dz / l3 * att; dir[k * 4 + 3] += att;
    }
  }
  // soften and bleed into walls
  const open = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) open[j * n + i] = lv.grid[Math.floor(j / res / 2) * lv.N + Math.floor(i / res / 2)] ? 1 : 0;
  const blurA = (src, ch) => {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    for (let pass = 0; pass < 2; pass++) {
      const a = pass ? out : src;
      for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = (j * n + i) * ch; for (let c = 0; c < ch; c++) tmp[k + c] = (a[k + c - ch] + 2 * a[k + c] + a[k + c + ch]) * 0.25; }
      for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = (j * n + i) * ch, r = n * ch; for (let c = 0; c < ch; c++) out[k + c] = (tmp[k + c - r] + 2 * tmp[k + c] + tmp[k + c + r]) * 0.25; }
    }
    return out;
  };
  // dilate into solid cells first so wall edges don't go black
  for (let it = 0; it < 3; it++) {
    const prev = open.slice();
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const k = j * n + i; if (prev[k]) continue;
      let c = 0; const s = [0, 0, 0], t = [0, 0, 0, 0];
      for (const q of [k - 1, k + 1, k - n, k + n]) if (prev[q]) { c++; for (let a = 0; a < 3; a++) s[a] += acc[q * 3 + a]; for (let a = 0; a < 4; a++) t[a] += dir[q * 4 + a]; }
      if (c) { for (let a = 0; a < 3; a++) acc[k * 3 + a] = s[a] / c; for (let a = 0; a < 4; a++) dir[k * 4 + a] = t[a] / c; open[k] = 1; }
    }
  }
  const A = blurA(acc, 3), Dd = blurA(dir, 4);
  const light = new Uint8Array(n * n * 4), ldir = new Uint8Array(n * n * 4), mask = new Uint8Array(n * n * 4);
  // value noise for masks
  const G = 64, g1 = Float32Array.from({ length: G * G }, () => R()), g2 = Float32Array.from({ length: G * G }, () => R());
  const vn = (g, x, z) => { const i = Math.floor(x), j = Math.floor(z); let a = x - i, b = z - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const f = (p, q) => g[((q & 63) * G) + (p & 63)]; return (f(i, j) * (1 - a) + f(i + 1, j) * a) * (1 - b) + (f(i, j + 1) * (1 - a) + f(i + 1, j + 1) * a) * b; };
  // ambient occlusion from distance to walls
  const aoSrc = new Float32Array(n * n);
  for (let k = 0; k < n * n; k++) { const i = k % n, j = (k / n) | 0; aoSrc[k] = lv.grid[Math.floor(j / res / 2) * lv.N + Math.floor(i / res / 2)] ? 1 : 0; }
  for (const p of lv.props) { const r = p.r * 1.05; for (let j = Math.floor((p.z - r) * res); j <= (p.z + r) * res; j++) for (let i = Math.floor((p.x - r) * res); i <= (p.x + r) * res; i++) if (i >= 0 && j >= 0 && i < n && j < n && Math.hypot(i / res - p.x, j / res - p.z) < r) aoSrc[j * n + i] = 0.25; }
  const ao = blurA(blurA(aoSrc, 1), 1);
  const roomAlt = lv.rooms.map(r => (r.kind === 'start' ? 0 : R() < 0.4 ? 1 : 0));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = (i + 0.5) / res, z = (j + 0.5) / res;
    for (let c = 0; c < 3; c++) light[k * 4 + c] = Math.min(255, Math.sqrt(A[k * 3 + c] / 8) * 255);
    light[k * 4 + 3] = 255;
    const w = Dd[k * 4 + 3] || 1e-6, vx = Dd[k * 4] / w, vy = Dd[k * 4 + 1] / w, vz = Dd[k * 4 + 2] / w, l = Math.hypot(vx, vy, vz) || 1;
    ldir[k * 4] = (vx / l * 0.5 + 0.5) * 255; ldir[k * 4 + 1] = (vy / l * 0.5 + 0.5) * 255; ldir[k * 4 + 2] = (vz / l * 0.5 + 0.5) * 255; ldir[k * 4 + 3] = clamp(l * (w > 1e-4 ? 1 : 0)) * 255;
    let wet = vn(g1, x / 7, z / 7) * 0.6 + vn(g1, x / 2.5 + 9, z / 2.5) * 0.25 - 0.08;
    for (const p of lv.pools) { const d = Math.hypot(p.x - x, p.z - z) / (p.r * 1.5); if (d < 1.3) wet = Math.max(wet, 0.95 - d * 0.55); }
    const cell = Math.floor(z / 2) * lv.N + Math.floor(x / 2), ri = lv.roomAt[cell];
    let alt = lv.grid[cell] === 2 ? (lv.stratum === 'garage' || lv.stratum === 'vault' ? 0.75 : 0.1) : ri >= 0 && roomAlt[ri] ? 0.8 : 0.15 + vn(g2, x / 5, z / 5) * 0.4;
    if (lv.stratum === 'vault' && lv.grid[cell] === 2) alt = 0.9;
    mask[k * 4] = clamp(wet) * 255; mask[k * 4 + 1] = clamp(alt) * 255; mask[k * 4 + 2] = clamp(0.25 + ao[k] * 0.85) * 255; mask[k * 4 + 3] = lv.grid[cell] ? 255 : 0;
  }
  return { n, size, x0: 0, z0: 0, light, dir: ldir, mask, fn: lv.N, fog: new Uint8Array(lv.N * lv.N).fill(255) };
}
