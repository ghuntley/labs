export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
export const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
export function rng(seed = 1) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Damped spring, stable at any frame time.
export class Spring {
  constructor(hz = 3, zeta = 0.5, x = 0) { this.w = hz * Math.PI * 2; this.z = zeta; this.x = x; this.v = 0; }
  step(target, dt) {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += ((target - this.x) * this.w * this.w - 2 * this.z * this.w * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
  kick(v) { this.v += v; return this; }
  reset(x = 0) { this.x = x; this.v = 0; return this; }
}
// Smooth value noise in -1..1.
export function noise1(x, seed = 0) {
  const i = Math.floor(x), f = x - i, h = n => { const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const u = f * f * (3 - 2 * f); return lerp(h(i), h(i + 1), u);
}
