import { clamp, mix, passAt, block, sector, upcoming, phase, contact, ground, height,
  LIP, HEIGHT, RAMP, KICK_HEIGHT, LANE, HALF, REACH, OPEN, clearance, COAST, DRAG_TIME } from './course.js';
import { tricks, rotation, unsafe, comboName, comboScore } from '../../skyspine/js/race.js';
import { tuning } from './tuning.js';
export { rotation, unsafe, comboName };
export const TICK = tuning.stepSec, TOP = 29;
export const score = r => Math.min(Number.MAX_SAFE_INTEGER, Math.floor(r.s * 10) + r.points);
export function racer(clock = 0) {
  return { s: 0, x: 0, vx: 0, v: 13, steer: 0, lean: 0, pitch: 0, air: 0, vy: 0, flight: 0, land: 0,
    crash: 0, reason: '', dust: 0, charge: 0, tuck: false, tow: false, armed: false, green: false,
    gate: approach(upcoming(0), clock, 0, 13, false), target: null, error: 0, pop: 0, coast: 0, drag: 0,
    launch: false, margin: 0, cleared: 0, slow: 0, flash: 0, boost: 0,
    flip: '', flipPhase: 0, queuedFlip: null, trick: '', phase: 0, lastTrick: '', queuedTrick: null, combo: [], release: null,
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
// Pause, blur and pointer cancellation discard wishes, not committed moves.
export function disarm(r, name) {
  if (!name || name === 'tuck') { r.tow = r.tuck = r.green = false; r.charge = 0; r.target = null; }
  if (!name || name === 'flip') r.queuedFlip = null;
  if (!name || name === 'trick') r.queuedTrick = null;
}

// Each channel can remember one tap through takeoff or recovery. Age it in
// real seconds even during the slow landing; only the move itself slows.
function freestyle(r, k, dt) {
  if (!r.flight && !k.flipTap && !k.trickTap && !r.queuedFlip && !r.queuedTrick) return;
  const left = r.launch ? (r.gate.s + LIP - r.s) / r.v : (r.vy + Math.sqrt(r.vy ** 2 + 21.6 * r.air)) / 10.8;
  for (const flip of [true, false]) {
    const id = flip ? 'flip' : 'trick', queued = flip ? 'queuedFlip' : 'queuedTrick', p = flip ? 'flipPhase' : 'phase';
    const duration = name => tricks[name].duration * (r.launch ? Math.min(0.79, 12 / r.v) : 1);
    const tap = k[id + 'Tap'];
    let wish = tuning.aerialBufferEnabled ? r[queued] : null;
    if (tap) wish = { move: moveFor(r, tap === true ? k : tap, flip), remainingSec: tuning.aerialBufferSec };
    else if (wish && (wish.remainingSec -= TICK) <= tuning.clockToleranceSec) wish = null;
    r[queued] = tuning.aerialBufferEnabled ? wish : null;
    if (!r.flight) continue;
    if (!r[id] && (wish || k[id])) {
      const next = wish?.move || moveFor(r, k, flip);
      // A deliberate tap commits; a hold only repeats with room to land.
      if (wish || left > duration(next)) {
        r[id] = next;
        r[queued] = null;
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
  r.flip = r.trick = '';
  r.queuedFlip = r.queuedTrick = null;
  r.phase = r.flipPhase = r.flight = r.vy = 0;
  r.combo.length = 0;
  r.launch = r.armed = r.tunnel = false;
  r.target = null;
  r.pop = r.coast = 0;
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
  if (r.launch && Math.abs(r.x - r.gate.x) >= RAMP) return bail(r, 'Missed landing');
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
  r.release = null;
  clear(r);
}
// Dropping out of the slipstream costs a third of the *actual* release
// speed over half a second. No clock or target enters the speed integrator.
function advance(r, dt) {
  if (r.flight) return r.v * dt;
  if (r.armed) {
    const t = Math.min(dt, r.coast), loss = r.drag * t;
    r.coast -= t;
    r.v -= loss;
    return r.v * dt + loss * t / 2;
  }
  if (r.tow) r.v += clamp(r.gate.tow - r.v, -4 * dt, 13.5 * dt);
  else {
    const drag = (r.v - 12) * (r.boost ? 0.28 : 0.85);
    r.v = clamp(r.v + ((r.tuck ? 6.4 : 0) - drag) * dt, 12, TOP);
  }
  return r.v * dt;
}
// Pick a single server-clock pass on approach, before the release. Account
// for the run-up to tow speed and leave room for a full coast before the lip.
// Never move the trucks in response to steering, releasing or missing green.
function approach(g, clock, s, v, tow) {
  const d = g.s - s;
  if (!tow) {
    const coast = (d - (v - 12) / 0.85) / 12;
    return { ...g, at: passAt(g, clock + coast - g.beat / 2) };
  }
  const dv = g.tow - v, runup = dv * Math.abs(dv) / (2 * (dv < 0 ? 4 : 13.5));
  const cruise = g.tow * COAST, rollout = DRAG_TIME * (g.tow + cruise) / 2;
  const last = clock + (d + runup - LIP - rollout) / g.tow + DRAG_TIME + LIP / cruise;
  return { ...g, at: passAt(g, last + clearance(g, cruise)) };
}
// Standing up earlier means more coasting, hence a *later* crossing.
// Forecast the full sweep of the bike through the two outer frames.
function signal(r, clock) {
  const g = r.gate, d = g.s - r.s;
  r.green = false;
  if (!r.tow || r.v !== g.tow || r.charge < 1) return;
  const cruise = r.v * COAST, rollout = DRAG_TIME * (r.v + cruise) / 2;
  const arrival = clock + DRAG_TIME + (d - rollout) / cruise;
  const margin = clearance(g, cruise);
  r.target = g.at;
  r.error = arrival - r.target;
  r.green = Math.abs(r.error) < margin;
}
// A single rate-limited steering response replaces two cascaded filters.
// Keep the pose separate from traction: a hard carve on the ramp shouldn't
// carry road-speed lateral drift through the narrow airborne corridor.
function steer(r, input, d, dt) {
  const center = d < tuning.towRangeM ? 0 : r.x * tuning.recenterPerSec;
  if (tuning.quickSteeringEnabled) {
    const reverse = r.steer * input < 0, easeOff = Math.abs(input) < Math.abs(r.steer);
    const sec = reverse ? tuning.steerReverseToZeroSec : easeOff ? tuning.steerStopSec : tuning.steerStartSec;
    r.steer += clamp(input - r.steer, -dt / sec, dt / sec);
    const speed = !r.flight ? tuning.steerSpeedMps : r.launch ? tuning.tunnelSteerSpeedMps : tuning.airSteerSpeedMps;
    r.vx = r.steer * speed - center;
  } else {
    r.steer = mix(r.steer, input, tuning.legacySteerPerSec * dt);
    const speed = r.flight ? tuning.airSteerSpeedMps : tuning.legacySteerMps;
    r.vx = mix(r.vx, r.steer * speed - center, dt * (r.flight ? tuning.legacyAirPerSec : tuning.legacyGroundPerSec));
  }
  r.lean = mix(r.lean, r.steer * tuning.leanRad, 1 - Math.exp(-tuning.leanResponsePerSec * dt));
  r.x += r.vx * dt;
}

// error is arrival time, not release time. Holding longer replaces coasting
// with faster towing, so a positive error means an EARLY release. Grade the
// actual signal once; this never changes the pass, impulse or collision test.
export function releaseVerdict(r) {
  if (!tuning.releaseFeedbackEnabled) return null;
  if (r.target === null) return { missed: true, label: 'Tow not ready' };
  const offsetSec = Math.abs(r.error) / (1 / COAST - 1);
  if (r.green) return { missed: false, label: offsetSec <= tuning.perfectReleaseHalfWidthSec ? 'Perfect release' : 'On time' };
  const missMs = Math.max(1, Math.round((offsetSec - r.gate.width / 2) * 1000));
  return { missed: true, label: `${missMs} ms ${r.error > 0 ? 'early' : 'late'}` };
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
  const prev = r.s, oldY = height(prev) + r.air, next = upcoming(prev), wasFlying = !!r.flight;
  if (next.index !== r.gate.index) {
    r.gate = approach(next, clock - TICK, prev, r.v, false);
    r.target = r.release = null; r.green = r.armed = false;
  }
  const d = next.s - prev, c = block(sector(prev));
  const before = Math.abs(d) < LIP ? { s: prev, x: r.x, air: r.air } : null;
  r.tuck = !!k.tuck;
  steer(r, clamp(k.steer || 0, -1, 1), d, dt);
  // One intentional release per tow, including on red. A full pop still
  // has to clear both frames; holding and re-pressing cannot re-aim it.
  if (k.jump && r.tow) {
    r.release = releaseVerdict(r);
    r.armed = true;
    r.pop = r.target !== null && Math.abs(r.error) < OPEN / (2 * next.speed) ? r.charge : 0;
    r.coast = DRAG_TIME;
    r.drag = r.v * (1 - COAST) / DRAG_TIME;
  }
  const towing = r.tuck && d > LIP && d < tuning.towRangeM && !r.flight && !r.armed;
  if (towing && !r.tow) r.gate = approach(next, clock - TICK, prev, r.v, true);
  r.tow = towing;
  const g = r.gate;
  r.s += advance(r, dt);
  if (Math.abs(r.x) > 3.64) return bail(r, 'Off the road');
  // On a free roll the preceding kicker and stunt boost can change the
  // approach time. Settle the pass once those are behind the rider.
  if (!r.armed && !r.tow && d > 60 && g.s - r.s <= 60) r.gate = approach(next, clock, r.s, r.v, false);
  const kicker = c.kicker && prev < c.kicker && r.s >= c.kicker && Math.abs(r.x) < 1.75;
  if (kicker && !r.flight) {
    r.vy = 10.35 + r.charge * 0.7;
    r.air = KICK_HEIGHT;
  } else if (d > LIP && g.s - r.s <= LIP) {
    r.launch = Math.abs(r.x - g.x) < RAMP && !r.flight;
    if (r.tow && tuning.releaseFeedbackEnabled) r.release = { missed: true, label: 'Held past the lip' };
    r.green = r.tow = false;
    // An unpopped fork absorbs most of the ramp. A charged rider gets
    // the ramp slope plus the stored spring impulse, not a fixed apex.
    if (r.launch) r.vy = 0.04 * r.v + r.pop * (0.12 * r.v + 1.88);
  } else if (k.jump && !r.flight && !r.armed && !(c.kicker && c.kicker - prev > 0 && c.kicker - prev <= 7)) {
    // Inherit the rolling road's vertical velocity when leaving the ground.
    const grade = height(prev + 0.5) - height(prev - 0.5);
    r.vy = 4.4 + 2.4 * r.charge + grade * r.v;
  }
  const floor = ground(r.s, r.x);
  if (r.launch) {
    const t = r.flight = (r.s - g.s + LIP) / r.v;
    r.air = Math.max(0, HEIGHT + r.vy * t - 5.4 * t * t);
    r.pitch = Math.atan((r.vy - 10.8 * t) / r.v);
    if (r.s >= g.s + LIP) {
      const lipTime = 2 * LIP / r.v;
      if (r.vy < 5.4 * lipTime) return bail(r, 'Ramp lip');
      if (r.air <= floor) { r.air = floor; land(r); }
    }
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
  }
  if (r.crash) return;
  // A missed ramp or a free hop still intersects both trucks. Never award
  // slow motion before the rear tyre has passed the second moving frame.
  if (before) {
    const hit = contact(g, clock, r, before, TICK);
    if (hit) return bail(r, hit);
    if (prev < g.s + REACH && r.s >= g.s + REACH) {
      if (!r.launch) return bail(r, 'Missed ramp');
      const at = clock - (r.s - g.s) / r.v, error = Math.abs(phase(g, at));
      if (error > OPEN / (2 * g.speed)) return bail(r, 'Missed window');
      r.margin = Math.max(0, clearance(g, r.v) - error);
      r.slow = 0.46; r.flash = tuning.flashSec;
    }
  }
  for (const b of c.bales) {
    if (r.air < 1.16 && Math.abs(r.s - b.s) < 0.89 && Math.abs(r.x - b.x) < 0.95) return bail(r, 'Hay bale');
  }
  if (r.flight || !wasFlying) freestyle(r, k, dt);
  r.charge = r.tuck && !r.flight && !r.armed ? clamp(r.charge + dt / 0.7) : 0;
  signal(r, clock);
  r.dust = r.flight ? 0 : clamp(0.09 + Math.abs(r.steer) * 0.2 + r.land);
}
