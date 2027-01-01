export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sat = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
export const TAU = Math.PI * 2;
export const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const dampAngle = (a, b, k, dt) => a + wrap(b - a) * (1 - Math.exp(-k * dt));
export const turnTo = (a, b, d) => a + clamp(wrap(b - a), -d, d);
export const easeOut = t => 1 - (1 - sat(t)) ** 3;
export const easeInOut = t => { t = sat(t); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
export const easeBack = t => { t = sat(t); const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

// Heading convention: yaw 0 faces +z, yaw PI/2 faces +x.
export const fx = yaw => Math.sin(yaw);
export const fz = yaw => Math.cos(yaw);
export const yawOf = (x, z) => Math.atan2(x, z);

export function rng(seed = 1) {
  let s = seed >>> 0 || 0x9e3779b9;
  const r = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.chance = p => r() < p;
  return r;
}

export function hash(n) {
  let t = Math.imul((n | 0) ^ 0x27d4eb2d, 0x165667b1);
  t = Math.imul(t ^ (t >>> 15), 0x85ebca6b);
  t ^= t >>> 13;
  return (t >>> 0) / 4294967296;
}

// Critically damped spring stored as {x, v}.
export function spring(s, target, k, dt, zeta = 1) {
  const w = k;
  const steps = dt > 1 / 50 ? Math.ceil(dt * 60) : 1;
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    s.v += ((target - s.x) * w * w - 2 * zeta * w * s.v) * h;
    s.x += s.v * h;
  }
  return s.x;
}

export const fmt = n => Math.round(n).toLocaleString('en-AU');
export const clock = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
