// Lighting and grade presets.
const warm = { lift: [0.004, 0.003, 0.002], gain: [1.03, 1.0, 0.96] };
export const LOOKS = {
  day: { env: 'day', sun: 3.4, sunCol: [1, 0.95, 0.86], light: 0.85, sky: 1.1, fog: 0.0022, fogH: 0.02, exposure: 0.95, sat: 1.05, contrast: 1.06, rays: 0.15 },
  tropic: { env: 'day', sun: 3.6, sunCol: [1, 0.93, 0.8], light: 0.9, sky: 1.15, fog: 0.002, fogH: 0.02, exposure: 0.95, sat: 1.12, contrast: 1.08, gain: [1.03, 1.0, 0.95], rays: 0.2 },
  golden: { env: 'golden', sun: 3.6, sunCol: [1, 0.7, 0.42], sunEl: 16, light: 0.75, sky: 0.85, fog: 0.0028, fogH: 0.03, scatter: 0.35, exposure: 1.0, sat: 1.12, contrast: 1.12, rays: 0.18, haze: 0.35, ...warm },
  dusk: { key: -3.5, env: 'dusk', sun: 2.4, sunCol: [1, 0.55, 0.32], sunEl: 10, light: 0.6, sky: 0.7, tint: [1.1, 0.85, 0.8], fog: 0.0035, fogH: 0.03, scatter: 0.4, exposure: 1.1, sat: 1.12, contrast: 1.12, rays: 0.18, haze: 0.4, lift: [0.01, 0.005, 0.02] },
  dawn: { env: 'golden', sun: 2.8, sunCol: [1, 0.78, 0.62], sunEl: 13, light: 0.8, sky: 0.8, tint: [1.0, 0.95, 1.05], fog: 0.005, fogH: 0.08, scatter: 0.35, exposure: 1.0, sat: 1.05, contrast: 1.1, rays: 0.18, haze: 0.5 },
  overcast: { vol: 0.002, env: 'overcast', sun: 1.3, sunCol: [0.92, 0.96, 1], sunEl: 45, light: 1.15, sky: 0.9, fog: 0.006, fogH: 0.03, scatter: 0, exposure: 1.0, sat: 0.95, contrast: 1.12, rays: 0, disc: 0, gain: [0.97, 1, 1.04] },
  storm: { vol: 0.002, env: 'storm', sun: 1.2, sunCol: [0.85, 0.9, 1], sunEl: 40, light: 1.0, sky: 0.8, tint: [0.85, 0.9, 1], fog: 0.01, fogH: 0.03, scatter: 0, exposure: 1.0, sat: 0.8, contrast: 1.12, rays: 0, disc: 0, wet: 0.8 },
  mist: { vol: 0.004, env: 'overcast', sun: 1.6, sunCol: [1, 0.97, 0.9], sunEl: 35, light: 1.0, sky: 0.85, fog: 0.02, fogH: 0.06, scatter: 0.2, exposure: 1.0, sat: 0.95, contrast: 1.1, rays: 0.15, disc: 0, haze: 0.9 },
  night: { key: -4.2, vol: 0.004, lampVol: 0.012, env: 'night', sun: 0.9, sunCol: [0.55, 0.7, 1], sunEl: 35, light: 0.35, sky: 0.12, tint: [0.6, 0.75, 1.1], fog: 0.008, fogH: 0.04, scatter: 0.2, exposure: 1.5, sat: 0.85, contrast: 1.1, rays: 0, disc: 0.3, bloom: 0.4, thresh: 0.8, glow: 6 },
  fire: { key: -3.6, vol: 0.004, lampVol: 0.006, env: 'dusk', sun: 1.6, sunCol: [1, 0.5, 0.25], sunEl: 14, light: 0.45, sky: 0.35, tint: [1.2, 0.6, 0.4], fogCol: [0.22, 0.09, 0.045], fog: 0.012, fogH: 0.03, scatter: 0.8, exposure: 1.3, sat: 1.0, contrast: 1.12, rays: 0.3, bloom: 0.4, haze: 0.9, glow: 6 },
  smoke: { vol: 0.004, env: 'storm', sun: 2.6, sunCol: [1, 0.72, 0.48], sunEl: 30, light: 0.7, sky: 0.6, tint: [1.05, 0.8, 0.62], fogCol: [0.26, 0.2, 0.16], fog: 0.006, fogH: 0.025, scatter: 0.3, exposure: 1.05, sat: 0.95, contrast: 1.14, rays: 0.15, haze: 0.8 },
  jungle: { vol: 0.008, env: 'day', sun: 4.0, sunCol: [1, 0.93, 0.75], sunEl: 50, light: 0.7, sky: 1.0, fogCol: [0.16, 0.24, 0.15], fog: 0.011, fogH: 0.04, scatter: 0.4, exposure: 1.25, sat: 1.12, contrast: 1.1, rays: 0.35, haze: 0.6 },
  snow: { key: -2.4, vol: 0.002, env: 'overcast', sun: 1.4, sunCol: [0.95, 0.97, 1], sunEl: 30, light: 0.9, sky: 0.9, fog: 0.012, fogH: 0.03, scatter: 0.2, exposure: 0.85, sat: 0.8, rays: 0, disc: 0, gain: [0.96, 1, 1.06], haze: 0.8 },
  // interiors
  room: { env: 'room', sun: 2.2, sunCol: [1, 0.88, 0.7], sunDir: [-0.6, 0.55, -0.4], light: 0.55, fog: 0.004, fogCol: [0.2, 0.16, 0.12], scatter: 0, exposure: 1.25, bg: [0.05, 0.04, 0.03], shadowR: 16, rays: 0, vignette: 0.35, ...warm },
  dim: { key: -3.6, lampVol: 0.006, env: 'room', sun: 0.5, sunCol: [0.6, 0.7, 1], sunDir: [-0.5, 0.6, -0.5], light: 0.3, fog: 0.006, fogCol: [0.08, 0.07, 0.06], scatter: 0, exposure: 1.5, bg: [0.02, 0.02, 0.02], shadowR: 16, rays: 0, vignette: 0.4, bloom: 0.35, ...warm },
  hall: { key: -2.9, vol: 0.005, lampVol: 0.004, env: 'hall', sun: 1.6, sunCol: [1, 0.9, 0.75], sunDir: [0.4, 0.8, -0.4], light: 0.8, fog: 0.006, fogCol: [0.3, 0.26, 0.2], scatter: 0, exposure: 1.15, bg: [0.1, 0.09, 0.08], shadowR: 20, rays: 0, ...warm },
  works: { lampVol: 0.005, env: 'works', sun: 1.2, sunCol: [0.9, 0.95, 1], sunDir: [0.3, 0.9, 0.3], light: 0.7, fog: 0.01, fogCol: [0.12, 0.13, 0.14], scatter: 0, exposure: 1.3, bg: [0.03, 0.03, 0.035], shadowR: 18, rays: 0, gain: [0.97, 1, 1.03] },
  cave: { key: -3.8, vol: 0.004, lampVol: 0.004, env: 'works', sun: 0.35, sunCol: [1, 0.8, 0.6], sunDir: [0.3, 0.9, 0.4], light: 0.35, fog: 0.03, fogCol: [0.05, 0.04, 0.035], scatter: 0, exposure: 1.6, bg: [0.02, 0.015, 0.01], shadowR: 16, rays: 0, bloom: 0.4, thresh: 0.8, vignette: 0.4, hemi: 0.25 },
  crypt: { key: -3.7, lampVol: 0.006, env: 'works', sun: 0.8, sunCol: [0.6, 0.8, 1], sunDir: [0.2, 0.95, 0.3], light: 0.5, fog: 0.015, fogCol: [0.04, 0.08, 0.12], scatter: 0, exposure: 1.4, bg: [0.02, 0.04, 0.06], shadowR: 20, rays: 0, bloom: 0.45, thresh: 0.8, gain: [0.95, 1.02, 1.08], glow: 5 },
  sub: { key: -3.9, lampVol: 0.005, env: 'works', sun: 0.4, sunCol: [1, 0.7, 0.5], sunDir: [0.2, 0.95, 0.3], light: 0.45, fog: 0.03, fogCol: [0.08, 0.06, 0.05], scatter: 0, exposure: 1.5, bg: [0.02, 0.02, 0.02], shadowR: 12, rays: 0, bloom: 0.4, thresh: 0.8, vignette: 0.42, hemi: 0.2 },
  office: { vol: 0.005, lampVol: 0.003, env: 'hall', sun: 1.8, sunCol: [1, 0.97, 0.92], sunDir: [-0.5, 0.7, -0.5], light: 0.9, fog: 0.003, fogCol: [0.3, 0.3, 0.3], scatter: 0, exposure: 1.05, bg: [0.2, 0.2, 0.2], shadowR: 16, rays: 0 },
  under: { under: true, vol: 0.01, env: 'day', sun: 1.6, sunCol: [0.5, 0.85, 1], sunDir: [0.2, 1, 0.2], light: 0.8, fog: 0.035, fogH: 0.001, fogCol: [0.03, 0.2, 0.28], bg: [0.03, 0.2, 0.28], scatter: 0.5, exposure: 1.3, sat: 1.0, rays: 0, vignette: 0.55, gain: [0.85, 1.02, 1.1] },
};
// 1940s chapters get a slightly faded, warmer stock; the 1990s a cooler one.
export function grade(name, era, extra = {}) {
  const L = { ...LOOKS[name], ...extra };
  if (era === 40) { L.sat = (L.sat ?? 1) * 0.94; L.grain = 0.022; L.lift = (L.lift || [0, 0, 0]).map((v, i) => v + [0.003, 0.002, 0][i]); L.gain = (L.gain || [1, 1, 1]).map((v, i) => v * [1.03, 1.0, 0.95][i]); }
  L.contrast = (L.contrast ?? 1.05) + 0.04;
  if (era !== 40) { L.gain = (L.gain || [1, 1, 1]).map((v, i) => v * [0.99, 1.0, 1.02][i]); }
  return L;
}
