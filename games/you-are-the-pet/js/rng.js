export function rng(seed = 1) {
  let s = seed >>> 0 || 0x9e3779b9;
  const f = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => a + Math.floor(f() * (b - a + 1));
  f.pick = list => list[Math.floor(f() * list.length)];
  f.chance = p => f() < p;
  f.weighted = weights => {
    const e = Object.entries(weights);
    let r = f() * e.reduce((s, [, w]) => s + w, 0);
    for (const [k, w] of e) if ((r -= w) <= 0) return k;
    return e[e.length - 1][0];
  };
  return f;
}
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const approach = (v, to, d) => (v < to ? Math.min(to, v + d) : Math.max(to, v - d));
export const lerp = (a, b, t) => a + (b - a) * t;
