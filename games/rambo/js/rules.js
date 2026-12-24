// Metres, seconds, radians. Zero yaw faces north (-Z), clockwise is positive.
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
export const range = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const tier = metres => (metres < 6 ? 2 : metres <= 12 ? 1 : 0);
export const guns = [
  { name: 'M60', mag: 100, reload: 2.65, interval: 0.12, pellets: 1, damage: 36, spread: 0.014 },
  { name: '12-Gauge', mag: 8, reload: 2.1, interval: 0.86, pellets: 12, damage: 23, spread: 0.093 },
];
export const spawns = [
  [0, 12, 0],
  [0.64, -3, Math.PI],
  [-17, 2, 1.57],
  [17, 2, -1.57],
  [-7, -12, 2.68],
  [17, 13, -0.95],
  [-13, 14, 0.78],
  [9, -12, -2.56],
];

// Seat numbers never shift when others leave. Avoid occupied starts on late
// joins and choose the clearest of all eight points after a death.
export function spawnPoint(seat, deaths, threats) {
  const initial = spawns[(seat - 1 + deaths) % spawns.length];
  const clearance = ([x, z]) => Math.min(...threats.map(a => range({ x, z }, a)));
  if (!deaths && clearance(initial) >= 3) return initial;
  return spawns.reduce((best, point) => (clearance(point) > clearance(best) ? point : best), initial);
}

export function hitTuple(target, { damage, distance, head }) {
  return [target.id, target.state.d, Math.min(100, damage), Math.round(distance * 100), Number(head)];
}

// A delayed shot must never carry over to a respawn or a replacement seat.
export function incomingHit(event, sender, seat, deaths) {
  const hit = event.hits.find(([id, life]) => id === seat && life === deaths);
  if (!hit) return null;
  const [, , damage, cm, head] = hit;
  return { damage, death: { by: sender, shot: event.shot, cm, w: event.w, head: !!head } };
}

export function confirmedKill(state, seat, shots) {
  const v = state.death;
  if (v?.by !== seat) return;
  return shots.find(
    s => s.shot === v.shot && s.targetLife === state.d - 1 && s.cm === v.cm && s.w === v.w && s.head === v.head
  );
}
export const points = (distance, head, pvp) => (pvp ? 300 : 100) + tier(distance) * 50 + (head ? 50 : 0);
export function snapshot(p) {
  return {
    x: Math.round(p.x * 100),
    z: Math.round(p.z * 100),
    yaw: Math.round(angle(p.yaw) * 1000),
    w: p.w,
    hp: p.hp,
    k: p.k,
    d: p.d,
    s: p.score,
    f: p.f,
    p: p.p,
    death: p.death,
  };
}
export function move(actor, dx, dz, walls, radius = 0.36) {
  const x = actor.x,
    z = actor.z;
  actor.x = clamp(x + dx, radius - 20, 20 - radius);
  actor.z = clamp(z + dz, radius - 17, 17 - radius);
  for (const w of walls) {
    if (w.bottom > 2) continue;
    const rx = w.w / 2 + radius,
      rz = w.d / 2 + radius;
    if (Math.abs(actor.x - w.x) >= rx || Math.abs(actor.z - w.z) >= rz) continue;
    if (Math.abs(x - w.x) >= rx - 1e-6) actor.x = w.x + Math.sign(x - w.x) * rx;
    else actor.z = w.z + (Math.sign(z - w.z) || 1) * rz;
  }
  return Math.hypot(actor.x - x, actor.z - z);
}

// Slab intersections shared by the shoulder boom, visibility, shots and decals.
// A nonzero pad sweeps a camera-sized box instead of a point ray.
export function trace(walls, origin, dir, limit = 65, pad = 0) {
  const ix = 1 / (dir.x || 1e-9),
    iy = 1 / (dir.y || 1e-9),
    iz = 1 / (dir.z || 1e-9);
  let t = limit,
    nx = 0,
    ny = 0,
    nz = 0,
    obstacle = null;
  if (iy < 0 && (pad - origin.y) * iy < t) {
    t = (pad - origin.y) * iy;
    ny = 1;
  }
  for (const b of walls) {
    const x = (b.x - origin.x) * ix,
      z = (b.z - origin.z) * iz;
    const a = (b.w / 2 + pad) * Math.abs(ix),
      c = (b.d / 2 + pad) * Math.abs(iz);
    const low = (b.bottom - pad - origin.y) * iy,
      high = (b.h + pad - origin.y) * iy;
    const start = Math.max(x - a, z - c, Math.min(low, high));
    if (start >= t || Math.min(x + a, z + c, Math.max(low, high)) < Math.max(0, start)) continue;
    t = Math.max(0, start);
    obstacle = b;
    nx = start === x - a ? -Math.sign(ix) : 0;
    nz = !nx && start === z - c ? -Math.sign(iz) : 0;
    ny = nx || nz ? 0 : -Math.sign(iy);
  }
  return { t, obstacle, nx, ny, nz, x: origin.x + t * dir.x, y: origin.y + t * dir.y, z: origin.z + t * dir.z };
}

// Shoot through the reticle, not parallel to it. Test the muzzle line as well:
// an exposed camera on the right cannot shoot through the player's cover.
export function cast(walls, origin, dir, muzzle, targets, assist) {
  const wall = trace(walls, origin, dir);
  let best = wall.t,
    hit = wall;
  for (const actor of targets) {
    if (actor.hp <= 0) continue;
    if ((actor.x - muzzle.x) * dir.x + (actor.z - muzzle.z) * dir.z <= 0) continue;
    const x = actor.x - origin.x,
      z = actor.z - origin.z;
    const t = (x * dir.x + z * dir.z) / (1 - dir.y * dir.y);
    if (t < 0.2 || t > best + 0.17) continue;
    const y = origin.y + t * dir.y - (actor.crouch || 0);
    const side = Math.hypot(x - t * dir.x, z - t * dir.z);
    const width = y > 1.68 ? 0.185 : y > 0.85 ? 0.34 : 0.26;
    if (side > width + assist || y < 0.03 || y > 1.99 + assist) continue;
    const near = t - Math.sqrt(Math.max(0, width ** 2 - side ** 2));
    if (near >= best) continue;
    hit = { actor, head: y >= 1.68, x: actor.x, y: y + (actor.crouch || 0), z: actor.z };
    best = near;
  }
  const dx = hit.x - muzzle.x,
    dy = hit.y - muzzle.y,
    dz = hit.z - muzzle.z;
  const dist = Math.hypot(dx, dy, dz) || 0.001;
  const block = trace(walls, muzzle, { x: dx / dist, y: dy / dist, z: dz / dist }, dist);
  return block.t < dist - 0.02 ? block : hit;
}
