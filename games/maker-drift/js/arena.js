import { angle, clamp, clearance, CONTACT, dist2, height, mix, random, slope, spiceField, TAU, WALL } from './desert.js';
import { tuning } from './tuning.js';

export const STEP = tuning.stepSec, ROUND = 90, PITCH = 2.72, RECHARGE = tuning.diveRechargeSec, RESPAWN = 1.85;
export const WAKE = 4.6, BREACH = 22, RADIUS = 3.7;
export const callsigns = ['Kadir', 'Safra', 'Zafir', 'Omri', 'Nahara', 'Tali', 'Azhar'];
export const SAMPLE = 1.45;
const HISTORY = 160;
// Only a human carving across a bot gets the extra shoulder of hot sand.
const CUT = 4.5, BOT_CUT = 5.7, BOT_SHOVE = 26, BOT_UNSEAT = 12;

// A distance-sampled spine doubles as the history of charged sand. Ring
// buffers avoid both per-tick allocations and stretching the worm on surge.
export function rider(name, bot = 0) {
  return {
    name, bot, seat: -bot, remote: false, score: 0, kills: 0, streak: 0, best: 0,
    length: 24, life: 0, by: 0, killerLife: 0, rises: 0, distance: 0, harvest: 0,
    brain: {},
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
// A cancelled pointer must not cancel an action on the other thumb.
export function clearActions(w, action) {
  if (!action || action === 'dive') w.diveHeld = w.diveQueued = w.jam = false;
  if (!action || action === 'surge') { w.surgeLeftSec = 0; w.boost = false; }
}
export function place(w, x, z, yaw, grace = 2.7) {
  clearActions(w);
  Object.assign(w, { x, z, yaw, y: height(x, z), speed: tuning.rideSpeedMPerSec, vy: 0, air: 0, dead: 0,
    dive: 0, depth: 0, cooldown: 0, energy: 1, bank: 0, shield: grace,
    shock: 0, kick: 0, shover: null, index: 0, count: 0, offset: 0, age: 0 });
  Object.assign(w.brain, { steer: 0, dive: false, surge: false, next: 0, react: 0 });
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
export function cutoff(world, w, x = w.x, z = w.z, radius) {
  for (let i = 0; i < world.riders.length; i++) {
    const other = world.riders[i];
    if (other === w || other.dead || dist2(x, z, other) > 210 ** 2) continue;
    const reach = radius ?? (w.bot && !other.bot ? BOT_CUT : CUT);
    for (let n = 3; n < other.count; n++) {
      const p = point(other, n);
      if (world.time - p.time >= WAKE) break;
      if (p.hot && dist2(x, z, p) < reach * reach) return other;
    }
  }
  return null;
}
function award(world, w, target) {
  // Seat zero is local-only: the wire verdict cannot encode its life count.
  if (!w || w.dead || w.remote || (w.seat && w.life !== target.killerLife)) return;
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
  w.dead = RESPAWN; w.dive = w.shock = w.air = w.streak = 0;
  clearActions(w);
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
// The HUD and the elected pilot use the same exposed-bot test. Remote
// targets may be highlighted, but only their pilot can award a knockout.
export function breachTarget(w, other) {
  return !w.bot && other.bot && !other.dead && !other.shield && !other.dive &&
    other.air < 2.6 && dist2(w.x, w.z, other) < BOT_UNSEAT ** 2;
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
    // Only the victim's pilot resolves the shove. Human riders keep the
    // original non-lethal impulse and wake-breaking radius on every client.
    if (other.remote || other.dive || other.shield) continue;
    const assist = other.bot && !w.bot, d = Math.sqrt(dist2(w.x, w.z, other));
    if (d >= (assist ? BOT_SHOVE : BREACH)) continue;
    if (assist) {
      other.shover = w; other.shoveLife = w.life; other.shoveUntil = world.time + 1.1;
      if (breachTarget(w, other)) { down(world, other, w); continue; }
    }
    const side = Math.cos(other.yaw) * (other.x - w.x) + Math.sin(other.yaw) * (other.z - w.z);
    other.kick = (side < 0 ? -1 : 1) * ((assist ? 5.9 : 4.6) - d * 0.13);
    other.vy = Math.max(other.vy, 9); other.air = Math.max(0.1, other.air);
  }
  if (!w.remote) w.score += broken * 50;
  world.event('breach', w, null, broken * 50);
}

// Split a reversal at neutral. Only the time left after unloading the
// outside hook can build the next bank, even on a long step.
export function carve(bank, target, dt, bot = false) {
  if (bot || !tuning.quickCarveEnabled) return mix(bank, target, 1 - Math.exp(-tuning.classicBankRatePerSec * dt));
  if (bank * target < 0) {
    const unload = Math.abs(bank) * tuning.bankReverseToCenterSec;
    if (dt < unload) return bank - Math.sign(bank) * dt / tuning.bankReverseToCenterSec;
    dt -= unload;
    bank = 0;
  }
  const duration = Math.abs(target) < Math.abs(bank) ? tuning.bankReleaseSec : tuning.bankStartSec;
  const step = dt / duration;
  return bank + clamp(target - bank, -step, step);
}

// Do not let subtraction residue cost an extra simulation step.
function remaining(seconds, dt) {
  return seconds <= dt + tuning.timeEpsilonSec ? 0 : seconds - dt;
}

function dive(world, w, input, dt) {
  // Cooldown is the queue's clock: admit one edge against the remaining
  // time *before* this step. A held button is still live intent, not a tap.
  const pressed = input.divePressed || (input.dive && !w.diveHeld);
  w.diveHeld = !!input.dive;
  if (pressed || !w.diveHeld) w.jam = false;
  if (pressed && !w.dive) {
    w.diveQueued = !w.bot && tuning.diveBufferEnabled && w.cooldown <= tuning.diveBufferSec + tuning.timeEpsilonSec;
  }
  w.cooldown = remaining(w.cooldown, dt);
  if (!w.dive && !w.cooldown && (pressed || w.diveQueued || (w.diveHeld && !w.jam))) {
    w.diveQueued = false;
    w.dive = dt;
    world.event('dive', w);
  } else if (w.dive) w.dive += dt;
  if (w.dive) {
    w.jam = w.diveHeld; // holding through an automatic breach cannot repeat
    if (w.dive + tuning.timeEpsilonSec >= (w.diveHeld ? tuning.diveMaxSec : tuning.diveMinSec)) {
      w.dive = 0; w.rises++; w.cooldown = RECHARGE;
      w.air = 0.2; w.vy = 19; w.shield = Math.max(w.shield, 0.72);
      breach(world, w);
    }
  }
  const depthRate = w.dive ? tuning.submergeRatePerSec : tuning.surfaceRatePerSec;
  w.depth = mix(w.depth, w.dive ? tuning.diveDepthM : 0, 1 - Math.exp(-depthRate * dt));
}

function surge(world, w, input, dt) {
  // A tap buys a short pulse at the normal burn rate. Never bank a denied
  // press, extend a pulse on repeat, or carry it through a dive.
  const ready = !w.dive && w.energy > (w.boost ? 0 : tuning.surgeStartChargeRatio);
  if (!ready || !tuning.surgeTapEnabled) w.surgeLeftSec = 0;
  else if (!w.bot && !w.boost && (input.surgePressed || input.surge)) w.surgeLeftSec = tuning.surgeMinSec;
  const boosting = ready && (!!input.surge || w.surgeLeftSec > 0);
  if (boosting && !w.boost) world.event('surge', w);
  w.boost = boosting;
  w.surgeLeftSec = remaining(w.surgeLeftSec, dt);
  w.energy = clamp(w.energy + dt * (boosting ? -tuning.surgeBurnRatioPerSec : tuning.surgeRefillRatioPerSec));
}

// At contact inherit the tangent velocity. If the dune falls away faster
// than free fall, the head and then each following ring leave the surface.
export function move(world, w, input) {
  const dt = STEP;
  w.age += dt;
  w.shield = Math.max(0, w.shield - dt);
  w.shock = Math.max(0, w.shock - dt);
  dive(world, w, input, dt);
  surge(world, w, input, dt);
  const speed = w.boost ? tuning.surgeSpeedMPerSec : w.dive ? tuning.diveSpeedMPerSec : tuning.rideSpeedMPerSec;
  w.speed = mix(w.speed, speed, 1 - Math.exp(-tuning.speedRatePerSec * dt));
  w.bank = carve(w.bank, clamp(input.steer, -1, 1), dt, w.bot);
  const grip = w.dive ? tuning.diveTurnRadPerSec : w.air > 1 ? tuning.airTurnRadPerSec :
    w.boost ? tuning.surgeTurnRadPerSec : tuning.rideTurnRadPerSec;
  w.yaw = angle(w.yaw + (w.bank * grip * (0.76 + 0.24 * Math.abs(w.bank)) + w.kick) * dt);
  w.kick *= Math.exp(-tuning.kickDecayPerSec * dt);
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
  // Rejoin the action, not a random empty kilometre of desert. Check both
  // the landing and the first 2.5 seconds of the approach for solid rock.
  const active = world.riders.filter(o => o !== w && !o.dead);
  const humans = active.filter(o => !o.bot), pack = humans.length ? humans : active;
  const focus = pack[Math.floor(world.rand() * pack.length)];
  const cx = focus ? focus.x * .8 : 0, cz = focus ? focus.z * .8 : 0;
  const start = world.rand() * TAU;
  let best = -Infinity, x, z;
  for (let t = 0; t < 16; t++) {
    const a = start + TAU * t / 16, r = 110 + world.rand() * 85;
    const dx = Math.cos(a), dz = Math.sin(a), px = cx + dx * r, pz = cz + dz * r;
    let room = Math.min(clearance(px, pz), clearance(px - dx * 30, pz - dz * 30), clearance(px - dx * 60, pz - dz * 60));
    for (const o of active) room = Math.min(room, Math.sqrt(dist2(px, pz, o)));
    if (room > best) { best = room; x = px; z = pz; }
  }
  w.length = 24;
  place(w, x, z, Math.atan2(cx - x, z - cz));
  world.event('spawn', w);
}

// Interceptors seek human riders; flankers also take nearby fights. Use
// thumpers as waypoints en route, allowing foragers the biggest detours.
function pursuit(world, w, dx, dz) {
  const role = w.bot % 3, lookX = w.x + 12 * dx, lookZ = w.z + 12 * dz;
  const preference = role === 1 ? WALL : role === 2 ? 60 : 25;
  let target, cost = Infinity;
  for (const o of world.riders) {
    if (o === w || o.dead || o.shield) continue;
    const d = Math.sqrt(dist2(lookX, lookZ, o)) + (o.bot ? preference : 0) + (o.dive ? 30 : 0);
    if (d < cost) { cost = d; target = o; }
  }
  const b = w.brain;
  b.x = b.z = 0;
  if (target) {
    // Approach alongside a fleeing rider instead of chasing its tail.
    const sin = Math.sin(target.yaw), cos = Math.cos(target.yaw);
    const side = (w.x - target.x) * cos + (w.z - target.z) * sin;
    const behind = (w.x - target.x) * sin - (w.z - target.z) * cos < -8;
    const lead = role === 1 ? 24 : 13, flank = (side < 0 ? -1 : 1) * (role === 2 ? 19 : behind ? 12 : -4);
    b.x = target.x + sin * lead + cos * flank;
    b.z = target.z - cos * lead + sin * flank;
  }
  const x = b.x, z = b.z, range = Math.hypot(x - lookX, z - lookZ);
  if (!role || w.energy < .42 || range > 95 || !target) {
    const bias = Math.hypot(w.x, w.z) > WALL - 85 ? .96 : role ? .82 : .58;
    let best = role ? 23 : 43;
    for (const p of world.spice) {
      if (p.ready > world.time) continue;
      const d = dist2(lookX, lookZ, p);
      if (d > 105 ** 2) continue;
      const detour = Math.sqrt(d) + bias * (Math.sqrt(dist2(x, z, p)) - range);
      if (detour < best) { best = detour; b.x = p.x; b.z = p.z; }
    }
  }
}

// Perception and input are separate: a rider must finish reacting to the
// last glimpse of the field, even when a new wake appears under its nose.
export function pilot(world, w) {
  const b = w.brain, now = world.time;
  if (b.react && now >= b.react) {
    b.steer = b.turn; b.surge = b.push; b.dive = b.duck; b.react = 0;
  }
  if (now < b.next) return b;
  const dx = Math.sin(w.yaw), dz = -Math.cos(w.yaw);
  pursuit(world, w, dx, dz);
  let turn = angle(Math.atan2(b.x - w.x, w.z - b.z) - w.yaw);
  const range = Math.hypot(b.x - w.x, b.z - w.z);
  const lookX = w.x + 19 * dx, lookZ = w.z + 19 * dz, ahead = 25 + .45 * w.speed;
  const danger = clearance(lookX, lookZ) < 12 || clearance(w.x + ahead * dx, w.z + ahead * dz) < 16;
  const committed = !danger && !w.dive && range < 95 && Math.abs(turn) < .5 && world.rand() < .26;
  const wake = !danger && !committed && !w.dive && !w.shield && cutoff(world, w, w.x + dx * 10, w.z + dz * 10, 4.7);
  b.duck = w.dive ? w.dive < .56 : !!wake && !w.cooldown && world.rand() < .32;
  if (danger || (wake && !b.duck)) {
    const left = clearance(lookX + dz * 23, lookZ - dx * 23);
    const right = clearance(lookX - dz * 23, lookZ + dx * 23);
    turn = left > right ? -1 : 1;
  }
  b.turn = clamp(turn * 1.08 + .13 * Math.sin(2 * now + w.bot), -.79, .79);
  b.push = !danger && !wake && range > 36 && Math.abs(turn) < .36 && w.energy > (w.boost ? .15 : .74);
  b.react = now + .17 + .1 * world.rand();
  b.next = b.react + .12 + .09 * world.rand() + (committed ? .36 : 0);
  return b;
}

export function arena(event = () => {}, seed = 10191) {
  const me = place(rider('You'), 0, 98, 0);
  const start = [[43, 20, -1.37], [-62, 23, 1.23], [94, 27, -0.83], [-174, 118, 0.94],
    [172, -138, -2.3], [-31, -202, 2.9], [-193, -49, 1.85]];
  const bots = start.map((p, i) => place(rider(callsigns[i], i + 1), ...p, 1.5));
  return { me, bots, riders: [me, ...bots], spice: spiceField(), rand: random(seed), time: 0, remainderSec: 0, event };
}

// A fast display may draw before a step; a slow one may need several.
// Consume edges only on the first simulated step, never on a draw.
export function advance(world, keys, dt) {
  world.remainderSec += dt;
  while (world.remainderSec + tuning.timeEpsilonSec >= STEP && world.time < ROUND) {
    tick(world, keys);
    keys.divePressed = keys.surgePressed = false;
    world.remainderSec = Math.max(0, world.remainderSec - STEP);
  }
}
export function tick(world, keys) {
  world.time += STEP;
  for (const w of world.riders) {
    if (w.remote) {
      w.shock = Math.max(w.shock - STEP, 0);
      w.cooldown = Math.max(w.cooldown - STEP, 0);
      continue;
    }
    if (w.dead) {
      if ((w.dead -= STEP) <= 0) spawn(world, w);
      continue;
    }
    move(world, w, w.bot ? pilot(world, w) : keys);
    if (clearance(w.x, w.z) < CONTACT) {
      // Rock extends underground. Protection is against cutoffs, not stone.
      w.shield = 0;
      const o = w.shover;
      const shoved = o && world.time < w.shoveUntil && o.life === w.shoveLife && world.riders.includes(o);
      down(world, w, shoved ? o : null);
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
