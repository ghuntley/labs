// Feel tuning for the rescue act's bespoke mechanics. Units are in the names.
export const TUNE = {
  // shared
  inputBufferMs: 180,
  hitStopLightMs: 45, hitStopHeavyMs: 120,
  shakeLight: 0.2, shakeHeavy: 0.5, shakeBlast: 0.9,
  camBlendSec: 0.6, camFollowK: 6,
  assistAfterMisses: 2,          // widen windows after this many misses
  assistScale: 1.35,
  difficultyScale: [1.5, 1, 0.8], // forgiveness multiplier per difficulty
  cutFadeSec: 0.25,
  heardMaxSec: 8,                // longest a cut waits for a line to finish

  // reframing scripted shots for narrow screens
  frameMargin: 0.82, frameOpenMax: 1.3, frameOpenKeep: 1.6, frameFollowK: 3,

  // depth of field in scripted shots (framing.js). Blur is the circle of confusion at infinity, in pixels of a 1080p frame.
  lensBlurMinPx: 3, lensBlurPx: 8,   // floor for the faintest authored aperture, and what aperture 1 asks for
  lensHoldPx: 2,                 // most blur allowed on the other people a shot holds
  lensReachM: 24,                // beyond this the lens stays as authored
  lensNearK: 0.2,                // someone this close to the authored plane (as a fraction) holds it
  lensFollowK: 8,

  // coverage (coverage.js)
  coverAngleRad: 0.42, coverLead: 0.34, coverPushK: 0.07, coverAperture: 0.8, coverTallK: 1.7,
  coverLockM: 0.45, coverLockK: 2.5,   // how far and how fast the drawn camera follows the real eyes

  // touch
  swipePx: 28, dragStickPx: 60, touchDragGain: 1.3, touchEase: 1.25,
  gunTouchSnapPx: 64, gunTouchSeekK: 5, gunTouchDragGain: 1.2, gunTouchTapSec: 0.7, gunTouchHitMul: 1.35, gunTouchEdge: 0.16,
  gunTouchManualRad: 0.004, gunTouchManualSec: 1.2,

  // Morpheus resisting the serum
  resistDriftPerSec: 0.55, resistPushPerSec: 1.5, resistDampK: 5,
  resistBand: 0.22, resistDrainPerSec: 0.16, resistFillPerSec: 0.1,
  resistSurgeEverySec: 4.5, resistSurgeWarnSec: 0.8, resistSurgeKick: 0.9,

  // Construct racks
  rackRushSec: 2.6, rackRushM: 90,

  // lobby
  stuntCooldownSec: 10, stuntKillRefundSec: 0.4, stuntRangeM: 16, stuntSlow: 0.3, stuntSlowSec: 1.1,
  stuntDamage: 120, stuntKills: 2,
  cartwheelLookM: 1.3,           // the airborne cartwheel throws the coat high, so its camera aims higher
  // lobby opposition: per difficulty [story, normal, hard]
  foeHpMul: 1.5, foeDamageMul: [2.6, 1.8, 0.9], foeAccuracy: { soldier: 0.55, swat: 0.52, heavy: 0.4 }, heavyDamageMul: 0.6, foeBurstGapSec: 1.0, foeCover: 0.6,
  foeShooters: [2, 4, 4], foeFirstShotSec: 0.1, healPerWave: 0.35, maxDrops: 5,
  chipEverySec: 0.35, chipDamage: 14, chipWearK: 1.6, stuntFrameM: 2.9, brassPerKill: 0.03,
  chipImpactScale: 1.2, chipDebrisScale: 0.45, chipDustScale: 0.8,   // sizes of the effects each stray hit throws

  // dust hanging in the wrecked hall (view/ruin.js)
  lobbyHaze: 0.006, lobbyBankHaze: 0.012, lobbyHazeGlow: 0.02, lobbyDustGlow: 0.1, lobbyCloudGlow: 0.6,

  // detail in the crowded lobby on the medium tier (view/budget.js); distances through a 50 degree lens
  crowdHeroFullM: 2.2, crowdHeroCineM: 7, crowdNearM: 10, crowdNearCount: 2, crowdBodies: 6, crowdGunM: 5, crowdSkinM: 12,
  crowdHighFullM: 5, crowdHighSkinM: 11,   // the same on `high`

  // cable ride
  rideSec: 9, rideTopSpeed: 26, rideSteerPerSec: 2.6, rideHitPenalty: 0.25, rideObstacleGapM: 26, rideDodgeRadiusM: 0.55,

  // blast
  blastHoldSec: 3.5, pryPresses: 10, pryLimitSec: 12,

  // rooftop
  volleySec: 3.2, dodgeLeanPerSec: 3.2, dodgeTelegraphSec: 0.9, dodgeWindowSec: 1.1, dodgeRounds: 4,

  // bullet-time orbit (path and lanes in orbit.js)
  orbitSec: 6.5, orbitScale: 0.06, orbitFovDeg: 38, orbitTallFovDeg: 62, orbitFrameK: 1, orbitRollRad: 0.04,
  orbitAperture: 0.05,           // deeper blur washes out the trails
  orbitFitPadM: 0.2,             // room beside him on screens narrower than 16:9
  orbitRoundMps: 1.3, orbitRoundLeadM: 1.8, orbitRoundPastM: 2.6, orbitTrailM: 6, orbitRoundSlope: 0.4, orbitRoundScale: 1.1,
  orbitReleaseSec: 0.35,         // the held arch lets go as he drops
  orbitFillLight: 20,            // bounce light on him while the camera circles
  pointBlankPitchRad: 0.18,      // lift of Trinity's arm to reach Jones's temple

  // flight program search
  searchCols: 6, searchRepeatDelayMs: 220, searchRepeatMs: 110,
  searchRetapSec: 1.2,           // a quick second tap on the same spot loads even if the panel shifted

  // piloting
  flySpeed: 34, flyStrafe: 16, flyClimb: 12, flyAccelK: 2.2, flyBankRad: 0.4, flyPitchRad: 0.18,
  flyCorridorM: 16, gateRadiusM: 11, hoverHoldSec: 1.2,

  // minigun
  gunSpinUpSec: 0.35, gunSpinDownSec: 1.2, gunRoundsPerSec: 30, gunDamage: 9,
  gunFov: 27, gunTallFov: 50, gunAimPerSec: 1.5, gunYawRad: 0.36, gunPitchRad: 0.16, gunAssistRad: 0.07, gunAssistK: 3.5, gunSettleRad: 0.035, gunHitRadiusM: 0.75,
  gunHeatPerSec: 0.16, gunCoolPerSec: 0.3, gunOverheatSec: 1.6,
  agentHp: 520, soldierHp: 160, agentDodgeEverySec: 2.6, agentDodgeSec: 0.7, agentFireEverySec: 2.4, agentTelegraphSec: 0.7, agentDamage: 0.05,
  hullRegenPerSec: 0.02,

  // breakout
  breakoutMash: 10, runSec: 6, runDodgeWindowSec: 1.0,

  // mid-air catch
  catchSec: 4.5, catchSteerPerSec: 1.6, catchRadius: 0.2, catchHoldSec: 0.5,

  // descent
  descentSec: 16, descentDriftPerSec: 0.5, descentSteerPerSec: 1.4, descentGustEverySec: 2.2,

  // rope
  dragSec: 4, dragBrake: 0.45, holdSec: 5, holdDrainPerSec: 0.22, holdPullPerPress: 0.07, haulPresses: 12,

  // glass thrown out of the tower by the crash (count on the high tier)
  shardCount: 140, shardMinM: 0.2, shardMaxM: 0.7, shardLifeSec: 3.4,
  // the fire outlasts the wide shot, so Trinity swings in front of flames
  crashBurnSec: 2.4, crashHoldSec: 1.4,
};
