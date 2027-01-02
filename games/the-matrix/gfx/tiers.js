// Quality tiers and the automatic governor.
import { TUNE } from './tuning.js';

export const TIERS = ['min', 'low', 'medium', 'high', 'ultra'];

// Contract fields: scale maxPixels shadows texSize lights particles debris cloth crowd post detail.
// `lights` is the number set authors may comfortably place; `maxLights` is the hard clustered budget.
export const QUALITY = {
  min: { scale: 0.5, maxPixels: 2.4e5, shadows: 0, texSize: 256, lights: 3, particles: 0.2, debris: 0.2, cloth: 0, crowd: 0.3, post: 0, detail: 0,
    maxLights: 6, perCell: 2, cascades: 0, spotShadows: 0, msaa: 0, ao: 0, ssr: 0, refl: 0, vol: 0, dof: 0, mblur: 0, bloom: 0, probe: 64, gi: 0, aniso: 1, shadowTaps: 0 },
  low: { scale: 0.7, maxPixels: 8e5, shadows: 1024, texSize: 512, lights: 8, particles: 0.4, debris: 0.4, cloth: 0, crowd: 0.5, post: 1, detail: 1,
    maxLights: 16, perCell: 6, cascades: 1, spotShadows: 0, msaa: 0, ao: 0, ssr: 0, refl: 0, vol: 8, dof: 0, mblur: 0, bloom: 4, probe: 128, gi: 600, aniso: 2, shadowTaps: 4 },
  medium: { scale: 0.85, maxPixels: 1.5e6, shadows: 2048, texSize: 1024, lights: 16, particles: 0.7, debris: 0.7, cloth: 1, crowd: 0.75, post: 2, detail: 2,
    maxLights: 32, perCell: 8, cascades: 2, spotShadows: 1, msaa: 2, ao: 8, ssr: 0, refl: 0.35, vol: 12, dof: 16, mblur: 6, bloom: 5, probe: 128, gi: 1500, aniso: 4, shadowTaps: 8 },
  high: { scale: 1, maxPixels: 2.4e6, shadows: 2048, texSize: 1024, lights: 24, particles: 1, debris: 1, cloth: 1, crowd: 1, post: 3, detail: 3,
    maxLights: 64, perCell: 12, cascades: 3, spotShadows: 2, msaa: 4, ao: 12, ssr: 16, refl: 0.5, vol: 16, dof: 28, mblur: 8, bloom: 6, probe: 256, gi: 3000, aniso: 8, shadowTaps: 12 },
  ultra: { scale: 1, maxPixels: 4.2e6, shadows: 4096, texSize: 2048, lights: 32, particles: 1.4, debris: 1.4, cloth: 2, crowd: 1, post: 4, detail: 4,
    maxLights: 96, perCell: 16, cascades: 3, spotShadows: 3, msaa: 4, ao: 16, ssr: 24, refl: 0.75, vol: 24, dof: 40, mblur: 12, bloom: 6, probe: 256, gi: 5000, aniso: 16, shadowTaps: 16 },
};

export function tierForGpu(name, { coarse = false, memory = 8, cores = 8 } = {}) {
  const r = String(name || '');
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(r)) return 'min';
  if (coarse || /mali|adreno|powervr|apple gpu/i.test(r) && coarse) {
    if (memory <= 3 || /mali-[gt]?[0-5]\d\b|adreno.*[1-5]\d\d\b/i.test(r)) return 'low';
    return /apple|adreno.*[78]\d\d|immortalis|xclipse/i.test(r) ? 'medium' : 'low';
  }
  if (/intel/i.test(r) && !/arc/i.test(r)) return /iris|xe/i.test(r) ? 'medium' : 'low';
  if (/rtx\s*[2-9]0[6-9]0|rtx\s*a[4-6]|rx\s*[6-9][7-9]00|radeon pro w7/i.test(r)) return 'high';
  if (/apple m\d|apple/i.test(r)) return 'high';
  if (/geforce (gtx )?(9|10[0-5])|radeon.*(r[579]|vega [3-8]\b)/i.test(r)) return 'medium';
  if (cores <= 2 || memory <= 2) return 'low';
  return 'high';
}

export function pickTier(want) {
  if (QUALITY[want]) return want;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'min';
    const ext = gl.getExtension('WEBGL_debug_renderer_info'), r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const hdr = !!gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const t = tierForGpu(r, { coarse: matchMedia('(pointer: coarse)').matches, memory: navigator.deviceMemory || 8, cores: navigator.hardwareConcurrency || 8 });
    return !hdr && TIERS.indexOf(t) > 1 ? 'low' : t;
  } catch { return 'min'; }
}

// Pure governor so its timing can be unit tested. Feed real frame times.
export class Governor {
  constructor(o = {}) { this.t = { ...TUNE, ...o }; this.scale = 1; this.reset(); }
  reset() { this.acc = 0; this.n = 0; this.hold = this.t.govSettleSec; this.pinned = 0; this.good = 0; }
  // Returns 'scale' | 'drop' | null.
  update(sec, canDrop = true) {
    const t = this.t;
    if (!t.governor || !(sec > 0) || sec > 0.5) return null; // tab switches and hitches
    if (this.hold > 0) { this.hold -= sec; return null; }
    this.acc += sec; this.n++;
    if (this.acc < t.govWindowSec) return null;
    const ms = (this.acc / this.n) * 1000, span = this.acc; this.acc = 0; this.n = 0;
    if (ms > t.govSlowMs) {
      this.good = 0;
      if (this.scale > t.govMinScale + 1e-3) { this.scale = Math.max(t.govMinScale, this.scale - t.govStepDown * (ms > t.govSlowMs * 1.6 ? 2 : 1)); return 'scale'; }
      this.pinned += span;
      if (canDrop && this.pinned >= t.govDropSec) { this.scale = 0.85; this.reset(); return 'drop'; }
      return null;
    }
    this.pinned = 0;
    if (ms < t.govFastMs && this.scale < 1) {
      this.good += span;
      if (this.good >= t.govWindowSec * 2) { this.good = 0; this.scale = Math.min(1, this.scale + t.govStepUp); return 'scale'; }
    } else this.good = 0;
    return null;
  }
}
