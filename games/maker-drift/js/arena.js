import { angle, clamp, clearance, dist2, height, mix, random, slope, spiceField, TAU } from './desert.js';

export const STEP = 1 / 60, ROUND = 90, PITCH = 2.72, RECHARGE = 4.5, RESPAWN = 1.85;
export const WAKE = 4.6, BREACH = 22, RADIUS = 3.7;
export const callsigns = ['Kadir', 'Safra', 'Zafir', 'Omri', 'Nahara', 'Tali', 'Azhar'];
export const SAMPLE = 1.45;
const HISTORY = 160;

// A distance-sampled spine doubles as the history of charged sand. Ring
// buffers avoid both per-tick allocations and stretching the worm on surge.
export function rider(name, bot = 0) {
  return {
    name, bot, seat: -bot, remote: false, score: 0, kills: 0, streak: 0, best: 0,
    length: 24, life: 0, by: 0, killerLife: 0, rises: 0, distance: 0, harvest: 0,
    brain: { steer: 0, dive: false, surge: false, next: 0 },
    track: Array.from({ length: HISTORY }, () => ({})),
  };
}
export function point(w, back) { return w.track[(w.index + HISTORY - back) % HISTORY]; }
function write(w, x, y, z, time, hot) {
  w.index = (w.index + 1) % HISTORY;
  w.count = Math.min(w.count + 1, HISTORY);
  const p = w.track[w.index];
  p.x = x; p.y = y; p.z = z; p.time = time; p.hot = hot; p.bank = w.bank;
}
export function place(w, x, z, yaw, grace = 2.7) {
  Object.assign(w, { x, z, yaw, y: height(x, z), speed: 24, vy: 0, air: 0, dead: 0,
    dive: 0, depth: 0, cooldown: 0, boost: false, energy: 1, bank: 0, shield: grace,
    shock: 0, kick: 0, index: 0, count: 0, offset: 0, jam: false, age: 0 });
  for (let n = 80; n >= 0; n--) {
    const px = x - Math.sin(yaw) * n * SAMPLE, pz = z + Math.cos(yaw) * n * SAMPLE;
    write(w, px, height(px, pz), pz, -100, false);
  }
  return w;
}
export function trace(w, time) {
  let p = point(w, 0);
  let d = Math.sqrt(dist2(w.x, w.z, p));
  const hot = !w.dive && w.air < 3 && w.age > 0.2;
  while (d >= SAMPLE) {
    const f = SAMPLE / d;
    write(w, mix(p.x, w.x, f), mix(p.y, w.y - w.depth, f), mix(p.z, w.z, f), time, hot);
    p = point(w, 0);
    d -= SAMPLE;
  }
  w.offset = d;
}
export function hotPoint(p, now) { return p.hot && now - p.time < WAKE; }
export function cutoff(world, w, x = w.x, z = w.z, radius = 4.5) {
  for (let i = 0; i < world.riders.length; i++) {
    const other = world.riders[i];
    if (other === w || other.dead || dist2(x, z, other) > 210 ** 2) continue;
    for (let n = 3; n < other.count; n++) {
      const p = point(other, n);
      if (world.time - p.time >= WAKE) break;
      if (p.hot && dist2(x, z, p) < radius * radius) return other;
    }
  }
  return null;
}
function award(world, w, target) {
  if (!w || w.dead || w.remote || w.life !== target.killerLife) return;
  w.kills++; w.streak++; w.best = Math.max(w.best, w.streak);
  const points = 200 + 50 * Math.min(w.streak - 1, 4);
  w.score += points;
  w.energy = 1;
  w.length = Math.min(40, w.length + 3);
  world.event('cut', w, target, points);
}
export function down(world, w, killer) {
  if (w.dead || w.shield || w.remote) return;
  w.life++; w.by = killer?.seat || 0; w.killerLife = w.by ? killer.life : 0;
  w.dead = RESPAWN; w.dive = w.shock = w.air = w.streak = 0; w.boost = false;
  world.event('down', w, killer);
  award(world, killer, w);
}
// Only a victim's own later snapshot (or the elected bot pilot's) can
// confirm a cut. A verdict for the previous life cannot pay after respawn.
export function confirm(world, other) {
  const killer = world.riders.find(w => w.seat && w.seat === other.by);
  world.event('down', other, killer);
  award(world, killer, other);
}
export function breach(world, w) {
  w.shock = 0.85; w.blastX = w.x; w.blastZ = w.z;
  let broken = 0;
  for (let i = 0; i < world.riders.length; i++) {
    const other = world.riders[i];
    if (other === w || other.dead) continue;
    let hit = false;
    for (let j = 0; j < other.count; j++) {
      const p = point(other, j);
      if (hotPoint(p, world.time) && dist2(w.x, w.z, p) < BREACH ** 2) {
        p.hot = false;
        hit = true;
      }
    }
    if (hit) broken++;
    const d = Math.sqrt(dist2(w.x, w.z, other));
    if (!other.remote && !other.dive && !other.shield && d < BREACH) {
      const side = Math.cos(other.yaw) * (other.x - w.x) + Math.sin(other.yaw) * (other.z - w.z);
      other.kick = (side < 0 ? -1 : 1) * (4.6 - d * 0.13);
      other.vy = Math.max(other.vy, 9); other.air = Math.max(0.1, other.air);
    }
  }
  if (!w.remote) w.score += broken * 50;
  world.event('breach', w, null, broken * 50);
}

