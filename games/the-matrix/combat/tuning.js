// Every number that shapes how combat feels. Units are in the names:
// Sec, Ms, M (metres), Mps (m/s), Mps2, Rad, Deg, Hp, Mul (multiplier), Frac (0..1), K (damping rate 1/s).
// The object is mutable so values can be tuned live: g.combat.tune.move.coyoteMs = 140.

export const TUNE = {
  // Switches for individual feel patterns.
  on: {
    hitStop: true, shake: true, hitFlash: true, magnetism: true, aimAssist: true, autoTarget: true,
    firstShotMiss: true, lastSliver: true, offscreenMercy: true, adaptive: true, finisherCam: true,
    killSlowmo: true, speedFov: true, autoVault: true, coyote: true, barks: true, hints: true, drops: true,
    ragdoll: true, blood: true, musicIntensity: true, checkpoints: true, autoCounter: true, paired: true, ring: true, cover: true, pacing: true, camRoom: true, hurdle: true,
  },

  // Player-facing options. The shell may write these.
  opts: {
    shakeMul: 1, flashMul: 1, motionMul: 1,
    aimAssistMul: 1, toggleAim: false, toggleSprint: false, holdToCombo: false, cinematic: true, hints: true, cues: true,
  },

  move: {
    walkMps: 1.6, jogMps: 3.6, runMps: 5.6, sprintMps: 8, crouchMps: 1.5, walkOnlyMul: 1.3,
    fightJogMps: 4.6, strafeMps: 3.2, aimMps: 2.4, guardMps: 1.8, heavyGunMul: 0.7,
    accelSec: 0.11, decelSec: 0.08, turnAccelMul: 1.8, airControlFrac: 0.6, carryDecaySec: 0.9,
    turnRadPerSec: 14, fightTurnRadPerSec: 22, stickDeadzone: 0.12,
    jumpHeightM: 1.1, jumpApexSec: 0.36, fallGravityMul: 1.5, maxFallMps: 45,
    shortHopCut: 0.55, minHopSec: 0.08, apexHangFrac: 0.15, apexGravityMul: 0.6,
    coyoteMs: 110, jumpBufferMs: 130, stepUpM: 0.4, snapDownM: 0.45,
    landSoftMps: 7, landHardMps: 15, landHeroMps: 13, landHardSec: 0.55, landHeroSec: 0.6, landRollKeepFrac: 0.8,
    // superhuman leap
    leapHeightM: 3.2, leapApexSec: 0.62, leapMps: 13, leapFallMul: 1.15, leapAirControlFrac: 0.25,
    leapMaxGapM: 26, leapGapProbeM: 3,
    // vault and mantle
    vaultMinM: 0.45, vaultMaxM: 1.35, vaultMaxDepthM: 1.6, vaultReachM: 0.9, vaultSec: 0.5, vaultClearM: 0.12,
    mantleMaxM: 2.3, mantleLeapMaxM: 3.4, mantleSec: 0.6,
    // slide
    slideMinMps: 5, slideMps: 10, slideEndMps: 3.5, slideSec: 0.75, slideCoolSec: 0.3, slideHeightM: 0.9, slideHitDmg: 12,
    // wall run
    wallProbeM: 0.75, wallGapM: 0.45, wallMinHeightM: 2.2, wallMinMps: 4.5, wallRunMps: 8.5, wallRunSec: 1.5, wallGravityMul: 0.12,
    wallLiftMps: 2.2, wallJumpOutMps: 6, wallJumpUpMps: 6.5, wallCoyoteMs: 120, wallRegrabSec: 0.35, wallMaxAngleDot: 0.75,
    // flight
    flyMps: 14, flyBoostMps: 38, flyAccelK: 3.5, flyClimbMps: 9, flyBankRad: 0.6, flyBoomMps: 30, flyTakeoffMps: 9, flyLandM: 0.3,
    // body
    separationK: 14, bodyGapM: 0.62, safeEdgeM: 1.2,
  },

  melee: {
    bufferMs: 260, comboResetSec: 0.9, comboDropSec: 4,
    reachM: 1.05, hitSlackM: 0.75, hitArcRad: 1.2, magnetConeRad: 1.05,
    flowM: 7.5, flowMinM: 2.6, flowMps: 15, flowMaxSec: 0.42, gapCloseM: 11, gapCloseMps: 20,
    duelMagnetM: 2.6, whiffStepM: 0.35,
    // striking at someone behind low cover vaults over it
    hurdleMinM: 1.6, hurdleMaxM: 6, hurdleSec: 0.4, hurdleSecPerM: 0.04,
    lightContactSec: 0.1, heavyContactSec: 0.2, maxClipSpeed: 2.2, minClipSpeed: 0.7,
    cancelAfterSec: 0.1, recoverFrac: 0.72, chainHoldSec: 0.32,
    knockDecayK: 9, knockFastMps: 6, knockFastDecayK: 3.2, launchMps: 4.4, juggleGravityMul: 0.36, jugglePopMps: 2.3, juggleMaxHits: 6,
    downSec: 1.1, getUpSec: 0.6, stunSec: 0.42, heavyStunSec: 0.75, breakStunSec: 1.8,
    wallSlamM: 2.6, wallSlamDmg: 22, wallSlamMinMps: 5, propSlamDmg: 60,
    wallKickM: 3.5, wallKickRangeM: 7, clashRangeM: 10, clashLiftM: 0.8, clashGapM: 1.9, clashDmg: 40,
    throwRangeM: 2.2, throwDmg: 26, throwSplashM: 1.4, throwSplashDmg: 14, throwDistM: 3.2,
    disarmRangeM: 3.2, disarmDmg: 16,
    finisherHpFrac: 0.35, finisherRangeM: 4, finisherCombo: 10, specialCostFrac: 0.5, specialCoolSec: 8, bossFinishFrac: 0.08, toughFinishFrac: 0.15, specialRadiusM: 4.5, specialDmg: 40, specialPowerMul: 1.3, signaturePowerMul: 1.7,
    guardRegenPerSec: 14, guardRegenDelaySec: 1.6,
    // a heavy thrown cold is weaker and slower to recover; each light before it adds weight
    openerMul: 0.8, openerRecoverSec: 0.22, stringBonusMul: 0.08, repeatReadAt: 2, repeatMul: 0.85,
    varietyBonusMul: 0.03, varietyMax: 5, toughTakenMul: 0.75, bossTakenMul: 0.6,
    poiseDecayPerSec: 10,
    // duels: how many staggers in a row a skilled opponent accepts before breaking out
    duelStringMax: 3, duelStringMaxEasy: 4, duelGuardChipMul: 0.15, duelRiseArmorSec: 0.7, duelCounterGapSec: 0.15, duelFirstSec: 0.7, duelArmorMul: 0.5,
    // fitting authored animation
    reachPadM: 0.12, bakedLiftMul: 0.35, pairSpeedMax: 1.6, pairAlignK: 20, pairSnapM: 0.25, pairTurnMaxRad: 1.2, pairDownSec: 0.5, pairStandSpeedMax: 1.9, pairStandM: 0.55, airPoseSec: 0.24,
    pairReelSpeedMax: 1.5, pairFallSpeedMax: 1.35, pairTurnSec: 0.16, pairThrowPivot: 0.6,
    // Playback of authored strikes (combat/pace.js). Gameplay timing still follows maxClipSpeed.
    clipSpeed: 1.8, wideClipSpeed: 1.55, holdClipSpeed: 3, recoverClipSpeed: 1.35, wideRecoverClipSpeed: 1.2, paceBorrowSec: 0.05, paceBorrowLightSec: 0.03, paceCancelMinSec: 0.07,
  },

  defend: {
    counterRangeM: 4.5, counterWindowMs: 650, parryPerfectMs: 220, counterEarlyMs: 120, counterWhiffSec: 0.32,
    counterDmg: 24, parryDmg: 34, multiCounter: 3, counterChainMs: 300, lateGraceMs: 90,
    blockChipFrac: 0.1, blockArcRad: 1.9, blockHoldMs: 180, blockGuardCost: 14, playerGuardMax: 100,
    dodgeM: 3.0, dodgeSec: 0.36, dodgeInvulnSec: 0.3, dodgeCoolSec: 0.12, dodgeChainMax: 3, dodgeChainResetSec: 1.2,
    evadeM: 1.8, evadeSec: 0.3, perfectDodgeMs: 280, perfectSlowScale: 0.25, perfectSlowSec: 0.9, perfectFocus: 0.2,
    riposteSec: 1.4, riposteMul: 1.5,
    // live duels, where the rival's swing is seen late
    pvpRangeM: 3.4, pvpGraceSec: 0.25, pvpEarlySec: 0.25, pvpCounterInvSec: 0.5,
    mercySec: 0.45, hurtStunSec: 0.28, hurtHeavySec: 0.6, breakFreePresses: 5, grabbedMaxSec: 3, holdMashSec: 0.25,
  },

  feel: {
    stopLightMs: 45, stopMediumMs: 75, stopHeavyMs: 120, stopKillMs: 150, stopFlurryMs: 20, stopParryMs: 110,
    shakeLight: 0.12, shakeMedium: 0.22, shakeHeavy: 0.38, shakeKill: 0.45, shakeHurt: 0.35,
    flashSec: 0.08, flashAmt: 0.1, fovKickDeg: 3, fovKickK: 10,
    killSlowScale: 0.3, killSlowSec: 0.9, pitchVar: 0.07, comboPitchStep: 0.012, comboPitchMax: 0.2,
    hurtGrade: 0.55, lowHpFrac: 0.3, heartbeatSec: 0.9,
  },

  focus: {
    scale: 0.25, playerScale: 0.62, drainPerSec: 0.16, minStart: 0.15, regenPerSec: 0.025, regenDelaySec: 1.5,
    rampInK: 14, rampOutK: 6,
    perHit: 0.015, perKill: 0.07, perCounter: 0.08, perNearMiss: 0.05, perHeadshot: 0.04, perFinisher: 0.1,
    startFrac: 0.6,
  },

  // Staged rooftop dodge. Derived in the combat study.
  bulletTime: {
    scale: 0.06, rampInSec: 0.3, rampOutSec: 0.5, durSec: 5.5, orbitDeg: 250, orbitFromDeg: 165,
    radiusM: 3.4, radiusToM: 2.5, heightM: 1.6, heightToM: 0.8, lookUpM: 0.85, fovDeg: 48,
    bulletMps: 1.8,          // apparent speed in real seconds during the orbit
    count: 5, spacingM: 1.3, missM: 0.32, poseFrac: 0.45, qteWindowSec: 1.8, qteScale: 0.25,
    // in-combat version
    combatDurSec: 1.5, combatScale: 0.08, combatOrbitDeg: 110, combatCoolSec: 8, combatWindowMs: 450, combatRadiusM: 3.2,
  },

  gun: {
    reserveMags: 8, rangeM: 120, bulletMps: 160, foeBulletMps: 70, slowBulletMps: 45, bulletLifeSec: 3,
    playerHurtM: 0.26, foeHurtM: 0.42, headM: 0.17, headMul: 1.8, nearMissM: 1.3, nearMissGapSec: 0.25,
    hipAssistRad: 0.5, autoAssistRad: 0.9, aimAssistRad: 0.07, padAssistRad: 0.14, assistSlowMul: 0.6, assistPullK: 3,
    assistRangeM: 60, bloomDecayK: 6, moveSpreadMul: 1.6, aimSpreadMul: 0.45, airSpreadMul: 1.5, focusSpreadMul: 0.5,
    recoilRecoverK: 9, recoilMaxRad: 0.12, semiBufferMs: 160, holdSemiMul: 1.5,
    swapSec: 0.3, pickupM: 2.0, autoPickupM: 1.4, dropAmmoMags: 2, maxSlots: 3, resupplySec: 2.5,
    diveMps: 8.5, diveUpMps: 3.6, diveSec: 0.75, diveScale: 0.3, diveRecoverSec: 0.45, diveCost: 0.12, diveGravityMul: 0.55,
    propDmgMul: 1, defaultPropHp: 40, explodeRadiusM: 5, explodeDmg: 90,
    foeDmgMul: 0.28, leadFrac: 0.9, aimedHurtM: 0.4, moveAccMul: 0.7, sprintAccMul: 0.45, allyDmgMul: 0.45, playerDmgMul: 1.0, gruntGunMul: 0.65, toughGunMul: 0.6, spinUpSec: 0.5, chainM: 5, chainFrac: 0.5,
    aimHoldSec: 1.2, tracerEvery: 1, falloffStartFrac: 0.5, falloffMinMul: 0.5,
  },

  one: {
    stopRangeM: 30, stopDistM: 1.3, stopConeRad: 1.3, stopHoldSec: 1.6, stopDecelK: 7, dropLifeSec: 2.5, dropGravity: 9.8,
    dmgMul: 2.2, takenMul: 0.25, absorbRangeM: 14, absorbSec: 0.45, absorbHoldSec: 1.1, absorbHpFrac: 0.6,
    absorbFlash: 0.1,      // kept faint so the shattering body stays visible
    pushRadiusM: 7, pushDmg: 60, pushMps: 14, pushCoolSec: 5, autoStop: true,
    // against a boss: most blows stagger, every few send him flying, and he keeps coming back for more
    bossTakenMul: 0.45, bossFloorEvery: 8, bossStaggerMps: 4, bossGapSec: 0.4,
  },

  ai: {
    thinkSec: 0.2, repathSec: 0.8, sightM: 60, turnK: 10, accelMps2: 18,
    ringM: 3.4, ringJitterM: 1.2, duelRingM: 2.3, strafeMps: 1.5, engageM: 1.9,
    attackGapSec: 0.7, firstAttackSec: 1.1, windupLightSec: 0.55, windupHeavySec: 0.8, recoverSec: 0.55,
    trackUntilFrac: 0.7, foeReachM: 1.5, foeArcRad: 1.1,
    aimSec: 0.6, burstGapSec: 1.6, coverSearchM: 12, coverHoldSec: 4, peekSec: 2.2,
    offscreenDelaySec: 0.6, viewConeRad: 1.0, retreatM: 4,
    agentDodgeBurst: 10, agentWearPerSec: 4.5, agentDodgeSec: 1.6, agentTireSec: 3.5, agentTireRegenPerSec: 1.2, agentCloseM: 2.0,
    allyDmgMul: 0.5, allyLeaveHpFrac: 0.3, allyGapSec: 1.8, allyFollowM: 3.5, allyLeashM: 16, allyAggroFrac: 0.25,
    fleeMps: 5.5, fleeM: 22, cowerM: 5, panicM: 25,
    chaseGapM: 7, chaseCatchM: 1.4, chaseMinMul: 0.75, chaseMaxMul: 1.25, chaseDmg: 12, chaseShootM: 30, chaseLeapM: 18,
    stuckSec: 2.5, tauntChance: 0.25, leashM: 60,
    clashFirstSec: 6, clashGapSec: 14, clashBackM: 6,
  },

  // Gunners facing an armed hero. Guns kill in well under a second, so they open fire sooner and trade shots in the open.
  firefight: {
    waitSec: 0.3, waitJitterSec: 0.7, aimMul: 0.85, minAimSec: 0.4, gapMul: 0.7, openGapSec: 0.4, tokenGapMul: 0.45,
    coverFirstM: 5, coverLaterM: 7, strafeMps: 1.8, extraTokens: 1, extraTokensFrom: 5, flinchGapSec: 1.3, rushMul: 1.25, rushM: 14,
  },

  cam: {
    fightDistM: 4.3, duelDistM: 3.7, crowdPerFoeM: 0.22, crowdMaxM: 1.6, fightHeightM: 1.6, fightShoulderM: 0.35,
    fightPitchRad: -0.24, duelPitchRad: -0.14, groupRadiusM: 9, groupShiftM: 0.8,
    aimDistM: 1.9, aimShoulderM: 0.7, aimFovDeg: 44, aimHeightM: 1.58, gunDistM: 3.0, gunShoulderM: 0.6,
    blendK: 5, aimK: 14, lockK: 7, lockOffsetRad: 0.65, sightCheckSec: 0.3, lockRangeM: 25, lockBreakM: 35, switchFlick: 0.25,
    autoFollowK: 1.6, autoFollowDelaySec: 1.2, speedFovDeg: 8, focusFovDeg: -4, flyDistM: 5.5, flyFovDeg: 12,
    cineSec: 1.3, cineCoolSec: 10, cineRadiusM: 3.0, returnBlendSec: 0.35, collidePadM: 0.25,
    // narrow (portrait) screens, blended in from aspect 1.2 down to 0.5
    tallFrom: 1.2, tallFull: 0.5, tallDistMul: 1.12, tallFovDeg: 5, tallSqueezeFovDeg: 6, tallGunDistMul: 1.2, tallShoulderMul: 0.35, tallGunShoulderM: 0.42, tallDropM: 0.45, tallThumbDropM: 0.25,
    tallPitchRad: -0.1, tallLockOffsetMul: 0.6, tallFitMaxM: 1.8, tallFitRangeM: 6, tallShiftM: 1.1, tallFollowRad: 0.22, tallCineMul: 1.45, tallOrbitFovDeg: 8, tallConeMin: 0.4,
    tallHeroFrac: 0.6, tallDropFullM: 3.4, tallAimK: 5,
    // with a wall or post crowding the lens, look for a heading with room
    crampM: 2.8, tallCrampM: 3.2, roomM: 4.2, roomGain: 0.8, roomFoeW: 1.6, roomTurnW: 0.7, roomK: 2.5, roomHoldSec: 1.2, roomClearM: 0.3,
    grabOffsetRad: 1.3, grabK: 4,
  },

  flow: {
    quickKillSec: 2, quickWaveSec: 1, waveDelaySec: 0, regenDelaySec: 5, lastSliverFrac: 0.25, lastSliverMul: 0.6,
    floorYieldSec: 6, botStallSec: 12, botMaxSec: 150, botDmgTakenMul: 0.15, botDmgMul: 1.15,
    barkGapSec: 5, barkChance: 0.6, hintAfterFails: 3, maxCorpses: 14, adaptiveStep: 0.08, adaptiveMax: 0.24,
    healOnWaveFrac: 0, hintCarrySec: 1,
  },

  // Keeping duels on open floor (combat/ring.js).
  ring: {
    probeM: 5, cellM: 0.5, surveyM: 12, homeSearchM: 5, roomyM: 4.5, homeStayW: 0.25, radiusFrac: 0.6, minRadiusM: 1, maxRadiusM: 5,
    wantM: 2.6, strayW: 0.6, engageM: 4.5, driftMps: 1.3, driftK: 1.0, turnRadPerSec: 1.8, knockMinMul: 0.3,
    cornerM: 1.6, escapeSec: 1.2, escapeGapSec: 5, slamGapSec: 12,
  },

  // Player cover (combat/cover.js).
  cover: {
    reachM: 3.2, gapM: 0.42, minM: 0.8, lowMaxM: 1.55, minHalfM: 0.4, minRoundM: 0.4, edgeInsetM: 0.3, cornerM: 1.0, cornerReachM: 1.6,
    dashMps: 11, moveMps: 2.3, moveTallMps: 3, leaveDot: 0.7, leaveSec: 0.1, roundSec: 0.25, regrabSec: 0.3, settleM: 1.3,
    riseSec: 0.05, leanSec: 0.12, leanM: 0.55, peekHoldSec: 0.7,
    shieldDot: 0.35, minShieldM: 2.2, peekAccMul: 0.35, spreadMul: 0.65, reloadMul: 0.75, regenDelaySec: 2.5, regenMul: 1.5,
    focusPerRound: 0.012, suppressFrac: 0.6, campSec: 5, campFlankFrac: 0.7, camDropM: 0.1, camLeanM: 0.95,
  },

  // Physics for violently killed bodies. impulseMul maps knockback onto the animator's ragdoll.
  ragdoll: { minMps: 6, impulseMul: 0.8, maxMps: 10, limitMps: 15, liftMps: 2.4, liftHighMps: 4.5, delaySec: 0, blendSec: 0.08, maxActive: 4, busySec: 3, maxDropM: 2.5 },

  // Presentation only (combat/view.js and combat/cues.js).
  view: {
    weaponLift: 1.4, weaponLiftLit: 1.35, weaponMetalMul: 0.6, weaponAO: 1, lodM: 16, lodHystM: 2, kickModelMul: 0.6, kickPitchRad: 2.2, kickRecoverK: 22, slideSec: 0.09,
    pumpDelaySec: 0.22, pumpSec: 0.32, magDropM: 0.16, spinRadPerSec: 38, glowIdle: 2.2, glowFlash: 9, glowPulseHz: 1.6,
    muzzleSnapM: 1.3, pickupHoverM: 0.9, pickupSpinRadPerSec: 1.4, pickupScale: 1.5, 
    cueAboveM: 0.12, cuePx: 20, barShowSec: 3.5, barLagSec: 0.4, barDrainPerSec: 0.9, barWidthPx: 64,
    edgeRadiusFrac: 0.3, hurtShowSec: 1.1, calloutSec: 1.4, phaseShowSec: 4, reticleMinPx: 6, reticleMaxPx: 60, reticleK: 24,
    loadSec: 0.7, curtainM: 8, curtainAlpha: 0.85,
    teachTelegraphs: 6, teachPrompts: 4, lockRingM: 0.55, aimLineHeavyOnly: true,
  },

  // Standalone modes (combat/modes.js).
  modes: {
    introSec: 2.2, outroSec: 2.6, challengeScore: 400, rankScore: 150, cleanFrac: 0.2, hurtFrac: 0.6,
    // survival
    arenaM: 17, edgeM: 19, spawnM: 16, waves: 20, botWaves: 6, quickWaves: 3, budgetBase: 6, budgetPerWave: 1.8, maxFoes: 18, veteranMax: 1.4,
    maxAlive: 5, maxAliveLate: 8, staggerSec: 0.7, hpBase: 1.4, hpPerWave: 0.13, armedHpMul: 1.25, armedDmgMul: 0.85, armedBossHpMul: 0.9, armedBossGunMul: 0.55, armedBudgetMul: 1.3, fistLateFrom: 8, fistLatePerWave: 0.1, escortMul: 0.25, escortAlive: 3, escortDelaySec: 8, dmgPerWave: 0.09, breatherMul: 0.8,
    budgetByDiff: [0.9, 1, 1], dmgByDiff: [1.7, 1, 0.8], bossEvery: 5, dropEvery: 3,
    healPerWaveFrac: 0.3, waveScore: 250, breakSec: 1.6, surgeSec: 12, surgeWarnSec: 3, surgeDmgMul: 2, surgeTakenMul: 0.3,
    stragglerSec: 25, crateHp: 30, crateRadiusM: 5.5, crateDmg: 110,
  },

  // Touch play (combat/touch.js).
  touch: {
    runTilt: 0.85, runAfterSec: 0.6, runFightAfterSec: 1.0, runClearM: 9, diveGraceSec: 1.0, coverReachM: 1.2,
    throwDot: -0.35, throwReachM: 2.2, tapPx: 56, tapMs: 350, tapSlopPx: 12, roamAfterSec: 1.5, followK: 2.2, followIdleSec: 0.6,
  },

  // Live co-op Siege (combat/siege.js).
  siege: { radiusM: 23, spawnM: 19.5, spreadM: 2.2, hpMul: 1.5, hpPerWave: 0.05, chiefHp: 600, bossHpPerWave: 0.03, bossPerPlayer: 0.5, kneeWave: 14, lateMul: 0.7, dmgMul: 0.95, dmgPerWave: 0.08, dmgMax: 3, agentStamina: 7, breatherMul: 0.9, agentMeleeMul: 1.2 },

  // 0 story, 1 normal, 2 hard
  difficulty: [
    { name: 'story', takenMul: 0.4, dealtMul: 1.35, windupMul: 1.35, meleeTokens: 1, rangedTokens: 1, gapMul: 1.5, accuracyMul: 0.6, windowMul: 1.6, regenPerSec: 6, regenCapFrac: 1, focusMul: 1.5, guardMul: 0.7, autoCounter: true, assistMul: 1.5 },
    { name: 'normal', takenMul: 1, dealtMul: 1, windupMul: 1, meleeTokens: 2, rangedTokens: 2, gapMul: 1, accuracyMul: 1, windowMul: 1, regenPerSec: 3, regenCapFrac: 0.5, focusMul: 1, guardMul: 1, autoCounter: false, assistMul: 1 },
    { name: 'hard', takenMul: 1.35, dealtMul: 0.9, windupMul: 0.85, meleeTokens: 3, rangedTokens: 3, gapMul: 0.75, accuracyMul: 1.2, windowMul: 0.8, regenPerSec: 0, regenCapFrac: 0, focusMul: 0.8, guardMul: 1.25, autoCounter: false, assistMul: 0.7 },
  ],
};

