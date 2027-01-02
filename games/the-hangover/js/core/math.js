// Small vector and random helpers. Positions are plain [x, y, z] arrays in metres.
// Y is up. A heading of 0 faces +Z and grows toward +X.

export const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const easeOut = t => 1 - (1 - clamp(t)) ** 3;
export const easeInOut = t => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
export const linear = t => clamp(t);
export const EASES = { ease, inOut: easeInOut, out: easeOut, linear };
export const follow = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const toward = (a, b, step) => (a < b ? Math.min(b, a + step) : Math.max(b, a - step));

export const TAU = Math.PI * 2;
export const wrapAngle = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const turnToward = (a, b, step) => a + clamp(wrapAngle(b - a), -step, step);
export const followAngle = (a, b, rate, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-rate * dt));

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const along = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
export const mixV = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const length = a => Math.hypot(a[0], a[1], a[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
export const unit = a => { const l = length(a); return l > 1e-9 ? scale(a, 1 / l) : [0, 0, 0]; };
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const ahead = h => [Math.sin(h), 0, Math.cos(h)];
export const rightOf = h => [-Math.cos(h), 0, Math.sin(h)];
export const headingTo = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);
// A point offset from `p` in the frame of someone facing `h`.
export const offset = (p, h, right = 0, up = 0, fwd = 0) => {
  const s = Math.sin(h), c = Math.cos(h);
  return [p[0] - c * right + s * fwd, p[1] + up, p[2] + s * right + c * fwd];
};
// Headings for the four compass directions used in layouts: north is -Z.
export const FACE = { n: Math.PI, s: 0, e: Math.PI / 2, w: -Math.PI / 2 };

export function random(seed = 1) {
  let s = (seed >>> 0) || 0x9e3779b9;
  const r = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = list => list[Math.floor(r() * list.length)];
  r.chance = p => r() < p;
  r.shuffle = list => { const o = [...list]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
  return r;
}
export function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