// At contact inherit the tangent velocity. If the dune falls away faster
// than free fall, the head and then each following ring leave the surface.
export function move(world, w, input) {
  const dt = STEP;
  w.age += dt;
  w.shield = Math.max(0, w.shield - dt);
  w.cooldown = Math.max(0, w.cooldown - dt);
  w.shock = Math.max(0, w.shock - dt);
  if (!input.dive) w.jam = false;
  if (input.dive && !w.dive && !w.cooldown && !w.jam) {
    w.dive = dt; w.jam = true;
    world.event('dive', w);
  }
  if (w.dive) {
    w.dive += dt;
    if (w.dive >= 1.7 || (!input.dive && w.dive >= 0.58)) {
      w.dive = 0; w.rises++; w.cooldown = RECHARGE;
      w.air = 0.2; w.vy = 19; w.shield = Math.max(w.shield, 0.72);
      breach(world, w);
    }
  }
  w.depth = mix(w.depth, w.dive ? 7 : 0, w.dive ? 0.15 : 0.26);
  const boosting = !w.dive && !!input.surge && w.energy > (w.boost ? 0 : 0.16);
  if (boosting && !w.boost) world.event('surge', w);
  w.boost = boosting;
  w.energy = clamp(w.energy + dt * (w.boost ? -0.34 : 0.078));
  w.speed = mix(w.speed, w.boost ? 42 : w.dive ? 31 : 24, 0.084);
  w.bank = mix(w.bank, clamp(input.steer, -1, 1), 0.115);
  const grip = w.dive ? 1.68 : w.air > 1 ? 0.75 : w.boost ? 1.21 : 1.51;
  w.yaw = angle(w.yaw + (w.bank * grip * (0.76 + 0.24 * Math.abs(w.bank)) + w.kick) * dt);
  w.kick *= 0.92;
  const dx = Math.sin(w.yaw), dz = -Math.cos(w.yaw), travel = w.speed * dt;
  w.distance += travel;
  w.x += travel * dx; w.z += travel * dz;
  const ground = height(w.x, w.z);
  if (!w.air) w.vy = slope(w.x - dx * 1.8, w.z - dz * 1.8, dx, dz) * w.speed;
  w.vy -= 30 * dt;
  const above = w.y + w.vy * dt - ground;
  if (!w.dive && above > (w.air ? 0 : 0.036) && (w.air || w.vy > 1.5)) w.air = above;
  else {
    if (w.air && w.vy < -12) world.event('land', w);
    w.air = 0;
  }
  w.y = ground + w.air;
  trace(w, world.time);
}

function spawn(world, w) {
  let best = -1, x, z;
  for (let t = 0; t < 12; t++) {
    const a = world.rand() * TAU, r = 70 + world.rand() * 97;
    const px = Math.cos(a) * r, pz = Math.sin(a) * r;
    let room = clearance(px, pz);
    for (const o of world.riders) if (o !== w && !o.dead) room = Math.min(room, Math.sqrt(dist2(px, pz, o)));
    if (room > best) { best = room; x = px; z = pz; }
  }
  w.length = 24;
  place(w, x, z, Math.atan2(-x, z));
  world.event('spawn', w);
}

