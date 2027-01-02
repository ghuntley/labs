// Finds standing room for a crowd: clear of scenery and actors, packed toward whatever it watches.

const TAU = Math.PI * 2, clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

// Reads the world around an area. `xf` maps local to world: { x, y, z, c, s }.
export function survey(world, g, area, y0, xf, o = {}) {
  const S = { world: null, blocks: [], y0, xf, ok: false, carpet: false };
  const toW = (x, z, out) => { out[0] = xf.x + xf.c * x + xf.s * z; out[2] = xf.z - xf.s * x + xf.c * z; return out; };
  const toL = (x, z) => { const dx = x - xf.x, dz = z - xf.z; return [xf.c * dx - xf.s * dz, xf.s * dx + xf.c * dz]; };
  S.toW = toW; S.toL = toL;
  const P = [0, 0, 0];
  if (world?.ground && world.push) {
    // trust the collision world only where it has ground near the height asked for
    let hit = 0, n = 0, carpet = 0;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
      toW(area[0] + (area[2] - area[0]) * (i + 0.5) / 5, area[1] + (area[3] - area[1]) * (j + 0.5) / 5, P); n++;
      const gr = world.ground(P[0], y0 + xf.y, P[2], 0.6);
      if (gr && Math.abs(gr.y - (y0 + xf.y)) < 1.2) { hit++; if (gr.surface === 'carpet') carpet++; }
    }
    if (hit >= n * 0.4) { S.world = world; S.ok = true; S.carpet = carpet > 0 && carpet < n * 0.5; }
  }
  S.ground = (x, z, near = y0) => {
    if (!S.world) return y0;
    toW(x, z, P); const gr = S.world.ground(P[0], near + xf.y, P[2], 0.5);
    return gr && Math.abs(gr.y - (y0 + xf.y)) < 1.5 ? gr.y - xf.y : null;
  };
  // Push a local point out of walls. Returns true when it moved.
  S.push = (q, r, h) => {
    if (!S.world) return false;
    toW(q[0], q[2], P); P[1] = q[1] + xf.y;
    if (!S.world.push(P, r, h, 0.45)) return false;
    const [x, z] = toL(P[0], P[2]); q[0] = x; q[2] = z; return true;
  };
  S.blocked = (x, y, z, r, h) => {
    for (const b of S.blocks) {
      const dx = x - b.x, dz = z - b.z;
      if (b.r) { if (dx * dx + dz * dz < (b.r + r) ** 2) return true; }
      else { const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c; if (Math.abs(lx) < b.hx + r && Math.abs(lz) < b.hz + r) return true; }
    }
    if (!S.world) return false;
    toW(x, z, P); P[1] = y + xf.y;
    if (S.carpet && S.world.surfaceAt?.(P[0], P[2]) === 'carpet') return true;
    return !!S.world.push(P, r, h, 0.45);
  };
  // How far one can see from a local point along a local yaw before a wall.
  S.open = (x, z, yaw, max = 30) => {
    if (!S.world?.ray) return max;
    toW(x, z, P); const a = yaw + xf.yaw;
    const hit = S.world.ray([P[0], y0 + xf.y + 1.4, P[2]], [Math.sin(a), 0, Math.cos(a)], max, 'walk');
    return hit ? hit.t : max;
  };
  if (g && !o.loose) {
    const inside = (x, z, m) => x > area[0] - m && x < area[2] + m && z > area[1] - m && z < area[3] + m;
    for (const a of g.actors?.values?.() || []) {
      if (!a.visible || a.gone || a.mount || Math.abs(a.pos[1] - xf.y - y0) > 2.5) continue;
      const [x, z] = toL(a.pos[0], a.pos[2]), r = Math.max(0.45, (a.radius || 0.3) + 0.35);
      if (inside(x, z, r + 1)) S.blocks.push({ x, z, r: a === g.player ? r + 0.6 : r });
    }
    for (const p of g.props?.values?.() || []) {
      if (p.solid || !p.visible || p.kind === 'crowd' || p.invisible || !p.temp) continue;
      const [sx, sy, sz] = p.size3 || [0, 0, 0];
      if (sy < 0.4 || sx * sz < 0.15 || Math.max(sx, sz) > 14 || Math.abs(p.pos[1] - xf.y - y0) > 2) continue;
      if (/rope|line|beam|light|glow|decal|mark|fx|zone|spot|mist|fog/i.test(`${p.id} ${p.kind}`)) continue;
      const [x, z] = toL(p.pos[0], p.pos[2]);
      if (!inside(x, z, Math.max(sx, sz))) continue;
      const a = (p.yaw || 0) - xf.yaw; S.blocks.push({ x, z, hx: sx / 2 * (p.scale || 1), hz: sz / 2 * (p.scale || 1), c: Math.cos(a), s: Math.sin(a) });
    }
  }
  return S;
}

