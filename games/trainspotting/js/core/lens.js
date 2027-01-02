// Cameras are composed for wide screens. On a tall one the lens opens up so that
// a fair share of the width survives, without stretching into a fisheye.
const R = Math.PI / 180;
export function tallFov(fov, aspect, keep = 0.55, max = 100) {
  if (aspect >= 1.2) return fov;
  const t = Math.tan(fov * R / 2), want = 2 * Math.atan(t * 16 / 9 * keep / aspect) / R;
  return Math.max(fov, Math.min(max, want));
}
