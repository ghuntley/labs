import { chunk, sector, track, scatter, clamp, mix, smooth, DESCENT, CHUNK } from './course.js';
import { tuning } from './tuning.js';

export const MAX_SPEED = 25, PUMP_ZONE = tuning.pumpZoneM;
const GRAVITY = 10.8, AIR_ACCEL = 0.55;
export const tricks = {
  backflip: { name: 'Backflip', duration: 0.92, points: 500, flip: true },
  frontflip: { name: 'Frontflip', duration: 0.92, points: 550, flip: true },
  corkLeft: { name: '360 Cork', duration: 1.02, points: 650, flip: true },
  corkRight: { name: 'Barrel Roll', duration: 0.88, points: 550, flip: true },
  tailwhip: { name: 'Tailwhip', duration: 0.62, points: 350 },
  barspin: { name: 'Barspin', duration: 0.48, points: 200 },
  tabletop: { name: 'Tabletop', duration: 0.55, points: 250 },
  superman: { name: 'Superman', duration: 0.68, points: 400 },
  noHander: { name: 'No-Hander', duration: 0.56, points: 275 },
  nacNac: { name: 'Nac-Nac', duration: 0.6, points: 325 },
};
const classics = ['tailwhip', 'barspin', 'tabletop', 'superman', 'noHander', 'nacNac'];
const leftMoves = ['tabletop', 'nacNac'], rightMoves = ['superman', 'noHander'];
// A small steering correction shouldn't change the intended aerial. Resolve
// diagonals on the dominant axis once, at the time of the press.
function direction({ steer = 0, stickY = 0 }) {
  if (Math.max(Math.abs(steer), Math.abs(stickY)) < 0.4) return '';
  if (Math.abs(stickY) > Math.abs(steer)) return stickY < 0 ? 'up' : 'down';
  return steer < 0 ? 'left' : 'right';
}
function flipFor(k) {
  const dir = direction(k);
  if (k.tuck || dir === 'up') return 'frontflip';
  return dir === 'left' ? 'corkLeft' : dir === 'right' ? 'corkRight' : 'backflip';
}
function trickFor(r, k) {
  const dir = direction(k);
  if (dir === 'up') return 'barspin';
  if (dir === 'down') return 'noHander';
  const pool = dir === 'left' ? leftMoves : dir === 'right' ? rightMoves : classics;
  return pool[(pool.indexOf(r.lastTrick) + 1) % pool.length];
}
// Ease the throw and catch without losing all angular speed between turns.
// Judge touchdown against this same curve, within 36 degrees of upright.
export const rotation = phase => mix(phase, smooth(0, 1, phase), 0.68);
export const unsafe = r => !!r.flip && Math.abs(rotation(r.flipPhase) - 0.5) < 0.4;
export const comboScore = combo => combo.length * combo.reduce((sum, id) => sum + tricks[id].points, 0);
export function comboName(combo) {
  const labels = [];
  for (const id of combo) {
    const name = tricks[id].name, previous = labels.indexOf(name);
    if (previous >= 0 && (id === 'backflip' || id === 'frontflip')) {
      labels.splice(previous, 1);
      labels.push(`Double ${name}`);
    } else labels.push(name);
  }
  return labels.slice(-2).join(' + ');
}

