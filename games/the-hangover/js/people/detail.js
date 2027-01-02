// How much each figure on screen may cost: level of detail, shadows and the blended hair pass.
import { FEEL } from './tuning.js';

// f: { dist (scaled by the lens), real (metres), seen, framed (closely inside the view), rank (0 lead, 1 supporting, 2 extra), star, lod, casts }
// Decides in place for every figure in `list`.
export function budget(list, lv) {
  const order = list.filter(f => f.seen || f.real < FEEL.offscreenShadowM);
  for (const f of list) {
    // whoever matters keeps detail longer
    const k = f.star ? 0.6 : f.rank === 0 ? 0.85 : f.rank === 2 ? 1.5 : 1.15;
    f.score = f.dist * k * (!f.seen ? 3 : f.framed === false ? 2 : 1);
  }
  order.sort((a, b) => a.score - b.score);
  let full = 0, casters = 0, soft = 0, strands = 0, fine = 0;
  for (const f of list) { f.wantFar = 1; f.wantCast = false; f.wantSoft = false; f.wantStrands = false; f.wantFine = false; }
  for (const f of order) {
    const lim = (f.rank === 2 ? FEEL.extraLodM : FEEL.lodM)[lv] * (f.star ? 1.6 : 1) * (f.lod === 1 ? 0.9 : 1.1);
    if (f.seen && f.dist < lim && (full < FEEL.fullDetailMax[lv] || f.dist < FEEL.alwaysFullM)) { f.wantFar = 0; full++; }
    const reach = (f.rank === 2 && !f.star ? FEEL.extraShadowM : FEEL.shadowM)[lv] * (f.casts ? 1.1 : 0.95);
    if (f.real < reach && casters < FEEL.shadowMax[lv]) { f.wantCast = true; casters++; }
    // the finest meshes, real strands and blended hair go only to those actually in frame
    const inFrame = !f.wantFar && f.framed !== false;
    if (f.real3 && inFrame && f.dist < FEEL.fineM[lv] * (f.lod === 2 ? 0.9 : 1.1) && fine < FEEL.fineMax[lv]) { f.wantFine = true; fine++; }
    if (f.fibres && f.wantFine && f.dist < FEEL.strandM[lv] * (f.fibres.on ? 1.1 : 0.9) && strands < FEEL.strandMax[lv]) { f.wantStrands = true; strands++; }
    if (inFrame && f.dist < (f.groomed ? FEEL.groomSoftM : FEEL.softHairM)[lv] && soft < FEEL.softHairMax[lv]) { f.wantSoft = true; soft++; }
  }
}
