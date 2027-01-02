// Feel and budget values of the renderer. Units are in the names.
export const RT = {
  // dynamic resolution
  frameBudgetMs: 18.5,
  slowFrameMs: 24,
  fastFrameMs: 15,
  resStepDown: 0.1,
  resStepUp: 0.05,
  resMin: 0.6,
  resSettleSec: 1.5,
  resRaiseAfterSec: 4,
  tierDropAfterSec: 8,

  // transitions
  lookBlendSec: 0,
  lightFadeSec: 0.35,
  lightRepickSec: 0.25,
  exposureAdaptPerSec: 2.5,
  focusPullPerSec: 10,
  dofFadePerSec: 6,

  // lens
  dofMaxPx: 9,            // at 1080p and blur 1
  dofDeadZone: 0.06,
  gameplayDof: 0.12,      // faint background softness while walking
  flashMax: 0.85,
  flashPerSec: 3,         // no more full-screen flashes than this
  dazeSwingHz: 0.35,
  dazeSplit: 0.018,

  // shadows
  shadowNearM: 9,
  shadowFarM: 45,
  shadowIndoorM: 14,
  shadowRoadNearM: 16,
  shadowRoadFarM: 110,
  contactShadowAlpha: 0.55,

  // shot lighting
  shotAlbedo: 0.2,        // reflectance assumed when turning the look's key into light on a face
  shotLevel: 1.45,
  shotFill: 1.2,
  shotRim: 0.7,
  shotShadow: 0.9,
  shotKeyDistM: 2.2,
  shotRadiusM: 0.6,
  shotLift: 1.5,          // most the key may exceed the light already there
  shotSunKeep: 0.4,       // share of a frontal sun left on the subject
  shotSunBounce: 0.3,     // share of the sun bounced back into a backlit face
  charLift: 0.8,          // scales the old charFill outside lit shots
  charRim: 0.6,

  // light balance
  bounceMulti: 0.7,       // cap on the albedo that drives further bounces indoors
  openFloorIn: 0.4,       // ambient left in the most enclosed spots
  openFloorOut: 0.4,
  meterSubject: 1.5,      // extra metering weight on the subject's face
  bounceShape: 0.2,       // extra directionality of bounced light
  balanceDead: 0.25,      // stops of colour cast that automatic white balance leaves alone

  // switches for individual effects
  on: { dynamicRes: true, autoExposure: true, autoLights: true, ao: true, contact: true, gi: true, vol: true, dof: true, bloom: true, mirror: true, ssr: true, rim: true, grain: true, blobs: true, probe: true, pom: true, shotLight: true, calibrate: true, gradeFit: true },
};
