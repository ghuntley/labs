import { GROUND, NEST, WORLD } from "./draw.js";
import { countdown } from "./controls.js";
import { tuning } from "./tuning.js";

export function createIbis(blink = 0) {
  return {
    x: 150, y: NEST.y, vx: 0, vy: 0, face: 1, ground: true, walk: 0,
    flapT: 0, flapCd: 0, glide: false, peckT: 0, reachFace: 0, tuck: false,
    stun: 0, blink, carry: [], honkCd: 0,
  };
}

// A bounded accumulator keeps flight, cooldowns and moving contacts on the
// same clock. The caller interpolates the player and camera with the remainder.
export function advance(lagSec, dt, tick) {
  const { stepSec, maxCatchUpSec } = tuning;
  lagSec += Math.max(0, Math.min(dt, maxCatchUpSec));
  while (lagSec + 1e-9 >= stepSec) {
    if (tick(stepSec) === false) return 0;
    lagSec = countdown(lagSec, stepSec);
  }
  return lagSec;
}

function steer(b, dir, dt) {
  const { ground, air, enabled } = tuning.steering;
  const { speedPxPerSec, startSec, reverseSec, stopSec, legacyRatePerSec } = b.ground ? ground : air;
  const target = b.tuck ? 0 : dir * speedPxPerSec;
  // Keep the old drag on swat knockback; braking is for deliberate movement.
  if (!enabled || b.stun > 0) return target + (b.vx - target) * Math.exp(-legacyRatePerSec * dt);
  const durationSec = !target ? stopSec : b.vx * target < 0 ? reverseSec : startSec;
  const delta = speedPxPerSec * dt / durationSec;
  return b.vx + Math.max(-delta, Math.min(delta, target - b.vx));
}

// Same hit boxes and priority as a stationary peck. A miss can still connect
// during extension, but the first contact (even a full beak or swat) spends it.
function peckTarget({ b, gulls, scraps, tables, bins }) {
  const reach = tuning.peckReach;
  const x = b.x + b.face * reach.forwardPx, y = b.y - reach.upPx;
  const near = (tx, ty, rx = reach.foodWidthPx / 2, ry = reach.foodHeightPx / 2) =>
    Math.abs(tx - x) < rx && Math.abs(ty - y) < ry;
  const gull = gulls.find(g => g.state !== "flee" && near(g.x, g.y, reach.gullRadiusPx, reach.gullRadiusPx));
  if (gull) return { gull };
  const scrap = scraps.find(c => c.vy === 0 && near(c.x, c.y));
  if (scrap) return { scrap };
  const table = tables.find(t => t.food && near(t.tx - t.side * 18, 424));
  if (table) return { table };
  const bin = bins.find(n => !n.tipped && near(n.x, GROUND - 40, reach.binWidthPx / 2, reach.binHeightPx / 2));
  return bin ? { bin } : null;
}

function contact(world, act) {
  const { b } = world;
  if (act === "peck") {
    b.peckT = tuning.peckSec;
    b.reachFace = b.face;
  } else {
    const extending = b.peckT > 0 && tuning.peckSec - b.peckT <= tuning.peckReach.activeSec + 1e-9;
    if (!tuning.peckReach.enabled || !extending || b.stun || b.tuck || b.face !== b.reachFace) b.reachFace = 0;
  }
  if (!b.reachFace) return null;
  const target = peckTarget(world);
  if (target) b.reachFace = 0;
  return target;
}

// Return one-shot events; presentation, inventory and scoring live in main.
export function stepIbis(world, controls, dt) {
  const { b } = world;
  const { dir, dive, heldFlap, flap, act } = controls.sample(b, dt);
  const target = contact(world, act);
  if (act === "honk") b.honkCd = tuning.honkCooldownSec;
  b.vx = steer(b, dir, dt);
  if (flap) {
    b.vy = -tuning.flapSpeedPxPerSec;
    b.flapCd = tuning.flapCooldownSec;
    b.flapT = 0;
    b.ground = false;
  }
  b.glide = !b.ground && heldFlap && b.vy > 0;
  if (!b.ground) {
    b.flapT += dt;
    b.vy += (b.glide ? tuning.glideGravityPxPerSec2 : tuning.gravityPxPerSec2) * dt;
    if (b.glide) b.vy = Math.min(b.vy, tuning.glideLimitPxPerSec);
    if (dive) b.vy += tuning.diveGravityPxPerSec2 * dt;
  }
  const prevY = b.y;
  b.x = Math.max(30, Math.min(WORLD - 30, b.x + b.vx * dt));
  b.y += b.vy * dt;
  if (b.y < 70) { b.y = 70; b.vy = Math.max(0, b.vy); }
  const onNest = b.x > NEST.x0 && b.x < NEST.x1;
  const crossedNest = b.vy >= 0 && onNest && prevY <= NEST.y && b.y >= NEST.y;
  const hardLanding = !b.ground && (crossedNest || b.y >= GROUND) && b.vy > tuning.landingSoundPxPerSec;
  if (crossedNest || b.y >= GROUND) {
    b.y = crossedNest ? NEST.y : GROUND;
    b.vy = 0;
    b.ground = true;
  } else if (b.ground && !onNest) b.ground = false;
  b.tuck = !b.stun && b.ground && dive;
  if (b.ground && Math.abs(b.vx) > tuning.walkThresholdPxPerSec) b.walk += dt * Math.abs(b.vx) * tuning.walkRadPerPx;
  for (const k of ["stun", "blink", "peckT", "honkCd", "flapCd"]) b[k] = countdown(b[k], dt);
  return { flap, act, target, hardLanding };
}
