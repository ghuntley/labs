// Temperature ramps. Each is authored as the colours wanted on screen and solved back through the
// ACES curve into scene radiance, so fire keeps its hue under filmic tone mapping.

const IN = [0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777];
const OUT = [1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602];
const fit = v => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
const mul = (m, c) => [m[0] * c[0] + m[1] * c[1] + m[2] * c[2], m[3] * c[0] + m[4] * c[1] + m[5] * c[2], m[6] * c[0] + m[7] * c[1] + m[8] * c[2]];
// three.js ACES filmic, linear in, linear display out.
export function aces(c) { return mul(OUT, mul(IN, c.map(v => v / 0.6)).map(fit)).map(v => Math.min(1, Math.max(0, v))); }
export const toLinear = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

// Scene radiance that displays as `target` (linear display values).
export function unAces(target, guess) {
  const t = target.map(v => Math.min(v, 0.97));
  let x = guess ? guess.slice() : t.map(v => v * 1.2 + 0.002);
  for (let i = 0; i < 40; i++) {
    const y = aces(x);
    for (let c = 0; c < 3; c++) {
      const r = (t[c] + 0.004) / (y[c] + 0.004);
      x[c] = Math.min(40, Math.max(0, x[c] * Math.min(1.6, Math.max(0.6, r)) + (t[c] > y[c] ? 0.0005 : 0)));
    }
  }
  return x;
}

// sRGB stops from cold to white hot.
export const RAMPS = {
  fire: [[0, [0, 0, 0]], [0.08, [70, 12, 4]], [0.2, [150, 40, 10]], [0.34, [214, 82, 20]], [0.48, [244, 124, 34]], [0.62, [252, 162, 52]], [0.76, [255, 198, 88]], [0.9, [255, 228, 150]], [1, [255, 246, 214]]],
  gas: [[0, [0, 0, 0]], [0.15, [20, 30, 120]], [0.4, [40, 90, 230]], [0.7, [110, 170, 255]], [1, [225, 240, 255]]],
  ember: [[0, [0, 0, 0]], [0.2, [90, 14, 4]], [0.5, [220, 70, 14]], [0.8, [255, 140, 40]], [1, [255, 210, 130]]],
  spark: [[0, [0, 0, 0]], [0.2, [150, 40, 8]], [0.45, [240, 110, 25]], [0.7, [255, 175, 70]], [1, [255, 235, 180]]],
  plasma: [[0, [0, 0, 0]], [0.15, [90, 20, 110]], [0.4, [230, 80, 60]], [0.7, [255, 170, 110]], [1, [255, 245, 235]]],
};
export const RAMP_NAMES = Object.keys(RAMPS);
export const RAMP_W = 64;

function at(stops, t) {
  let i = 0; while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
  const [t0, a] = stops[i], [t1, b] = stops[i + 1], u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
  return a.map((v, c) => (v + (b[c] - v) * u) / 255);
}

const solved = {};
export function rampTable(name) {
  if (solved[name]) return solved[name];
  const stops = RAMPS[name] || RAMPS.fire, out = new Float32Array(RAMP_W * 3);
  let g = null;
  for (let i = 1; i < RAMP_W; i++) {
    const t = i / (RAMP_W - 1);
    g = unAces(at(stops, t).map(toLinear), g);
    // The hottest end runs past white so that bloom picks it up.
    const over = 1 + 1.6 * Math.max(0, (t - 0.7) / 0.3) ** 2;
    for (let c = 0; c < 3; c++) out[i * 3 + c] = g[c] * over;
  }
  return (solved[name] = out);
}
export function rampAt(name, t, o = [0, 0, 0]) {
  const T = rampTable(name), f = Math.min(1, Math.max(0, t)) * (RAMP_W - 1), i = Math.min(RAMP_W - 2, f | 0), u = f - i;
  for (let c = 0; c < 3; c++) o[c] = T[i * 3 + c] + (T[i * 3 + 3 + c] - T[i * 3 + c]) * u;
  return o;
}
// All ramps as one RGBA float image, a row each.
export function rampImage() {
  const d = new Float32Array(RAMP_W * RAMP_NAMES.length * 4);
  RAMP_NAMES.forEach((n, r) => { const T = rampTable(n); for (let i = 0; i < RAMP_W; i++) { d.set(T.subarray(i * 3, i * 3 + 3), (r * RAMP_W + i) * 4); d[(r * RAMP_W + i) * 4 + 3] = 1; } });
  return { data: d, width: RAMP_W, height: RAMP_NAMES.length };
}
