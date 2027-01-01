export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const angleTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const turn = (a, b, max) => { const d = wrap(b - a); return Math.abs(d) <= max ? b : wrap(a + Math.sign(d) * max); };
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

export function rng(seed) {
  let s = seed >>> 0 || 1;
  const f = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f();
  f.int = n => Math.floor(f() * n);
  f.pick = a => a[Math.floor(f() * a.length)];
  f.shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return f;
}

/** Is point (x, z) inside a ground shape? pad shrinks (negative) or grows it. */
export function inShape(s, x, z, pad = 0) {
  const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
  switch (s.shape) {
    case 'cone': {
      if (d > s.r + pad) return false;
      if (d < 1) return true;
      return Math.abs(wrap(Math.atan2(dx, dz) - s.a)) <= s.arc / 2 + pad / Math.max(d, 1);
    }
    case 'line': {
      const fx = Math.sin(s.a), fz = Math.cos(s.a), along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
      return along >= -pad && along <= s.r + pad && side <= s.w / 2 + pad;
    }
    case 'ring': return d <= s.r + pad && d >= s.inner - pad;
    default: return d <= s.r + pad;
  }
}
