// Pure helpers for temporal antialiasing.
export function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
// Sub-pixel offset in input pixels, within -0.5..0.5.
export function jitter(i, phases = 8, out = [0, 0]) { const k = (i % phases) + 1; out[0] = halton(k, 2) - 0.5; out[1] = halton(k, 3) - 0.5; return out; }
// More phases the further the picture is enlarged.
export const phasesFor = ratio => Math.round(Math.min(32, Math.max(8, 8 * ratio * ratio)));
// Whether a camera jumped between two world matrices without saying so.
export function jumped(A, B, pa, pb, maxM = 6, minCos = 0.8) {
  const d = Math.hypot(A[12] - B[12], A[13] - B[13], A[14] - B[14]);
  const c = A[8] * B[8] + A[9] * B[9] + A[10] * B[10];
  return d > maxM || c < minCos || Math.abs(pa / pb - 1) > 0.25;
}
// Share of a frame's motion to blur, so that the streak keeps one length whatever the frame rate.
export const shutterFor = (shutter, dt) => (dt > 0 ? shutter * Math.min(2, 1 / 60 / Math.max(dt, 1 / 240)) : 0);
