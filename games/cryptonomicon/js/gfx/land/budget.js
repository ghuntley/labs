// What each quality tier spends on the outdoors.
import { quality } from '../materials.js';

// lod: detail of near trees. nearM: how far full trees reach. cover: ground cover density.
// atlas: largest texture edge. orn: architectural ornament. clutter: dressing density.
export const BUDGET = {
  min: { tier: 0, lod: 0, nearM: 0, cover: 0.12, coverM: 22, atlas: 512, orn: 0, clutter: 0.25, variants: 1, windows: 0, hero: 0 },
  low: { tier: 1, lod: 1, nearM: 14, cover: 0.35, coverM: 30, atlas: 1024, orn: 1, clutter: 0.5, variants: 1, windows: 1, hero: 0 },
  medium: { tier: 2, lod: 2, nearM: 26, cover: 0.7, coverM: 40, atlas: 2048, orn: 2, clutter: 0.8, variants: 2, windows: 2, hero: 1 },
  high: { tier: 3, lod: 2, nearM: 36, cover: 1, coverM: 48, atlas: 4096, orn: 2, clutter: 1, variants: 3, windows: 2, hero: 1 },
  ultra: { tier: 4, lod: 2, nearM: 60, cover: 1.3, coverM: 56, atlas: 4096, orn: 2, clutter: 1.2, variants: 3, windows: 2, hero: 1 },
};
export function tierOf(q) {
  if (q.lite || q.tex <= 128) return 'min';
  if (q.tex <= 256) return 'low';
  if (q.tex <= 512) return 'medium';
  return (q.foliage ?? 1) > 1.1 ? 'ultra' : 'high';
}
export const budget = () => BUDGET[tierOf(quality())];