// Which way a crowd looks when nobody said, and a correction when it was told to face a wall.
export function facing(S, area, face, mood, focus, K) {
  const w = area[2] - area[0], d = area[3] - area[1], cx = (area[0] + area[2]) / 2, cz = (area[1] + area[3]) / 2;
  const long = Math.max(w, d) / Math.max(0.1, Math.min(w, d)), alongX = w > d;
  const across = alongX ? [0, Math.PI] : [Math.PI / 2, -Math.PI / 2];
  const room = yaw => { let t = 0; for (const u of [0.2, 0.5, 0.8]) t += S.open(alongX ? area[0] + w * u : cx, alongX ? cz : area[1] + d * u, yaw); return t / 3; };
  // metres the focus lies to the first side of the strip
  const side = focus ? (alongX ? focus[2] - cz : focus[0] - cx) : 0;
  if (face && typeof face === 'object') return { at: face };
  if (typeof face === 'number') {
    if (S.ok && long > 3 && !K.work && !K.still && focus && Math.abs(Math.cos(face - across[0])) > 0.8) {
      const ahead = room(face), behind = room(face + Math.PI);
      if (ahead < 8 && behind > ahead * 2.5 && side * Math.cos(face - across[0]) < -3) return { yaw: wrap(face + Math.PI), flipped: true };
    }
    return { yaw: face };
  }
  if (mood === 'walk' || mood === 'panic' || mood === 'dance' || K.work) return {};
  if (long > 2.5) {
    let a = room(across[0]), b = room(across[1]);
    const k = Math.max(-1, Math.min(1, side / 4)); a += k * 12; b -= k * 12;
    if (Math.abs(a - b) > 2) return { yaw: a > b ? across[0] : across[1], guessed: true };
  }
  if (focus && mood !== 'idle') {
    const inside = focus[0] > area[0] && focus[0] < area[2] && focus[2] > area[1] && focus[2] < area[3];
    if (!inside) return { at: [focus[0], focus[2]], guessed: true };
  }
  return {};
}

