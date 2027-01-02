// Every feel and balance number in one place. Units are in the names.
export const T = {
  // simulation
  stepHz: 60, maxCatchUpSteps: 5,
  // input
  stickDeadZone: .18, stickCurve: 1.6, touchStickRadiusPx: 56, actionBufferMs: 180,
  mouseLookRadPerPx: .0026, touchLookRadPerPx: .006, keyTurnRadPerSec: 2.4,
  // walking
  walkMps: 4.2, runMps: 7.5, accelSec: .1, stopSec: .07, turnBoost: 2, turnRatePerSec: 14,
  jumpHeightM: 1.1, jumpApexSec: .36, fallGravityMul: 1.7, jumpCutMul: .45, coyoteMs: 100, jumpBufferMs: 120,
  interactM: 3.2, hurtboxMul: .7, pickupMul: 1.6, mercySec: 1.0,
  // camera
  camFollowPerSec: 8, camLookAheadM: 1.2, camDistM: 5.2, camHeightM: 1.7, fovDeg: 55, fovKickDeg: 8,
  // impact
  hitStopMs: 60, killStopMs: 110, traumaDecayPerSec: 1.6, shakeMaxM: .35, shakeMaxRad: .03, flashSec: .08, slowMoScale: .3, slowMoSec: .7,
  flashGapSec: .35, endDelaySec: 1.4, countUpSec: .7,
  // fairness
  telegraphSec: .6, firstShotGraceSec: 1.2, aimAssistDeg: 4, maxAttackers: 2, rubberBand: .06,
  // teaching
  hintAfterSec: 25, hintAfterFails: 3,
  // audio
  pitchJitter: .07, streakResetSec: .8, duckDb: 5, duckSec: .35,
  // voices
  voiceGapSec: .28, comicGapSec: .45, voiceFadeSec: .08, voiceDuck: .5, voiceDuckSfx: .8, barkGapSec: 6, barkStaleSec: 1.5, elderGapSec: 40, elderHearM: 5.5, introWaitSec: 4, lossGapSec: 120, captionWide: 170, captionNarrow: 110,
  // oracle words spoken in a run, and the hall around God's voice
  wordGapSec: .04, wordBreathSec: .26, wordBreathEvery: 4, wordVary: .012, godHall: .32, godHallComic: .1, sharedWordGapSec: 8,
  // sung hymns
  singGain: 1, singHall: .22, singLeadDuck: .42, singBedDuck: 1, singWaitSec: 2.5, singTailSec: .6, singDuckInSec: .15,
  // progress
  autosaveSec: 4, keepRunSec: 3,
  sealPoints: 100, visitPoints: 10, masteryPoints: 50,
  // network
  sendHz: 10, interpMs: 120, retryMs: 1500, maxRetryMs: 20000
};

// Strength of each rendering effect. 0 switches one off. Distances in metres.
export const LOOK = {
  // surfaces
  relief: 1, reliefNearM: 14, reliefFarM: 34, reliefShadow: .8, silhouette: 1,
  imperfection: 1, weathering: 1, edgeWear: 1, decals: 1, seams: 1,
  bevelM: .035, wearM: .09, grimeM: 1.4,
  // light
  bounce: 1, bounceReachM: 6, lampBounce: .15, screenBounce: .35,
  rim: 1, rimPeople: .7, rimThings: .3, scatter: 1,
  contactShadow: .75, contactShadowM: .45, blobShadow: .5,
  volume: 1, volumeReachM: 70, lampGlow: 1,
  // scenery
  clutter: 1, clutterCellM: 12, clutterReachM: 36, trim: 1,
  // lens
  bloom: .8, bloomMax: .45, fogMin: .0006,
  dof: 1, dofMaxPx: 3.5, dofBand: 1, dofNear: .3, focusPerSec: 5,
};

// Per-program balance. Speeds in m/s, times in seconds, distances in metres.
export const G = {
  egypt: { people: 100, maxPeople: 1024, perTent: 40, calfEverySec: 10, calfChance: .5, horebObjs: 256, bushFindM: 7, battleSec: 14, armDropSec: 2, quail: 128, strikes: 3 },
  battlelines: { troopers: 100, hp: 40, dmg: 2, rangeM: 7, shotSec: .7, forceMps2: 9, maxMps: 5, arenaM: 32 },
  bigguns: { muzzleMps: 42, gravity: 14, wind: 3, targets: 5, shells: 18, blastM: 5 },
  blackdiamond: { lengthM: 420, widthM: 44, objs: 128, mps: 15, steerMps: 11, penaltyPerSec: 30, par: 60 },
  bombergolf: { targets: 10, fallSec: 3, blastM: 18, mps: 40, turnRad: .3, par: 110, mapM: 200 },
  castle: { monsters: 10, cellM: 3, par: 80, hp: 5 },
  chardemo: { gems: 8, par: 45 },
  circletrace: { radiusM: 4, par: 1.2 },
  collision: { balls: 64, goal: 40, sec: 60 },
  digits: { goal: 6, showSec: .6 },
  dungen: { monsters: 10, cellM: 2, par: 70, hp: 5, stepSec: .18 },
  elephant: { fruit: 8, par: 40 },
  flapbat: { bugs: 32, flapMps: 7, gravity: 16, glideMps: 1.6, scrollMps: 5, par: 90 },
  flattops: { squadrons: 3, fuelSec: 40, shipHp: 100 },
  halogen: { goalM: 1500, maxMps: 55, halfWidthM: 6 },
  massspring: { goal: 6 },
  maze: { cells: 12, par: 60 },
  raindrops: { goal: 320, sec: 80 },
  rawhide: { cattle: 100, goal: 60, par: 90, mapM: 70 },
  rocket: { thrust: 22, gravity: 9, pads: 3, landMps: 5 },
  rocketscience: { goal: 5 },
  squirt: { goal: 10, sec: 60 },
  stadium: { fans: 10, flightSec: .45, par: 20 },
  talons: { fish: 10, mps: 32, catchM: 9, par: 70 },
  thedead: { goal: 30, lives: 5 },
  tictactoe: { wins: 1 },
  treecheckers: { units: 9, move: 3 },
  varoom: { cars: 8, maxMps: 62, accel: 16, rivalMps: 41, scale: .0042 },
  wenceslas: { peasants: 10, trees: 8, stepSec: 6, par: 80 },
  whap: { balls: 6, sec: 40, hp: 100 },
  zing: { goal: 12, arrows: 20 },
  zoneout: { tanks: 10, hp: 5, par: 60 },
  titanium: { lengthM: 1400, mps: 22, groups: 8, foes: 14, friends: 5, pts: { kill: 3, assist: 5, ff: -100, bullet: -1, perSec: -10, survive: 250 }, goal: 3000 },
  keepaway: { sec: 75, pass: 6, handoff: 2, foul: 1 },
  xcaliber: { levels: 4, hp: 100, stormEverySec: 18, stormSec: 5, walkSec: 4 },
  tothefront: { units: 10, turns: 14 },
  span: { holdSec: 6, budget: 12000 },
  strut: { gates: 3 },
  logic: { puzzles: 4 },
  budget: { months: 6 },
  timeclock: { shifts: 3 },
  vocab: { goal: 8, lives: 3 },
  models: { goal: 2 },
  demos: { goal: 8 },
  docs: { goal: 10 },
  hymns: { goal: 5 },
  shell: { goal: 6 },
  oracle: { goal: 3 },
  psalmody: { goal: 8 },
  files: { goal: 6 },
};
