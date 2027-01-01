export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const easeOut = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
export const easeIn = t => clamp(t, 0, 1) ** 3;
export const easeInOut = t => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
export const backOut = t => { t = clamp(t, 0, 1) - 1; return 1 + 2.4 * t * t * t + 1.4 * t * t; };
export const sign = v => (v < 0 ? -1 : 1);

export function rng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  const f = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => a + Math.floor(f() * (b - a + 1));
  f.pick = a => a[Math.floor(f() * a.length)];
  f.chance = p => f() < p;
  return f;
}
export const hash = (...n) => {
  let h = 2166136261;
  for (const v of n) { h ^= v | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; }
  return h >>> 0;
};

// Gravity frames. g=0 falls toward -y; each step turns the frame 90 degrees
// counter-clockwise, so g=1 falls toward +x, g=2 toward +y, g=3 toward -x.
export const RX = [1, 0, -1, 0], RY = [0, 1, 0, -1]; // local right
export const UX = [0, -1, 0, 1], UY = [1, 0, -1, 0]; // local up
export const toU = (g, x, y) => x * RX[g] + y * RY[g];
export const toV = (g, x, y) => x * UX[g] + y * UY[g];
export const wX = (g, u, v) => u * RX[g] + v * UX[g];
export const wY = (g, u, v) => u * RY[g] + v * UY[g];
