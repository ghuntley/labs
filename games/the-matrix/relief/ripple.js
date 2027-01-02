// Measures fine, pervasive ripple in a height field, such as woven reeds or close slats. When
// such ripple covers only a few pixels, marching through it produces moire, so the shader reads
// a coarser level there. Pure functions.

const LEN = 128, COUNT = 12;

// Ripple along one axis of a height field. `at(x, y)` returns 0..1.
// Returns {period, amp}: period in texels and peak-to-peak height of the detail that covers most
// of the surface, or null when there is none worth filtering.
export function rippleAlong(at, w, h, axis) {
  const len = axis ? h : w, other = axis ? w : h, n = Math.min(LEN, len);
  if (n < 48 || other < 8) return null;
  const L = new Float32Array(n), pre = new Float64Array(n + 1);
  const bands = [{ W: 4, e: 0, g: 0, blocks: [] }, { W: 8, e: 0, g: 0, blocks: [] }];
  for (let k = 0; k < COUNT; k++) {
    const o = Math.floor(((k + 0.37) / COUNT) * other), s = Math.floor(((k * 0.618034) % 1) * (len - n));
    for (let i = 0; i < n; i++) { L[i] = axis ? at(o, s + i) : at(s + i, o); pre[i + 1] = pre[i] + L[i]; }
    for (const b of bands) {
      const W = b.W, half = W >> 1; let acc = 0, cnt = 0, prev = 0;
      for (let i = half; i < n - half; i++) {
        const hp = L[i] - (pre[i + half + 1] - pre[i - half]) / (W + 1);
        acc += hp * hp; b.e += hp * hp;
        if (i > half) b.g += (hp - prev) * (hp - prev);
        prev = hp;
        if (++cnt === 8) { b.blocks.push(acc / 8); acc = 0; cnt = 0; }
      }
    }
  }
  let best = null, score = 0;
  for (const b of bands) {
    if (b.e < 1e-6 || b.g < 1e-9) continue;
    b.blocks.sort((p, q) => p - q);
    // the level most of the surface reaches, so lone joints do not count
    const rms = Math.sqrt(b.blocks[Math.floor(b.blocks.length * 0.4)]);
    // a sinusoid's gradient relates to its energy through its period
    const period = Math.PI / Math.asin(Math.min(1, Math.sqrt(b.g / b.e) / 2));
    // the high-pass keeps part of a sinusoid of this period
    const x = (Math.PI * (b.W + 1)) / period, keep = Math.max(0.35, Math.min(1, 1 - Math.sin(x) / x));
    const amp = Math.min(1, (2.83 * rms) / keep);
    if (amp < 0.15 || period > 10) continue;
    if (amp / period > score) { score = amp / period; best = { period, amp }; }
  }
  return best;
}

export function rippleOf(at, w, h) {
  const u = rippleAlong(at, w, h, 0), v = rippleAlong(at, w, h, 1);
  return u || v ? [u ? u.period : 1, u ? u.amp : 0, v ? v.period : 1, v ? v.amp : 0] : null;
}
