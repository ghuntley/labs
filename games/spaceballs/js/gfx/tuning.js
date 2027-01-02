// Numbers that shape the picture. Units are in the names.
export const GT = {
  // temporal antialiasing
  taaFrames: 12, taaFramesMoving: 5, taaClipK: 1.25, taaReactiveK: 1, taaSharpenK: 0.55, taaLodBias: -0.3, taaSettleFrames: 8,
  taaJumpM: 6, taaJumpCos: 0.8, taaMinScale: 0.5,
  velocityDraws: 300, velocityInstances: 4096, velocityJumpM: 2.5,
  // per-object motion blur, scaled by the player's motion setting
  blurShutterK: 0.5, blurMaxPx: 24, blurTaps: 12,

  // shot lighting
  shotKeyI: 3.0,          // irradiance of a key of level 1 at exposure 1
  shotFadeS: 0.35, shotFullM: 2.2, shotGoneM: 4.5, shotGroupM: 2.2,
  shotShadowBiasM: 0.006, shotShadowSoftM: 0.012,
  shotFlickerK: 0.12, shotOffFaceDeg: 62, shotPlayFullM: 3.5, shotPlayGoneM: 7,

  // baked light
  giEdgeM: 1.5, giMatchK: 0.6, giMatchLiveK: 0.8, giStageK: 1.0, giEnvK: 0.8, giKeepK: 0.08, giNearK: 0.8,
  giDirectK: 0.7, giBodyShadowK: 0.6, giShadowSoft: 5,
  // people in a set that carries its own bake: the mean irradiance they are drawn toward at exposure 1
  giFaceI: 1.7, giFacePull: 0.7, giFaceEvenK: 0.5, giFaceFloorK: 0.55, giFaceCeilK: 1.7, giFaceTopK: 0.6, giFaceWrapK: 0.3, giLiveK: 0.4, giOwnK: 1.15,

  // exposure metering
  meterUpPerS: 1.2, meterDownPerS: 2.2, meterCutK: 0.7, meterHoldS: 0.6, meterFaceK: 3,
};

export const GON = { taa: true, blur: true, shot: true, gi: true, meter: true, trim: true };

// ?gfx=notaa,noshot,nogi,nometer,noblur,notrim,upscale=0.7
export const FLAGS = (() => {
  const o = {};
  try { for (const f of (new URLSearchParams(globalThis.location?.search || '').get('gfx') || '').split(',')) { if (!f) continue; const [k, v] = f.split('='); o[k] = v === undefined ? true : +v; } } catch { /* no page */ }
  for (const k in GON) if (o['no' + k]) GON[k] = false;
  return o;
})();
