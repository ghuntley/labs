import { tuning } from './tuning.js';

// Metres, seconds, radians. +x is downrange, +y is up, pitch is clockwise
// from vertical. The rail, simulator, workshop and map share these conventions.
export const RAIL_PITCH = 11 * Math.PI / 180;
export const STEP = 1 / 120;
export const NOMINAL_PSI = tuning.pump.targetPsi; // Seven pumps, in the green band.

export function createFlight(stats, { waterPct = 38, psi = NOMINAL_PSI, wind = 0 } = {}) {
  const powerScale = stats.mode === 'water'
    ? Math.max(0.45, 1 - Math.abs(waterPct - 38) / 55) * (0.35 + psi * 0.0085) * (psi >= tuning.pump.popPsi ? 0.95 : 1)
    : 1;
  return {
    stats, wind, airWind: 0, powerScale,
    x: 0, y: 0, vx: 0, vy: 0, pitch: RAIL_PITCH, omega: 0, onRail: true,
    time: 0, speed: 0, maxSpeed: 0, maxAlt: 0, apX: 0,
    accumulator: 0, warp: 1, trail: [],
    pitchTap: null, lastPitchDir: 0, brakeUntilSec: 0,
    fuelLeft: stats.burnTime, fuelMax: stats.burnTime, staged: false,
    chuteOpen: false, chuteTime: 0, apogeeReached: false, landed: false, crashed: false,
  };
}

export function nextAction(f) {
  if (f.landed || f.chuteOpen) return null;
  if (f.stats.hasStage && !f.staged && !f.apogeeReached) return 'stage';
  if (f.stats.hasChute) return 'chute';
  return null;
}

export function activate(f) {
  const action = nextAction(f);
  if (action === 'stage') {
    f.staged = true;
    f.fuelLeft = Math.min(f.fuelMax, f.fuelLeft + f.fuelMax * 0.72);
  } else if (action === 'chute') {
    clearPitch(f);
    f.chuteOpen = true;
    f.chuteTime = f.time;
    f.onRail = false;
    f.fuelLeft = 0;
  }
}

export function gravityAt(height) {
  return 9.81 / (1 + height / 6371000) ** 2;
}

export function clearPitch(f) {
  f.pitchTap = null;
  f.lastPitchDir = 0;
  f.brakeUntilSec = 0;
}

// Only fresh presses arm a nudge, never key repeat or an old held direction.
// Replace, don't mutate: the map flies a shallow copy with controls released.
export function bufferPitch(f, direction) {
  const tap = tuning.pitchTap;
  if (!tap.enabled || !direction || f.landed || f.chuteOpen) {
    f.pitchTap = null;
    return;
  }
  // Include time since the last full physics tick in the rail press timestamp.
  const untilSec = f.onRail ? f.time + f.accumulator + tap.railBufferSec : f.time + tap.minTapSec;
  f.pitchTap = { direction, pending: f.onRail, untilSec };
}

function pitchInput(f, steer) {
  const tap = f.pitchTap;
  if (!tap) return steer;
  if (!tuning.pitchTap.enabled || f.time + 1e-9 >= tap.untilSec || (steer && steer !== tap.direction)) {
    f.pitchTap = null;
    return steer;
  }
  if (tap.pending) {
    f.pitchTap = { direction: tap.direction, untilSec: f.time + tuning.pitchTap.minTapSec };
  }
  return tap.direction;
}

