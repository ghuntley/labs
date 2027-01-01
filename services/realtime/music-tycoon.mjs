import * as scene from '../../games/music-tycoon/js/scene.js';
import { validSave, MAX_LEGACY } from '../../games/music-tycoon/js/save.js';
import { S } from '../../games/music-tycoon/js/tuning.js';

// Chart Toppers. Each client runs its own career; the hub owns the shared chart,
// hype, guest features, the trend and co-op festivals. Only indices cross the wire.
// The hub ticks every room in one loop; never let one scene interrupt the others.
function safeTick(w, now) { try { return scene.tick(w, now); } catch { return false; } }

export function musicScene(exact, integer) {
  return {
    liveModes: { 'scene-v1': {
      max: S.maxSeats,
      validate: scene.validState,
      shared: { initial: scene.initial, presence: scene.presence, reduce: scene.reduce, tick: safeTick },
    } },
    boards: { 'legacy-v1': ({ score, stats }) => integer(score, 0, MAX_LEGACY) && exact(stats) },
    slots: { auto: { 1: validSave } },
  };
}
