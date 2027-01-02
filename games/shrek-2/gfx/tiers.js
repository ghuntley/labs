// Quality tiers, the automatic choice and the frame-rate governor. Pure data and logic.
// pom: relief march steps. pomShadow: self-shadow steps. clip: carve silhouettes. cascades: sun shadow maps.
// ao, gi, vol, dof, bloom: post-processing cost. taa: temporal antialiasing. motionBlur: taps. faceShadow: size of the shot key's shadow map. bake: baked light per vertex (1) or pixel (2). lampShadows: practical lights that cast shadows. bodyShadow: figures shade the set away from their lamp. mirror: planar reflection size (0 off).
const T = (tier, level, o) => ({ tier, level, ...o });
export const TIERS = {
  min: T('min', 0, { scale: 0.5, maxPixels: 3e5, shadows: 0, texSize: 256, lights: 2, particles: 0.25, density: 0.3, crowd: 0.25, post: false,
    spots: 0, cascades: 0, detail: 0, pom: 0, pomShadow: 0, pomRange: 0, clip: false, aniso: 1, msaa: 0, ao: 0, gi: 0, vol: 0, bloom: 0, dof: 0, clouds: 0, sky: 128, mirror: 0, grass: 0.15, shadowLights: 0, taa: 0, motionBlur: 0, faceShadow: 0, bake: 0 }),
  low: T('low', 1, { scale: 0.75, maxPixels: 9e5, shadows: 1024, texSize: 512, lights: 4, particles: 0.5, density: 0.5, crowd: 0.5, post: true,
    spots: 1, cascades: 1, detail: 1, pom: 8, pomShadow: 0, pomRange: 12, clip: false, aniso: 2, msaa: 0, ao: 0, gi: 0, vol: 0, bloom: 4, dof: 8, clouds: 8, sky: 384, mirror: 0, grass: 0.4, shadowLights: 0, taa: 0, motionBlur: 0, faceShadow: 0, bake: 1 }),
  medium: T('medium', 2, { scale: 1, maxPixels: 1.6e6, shadows: 2048, texSize: 1024, lights: 6, particles: 0.75, density: 0.75, crowd: 0.75, post: true,
    spots: 2, cascades: 2, detail: 2, pom: 16, pomShadow: 6, pomRange: 20, clip: true, aniso: 4, msaa: 0, ao: 1, gi: 0, vol: 10, bloom: 5, dof: 16, clouds: 10, sky: 512, mirror: 512, grass: 0.7, shadowLights: 0, taa: 1, motionBlur: 0, faceShadow: 1024, bake: 2, lampShadows: 1, lampShadowSize: 768, bodyShadow: 1 }),
  high: T('high', 3, { scale: 1, maxPixels: 2.6e6, shadows: 2048, texSize: 1024, lights: 8, particles: 1, density: 1, crowd: 1, post: true,
    spots: 2, cascades: 2, detail: 3, pom: 28, pomShadow: 10, pomRange: 30, clip: true, aniso: 8, msaa: 0, ao: 2, gi: 1, vol: 16, bloom: 6, dof: 28, clouds: 16, sky: 768, mirror: 1024, grass: 1, shadowLights: 1, taa: 1, motionBlur: 8, faceShadow: 2048, bake: 2, lampShadows: 2, lampShadowSize: 1024, bodyShadow: 1 }),
  ultra: T('ultra', 4, { scale: 1.25, maxPixels: 4.5e6, shadows: 4096, texSize: 2048, lights: 12, particles: 1.3, density: 1.2, crowd: 1.2, post: true,
    spots: 3, cascades: 2, detail: 3, pom: 40, pomShadow: 14, pomRange: 40, clip: true, aniso: 16, msaa: 4, ao: 3, gi: 2, vol: 24, bloom: 6, dof: 40, clouds: 24, sky: 1024, mirror: 1536, grass: 1.3, shadowLights: 1, taa: 1, motionBlur: 12, faceShadow: 2048, bake: 2, lampShadows: 3, lampShadowSize: 1024, bodyShadow: 1 }),
};
export const LEVELS = Object.keys(TIERS);

