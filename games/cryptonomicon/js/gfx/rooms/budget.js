// What interiors may spend on each quality tier.
import { quality } from '../materials.js';

const TIERS = {
  min: { atlas: 512, surf: 256, seg: 0.4, dens: 0.35, fine: 0, keep: 3, scans: false },
  low: { atlas: 1024, surf: 512, seg: 0.6, dens: 0.6, fine: 1, keep: 6, scans: true },
  medium: { atlas: 2048, surf: 768, seg: 0.85, dens: 0.85, fine: 2, keep: 8, scans: true },
  high: { atlas: 2048, surf: 1024, seg: 1, dens: 1, fine: 2, keep: 10, scans: true },
  ultra: { atlas: 2048, surf: 1024, seg: 1.2, dens: 1.15, fine: 2, keep: 12, scans: true },
};
export function budget() {
  const q = quality();
  if (q.lite || !q.detail) return TIERS.min;
  if (q.tex <= 256) return TIERS.low;
  if (q.tex <= 512) return TIERS.medium;
  return q.shadow > 2048 ? TIERS.ultra : TIERS.high;
}
export const TIERS_ROOMS = TIERS;
