// Every feel and balance number for Princess Flickerbeams.
// Units are in the names: M metres, S seconds, Ms milliseconds, Mps metres per second, Deg degrees.

export const T = {
  // simulation
  stepHz: 60,
  maxCatchUpSteps: 6,
  realmHz: 20,

  // body
  bodyRadiusM: 0.38,
  hurtRadiusM: 0.3,
  pickupRadiusM: 1.5,
  magnetRadiusM: 4.5,
  interactRadiusM: 2.6,

  // running
  runMps: 7.6,
  accelS: 0.07,
  stopS: 0.05,
  turnBoost: 2,
  cornerNudgeM: 0.45,
  stickDeadzone: 0.18,
  stickCurve: 1.4,

  // dash
  dashM: 5.2,
  dashS: 0.17,
  dashIFramesS: 0.24,
  dashExitKeep: 0.45,
  dashCarryDecayS: 0.18,
  dashCharges: 3,
  dashRechargeS: 0.62,
  dashRechargeDelayS: 0.25,
  chainFromS: 0.12, // a re-press this long after a dash began...
  chainToS: 0.36, // ...and before this, chains
  chainCost: 0.5,
  chainCostLong: 0.25,
  chainBonusM: 0.5,
  ledgeCatchM: 1.3,
  ledgeSideM: 0.9,
  fallS: 0.55,
  perfectDodgeS: 0.16,

  // input
  bufferMs: 180,
  dashBufferMs: 200,

  // blade
  combo: [
    { dmg: 10, reachM: 2.5, arcDeg: 150, activeS: 0.07, recoverS: 0.13, nextS: 0.15, lungeM: 0.7, knockMps: 5, stopMs: 45 },
    { dmg: 10, reachM: 2.5, arcDeg: 150, activeS: 0.07, recoverS: 0.13, nextS: 0.15, lungeM: 0.7, knockMps: 5, stopMs: 45 },
    { dmg: 18, reachM: 3.0, arcDeg: 200, activeS: 0.09, recoverS: 0.26, nextS: 0.34, lungeM: 1.3, knockMps: 13, stopMs: 85 },
  ],
  comboResetS: 0.42,
  slashMoveKeep: 0.25,
  magnetConeDeg: 55,
  magnetRangeM: 4.2,
  magnetStopM: 1.3,
  lunge: { dmg: 20, reachM: 2.2, distM: 4.5, durS: 0.14, recoverS: 0.22, knockMps: 14, stopMs: 80 },
  lungeWindowS: 0.16,
  spin: { dmg: 26, reachM: 3.6, chargeS: 0.5, recoverS: 0.25, knockMps: 14, stopMs: 90 },

  // sidearms
  ammoMax: 6,
  ammoPerHit: 0.5,
  ammoPerKill: 1,
  ammoTrickleS: 6, // slow safe trickle up to ammoTrickleCap
  ammoTrickleCap: 2,
  aimAssistDeg: 14,
  aimAssistRangeM: 16,
  guns: [
    { id: 'spark', name: 'SPARK', cost: 1, dmg: 9, mps: 42, rangeM: 20, count: 1, spreadDeg: 0, coolS: 0.2, pierce: 0, knockMps: 3, recoilMps: 1.5, rM: 0.3 },
    { id: 'prism', name: 'PRISM', cost: 2, dmg: 7, mps: 34, rangeM: 10, count: 6, spreadDeg: 34, coolS: 0.45, pierce: 0, knockMps: 7, recoilMps: 6, rM: 0.3 },
    { id: 'lance', name: 'LANCE', cost: 2, dmg: 26, mps: 90, rangeM: 26, count: 1, spreadDeg: 0, coolS: 0.55, pierce: 9, knockMps: 10, recoilMps: 7, rM: 0.5 },
  ],
  reflectDmg: 16,

  // health
  hp: 5,
  mercyS: 1.1,
  hurtStopMs: 120,
  hurtKnockMps: 11,
  hurtLockS: 0.18,
  kits: 2,
  kitChannelS: 0.55,
  kitTickS: 0.12,
  respawnS: 1.3,
  downedS: 12,
  reviveS: 1.4,
  reviveRadiusM: 2.4,
  reviveHp: 3,

  // co-op
  resonanceWindowS: 2.5,
  resonanceBonus: 0.5,
  echoResonanceBonus: 0.15, // the AI echo's weaker share
  echoChorusScale: 0.3,
  echoBossHp: 1.15,
  chorusBossScale: 0.5,
  chorusMax: 100,
  chorusPerHit: 1.5,
  chorusPerResonance: 5,
  chorusPerPerfect: 8,
  chorusDmg: 70,
  chorusBossDmg: 90,
  chorusRadiusM: 11,
  chorusGraceS: 4,
  hpPerExtraPlayer: 0.6,

  // impact
  killStopMs: 90,
  hitFlashMs: 70,
  traumaDecay: 1.6,
  shakeMaxM: 0.45,
  slowmoScale: 0.3,
  slowmoS: 0.7,
  perfectSlowS: 0.25,

  // camera
  camPitchDeg: 52,
  camHalfM: 8.8, // half the view height in metres on a wide screen
  camFollowK: 7,
  camLookM: 2.2,
  camLookK: 2.5,
  camThreatWeight: 0.3,
  camBossZoom: 1.22,

  // score
  chainWindowS: 4,
  chainMax: 5,
  maxScore: 9_999_990,

  // net
  sendHz: 10,
  interpDelayMs: 130,
  retryMs: 1500,
  retryMaxMs: 20000,
};