// Per-weapon handling. Core stats (mag, rpm, dmg, auto, pellets) come from core/vocab.js WEAPONS.
// spread/bloom/recoil in radians, kick in metres of model travel. dmgMul and rateMul scale the player's use, foeMul an enemy's.
export const GUNS = {
  pistol: { label: 'Pistol', cls: 'pistol', foeMul: 0.85, spreadRad: 0.012, bloomRad: 0.008, bloomMaxRad: 0.04, recoilRad: 0.012, kickM: 0.04, reloadSec: 1.1, rangeM: 60, burst: 3, burstGapSec: 0.32, shake: 0.08, knockMps: 1.5, sfx: 'pistol', muzzleM: 0.16 },
  deagle: { label: 'Hand cannon', cls: 'pistol', spreadRad: 0.01, bloomRad: 0.02, bloomMaxRad: 0.06, recoilRad: 0.035, kickM: 0.07, reloadSec: 1.4, rangeM: 70, burst: 2, burstGapSec: 0.55, shake: 0.2, knockMps: 4, sfx: 'deagle', muzzleM: 0.22, heavy: true },
  dual_pistol: { label: 'Twin pistols', cls: 'dual', spreadRad: 0.022, bloomRad: 0.006, bloomMaxRad: 0.05, recoilRad: 0.008, kickM: 0.04, reloadSec: 1.5, rangeM: 50, burst: 4, burstGapSec: 0.2, shake: 0.07, knockMps: 1.5, sfx: 'pistol', muzzleM: 0.16 },
  smg: { label: 'SMG', cls: 'smg', foeMul: 1.05, spreadRad: 0.03, bloomRad: 0.004, bloomMaxRad: 0.05, recoilRad: 0.005, kickM: 0.025, reloadSec: 1.4, rangeM: 40, burst: 5, burstGapSec: 0.09, shake: 0.05, knockMps: 0.8, sfx: 'smg', muzzleM: 0.26 },
  dual_smg: { label: 'Twin SMGs', cls: 'dual', spreadRad: 0.04, bloomRad: 0.003, bloomMaxRad: 0.06, recoilRad: 0.004, kickM: 0.025, reloadSec: 1.8, rangeM: 40, burst: 8, burstGapSec: 0.07, shake: 0.05, knockMps: 0.8, sfx: 'smg', muzzleM: 0.26 },
  rifle: { label: 'Rifle', cls: 'rifle', foeMul: 1.15, spreadRad: 0.014, bloomRad: 0.004, bloomMaxRad: 0.04, recoilRad: 0.007, kickM: 0.035, reloadSec: 1.7, rangeM: 90, burst: 4, burstGapSec: 0.1, shake: 0.07, knockMps: 1.4, sfx: 'rifle', muzzleM: 0.62 },
  shotgun: { label: 'Shotgun', cls: 'rifle', spreadRad: 0.05, bloomRad: 0, bloomMaxRad: 0, recoilRad: 0.05, kickM: 0.09, reloadSec: 1.8, rangeM: 28, dmgMul: 1.5, rateMul: 1.25, burst: 1, burstGapSec: 0.9, shake: 0.3, knockMps: 7, sfx: 'shotgun', muzzleM: 0.66, heavy: true },
  minigun: { label: 'Minigun', cls: 'heavy', spreadRad: 0.04, bloomRad: 0.0005, bloomMaxRad: 0.03, recoilRad: 0.002, kickM: 0.02, reloadSec: 3, rangeM: 120, burst: 20, burstGapSec: 0.05, shake: 0.06, knockMps: 2, sfx: 'minigun', muzzleM: 0.75, spinUp: true, shred: 3 },
  lightning_rifle: { label: 'Arc rifle', cls: 'rifle', dmgMul: 1.2, spreadRad: 0, bloomRad: 0, bloomMaxRad: 0, recoilRad: 0.04, kickM: 0.08, reloadSec: 2.2, rangeM: 60, burst: 1, burstGapSec: 1.5, shake: 0.35, knockMps: 6, sfx: 'zap', muzzleM: 0.7, heavy: true, arc: true },
};

