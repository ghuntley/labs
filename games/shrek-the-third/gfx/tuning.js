// Tuning for temporal antialiasing, motion blur and the rest of the frame. Pure data and helpers.

export const TAA = {
  frames: 12,            // frames gathered while the picture is still
  framesMoving: 5,       // and under fast motion
  framesResampled: 4,    // and while history is read between pixels, which softens it a little each time
  lobe: 0.7,             // sharpness of the filter history is read with (0.5 is Catmull-Rom)
  lodBias: -0.4,         // textures are read finer to make up for softening
  ditherFrames: 20,      // frames gathered in dithered hair and fur
  ditherFramesMoving: 6, // and when it moves fast
  clip: 1.25,            // width of the accepted colour range, in deviations
  clipDither: 2.5,       // the same where coverage is dithered
  reactive: 1,           // how readily effects shed their history
  sharpen: 0.5,          // 0..1 contrast-adaptive sharpening
  sharpenUp: 0.8,        // the same when upscaling
  settleFrames: 12,      // frames gathered for a still
  warmFrames: 5,         // extra frames drawn after a cut under capture, for tools that do not settle
  jumpM: 6, jumpCos: 0.8, // a camera that moves further in one frame has cut
  minScale: 0.5,         // lowest internal resolution upscaling starts from
  velDraws: 300, velInstances: 2048, velJumpM: 2.5,
  furReachM: 0.08,       // how far fur shells may stand off the body whose motion they share
};

export const BLUR = {
  shutter: 0.25,         // share of a 60 Hz frame the shutter stays open
  maxFrac: 0.014,        // longest streak as a share of the frame height
  camera: 0.25,          // share of the camera's own motion that blurs
  minPx: 3,              // slower motion (full streak in pixels at 1080p) stays sharp
};

export function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
// Sub-pixel offset in input pixels, within -0.5..0.5.
export function jitter(i, phases = 8, out = [0, 0]) { const k = (i % phases) + 1; out[0] = halton(k, 2) - 0.5; out[1] = halton(k, 3) - 0.5; return out; }
// More phases the further the picture is enlarged.
export const phasesFor = ratio => Math.round(Math.min(32, Math.max(8, 8 * ratio * ratio)));

// Whether the camera jumped between two world matrices (column-major arrays).
export function jumped(A, B, pa = 1, pb = 1) {
  const d = Math.hypot(A[12] - B[12], A[13] - B[13], A[14] - B[14]);
  const c = A[8] * B[8] + A[9] * B[9] + A[10] * B[10];
  return d > TAA.jumpM || c < TAA.jumpCos || Math.abs(pa / pb - 1) > 0.25;
}

// Share of this frame's motion to blur, so streaks look alike at any frame rate.
export function shutterFor(dt, motion = 1) {
  if (!(dt > 0) || !(motion > 0)) return 0;
  return BLUR.shutter * Math.min(1, motion) * Math.min(1.5, Math.max(0.4, 1 / 60 / dt));
}

// Internal and output sizes. With upscaling the canvas keeps its size while the scene is drawn smaller.
export function splitSize(w, h, full, scale, up) {
  const px = k => [Math.max(16, Math.round(w * k)), Math.max(16, Math.round(h * k))];
  if (!up) { const s = px(full * scale); return { out: s, inner: s }; }
  return { out: px(full), inner: px(full * Math.min(1, Math.max(TAA.minScale, scale))) };
}
