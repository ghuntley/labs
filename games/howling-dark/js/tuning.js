// Every number that shapes how Howling Dark feels. Units are in the names.
export const T = {
  stepHz: 60, maxCatchUpSteps: 12, touchStickPx: 56, stickDeadzone: 0.15, keyLookRadPerS: 2.2,

  // on foot
  runMps: 5.2, indoorMps: 4.2, sprintMps: 7.4, sneakMps: 3.0, accelS: 0.09, stopS: 0.07, turnBoost: 2, turnPerS: 14, bodyRadiusM: 0.35,
  rollMps: 11, rollS: 0.36, rollIFramesS: 0.32, rollCooldownS: 0.25,
  bufferMs: 180, holdBufferMs: 480, interactM: 3.0, arriveM: 2.4, pickupM: 1.6, magnetM: 3.5, followGapM: 2.6,

  // camera
  camDistM: 4.2, camFightDistM: 5.8, camBossDistM: 9, camShoulderM: 0.55, camAutoPerS: 1.6, camAutoDelayS: 1.2,
  dofTalk: 0.7, dofPlay: 0.22, dofFight: 0.1,
  mouseRadPerPx: 0.0026, stickRadPerS: 2.8, touchRadPerPx: 0.006, fovDeg: 55, sprintFovDeg: 6, shakeM: 0.25, shakeDeg: 1.5, traumaPerS: 1.6,

  // the blade
  playerHp: 100, mercyS: 0.8, lastStandFrac: 0.35, regenDelayS: 5, regenPerS: 5,
  comboDamage: [14, 16, 26], comboS: [0.32, 0.34, 0.52], strikeLeadS: 0.08, cancelFrac: 0.6, comboKeepS: 0.45,
  reachM: 2.4, reachPadM: 0.5, magnetRangeM: 4.5, magnetDeg: 70,
  // parry: a press inside the window turns a cut aside
  parryWindowS: 0.28, parryRecoverS: 0.45, parryStunS: 1.5, riposteK: 1.6,
  // stunner
  stunDamage: 16, stunS: 1.4, stunCooldownS: 2.2, stunRangeM: 30, stunConeDeg: 50,
  // heavy blow: hold strike to gather force, release to break a guard
  chargeS: 0.55, chargeHoldS: 0.22, heavyDamage: 44, heavyS: 0.6, heavyLeadS: 0.12, heavyReachM: 3.0,
  // the Royse shield belt turns aside gunfire
  shieldHp: 30, shieldDelayS: 4, shieldPerS: 10,
  // resolve fills with good play and is spent on an art
  resolveMax: 100, resolveHit: 4, resolveHeavy: 8, resolveParry: 18, resolveDodge: 14, resolveKill: 10, resolveHurt: 6, resolveStart: 30,
  artStillHeal: 0.5, artStillRadiusM: 5, artQuietS: 5, artQuietScale: 0.25, artTempestDamage: 70, artTempestRadiusM: 5.5,
  hitStopMs: 55, heavyStopMs: 100, killStopMs: 120, knockMps: 5, slowMoScale: 0.3, slowMoS: 0.8,
  perfectDodgeS: 0.22, perfectHeal: 6, perfectSlowS: 1.0,

  // foes
  meleeTokens: 3, rangedTokens: 2, maxFoes: 5, windS: 0.6, heavyWindS: 0.95, foeRecoverS: 0.8, foeDamage: 10,
  gunWindS: 0.8, boltMps: 22, boltDamage: 8, firstMisses: 2, waveGapS: 1.0, reinforceS: 3.0, reinforceFrac: 0.6,
  flurryGapS: 0.42, executeFrac: 0.4, rankFoeHp: 0.025,
  allyDamage: 4, allyEveryS: 2.0, wardHp: 100, wardHit: 8, flinchGapS: 2.4, doomS: 22, doomFloor: 0.45,

  // journeys
  hazardWarnS: 1.1, hazardRadiusM: 2.4, hazardDamage: 16, hazardEveryS: 1.1,
  chaseGapM: 10, chaseMaxM: 34, chaseMps: 5.6, chaseLostS: 4,
  guardSightM: 8, guardSightDeg: 35, spotPerS: 1.0, calmPerS: 0.4, glanceEveryS: 5, glanceWarnS: 1.2, glanceS: 1.8,

  // moments of focus
  focusPeriodS: 1.5, focusWindowS: 0.2, focusPerfectS: 0.07, focusMisses: 3,
  strugglePresses: 8, struggleDrainPerS: 0.22, struggleEaseS: 6,
  steadyHoldS: 2.2, steadyBand: 0.16, steadyRise: 2.6, steadyFall: 2.2, steadyDrift: 0.22, steadyEaseS: 10,
  glyphShowS: 0.6, glyphGapS: 0.2, puzzleHintAfter: 3,
  // following a guide
  guideMps: 3.4, guideWaitM: 9, guideResumeM: 5, banterGapS: 0.5,

  // virtues earned by choices, per point up to the cap
  virtueCap: 30, mercyHp: 1.5, guileWindowS: 0.004, valorDamageK: 0.012,

  // story
  lineMinS: 1.6, linePerCharS: 0.06, lineGapS: 0.35, hintAfterS: 40, retryS: 0.8, endBeatS: 1.2,

  // scoring
  scoreStep: 100, scoreTopic: 60, scorePuzzle: 200, scoreArt: 40, scoreLore: 60, scoreKill: 80, scorePerfect: 60, scoreRight: 120, scoreClear: 400, scoreWave: 20, pitScoreK: 0.25, pitHeal: 0.2, scoreFlawless: 200, maxScore: 20000,

  // network
  sendHz: 8, interpS: 0.15, retryMs: 1500, retryMaxMs: 20000, rallyHeal: 25, rallyCooldownS: 12,
};

