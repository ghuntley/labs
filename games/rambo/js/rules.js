import { tuning } from './tuning.js';

// Metres, seconds, radians. Zero yaw faces north (-Z), clockwise is positive.
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
export const range = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const tier = metres => (metres < 6 ? 2 : metres <= 12 ? 1 : 0);
export const SAW = 2;
export const SHIELD_TIME = 2.8;
export const CLEAR_RADIUS = 4.5;
export const guns = [
  { name: 'M60', mag: 100, reload: 2.65, interval: tuning.m60IntervalSec, pellets: 1, damage: 36, spread: 0.014 },
  { name: '12-Gauge', mag: 8, reload: 2.1, interval: tuning.pumpIntervalSec, pellets: 12, damage: 23, spread: 0.093 },
  // One event per sweep, leaving room for the SDK's 10 motion samples/s.
  { name: 'Chainsaw', mag: Infinity, interval: tuning.sawIntervalSec, damage: 28, reach: 2.25, cone: 0.72 },
];
export function weaponIndex(current, command) {
  if (command >= 0) return command;
  return (current + (command === -1 ? 1 : -1) + guns.length) % guns.length;
}
export const spawns = [
  [0, 12, 0],
  [0.64, -3, Math.PI],
  [-17, 2, 1.57],
  [17, 2, -1.57],
  [-7, -12, 2.68],
  [17, 13, -0.95],
  [-13, 14, 0.78],
  [9, -12, -2.56],
  [-17, -9, 2.2],
  [-11, -5.6, 1.35],
  [-11, 5.5, 1.25],
  [-5, 13.7, 0.32],
  [1, -12, Math.PI],
  [17, -3.6, -1.25],
  [8.5, 5, -0.31],
  [12, 13.6, -0.85],
];

export function sight(walls, from, to, height = 1.44, pad = 0) {
  const t = range(from, to) || 0.01;
  const d = { x: (to.x - from.x) / t, y: 0, z: (to.z - from.z) / t };
  return !trace(walls, { x: from.x, y: height, z: from.z }, d, t, pad).obstacle;
}
const forward = (a, b) => (b.x - a.x) * Math.sin(a.yaw) - (b.z - a.z) * Math.cos(a.yaw);

// Rotate ties by stable seat, but never privilege a contested start. Cover
// matters even against somebody facing away; a lined-up shot costs more.
export function spawnPoint(seat, deaths, threats, walls = [], deathSpot) {
  const living = threats.filter(a => a.hp == null || a.hp > 0);
  let best, high = -Infinity;
  for (let i = 0; i < spawns.length; i++) {
    const candidate = spawns[(seat - 1 + deaths + i) % spawns.length];
    const [x, z] = candidate, point = { x, z };
    let nearest = 60, risk = 0;
    for (const a of living) {
      const d = range(a, point);
      nearest = Math.min(nearest, d);
      if (!sight(walls, a, point)) continue;
      const cone = a.w === SAW ? guns[SAW].cone : a.w === 1 ? 0.85 : 0.94;
      risk += 11;
      if (forward(a, point) >= cone * d && (a.w !== SAW || d < CLEAR_RADIUS))
        risk += a.wind > 0 || a.flash > 0 || a.rev > 0 ? 35 : 20;
    }
    if (deathSpot && range(deathSpot, point) < 3) risk += 24;
    // Don't pick a point on top of a camper, even behind perfect cover.
    const score = nearest - risk - (nearest < CLEAR_RADIUS ? 1000 + (CLEAR_RADIUS - nearest) * 30 : 0);
    if (score > high) {
      best = candidate;
      high = score;
    }
  }
  return best;
}

// Prefer the authored entries, then open navigation cells. Never fall back
// to an unsafe entry, even when a full yard squeezes the wave.
export function wavePositions(count, players, entries, open) {
  const result = [];
  const safe = point => players.every(a => {
    const d = range(a, point);
    return a.hp <= 0 || (d >= 6 && (d >= 11 || forward(a, point) >= -0.5 * d));
  });
  function add(point) {
    if (safe(point) && result.every(other => range(point, other) >= 2.5)) result.push(point);
    return result.length === count;
  }
  for (const [x, z] of entries) if (add({ x, z })) return result;
  for (const point of open) if (add(point)) break;
  return result;
}

// Only push actors owned by this simulation. Small collision steps prevent
// clearing through thin barriers; cancel a mercenary's telegraphed shot.
export function repel(actor, source, walls, distance) {
  const d = range(actor, source);
  const x = d ? (actor.x - source.x) / d : -Math.sin(actor.yaw ?? 0);
  const z = d ? (actor.z - source.z) / d : Math.cos(actor.yaw ?? 0);
  for (let left = distance; left > 0; left -= 0.2) {
    const step = Math.min(0.2, left);
    move(actor, x * step, z * step, walls);
  }
  actor.wind = 0;
  actor.stagger = 0.42;
}
export function clearSpawn(source, actors, walls) {
  for (const a of actors) {
    const d = range(a, source);
    if (a === source || !a.hp || a.shield > 0 || d >= CLEAR_RADIUS || !sight(walls, source, a)) continue;
    repel(a, source, walls, Math.min(3.2, CLEAR_RADIUS - d + 0.6));
  }
}

export function guardZone(a, dt, walls) {
  const zone = spawns.find(([x, z]) => Math.hypot(a.x - x, a.z - z) < 1.6);
  a.camp = zone && !a.shield ? (a.camp || 0) + dt : 0;
  if (a.camp < 7) return false;
  a.camp = 0;
  repel(a, { x: zone[0], z: zone[1] }, walls, 2.4);
  return true;
}

// Sweep the blade from the body, not the offset camera. Reject even a
// narrow obstruction between the two bodies, including waist-high cover.
export function sawTargets(player, targets, walls) {
  const spec = guns[SAW];
  return targets.filter(a => {
    const d = range(player, a);
    return a.hp > 0 && d <= spec.reach && forward(player, a) >= d * spec.cone && sight(walls, player, a, 1, 0.08);
  });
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
export const points = (distance, head, pvp, w) =>
  (pvp ? 300 : 100) + tier(distance) * 50 + (head ? 50 : 0) + (w === SAW ? 50 : 0);
export function snapshot(p) {
  return {
    x: Math.round(p.x * 100),
    z: Math.round(p.z * 100),
    yaw: Math.round(angle(p.yaw) * 1000),
    w: p.w,
    shield: Math.ceil((p.shield || 0) * 1000),
    rev: p.rev > 0,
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
