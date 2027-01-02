// Every number that shapes how the game feels.
// The feeling: a tired professional with a precise weapon, in a world that is running down.

export const T = {
  stepHz: 60, maxSteps: 6,

  // movement
  walkMps: 4.2, strollMps: 3.2, sprintMps: 6.6, crouchMps: 2.2, aimMoveScale: 0.6,
  accelSec: 0.09, stopSec: 0.07, airControl: 0.35,
  eyeM: 1.62, crouchEyeM: 1.05, bodyRadiusM: 0.32, eyeDampPerSec: 14, stepDampPerSec: 16,
  jumpHeightM: 0.75, jumpRiseSec: 0.32, fallGravityScale: 1.5, coyoteMs: 110, jumpBufferMs: 130,
  dashMps: 13, dashSec: 0.18, dashCooldownSec: 0.9, dashInvulnSec: 0.22,

  // looking
  mouseRadPerPx: 0.0022, touchRadPerPx: 0.0062, padRadPerSec: 3.2, keyTurnRadPerSec: 2.4,
  stickDeadzone: 0.18, stickCurve: 1.7, pitchLimitRad: 1.45,
  fovDeg: 72, sprintFovAddDeg: 7, dashFovAddDeg: 6, fovDampPerSec: 10,
  autoFireConeDeg: 0.6, assistSlow: 0.6, assistConeDeg: 5, assistBendDeg: 2.2, assistTouchBendDeg: 4, assistPullPerSec: 3,

  // weapons
  fireBufferMs: 180, swapSec: 0.32, aimSec: 0.14, recoilRecoverPerSec: 12, bloomRecoverPerSec: 6,
  headMult: 2, rangeM: 120, autoReloadSec: 0.25,
  stasisSec: 4, stasisRadiusM: 16, stasisCooldownSec: 14,
  meleeDamage: 60, meleeRangeM: 2.1, meleeCooldownSec: 0.6,

  // health
  maxHp: 100, regenDelaySec: 3.5, regenPerSec: 25, hurtboxScale: 0.75,
  lastSliverFrac: 0.15, lastSliverArmor: 0.5, mercyMs: 250, barHoldSec: 0.4, barDrainSec: 0.3,
  pickupHeal: 25, pickupRadiusM: 1.8, pickupChance: 0.35,
  retrySec: 1.2, adaptivePerDeath: 0.1, adaptiveMax: 0.3,

  // enemies
  rangedTokens: 2, meleeTokens: 2, firstShotsMiss: 1, offscreenGraceSec: 0.6, offscreenExtraSec: 0.5,
  spawnGapSec: 1.1, maxAlive: 5, waveScale: 1.8, waveGapSec: 1.5, repathSec: 0.6, reactSec: 0.45, turnPerSec: 8,
  allyDamage: 9, allyFireSec: 0.7, allySpeedMps: 5,

  // impact
  hitStopMs: 30, killStopMs: 70, bossStopMs: 140, hitFlashMs: 70, hitFlash: 0.3, hitFlashAuto: 0.45, muzzleOnBody: 0.35,
  traumaPerShot: 0.08, traumaPerHurt: 0.35, traumaPerBlast: 0.5, traumaDecayPerSec: 1.6, shakeMaxRad: 0.025,
  beamSec: 0.2, beamWidthM: 0.046, tracerSec: 0.09, blastM: 1, smokeLight: 1, orbGlowM: 0.42, orbRegrowSec: 0.14, burnSec: 0.8,
  slowMoScale: 0.3, slowMoSec: 0.6, decalMax: 200, muzzleMs: 45, streakResetSec: 1.2,
  fallSec: 0.62, fallTurnRad: 0.6, fallBlendSec: 0.16, fallCarrySec: 0.15, fallTwistWeight: 1.1, fallKnockPush: 1.6,
  fallTipMps: 1.2, fallGravityMps2: 12, fallDampPerSec: 0.8, fallFrictionPerSec: 14, fallRestSec: 3, dropAfterSec: 0.18, aimUpPerSec: 14, aimDownPerSec: 7,
  recoilSec: 0.35, recoilRad: 0.3, jawOpenRad: 0.11,
  bobM: 0.025, bobRadPerM: 2.2, swayRad: 0.03, landDipM: 0.08,

  // lens
  dofPlay: 0.22, dofAim: 0.5, dofTalk: 0.75, focusPerSec: 6,

  // story
  useRangeM: 2.4, useConeDeg: 50, goRadiusM: 1.8, lineGapSec: 0.28, readCharsPerSec: 15, minLineSec: 1.6,
  bgGapSec: 1.2, hintAfterSec: 45, autosaveSec: 10, fadeSec: 0.45, walkNpcMps: 1.5,
  followPerSec: 2.2, followAfterSec: 1.5, talkZoom: 0.86, noticeWaitSec: 12, clearTop: 0.4, endCountSec: 1.1,

  chapterPts: 500, flawlessPts: 300, fightPts: 200, actPts: 50, readPts: 100, gatePts: 20, lookPts: 75, skipHoldSec: 0.6, chooseGraceSec: 0.35,

  // tasks
  boneliMinSec: 0.8, boneliMaxSec: 2.2, boneliLimitSec: 1.2, catchWindow: 0.28, catchSpeed: 0.9,
  scanSec: 1.5, scanConeDeg: 14, traceSec: 2.6, traceWindowSec: 6,

  // flight
  flyMps: 48, flyBoostMps: 70, flyTurnRadPerSec: 0.9, flyClimbMps: 16, flyMinM: 30, flyMaxM: 190, gateRadiusM: 22, gateGapM: 260,

  // sound
  pitchJitter: 0.07, duckDb: 7, duckSec: 0.3, voiceGain: 1.5, voiceWaitSec: 4, voiceLeadSec: 0.5, voiceFadeSec: 0.06, barkGapSec: 7,

  // network
  sendHz: 10, foeHz: 5, reviveSec: 4, joinWaitSec: 2.5, retryMs: 1500, retryMaxMs: 20000,
};