// Foragers favour low basins, interceptors aim ahead of another head, flankers
// offset the intercept. All three consider the turning radius and the next wake.
export function pilot(world, w) {
  const b = w.brain;
  if (world.time < b.next) return b;
  b.next = world.time + 0.115 + 0.025 * (w.bot % 4);
  const role = w.bot % 3, dx = Math.sin(w.yaw), dz = -Math.cos(w.yaw);
  let x = 0, z = 0, cost = 230;
  const lookX = w.x + 18 * dx, lookZ = w.z + 18 * dz;
  for (const o of world.riders) {
    if (o === w || o.dead || o.dive || o.shield > 1.8) continue;
    const lead = role === 1 ? 34 : 24, flank = role === 2 ? 18 : -4;
    const px = o.x + Math.sin(o.yaw) * lead + Math.cos(o.yaw) * flank;
    const pz = o.z - Math.cos(o.yaw) * lead + Math.sin(o.yaw) * flank;
    const d = Math.hypot(lookX - px, lookZ - pz) * (role ? 0.78 : 1.3) * (o.bot ? 1.09 : 0.86);
    if (d < cost) { cost = d; x = px; z = pz; }
  }
  if (!role || w.energy < 0.42 || cost > 95) {
    for (const p of world.spice) {
      if (p.ready > world.time) continue;
      const d = Math.sqrt(dist2(lookX, lookZ, p)) * (role ? 1.45 : 0.85);
      if (d < cost) { cost = d; x = p.x; z = p.z; }
    }
  }
  let turn = angle(Math.atan2(x - w.x, w.z - z) - w.yaw);
  const danger = clearance(w.x + 31 * dx, w.z + 31 * dz) < 15 || clearance(lookX, lookZ) < 10;
  const wake = !w.dive && !w.shield && cutoff(world, w, w.x + dx * 14, w.z + dz * 14, 7);
  if (danger || (wake && w.cooldown)) {
    const left = clearance(lookX + dz * 23, lookZ - dx * 23);
    const right = clearance(lookX - dz * 23, lookZ + dx * 23);
    turn = left > right ? -1.4 : 1.4;
  }
  b.dive = !!(w.dive ? w.dive < 0.7 + w.bot * 0.057 : wake && !w.cooldown && world.rand() < 0.74);
  b.surge = !danger && cost > 30 && Math.abs(turn) < 0.36 && w.energy > (w.boost ? 0.15 : 0.74);
  b.steer = clamp(turn * 1.65 + 0.12 * Math.sin(2 * world.time + w.bot), -1, 1);
  return b;
}

export function arena(event = () => {}, seed = 10191) {
  const me = place(rider('You'), 0, 98, 0);
  const start = [[28, 31, -1.37], [-52, 18, 1.23], [60, 63, -0.83], [-88, 105, 0.5],
    [84, -98, -2.3], [-25, -90, 2.9], [-150, -24, 1.68]];
  const bots = start.map((p, i) => place(rider(callsigns[i], i + 1), ...p, 1.5));
  return { me, bots, riders: [me, ...bots], spice: spiceField(), rand: random(seed), time: 0, event };
}
export function tick(world, keys) {
  world.time += STEP;
  for (const w of world.riders) {
    if (w.remote) { w.shock = Math.max(w.shock - STEP, 0); continue; }
    if (w.dead) {
      if ((w.dead -= STEP) <= 0) spawn(world, w);
      continue;
    }
    move(world, w, w.bot ? pilot(world, w) : keys);
    if (clearance(w.x, w.z) < 1.7) {
      // Rock extends underground. Protection is against cutoffs, not stone.
      w.shield = 0;
      down(world, w, null);
      continue;
    }
    if (w.dive) continue;
    if (w.air < 2.6 && !w.shield) {
      const killer = cutoff(world, w);
      if (killer) { down(world, w, killer); continue; }
    }
    for (const p of world.spice) {
      if (p.ready <= world.time && dist2(w.x, w.z, p) < 6.8 ** 2) {
        p.ready = world.time + 11;
        w.score += 25; w.harvest++;
        w.energy = clamp(w.energy + 0.36); w.length = Math.min(w.length + 1, 40);
        world.event('spice', w, null, 25);
      }
    }
  }
}
