// Quality tiers. `q` is what other modules read; the extra fields tune the renderer itself.
export const TIERS = ['min', 'low', 'medium', 'high', 'ultra'];

export const QUALITY = {
  // Software-rendered automated tests: flat colours, no shadows, no post.
  min: { scale: 0.5, maxPixels: 2.5e5, shadows: 0, tex: 256, flat: true, lights: 3, particles: 0.2, detail: 0, post: false,
    pom: 0, pomReach: 0, pomShadow: 0, clip: false, ao: 0, contact: 0, gi: false, vol: 0, volLights: 0, dof: 0, bloom: 0, msaa: 0, fxaa: false,
    mirror: 0, probe: 0, cascades: 0, spotShadows: 0, shotShadow: 0, aniso: 1, rich: false, clutter: 0.25, shafts: false, ssr: 0, volume: 0, pcf: 0 },
  // Phones.
  low: { scale: 0.8, maxPixels: 7e5, shadows: 1024, tex: 512, lights: 6, particles: 0.4, detail: 1, post: true,
    pom: 6, pomReach: 6, pomShadow: 0, clip: false, ao: 6, contact: 0, gi: false, vol: 0, volLights: 2, dof: 8, bloom: 4, msaa: 0, fxaa: true,
    mirror: 0, probe: 64, cascades: 1, spotShadows: 0, shotShadow: 0, aniso: 2, rich: false, clutter: 0.5, shafts: true, ssr: 0, volume: 1, pcf: 4 },
  medium: { scale: 1, maxPixels: 1.5e6, shadows: 2048, tex: 1024, lights: 10, particles: 0.7, detail: 2, post: true,
    pom: 14, pomReach: 12, pomShadow: 5, clip: true, ao: 10, contact: 8, gi: false, vol: 12, volLights: 4, dof: 14, bloom: 5, msaa: 0, fxaa: true,
    mirror: 0.4, probe: 128, cascades: 2, spotShadows: 1, shotShadow: 1024, aniso: 4, rich: true, clutter: 0.8, shafts: true, ssr: 0, volume: 2, pcf: 8 },
  high: { scale: 1, maxPixels: 2.4e6, shadows: 2048, tex: 1024, lights: 14, particles: 1, detail: 3, post: true,
    pom: 24, pomReach: 20, pomShadow: 8, clip: true, ao: 14, contact: 12, gi: true, vol: 18, volLights: 6, dof: 22, bloom: 6, msaa: 4, fxaa: false,
    mirror: 0.5, probe: 128, cascades: 2, spotShadows: 2, shotShadow: 1024, aniso: 8, rich: true, clutter: 1, shafts: true, ssr: 16, volume: 3, pcf: 12 },
  ultra: { scale: 1, maxPixels: 4.2e6, shadows: 4096, tex: 2048, lights: 20, particles: 1.3, detail: 4, post: true,
    pom: 36, pomReach: 30, pomShadow: 12, clip: true, ao: 20, contact: 16, gi: true, vol: 28, volLights: 8, dof: 32, bloom: 6, msaa: 4, fxaa: false,
    mirror: 0.75, probe: 256, cascades: 2, spotShadows: 3, shotShadow: 2048, aniso: 16, rich: true, clutter: 1.2, shafts: true, ssr: 28, volume: 3, pcf: 16 },
};

// Chooses a tier for this device. An explicit choice saved under localStorage 'hangover.tier' wins.
export function pickTier() {
  let slow = null;
  try { const s = globalThis.localStorage?.getItem('hangover.tier'); if (QUALITY[s]) return s; slow = globalThis.localStorage?.getItem('hangover.slow'); } catch {}
  const t = detect();
  // a device that could not keep up last time starts one step lower
  return QUALITY[slow] && TIERS.indexOf(slow) < TIERS.indexOf(t) ? slow : t;
}
function detect() {
  if (typeof document === 'undefined') return 'medium';
  const nav = globalThis.navigator || {}, mm = q => !!globalThis.matchMedia?.(q).matches;
  let gpu = '';
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2');
    if (!gl) return 'min';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { return 'low'; }
  return tierFor(gpu, { touch: mm('(pointer: coarse)'), cores: nav.hardwareConcurrency || 4, ua: nav.userAgent || '', px: Math.min(globalThis.screen?.width || 1280, globalThis.screen?.height || 720) });
}

export function tierFor(gpu, { touch = false, cores = 4, ua = '', px = 720 } = {}) {
  gpu = gpu.toLowerCase();
  if (/swiftshader|llvmpipe|softpipe|software|basic render/.test(gpu)) return 'min';
  const mobile = touch || /android|iphone|ipad|mobile/i.test(ua);
  if (mobile) {
    if (/apple/.test(gpu) || /iphone|ipad/i.test(ua)) return px >= 700 ? 'medium' : 'low';
    if (/adreno.*\b(7[3-9]\d|8\d\d)|mali-g7[12]\d|immortalis|xclipse/.test(gpu)) return 'medium';
    return 'low';
  }
  if (/rtx|radeon rx|rx ?[5-9]\d{3}|arc\(tm\) a|apple m[2-9] (pro|max|ultra)/.test(gpu)) return 'high';
  if (/intel/.test(gpu) && !/arc|iris xe/.test(gpu)) return cores >= 8 ? 'medium' : 'low';
  if (/mali|adreno|powervr/.test(gpu)) return 'low';
  return 'medium';
}