// Switches for the patterns above.
export const ON = { coyote: true, buffer: true, tokens: true, firstMiss: true, lastSliver: true, assist: true, adaptive: true, hitStop: true, slowMo: true, offscreen: true };

// heat weapons vent instead of reloading
export const WEAPONS = {
  laser: { name: 'Laser tube', dmg: 42, rateSec: 0.26, auto: false, mag: 12, reloadSec: 1.1, spreadDeg: 0.5, bloomDeg: 0.5, kickDeg: 1.6, zoom: 0.8, color: '#ff4a28', beam: 1, pellets: 1, pierce: 0 },
  carbine: { name: 'Pulse carbine', dmg: 17, rateSec: 0.095, auto: true, mag: 32, reloadSec: 1.5, spreadDeg: 1.3, bloomDeg: 0.28, kickDeg: 0.55, zoom: 0.72, color: '#ff9a40', pellets: 1 },
  scatter: { name: 'Arc projector', dmg: 13, rateSec: 0.75, auto: false, mag: 6, reloadSec: 1.7, spreadDeg: 5, bloomDeg: 0, kickDeg: 4, zoom: 0.9, color: '#70b8ff', pellets: 10, falloffM: 14, push: 6 },
  stunner: { name: 'Stunner', dmg: 26, rateSec: 0.2, auto: true, mag: 18, reloadSec: 1.1, spreadDeg: 0.9, bloomDeg: 0.3, kickDeg: 0.8, zoom: 0.85, color: '#70c0ff', pellets: 1, stun: 0.25 },
  revolver: { name: 'Revolver', dmg: 70, rateSec: 0.4, auto: false, mag: 6, reloadSec: 1.6, spreadDeg: 0.6, bloomDeg: 1, kickDeg: 4.5, zoom: 0.85, color: '#ffd090', pellets: 1 },
  sweeper: { name: 'Repair beam', dmg: 9, rateSec: 0.07, auto: true, mag: 60, reloadSec: 1.0, spreadDeg: 0, bloomDeg: 0, kickDeg: 0.05, zoom: 0.9, color: '#60ffb0', pellets: 1, beam: 1, rangeM: 16, wide: 0.35, push: 1.5 },
  ward: { name: 'Ward', dmg: 34, rateSec: 0.4, auto: true, mag: 0, reloadSec: 0, spreadDeg: 0, bloomDeg: 0, kickDeg: 0.4, zoom: 1, color: '#ffd890', pellets: 1, orb: 38, wide: 0.7, rangeM: 60 },
};
export const KITS = { none: [], laser: ['laser'], full: ['laser', 'carbine', 'scatter'], stun: ['stunner'], revolver: ['revolver'], sweep: ['sweeper'], ward: ['ward'] };

