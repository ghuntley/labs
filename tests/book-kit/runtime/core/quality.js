// Quality tiers. Modules read these shared fields and keep their own tables keyed by tier name.
export const TIERS = ['min', 'low', 'medium', 'high', 'ultra'];
export const QUALITY = {
  //        level  tex   texMB  tris   calls  shadow  lights  detail  density
  min:    { level: 0, tex: 256,  texMB: 48,  tris: 150e3, calls: 120, shadow: 0,    lights: 2,  detail: 0, density: 0.25, maxPx: 0.2e6, aniso: 1 },
  low:    { level: 1, tex: 512,  texMB: 96,  tris: 250e3, calls: 120, shadow: 1024, lights: 4,  detail: 1, density: 0.5,  maxPx: 0.8e6, aniso: 2 },
  medium: { level: 2, tex: 1024, texMB: 160, tris: 450e3, calls: 180, shadow: 2048, lights: 8,  detail: 2, density: 0.75, maxPx: 1.4e6, aniso: 4 },
  high:   { level: 3, tex: 2048, texMB: 512, tris: 2e6,   calls: 400, shadow: 2048, lights: 16, detail: 3, density: 1,    maxPx: 2.4e6, aniso: 8 },
  ultra:  { level: 4, tex: 2048, texMB: 900, tris: 4e6,   calls: 600, shadow: 4096, lights: 32, detail: 4, density: 1.3,  maxPx: 4.2e6, aniso: 16 },
};
export const tierOf = name => ({ name: QUALITY[name] ? name : 'high', ...(QUALITY[name] || QUALITY.high) });
// Maps the tier names games already use onto kit tiers.
export function normalizeTier(n) {
  n = String(n || '').toLowerCase();
  if (QUALITY[n]) return n;
  return { minimal: 'min', lowest: 'min', potato: 'min', lite: 'min', minimum: 'min', med: 'medium', mid: 'medium', balanced: 'medium', max: 'ultra', epic: 'ultra', cinematic: 'ultra' }[n] || null;
}
