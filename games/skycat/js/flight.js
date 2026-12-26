import { tuning } from "./tuning.js";

export const blend = (perSec, dt) => -Math.expm1(-perSec * dt);

// A reversal brakes faster than a release. Spend only the time to zero on
// braking; any remaining part of this step accelerates in the new direction.
export function carve(value, target, fullSpeed, dt, cfg = tuning.handling) {
  if (value * target < 0) {
    const brakeSec = Math.abs(value) / fullSpeed * cfg.turnSec;
    if (dt < brakeSec) return value * (1 - dt / brakeSec);
    dt -= brakeSec;
    value = 0;
  }
  const durationSec = Math.abs(target) < Math.abs(value) ? cfg.stopSec : cfg.startSec;
  const delta = fullSpeed * dt / durationSec;
  return value + Math.max(-delta, Math.min(delta, target - value));
}

export function steer(g, input, dt, cfg = tuning.handling) {
  const { x, y } = input;
  if (cfg.enabled) {
    g.steerX = carve(g.steerX, x, 1, dt, cfg);
    g.steerY = carve(g.steerY, y, 1, dt, cfg);
  } else {
    g.steerX += (x - g.steerX) * blend(x ? cfg.driftSteerPerSec : cfg.driftReleasePerSec, dt);
    g.steerY += (y - g.steerY) * blend(cfg.driftPitchPerSec, dt);
  }
  g.bankAngle += (-g.steerX * cfg.bankRad - g.bankAngle) * blend(cfg.bankPerSec, dt);
}

// Pose and horizontal velocity respond in parallel, not through two filters.
// Keep the original dive energy, top speeds, upgrade and haul calculations.
export function fly(g, input, flaring, enc, upgrades, dt, cfg = tuning.handling) {
  const canopy = g.phase === "canopy";
  let xCap, zCap;
  if (canopy) {
    const level = upgrades.canopy || 0;
    const lift = (1 + level * cfg.canopyLiftRatioPerLevel) * enc.liftMult;
    const fall = (flaring ? cfg.flareFallMps : cfg.canopyFallMps) / lift;
    g.vel.y += (-fall - g.vel.y) * blend(cfg.canopyResponsePerSec, dt);
    xCap = zCap = (cfg.glideMps + level * cfg.canopyMpsPerLevel) * (flaring ? cfg.flareSpeedRatio : 1);
  } else {
    const dive = Math.max(0, g.steerY), glide = Math.max(0, -g.steerY);
    if (dive > cfg.diveThresholdRatio) g.momentum = Math.min(1, g.momentum + dt * cfg.momentumGainPerSec * dive);
    else g.momentum = Math.max(0, g.momentum - dt * cfg.momentumLossPerSec);
    const fall = (cfg.fallMps + dive * cfg.diveExtraMps - glide * cfg.glideLiftMps) * enc.fallMult;
    g.vel.y += (-fall - g.vel.y) * blend(cfg.fallResponsePerSec, dt);
    xCap = (cfg.strafeMps + (upgrades.harness || 0) * cfg.harnessMpsPerLevel + g.momentum * cfg.momentumExtraMps) * enc.liftMult;
    zCap = xCap * cfg.pitchSpeedRatio;
  }

  // The chase camera looks down +Z: screen right is world -X.
  if (cfg.enabled) {
    const moveSec = canopy ? dt / cfg.canopyTimeRatio : dt;
    g.vel.x = carve(g.vel.x, -input.x * xCap, xCap, moveSec, cfg);
    g.vel.z = carve(g.vel.z, -input.y * zCap, zCap, moveSec, cfg);
  } else {
    g.vel.x += (-g.steerX * xCap - g.vel.x) * blend(canopy ? cfg.driftCanopyPerSec : cfg.driftStrafePerSec, dt);
    g.vel.z += (-g.steerY * zCap - g.vel.z) * blend(canopy ? cfg.driftCanopyPerSec : cfg.driftGlidePerSec, dt);
  }
}

// Grace is the tail of the same ride. Re-entering during it never scores a
// second entry, and the final partial step supplies only the remaining lift.
export function thermalStep(g, inside, dt, cfg = tuning.timing) {
  const entered = inside && !g.inThermal;
  const liftSec = inside ? dt : Math.min(dt, g.coyoteThermal);
  g.coyoteThermal = inside && cfg.thermalGraceEnabled ? cfg.thermalGraceSec : Math.max(0, g.coyoteThermal - dt);
  g.inThermal = inside || g.coyoteThermal > 1e-9;
  if (liftSec > 0) {
    const boost = g.phase === "canopy" ? cfg.canopyLiftMps2 : cfg.thermalLiftMps2;
    g.vel.y = Math.min(cfg.thermalCapMps, g.vel.y + boost * liftSec);
  }
  return { entered, liftSec };
}

// Fixed real-time slices keep collisions, cooldowns and the moving world in
// sync. Split the last slice of hitstop rather than slowing a whole RAF.
export class FlightClock {
  carrySec = 0;
  hitstopSec = 0;

  reset() { this.carrySec = this.hitstopSec = 0; }

  advance(dt, step) {
    const cfg = tuning.timing;
    this.carrySec += Math.min(dt, cfg.maxCatchUpSec);
    const sliceSec = cfg.fixedStepEnabled ? cfg.stepSec : this.carrySec;
    let elapsedSec = 0;
    while (sliceSec > 0 && this.carrySec + 1e-9 >= sliceSec) {
      this.carrySec = Math.max(0, this.carrySec - sliceSec);
      const slowedSec = Math.min(sliceSec, this.hitstopSec);
      this.hitstopSec -= slowedSec;
      const simSec = sliceSec - slowedSec * (1 - tuning.effects.hitstopSpeedRatio);
      elapsedSec += simSec;
      if (step(simSec) === false) {
        this.reset(); // touchdown: no more steps or duplicate settlements
        break;
      }
    }
    return elapsedSec;
  }

  get alpha() { return tuning.timing.fixedStepEnabled ? this.carrySec / tuning.timing.stepSec : 1; }
}
