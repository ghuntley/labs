import { tuning } from './tuning.js';

// Fixed step. d increases down-course; y is tyre clearance above mean sea level.
export const step = tuning.stepSec;
export const pier = 140, pierHeight = .65, ramp = 12, deck = 2.55, halfWidth = 8;
export const pillars = [[-5, 12], [0, 12], [5, 12], [-3, 27], [3, 27]];
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const rad = Math.PI / 180;
export const wave = (d, t) => .115 * Math.sin(d * .32 - 2 * t) + .075 * Math.sin(d * .55 + 3 * t);
export function launch(car, gap) {
  return { car, gap, phase: 'pier', time: 0, age: 0, x: 0, y: pierHeight, d: -pier, speed: 12, peak: 12,
    vx: 0, vy: 0, currentMps: 0, pitch: 0, torque: 0, roll: 0, yaw: 0, spin: 0, boost: car.boostTime, boosting: false,
    distance: 0, air: 0, skips: 0, contact: false, lastSkip: -1, wet: 0, reason: '',
    impact: 0, parts: 0, flips: 0, turn: 0, hits: 0, finished: false };
}
function phase(s, name) {
  s.phase = name;
  s.age = 0;
}
// Effective wetted area peaks at six degrees. Lift and pressure drag scale
// with dynamic pressure; extra bow immersion below planing speed is costly.
export function waterForces(car, v, pitch, depth) {
  const q = 0.5 * 1025 * v * v / car.mass;
  const trimLoss = Math.min(1, ((pitch - 6) / 17) ** 2);
  const immersion = clamp(depth * 9, 0, 1);
  const lift = q * .028 * car.lift * (1 - trimLoss) * immersion;
  const drag = q * .013 * car.drag * (1 + trimLoss * 2 + Math.max(0, depth - .1) * 9) * immersion;
  return { lift, drag };
}
function sink(s, reason) {
  phase(s, 'sink');
  s.boosting = false;
  s.reason = reason;
  s.vy = -5.5;
  s.torque = reason === 'Backflip' ? 450 : -50;
}
function skim(s, trim, gas, dt) {
  const { car, speed } = s;
  // Pitch spring, rider input and destabilising wave torque. High trim
  // is particularly unforgiving on the light V8.
  const swell = Math.sin(s.d * .18 + s.time);
  const bias = 5.6 + Math.max(0, 1 - car.stability) * (swell * 9 + (speed - 57) * .39);
  s.torque += (trim * 155 + (bias - s.pitch) * 6 * car.stability - 3.6 * s.torque) * dt;
  s.pitch += s.torque * dt;
  if (s.pitch > 22) return sink(s, 'Backflip');
  const level = wave(s.d, s.time);
  const depth = level + .1 - s.y;
  s.contact = depth > 0;
  const { lift, drag } = waterForces(car, speed, s.pitch, depth);
  s.wet = clamp(depth * 7, 0, 1);
  // Even airborne skips have a trailing spray sheet and aerodynamic drag.
  s.speed = Math.max(0, speed - (drag + car.drag * speed * speed * .00195 + s.wet * (gas ? 1 : 4)) * dt);
  s.vy += (lift - 9.81 - s.wet * s.vy * 4) * dt;
  s.y += s.vy * dt;
  if (s.y > level + .18) s.air += dt;
  if (s.contact && s.pitch < -6) return sink(s, 'Nose dive');
  if (depth > .55 || speed < 20) return sink(s, 'Lost lift');
  if (depth > .055 && s.vy < 0 && lift > 10 && s.time - s.lastSkip > .24) {
    s.vy = clamp(.72 + lift * .048 + Math.max(0, swell) * .6, 1, 3.6);
    s.torque += swell * 9 / car.stability;
    s.lastSkip = s.time;
    s.skips++;
  }
  if (s.d >= s.gap) {
    if (Math.abs(s.x) > halfWidth - .5 || s.y < -.22) return sink(s, 'Missed ramp');
    phase(s, 'ramp');
    s.contact = false;
    s.y = Math.max(0, s.y);
  }
}
function hit(s, kind, force) {
  const side = s.x > 0 ? -1 : 1;
  if (s.phase !== 'wreck') {
    phase(s, 'wreck');
    s.reason = kind;
    s.vx = side * Math.min(9, force * .18);
    s.speed *= kind === 'Pillar smash' ? -.13 : .2;
    s.torque = -force * 4.7;
    s.spin = side * force * .045;
    s.vy = clamp(force * .115, 2.4, 9);
  }
  s.hits++;
  s.impact += force;
  s.parts = Math.min(8, s.parts + Math.max(1, Math.floor(force / 13)));
}
function fly(s, trim, dt) {
  const along = s.d - s.gap - ramp;
  if (s.phase === 'ramp') {
    s.y = Math.max(s.y, deck * (1 + along / ramp));
    s.pitch += (12 + trim * 8 - s.pitch) * dt * 14;
    if (along < 0) return;
    s.y = deck;
    s.vy = s.speed * (.19 + s.pitch * .002);
    s.torque = 28 + trim * 90;
    phase(s, 'fly');
  }
  s.torque += (trim * 230 - 72) * dt;
  s.pitch += s.torque * dt;
  s.vy -= 14 * dt;
  s.y += s.vy * dt;
  s.air += dt;
  if (pillars.some(([x, d]) => Math.abs(s.x - x) < 1.85 && Math.abs(along - d) < 2.45))
    hit(s, 'Pillar smash', s.speed);
  else if (Math.abs(s.x) >= halfWidth - .5 || along > 35) hit(s, 'Wall smash', s.speed * .9);
  else if (s.y + 1.8 > deck + 7.2) hit(s, 'Roof strike', s.speed * 1.1);
  else if (s.y <= deck) hit(s, 'Deck slam', s.speed * .6 - s.vy);
}
function aftermath(s, dt) {
  if (s.phase === 'sink') {
    s.speed *= Math.exp(-6 * dt);
    s.y = Math.max(-10, s.y - dt * (1.6 + 5 * Math.exp(-s.age * 2)));
    s.pitch += s.torque * dt;
    s.torque *= Math.exp(-1.25 * dt);
    s.roll += .29 * dt;
    s.d += s.speed * dt;
    s.finished = s.age >= 2.15;
    return;
  }
  // Hit stop, then a dilated clock while debris and chassis tumble together.
  const t = dt * wreckRate(s.age);
  s.x = clamp(s.x + s.vx * t, -7.2, 7.2);
  s.d = clamp(s.d + s.speed * t, s.gap + ramp + 1, s.gap + ramp + 36);
  s.vy -= 19 * t;
  s.y += s.vy * t;
  s.pitch += s.torque * t;
  s.turn += Math.abs(s.torque * t);
  s.flips = Math.floor(s.turn / 270);
  s.roll += s.spin * t;
  s.yaw += s.spin * t * .65;
  if (s.y < deck + .24 || s.y > deck + 5.4) {
    s.y = clamp(s.y, deck + .24, deck + 5.4);
    if (Math.abs(s.vy) > 4) hit(s, 'Bounce', Math.abs(s.vy) * 1.7);
    s.vy *= -.41;
    s.spin *= .64;
    s.torque *= .57;
    s.speed *= .63;
    s.vx *= .54;
  }
  s.finished = s.age >= 2.45;
}
export const wreckRate = age => age < .075 ? 0 : age < 1.55 ? .36 : .86;

