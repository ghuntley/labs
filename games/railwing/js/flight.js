// Metres, seconds, radians. s is measured *on the train*, from its rear sill,
// h from the tyres to the deck. No wall time or render coordinates in a pose.
export const STEP = 1 / 120, LENGTH = 96, WIDTH = 3.4, DECK = 4.12, CLEARANCE = .69;
export const MIN_ROLL = 20, CAMS = ['chase', 'tail', 'wheel', 'side'];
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
export const trim = f => 50 + Math.min(16, f.passes * 2);
export const matched = f => f.v >= 2 && f.v <= 9.5;
export const ready = f => f.phase === 'roll' && f.roll >= MIN_ROLL && f.age >= .75;
export const multiplier = f => 1 + Math.min(4, Math.floor(f.precision / 12));
export function approach(passes = 0, score = 0) {
  const sign = passes % 2 ? -1 : 1;
  return { phase: 'air', passes, score, age: 0, s: -32, h: 9.6, x: sign * 3.3,
    v: 13, vx: -sign * .8, vy: -1.15, bank: sign * .15, pitch: -.04,
    throttle: passes ? 69 + Math.min(16, passes * 2) : 50,
    roll: 0, precision: 0, wind: 0, bounce: 0, bounces: 0, reason: '',
    award: 0, flaring: false, boost: 0 };
}
export function drones(f) {
  if (!f.passes || f.phase !== 'air') return [];
  const side = f.passes % 2 ? -1 : 1;
  const list = [{ x: side * (4.4 + 2.5 * Math.cos(f.age * 1.38)), h: 7.8 + Math.sin(f.age * 2), s: -8 }];
  if (f.passes >= 3) list.push({ x: -side * (2.6 + 2 * Math.cos(f.age * 1.6)), h: 4.7, s: 4 });
  if (f.passes >= 6) list.push({ x: 2 * Math.sin(f.age * 1.8), h: 3.6, s: 16 });
  return list;
}
function fail(f, reason) {
  f.phase = 'out'; f.reason = reason; f.age = 0;
  return 'out';
}
function land(f) {
  if (f.s < 0) return fail(f, 'Short of the deck');
  if (Math.abs(f.x) > CLEARANCE) return fail(f, 'Wheel off the edge');
  if (f.v < 2) return fail(f, 'Train outran you');
  if (f.vy < -3 || Math.abs(f.bank) > .27) return fail(f, 'Hard landing');
  if (f.vy < -1.95 || f.v > 9.5 || Math.abs(f.vx) > 1.25) {
    if (f.bounces++ || f.v > 13) return fail(f, 'Too fast on contact');
    f.vy = 2.1; f.h = .03; f.bounce = .85;
    return 'bounce';
  }
  f.award = Math.round(150 * (1 - Math.abs(f.x)) + 50 * clamp(1 + f.vy / 2));
  f.phase = 'roll'; f.age = f.h = f.vy = 0; f.flaring = false;
  return 'touch';
}
export function step(f, input = {}, dt = STEP) {
  if (f.phase === 'out') return;
  const { steer = 0, pitch = 0, power = 0, action = false } = input;
  f.age += dt;
  if (f.phase === 'climb') {
    const side = f.passes % 2 ? 1 : -1;
    f.pitch = .21 + .2 * Math.sin(f.age * .92);
    f.bank = -side * .44 * Math.sin(f.age * .93) - .19 * steer;
    f.v = Math.min(26, f.v + dt * 6);
    f.vx = mix(f.vx, side * 6 + steer * 3, dt * 1.7);
    f.x += f.vx * dt; f.s += f.v * dt;
    f.vy = f.pitch * 22; f.h += f.vy * dt;
    if (f.age >= 3.4) {
      Object.assign(f, approach(f.passes, f.score));
      return 'next';
    }
    return;
  }
  const rolling = f.phase === 'roll', canLift = ready(f);
  f.throttle = clamp((input.throttle ?? f.throttle) + power * dt * 38, 0, 100);
  // Latch a short boost tap through engine spool-up, even on a slow frame.
  f.boost = action && canLift ? .55 : Math.max(0, f.boost - dt);
  if (f.boost) f.throttle = 100;
  const target = 6.6 + (f.throttle - trim(f)) * .32;
  f.v = mix(f.v, target, dt * (target > f.v ? 1.55 : 1.15));
  f.s += f.v * dt;
  if (f.s > LENGTH) return fail(f, rolling ? 'Ran out of runway' : 'Missed the runway');
  if (f.s < -44 || f.v < -4) return fail(f, 'Train outran you');

  const t = f.age, gust = Math.min(1.32, f.passes * .19);
  f.wind = gust * (Math.sin(t * 2.35 + f.passes) + .55 * Math.sin(t * 4.7));
  // Hands-off first approach is trimmed to the centreline. On later passes
  // the pilot has to finish the intercept and counter-steer through gusts.
  const trimX = f.passes ? (rolling ? 0 : t < 3 ? .39 : .095) : rolling ? .35 : .8;
  const rudder = steer * (rolling ? 1.55 : mix(1.8, 4, clamp(f.h / 5)));
  const drift = f.wind * (rolling ? .28 : 1) - (steer ? 0 : f.x * trimX);
  f.vx = mix(f.vx, rudder + drift, dt * (rolling ? 8 : 4.8));
  f.x += f.vx * dt;
  f.bank = mix(f.bank, rolling ? 0 : clamp(-.098 * f.vx, -.49, .49), dt * 5);
  if (rolling) {
    if (Math.abs(f.x) > CLEARANCE) return fail(f, 'Wheel off the edge');
    if (f.s < 0 || f.v < 0) return fail(f, 'Train outran you');
    // The mains touch first; the tailwheel settles as the elevator unloads.
    f.pitch = mix(.036, .165, ease(clamp(t / .75))) + .016 * Math.sin(t * 24) * Math.exp(-t * 5);
    f.roll += f.v * dt;
    f.precision += f.v * dt * clamp(1 - Math.abs(f.x) / CLEARANCE);
    if (canLift && (f.boost || pitch > .32) && f.v > 10) {
      f.phase = 'climb'; f.age = 0; f.passes++;
      f.award += Math.floor(f.roll * 10 * multiplier(f)) + 100 * f.passes;
      f.score += f.award;
      return 'lift';
    }
    if (!canLift && ready(f)) return 'ready';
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
  f.flaring = action && f.h < 3.5;
  f.bounce = Math.max(0, f.bounce - dt);
  const sink = -1.52 + .56 * clamp(1 - f.h / 2) + .046 * (f.v - 6.6);
  const climb = f.flaring ? -.54 + pitch * 1.6 : sink + pitch * 3.6;
  f.vy = mix(f.vy, clamp(climb, -5, 4), dt * (f.bounce ? 1.25 : 4));
  f.h = Math.min(35, f.h + dt * f.vy);
  f.pitch = mix(f.pitch, f.flaring ? .09 : .03 + .044 * f.vy + .08 * pitch, dt * 5);
  if (f.h <= 0) return land(f);
  if (f.age > 27) return fail(f, 'Missed the runway');
}

// A scripted pilot for film capture, never used for a scored flight.
export function director(f) {
  const dodge = f.passes && f.phase === 'air' ? (f.age < 2.5 ? -.16 : f.age < 5 ? .12 : 0) : 0;
  return { pitch: dodge, throttle: trim(f), steer: f.passes ? clamp((-f.x * .82 - f.wind) / 3, -1, 1) : 0,
    action: f.phase === 'air' ? f.h < .72 : f.roll >= 27 };
}
