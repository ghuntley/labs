// River at Dusk — original sixteen-bar miniature in D. Render on a circular
// tape in a worker; every release, delay and reverb has a path across the seam.
export const rate = 24000,
  bpm = 75,
  bars = 16;
const beat = (rate * 60) / bpm,
  size = beat * 4 * bars,
  tau = 2 * Math.PI;
const hz = n => 440 * 2 ** ((n - 69) / 12);
// Bass, left hand, right hand. Voicings float above the bass (no low thirds).
const chords = [
  [31, 54, 59, 62, 69],
  [30, 52, 57, 61, 66],
  [35, 57, 61, 62, 66],
  [33, 55, 59, 62, 64],
  [28, 54, 55, 59, 62],
  [33, 55, 59, 61, 64],
  [38, 54, 57, 61, 64],
  [36, 52, 55, 59, 62],
  [31, 54, 57, 59, 66],
  [30, 52, 57, 61, 66],
  [35, 54, 57, 62, 69],
  [38, 54, 57, 60, 64],
  [31, 54, 59, 62, 69],
  [28, 55, 59, 62, 66],
  [33, 55, 59, 62, 64],
  [38, 54, 59, 61, 64],
];
const phrases = [
  [
    [1.57, 74],
    [2, 76],
    [2.81, 69],
    [3.55, 71],
  ],
  [],
  [
    [0.57, 73],
    [0.83, 74],
    [2.55, 69],
  ],
  [[3.28, 66]],
  [
    [0.54, 67],
    [1.55, 71],
    [2.55, 74],
  ],
  [
    [0.28, 76],
    [2, 73],
    [2.54, 69],
  ],
  [
    [0.57, 66],
    [1, 64],
  ],
  [],
  [
    [2, 69],
    [2.56, 71],
    [3.27, 78],
  ],
  [
    [0.57, 76],
    [1.28, 73],
  ],
  [
    [1, 74],
    [2.56, 78],
    [3, 81],
  ],
  [[0.54, 76]],
  [
    [0.83, 74],
    [1.28, 71],
    [2, 69],
  ],
  [
    [0.28, 67],
    [3.55, 71],
  ],
  [
    [1.28, 69],
    [2, 64],
  ],
  [
    [1.56, 66],
    [2.55, 64],
    [3.28, 62],
  ],
];
export function river() {
  let seed = 5412;
  const noise = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2147483648 - 1;
  const L = new Float32Array(size),
    R = new Float32Array(size);
  function play(when, seconds, level, pan, fn) {
    const offset = Math.round(when * beat) + size,
      end = Math.ceil(seconds * rate);
    const left = level * (1 - pan),
      right = level * (1 + pan);
    for (let j = 0; j < end; j++) {
      const i = (offset + j) % size,
        s = fn(j / rate) * Math.min(1, j / 30, (end - j) / 417);
      L[i] += s * left;
      R[i] += s * right;
    }
  }
  function tine(b, n, amp, decay, pan) {
    const freq = tau * hz(n),
      detune = 1 + noise() * 0.0016;
    play(b, decay, amp, pan, t => {
      const phi = t * freq,
        bright = Math.exp(-t * 6);
      const wave =
        Math.sin(phi + 0.46 * bright * Math.sin(phi * 2.007)) +
        0.27 * Math.sin(phi * detune) +
        0.12 * Math.sin(phi * 2.001) +
        0.17 * bright * Math.sin(phi * 4.01) +
        0.08 * bright * Math.sin(phi * 7.03);
      return wave * Math.min(1, t * 168) * Math.exp((-t * 3.5) / decay) * (0.9 + 0.1 * Math.sin(t * 29));
    });
  }
  function brush(b, amp, length, fall, tone, pan) {
    let fast = 0,
      slow = 0;
    play(b, length, amp, pan, t => {
      const n = noise();
      fast += (n - fast) * tone;
      slow += (n - slow) * tone * 0.57;
      return (fast - slow) * Math.exp(-fall * t);
    });
  }
  for (let bar = 0; bar < bars; bar++) {
    const b = bar * 4,
      [root, ...notes] = chords[bar];
    notes.forEach((n, i) => {
      tine(b + i * 0.014 + 0.016, n, 0.069 - i * 0.005, 2.8, (i - 2) * 0.15);
      if (bar % 4 !== 3 && i !== 1) tine(b + 2.54 + i * 0.009, n, 0.028, 1.19, 0.14);
    });
    for (const [step, n] of phrases[bar]) tine(b + step, n, 0.047 + noise() * 0.007, 1.62, noise() * 0.28);
    for (const [at, n, len] of [
      [0, root, 1.16],
      [1.78, root + 7, 0.27],
      [2.54, root, 0.88],
    ]) {
      const phase = hz(n) * tau;
      play(
        b + at,
        len,
        0.176,
        0,
        t =>
          Math.min(1, 36 * t) *
          Math.exp((-1.74 * t) / len) *
          (Math.sin(t * phase) + 0.34 * Math.sin(2 * t * phase) + 0.09 * Math.sin(3 * t * phase))
      );
    }
    const rest = bar % 8 === 7;
    for (const step of rest ? [0] : bar % 2 ? [0, 1.8, 2.55] : [0, 1.56, 2.82]) {
      play(
        b + step,
        0.37,
        step ? 0.22 : 0.317,
        0,
        t => Math.sin(tau * (48 * t + 1.28 * (1 - Math.exp(-63 * t)))) * Math.exp(-13 * t)
      );
      brush(b + step, 0.12, 0.07, 77, 0.38, 0);
    }
    for (const step of rest ? [1] : [1, 3]) {
      const at = b + step + 0.034;
      brush(at, 0.361, 0.28, 19, 0.69, 0.052);
      brush(at - 0.046, 0.16, 0.12, 21, 0.4, -0.05);
      play(
        at,
        0.137,
        0.075,
        0.02,
        t => Math.exp(-28 * t) * (Math.sin(tau * 184 * t) + 0.32 * Math.sin(tau * 322 * t))
      );
    }
    if (!rest)
      for (let i = 0; i < 8; i++)
        brush(
          b + i * 0.5 + (i % 2 ? 0.058 : 0) + noise() * 0.009,
          i % 2 ? 0.049 : 0.083,
          i === 7 ? 0.18 : 0.092,
          i === 7 ? 30 : 69,
          0.94,
          i % 2 ? 0.3 : -0.25
        );
  }
  // Short room + tape echo, cross-fed once. Integer cycles keep wow periodic.
  const l = new Float32Array(size),
    r = new Float32Array(size);
  function tape(a, b, out, side) {
    const taps = [733, 1779, 3371, 5919, 14400, 28800];
    let rain = 0,
      warm = 0,
      dust = 0;
    for (let i = 0; i < size; i++) {
      const phase = (tau * i) / size;
      const wow = 6 * Math.sin(phase * 19) + 1.77 * Math.sin(phase * 57) + 0.31 * Math.sin(phase * 193 + side);
      const pos = i + size + wow,
        k = Math.floor(pos),
        f = pos - k;
      let sample = a[k % size] * (1 - f) + a[(k + 1) % size] * f;
      for (let j = 0; j < taps.length; j++)
        sample += b[(k - taps[j] - side * j * 11) % size] * [0.08, 0.08, 0.06, 0.04, 0.084, 0.035][j];
      rain = 0.977 * rain + noise() * 0.023;
      dust *= 0.52;
      if (noise() > 0.9996) dust = noise() * 0.046;
      warm += 0.66 * (sample - warm);
      out[i] = 0.78 * Math.tanh(warm * 1.14 + rain * 0.102 + noise() * 0.005 + dust);
    }
  }
  tape(L, R, l, 1);
  tape(R, L, r, -1);
  return [l, r];
}