// Strike table. dmg in hp, knock in m/s, guard = guard damage, stop = feel tier.
// react: head | body | gut | heavy | down | launch | sweep | spin.  zone picks the reaction side.
// contact: seconds from press to first contact for the player (defaults by weight).
const S = (clip, dmg, o = {}) => ({ clip, dmg, knock: 1.6, guard: dmg, tier: 'light', react: 'head', kind: 'punch', ...o });
const K = (clip, dmg, o = {}) => S(clip, dmg, { kind: 'kick', knock: 2.6, tier: 'medium', reach: 1.2, ...o });
const H = { tier: 'heavy', knock: 7, react: 'down', heavy: true };

export const MOVES = {
  jab: S('jab', 8), jab2: S('jab2', 8), cross: S('cross', 11, { tier: 'medium', knock: 2.2 }),
  hook: S('hook', 12, { tier: 'medium', knock: 2.6, side: -1 }), backfist: S('backfist', 10, { side: 1 }),
  palm: S('palm', 11, { react: 'body', tier: 'medium', knock: 3.5, guard: 18 }), elbow: S('elbow', 13, { tier: 'medium', reach: 0.85, side: 1 }),
  knifehand: S('knifehand', 11, { side: -1, tier: 'medium' }), uppercut: S('uppercut', 14, { tier: 'medium', react: 'launch', knock: 0.8, guard: 20 }),
  hammer: S('hammer', 20, { ...H, knock: 3, guard: 40 }),
  kick_low: K('kick_low', 9, { tier: 'light', react: 'gut', knock: 1.2 }), kick_front: K('kick_front', 13, { react: 'body', knock: 5, guard: 22 }),
  knee: K('knee', 14, { react: 'gut', reach: 0.85, knock: 1.5 }),
  kick_side: K('kick_side', 22, { ...H, knock: 10, guard: 38, reach: 1.3 }), kick_round: K('kick_round', 20, { ...H, knock: 7, react: 'spin', guard: 34 }),
  kick_high: K('kick_high', 20, { ...H, knock: 5, guard: 34 }), kick_spin: K('kick_spin', 24, { ...H, knock: 9, react: 'spin', guard: 45, arc: 3.2, cleave: true }),
  kick_axe: K('kick_axe', 24, { ...H, knock: 2, guard: 50, spike: true }), sweep: K('sweep', 17, { tier: 'medium', react: 'sweep', knock: 1, guard: 30, heavy: true, unblockLow: true }),
  flurry: S('flurry', 5, { tier: 'flurry', knock: 0.5, guard: 6, last: { tier: 'heavy', react: 'down', knock: 8, dmg: 14 } }),
  combo3: S('combo3', 13, { tier: 'medium', knock: 1, last: { tier: 'heavy', react: 'down', knock: 8, dmg: 22 } }),
  charge_punch: S('charge_punch', 34, { ...H, knock: 13, guard: 80, contact: 0.3, breaks: true }),
  one_inch: S('one_inch', 30, { ...H, knock: 14, guard: 70, reach: 0.8, contact: 0.22, breaks: true, oneAlt: 'one_inch1' }),
  // gap closers and aerials
  flying_kick: K('flying_kick', 18, { tier: 'heavy', react: 'heavy', knock: 6, guard: 30, air: 0.5 }),
  jump_kick: K('jump_kick', 16, { tier: 'medium', react: 'heavy', knock: 5, guard: 26, air: 0.6 }),
  superman: S('superman', 16, { tier: 'medium', react: 'heavy', knock: 5, guard: 26, air: 0.35 }),
  dash_palm: S('palm', 12, { tier: 'medium', react: 'body', knock: 4 }),
  crane_kick: K('crane_kick', 40, { ...H, knock: 11, guard: 100, contact: 0.55, air: 0.9, breaks: true, special: true }),
  wall_kick: K('wall_kick', 28, { ...H, knock: 9, guard: 60, air: 0.8, breaks: true }),
  ground_pound: S('ground_pound', 26, { ...H, knock: 8, guard: 60, radius: 3.5, contact: 0.3 }),
  air_kick: K('kick_round', 12, { knock: 0.6, juggle: true }), air_knee: K('knee', 11, { knock: 0.6, juggle: true, react: 'gut' }),
  air_spike: K('kick_axe', 22, { ...H, knock: 3, spike: true }),
  // armed melee and contextual
  pistol_whip: S('pistol_whip', 14, { tier: 'medium', react: 'heavy', knock: 4, guard: 25 }),
  shove: S('shove', 8, { tier: 'medium', react: 'heavy', knock: 8, guard: 40 }),
  slide_kick: K('sweep', 14, { tier: 'medium', react: 'sweep', knock: 3 }),
  counter_a: S('counter_a', 24, { tier: 'heavy', react: 'down', knock: 6, contact: 0.16, counter: true }),
  counter_b: K('counter_b', 24, { tier: 'heavy', react: 'spin', knock: 7, contact: 0.16, counter: true }),
  counter_c: S('counter_c', 26, { tier: 'heavy', react: 'down', knock: 5, contact: 0.18, counter: true }),
  throw_hip: S('throw_hip', 26, { tier: 'heavy', react: 'thrown', knock: 0, contact: 0.42, paired: true, reach: 0.8 }),
  disarm: S('disarm', 16, { tier: 'medium', react: 'heavy', knock: 3, contact: 0.28, paired: true, reach: 0.9 }),
  finisher_a: S('finisher_a', 10, { tier: 'medium', knock: 0.4, paired: true, finisher: true, contact: 0.3 }),
  finisher_b: K('finisher_b', 12, { tier: 'medium', knock: 0.4, paired: true, finisher: true, contact: 0.36 }),
  finisher_c: S('finisher_c', 10, { tier: 'medium', knock: 0.4, paired: true, finisher: true, contact: 0.3 }),
  // the One
  one_palm: S('palm', 30, { ...H, knock: 20, breaks: true, alt: 'one_palm' }),
  one_kick: K('kick_side', 34, { ...H, knock: 22, breaks: true }), one_flick: S('backfist', 18, { tier: 'medium', react: 'heavy', knock: 6, alt: 'one_flick' }),
  };

