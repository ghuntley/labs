export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const ease = t => (t = clamp(t, 0, 1), t * t * (3 - 2 * t));
export const easeOut = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
export const easeBack = t => { t = clamp(t, 0, 1) - 1; return 1 + 2.4 * t * t * t + 1.4 * t * t; };
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

export function rng(seed = 1) {
  let s = seed >>> 0;
  const f = () => { let t = (s = (s + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.r = (a, b) => a + f() * (b - a); f.i = n => Math.floor(f() * n); f.pick = a => a[Math.floor(f() * a.length)];
  return f;
}
/** Shared cosmetic randomness; reseeded for deterministic capture. */
export let R = rng(12345);
export const reseed = s => { R = rng(s); };
export const rnd = (a = 0, b = 1) => a + R() * (b - a);

export function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; }
