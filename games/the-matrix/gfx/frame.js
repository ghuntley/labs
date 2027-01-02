// Lens effects are sized against a landscape frame. On tall screens the view is widened (see
// core/layout.js viewFov), so effects follow the frame the shot was composed for.

// How much taller the drawn view is than the composed one, in degrees of field of view.
export const widen = aspect => (aspect < 1.2 ? 1 + (1.2 - aspect) * 0.75 : 1);

// tanY: tangent of half the drawn vertical field of view. Returns the composed tangent and the
// height in pixels that the composed frame covers.
export function lensFrame(w, h, tanY, out = {}) {
  const aspect = w / h, k = widen(aspect);
  if (k === 1) { out.tanY = tanY; out.h = h; out.k = 1; return out; }
  const fov = 2 * Math.atan(tanY), t0 = Math.tan(fov / k / 2);
  out.tanY = t0; out.h = (h * t0) / tanY; out.k = k;
  return out;
}

// Depth of field for one frame, in pixels of the half-size buffer.
// Returns null or {focus, scale, max, far}. `far` > 0 marks the faint gameplay kind, which only
// softens what lies beyond `focus` and reaches full strength `far` metres further on.
// o: {aperture, focus, play, inside, tanY, h (composed frame height in full pixels), T}
export function lensBlur(o) {
  const T = o.T, px = o.h / 1080 / 2;
  if (o.aperture > 0.02) {
    // thin lens on a 24 mm tall sensor; aperture 1 is about f/1.4 with a cinematic exaggeration
    const focal = 0.012 / o.tanY, N = 1.2 / Math.max(o.aperture, 0.05);
    const A = focal / N, S1 = Math.max(o.focus, focal * 2);
    const scale = (A * focal) / (S1 - focal) / 0.024 * (o.h / 2) * 0.5 * T.dofBoost;
    // judged at 1080p, so the same shots get it at every resolution
    if (scale / px < 1.2 || scale < 0.35) return null;
    return { focus: S1, scale, max: T.dofMaxPx * px, far: 0 };
  }
  if (o.play > 0.02 && T.playDofPx > 0) {
    const start = Math.max(o.focus, 1) + (o.inside ? T.playDofStartInsideM : T.playDofStartM);
    return { focus: start, scale: T.playDofPx * px * Math.min(o.play, 2), max: T.playDofPx * px * Math.min(o.play, 2), far: o.inside ? T.playDofRampInsideM : T.playDofRampM };
  }
  return null;
}
