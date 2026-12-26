import { tuning } from './tuning.js';

// Commit a whole tile immediately. A rolling hoop snake can visit two tiles
// in the same turn; animate from its original tile, not the intermediate one.
export function stepTo(actor, x, y, nowSec) {
  if (actor.moveAtSec !== nowSec) {
    actor.px = actor.x;
    actor.py = actor.y;
    actor.moveAtSec = nowSec;
  }
  actor.x = x;
  actor.y = y;
}

export function position(actor, nowSec, reduced, cfg = tuning) {
  const { x, y, px, py, moveAtSec } = actor;
  const durationSec = Math.min(cfg.turnRecoverySec, actor.kind ? cfg.monsterStepDurationSec : cfg.stepDurationSec);
  if (reduced || moveAtSec == null || nowSec >= moveAtSec + durationSec) return [x, y];
  const t = Math.max(0, (nowSec - moveAtSec) / durationSec);
  const k = cfg.easedStepEnabled ? t * (2 - t) : t;
  return [px + (x - px) * k, py + (y - py) * k];
}
