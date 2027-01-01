export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const MAX = 1e300;
export const cap = v => (v !== v ? 0 : v > MAX ? MAX : v < 0 ? 0 : v);

export function rng(seed) {
  let s = seed >>> 0 || 1;
  const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.get = () => s; f.set = v => { s = v >>> 0; };
  return f;
}
export const hash = n => { let t = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b); t ^= t >>> 13; t = Math.imul(t, 0xc2b2ae35); t ^= t >>> 16; return (t >>> 0) / 4294967296; };

const SUF = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
export function fmt(n) {
  if (n === Infinity) return '∞';
  if (!(n === n)) return '0';
  if (n < 0) return '-' + fmt(-n);
  if (n < 1000) return n < 10 && n % 1 ? (Math.floor(n * 10) / 10).toString() : Math.floor(n).toString();
  const e = Math.floor(Math.log10(n) + 1e-12);
  if (e >= 36) { let m = n / 10 ** e, x = e; if (m >= 9.995) { m = 1; x++; } return `${m.toFixed(2)}e${x}`; }
  let g = Math.floor(e / 3), m = n / 10 ** (g * 3);
  if (m >= 999.5) { m = 1; g++; if (g >= SUF.length) return `1.00e${g * 3}`; }
  return (m < 9.995 ? m.toFixed(2) : m < 99.95 ? m.toFixed(1) : m.toFixed(0)) + SUF[g];
}
export const mult = n => '×' + (n < 100 ? (Math.round(n * 100) / 100).toString() : fmt(n));
export const pct = f => (f < 10 ? `${Math.round(f * 1000) / 10}%` : `${fmt(f * 100)}%`);
export function dur(s) {
  if (!isFinite(s)) return '∞';
  s = Math.max(0, Math.ceil(s));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`;
  return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
}
