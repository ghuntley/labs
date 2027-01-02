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