// Fastest readable playback of wide strikes, and a pose held on the way in that may be shortened: [rate, fromSec, toSec].
export const PACE = {
  kick_spin: [1.5], counter_b: [1.4], kick_low: [1.6], kick_axe: [1.6, 0.22, 0.32], sweep: [1.55],
  charge_punch: [1.4, 0.15, 0.4], crane_kick: [1.4, 0.35, 0.95], ground_pound: [1.5],
  flying_kick: [1.6, 0.26, 0.38], jump_kick: [1.6, 0.24, 0.32], superman: [1.6, 0.14, 0.25], wall_kick: [1.6, 0.28, 0.52],
};

// Light strings per style; the string advances with each press. Heavy enders depend on how many lights came before.
export const STYLES = {
  neo: { light: ['jab', 'cross', 'hook', 'kick_round'], alt: ['backfist', 'elbow', 'knee', 'kick_high'], heavy: ['kick_side', 'sweep', 'uppercut', 'kick_spin', 'flurry'], close: ['flying_kick', 'superman', 'jump_kick'], stance: 'fight_idle' },
  trinity: { light: ['jab2', 'knifehand', 'kick_low', 'kick_high'], alt: ['elbow', 'hook', 'kick_front', 'kick_spin'], heavy: ['kick_round', 'uppercut', 'sweep', 'kick_axe', 'combo3'], close: ['jump_kick', 'flying_kick'], stance: 'fight_idle_b', special: 'crane_kick' },
  morpheus: { light: ['palm', 'backfist', 'elbow', 'kick_front'], alt: ['knifehand', 'cross', 'palm', 'hammer'], heavy: ['kick_side', 'uppercut', 'one_inch', 'kick_spin', 'combo3'], close: ['superman', 'dash_palm'], stance: 'fight_idle' },
  agent: { light: ['jab', 'cross', 'hook', 'kick_front'], alt: ['elbow', 'cross', 'knee', 'hammer'], heavy: ['charge_punch', 'kick_side', 'uppercut', 'hammer', 'flurry'], close: ['superman', 'dash_palm'], stance: 'fight_idle_agent' },
  one: { light: ['one_flick', 'one_palm'], alt: ['one_flick', 'one_palm'], heavy: ['one_kick', 'one_kick', 'one_inch', 'one_kick', 'one_kick'], close: ['one_palm'], stance: 'guard_one' },
};

