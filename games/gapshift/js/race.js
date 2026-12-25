import { clamp, mix, smooth, block, sector, upcoming, slotFor, overlap, contact, ground, height,
  LIP, RUN, HEIGHT, KICK_HEIGHT, PERIOD, LANE, HALF, REACH, EDGE } from './course.js';
import { tricks, rotation, unsafe, comboName, comboScore } from '../../skyspine/js/race.js';
export { rotation, unsafe, comboName };
export const TICK = 1 / 120, TOP = 29;
export const score = r => Math.min(Number.MAX_SAFE_INTEGER, Math.floor(r.s * 10) + r.points);
export function racer() {
  return { s: 0, x: 0, vx: 0, v: 13, steer: 0, lean: 0, pitch: 0, air: 0, vy: 0, flight: 0, land: 0,
    crash: 0, reason: '', dust: 0, charge: 0, tuck: false, tow: false, armed: false, green: false,
    gate: upcoming(0), slot: null, launch: false, margin: 0, cleared: 0, slow: 0, flash: 0, boost: 0,
    flip: '', flipPhase: 0, queuedFlip: '', trick: '', phase: 0, lastTrick: '', queuedTrick: '', combo: [],
    points: 0, bank: 0, chain: 0, bonus: '', tunnel: false, time: 0 };
}
export function moveFor(r, k, flip) {
  const { steer = 0, stickY = 0 } = k;
  const vertical = Math.abs(stickY) > Math.abs(steer);
  const y = vertical ? stickY : 0, x = vertical ? 0 : steer;
  if (flip) return k.tuck || y < -0.4 ? 'frontflip' : x < -0.4 ? 'corkLeft' : x > 0.4 ? 'corkRight' : 'backflip';
  if (y < -0.4) return 'barspin';
  if (y > 0.4) return 'noHander';
  const moves = x < -0.4 ? ['tabletop', 'nacNac'] : x > 0.4 ? ['superman', 'noHander'] :
    ['tailwhip', 'barspin', 'tabletop', 'superman', 'noHander', 'nacNac'];
  return moves[(moves.indexOf(r.lastTrick) + 1) % moves.length];
}
// Short, flat launches need a tighter rotation than a high kicker. The two
// channels still have independent queues, held repeats and risky late taps.
function freestyle(r, k, dt) {
  const left = r.launch ? (r.gate.s + LIP - r.s) / r.v : (r.vy + Math.sqrt(r.vy ** 2 + 21.6 * r.air)) / 10.8;
  for (const flip of [true, false]) {
    const id = flip ? 'flip' : 'trick', queued = flip ? 'queuedFlip' : 'queuedTrick', p = flip ? 'flipPhase' : 'phase';
    const duration = name => tricks[name].duration * (r.launch ? Math.min(0.79, 12 / r.v) : 1);
    const tap = k[id + 'Tap'];
    if (tap) r[queued] = moveFor(r, tap === true ? k : tap, flip);
    if (!r[id] && (r[queued] || k[id])) {
      const next = r[queued] || moveFor(r, k, flip);
      if (r[queued] || left > duration(next)) {
        r[id] = next;
        r[queued] = '';
        r.combo.push(next);
        if (!flip) r.lastTrick = next;
      }
    }
    if (!r[id]) continue;
    if (r.launch && Math.abs(r.s - r.gate.s) < LANE + HALF) r.tunnel = true;
    r[p] += dt / duration(r[id]);
    if (r[p] >= 1) { r[p] = 0; r[id] = ''; }
  }
}
function clear(r) {
  r.flip = r.trick = r.queuedFlip = r.queuedTrick = '';
  r.phase = r.flipPhase = r.flight = r.vy = 0;
  r.combo.length = 0;
  r.launch = r.armed = r.tunnel = false;
}
function bail(r, why) {
  r.crash = 1;
  r.reason = why;
  r.wreckY = r.air;
  r.air = r.v = r.charge = r.slow = r.flash = 0;
  r.tow = r.tuck = r.green = false;
  clear(r);
}
function land(r) {
  if (unsafe(r)) return bail(r, 'Upside down');
  if (r.launch && Math.abs(r.x - r.gate.x) > r.gate.radius) return bail(r, 'Missed landing');
  if (r.flip && rotation(r.flipPhase) < 0.9) r.combo.splice(r.combo.lastIndexOf(r.flip), 1);
  if (r.trick && r.phase < 0.8) r.combo.splice(r.combo.lastIndexOf(r.trick), 1);
  const n = r.combo.length, stunt = r.tunnel && n;
  if (r.launch) r.cleared++;
  if (n || r.launch) {
    const mult = stunt ? 8 : r.launch ? 3 : 1;
    r.chain = mult * Math.max(1, n);
    r.bank = mult * (comboScore(r.combo) + (r.launch ? 500 + Math.round(r.margin * 1000) : 0));
    r.bonus = stunt ? 'Tunnel stunt' : n ? comboName(r.combo) : 'Threaded!';
    r.points += r.bank;
    r.boost = 1.65;
    r.v = Math.min(TOP, r.v + 2.7 + n * 0.65);
  }
  r.land = 1;
  clear(r);
}
function approach(r, k, clock, dt, d) {
  const g = r.gate;
  const canTow = d > LIP && d < 133 && !r.flight && !r.armed;
  r.tow = canTow && r.tuck;
  // Pick a globally scheduled crossing, not a private time offset. A tow
  // applies only positive power against the same passive rolling resistance.
  if (d > 36 && r.tow) {
    const eta = d / 22.5 + (22 - r.v) * 0.06;
    if (!r.slot || (d > 76 && (r.slot - clock < d / 28.1 || r.slot - clock > d / 15.5))) {
      r.slot = slotFor(g, clock, eta);
      // Account for the acceleration distance from a late hook-up. Don't
      // target an opening that requires instant terminal speed.
      if (r.slot - clock < (d + 1.2 * Math.max(0, 27 - r.v)) / 27) r.slot += PERIOD;
    }
  }
  if (!r.armed && !r.flight) {
    const need = d / Math.max(0.01, (r.slot ?? clock) - clock);
    const drag = Math.max(0, (r.v - 12) * (r.boost && !r.tow ? 0.28 : 0.85));
    const pull = clamp(drag + 3.3 * (clamp(need, 15.15, 27.8) - r.v), 0, 13.5);
    const power = r.tow ? pull : r.tuck ? 6.4 : 0;
    r.v = clamp(r.v + (power - drag) * dt, 12, TOP);
  }
  const arrival = overlap(g, clock + d / r.v, g.x);
  const clearance = REACH / r.v + EDGE / g.speed;
  r.green = (r.armed && !r.launch) || (canTow && d <= 15 + 19 * g.width && r.v >= 15 && arrival.margin > clearance);
  const lined = Math.abs(g.x - r.x) < g.radius;
  if (r.green && !r.armed && (k.jump || (r.tow && lined && (Math.abs(r.steer) > 0.045 || d < LIP + RUN)))) {
    r.armed = true;
    r.tow = false;
  }
}
// clock is the shared end-of-tick time in seconds. The truck clock never
// slows; only a rider who has exited the last slab gets a short landing hold.
export function step(r, k, clock) {
  if (r.crash) return;
  const dt = TICK * (r.slow > 0 ? 0.34 : 1);
  r.time += dt;
  r.slow = Math.max(0, r.slow - TICK);
  r.flash = Math.max(0, r.flash - TICK);
  r.boost = Math.max(0, r.boost - dt);
  r.land = Math.max(0, r.land - dt * 3.6);
  const prev = r.s, oldY = height(prev) + r.air, g = upcoming(prev);
  if (g !== r.gate) { r.gate = g; r.slot = null; r.green = r.armed = false; }
  const d = g.s - prev, c = block(sector(prev));
  r.tuck = !!k.tuck;
  r.steer = mix(r.steer, clamp(k.steer || 0, -1, 1), 12 * dt);
  r.lean = mix(r.lean, r.steer * 0.42, 8.5 * dt);
  r.vx = mix(r.vx, r.steer * (r.flight ? 0.88 : 4.8) - r.x * (d < 42 ? 0.05 : 0.55), dt * (r.flight ? 4 : 7));
  r.x += r.vx * dt;
  approach(r, k, clock - TICK, dt, d);
  r.s += r.v * dt;
  if (Math.abs(r.x) > 3.64) return bail(r, 'Off the road');
  const kicker = c.kicker && prev < c.kicker && r.s >= c.kicker && Math.abs(r.x) < 1.75;
  if (kicker && !r.flight) {
    r.vy = 10.35 + r.charge * 0.7;
    r.air = KICK_HEIGHT;
  } else if (d > LIP && g.s - r.s <= LIP) {
    if (Math.abs(r.x - g.x) > g.radius || r.flight) return bail(r, 'Missed ramp');
    if (r.v < 15) return bail(r, 'Too slow · Hold tuck');
    r.launch = true;
    r.green = r.tow = false;
    r.margin = Infinity;
  } else if (k.jump && !r.flight && !r.armed && !(c.kicker && c.kicker - prev > 0 && c.kicker - prev <= 7)) {
    // Inherit the rolling road's vertical velocity when leaving the ground.
    const grade = height(prev + 0.5) - height(prev - 0.5);
    r.vy = 4.4 + 2.4 * r.charge + grade * r.v;
  }
  const floor = ground(r.s, r.x);
  if (r.launch) {
    // Solve the ballistic arc between matched ramp lips with a fixed apex
    // below the canopy. dz/dt stays continuous across both lane boundaries.
    const t = (r.s - g.s + LIP) / (2 * LIP);
    r.air = HEIGHT + (r.armed ? 2.9 : 1.8) * t * (1 - t);
    r.flight += dt;
    r.pitch = (0.5 - t) * 0.41;
    const hit = contact(g, clock, r);
    if (hit) return bail(r, hit);
    if (prev < g.s && r.s >= g.s) {
      const at = clock - (r.s - g.s) / r.v;
      r.margin = overlap(g, at, r.x).margin;
      if (r.margin < 0) return bail(r, 'Missed window');
    }
    const exit = g.s + REACH;
    if (prev < exit && r.s >= exit) { r.slow = 0.46; r.flash = 0.36; }
    if (t >= 1) { r.air = floor; land(r); }
  } else if (r.flight || r.vy) {
    r.flight += dt;
    r.tow = false;
    r.vy -= 10.8 * dt;
    r.air = (kicker ? KICK_HEIGHT : oldY) + r.vy * dt - height(r.s);
    r.pitch = mix(r.pitch, clamp(r.vy * 0.045, -0.36, 0.6), dt * 10);
    if (r.air <= floor) { r.air = floor; land(r); }
  } else {
    r.air = floor;
    r.pitch = mix(r.pitch, floor ? (d < 0 ? -0.15 : 0.16) : -r.land * 0.18, dt * 17);
    if (d < LIP + RUN && d > LIP && !floor) return bail(r, 'Missed ramp');
  }
  if (r.crash) return;
  for (const b of c.bales) {
    if (r.air < 1.16 && Math.abs(r.s - b.s) < 0.89 && Math.abs(r.x - b.x) < 0.95) return bail(r, 'Hay bale');
  }
  if (r.flight) freestyle(r, k, dt);
  r.charge = r.tuck && !r.flight ? clamp(r.charge + dt / 0.7) : 0;
  r.dust = r.flight ? 0 : clamp(0.09 + Math.abs(r.steer) * 0.2 + r.land);
}