// Switches for individual feel patterns.
export const F = {
  buffer: true,
  hitStop: true,
  magnetism: true,
  ledgeCatch: true,
  cornerNudge: true,
  chainDash: true,
  slowmo: true,
  tokens: true,
  offscreenHold: true,
  firstShotMiss: true,
};

export const ENEMIES = {
  // pressure: small, quick, lunges
  mite: { name: 'Mite', hp: 20, r: 0.5, mps: 5.6, mass: 0.6, score: 50, sight: 15, token: 'melee', cd: 1.3, drop: 0.05 },
  // bruiser: halberd cleave
  warden: { name: 'Warden', hp: 60, r: 0.65, mps: 3.6, mass: 1.4, score: 120, sight: 15, token: 'melee', cd: 1.6, drop: 0.2 },
  // zoner: keeps range, three-round bursts
  eye: { name: 'Lookout', hp: 30, r: 0.6, mps: 3.4, mass: 0.8, score: 100, sight: 17, token: 'ranged', cd: 2.2, fly: true, drop: 0.12 },
  // blocker: frontal shield, bash
  bulwark: { name: 'Bulwark', hp: 70, r: 0.85, mps: 2.7, mass: 3, score: 180, sight: 15, token: 'melee', cd: 1.8, shield: true, drop: 0.3 },
  // flusher: drifts in and bursts
  buoy: { name: 'Buoy', hp: 16, r: 0.6, mps: 3.9, mass: 0.8, score: 60, sight: 15, token: 'none', cd: 1, fly: true, drop: 0.05 },
  // sniper: paints a line, fires
  lancer: { name: 'Lancer', hp: 36, r: 0.6, mps: 3.2, mass: 1, score: 140, sight: 20, token: 'ranged', cd: 2.8, drop: 0.15 },
  // leaper: marks the floor and drops on it
  heron: { name: 'Heron', hp: 44, r: 0.65, mps: 4.2, mass: 1.2, score: 150, sight: 16, token: 'melee', cd: 2.2, drop: 0.18 },
  dummy: { name: 'Mannequin', hp: 30, r: 0.5, mps: 0, mass: 99, score: 0, sight: 0, token: 'none', cd: 9, drop: 0 },
  pylon: { name: 'Echo Pylon', hp: 40, r: 0.8, mps: 0, mass: 99, score: 100, sight: 30, token: 'none', cd: 3, drop: 0 },

  harbour: { name: 'The Harbourmaster', title: 'KEEPER OF THE SALT RELAY', hp: 1700, r: 2.3, mps: 4.5, mass: 99, score: 3000, boss: 0 },
  reel: { name: 'Mother Reel', title: 'ARCHIVIST OF THE TAPE GARDENS', hp: 1400, r: 2.0, mps: 5, mass: 99, score: 3000, boss: 1, fly: true },
  queen: { name: 'Queen Solenne', title: 'THE ENDLESS EVENING', hp: 1800, r: 1.1, mps: 7, mass: 99, score: 6000, boss: 2 },
};
export const KINDS = Object.keys(ENEMIES);

export const UPGRADES = [
  { id: 'mirror', name: 'Mirror Edge', cost: 3, text: 'Every slash throws enemy shots back at their sender.' },
  { id: 'lunge', name: 'Comet Lunge', cost: 3, text: 'Slash straight out of a dash to pierce through a line of foes.' },
  { id: 'spin', name: 'Halo Spin', cost: 4, text: 'Hold slash, then release, to cut everything around you. Breaks shields.' },
  { id: 'chain', name: 'Long Exposure', cost: 3, text: 'One more dash. Chained dashes cost half as much again.' },
  { id: 'veil', name: 'Veil Step', cost: 3, text: 'Dashing through enemy shots drinks them and reloads your sidearm.' },
  { id: 'cell', name: 'Spare Cell', cost: 3, text: 'Carry one more repair cell.' },
  { id: 'capacitor', name: 'Capacitor', cost: 2, text: 'Two more charges in every sidearm.' },
  { id: 'heart', name: 'Second Filament', cost: 5, text: 'One more pip of light.' },
];