export function racer(s = 0) {
  return { s, x: 0, vx: 0, v: 10, lean: 0, pitch: 0, air: 0, vy: 0, crash: 0, immunity: 0,
    steer: 0, tuck: false, charge: 0, pump: 0, flight: 0, whip: 0, dust: 0, land: 0, peak: 0,
    flip: '', flipPhase: 0, queuedFlip: null, trick: '', phase: 0, queuedTrick: null, lastTrick: '', pumpGrace: null,
    combo: [], bank: 0, bankCount: 0,
    time: 0, style: 0, speedPoints: 0, falls: 0, jumps: 0, airtime: 0, bonus: '', flash: 0 };
}
// A cancelled touch disarms just its channel. Pause, blur and a fall drop
// all pending orders, but pausing never rewinds a move already in progress.
export function disarm(r, name) {
  if (!name || name === 'tuck') {
    r.tuck = false;
    r.charge = r.pump = 0;
    r.pumpGrace = null;
  }
  if (!name || name === 'flip') r.queuedFlip = null;
  if (!name || name === 'trick') r.queuedTrick = null;
}
export const pacers = () => [9, 22, -5].map((s, i) => Object.assign(racer(s), {
  name: ['Rook', 'Echo', 'Pip'][i], bot: true, color: [0, 2, 3][i],
}));
export function collision(r, p) {
  const c = chunk(sector(r.s));
  if (r.air) return '';
  if (c.wall && r.x < -1.7 && r.s > c.start + 4 && r.s < c.start + 34) return 'Limestone';
  if (p.gap) return 'Short landing';
  if (Math.abs(r.x) >= Math.min(p.edge - 0.08, 3.72)) return p.timber ? 'Missed deck' : 'Off the ridge';
  for (const [s, x] of c.rocks) if (Math.abs(s - r.s) < 0.42 && Math.abs(x - r.x) < 0.47) return 'Rock strike';
  for (const a of c.flock) if (Math.abs(a.s - r.s) < 0.5 && Math.abs(a.x + scatter(a, r.s) - r.x) < 0.56) return 'Sheep crossing';
  return '';
}
function award(r, text, points) {
  r.style += points;
  r.bonus = `${text} +${points}`;
  r.flash = 1.12;
}
// Auto-repeat only when there's room to catch the bike. A deliberate tap
// (including a re-tap during a move) commits even if touchdown is imminent.
function roomFor(r, id, dt) {
  const t = tricks[id].duration;
  // Match semi-implicit gravity and the small in-flight speed gain. Leave
  // a little margin for tick rounding and the speed cap.
  const travel = Math.min(MAX_SPEED * t, r.v * t + 0.5 * AIR_ACCEL * t * (t + dt));
  return track(r.s).y + r.air + r.vy * t - 0.5 * GRAVITY * t * (t + dt) > track(r.s + travel).y + 0.1;
}
// Only pre-launch orders expire on a clock. An explicit in-air re-tap
// still commits to the next move in that channel until touchdown.
function queueMove(r, previous, id) {
  if (!r.air && !tuning.aerialBufferEnabled) return null;
  if (id) return { id, untilSec: r.air ? Infinity : r.time + tuning.aerialBufferSec };
  return previous && r.time <= previous.untilSec + tuning.clockToleranceSec ? previous : null;
}
function freestyle(r, keys, dt) {
  // Resolve the direction on press, not at takeoff or when a thumb lifts.
  r.queuedFlip = queueMove(r, r.queuedFlip, keys.flipTap && flipFor(keys.flipTap));
  r.queuedTrick = queueMove(r, r.queuedTrick, keys.trickTap && trickFor(r, keys.trickTap));
  if (!r.air) return;
  if (!r.flip && (r.queuedFlip || keys.flip)) {
    const id = r.queuedFlip?.id || flipFor(keys);
    if (r.queuedFlip || !r.combo.length || roomFor(r, id, dt)) {
      r.flip = id;
      r.queuedFlip = null;
      r.combo.push(id);
    }
  }
  if (!r.trick && (r.queuedTrick || keys.trick)) {
    const id = r.queuedTrick?.id || trickFor(r, keys);
    if (r.queuedTrick || !r.combo.length || roomFor(r, id, dt)) {
      r.trick = r.lastTrick = id;
      r.queuedTrick = null;
      r.combo.push(id);
    }
  }
  if (r.flip) {
    r.flipPhase += dt / tricks[r.flip].duration;
    if (r.flipPhase >= 1) { r.flip = ''; r.flipPhase = 0; }
  }
  if (r.trick) {
    r.phase += dt / tricks[r.trick].duration;
    if (r.phase >= 1) { r.trick = ''; r.phase = 0; }
  }
}
function clearMoves(r) {
  r.flip = r.trick = '';
  r.queuedFlip = r.queuedTrick = null;
  r.flipPhase = r.phase = 0;
  r.combo.length = 0;
}
function land(r) {
  r.land = clamp(r.flight * 0.68);
  if (r.flight > 0.79) {
    const whip = r.whip > 0.24;
    award(r, whip ? 'Big air · Whip' : 'Big air', Math.round(150 * r.flight ** 2) + (whip ? 300 : 0));
  }
  // The two moves can finish in either order. Drop only unfinished entries.
  if (r.flip && rotation(r.flipPhase) < 0.9) r.combo.splice(r.combo.lastIndexOf(r.flip), 1);
  if (r.trick && r.phase < 0.8) r.combo.splice(r.combo.lastIndexOf(r.trick), 1);
  if (r.combo.length) {
    r.bank = comboScore(r.combo);
    r.bankCount = r.combo.length;
    r.style += r.bank;
    r.bonus = comboName(r.combo);
    r.flash = 1.35;
    r.v = Math.min(MAX_SPEED, r.v + 1.35 + 0.35 * (r.bankCount - 1));
  }
  clearMoves(r);
  r.flight = r.vy = r.whip = 0;
}
const pumpStrength = charge => mix(tuning.minPumpRatio, 1, smooth(0, 1, charge));
function suspension(r, prev, ground, next, jump, dt) {
  const c = chunk(sector(prev)), lip = c.lip;
  r.land = Math.max(0, r.land - dt * 3.2);
  // An early release still waits by distance, even on a slow approach.
  if (jump && !r.air) {
    if (prev < lip && lip - prev <= PUMP_ZONE) r.pump = Math.max(r.pump, pumpStrength(r.charge));
    else r.vy = ground.grade * r.v + 4.4 + 2.4 * smooth(0, 1, r.charge);
  } else if (jump && r.pumpGrace && tuning.latePumpEnabled) {
    // Add only the missed impulse. Never restart the arc, the combo or the
    // airtime clock. Grace is measured from the actual lip crossing below.
    r.v = Math.min(MAX_SPEED, r.v + r.pumpGrace.boostMps);
    r.vy += r.pumpGrace.liftMps;
    award(r, 'Perfect pump', tuning.pumpPoints);
  }
  if (jump || !r.tuck) r.pumpGrace = null;
  if (prev < lip && r.s >= lip) {
    if (r.pump) award(r, 'Perfect pump', tuning.pumpPoints);
    // A minimum roll-out clears the open deck even after a slow approach.
    const minSpeed = c.gap ? tuning.minGapRolloutMps : tuning.minRolloutMps;
    if (tuning.latePumpEnabled && r.tuck && !r.air && !r.pump) {
      const strength = pumpStrength(r.charge);
      const boostMps = clamp(r.v + strength * tuning.pumpBoostMps, minSpeed, MAX_SPEED) - Math.max(minSpeed, r.v);
      r.pumpGrace = { boostMps, liftMps: strength * tuning.pumpLiftMps - boostMps * DESCENT / CHUNK };
    }
    r.v = clamp(r.v + r.pump * tuning.pumpBoostMps, minSpeed, MAX_SPEED);
    r.vy = 7.35 + c.height * 0.56 + r.pump * tuning.pumpLiftMps - r.v * DESCENT / CHUNK;
    r.pump = 0;
    // Only the fraction past the lip is in free flight. A small initial
    // clearance keeps the last centimetres of uphill from eating the jump.
    dt = (r.s - lip) / r.v;
    ground = track(lip);
    r.air = Math.max(r.air, 0.06);
    r.jumps++;
  }
  if (r.vy || r.air) {
    // Integrate a ballistic WORLD height. The compact `air` pose is measured
    // relative to the same analytic trail on every client, including gaps.
    r.vy -= GRAVITY * dt;
    r.air = Math.max(0, r.air + (ground.y - next.y) + r.vy * dt);
    r.flight += dt;
    r.airtime += dt;
    r.whip += Math.abs(r.steer) * dt;
    if (r.bank) r.flash = r.bank = r.bankCount = 0;
  }
  if (!r.air || r.flight > tuning.pumpGraceSec + tuning.clockToleranceSec) r.pumpGrace = null;
  r.charge = r.tuck && !r.air && !jump ? clamp(r.charge + dt / tuning.tuckChargeSec) : 0;
  const target = r.air ? clamp(0.19 + (r.vy + r.v * 0.36) * 0.047 + (r.tuck ? -0.21 : 0), -0.38, 0.77) : -r.land * 0.25;
  r.pitch = mix(r.pitch, target, dt * 11);
}
// Fixed steps. Carve into the bend to keep the tyres on the packed line.
export function step(r, keys, dt) {
  r.time += dt;
  r.flash = Math.max(0, r.flash - dt);
  if (!r.flash) r.bank = r.bankCount = 0;
  if (r.crash) {
    r.crash = Math.max(0, r.crash - dt);
    if (!r.crash) {
      const { s, falls, time, style, speedPoints, jumps, peak, airtime } = r;
      Object.assign(r, racer(s), { falls, time, style, speedPoints, jumps, peak, airtime, v: 9, immunity: 1 });
    }
    return;
  }
  r.immunity = Math.max(0, r.immunity - dt);
  const p = track(r.s), prev = r.s;
  const steer = clamp(keys.steer || 0, -1, 1);
  const rough = smooth(p.width * 0.85, p.width * 1.42, Math.abs(r.x));
  const curve = Math.abs(p.bank), carve = Math.sign(p.bank) * steer;
  // On dirt and timber, drive the bars and tyres in parallel. Filtering the
  // bars and then filtering their output again made the bike coast sideways.
  const direct = tuning.quickCarveEnabled && !r.air;
  const responseSec = r.steer * steer < 0 ? tuning.carveReverseSec :
    Math.abs(steer) <= Math.abs(r.steer) ? tuning.carveStopSec : tuning.carveStartSec;
  const response = direct ? 1 - Math.exp(-Math.LN10 * dt / responseSec) : tuning.barResponsePerSec * dt;
  r.steer = mix(r.steer, steer, response);
  r.tuck = !!keys.tuck;
  const power = 3.8 - p.grade * 9.3 + (r.tuck ? 4.5 : 0);
  const grip = curve * mix(-4.3, 2.7, clamp(carve)) - rough * 12;
  const accel = r.air ? AIR_ACCEL : power + grip - r.v * r.v * 0.016;
  r.v = clamp(r.v + accel * dt, 5, MAX_SPEED);
  const force = clamp(p.curve, -0.072, 0.072) * r.v ** 2 * 0.31 * (1 - p.deck);
  const lateral = r.air ? r.steer * (r.flip || r.trick ? tuning.stuntSteerMps : tuning.airSteerMps) :
    (direct ? steer : r.steer) * tuning.carveSpeedMps - force * 0.12;
  const gripResponse = direct ? response : dt * (r.air ? tuning.airResponsePerSec : tuning.groundResponsePerSec);
  r.vx = mix(r.vx, lateral - r.x * mix(0.55, 0.08, Math.abs(steer)), gripResponse);
  r.x = clamp(r.x + r.vx * dt, -8, 8);
  r.s += r.v * dt;
  r.speedPoints += r.v * dt * smooth(13, MAX_SPEED, r.v) * 6;
  r.lean = mix(r.lean, clamp(p.bank * 0.8 + r.steer * 0.42, -0.88, 0.88), 8.5 * dt);
  const next = track(r.s);
  suspension(r, prev, p, next, keys.jump, dt);
  freestyle(r, keys, dt);
  // Check the actual landing surface before awarding any flight points.
  const bail = !r.air && unsafe(r);
  const hit = bail ? 'Bailed flip' : !r.immunity && collision(r, next);
  if (hit) {
    r.crash = 1.12;
    r.falls++;
    disarm(r);
    clearMoves(r);
    r.v = r.air = r.bank = r.bankCount = 0;
    r.bonus = hit;
  } else if (!r.air && r.flight) land(r);
  r.peak = Math.max(r.peak, r.v);
  r.dust = r.air || r.crash ? 0 : clamp(0.14 + curve + r.land);
}

