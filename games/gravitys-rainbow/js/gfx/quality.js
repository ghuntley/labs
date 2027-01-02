// Render tiers. `min` exists for software rendering and automated tests.
export const TIERS = ['min', 'low', 'medium', 'high', 'ultra'];
export const QUALITY = {
  min:    { level: 0, scale: 0.5,  maxPx: 0.25e6, tex: 256,  aniso: 1,  shadow: 0,    cascades: 0, pom: 0,  ao: 0, taa: 0, bloom: 0, dof: 0, ssr: 0, gi: 0, vol: 0, lights: 2,  detail: 0, density: 0.25 },
  low:    { level: 1, scale: 0.75, maxPx: 0.8e6,  tex: 512,  aniso: 2,  shadow: 1024, cascades: 1, pom: 8,  ao: 0, taa: 0, bloom: 1, dof: 0, ssr: 0, gi: 0, vol: 1, lights: 4,  detail: 1, density: 0.5 },
  medium: { level: 2, scale: 1,    maxPx: 1.4e6,  tex: 1024, aniso: 4,  shadow: 2048, cascades: 2, pom: 14, ao: 1, taa: 1, bloom: 1, dof: 1, ssr: 0, gi: 0, vol: 1, lights: 8,  detail: 2, density: 0.75 },
  high:   { level: 3, scale: 1,    maxPx: 2.4e6,  tex: 2048, aniso: 8,  shadow: 2048, cascades: 3, pom: 24, ao: 1, taa: 1, bloom: 1, dof: 1, ssr: 1, gi: 1, vol: 2, lights: 16, detail: 3, density: 1 },
  ultra:  { level: 4, scale: 1,    maxPx: 4.2e6,  tex: 2048, aniso: 16, shadow: 4096, cascades: 4, pom: 40, ao: 2, taa: 1, bloom: 1, dof: 2, ssr: 1, gi: 1, vol: 3, lights: 32, detail: 4, density: 1.3 },
};
export const tier = name => ({ name: QUALITY[name] ? name : 'high', ...(QUALITY[name] || QUALITY.high) });

export function autoTier() {
  const nav = globalThis.navigator || {}, ua = nav.userAgent || '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    const r = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(r)) return 'min';
  } catch { /* no probe */ }
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (nav.maxTouchPoints > 1 && /Mac/.test(nav.platform || ''));
  if (mobile) return (nav.deviceMemory && nav.deviceMemory < 4) || (nav.hardwareConcurrency || 8) < 6 ? 'low' : 'medium';
  return 'high';
}