// Switch individual patterns off while tuning.
export const FEEL = { hitStop: true, slowMo: true, magnetism: true, lastStand: true, firstMiss: true, regen: true, adaptive: true, buffer: true, tokens: true };

export const DIFFICULTY = {
  story: { name: 'Memoir', hurt: 0.4, hp: 0.7, wind: 1.3, focus: 1.6 },
  normal: { name: 'Commandant', hurt: 1, hp: 1, wind: 1, focus: 1 },
  hard: { name: 'Halfmortal', hurt: 1.5, hp: 1.3, wind: 0.85, focus: 0.8 },
};

// hp, speed, reach, body radius, and the attacks each kind favours.
export const FOES = {
  som: { who: 'thrall', hp: 80, mps: 3.0, reach: 2.0, r: 0.4, moves: ['cut'], dmg: 1.0 },
  somgun: { who: 'thrall', hp: 60, mps: 3.0, reach: 2.0, r: 0.4, moves: ['shoot'], gun: true, dmg: 1 },
  jaddian: { who: 'jaddian', hp: 100, mps: 3.8, reach: 2.5, r: 0.4, moves: ['cut', 'flurry', 'charge'], dmg: 1 },
  legion: { who: 'legion', hp: 110, mps: 3.5, reach: 2.5, r: 0.4, moves: ['cut', 'slam', 'cut', 'sweep'], dmg: 1.1 },
  cielcin: { who: 'warrior', hp: 125, mps: 4.0, reach: 2.8, r: 0.45, moves: ['cut', 'slam', 'flurry', 'charge'], dmg: 1.2 },
  brute: { who: 'brute', hp: 260, mps: 3.0, reach: 3.2, r: 0.6, moves: ['slam', 'sweep', 'cut', 'quake'], dmg: 1.4, armor: true },
  nahute: { who: 'nahute', hp: 30, mps: 6.5, reach: 7, r: 0.3, moves: ['charge'], fly: true, dmg: 0.7 },
  lin: { who: 'lin', hp: 900, mps: 4.2, reach: 2.5, r: 0.4, moves: ['cut', 'flurry', 'charge', 'cut', 'slam', 'sweep'], boss: true, dmg: 1.1 },
  siran: { who: 'siran', hp: 500, mps: 4.2, reach: 2.5, r: 0.4, moves: ['cut', 'flurry', 'charge', 'cut'], boss: true, dmg: 1.0 },
  pallino: { who: 'pallino', hp: 600, mps: 3.6, reach: 2.6, r: 0.45, moves: ['cut', 'slam', 'cut', 'sweep'], boss: true, dmg: 1.2 },
  ghen: { who: 'ghen', hp: 650, mps: 3.6, reach: 2.7, r: 0.5, moves: ['slam', 'cut', 'sweep', 'charge'], boss: true, dmg: 1.2 },
  switch: { who: 'switch', hp: 500, mps: 4.2, reach: 2.4, r: 0.4, moves: ['cut', 'flurry', 'cut', 'charge'], boss: true, dmg: 1.0 },
  oalicomn: { who: 'oalicomn', hp: 900, mps: 4.2, reach: 3.0, r: 0.5, moves: ['cut', 'slam', 'charge', 'flurry', 'sweep'], boss: true, dmg: 1.3 },
  aranata: { who: 'aranata', hp: 1200, mps: 4.6, reach: 3.2, r: 0.55, moves: ['cut', 'flurry', 'slam', 'charge', 'sweep'], boss: true, dmg: 1.6 },
  calvert: { who: 'calvert', hp: 1300, mps: 2.6, reach: 4.6, r: 2.2, moves: ['slam', 'cut', 'quake', 'barrage', 'charge'], boss: true, dmg: 1.2 },
};