function steerCar(s, steer, land, dt) {
  const { steering } = tuning;
  const surface = land ? steering.pier : steering.water;
  const { accelMps2, dragPerSec, startSec, stopSec, reverseSec } = surface;
  // Brake only the part the driver controls. Let cross-current keep pushing
  // even when the wheel is centred, including during an airborne skip.
  let lateral = s.vx - s.currentMps;
  const drift = land ? 0 : (1.8 + Math.sin(s.d * .1) * 4) / s.car.stability;
  s.currentMps += (drift - s.currentMps * dragPerSec) * dt;
  if (!steering.enabled) {
    s.vx += (steer * accelMps2 + drift - s.vx * dragPerSec) * dt;
    return;
  }
  const maxMps = accelMps2 / dragPerSec;
  if (steer * lateral < 0) {
    const brakeSec = Math.min(dt, Math.abs(lateral) / maxMps * reverseSec);
    lateral += steer * maxMps * brakeSec / reverseSec;
    dt -= brakeSec;
  }
  const changeMps = maxMps * dt / (steer ? startSec : stopSec);
  s.vx = s.currentMps + lateral + clamp(steer * maxMps - lateral, -changeMps, changeMps);
}
export function tick(s, input, dt = step) {
  if (s.finished) return;
  s.time += dt;
  s.age += dt;
  if (s.phase === 'sink' || s.phase === 'wreck') return aftermath(s, dt);
  const { gas, boost, steer = 0, trim = 0 } = input;
  const { car } = s, land = s.phase === 'pier';
  s.boosting = !!boost && s.boost > 0 && (land || s.phase === 'skim');
  if (s.boosting) {
    s.speed += car.thrust * Math.min(dt, s.boost);
    s.boost = Math.max(0, s.boost - dt);
  }
  if (land) {
    // A rolling launch even without throttle, not an automatic full-speed run.
    const power = gas ? 1 : .39;
    s.speed += (power * car.accel - car.accel * .44 * (s.speed / car.top) ** 2) * dt;
  }
  s.speed = Math.min(s.speed, car.top * (s.boosting ? 1.25 : 1.15));
  s.peak = Math.max(s.peak, s.speed);
  steerCar(s, steer, land, dt);
  s.x += s.vx * dt;
  s.roll = -s.vx * .014;
  s.yaw = -Math.atan2(s.vx, s.speed);
  s.d += s.speed * dt;
  if (land) {
    if (Math.abs(s.x) > 7.3) return sink(s, 'Off the pier');
    if (s.d < 0) return;
    phase(s, 'skim');
    s.pitch = 3;
    s.torque = 6 + (input.launchTrim ?? 0) * tuning.launchTrim.tapDegPerSec;
  }
  if (s.phase === 'skim') {
    s.distance = clamp(s.d, 0, s.gap);
    skim(s, trim, gas, dt);
  } else fly(s, trim, dt);
}
