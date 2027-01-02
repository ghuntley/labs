// Colour of a black body. Planck's law is integrated against the CIE 1931 observer (the multi-lobe
// fit of Wyman, Sloan and Shirley) and converted to linear sRGB.
const lobe = (x, m, a, b) => { const t = (x - m) * (x < m ? a : b); return Math.exp(-0.5 * t * t); };
const cieX = l => 1.056 * lobe(l, 599.8, 0.0264, 0.0323) + 0.362 * lobe(l, 442.0, 0.0624, 0.0374) - 0.065 * lobe(l, 501.1, 0.049, 0.0382);
const cieY = l => 0.821 * lobe(l, 568.8, 0.0213, 0.0247) + 0.286 * lobe(l, 530.9, 0.0613, 0.0322);
const cieZ = l => 1.217 * lobe(l, 437.0, 0.0845, 0.0278) + 0.681 * lobe(l, 459.0, 0.0385, 0.0725);

// [r, g, b] at unit luminance, and the relative luminance as a fourth value.
export function blackbody(kelvin) {
  let x = 0, y = 0, z = 0;
  for (let l = 380; l <= 780; l += 10) {
    const m = l * 1e-3; // micrometres
    const p = 1 / (m ** 5 * Math.expm1(14388 / (m * kelvin)));
    x += p * cieX(l); y += p * cieY(l); z += p * cieZ(l);
  }
  const r = 3.2406 * x - 1.5372 * y - 0.4986 * z, g = -0.9689 * x + 1.8758 * y + 0.0415 * z, b = 0.0557 * x - 0.204 * y + 1.057 * z;
  return [Math.max(r, 0) / y, Math.max(g, 0) / y, Math.max(b, 0) / y, y];
}

export const HOT_N = 64;
// Extended fire table for volumes, indexed by log2(energy) over [HOT_LO, HOT_HI].
// Up to the top of the calibrated ramp it follows that ramp, whose stops trace the black-body locus
// as film records it. Beyond, the colour climbs the locus toward 6500 K while the energy keeps
// rising, so an overdriven core burns out through pale gold to white.
export const HOT_LO = -7, HOT_HI = 5;

// Display colour of an overdriven black body. Film holds on to the warmth of the locus far longer
// than a plain clip would, so the chromaticity is stretched before it is encoded.
function overColor(u) {
  const bb = blackbody(2600 + 3400 * u * u), s = [1, bb[1] / bb[0], bb[2] / bb[0]];
  return [1, 0.9 + 0.09 * Math.min(1, s[1] * 1.3), Math.min(0.95, 0.5 + 0.75 * s[2] + 0.2 * u)];
}

// Scene colour that the grade shows as `T`: red rises with `u`, green and blue shares are searched.
function solve(fn, T, r, g0, b0) {
  const col = (g, b) => [r, r * g, r * g * b];
  const err = (g, b) => { const o = fn(...col(g, b)); return (o[0] - T[0]) ** 2 + (o[1] - T[1]) ** 2 + (o[2] - T[2]) ** 2; };
  let g = g0, b = b0, e = err(g, b);
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) { const G = g0 * (1 / g0) ** (i / 10), B = b0 * (1 / b0) ** (j / 10), f = err(G, B); if (f < e) { e = f; g = G; b = B; } }
  for (let st = 0.2; st > 0.02; st *= 0.5) for (let it = 0; it < 4; it++) for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const G = Math.min(1, Math.max(g0, g * 2 ** (a * st))), B = Math.min(1, Math.max(b0, b * 2 ** (c * st))), f = err(G, B); if (f < e) { e = f; g = G; b = B; }
  }
  return { c: col(g, b), g, b };
}

// `fn(r, g, b)` is the grade the colours will be seen through, when known.
export function hotTable(ramp, fn) {
  const n = ramp.length, top = ramp[n - 1], out = [];
  const at = t => { const f = Math.min(1, Math.max(0, t)) * (n - 1), i = Math.min(n - 2, Math.floor(f)), u = f - i; return [0, 1, 2].map(k => ramp[i][k] + (ramp[i + 1][k] - ramp[i][k]) * u); };
  const E0 = 2.6, span = HOT_HI - Math.log2(E0);
  let keys = null;
  if (fn) try {
    const base = at(1 - Math.exp(-E0)), d0 = [...fn(...base)];
    if (d0.every(Number.isFinite)) {
      keys = [base]; let g = Math.min(1, base[1] / base[0]), b = Math.min(1, Math.max(0.01, base[2] / base[1])), prev = d0;
      for (let i = 1; i <= 6; i++) {
        const u = i / 6, T = overColor(u).map((v, j) => Math.max(prev[j], d0[j] + (Math.max(v, d0[j]) - d0[j]) * Math.min(1, 0.3 + u)));
        const s = solve(fn, T, base[0] * 2 ** (u * 1.5), g, b); g = s.g; b = s.b; prev = T; keys.push(s.c);
      }
    }
  } catch (e) { keys = null; }
  for (let i = 0; i < HOT_N; i++) {
    const e = 2 ** (HOT_LO + (HOT_HI - HOT_LO) * i / (HOT_N - 1));
    let c = at(1 - Math.exp(-e));
    if (i === 0) c = [0, 0, 0];
    const u = Math.min(1, Math.max(0, Math.log2(e / E0) / span));
    if (u > 0) {
      if (keys) { const f = u * 6, j = Math.min(5, Math.floor(f)), t = f - j; c = [0, 1, 2].map(k => keys[j][k] + (keys[j + 1][k] - keys[j][k]) * t); }
      else {
        const bb = blackbody(3000 + 3000 * u), k = 2 ** (u * 1.6), w = u * u * (3 - 2 * u);
        c = [0, 1, 2].map(j => c[j] * k + bb[j] * top[0] * 0.3 * w);
      }
    }
    out.push(c);
  }
  return out;
}
