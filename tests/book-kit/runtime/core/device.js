// Device detection and automatic tier choice.
import { TIERS, normalizeTier } from './quality.js';
// What the browser and GPU can do, probed once on the real context.

// Classify the device. iPadOS reports a desktop Mac user agent; touch points give it away.
export function deviceClass({ ua = '', touch = 0, coarse = false, platform = '', w = 1280, h = 720 } = {}) {
  const ios = /iPhone|iPad|iPod/.test(ua) || ((/Macintosh|MacIntel/.test(ua + platform)) && touch > 1);
  const android = /Android/i.test(ua);
  const short = Math.min(w, h);
  const mobile = ios || android || /Mobi|Silk|Kindle/i.test(ua) || (coarse && touch > 0 && !/Windows NT|CrOS|X11/.test(ua));
  const tablet = mobile && (/iPad|Tablet/i.test(ua) || (ios && !/iPhone|iPod/.test(ua)) || (android && !/Mobile/i.test(ua)) || short >= 600);
  return { ios, android, mobile, tablet, phone: mobile && !tablet, short };
}

export function readDevice() {
  const n = globalThis.navigator || {}, s = globalThis.screen || {};
  let coarse = false; try { coarse = !!globalThis.matchMedia?.('(pointer: coarse)').matches; } catch { /* no media queries */ }
  return { ...deviceClass({ ua: n.userAgent || '', touch: n.maxTouchPoints || 0, coarse, platform: n.platform || '', w: s.width || 1280, h: s.height || 720 }), coarse, memory: n.deviceMemory || 0, cores: n.hardwareConcurrency || 0 };
}

// Can this context render to RGBA16F, and with how many samples?
function probeHdr(gl) {
  // Some devices only offer the half-float extension. Either way, prove a target is complete.
  const full = !!gl.getExtension('EXT_color_buffer_float'), half = !!gl.getExtension('EXT_color_buffer_half_float');
  if (!full && !half) return { hdr: false, samples: 0 };
  const prev = gl.getParameter(gl.FRAMEBUFFER_BINDING);
  const tex = gl.createTexture(), fb = gl.createFramebuffer();
  let ok = false, samples = 0;
  try {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, 4, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    if (ok) {
      const a = Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) || []);
      const b = Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, gl.SAMPLES) || []);
      samples = Math.max(0, ...a.filter(n => b.includes(n)));
      if (samples) {
        const rb = gl.createRenderbuffer(), fb2 = gl.createFramebuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(samples, 4), gl.RGBA16F, 4, 4);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb2); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) samples = 0;
        gl.bindRenderbuffer(gl.RENDERBUFFER, null); gl.deleteRenderbuffer(rb); gl.deleteFramebuffer(fb2);
      }
    }
  } catch { ok = false; }
  gl.bindFramebuffer(gl.FRAMEBUFFER, prev); gl.bindTexture(gl.TEXTURE_2D, null);
  gl.deleteFramebuffer(fb); gl.deleteTexture(tex);
  for (let i = 0; i < 8 && gl.getError() !== gl.NO_ERROR; i++);
  return { hdr: ok, samples };
}

export function probeGpu(gl, debug = {}) {
  let gpu = '';
  try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch { /* unknown */ }
  const p = k => { try { return gl.getParameter(gl[k]) || 0; } catch { return 0; } };
  const { hdr, samples } = debug.nohdr ? { hdr: false, samples: 0 } : probeHdr(gl);
  return {
    gpu, software: /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu),
    hdr, samples: debug.nomsaa ? 0 : samples,
    units: debug.units16 ? 16 : p('MAX_TEXTURE_IMAGE_UNITS') || 16,
    uniforms: p('MAX_FRAGMENT_UNIFORM_VECTORS') || 224,
    maxTexture: Math.min(p('MAX_TEXTURE_SIZE') || 4096, p('MAX_RENDERBUFFER_SIZE') || 4096),
  };
}

// Re-enable extensions after a context restore.
export function restoreGpu(gl) { gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float'); }

// A tier the device could not hold is remembered for a while, so the next visit starts below it.
const KEY = 'kit.gfx.ceiling', DAY = 864e5;
export function readCeiling(now = Date.now()) {
  try { const v = JSON.parse(globalThis.localStorage?.getItem(KEY) || 'null'); return v && now - v.at < 7 * DAY ? v.tier : null; } catch { return null; }
}
export function writeCeiling(tier, now = Date.now()) {
  try { if (tier) globalThis.localStorage?.setItem(KEY, JSON.stringify({ tier, at: now })); else globalThis.localStorage?.removeItem(KEY); } catch { /* private mode */ }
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
const lower = (a, b) => (TIERS.includes(b) && TIERS.indexOf(b) < TIERS.indexOf(a) ? b : a);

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
  const n = normalizeTier(want); if (n) return n;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'min';
    const caps = probeGpu(gl);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return autoTier(caps, readDevice(), readCeiling());
  } catch { return 'min'; }
}

