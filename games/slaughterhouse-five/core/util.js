export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
export const turnTo = (a, b, k, dt) => a + wrap(b - a) * (1 - Math.exp(-k * dt));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));

export function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function rng(seed) {
  let a = (typeof seed === 'string' ? hash(seed) : seed) >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r(); r.pick = l => l[Math.floor(r() * l.length)]; r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  return r;
}

function h2(x, y) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(h2(xi, yi), h2(xi + 1, yi), u), lerp(h2(xi, yi + 1), h2(xi + 1, yi + 1), u), v) * 2 - 1;
}
export function fbm(x, y, o = 4) { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; } return s; }

/** Break a long line into pages of about `max` characters, at natural pauses. */
export function pages(text, max) {
  if (text.length <= max) return [text];
  const n = Math.ceil(text.length / max), out = []; let rest = text;
  for (let k = n; k > 1; k--) {
    const want = rest.length / k; let best = -1, bs = 1e9;
    for (const m of rest.matchAll(/([.!?;:,—]?)["”’)]? /g)) {
      const i = m.index + m[0].length; if (i < 12 || rest.length - i < 12) continue;
      const s = Math.abs(i - want) / want - (/[.!?]/.test(m[1]) ? 0.45 : m[1] ? 0.25 : 0);
      if (s < bs) { bs = s; best = i; }
    }
    if (best < 0) break;
    out.push(rest.slice(0, best).trim()); rest = rest.slice(best);
  }
  out.push(rest); return out;
}
