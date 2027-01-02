// Quality tiers and the automatic governor.
import { TUNE } from './tuning.js';
import { probeGpu, readDevice, readCeiling } from './device.js';

export const TIERS = ['min', 'low', 'medium', 'high', 'ultra'];

// Contract fields: scale maxPixels shadows texSize lights particles debris cloth crowd post detail.
// `lights` is the number set authors may comfortably place; `maxLights` is the hard clustered budget.
// `perCellFixed` is how far a crowded cell may grow past `perCell` when exposure is fixed.
// `shareTrim` relieves severely trimmed lights (lightshare.js); `leanFigures` draws cheaper
// characters in shadow and reflection passes (figures.js). `contact` is the number of steps of a
// contact shadow ray; `aoDiv` runs occlusion at that fraction of the frame instead of half.
export const QUALITY = {
  min: { scale: 0.5, maxPixels: 2.4e5, shadows: 0, texSize: 256, lights: 3, particles: 0.2, debris: 0.2, cloth: 0, crowd: 0.3, post: 0, detail: 0,
    maxLights: 6, perCell: 2, cascades: 0, spotShadows: 0, msaa: 0, ao: 0, contact: 0, ssr: 0, refl: 0, vol: 0, dof: 0, mblur: 0, bloom: 0, probe: 64, gi: 0, aniso: 1, shadowTaps: 0 },
  low: { scale: 0.7, maxPixels: 8e5, shadows: 1024, texSize: 512, lights: 8, particles: 0.4, debris: 0.4, cloth: 0, crowd: 0.5, post: 1, detail: 1,
    maxLights: 16, perCell: 6, perCellFixed: 12, shareTrim: true, leanFigures: true, cascades: 1, spotShadows: 0, msaa: 0, ao: 4, aoDiv: 4, contact: 6, contactKeys: 2, contactBodies: 4, ssr: 0, refl: 0, vol: 8, dof: 8, mblur: 0, bloom: 4, probe: 128, gi: 600, aniso: 2, shadowTaps: 4 },
  medium: { scale: 0.85, maxPixels: 1.5e6, shadows: 2048, texSize: 1024, lights: 16, particles: 0.7, debris: 0.7, cloth: 1, crowd: 0.75, post: 2, detail: 2,
    maxLights: 32, perCell: 8, perCellFixed: 12, shareTrim: true, leanFigures: true, cascades: 2, spotShadows: 1, msaa: 2, ao: 8, contact: 8, contactKeys: 3, contactBodies: 6, ssr: 0, refl: 0.35, vol: 12, dof: 16, playDof: 6, mblur: 6, bloom: 5, probe: 128, gi: 1500, aniso: 4, shadowTaps: 8 },
  high: { scale: 1, maxPixels: 2.4e6, shadows: 2048, texSize: 1024, lights: 24, particles: 1, debris: 1, cloth: 1, crowd: 1, post: 3, detail: 3,
    maxLights: 64, perCell: 12, cascades: 3, spotShadows: 2, msaa: 4, ao: 12, contact: 12, contactKeys: 4, contactBodies: 8, ssr: 16, refl: 0.5, vol: 16, dof: 28, playDof: 8, mblur: 8, bloom: 6, probe: 256, gi: 3000, aniso: 8, shadowTaps: 12 },
  ultra: { scale: 1, maxPixels: 4.2e6, shadows: 4096, texSize: 2048, lights: 32, particles: 1.4, debris: 1.4, cloth: 2, crowd: 1, post: 4, detail: 4,
    maxLights: 96, perCell: 16, cascades: 3, spotShadows: 3, msaa: 4, ao: 16, contact: 16, contactKeys: 4, contactBodies: 8, ssr: 24, refl: 0.75, vol: 24, dof: 40, playDof: 10, mblur: 12, bloom: 6, probe: 256, gi: 5000, aniso: 16, shadowTaps: 16 },
};

