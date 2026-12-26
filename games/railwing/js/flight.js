import { birdContact, corridor, obstruction, windAt } from './corridor.js';
import { tuning } from './tuning.js';

// Metres, seconds, radians. s is measured *on the train*, from its rear sill,
// h from the tyres to the deck. No wall time or render coordinates in a pose.
export const STEP = 1 / 120, LENGTH = 96, WIDTH = 3.4, DECK = 4.12, CLEARANCE = .69;
export const MIN_ROLL = tuning.boost.minRollM, FLARE_HEIGHT = tuning.flare.heightM;
export const CAMS = ['chase', 'tail', 'wheel', 'side'];
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(v, b));
export const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);

// A late join must be able to reconstruct the integral through every gear
// change. In public play the dispatcher, not any one pilot, sets the pace.
export function timetable(seconds) {
  const t = Math.max(0, seconds), wave = Math.min(8, Math.floor(t / 18));
  const speed = 27 + 2 * wave;
  return { speed, distance: 18 * wave * (26 + wave) + (t - wave * 18) * speed };
}
export const soloSpeed = leg => 27 + 2 * Math.min(8, leg);
export const trim = f => 50 + Math.min(16, f.passes * 2);
export const matched = f => f.v >= 2 && f.v <= 9.5;
export const ready = f => f.phase === 'roll' && f.roll >= MIN_ROLL && f.age >= tuning.boost.settleSec;
export const multiplier = f => 1 + Math.min(4, Math.floor(f.precision / 12));
export function approach(passes = 0, score = 0, clock = 0, combo = 1) {
  const sign = passes % 2 ? -1 : 1, x = sign * 3.3, s = -32;
  const course = corridor(passes, clock);
  // Introduce the bridge on a matched glide. At 13 m/s even an immediate
  // throttle cut to trim could put the prop in the first V.
  const entry = passes === 1 || passes === 2;
  return { phase: 'air', passes, score, age: 0, s, h: 9.6, x,
    v: entry ? 8 : 13, vx: -sign * .8, vy: -1.15, bank: sign * .15, pitch: -.04,
    throttle: trim({ passes }) + (entry ? 2 : passes ? 19 : 0),
    roll: 0, precision: 0, wind: windAt(course, x, s), bounce: 0, bounces: 0, reason: '', impact: false,
    award: 0, flaring: false, boost: 0, skim: 0, sputter: 0, kick: 0,
    actionHeld: false, bufferUntilSec: 0, flareUntilSec: 0, rudderMps: 0,
    course, encounters: [], gates: [], combo, style: 0, time: 0, effects: [] };
}
// Only the bank from previous passes survives a retry, never this pass's
// provisional climb award, style chain, controls or collision history.
export function retry(f, clock = 0) {
  return approach(f.course.leg, f.phase === 'climb' ? f.score - f.award : f.score, clock);
}
export function drones(f) {
  if (!f.passes || f.phase !== 'air') return [];
  const side = f.passes % 2 ? -1 : 1, t = f.course.clock;
  const list = [{ x: side * (5.8 + 2.5 * Math.cos(t * 1.38)), h: 9.9 + Math.sin(t * 2), s: -11 }];
  if (f.passes >= 3) list.push({ x: -side * (4.6 + 2 * Math.cos(t * 1.6)), h: 6.9, s: 4 });
  if (f.passes >= 6) list.push({ x: 2 * Math.sin(t * 1.8), h: 4.6, s: 14 });
  return list;
}
export function clearActions(f) {
  f.actionHeld = f.flaring = false;
  f.bufferUntilSec = f.flareUntilSec = f.boost = 0;
}
// Only a new press can extend the window. A held button still works after
// it expires, but releasing a long hold doesn't leave a fresh tap behind.
function sampleTap(f, input, startSec, wasReady) {
  const pressed = input.actionPressed || (input.action && !f.actionHeld);
  f.actionHeld = !!input.action;
  const rolling = f.phase === 'roll', pattern = rolling ? tuning.boost : tuning.flare;
  if (pressed) f.bufferUntilSec = startSec + pattern.bufferSec;
  // Flare checks height before integration; roll distance crosses at the end.
  const checkSec = rolling && !wasReady ? f.time : startSec;
  if (!pattern.enabled || checkSec > f.bufferUntilSec) f.bufferUntilSec = 0;
  return pressed || f.bufferUntilSec > 0;
}
function fail(f, reason, impact = false) {
  clearActions(f);
  if (f.phase === 'climb') {
    f.score -= f.award; f.award = 0; f.passes = f.course.leg;
  }
  f.phase = 'out'; f.reason = reason; f.age = 0; f.impact = impact;
  return 'out';
}
// Short, simulation-timed events are also the render seeds. Seeking a film
// through a touchdown or a burst never depends on the last frame drawn.
function effect(f, kind, at = f, points = 0) {
  const { x, h, s } = at;
  f.effects = [...f.effects, { kind, x, h, s, points, at: f.time }];
}
function bonus(f, kind, base, at) {
  const points = kind === 'near' ? base : base * f.combo;
  if (f.phase === 'climb') {
    f.score += points;
    f.award += points;
  } else f.style += points; // Still at risk until rotation.
  f.combo = Math.min(5, f.combo + 1);
  effect(f, kind, at, points);
}
function gates(f, lastS) {
  f.course.rings.forEach((ring, i) => {
    if (f.gates[i] !== undefined || lastS > ring.s || f.s < ring.s) return;
    const error = Math.hypot(ring.x - f.x, ring.h - f.h - 1.4);
    const through = f.phase === (ring.climb ? 'climb' : 'air') && error < ring.radius * .62;
    f.gates[i] = through;
    if (!through) { f.combo = 1; return; }
    const fast = f.v > (ring.climb ? 18 : 9) && error < 1.5;
    bonus(f, fast ? 'speed' : ring.climb ? 'climb' : 'ring', fast ? 125 : 100, ring);
  });
}
function birds(f, lastS) {
  for (const [i, flock] of f.course.flocks.entries()) {
    if (lastS < flock.s - 12 && f.s >= flock.s - 12) effect(f, 'flock');
    if (f.s < flock.s - 2.7 || f.encounters[i] === 'hit' || f.encounters[i] === 'clear') continue;
    if (f.s > flock.end + 1) {
      if (f.encounters[i] === 'near') bonus(f, 'near', 150);
      f.encounters[i] = 'clear';
      continue;
    }
    for (const b of flock.birds) {
      const contact = birdContact(f, b);
      if (!contact) continue;
      if (contact === 'near') { f.encounters[i] = 'near'; continue; }
      f.encounters[i] = 'hit';
      effect(f, 'strike', b);
      f.combo = 1; f.sputter = 1.55;
      f.kick = (b.x > f.x ? -1 : 1) * 3.8;
      f.vx = clamp(f.vx + f.kick * .6, -10, 10); f.vy = Math.max(-5, f.vy - 1.25);
      f.bank = clamp(f.bank - f.kick * .066, -.55, .55);
      if (contact === 'core' && f.h < 7.5) return fail(f, 'Bird strike', true);
      break;
    }
  }
}
// Keep checking crossings across phase changes. A flock can straddle the
// touchdown point and the first high car can catch a late rotation.
function crossings(f, lastS) {
  const crash = obstruction(f, f.course);
  if (crash) return fail(f, crash, true);
  const bridge = f.course.gantry;
  if (bridge && lastS < bridge.s && f.s >= bridge.s) effect(f, 'gantry');
  gates(f, lastS);
  if (f.phase !== 'climb') return birds(f, lastS);
}
function land(f) {
  // Don't replay a flare on the rebound or turn it into a boost request.
  f.bufferUntilSec = f.flareUntilSec = 0;
  if (f.s < 0) return fail(f, 'Short of the deck');
  if (Math.abs(f.x) > CLEARANCE) return fail(f, 'Wheel off the edge');
  if (f.v < 2) return fail(f, 'Train outran you');
  if (f.vy < -3 || Math.abs(f.bank) > .27) return fail(f, 'Hard landing');
  if (f.vy < -1.95 || f.v > 9.5 || Math.abs(f.vx) > 1.25) {
    if (f.bounces++ || f.v > 13) return fail(f, 'Too fast on contact');
    f.vy = 2.1; f.h = .03; f.bounce = .85; f.combo = 1;
    return 'bounce';
  }
  if (f.flaring && f.vy > -.8 && !f.bounces) bonus(f, 'greaser', 80);
  f.award = Math.round(150 * (1 - Math.abs(f.x)) + 50 * clamp(1 + f.vy / 2));
  f.phase = 'roll'; f.age = f.h = f.vy = 0; f.flaring = false;
  return 'touch';
}
function rudderLimit(f) {
  const tune = tuning.steering;
  return f.phase === 'roll' ? tune.deckMaxMps : mix(tune.lowMaxMps, tune.airMaxMps, clamp(f.h / tune.fullAuthorityM));
}
// Separate the pilot's lateral velocity from wind, trim and impact. Quicker
// countersteering must not strengthen the hands-off glide or tame a gust.
function steerPlane(f, targetMps, driftMps, rolling, dt) {
  const tune = tuning.steering, blend = dt * (rolling ? tune.deckDriftPerSec : tune.airDriftPerSec);
  if (!tune.enabled) {
    f.rudderMps = 0;
    return mix(f.vx, targetMps + driftMps, blend);
  }
  const drift = mix(f.vx - f.rudderMps, driftMps, blend);
  const startSec = rolling ? tune.deckStartSec : tune.airStartSec;
  const stopSec = rolling ? tune.deckStopSec : tune.airStopSec;
  const reversing = f.rudderMps * targetMps < 0;
  const responseSec = reversing ? startSec / tune.reverseRateRatio : targetMps ? startSec : stopSec;
  f.rudderMps = mix(f.rudderMps, targetMps, 1 - Math.exp(-dt / responseSec));
  return drift + f.rudderMps;
}
function climbOut(f, steer, pitch, dt) {
  const side = f.passes % 2 ? 1 : -1;
  f.pitch = clamp(.21 + .2 * Math.sin(f.age * .92) + .15 * pitch, .08, .48);
  f.bank = -side * .39 * Math.sin(f.age * .93) - .28 * steer;
  f.v = Math.min(26, f.v + dt * 6);
  f.vx = mix(f.vx, side * 5.5 + steer * 4.6, dt * 1.7);
  f.x += f.vx * dt; f.s += f.v * dt;
  f.vy = f.pitch * 22; f.h = Math.min(35, f.h + f.vy * dt);
}
export function step(f, input = {}, dt = STEP, clock = f.course.clock + dt) {
  const { steer = 0, pitch = 0, power = 0, action = false } = input;
  if (f.phase === 'out' && !f.impact) return;
  const startSec = f.time, wasReady = ready(f);
  f.age += dt; f.time += dt;
  f.course = corridor(f.course.leg, clock);
  if (f.effects.length && f.time - f.effects[0].at > 1.5) f.effects = f.effects.slice(1);
  if (f.phase === 'out') {
    f.pitch = Math.max(-.48, f.pitch - dt * .78);
    f.bank += dt * (f.kick < 0 ? 1 : -1) * 1.32;
    f.h = Math.max(0, f.h - dt * (3 + f.age * 8));
    return;
  }
  const lastS = f.s;
  if (f.phase === 'climb') {
    climbOut(f, steer, pitch, dt);
    if (crossings(f, lastS)) return 'out';
    if (f.age >= 3.4) {
      Object.assign(f, approach(f.passes, f.score, clock, f.combo));
      return 'next';
    }
    return;
  }
  const rolling = f.phase === 'roll', tap = sampleTap(f, input, startSec, wasReady);
  f.throttle = clamp((input.throttle ?? f.throttle) + power * dt * 38, 0, 100);
  f.boost = Math.max(0, f.boost - dt);
  if (f.boost || (wasReady && (action || tap))) f.throttle = 100;
  f.sputter = Math.max(0, f.sputter - dt);
  f.kick *= Math.exp(-dt * 3);
  const loss = clamp(f.sputter) * (6.5 + Math.sin(f.time * 42));
  const target = 6.6 + (f.throttle - trim(f)) * .32 - loss;
  f.v = mix(f.v, target, dt * (target > f.v ? 1.55 : 1.15));
  f.s += f.v * dt;
  if (f.s > LENGTH) return fail(f, rolling ? 'Ran out of runway' : 'Missed the runway');
  if (f.s < -44 || f.v < -4) return fail(f, 'Train outran you');

  const t = f.age;
  f.wind = windAt(f.course, f.x, f.s);
  // Ease out the centreline assist as the wind and obstacle count grow.
  const glide = !f.passes ? .8 : f.passes < 3 ? .5 : t < 3 ? .39 : .095;
  const trimX = rolling ? (f.passes < 3 ? .35 : 0) : glide;
  const drift = f.wind * (rolling ? tuning.steering.deckWindRatio : 1) - (steer ? 0 : f.x * trimX);
  f.vx = steerPlane(f, steer * rudderLimit(f), drift + f.kick, rolling, dt);
  f.x += f.vx * dt;
  f.bank = mix(f.bank, rolling ? 0 : clamp(-.098 * f.vx, -.49, .49), dt * 5);
  if (rolling) {
    if (crossings(f, lastS)) return 'out';
    if (Math.abs(f.x) > CLEARANCE) return fail(f, 'Wheel off the edge');
    if (f.s < 0 || f.v < 0) return fail(f, 'Train outran you');
    // The mains touch first; the tailwheel settles as the elevator unloads.
    f.pitch = mix(.036, .165, ease(clamp(t / tuning.boost.settleSec))) + .016 * Math.sin(t * 24) * Math.exp(-t * 5);
    f.roll += f.v * dt;
    f.precision += f.v * dt * clamp(1 - Math.abs(f.x) / CLEARANCE);
    if (f.roll >= 10 && f.roll - f.v * dt < 10 && f.precision > 8) bonus(f, 'centerline', 50);
    const canLift = ready(f);
    if (canLift && (action || tap)) {
      f.bufferUntilSec = 0;
      f.throttle = 100;
      f.boost = tuning.boost.spoolSec;
    }
    if (canLift && (f.boost || pitch > tuning.boost.manualPitchRatio) && f.v > tuning.boost.rotationMps) {
      clearActions(f);
      f.phase = 'climb'; f.age = 0; f.wind = 0; f.passes++;
      f.award += Math.floor(f.roll * 10 * multiplier(f)) + 100 * f.passes + f.style;
      f.score += f.award; f.style = 0;
      return 'lift';
    }
    if (!wasReady && canLift) return 'ready';
    return;
  }
  if (Math.abs(f.x) > 14) return fail(f, 'Off course');
  for (const drone of drones(f)) {
    const dx = Math.abs(f.x - drone.x);
    if (Math.abs(drone.s - f.s) < 1.05 && dx < 4.42 &&
        Math.abs(drone.h - f.h - 1.16 - f.bank * (drone.x - f.x)) < (dx < 1 ? 1.04 : .46)) {
      return fail(f, 'Drone strike');
    }
  }
  const inBand = f.h < FLARE_HEIGHT;
  if (!inBand || !tuning.flare.enabled) f.flareUntilSec = 0;
  if (inBand && tap) {
    f.bufferUntilSec = 0;
    if (tuning.flare.enabled) f.flareUntilSec = startSec + tuning.flare.tapSec;
  }
  f.flaring = inBand && (action || tap || startSec < f.flareUntilSec);
  f.bounce = Math.max(0, f.bounce - dt);
  const sink = -1.52 + .56 * clamp(1 - f.h / 2) + .046 * (f.v - 6.6);
  const climb = f.flaring ? tuning.flare.sinkMps + pitch * tuning.flare.elevatorMps : sink + pitch * 3.6;
  f.vy = mix(f.vy, clamp(climb - loss * .11, -5, 4), dt * (f.bounce ? 1.25 : 4));
  f.h = Math.min(35, f.h + dt * f.vy);
  f.pitch = mix(f.pitch, f.flaring ? tuning.flare.pitchRad : .03 + .044 * f.vy + .08 * pitch, dt * 5);
  if (crossings(f, lastS)) return 'out';
  if (f.s > 0 && f.h < .65 && f.h > .08 && Math.abs(f.x) < CLEARANCE && f.v >= 6 && f.skim < 3) {
    f.skim += f.v * dt;
    if (f.skim >= 3) bonus(f, 'skim', 60);
  }
  if (f.h <= 0) return land(f);
  if (f.age > 27) return fail(f, 'Missed the runway');
}

// A scripted pilot for film capture, never used for a scored flight.
export function director(f) {
  if (f.phase === 'climb') return { steer: f.course.leg ? (f.course.leg % 2 ? .16 : -.16) : 0,
    pitch: f.course.leg ? 0 : .31 };
  const duck = f.passes && f.phase === 'air' ? (f.age < 2.5 ? -.16 : f.age < 5 ? .12 : 0) : 0;
  const rolling = f.phase === 'roll';
  const steer = (-f.x * 1.06 - f.wind * (rolling ? tuning.steering.deckWindRatio : 1)) / rudderLimit(f);
  return { pitch: duck, throttle: trim(f), steer: f.passes ? clamp(steer, -1, 1) : 0,
    action: rolling ? f.roll >= (f.passes ? 24 : 27) : f.h < .72 };
}
