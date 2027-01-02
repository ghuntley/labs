// Feel and pacing values for the finale chapters. Units are in the names.
export const T = {
  // presentation
  quickWaitSec: 0.05, quickScale: 0.1, cutBlendSec: 0.5, pushFrac: 0.08,
  hitStopLightSec: 0.05, hitStopHeavySec: 0.14, shakeLight: 0.2, shakeHeavy: 0.5, slowScale: 0.3, slowSec: 0.6,
  pitchJitter: 0.08, chatterGapSec: 0.15, morphSec: 1.2, jackSec: 1.3, tallMaxFovDeg: 58,
  // close-ups show at least this much height at the subject, from at least this far off the face's axis
  closeMinSpanM: 0.62, closeMinAngleRad: 0.42,
  // composed shots: how quickly the camera follows a head, how far it may stray from the estimate, handheld drift
  lensFollowK: 2.5, lensTrackK: 9, lensStrayM: 0.6, lensSettleSec: 0.15, handRad: 0.006, lensAperture: 0.7,

  // boss phases
  duelDps: 22, phaseMaxSec: 50,

  // pursuit
  chaseNearM: 5, chaseFarM: 16, chaseCatchM: 1.3, chaseSlowMps: 4.0, chaseFastMps: 7.0, chaseGraceSec: 2.5,
  chaseShotEverySec: 1.6, chaseShotRangeM: 30, chaseMissShots: 2, chaseShotDmg: 6, chaseHitDmg: 22, chaseHitCoolSec: 2.2,
  chaseRegenPerSec: 3, chaseRegenDelaySec: 4, chaseRubber: 0.08, chaseLeadM: 9, chaseFovKick: 8, chaseSpeedMul: 1.65, chaseTopMps: 9.5, indoorSpeedMul: 1.15, marketSpeedMul: 1.3, hallSpeedMul: 0.8,
  railBackM: 2.6, railAheadM: 3, railUpM: 2.0, railK: 7, railFovDeg: 68,
  chaseCamAheadM: 5, chaseCamIdleSec: 0.8, chaseCamK: 2.2,
  routeReachM: 3, crumbStepM: 0.8, stumbleSec: 0.5, stumbleSlow: 0.55,

  // activities
  inputBufferSec: 0.15, assistAfterSec: 20, giveUpSec: 45,
  struggleGain: 0.07, struggleDrainPerSec: 0.16,
  holdFillSec: 1.2, holdDrainSec: 0.8,
  parryWindowSec: 0.75, parryPerfectSec: 0.18, parryGapSec: 1.0,
  aimRadius: 0.16, aimLockSec: 0.5,
  beatPeriodSec: 1.0, beatWindowSec: 0.22,
  // cursor: field units per second on a stick, and per radian of touch drag
  aimStickPerSec: 1.5, aimDragGain: 1.1, aimMinPx: 28, aimTouchMul: 1.3, aimMagnet: 3,
  steadyDragGain: 0.6,
  turretStickPerSec: 0.9, turretDragGain: 0.75, turretTouchMul: 1.5, turretMagnet: 5, turretMagnetR: 0.3, turretAutoSec: 0.6, turretAutoAfterSec: 4, turretEdge: 0.08, turretTop: 0.22, turretLow: 0.78, turretLowTall: 0.62,
  surveyTouchGain: 1.3,

  // flight
  // how much room the crowd leaves Neo while he looks around, while the player surveys, and in close-up
  crowdRoomM: 3.2, crowdSurveyM: 4.6, crowdCloseM: 2.6,
  flyCruiseMps: 42, flyBoostMps: 78, flyMinMps: 18, flyAccelK: 1.8, flyTurnRadPerSec: 1.6, flyPitchRadPerSec: 1.3, flyMaxPitchRad: 1.15,
  flySteerK: 6, flyMouseGain: 1.6, flyBankRad: 0.6, flyCamDistM: 6.5, flyCamUpM: 1.6, flyCamTiltRad: 0.16, flyCamK: 7, flyFovDeg: 62, flyFovBoostDeg: 14,
  flyRingM: 13, flyRingGrowPerSec: 0.6, flyCeilM: 620, flyFloorM: 7, flyEdgeM: 500, flyAssist: 0.7, flyAssistIdle: 1.6, flyAssistAfterSec: 14,
  flyLookAheadM: 45, flyAvoidK: 3.5, flyBurstSec: 1.2, flyFreeMaxSec: 120, flyEndHoldSec: 1.0, flyRingScore: 150,
  flyTouchGain: 0.8, flyTouchAssist: 0.35, flyTapSec: 0.25, flyHintSec: 9,
};
