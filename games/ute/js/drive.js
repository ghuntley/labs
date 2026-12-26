import { tuning } from './tuning.js';

// Run changes, pause and focus loss drop both physical and pending inputs.
// Releasing just one pedal/key, on the other hand, doesn't cancel a honk.
export function resetDriver(s, controls) {
  controls.clear();
  if (!s) return;
  s.steer = 0;
  s.horn = null;
  s.remainderSec = 0;
  s.canInterpolate = false;
}

// One clock for driving, traffic and collisions. Cap elapsed *time*, not the
// number of render frames. The fraction left over blends the last two poses.
export function advance(s, dt, update) {
  const { enabled, stepSec, maxCatchUpSec } = tuning.fixedStep;
  if (s.ended || dt <= 0) return 1;
  dt = Math.min(dt, maxCatchUpSec);
  if (!enabled || stepSec <= 0) {
    s.remainderSec = 0;
    s.canInterpolate = false;
    update(dt);
    return 1;
  }
  s.remainderSec += dt;
  while (s.remainderSec + Number.EPSILON >= stepSec) {
    s.remainderSec = Math.max(0, s.remainderSec - stepSec);
    update(stepSec);
    if (s.ended) return 1;
    s.canInterpolate = true;
  }
  return s.canInterpolate ? s.remainderSec / stepSec : 1;
}

// A tap sounds now, not when an animal becomes eligible. Each animal reacts
// once to this pulse, including any that enter earshot while it's ringing.
export function honk(s) {
  if (s.ended) return;
  const { enabled, bufferSec } = tuning.horn;
  s.horn = { remainingSec: enabled ? bufferSec : 0 };
  updateHorn(s, 0);
}

export function updateHorn(s, dt) {
  const pulse = s.horn;
  if (!pulse) return;
  pulse.remainingSec -= dt;
  if (pulse.remainingSec < -Number.EPSILON) {
    s.horn = null;
    return;
  }
  const { rangeM, boltMps } = tuning.horn;
  for (const a of s.animals) {
    if (a.lastHorn === pulse || a.hit || a.passed || a.state === 'gone') continue;
    if (a.kind !== 'roo' && a.kind !== 'emu') continue;
    const ahead = s.z - a.pos.z;
    if (ahead < 0 || ahead > rangeM) continue;
    a.lastHorn = pulse;
    a.vx = a.kind === 'emu' && a.vx ? -a.vx : Math.sign(a.pos.x || 1) * boltMps;
    a.state = 'cross';
  }
  if (pulse.remainingSec <= Number.EPSILON) s.horn = null;
}

// Fast through centre on a reversal, then build lock at the normal rate.
// Spend only the portion of dt actually needed to unwind the old direction.
export function turnWheel(current, target, dt) {
  const t = tuning.steering;
  if (!t.enabled) {
    const rate = target ? t.legacyLockPerSec : t.legacyReleasePerSec;
    return current + (target - current) * (1 - Math.exp(-rate * dt));
  }
  if (current * target < 0) {
    const toCentreSec = Math.abs(current) * t.countersteerSec;
    if (dt < toCentreSec) return current - Math.sign(current) * dt / t.countersteerSec;
    current = 0;
    dt -= toCentreSec;
  }
  const durationSec = Math.abs(target) > Math.abs(current) ? t.lockSec : t.releaseSec;
  const change = target - current;
  return current + Math.sign(change) * Math.min(Math.abs(change), dt / durationSec);
}

export function steer(s, target, hand, dt) {
  const t = tuning.steering;
  const speedRatio = s.speed / tuning.run.topSpeedMps;
  s.steer = turnWheel(s.steer, target, dt);
  const yaw = t.crawlYawRadPerSec + t.movingYawRadPerSec * Math.min(1, s.speed / t.fullTurnMps);
  s.yaw = s.steer * yaw * (1 - t.speedYawLossRatio * speedRatio) * (hand ? t.handbrakeYawRatio : 1);
  if (s.speed > t.movingMps) s.heading += s.yaw * dt;
  if (!target && !hand) {
    const rate = t.enabled ? t.straightenPerSec : t.legacyStraightenPerSec;
    s.heading *= Math.exp(-rate * dt);
  }

  // The fronts bite sooner on turn-in. Keep the old longitudinal weight,
  // softer dirt and loose handbrake rather than snapping velocity to heading.
  const forwardGrip = hand ? t.handbrakeGripPerSec : t.roadGripPerSec - s.offroad * t.dirtGripLossPerSec;
  const sideGrip = t.enabled && !hand ? t.lateralGripPerSec - s.offroad * t.dirtGripLossPerSec : forwardGrip;
  const fx = -Math.sin(s.heading), fz = -Math.cos(s.heading);
  s.vx += (fx * s.speed - s.vx) * (1 - Math.exp(-sideGrip * dt));
  s.vz += (fz * s.speed - s.vz) * (1 - Math.exp(-forwardGrip * dt));
  return Math.abs(fx * s.vz - fz * s.vx);
}
