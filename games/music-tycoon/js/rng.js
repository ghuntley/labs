// Small deterministic helpers. The generator state is one uint32 so it can live in a save.
export function next(o, key = 'rng') {
  o[key] = (o[key] + 0x6d2b79f5) >>> 0;
  let t = o[key];
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function rng(seed) {
  const o = { rng: seed >>> 0 };
  const r = () => next(o);
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.range = (a, b) => a + r() * (b - a);
  r.pick = list => list[Math.floor(r() * list.length)];
  r.chance = p => r() < p;
  r.shuffle = list => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  r.weighted = (list, w) => { let sum = 0; for (const x of list) sum += w(x); let v = r() * sum; for (const x of list) { v -= w(x); if (v <= 0) return x; } return list[list.length - 1]; };
  return r;
}
export function hash(...parts) {
  let h = 2166136261;
  for (const p of parts) {
    const s = String(p);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= 0x9e37; h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return h >>> 0;
}
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