// Memory allowances per tier. texBudget: MB of library textures kept resident. keep: chapters an
// unused resource survives. probes: reflection captures per set. texSqueeze: when one set alone
// is over budget, its least visible maps are held smaller.
// hdri: widest panorama kept (0 = none).
const MEMORY = {
  min: { texBudget: 24, probes: 0, keep: 1, hdri: 0 }, low: { texBudget: 80, probes: 1, keep: 1, hdri: 1024 }, medium: { texBudget: 192, probes: 3, keep: 1, hdri: 2048 },
  high: { texBudget: 384, probes: 6, keep: 2, hdri: 2048 }, ultra: { texBudget: 640, probes: 6, keep: 2, hdri: 2048 },
};
// faceShadow: size of the shadow map kept for the face in close-up (shotlight.js).
// taa: temporal antialiasing in place of multisampling; `msaa` is what remains without it.
// closeup: light spreading under skin and fine shadows on faces (closeup.js). bokeh: samples of the finer lens blur.
const EXTRA = {
  min: { faceShadow: 0, taa: 0, closeup: 0, bokeh: 0 }, low: { faceShadow: 0, taa: 0, closeup: 0, bokeh: 0 }, medium: { faceShadow: 512, taa: 1, closeup: 0, bokeh: 0 },
  high: { faceShadow: 1024, taa: 2, closeup: 1, bokeh: 40 }, ultra: { faceShadow: 2048, taa: 2, closeup: 2, bokeh: 64 },
};
const EXTRA_HANDHELD = { faceShadow: 0, taa: 0, closeup: 0, bokeh: 0 };
// Phones and tablets draw the same effects with smaller buffers and tighter allowances.
const HANDHELD = {
  min: { texBudget: 16 },
  low: { texBudget: 56, texSqueeze: true },
  medium: { shadows: 1024, hdri: 1024, contact: 6, contactKeys: 2, contactBodies: 4, playDof: 0, texBudget: 80, texSqueeze: true, texSize: 768, dataSize: 512, probes: 2 },
  high: { shadows: 1536, contact: 8, contactKeys: 3, contactBodies: 6, playDof: 6, texBudget: 112, texSqueeze: true, dataSize: 768, probes: 3, keep: 1, msaa: 2 },
  ultra: { shadows: 2048, contact: 12, playDof: 8, texBudget: 160, texSqueeze: true, texSize: 1024, probes: 3, keep: 1, msaa: 2 },
};

// Settings for a tier on this device. `caps` comes from probeGpu, `dev` from readDevice.
export function qualityFor(t, caps = { hdr: true, samples: 4, maxTexture: 8192 }, dev = {}) {
  const q = { ...QUALITY[t], ...MEMORY[t], ...EXTRA[t], ...(dev.mobile ? { ...HANDHELD[t], ...EXTRA_HANDHELD } : {}), tier: t, handheld: !!dev.mobile, ldr: !caps.hdr };
  // No float render targets: no HDR chain and no prefiltered environment.
  if (!caps.hdr) Object.assign(q, { taa: 0, closeup: 0, bokeh: 0, msaa: 0, ssr: 0, vol: 0, ao: 0, contact: 0, dof: 0, playDof: 0, mblur: 0, bloom: 0, refl: 0, post: 0, probes: 0, hdri: 0 });
  q.env = caps.hdr && q.detail > 0;
  q.msaa = Math.min(q.msaa, caps.samples ?? 4); if (q.msaa < 2) q.msaa = 0;
  return q;
}

const MOBILE_GPU = /^(?!.*(direct3d|d3d1|adreno\W*(tm\W*)?x1)).*(mali|immortalis|adreno|powervr|xclipse|maleoon|tegra)/i;

function androidTier(r, memory) {
  if (memory && memory <= 3) return 'low';
  let m;
  if ((m = /adreno\D*(\d)(\d)\d/i.exec(r))) { const g = +m[1] * 10 + +m[2]; return g >= 70 || g === 65 || g === 66 ? 'medium' : 'low'; }
  if (/immortalis|xclipse|maleoon/i.test(r)) return 'medium';
  if ((m = /mali[-\s]*g(\d+)/i.exec(r))) { const n = +m[1]; return (n >= 76 && n < 100) || n >= 610 ? 'medium' : 'low'; }
  return 'low';
}

// `coarse`, `memory`, `cores` as before; `mobile`, `ios`, `tablet`, `short` refine the choice.
export function tierForGpu(name, { coarse = false, memory = 8, cores = 8, mobile, ios, tablet = false, short = 0 } = {}) {
  const r = String(name || '');
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(r)) return 'min';
  const apple = /apple/i.test(r);
  if (ios || (mobile === undefined && coarse && apple)) {
    // Safari hides the chip. Few cores or a very small screen mean an old or small device.
    if (cores && cores <= 2) return 'low';
    if (!tablet && short && short <= 320) return 'low';
    return 'medium';
  }
  if (MOBILE_GPU.test(r)) return androidTier(r, memory);
  if (mobile) return 'low';
  if (coarse && mobile === undefined) return 'low';
  if (/intel/i.test(r) && !/arc/i.test(r)) return /iris|xe/i.test(r) ? 'medium' : 'low';
  if (/rtx\s*[2-9]0[6-9]0|rtx\s*a[4-6]|rx\s*[6-9][7-9]00|radeon pro w7/i.test(r)) return 'high';
  if (apple) return 'high';
  if (/geforce (gtx )?(9|10[0-5])|radeon.*(r[579]|vega [3-8]\b)/i.test(r)) return 'medium';
  if ((cores && cores <= 2) || (memory && memory <= 2)) return 'low';
  return 'high';
}