// n spots [x, y, z, yaw, rank, group]. rank 0 is the front row, -1 means no row.
export function arrange(n, area, S, F, o) {
  const { rand, gap, h, mood, K } = o;
  const [x0, z0, x1, z1] = area, w = Math.max(x1 - x0, 0.01), d = Math.max(z1 - z0, 0.01), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const r = gap * 0.45, out = [];
  // spatial hash of placed spots
  const cell = Math.max(gap, 0.3), grid = new Map(), key = (i, j) => (i + 4096) * 8192 + j + 4096;
  const clear = (x, z, m) => {
    const i = Math.floor(x / cell), j = Math.floor(z / cell), R = Math.ceil(m / cell);
    for (let a = i - R; a <= i + R; a++) for (let b = j - R; b <= j + R; b++) { const L = grid.get(key(a, b)); if (L) for (const p of L) if ((p[0] - x) ** 2 + (p[2] - z) ** 2 < m * m) return false; }
    return true;
  };
  const put = (x, z, yaw, rank, grp, m = gap) => {
    x = Math.min(x1, Math.max(x0, x)); z = Math.min(z1, Math.max(z0, z));
    if (!clear(x, z, m)) return null;
    const y = S.ground(x, z); if (y === null) return null;
    if (S.blocked(x, y, z, r, h)) return null;
    const p = [x, y, z, yaw, rank, grp]; out.push(p);
    const k = key(Math.floor(x / cell), Math.floor(z / cell)); (grid.get(k) || grid.set(k, []).get(k)).push(p);
    return p;
  };
  const yawAt = (x, z) => (F.at ? Math.atan2(F.at[0] - x, F.at[1] - z) : F.yaw ?? rand() * TAU);
  const jit = K.still ? 0.06 : 0.45;
  const space = (w * d) / Math.max(n, 1), m0 = Math.min(gap, Math.sqrt(space) * 0.85);
  const watching = (F.at || F.yaw !== undefined) && mood !== 'walk' && mood !== 'panic' && mood !== 'dance';

  if (K.still && watching) {
    // ranks
    const yaw = yawAt(cx, cz), fx = Math.sin(yaw), fz = Math.cos(yaw), sx = fz, sz = -fx;
    const depth = Math.abs(fx) * w + Math.abs(fz) * d, width = Math.abs(sx) * w + Math.abs(sz) * d;
    const step = Math.max(gap, Math.sqrt(space) * 0.9), cols = Math.max(1, Math.min(n, Math.floor(width / step)));
    for (let i = 0, row = 0; out.length < n && row < 200; row++) for (let c = 0; c < cols && out.length < n; c++, i++) {
      const u = (c - (cols - 1) / 2) * step, v = depth / 2 - step * (row + 0.5);
      if (v < -depth / 2) { row = 999; break; }
      put(cx + sx * u + fx * v, cz + sz * u + fz * v, yaw, row, -1, m0 * 0.8);
    }
  } else if (watching && !K.work) {
    // rows behind the front edge, thinning toward the back
    const yaw = yawAt(cx, cz);
    // front edge: the side of the area the crowd looks across
    const ax = Math.abs(Math.sin(yaw)) * (d / w > 1 ? 1.3 : 1) >= Math.abs(Math.cos(yaw)) * (w / d > 1 ? 1.3 : 1);
    const sgn = ax ? Math.sign(Math.sin(yaw)) || 1 : Math.sign(Math.cos(yaw)) || 1;
    const depth = ax ? w : d, width = ax ? d : w;
    const front = ax ? (sgn > 0 ? x1 : x0) : (sgn > 0 ? z1 : z0);
    // shoulder to shoulder at the front when there are many, looser when few
    const tight = Math.max(m0, gap * 0.95), loose = Math.sqrt(space);
    const pitch = Math.max(tight * 1.15, Math.min(loose * 0.7, gap * 1.6));
    const perRow = Math.max(1, Math.floor(width / pitch)), rows = Math.max(1, n / (perRow * 0.85));
    const grow = Math.max(0, Math.min(1.2, (depth * 0.8 / (rows * pitch) - 1) * 0.8));
    // along a long way with few people, gather in knots
    const sparse = clamp01((loose / tight - 1.3) / 1.5);
    const ph = rand() * 10, across = ax ? sgn * Math.PI / 2 : sgn > 0 ? 0 : Math.PI;
    let v0 = pitch * 0.4;
    for (let row = 0; out.length < n && v0 < depth; row++) {
      const t = Math.min(1.5, row / rows), fill = row === 0 ? 1 : Math.max(0.4, 0.95 - t * 0.3);
      const step = pitch * (1 + grow * t);
      for (let c = 0; c < perRow && out.length < n; c++) {
        const u = (c + 0.5 + (row % 2) * 0.4 + (rand() - 0.5) * 0.55) / perRow * width;
        const clump = 0.5 + 0.5 * Math.sin(u * 0.45 + ph) * Math.sin(u * 0.17 + ph * 2);
        if (rand() > fill + (clump - 0.5) * (row ? 0.5 : 0.15) - sparse * (0.75 - clump) * 1.6) continue;
        const v = Math.max(0.12, Math.min(depth - 0.05, v0 + (rand() - 0.5) * step * 0.5 + (0.5 - clump) * 0.4));
        const a = front - sgn * v, b = (ax ? z0 : x0) + u, x = ax ? a : b, z = ax ? b : a;
        // people lining a way look partly across it
        let y = yawAt(x, z); if (F.at && width > depth * 1.5) y = across + wrap(y - across) * 0.6;
        put(x, z, y + (rand() - 0.5) * jit, row, -1, Math.min(m0, tight) * 0.92);
      }
      v0 += step;
    }
  } else if (K.work && watching) {
    // a working line along the front
    const yaw = yawAt(cx, cz), ax = Math.abs(Math.sin(yaw)) > Math.abs(Math.cos(yaw)), sgn = ax ? Math.sign(Math.sin(yaw)) : Math.sign(Math.cos(yaw));
    const depth = ax ? w : d, width = ax ? d : w, front = ax ? (sgn > 0 ? x1 : x0) : (sgn > 0 ? z1 : z0);
    const lanes = Math.max(1, Math.min(Math.floor(depth / (gap * 1.6)), Math.ceil(n * gap * 1.5 / width)));
    const per = Math.ceil(n / lanes);
    for (let i = 0; i < n; i++) {
      const l = i % lanes, c = Math.floor(i / lanes);
      const u = (c + 0.5 + (rand() - 0.5) * 0.5) / per * width, v = Math.min(depth - 0.1, 0.25 + l * gap * 1.6 + rand() * 0.3);
      const a = front - sgn * v, b = (ax ? z0 : x0) + u, x = ax ? a : b, z = ax ? b : a;
      put(x, z, yaw + (rand() - 0.5) * 0.3, l, -1, m0 * 0.8);
    }
  } else if (mood === 'idle' && !K.work && !K.still) {
    // knots of two to four in conversation
    let grp = 0;
    for (let tries = 0; out.length < n && tries < n * 6; tries++) {
      const gx = x0 + rand() * w, gz = z0 + rand() * d, k = Math.min(n - out.length, rand() < 0.15 ? 1 : 2 + Math.floor(rand() * 2.4));
      if (!clear(gx, gz, gap * 2.2)) continue;
      const R = gap * (0.75 + k * 0.12), a0 = rand() * TAU; let made = 0;
      for (let i = 0; i < k; i++) {
        const a = a0 + i / k * TAU + (rand() - 0.5) * 0.4, x = gx + Math.sin(a) * R, z = gz + Math.cos(a) * R;
        if (put(x, z, k === 1 ? rand() * TAU : Math.atan2(gx - x, gz - z), 0, k > 1 ? grp : -1, m0 * 0.8)) made++;
      }
      if (made) grp++;
    }
  }
  // whatever is left, and walkers and dancers: spread evenly
  if (out.length < n) {
    const left = n - out.length, alongX = w > d;
    let cols = Math.max(1, Math.round(Math.sqrt(left * w / d))); const rows = Math.ceil(left / cols);
    const cells = []; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) cells.push([i, j]);
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    const spread = out.length === 0;
    for (let i = 0; i < left; i++) {
      for (let t = 0; t < 14; t++) {
        let x, z;
        if (spread && t < 4) { const [c, rr] = cells[i]; x = x0 + (c + 0.15 + rand() * 0.7) / cols * w; z = z0 + (rr + 0.15 + rand() * 0.7) / rows * d; }
        else { x = x0 + rand() * w; z = z0 + rand() * d; }
        const yaw = mood === 'walk' ? (alongX ? Math.PI / 2 : 0) + (i % 2 ? Math.PI : 0) : mood === 'dance' && F.yaw === undefined && !F.at ? rand() * TAU : yawAt(x, z) + (rand() - 0.5) * (mood === 'dance' ? 2.4 : jit);
        if (put(x, z, yaw, -1, -1, m0 * (t < 8 ? 1 : 0.6))) break;
      }
    }
  }
  return out;
}