// Archetypes. role: brawler | gunner | duelist | agent | boss | ally | civilian | chaser
// acc = chance an aimed shot is on target. poise = damage absorbed before flinching. block = chance to guard a light hit.
const A = (o) => ({ hp: 50, role: 'brawler', mps: 4.2, dmg: 7, windup: 1, gap: 1.6, block: 0, guard: 0, poise: 0, acc: 0.4, range: [6, 14], weight: 1, score: 100, moves: ['cross', 'hook', 'kick_front'], heavies: [], ...o });
export const ARCH = {
  thug: A({ hp: 50, cast: 'civilian:casual', moves: ['hook', 'cross', 'jab', 'kick_front'], heavies: ['haymaker'], bark: 'thug' }),
  cop: A({ hp: 50, cast: 'cop', weapon: 'pistol', role: 'gunner', acc: 0.35, range: [6, 13], cover: 0.4, moves: ['pistol_whip', 'shove'], bark: 'cop' }),
  cop_melee: A({ hp: 55, cast: 'cop', mps: 4.4, dmg: 7, block: 0.15, guard: 30, moves: ['cross', 'hook', 'hammer'], heavies: ['tackle'], bark: 'cop', baton: true }),
  guard: A({ hp: 45, cast: 'guard', weapon: 'pistol', role: 'gunner', acc: 0.3, range: [7, 14], cover: 0.5, mps: 3.8, moves: ['pistol_whip'], bark: 'guard' }),
  soldier: A({ hp: 70, cast: 'soldier', weapon: 'rifle', role: 'gunner', acc: 0.3, range: [9, 20], cover: 0.8, flank: 0.5, suppress: true, moves: ['shove', 'pistol_whip'], bark: 'soldier', score: 150 }),
  heavy: A({ hp: 200, cast: 'soldier', weapon: 'shotgun', role: 'gunner', acc: 0.55, range: [3, 8], mps: 2.8, poise: 45, guard: 80, weight: 1.8, dmg: 12, advance: true, moves: ['shove', 'hammer'], heavies: ['haymaker'], bark: 'soldier', score: 300, noLaunch: true }),
  swat: A({ hp: 85, cast: 'cop:tactical', weapon: 'smg', role: 'gunner', acc: 0.32, range: [6, 13], cover: 0.7, flank: 0.8, block: 0.25, guard: 45, poise: 15, moves: ['pistol_whip', 'kick_front'], bark: 'swat', score: 175 }),
  sparring: A({ hp: 160, cast: 'morpheus:dojo', role: 'duelist', mps: 4, dmg: 6, block: 0.45, guard: 60, gap: 1.5, windup: 1.1, combo: 2, moves: ['jab', 'cross', 'palm', 'kick_front', 'kick_low'], heavies: ['kick_round', 'sweep'], bark: 'morpheus', nonlethal: true, score: 200 }),
  master: A({ hp: 280, cast: 'morpheus:dojo', role: 'duelist', mps: 5, dmg: 8, block: 0.65, guard: 90, gap: 1.1, windup: 0.9, combo: 3, evade: 0.2, punish: true, moves: ['palm', 'backfist', 'elbow', 'kick_front', 'knifehand'], heavies: ['kick_spin', 'sweep', 'jump_kick', 'grab'], phases: [0.5], bark: 'morpheus', nonlethal: true, score: 400 }),
  agent: A({ hp: 280, cast: 'jones', weapon: 'deagle', role: 'agent', mps: 6.5, dmg: 10, block: 0.5, guard: 90, poise: 20, acc: 0.5, range: [6, 14], gap: 1.2, windup: 0.9, combo: 3, evade: 0.15, bulletDodge: true, punish: true, moves: ['jab', 'cross', 'hook', 'elbow', 'kick_front'], heavies: ['charge_punch', 'kick_side', 'superman'], score: 600, stance: 'fight_idle_agent' }),
  agent_boss: A({ hp: 450, cast: 'smith', weapon: 'deagle', role: 'agent', mps: 7, dmg: 12, block: 0.6, guard: 110, poise: 30, acc: 0.55, range: [6, 14], gap: 1.0, windup: 0.85, combo: 3, evade: 0.2, bulletDodge: true, punish: true, moves: ['jab', 'cross', 'hook', 'knee', 'kick_front'], heavies: ['charge_punch', 'kick_spin', 'superman', 'grab'], phases: [0.5], score: 1000, stance: 'fight_idle_agent', boss: true }),
  boss_smith: A({ hp: 800, cast: 'smith', role: 'boss', mps: 7, dmg: 11, block: 0.6, guard: 120, poise: 30, gap: 1.0, windup: 0.9, combo: 3, evade: 0.15, bulletDodge: true, punish: true, weight: 1.3, moves: ['jab', 'cross', 'hook', 'elbow', 'uppercut'], heavies: ['charge_punch', 'kick_side', 'flying_kick', 'grab'], phases: [0.66, 0.33], score: 2500, stance: 'fight_idle_agent', boss: true }),
  ally: A({ hp: 300, cast: 'trinity', role: 'ally', mps: 5.5, dmg: 9, block: 0.6, guard: 80, gap: 1.8, windup: 0.5, moves: ['jab2', 'knifehand', 'kick_front', 'kick_round'], heavies: ['kick_high'], stance: 'fight_idle_b' }),
  ally_gunner: A({ hp: 300, cast: 'trinity', weapon: 'dual_pistol', role: 'ally', mps: 5.5, dmg: 9, acc: 0.6, range: [5, 14], gap: 1.4, cover: 0.3, moves: ['pistol_whip', 'kick_round'], stance: 'fight_idle_b' }),
  civilian: A({ hp: 30, cast: 'civilian', role: 'civilian', mps: 5, bark: 'civ', score: 0 }),
  chaser: A({ hp: 999, cast: 'smith', weapon: 'deagle', role: 'chaser', mps: 7.2, dmg: 12, acc: 0.3, poise: 999, relentless: true, moves: ['shove', 'cross'], heavies: ['tackle'], stance: 'fight_idle_agent', score: 500 }),
};

