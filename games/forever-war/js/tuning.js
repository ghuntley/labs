// Every feel and balance number, with units in the names.
export const T = {
  // simulation
  stepHz: 60, maxCatchUpSteps: 5,

  // on foot
  walkMps: 4.2, sprintMps: 7.2, crouchMps: 2.2, carryMps: 3.0, aimMps: 3.0,
  accelS: 0.09, stopS: 0.07, turnBoost: 1.8, airControl: 0.6,
  suitSprintMps: 10.5, suitWalkMps: 5.2,
  jumpHeightM: 1.1, jumpApexS: 0.36, suitJumpHeightM: 2.6, suitJumpApexS: 0.5,
  fallGravityMul: 1.5, jumpCutMul: 0.5, maxFallMps: 40,
  coyoteMs: 110, jumpBufferMs: 130, actionBufferMs: 200,
  stepUpM: 0.5, bodyRadiusM: 0.4,
  iceAccelMul: 0.12, iceStopMul: 0.05, mudSpeedMul: 0.85,

  // dodge
  // a dodge is invulnerable for its whole length
  dodgeMps: 15, dodgeS: 0.24, dodgeCooldownS: 0.7, perfectDodgeM: 6,

  // health
  maxHp: 100, mercyS: 0.6, regenDelayS: 4, regenPerS: 9, regenCap: 60,
  hurtRadiusM: 0.32, lastStandHp: 35, pickupRadiusM: 2.6, pickupHeal: 30,

  // weapons
  laserDps: 55, laserRangeM: 90, laserHeatPerS: 0.28, laserCoolPerS: 0.4, laserCoolDelayS: 0.25, overheatLockS: 1.6,
  rifleDamage: 30, rifleIntervalS: 0.32, rifleMag: 8, reloadS: 1.1,
  pistolDamage: 55, pistolIntervalS: 0.6, pistolMag: 6,
  grenadeDamage: 110, grenadeRadiusM: 5, blastInfantryMul: 0.75, grenadeSpeedMps: 30, grenadeCooldownS: 1.2, grenadeMax: 4, grenadeRegenS: 8,
  rocketDamage: 180, rocketRadiusM: 5, rocketSpeedMps: 90, rocketCooldownS: 3.5,
  meleeDamage: 40, meleeRangeM: 3.0, meleeArcDeg: 110, meleeIntervalS: 0.38, meleeLungeM: 2.5, comboResetS: 0.9, finisherMul: 1.8,
  blockMul: 0.15, parryS: 0.25, blockCancelS: 0.1, stunS: 0.9, parryStunS: 1.2, recoverS: 0.5, duelRecoverS: 0.8, riposteHits: 3, duelBackS: 0.9, duelCombo: 2,
  bowDamage: 75, bowDrawS: 0.55, stasisCapMps: 16.3, bowAmmo: 20,
  spearDamage: 100, spearCooldownS: 1.1,
  hitPadM: 0.35, aimAssistDeg: 7, touchAssistDeg: 16, touchTrackPerS: 2.5,

  // enemies
  attackTokens: 3, meleeTokens: 2, hurtTokens: 1,
  windupS: 0.65, meleeWindupS: 0.55, firstShotsMiss: 2, enemyBoltMps: 42, enemySpreadDeg: 2.4, enemySightM: 70,
  allyDps: 9, squadDps: 22, allyKillShare: 0.25,
  offscreenDeg: 75, offscreenHoldS: 2.5, waveGapS: 1.2, surviveGapS: 2.5, fightStartHp: 85,
  bossHideMul: 0.3, bossOpenMul: 1.25, bossRecoverS: 1.8, bossChargeMps: 24, bossTurnPerS: 0.35, bossRageAt: 0.5, captiveBurstS: 2.2,

  // time dilation
  gapMax: 0.45,

  // standing: how far trust, bond and conscience bend the fight at either extreme
  trustAllySwing: 0.5, bondRegenSwing: 0.4, mercyRallySwing: 0.25,

  // squad
  rallyCooldownS: 20, rallyHeal: 35, rallyBuffS: 8, rallyBuffMul: 1.4,

  // camera
  camDistM: 4.6, camAimDistM: 2.8, camHeightM: 1.65, camShoulderM: 0.65, camFovDeg: 58, camSprintFovDeg: 8,
  dofPlay: 0.25, dofFarM: 130, dofAim: 0.4, dofAimM: 130, // far-field depth of field in play
  camFollowPerS: 18, mouseRadPerPx: 0.0024, stickRadPerS: 3.0, touchRadPerPx: 0.006, keyTurnRadPerS: 2.4,
  stickDeadzone: 0.18, stickCurve: 1.6,

  // impact
  traumaDecayPerS: 1.6, shakeMaxM: 0.25, shakeMaxDeg: 1.6, hitStopS: 0.06, killStopS: 0.1, slowMoScale: 0.35, slowMoS: 0.6,

  // interaction
  useRadiusM: 3.0, useHoldS: 0.8, hintAfterS: 40,

  // vehicles
  rideSteerPerS: 9, rideResponsePerS: 6, rideHitCost: 14, rideGateBonus: 15, rideFireS: 0.18, rideMercyS: 1.0, rideMinSpeed: 0.6, rideMaxSpeed: 1.4,

  // transit
  transitS: 22, transitBand: 0.12, transitDriftPerS: 0.02, transitSteerPerS: 0.9, transitTurbulence: 0.35,

  // command table
  cmdLaserRechargeS: 3.2, cmdInterceptS: 1.6, cmdWaveGapS: 4, cmdHeatPerHit: 12, cmdHeatCoolPerS: 1.2, cmdMaxHeat: 100,

  // tasks
  taskGaugeSpeed: 0.9, taskZone: 0.22, taskHoldS: 6, taskBalanceDrift: 0.5, taskBalancePush: 1.6,

  // voices
  voiceWaitS: 6, voiceCutS: 0.06, voiceLeadS: 0.12, voiceCardLeadS: 0.5, voiceGapS: 0.55, voiceCardGapS: 1.1, voiceRadioGapS: 0.3, voiceSilentS: 1.6, voiceOwedS: 10, voiceStallS: 4,
  voiceDuckMusic: 0.6, voiceDuckSfx: 0.55, voiceGain: 1.5,

  // saving
  autosaveS: 5,

  // network
  sendHz: 10, retryMs: 1000, retryMaxMs: 15000,

  // switches for comparing feel with and without a pattern
  on: { coyote: true, buffer: true, mercy: true, assist: true, tokens: true, firstMiss: true, lastStand: true, hitStop: true, slowMo: true, regen: true, adaptive: true, offscreen: true },
};

export const DIFFICULTY = {
  story: { dmg: 0.45, hp: 0.7, tokens: -1, label: 'Story' },
  normal: { dmg: 1, hp: 1, tokens: 0, label: 'Veteran' },
  hard: { dmg: 1.5, hp: 1.3, tokens: 1, label: 'Forever' },
};
