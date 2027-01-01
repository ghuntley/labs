// Every rule and feel number for Event Horizon Golf.
// Distances are course units (u). A typical hole spans about 1800 x 1100 u.

// Simulation rules. Shared by live play, the aim preview, bots and replays.
export const SIM = {
  stepHz: 120,
  angleSteps: 7200, // 0.05 degree launch quantum
  powerSteps: 1000,

  ballRadiusU: 8,

  // Drive: power sets both launch speed and how long the carry lasts.
  driveMinU: 170, // u/s
  driveMaxU: 470,
  carryMinSec: 0.3,
  carryMaxSec: 2.0,
  // Putt: rolling along the green.
  puttMinU: 45,
  puttMaxU: 420,

  sandPower: 0.7, // share of power available from a bunker

  // Gravity
  horizonSoftening: 0.4, // Paczynski-Wiita shift as a share of horizon radius
  wellTaperStart: 0.6, // share of reach where the pull starts to fade
  gripAccelU: 210, // u/s^2; stronger pull than this and the anchor cannot hold
  gripDrain: 0.6, // carry drains at this rate inside a grip ring (time dilation)
  // Slingshot: whipping past periapsis inside this many horizon radii pays out once per body.
  slingRadii: 3.4,
  slingBoost: 0.06, // speed gain at the closest survivable pass
  slingCarrySec: 0.6,
  spinAccelU: 420, // frame dragging at full spin, u/s^2
  spinReach: 4.5, // in horizon radii
  maxSpeedU: 1000,
  maxFlightSec: 10,
  voidGraceSec: 0.35, // glide allowed over the void once the carry is spent

  // Anchor (stasis brake in open space) and manual drop
  anchorDragPerSec: 9,
  anchorDecelU: 500,
  dropMinSec: 0.12,

  // Touchdown and roll. Kept speed = landBaseU + landKeep * impact speed.
  landBaseU: 50,
  landKeep: 0.27,
  dropLandKeep: 0.55, // multiplier on kept speed after a manual drop
  stopSpeedU: 5,
  turfPull: 0.1,
  surfaces: {
    tee: { decelU: 160, dragPerSec: 1.1, keep: 0.8 },
    fairway: { decelU: 160, dragPerSec: 1.1, keep: 1 },
    green: { decelU: 110, dragPerSec: 0.8, keep: 1 },
    sand: { decelU: 700, dragPerSec: 4, keep: 0.4 },
    ice: { decelU: 45, dragPerSec: 0.35, keep: 1.5 },
  },

  // Cup
  cupRadiusU: 15,
  cupCaptureU: 340,
  cupPullU: 260,
  cupPullRadiusU: 36,
  lipKeep: 0.55,

  // Obstacles
  rockBounce: 0.7,
  wallBounce: 0.78,
  railBounce: 0.7,
  bumperKickU: 360,
  dustDragPerSec: 1.1,
  dustDrain: 2.2, // carry drains faster inside dust
  portalCooldownSec: 0.3,
  portalCarrySec: 1.3,
  portalSpread: 0.35, // share of entry-angle error kept on exit
  gateBoost: 1.15,
  gateCarrySec: 0.45,

  // Pickups and style thresholds
  moteRadiusU: 30,
  cometRadiusU: 40,
  skimRadii: 2.3,
  massStep: 0.03, // extra pull per ball fed to the hole in live play
};

export const RULES = {
  penaltyStrokes: 1,
  overParCap: 4,
  strokeCap: 9,
};

// Presentation and handling. Nothing here changes where a ball ends up.
export const FEEL = {
  // Aiming
  dragDeadPx: 14, // pull shorter than this cancels
  dragFullFrac: 0.3, // pull for full power, as a share of the short screen side
  dragFullMinPx: 150,
  dragFullMaxPx: 260,
  fineAimFactor: 0.2, // Shift slows the drag to this share
  keyTurnDegPerSec: 70,
  keyTurnFineDegPerSec: 8,
  keyTurnRampSec: 0.5,
  keyPowerPerSec: 0.55,
  keyPowerFinePerSec: 0.08,
  nudgeDeg: 0.5,
  nudgePower: 10,
  previewDotsU: 26,
  previewStdSec: 3.2, // longest flight the standard guide follows
  previewRollU: 45, // roll shown after touchdown on the standard guide
  previewShortSec: 0.9,
  dropBufferSec: 0.25, // an early drop press is remembered this long
  releaseSteadySec: 0.07, // a small twitch this close to lifting a finger is ignored
  releaseTwitchPx: 7,
  hintLeadSec: 3, // how far ahead the caddie plans on a moving course

  // Flight presentation
  ballDrawU: 8,
  golferScale: 1.3,
  flightLiftU: 46,
  trailSec: 0.9,
  fastForward: 2.6,
  settleSec: 0.55, // pause between rest and the next aim
  lossSec: 1.5,
  sinkSec: 2.3, // celebration before the scorecard
  sinkBigSec: 3.0,
  introSec: 2.2,

  // Impact
  hitStopSec: 0.06,
  hitStopBigSec: 0.11,
  shakeDecayPerSec: 1.6,
  shakeMaxFrac: 0.012,
  shakeRollDeg: 0.8,
  slowMoScale: 0.3,
  slowMoSec: 0.7,

  // Camera
  camPitchDeg: 55,
  camPitchPortraitDeg: 62,
  camFovDeg: 38,
  camFollowPerSec: 3.2,
  camZoomPerSec: 2.4,
  camFlightZoom: 0.82,
  camPuttSpanU: 620,
  camLookAhead: 0.12,

  maxCatchUpSteps: 12,
  maxFrameSec: 0.2,
};