// Enemy-only attacks, merged over MOVES when an enemy uses them.
export const FOE_MOVES = {
  haymaker: { clip: 'hook', heavy: true, unblockable: true, mul: 1.8, react: 'heavy', knock: 6 },
  tackle: { clip: 'shove', heavy: true, unblockable: true, mul: 1.2, react: 'down', knock: 7, lunge: 5 },
  grab: { clip: 'grab', heavy: true, unblockable: true, mul: 0.6, grab: true, reach: 1.0 },
  charge_punch: { heavy: true, unblockable: true, mul: 2, react: 'down', knock: 14, lunge: 3 },
  kick_side: { heavy: true, mul: 1.6, react: 'heavy', knock: 7 },
  kick_round: { heavy: true, mul: 1.5, react: 'heavy', knock: 5 },
  kick_spin: { heavy: true, unblockable: true, mul: 1.7, react: 'down', knock: 7 },
  kick_high: { heavy: true, mul: 1.5, react: 'heavy', knock: 5 },
  sweep: { heavy: true, mul: 1.2, react: 'down', knock: 2 },
  jump_kick: { heavy: true, mul: 1.5, react: 'heavy', knock: 6, lunge: 7 },
  flying_kick: { heavy: true, unblockable: true, mul: 1.7, react: 'down', knock: 8, lunge: 9 },
  superman: { heavy: true, mul: 1.5, react: 'heavy', knock: 6, lunge: 8 },
  flurry: { heavy: true, mul: 0.45, react: 'body', knock: 1, lastReact: 'down' },
  ground_pound: { heavy: true, unblockable: true, mul: 1.8, react: 'down', knock: 9, radius: 4 },
  // boss_smith signature: mirrored mid-air exchange
  clash: { clip: 'flying_kick', heavy: true, unblockable: true, mul: 1.6, react: 'down', knock: 8, lunge: 12, clash: true },
};

// boss_smith phases, applied in order as hp crosses ARCH.boss_smith.phases.
export const SMITH_PHASES = [
  { name: 'Composure', gapMul: 1.15, combo: 2, windupMul: 1.1, heavies: ['kick_side', 'clash', 'charge_punch'] },
  { name: 'Contempt', gapMul: 0.95, combo: 3, windupMul: 1, heavies: ['grab', 'flurry', 'charge_punch', 'flying_kick'], dmgMul: 1.1, unmask: true },
  { name: 'Fury', gapMul: 0.75, combo: 4, windupMul: 0.9, heavies: ['ground_pound', 'flurry', 'clash', 'charge_punch', 'grab'], dmgMul: 1.2, unmask: true, blood: 0.4 },
];
