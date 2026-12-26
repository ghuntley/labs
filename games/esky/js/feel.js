import { tuning } from "./tuning.js";

// Work in continuous map coordinates, after undoing the landscape transpose.
// A valid tap always wins. Only the sandy side of a seam has extra reach;
// never snap across a corner, the fence or a decoration.
export function lawnCell(x, y, tileAt, previous = null, config = tuning) {
  const col = Math.floor(x), row = Math.floor(y);
  const kind = tileAt(col, row);
  if (kind === 2) return null;
  if (config.placementEnabled && previous &&
      Math.abs(x - previous.x - 0.5) < 0.5 + config.dragSlopTiles &&
      Math.abs(y - previous.y - 0.5) < 0.5 + config.dragSlopTiles) return previous;
  if (kind === 0) return { x: col, y: row };
  if (!config.placementEnabled) return null;
  let nearest = null, reach = config.edgeGraceTiles;
  for (const [cx, cy, distance] of [
    [col - 1, row, x - col], [col + 1, row, col + 1 - x],
    [col, row - 1, y - row], [col, row + 1, row + 1 - y],
  ]) {
    if (distance <= reach && tileAt(cx, cy) === 0) {
      nearest = { x: cx, y: cy };
      reach = distance;
    }
  }
  return nearest;
}

// The sorted spawn list tells us the exact next legal time. Buffer one
// deliberate tap, not a held key. It belongs to this wave, not the next one.
export class WaveInput {
  queued = false;

  state(run, config = tuning) {
    if (!run.queue.length) return "ready";
    if (this.queued) return "queued";
    const lastSpawnSec = run.queue.at(-1).at;
    return config.waveBufferEnabled && lastSpawnSec <= run.clock + config.waveBufferSec * run.speed
      ? "open" : "locked";
  }

  press(run, config = tuning) {
    const state = this.state(run, config);
    if (state === "open") this.queued = true;
    return state === "ready";
  }

  take(run) {
    if (!this.queued || run.queue.length) return false;
    this.reset();
    return true;
  }

  reset() { this.queued = false; }
}

// Interpolate only the drawing. New arrivals have no previous position.
export function blend(from, to, alpha) {
  return from == null ? to : from + (to - from) * alpha;
}

// Keep the original time to impact (distance in the portrait yard), but
// separate ground travel and height so rotating a phone never changes a hit.
export function advanceThong(sh, targetLiftTiles, dt) {
  const dx = sh.e.x - sh.x, dy = sh.e.y - sh.y, dh = targetLiftTiles - sh.liftTiles;
  const distance = Math.hypot(dx, dy - dh), travel = tuning.thongSpeedTilesPerSec * dt;
  if (distance <= travel) return true;
  const fraction = travel / distance;
  sh.prevX = sh.x;
  sh.prevY = sh.y;
  sh.prevLiftTiles = sh.liftTiles;
  sh.x += dx * fraction;
  sh.y += dy * fraction;
  sh.liftTiles += dh * fraction;
  sh.spin += dt * tuning.thongSpinHz;
  return false;
}

export function shotPose(sh, alpha, tilePx) {
  if (sh.kind === "thong") {
    return {
      x: blend(sh.prevX, sh.x, alpha), y: blend(sh.prevY, sh.y, alpha),
      liftPx: blend(sh.prevLiftTiles, sh.liftTiles, alpha) * tilePx,
    };
  }
  const u = blend(sh.prevT, sh.t, alpha) / sh.dur;
  return {
    x: blend(sh.sx, sh.tx, u), y: blend(sh.sy, sh.ty, u),
    liftPx: (1 - u) * tuning.snagLaunchTiles * tilePx + Math.sin(u * Math.PI) * tuning.snagArcPx,
  };
}

// Accumulate fractional puffs instead of rolling a die on every redraw.
export function smokeCount(source, dt, puffsPerSec) {
  const count = (source.smoke ?? 0) + dt * puffsPerSec;
  // A one-second interval at 144 Hz can otherwise end at 29.999999999999996.
  const whole = Math.floor(count + 1e-9);
  source.smoke = Math.max(0, count - whole);
  return whole;
}

// Use unscaled effect time for both limits, including during fast play.
export function impactsAllowed(systemReduced, userReduced, config = tuning) {
  return config.impactsEnabled && !systemReduced && !userReduced;
}

export function hitFlash(target, nowSec) {
  if (nowSec < (target.lastFlashSec ?? -Infinity) + tuning.flashGapSec) return;
  target.lastFlashSec = nowSec;
  target.flashUntilSec = nowSec + tuning.hitFlashSec;
}

export function shakeOffset(shakePx, nowSec) {
  const phase = nowSec * 2 * Math.PI;
  return [Math.round(Math.sin(phase * tuning.shakeXHz) * shakePx),
    Math.round(Math.cos(phase * tuning.shakeYHz) * shakePx)];
}
