// Quick grade trims laid over the look in the final pass: per set (`env.gradeTrim`), standing
// (`R.gradeTrim`, `g.gradeTrim`) and per shot (`light.grade`). They cost nothing to change.
import { toColor } from './lights.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, d, a, b) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : d);
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

export const neutralTrim = () => ({ ev: 0, contrast: 1, sat: 1, gain: [1, 1, 1], shadows: [1, 1, 1], highlights: [1, 1, 1], vignette: 1, bloom: 1, grain: 1, black: 0 });

// A tint at unit luminance. Arrays are linear multipliers; anything else is a colour.
function tint(v) {
  if (v === undefined || v === null) return null;
  let c;
  if (Array.isArray(v)) c = [num(v[0], 1, 0, 4), num(v[1], 1, 0, 4), num(v[2], 1, 0, 4)];
  else { const t = toColor(v); c = [t.r, t.g, t.b]; }
  const l = lum(c); return l > 1e-4 ? c.map(x => clamp(x / l, 0.2, 3)) : null;
}

// Combine trims: stops add, multipliers multiply.
export function combineTrims(...list) {
  const o = neutralTrim();
  for (let t of list) {
    if (t === undefined || t === null || t === false) continue;
    if (typeof t === 'number') t = { ev: t };
    if (typeof t !== 'object') continue;
    o.ev += num(t.ev ?? t.exposure, 0, -6, 6);
    o.contrast *= num(t.contrast, 1, 0.5, 2);
    o.sat *= num(t.sat ?? t.saturation, 1, 0, 3);
    o.vignette *= num(t.vignette, 1, 0, 4); o.bloom *= num(t.bloom, 1, 0, 6); o.grain *= num(t.grain, 1, 0, 4);
    o.black += num(t.black, 0, -0.1, 0.1);
    const w = num(t.warm ?? t.temp, 0, -1, 1), m = num(t.magenta, 0, -1, 1);
    const mul = (dst, c) => { if (c) for (let i = 0; i < 3; i++) dst[i] *= c[i]; };
    if (w || m) mul(o.gain, tint([1 + 0.25 * w + 0.08 * m, 1 - 0.15 * m, 1 - 0.25 * w + 0.08 * m]));
    mul(o.gain, tint(t.tint ?? t.balance)); mul(o.shadows, tint(t.shadows)); mul(o.highlights, tint(t.highlights));
  }
  o.ev = clamp(o.ev, -6, 6); o.contrast = clamp(o.contrast, 0.5, 2);
  return o;
}

export const isNeutral = t => !t || (Math.abs(t.ev) < 1e-3 && Math.abs(t.contrast - 1) < 1e-3 && Math.abs(t.sat - 1) < 1e-3 && Math.abs(t.black) < 1e-4 && [t.gain, t.shadows, t.highlights].every(c => c.every(v => Math.abs(v - 1) < 1e-3)));

export function easeTrim(cur, to, k) {
  for (const f in to) {
    if (Array.isArray(to[f])) for (let i = 0; i < 3; i++) cur[f][i] += (to[f][i] - cur[f][i]) * k;
    else cur[f] += (to[f] - cur[f]) * k;
  }
  return cur;
}