function rotate(f, dt, steer, flow, sinAlpha) {
  if (f.onRail) return;
  if (f.chuteOpen) {
    // Suspension lines pull the nose up, not along the descending velocity.
    const error = Math.atan2(Math.sin(f.pitch), Math.cos(f.pitch));
    f.omega = (f.omega - 42 * error * dt) / (1 + 9 * dt + 42 * dt * dt);
  } else {
    // Signed CP lever arm: the very same offset shown by the workshop markers.
    // Fin authority rises with dynamic pressure, then saturates. With CP ahead
    // of CM the restoring moment reverses and the rocket can tumble freely.
    const { margin, activeStab, wings } = f.stats;
    const stiffness = 340 * flow * (margin / 0.07 + (activeStab ? 1.6 : 0));
    const damping = 1.4 + (stiffness < 0 ? 0.32 : 1.1) * Math.sqrt(Math.abs(stiffness));
    steer = pitchInput(f, steer);
    const brake = tuning.pitchBrake;
    // Bleed off spin in the commanded direction, not the fins' return swing.
    // No extra stability on an unstable build, a passive arc or under canopy.
    if (brake.enabled && stiffness > 0) {
      if (steer * f.omega < 0) {
        f.omega *= Math.exp(-brake.reverseDampingPerSec * flow * dt);
      } else if (!steer && f.omega * f.lastPitchDir > 0 && f.time < f.brakeUntilSec) {
        const brakingSec = Math.min(dt, f.brakeUntilSec - f.time);
        f.omega *= Math.exp(-brake.releaseDampingPerSec * flow * brakingSec);
      }
      if (steer) {
        f.lastPitchDir = steer;
        f.brakeUntilSec = f.time + dt + brake.releaseWindowSec;
      }
    }
    const control = steer * (9 + 68 * flow) * (wings ? 1.9 : 1);
    f.omega = (f.omega + dt * (stiffness * sinAlpha + control)) / (1 + damping * dt);
  }
  f.pitch += f.omega * dt;
}

// No UI, randomness or writes to stats: a shallow copy is an independent flight.
export function stepFlight(f, steer = 0, dt = STEP) {
  if (f.landed) return;
  const s = f.stats;
  const burn = Math.min(dt, f.fuelLeft);
  const fuelFraction = (f.fuelLeft - burn / 2) / f.fuelMax;
  const mass = s.dryMass * (f.staged ? 0.62 : 1) + s.propMass * fuelFraction;
  f.fuelLeft -= burn;
  if (f.fuelLeft < 1e-9) f.fuelLeft = 0;

  const density = Math.exp(-f.y / 16000);
  // Sheltered on the pad, exposed above the roofs. Drag and fins both see
  // velocity relative to the air; the map and navball use surface velocity.
  f.airWind = f.wind * density * (1 - Math.exp(-f.y / 12));
  const airX = f.vx - f.airWind;
  const airspeed = Math.hypot(airX, f.vy);
  const q = density * airspeed * airspeed;
  const nx = Math.sin(f.pitch), ny = Math.cos(f.pitch);
  const sinAlpha = airspeed ? (airX * ny - f.vy * nx) / airspeed : 0;
  rotate(f, dt, steer, q / (q + 32), sinAlpha);

  // Bottle pressure drops as the water drains. Keep the original speed
  // governor for very light experimental builds.
  const pressure = s.mode === 'water' ? 0.2 + 0.8 * fuelFraction : 1;
  const thrust = s.thrust * pressure * f.powerScale * (f.staged ? 1.45 : 1);
  const accel = Math.min(thrust / mass, Math.max(0, (2130 - f.speed) * 0.55)) * burn / dt;
  const gravity = gravityAt(f.y);
  let vx = f.vx + accel * nx * dt;
  let vy = f.vy + (accel * ny - gravity) * dt;
  if (f.chuteOpen) {
    // Implicit quadratic drag: even a late deployment can't reverse velocity
    // in one tick. Size the canopy for ~5.2 m/s at sea level.
    const k = 9.81 * density / 5.2 ** 2;
    const factor = 2 / (1 + Math.sqrt(1 + 4 * dt * k * Math.hypot(vx - f.airWind, vy)));
    vx = f.airWind + (vx - f.airWind) * factor;
    vy *= factor;
  } else {
    // 1/2 rho Cd A v²; the starter 500 ml bottle is ~65 mm across.
    const cd = s.dragCoeff + 0.32 * sinAlpha ** 2;
    const drag = Math.min(1, 0.5 * 1.225 * density * cd * s.area * airspeed * dt / mass);
    vx -= airX * drag;
    vy -= f.vy * drag;
  }
  if (f.onRail) {
    const projection = vx * nx + vy * ny;
    const along = f.y > 0 ? projection : Math.max(0, projection);
    vx = along * nx;
    vy = along * ny;
  }

  const dx = (f.vx + vx) * dt / 2, dy = (f.vy + vy) * dt / 2;
  const fraction = f.y + dy < 0 ? -f.y / dy : 1;
  f.x += dx * fraction;
  f.y = fraction < 1 ? 0 : f.y + dy;
  f.time += dt * fraction;
  f.vx = vx;
  f.vy = vy;
  f.speed = Math.hypot(vx, vy);
  f.maxSpeed = Math.max(f.maxSpeed, f.speed);
  if (f.y > f.maxAlt) {
    f.maxAlt = f.y;
    f.apX = f.x;
  }
  if (f.onRail && f.y >= 1.5 * ny) f.onRail = false;
  if (fraction < 1 || (f.y === 0 && (f.time > 0.6 || vy < 0))) {
    f.landed = true;
    f.crashed = f.speed > 13;
    clearPitch(f);
  } else if (!f.apogeeReached && vy < 0) {
    f.apogeeReached = true;
    if (s.hasChute && s.autoChute) activate(f);
  } else if (!f.fuelLeft && s.hasStage && !f.staged && !f.apogeeReached && s.autoStage) {
    activate(f);
  }
}

