import { tuning } from '../tuning.js';

export function blend(ratePerSec, dt) {
  return 1 - Math.exp(-ratePerSec * dt);
}

// Sample the same short kick and edge tint on the song clock. A late render
// sees only the remaining tail, never a fresh flash for an old shard.
export function motionAt(ageSec, reduced) {
  const m = tuning.motion;
  reduced = reduced || !m.enabled;
  const fade = durationSec => !reduced && ageSec >= 0 && ageSec < durationSec
    ? (1 - ageSec / durationSec) ** 2 : 0;
  const kick = m.kickUnits * fade(m.kickSec);
  const phase = kick ? ageSec * m.kickHz * 2 * Math.PI : 0;
  return {
    reduced,
    xUnits: kick * Math.cos(phase),
    yUnits: kick * Math.sin(phase),
    flashRatio: m.flashOpacityRatio * fade(m.flashSec),
  };
}