// Pacers follow the same takeoffs as the player. Vary the chase distance so
// a tuck or a carved switchback can earn a pass, even hours into a ride.
export function pace(b, i, r, dt) {
  const prev = b.s, p = track(prev), gap = b.s - r.s;
  const target = [8, 19, -12][i] + 5 * Math.sin(b.s * 0.022 + i);
  const speed = [18.5, 19.6, 17.2][i] - Math.abs(p.bank) * 3.3;
  const pull = clamp((target - gap) * 0.72, -18, 10);
  b.v = mix(b.v, clamp(speed + pull, b.air ? 13 : 4, MAX_SPEED), dt * 1.65);
  b.x = 0.38 * Math.sin(b.s * 0.18 + i * 3) + smooth(6, 1, Math.abs(gap)) * (i % 2 ? -0.71 : 0.71);
  b.s += b.v * dt;
  b.lean = mix(b.lean, p.bank + 0.1 * Math.cos(b.s * 0.18 + i * 3), dt * 11);
  b.steer = b.air ? 0.72 : 0;
  b.tuck = Math.abs(p.bank) <= 0.52;
  const lip = chunk(sector(prev)).lip;
  suspension(b, prev, p, track(b.s), prev < lip - 2 && b.s >= lip - 2, dt);
  if (!b.air && b.flight) land(b);
  b.dust = b.air ? 0 : clamp(0.28 + Math.abs(p.bank) + b.land);
}
export const ordinal = n => n + (['', 'st', 'nd', 'rd'][n] || 'th');
export const rank = (r, riders) => 1 + riders.filter(o => o.s > r.s).length;
export const score = r => Math.min(Number.MAX_SAFE_INTEGER, Math.round(10 * r.s + r.speedPoints + r.style));
export const distance = s => s < 1000 ? `${Math.floor(s)} m` : `${(Math.floor(s) / 1000).toFixed(3)} km`;
export function records(old, r, ended) {
  // Classic sprint times and points aren't comparable to an endless ride.
  const classic = old.bestMs !== undefined ? old : old.classic;
  return { bestDistance: Math.max(old.bestDistance || 0, Math.floor(r.s)),
    bestScore: Math.max(old.bestMs !== undefined ? 0 : old.bestScore, score(r)),
    runs: Math.min(1_000_000, old.runs + Number(ended)), classic };
}
