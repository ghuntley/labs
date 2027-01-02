// Every number that shapes how the game feels. Units are in the names.
export const T = {
  stepHz: 60,
  maxCatchUpSteps: 8,

  // story
  readCharsPerS: 17,
  lineMinS: 1.6,
  lineGapS: 0.35,
  skipGuardS: 0.25,
  barkGapS: 7,
  bannerS: 3.2,
  autosaveS: 20,
  subtitleBandPx: 76,       // room kept for subtitles above the controls on tall screens

  // mission flow
  outroS: 1.6,
  outroMaxS: 9,
  retryDelayS: 0.9,
  retryEase: 0.12,          // each failed try eases the next by this share
  retryEaseMax: 0.45,
  countUpS: 0.8,
  hintAfterS: 12,
  scoreBase: 1000,
  scoreStar: 500,
  scoreTimeMax: 500,
  aidS: 10,

  // input
  stickDeadzone: 0.15,
  stickCurve: 1.6,
  keyRampPerS: 7,
  touchStickPx: 64,
  tapSlopPx: 12,
  pickRadiusPx: 34,
  pickRadiusTouchPx: 48,
  inputBufferS: 0.2,

  // feedback
  traumaDecayPerS: 1.4,
  shakeMaxDeg: 1.6,
  hitStopS: 0.06,
  hitStopHeavyS: 0.14,
  slowMoS: 0.9,
  slowMoScale: 0.3,
  toastS: 2.6,

  // negotiation
  dealPatience: 100,
  dealPushGain: 0.055,
  dealPushCost: 12,
  dealSweetenGive: 0.03,
  dealSweetenGain: 20,
  dealReadCost: 5,
  dealBluffGain: 0.1,
  dealBluffCost: 26,
  dealCardGain: 0.09,
  dealWalkChance: 0.55,
  dealLeverageMax: 5,
  dealBotS: 1.1,

  // industry
  indHeatPerBeamS: 0.05,
  indCoolPerS: 0.012,
  indYieldPerTugS: 1.6,
  indFuelPerTugS: 0.12,
  indMirrorsPerCollector: 10,
  indPriceDriftPerS: 0.05,
  indPriceImpact: 0.006,
  indRaidWarnS: 6,
  indRaidSpeed: 0.035,
  indRaidBurnPerBeamS: 0.16,

  // forge
  forgeAimPerS: 1.5,
  forgeAimFollowPerS: 14,
  forgeHeatPerS: 0.42,
  forgeCoolPerS: 0.07,
  forgeSpreadPerS: 0.6,
  forgeOverheatPerS: 0.05,
  forgeSlipPerS: 0.14,
  forgeGustWarnS: 1,
  chopCooldownS: 0.35,
  billiardsTolRad: 0.12,
  billiardsTurnRadS: 0.12,
  forgeTraceRadius: 0.2,
  forgeGraceS: 0.35,
  chopWindowS: 0.16,
  chopPerfectS: 0.06,

  // flight
  flySpeed: 150,
  flyBoostMul: 1.8,
  flyAccelPerS: 2.2,
  flyTurnRadS: 1.5,
  flyTurnRespPerS: 10,
  flyGripPerS: 4,
  flyBankRad: 0.9,
  flyBoostDrainPerS: 0.3,
  flyBoostRegenPerS: 0.14,
  flyHurtbox: 0.65,
  flyPickupMul: 1.8,
  flyMercyS: 1.0,
  flyFireS: 0.4,
  flyBoltSpeed: 900,
  flyAssistDeg: 9,
  flyAssistTouchDeg: 12,
  flyDodgeS: 0.45,
  flyDodgeSpeed: 130,
  flyDodgeCdS: 1.2,
  flyTelegraphS: 0.9,
  flyNearM: 30,
  flyCamLagPerS: 7,
  flyFovDeg: 62,
  flyFovBoostDeg: 12,

  // battle command
  cmdHeatPerS: 0.075,
  cmdCoolPerS: 0.11,
  cmdOverheatS: 4,
  cmdShieldRegenPerS: 0.03,
  cmdShieldDelayS: 2.5,
  cmdFocusBonus: 0.25,
  cmdSalvoCdS: 16,
  cmdVentCdS: 20,
  cmdLanceChargeS: 5,
  cmdLanceS: 2.2,
  cmdTraverseRadS: 0.5,
  cmdWaveGapS: 4,

  // operations
  opsSpeed: 90,
  opsSeenPerS: 0.5,
  opsCalmPerS: 0.15,
  opsStrikeWarnS: 4,
  opsWorkS: 2.5,
  opsReliefGrowPerS: 0.008,
  opsReliefLossPerS: 0.012,

  // search
  scanRevealS: 0.8,
  scanProbeCdS: 0.4,
  scanMissCostS: 2,
  scanTol: 0.14,

  // network
  sendHz: 6,
  interpS: 0.2,
  retryMs: 1500,
  retryMaxMs: 30000,
  aidCooldownS: 20,
};

// ease scales damage taken, timers and targets. gain scales what the player earns.
export const DIFFICULTY = {
  story: { name: 'Story', hurt: 0.55, time: 1.5, gain: 1.3, assist: 1.6 },
  normal: { name: 'Standard', hurt: 1, time: 1, gain: 1, assist: 1 },
  hard: { name: 'Hard bargain', hurt: 1.35, time: 0.85, gain: 0.9, assist: 0.7 },
};