// hp, speed, attack kind, damage, wind-up, cooldown, preferred range
export const FOES = {
  gunner: { name: 'T-14 gunner', hp: 120, mps: 3.6, atk: 'bolt', dmg: 9, windSec: 0.6, cdSec: 1.8, burst: 2, boltMps: 30, near: 7, far: 18, r: 0.36, h: 1.8, looks: ['gunner', 'gunner2'], prop: 'sidearm', color: '#ff3a20', score: 100 },
  cop: { name: 'Mission Street officer', hp: 130, mps: 3.8, atk: 'bolt', dmg: 8, windSec: 0.55, cdSec: 1.7, burst: 3, boltMps: 34, near: 6, far: 16, r: 0.36, h: 1.8, looks: ['cop', 'cop2'], prop: 'sidearm', color: '#ff3a20', score: 120 },
  thief: { name: 'Animal thief', hp: 100, mps: 4.2, atk: 'bolt', dmg: 8, windSec: 0.65, cdSec: 2, burst: 2, boltMps: 28, near: 6, far: 15, r: 0.36, h: 1.8, looks: ['thief', 'rusher'], prop: 'sidearm', color: '#ffb030', score: 80, stun: 1 },
  rusher: { name: 'Rusher', hp: 100, mps: 5.8, atk: 'melee', dmg: 12, windSec: 0.45, cdSec: 1.0, near: 1.5, far: 1.7, r: 0.36, h: 1.8, looks: ['rusher', 'gunner2'], score: 80 },
  drone: { name: 'Drone', hp: 60, mps: 5.5, atk: 'bolt', dmg: 6, windSec: 0.6, cdSec: 2.1, burst: 2, boltMps: 26, near: 6, far: 14, r: 0.5, h: 0.5, fly: 2.6, model: 'drone', color: '#ff6a20', score: 60 },
  fighter: { name: 'War chassis', hp: 420, mps: 2.4, atk: 'bolt', dmg: 8, windSec: 0.9, cdSec: 2.6, burst: 6, boltMps: 30, near: 6, far: 18, r: 0.5, h: 2.1, looks: ['chassis'], armor: 1, scale: 1.15, color: '#ff6a20', score: 300, slam: 1 },
  kipple: { name: 'Kipple', hp: 60, mps: 2.3, atk: 'melee', dmg: 7, windSec: 0.6, cdSec: 1.4, near: 1.1, far: 1.3, r: 0.45, h: 0.7, model: 'kipple', score: 30, soft: 1 },
  stray: { name: 'Misfiring stock', hp: 80, mps: 4.6, atk: 'melee', dmg: 8, windSec: 0.5, cdSec: 1.3, near: 1.2, far: 1.4, r: 0.4, h: 0.65, model: 'stray', score: 40, soft: 1 },
  killer: { name: 'Killer', hp: 130, mps: 3, atk: 'stone', dmg: 10, windSec: 0.8, cdSec: 2.4, burst: 1, near: 9, far: 18, r: 0.45, h: 1.9, looks: ['killer'], shade: 1, score: 60 },
  shade: { name: 'Shade', hp: 100, mps: 3.6, atk: 'melee', dmg: 10, windSec: 0.6, cdSec: 1.4, near: 1.5, far: 1.7, r: 0.4, h: 1.8, looks: ['killer'], shade: 1, score: 50 },
  polokov: { name: 'Max Polokov', boss: 1, hp: 650, mps: 4.4, atk: 'melee', dmg: 14, windSec: 0.7, cdSec: 1.5, near: 1.7, far: 1.9, r: 0.42, h: 1.85, looks: ['polokov'], charge: 1, score: 1000 },
  pris: { name: 'Pris Stratton', boss: 1, hp: 850, mps: 5, atk: 'bolt', dmg: 7, windSec: 0.7, cdSec: 1.8, burst: 3, boltMps: 34, near: 4, far: 10, r: 0.36, h: 1.7, looks: ['rachael2'], prop: 'sidearm', color: '#ff3a20', blink: 1, score: 1000 },
  irmgard: { name: 'Irmgard Baty', boss: 1, hp: 750, mps: 4, atk: 'bolt', dmg: 7, windSec: 0.7, cdSec: 1.8, burst: 3, boltMps: 32, near: 3, far: 8, r: 0.36, h: 1.7, looks: ['irmgard'], prop: 'sidearm', color: '#ff3a20', blink: 1, score: 1000 },
  roy: { name: 'Roy Baty', boss: 1, hp: 1400, mps: 4, atk: 'bolt', dmg: 7, windSec: 0.75, cdSec: 2.0, burst: 4, boltMps: 32, near: 3, far: 9, r: 0.45, h: 1.95, looks: ['roy'], prop: 'sidearm', scale: 1.08, color: '#ff3a20', charge: 1, summon: 'drone', score: 1000 },
  proto: { name: 'Nexus prototype', boss: 1, hp: 2400, mps: 3.2, atk: 'bolt', dmg: 9, windSec: 0.8, cdSec: 1.8, burst: 8, boltMps: 32, near: 7, far: 18, r: 0.6, h: 2.5, looks: ['chassis'], armor: 1, scale: 1.35, color: '#ff3a60', charge: 1, summon: 'drone', slam: 1, score: 3000 },
};

export const DIFFICULTY = {
  story: { name: 'Story', dmg: 0.5, hp: 0.75, tokens: -1 },
  normal: { name: 'Hunter', dmg: 1, hp: 1, tokens: 0 },
  hard: { name: 'Nexus', dmg: 1.4, hp: 1.25, tokens: 1 },
};