// Feel and pacing of the renderer.
export const GFX_TUNE = {
  governorWindowSec: 2, governorSlowMs: 26, governorFastMs: 17.5, governorStepDown: 0.12, governorStepUp: 0.06, governorMinScale: 0.6,
  governorPatienceSec: 8, governorDropSec: 6, governorCrawlMs: 70,
  lightFadeSec: 0.35, lightResortSec: 0.25, flashMinGapSec: 0.34, flashMax: 0.85,
  focusRate: 8, focusWideM: 5, focusLooseBlur: 0.5, focusMinFigure: 0.06, focusEmptyEase: 0.5, shadowNearM: 9, shadowFarM: 48, shadowIndoorM: 16, shadowIndoorCutM: 3, shadowFarEvery: 3,
  taaBlend: 0.08, taaGamma: 1.25, taaSharpen: 0.6, taaSettleFrames: 8, taaJumpM: 6, taaCutM: 4,
  blurShutterSec: 1 / 240, blurMaxFrac: 0.01, blurCamera: 0.35,
  rigAngleMin: 55, rigAngleMax: 80, rigHeightMin: 20, rigHeightMax: 35, rigContrastDay: 4.5, rigContrastIn: 6, rigContrastNight: 6,
  rigLift: 1.45, rigFloor: 1.1, rigCeil: 2.8, rigRim: 0.8, rigPlay: 0.5, rigMinSeen: 0.12, rigRate: 5, rigTurnRate: 2.5, rigFadeRate: 6, rigLooseFill: 0.8, rigLooseRim: 0.85,
  bakeOcc: 2.4, bakeOccIn: 2, bakeRef: 0.85, bakeRefIn: 0.7, bakeFloor: 0.25, bakeFloorIn: 0.2, bakeGround: 0.5, bakeAmb: 0.65, bakeAmbIn: 0.35, bakeReturn: 0.9, bakeReturnOut: 1,
  bakeSky: 0.6, bakeSkyIn: 0.4, bakeSun: 2, bakeSunMost: 0.15, bakeSunIn: 2, bakeLamp: 4, bakeDirect: 0.5, bakeDirectIn: 0.5, bakeTail: 0.3, bakeContrast: 0.4, bakeHold: 0.6, bakeKeyOcc: 1, bakeTint: 0.9, bakeTintIn: 0.85,
  bakePool: 0.6, bakePoolRef: 0.6, bakePoolSky: 0.4, bakePoolM: 1.2, bakePoolMin: 0.35, bakePoolMax: 1.4, bakeEven: 0.6, bakeEvenIn: 0.8, bakeLevel: 0.95, bakeKeyLevel: 0.95, bakeSpec: 0.6, bakeSpecIn: 0.8,
  bakeFitMin: 0.35, bakeFitFull: 0.6, bakeRelightSec: 0.3,
  penumbra: 0.024, penumbraIn: 0.06, penumbraMaxM: 0.16, penumbraWoods: 0.4, shadowIndoorFirm: 0.4,
  lampShadow: 0.92, lampShadowDirect: 0.5, lampShadowLive: 1, lampShadowBack: 1.1, lampGather: 0.25, lampGatherMost: 1.5, lampShadowBaked: 0.5, lampShadowFadeSec: 0.4, lampShadowCoverM: 5, lampShadowClear: 0.3, lampTrade: 0.25, bodyShadow: 0.6,
  gameplayDof: 0.12, maxCocFrac: 0.014, envRebakeSec: 0.25, lightningGapSec: 7,
};

export function pickTier(gpu = '', { mobile = false, memory = 8, cores = 8 } = {}) {
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) return 'min';
  if (mobile) {
    if (memory <= 3 || cores <= 4) return 'low';
    return /Apple|Adreno.*(7[3-9]\d|8\d\d)|Mali-G7[1-9]\d|Mali-G7[12]|Immortalis|Xclipse/i.test(gpu) ? 'medium' : 'low';
  }
  if (/Mali|Adreno|PowerVR/i.test(gpu)) return 'medium';
  if (/Intel/i.test(gpu) && !/Arc/i.test(gpu)) return 'medium';
  return 'high';
}

// Trades resolution, then effects, then tier for a steady frame rate.
export class Governor {
  constructor(tune = GFX_TUNE) { this.t = tune; this.reset(); }
  reset() { this.scale = 1; this.acc = 0; this.n = 0; this.good = 0; this.bad = 0; this.ceiling = 1; this.ms = 16; this.hold = 3; }
  // Returns 'scale', 'drop' or null.
  sample(dt, canDrop) {
    const t = this.t;
    if (dt <= 0 || dt > 1.5) return null;
    dt = Math.min(dt, 0.25);
    if (this.hold > 0) { this.hold -= dt; return null; }
    this.acc += dt; this.n++;
    if (this.acc < t.governorWindowSec) return null;
    this.ms = (this.acc / this.n) * 1000; const span = this.acc; this.acc = 0; this.n = 0;
    if (this.ms > t.governorSlowMs) {
      this.good = 0;
      if (canDrop && this.ms > t.governorCrawlMs) { this.reset(); return 'drop'; }
      if (this.scale > t.governorMinScale + 1e-3) { this.ceiling = Math.max(t.governorMinScale, this.scale - 0.02); this.scale = Math.max(t.governorMinScale, this.scale - t.governorStepDown * (this.ms > 40 ? 1.6 : 1)); return 'scale'; }
      this.bad += span;
      if (canDrop && this.bad >= t.governorDropSec) { this.reset(); return 'drop'; }
      return null;
    }
    this.bad = 0;
    if (this.ms < t.governorFastMs && this.scale < 1) {
      this.good += span;
      if (this.good >= t.governorPatienceSec) {
        this.good = 0;
        if (this.scale >= this.ceiling - 1e-3) this.ceiling = Math.min(1, this.ceiling + t.governorStepUp);
        this.scale = Math.min(this.ceiling, this.scale + t.governorStepUp); return 'scale';
      }
    }
    return null;
  }
}