export const isMobileGpu = name => MOBILE_GPU.test(String(name || ''));
const lower = (a, b) => (QUALITY[b] && TIERS.indexOf(b) < TIERS.indexOf(a) ? b : a);

// Automatic choice for a probed device.
// Android browsers in desktop mode hide behind a Linux user agent; their GPU gives them away.
export function fitDevice(dev, caps) {
  if (!dev.mobile && isMobileGpu(caps.gpu)) return { ...dev, mobile: true, android: true, tablet: dev.short >= 600, phone: dev.short < 600 };
  return dev;
}

export function autoTier(caps, dev, ceiling = null) {
  dev = fitDevice(dev, caps);
  let t = tierForGpu(caps.gpu, { coarse: dev.coarse, memory: dev.memory, cores: dev.cores, mobile: dev.mobile, ios: dev.ios, tablet: dev.tablet, short: dev.short });
  if (!caps.hdr) t = lower(t, 'low');
  return lower(t, ceiling);
}

export function pickTier(want) {
  if (QUALITY[want]) return want;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'min';
    const caps = probeGpu(gl);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return autoTier(caps, readDevice(), readCeiling());
  } catch { return 'min'; }
}

// Pure governor so its timing can be unit tested. Feed real frame times.
// Browsers sometimes cap frames at 30 Hz (iOS Low Power Mode, battery savers). When lowering the
// resolution does not move a steady 30 Hz cadence, the governor accepts that cadence.
export class Governor {
  constructor(o = {}) { this.t = { ...TUNE, ...o }; this.scale = 1; this.capMs = 0; this.strikes = 0; this.reset(); }
  reset() { this.acc = 0; this.n = 0; this.steady = 0; this.hold = this.t.govSettleSec; this.pinned = 0; this.good = 0; this.trial = null; this.since = 1e9; }
  // Returns 'scale' | 'drop' | null.
  update(sec, canDrop = true) {
    const t = this.t;
    if (!t.governor || !(sec > 0) || sec > 2) return null; // tab switches and long stalls
    if (sec > 0.5) sec = 0.25; // one hitch cannot tip a window, a crawl still counts
    if (this.hold > 0) { this.hold -= sec; return null; }
    this.acc += sec; this.n++;
    if (Math.abs(sec * 1000 - t.govCapMs) < 4) this.steady++;
    if (this.acc < t.govWindowSec) return null;
    const ms = (this.acc / this.n) * 1000, span = this.acc, steady = this.steady / this.n; this.acc = 0; this.n = 0; this.steady = 0;
    this.since += span;
    if (this.capMs && ms < this.capMs * 0.8) this.capMs = 0; // the cap is gone
    if (this.trial) {
      const tr = this.trial;
      if (++tr.n >= 2) {
        this.trial = null;
        if (steady > 0.85 && ms > tr.ms * 0.95) { this.capMs = t.govCapMs; this.scale = tr.scale; this.pinned = 0; this.strikes = 0; return 'scale'; }
      }
    }
    const k = this.capMs ? this.capMs / 16.7 : 1;
    if (ms > t.govSlowMs * k) {
      this.good = 0;
      if (this.since < t.govRegretSec) this.strikes = Math.min(this.strikes + 1, 4); // recovering was premature
      this.since = 1e9;
      if (this.scale > t.govMinScale + 1e-3) {
        if (!this.capMs && !this.trial && steady > 0.85) this.trial = { ms, scale: this.scale, n: 0 };
        this.scale = Math.max(t.govMinScale, this.scale - t.govStepDown * (ms > t.govSlowMs * k * 1.6 ? 2 : 1)); return 'scale';
      }
      this.pinned += span;
      if (canDrop && !this.trial && this.pinned >= t.govDropSec) { this.scale = 0.85; this.strikes = 0; this.reset(); return 'drop'; }
      return null;
    }
    this.pinned = 0;
    if (ms < t.govFastMs * k) {
      if (this.scale < 1) {
        this.good += span;
        if (this.good >= t.govWindowSec * 2 * (1 << this.strikes)) { this.good = 0; this.since = 0; this.scale = Math.min(1, this.scale + t.govStepUp); return 'scale'; }
      }
    } else this.good = 0;
    return null;
  }
}
