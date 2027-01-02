// How much each figure on screen may cost: level of detail, shadows and the blended hair pass.
import { FEEL } from './tuning.js';

// f: { dist (scaled by the lens), real (metres), seen, rank (0 lead, 1 supporting, 2 extra), star, lod, casts }
// Decides in place for every figure in `list`.
export function budget(list, lv) {
  const order = list.filter(f => f.seen || f.real < FEEL.offscreenShadowM);
  for (const f of list) {
    // whoever matters keeps detail longer
    const k = f.star ? 0.6 : f.rank === 0 ? 0.85 : f.rank === 2 ? 1.5 : 1.15;
    f.score = f.dist * k * (f.seen ? 1 : 3);
  }
  order.sort((a, b) => a.score - b.score);
  let full = 0, casters = 0, soft = 0;
  for (const f of list) { f.wantFar = 1; f.wantCast = false; f.wantSoft = false; }
  for (const f of order) {
    const lim = (f.rank === 2 ? FEEL.extraLodM : FEEL.lodM)[lv] * (f.star ? 1.6 : 1) * (f.lod === 1 ? 0.9 : 1.1);
    if (f.seen && f.dist < lim && (full < FEEL.fullDetailMax[lv] || f.dist < FEEL.alwaysFullM)) { f.wantFar = 0; full++; }
    const reach = (f.rank === 2 && !f.star ? FEEL.extraShadowM : FEEL.shadowM)[lv] * (f.casts ? 1.1 : 0.95);
    if (f.real < reach && casters < FEEL.shadowMax[lv]) { f.wantCast = true; casters++; }
    if (!f.wantFar && f.dist < (f.groomed ? FEEL.groomSoftM : FEEL.softHairM)[lv] && soft < FEEL.softHairMax[lv]) { f.wantSoft = true; soft++; }
  }
}