// The real-time controller and its tests share the same fixed-step clock.
export function advancePhysics(f, steer, dt) {
  f.accumulator += dt * f.warp;
  while (f.accumulator + 1e-9 >= STEP && !f.landed) {
    f.accumulator = Math.max(0, f.accumulator - STEP);
    stepFlight(f, steer);
    samplePath(f.trail, f);
  }
}

// An unstable rocket can pass through several local peaks during its burn.
// Only a downward velocity *after* burnout rules out a higher coast apex.
function descending(f) {
  return !f.fuelLeft && f.vy < 0;
}

export function estimateAltitude(stats, launch) {
  const f = createFlight(stats, launch);
  while (!f.landed && !descending(f)) stepFlight(f);
  return f.maxAlt;
}

// Keep both the flown and predicted traces bounded even under a long canopy.
export function samplePath(path, f) {
  const last = path.at(-1);
  if (last && !f.landed && f.time - last.time < Math.max(0.04, f.time / 180)) return;
  if (path.length >= 384) {
    for (let i = 0; i < 192; i++) path[i] = path[2 * i];
    path.length = 192;
  }
  path.push({ x: f.x, y: f.y, time: f.time });
}

// Forecast with controls released, including the remaining burn and any
// programmed events. Only coarsen long, unpowered descents far from contact.
export function predictTrajectory(flight) {
  const f = { ...flight }, path = [];
  samplePath(path, f);
  while (!f.landed) {
    let dt = STEP;
    if (descending(f) && f.y > 100) {
      // Resolve deployment at full rate. Once vertical and horizontal speeds
      // have settled, a high-altitude recovery can span thousands of seconds.
      if (f.y > 1000 && (!f.chuteOpen || f.time - f.chuteTime > 3)) dt = 1 / 30;
      if (f.chuteOpen) {
        const density = Math.exp(-f.y / 16000);
        const terminal = 5.2 / Math.sqrt(density);
        if (Math.abs(f.vy + terminal) < 0.01 * terminal && Math.abs(f.vx - f.airWind) < 0.05) dt = 0.25;
      }
    }
    stepFlight(f, 0, dt);
    samplePath(path, f);
  }
  return { path, maxAlt: f.maxAlt, apX: f.apX, impactX: f.x };
}
