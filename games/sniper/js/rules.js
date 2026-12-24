// Metres, seconds, radians. +yaw looks right from -Z. The same parabola drives
// the live sweep, scope solution, flight camera and instant replay.
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const aim = (yaw, pitch) => ({
  x: Math.sin(yaw) * Math.cos(pitch),
  y: Math.sin(pitch),
  z: -Math.cos(yaw) * Math.cos(pitch),
});
export const eye = (a) => ({ x: a.x, y: a.y + 1.62 - (a.crouch ? 0.52 : 0), z: a.z });
export function random(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
export const speed = 680,
  gravity = 9.81,
  maxRange = 400;
export function offset(m, wind) {
  const t = m / speed;
  return { t, fall: (gravity * t * t) / 2, drift: wind * 1.5 * t * t };
}
export function point({ origin, yaw, pitch, wind }, m) {
  const dir = aim(yaw, pitch),
    { fall, drift } = offset(m, wind);
  return {
    x: origin.x + dir.x * m + drift * Math.cos(yaw),
    y: origin.y + dir.y * m - fall,
    z: origin.z + dir.z * m + drift * Math.sin(yaw),
  };
}
export const zones = ['', 'Headshot', 'Heart shot', 'Lung shot', 'Torso', 'Leg shot'];
export function hitZone(height, side, crouch = false) {
  const h = height + (crouch ? 0.52 : 0),
    x = Math.abs(side);
  if (height < 0 || x > 0.305 || h > 1.84) return 0;
  if (h > 1.505) return x <= 0.162 ? 1 : 0;
  if (h >= 1.15 && x <= 0.235) return side >= -0.058 && side <= 0.13 && h < 1.39 ? 2 : 3;
  return h > 0.79 ? 4 : x <= 0.23 ? 5 : 0;
}
export const damage = (zone, m) => (zone === 5 ? 55 : zone === 4 && m < 100 ? 75 : 100);
export const xray = ({ zone, m, pvp }) => zone > 0 && (zone <= 3 || m >= 100 || pvp);
export const caption = (shot) =>
  `${shot.pvp ? 'Sniper duel' : shot.zone === 4 ? 'Kill shot' : zones[shot.zone]} · ${shot.m} m`;
export function pose(a) {
  const { x, y, z, yaw, pitch, crouch, scope, sniper, seat, stride, kick } = a;
  return { x, y, z, yaw, pitch, crouch, scope, sniper, seat, stride, kick };
}
export function recordShot(shot, target, zone, range, poseTime = 0) {
  // Never retain a live rig, mutable bullet or room member in the replay.
  const { origin, yaw, pitch, wind, shotId } = shot;
  return {
    origin: { ...origin },
    yaw,
    pitch,
    wind,
    shotId,
    target: pose(target),
    poseTime,
    pvp: !!target.seat,
    zone,
    range,
    m: Math.max(1, Math.round(range)),
    seed: (shotId * 379 + Math.round(range * 1337)) >>> 0,
  };
}
export class Replay {
  last = null;
  store(shot) {
    this.last = this.copy(shot);
  }
  read() {
    return this.last && this.copy(this.last);
  }
  copy(shot) {
    return { ...shot, origin: { ...shot.origin }, target: { ...shot.target } };
  }
}
// Finite line segment / AABB slab intersection. A return value of 1 is clear.
export function blockFraction(a, b, solids, pad = 0) {
  const dx = b.x - a.x || 1e-10,
    dy = b.y - a.y || 1e-10,
    dz = b.z - a.z || 1e-10;
  let best = 1;
  for (const s of solids) {
    const x1 = (s.x1 - pad - a.x) / dx,
      x2 = (s.x2 + pad - a.x) / dx;
    const z1 = (s.z1 - pad - a.z) / dz,
      z2 = (s.z2 + pad - a.z) / dz;
    const lo = Math.max(0, Math.min(x1, x2), Math.min(z1, z2));
    const hi = Math.min(best, Math.max(x1, x2), Math.max(z1, z2));
    if (lo >= hi) continue;
    const y1 = (s.y1 - pad - a.y) / dy,
      y2 = (s.y2 + pad - a.y) / dy;
    const near = Math.max(lo, Math.min(y1, y2));
    if (near < Math.min(hi, Math.max(y1, y2))) best = near;
  }
  return best;
}
// Resolve within each step, including a fast close crossing and the target
// behind a nearer parapet. Distance along the horizontal ray avoids pitch bias.
export function sweep(shot, start, end, targets, solids) {
  for (let m = start; m < end; m += 8) {
    const next = Math.min(end, m + 8),
      a = point(shot, m),
      b = point(shot, next);
    const wall = blockFraction(a, b, solids),
      dx = b.x - a.x,
      dz = b.z - a.z;
    let result = wall < 1 ? { range: m + wall * (next - m) } : null;
    let closest = wall;
    for (const t of targets) {
      if (t.hp <= 0) continue;
      const f = ((t.x - a.x) * dx + (t.z - a.z) * dz) / (dx * dx + dz * dz);
      if (f < 0 || f >= closest) continue;
      const h = a.y + (b.y - a.y) * f - t.y;
      const side = ((a.x - t.x) * -dz + (a.z - t.z) * dx) / Math.hypot(dx, dz);
      const zone = t.barrel ? +(Math.abs(side) <= 0.44 && h >= 0 && h <= 1.22) : hitZone(h, side, t.crouch);
      if (!zone) continue;
      closest = f;
      result = { target: t, zone, range: m + f * (next - m) };
    }
    if (result) return result;
  }
  return null;
}
export function sightRange(origin, yaw, pitch, targets, solids) {
  const ray = { origin, yaw, pitch, wind: 0 },
    dir = aim(yaw, pitch);
  const far = point(ray, maxRange);
  far.y = origin.y + dir.y * maxRange;
  let range = maxRange * blockFraction(origin, far, solids);
  for (const t of targets) {
    if (t.hp <= 0) continue;
    const dx = t.x - origin.x,
      dz = t.z - origin.z;
    const m = (dx * dir.x + dz * dir.z) / (1 - dir.y ** 2);
    if (m < 0 || m > range) continue;
    const h = origin.y + m * dir.y - t.y;
    if (Math.hypot(dx - dir.x * m, dz - dir.z * m) <= 0.65 && h >= -0.4 && h < 2.6) range = m;
  }
  return range;
}
export function chooseSpawn(spots, threats, seat = 1, life = 0, walls = []) {
  let best = -Infinity,
    choice;
  for (let i = 0; i < spots.length; i++) {
    const s = spots[(i + seat - 1 + life) % spots.length];
    let score = -i * 0.08;
    for (const t of threats) {
      if (t.hp <= 0) continue;
      const d = distance(t, s);
      const visible = blockFraction(eye(t), eye(s), walls) >= 1;
      const facing = Math.abs(angle(Math.atan2(s.x - t.x, t.z - s.z) - t.yaw)) < 0.4;
      score -= Math.max(0, 90 - d) + (visible ? (facing ? 80 : 20) : 0) + (d < 20 ? 500 : 0);
    }
    if (score > best) {
      best = score;
      choice = s;
    }
  }
  return choice;
}
export function snapshot(p) {
  const q = (n) => Math.round(n * 100);
  return {
    x: q(p.x),
    y: q(p.y),
    z: q(p.z),
    yaw: Math.round(angle(p.yaw) * 1000),
    pitch: Math.round(p.pitch * 1000),
    crouch: p.crouch,
    scope: p.scope,
    shield: p.shield > 0,
    hp: p.hp,
    kills: p.kills,
    life: p.life,
    death: p.death,
  };
}
export function decode(state) {
  return {
    ...state,
    x: state.x / 100,
    y: state.y / 100,
    z: state.z / 100,
    yaw: state.yaw / 1000,
    pitch: state.pitch / 1000,
  };
}
export function acceptsHit(p, seat, event, sender) {
  return p.hp > 0 && !p.shield && sender !== seat && event.target === seat && event.life === p.life && event.zone > 0;
}
export function confirms(prev, next, seat, shot) {
  const v = next.death;
  return !!(
    prev &&
    shot &&
    next.life > prev.life &&
    v?.by === seat &&
    v.shot === shot.shotId &&
    v.zone === shot.zone &&
    v.m === shot.m &&
    next.life === shot.life + 1
  );
}
