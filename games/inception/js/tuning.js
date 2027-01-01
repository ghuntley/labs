// Every feel and balance number. Units are in the names: S seconds, Ms
// milliseconds, M metres, Mps metres per second. Shared with the hub.
export const TITLE = 'Three Levels Down';

export const T = {
  stepHz: 60,
  maxCatchUpSteps: 5,
  simHz: 20,

  // body
  bodyHalfWM: 0.36,
  bodyHalfHM: 0.85,
  runMps: 7.6,
  accelS: 0.08,
  stopS: 0.06,
  turnMul: 2,
  airControl: 0.8,
  carryDecayS: 0.8,
  jumpHeightM: 2.7,
  jumpApexS: 0.36,
  jumpCutMul: 0.45,
  minHopS: 0.07,
  fallGravityMul: 1.6,
  apexGravityMul: 0.55,
  apexBandFrac: 0.15,
  maxFallMps: 26,
  coyoteMs: 110,
  jumpBufferMs: 130,
  actionBufferMs: 200,
  stepUpM: 0.45,
  cornerNudgeM: 0.3,
  ledgeCatchM: 0.6,
  airJumps: 1,
  airJumpMul: 0.85,

  // dash
  dashMps: 21,
  dashS: 0.17,
  dashIFramesS: 0.26,
  dashCooldownS: 0.45,
  dashCarry: 0.45,
  perfectDodgeS: 0.22,
  perfectSlowS: 0.5,
  perfectSlowScale: 0.35,

  // strike
  comboWindowS: 0.42,
  strikes: [
    { dmg: 12, reachM: 2.0, activeS: 0.05, recS: 0.2, push: 3, stopMs: 45 },
    { dmg: 14, reachM: 2.1, activeS: 0.05, recS: 0.22, push: 4, stopMs: 50 },
    { dmg: 26, reachM: 2.5, activeS: 0.07, recS: 0.34, push: 11, stopMs: 95 },
  ],
  magnetRangeM: 3.6,
  magnetStopM: 1.1,
  lungeMps: 13,
  hurtHalfWM: 0.28,
  hurtHalfHM: 0.65,
  mercyS: 1.0,
  hurtStunS: 0.22,
  knockMps: 8,
  killStopMs: 110,
  regenDelayS: 6,
  regenPerS: 4,
  takedownMul: 3,
  fireRangeM: 13,
  nudgeAfterS: 20,

  // totem
  totemCooldownS: 7,
  totemRadiusM: 11,
  totemRevealS: 6,
  exposedMul: 1.5,
  totemStaggerS: 0.7,

  // time
  dilation: [1, 3, 9],
  limboCostS: 8,
  limboCostStepS: 4,
  limboMaxCostS: 20,
  vialS: 8,

  // cross-level
  callDelayS: 0.6,
  callCooldownS: 1.6,
  quakeCooldownS: 6,
  quakeRadiusM: 16,
  lurchRadiusM: 9,
  // durations below are in seconds of the level ABOVE; the receiving level
  // stretches them by the ratio of dilations.
  quakeStunAboveS: 1.2,
  rollStunAboveS: 0.8,
  steadyAboveS: 2,
  steadyHeal: 35,
  steadyCooldownS: 14,
  turbulenceEveryS: 26,
  turbulenceWarnS: 1.6,
  sleeperMax: 100,
  sleeperRegenPerS: 1.5,
  raidEveryS: 24,
  freefallGravity: 0.22,

  // suspicion 0..100
  susFold: 12,
  susKill: 2,
  susHit: 0.4,
  susCall: 6,
  susConjure: 6,
  susDecayPerS: 3,
  susDecayDelayS: 3,
  susWary: 35,
  susHunted: 70,
  huntEveryS: 22,

  // objectives
  whisperNeed: 2,
  whisperS: 2.2,
  foldS: 0.5,
  sabotageS: 2.0,
  plantS: 7,
  channelHelpMul: 0.6,
  useRangeM: 2.3,
  descendS: 0.6,

  // kick
  escapeS: 40,
  kickGatherS: 6,
  kickLeadS: 3.2,
  kickWindowS: 0.45,
  kickPerfectS: 0.12,
  kickGapS: 3.4,
  kickTries: 2,

  // score
  score: { kill: 50, whisper: 500, fold: 100, cache: 400, sabotage: 400, perfect: 100, takedown: 100, assist: 150, plant: 2000, banish: 1500, guard: 100, steady: 150,
    kickPerfect: 1500, kickGood: 800, kickLate: 200, perSecond: 20, sync: 1000 },
  maxScore: 200000,

  // feel
  traumaDecay: 1.6,
  shakeMaxFrac: 0.018,
  shakeMaxDeg: 1.5,
  hitFlashS: 0.07,
  camK: 6,
  camLookM: 2.6,
  camRollS: 0.75,
  camViewH: 10.5,       // metres of world from top to bottom of frame
  camFightH: 12.5,      // the same, with threats about
  camRise: 0.24,
  camFovOut: 0.74,
  camFovIn: 0.66,
  camYaw: 0.2,
  camShift: 0.36,
  camSwayM: 0.05,       // handheld drift

  // net
  sendHz: 10,
  retryMs: 1500,
  retryMaxMs: 20000,
};

// Switches for individual feel patterns.
export const F = {
  coyote: true, jumpBuffer: true, actionBuffer: true, variableJump: true, apexHang: true,
  cornerNudge: true, ledgeCatch: true, stepUp: true, magnet: true, hitStop: true,
  perfectDodge: true, slowMo: true, attackTokens: true, firstShotMisses: true, lastStand: true,
  shake: true, regen: true, onScreenFire: true,
};

export const gravity = () => (2 * T.jumpHeightM) / (T.jumpApexS * T.jumpApexS);
export const jumpV = () => (2 * T.jumpHeightM) / T.jumpApexS;

export const ROLES = [
  { id: 'extractor', name: 'Extractor', who: 'Vale', hp: 100, dmg: 1, skill: 'Mind Lock', cd: 11, color: '#e8b45a',
    blurb: 'Freezes every projection nearby in a held thought. They take extra damage.',
    passive: 'Works locks, whispers and the vault twice as fast. Wider perfect kick.', channel: 1.8, skillS: 3, radiusM: 9 },
  { id: 'architect', name: 'Architect', who: 'Ines', hp: 100, dmg: 0.95, skill: 'Conjure', cd: 6, color: '#6fd0c4',
    blurb: 'Folds a slab of dream-stone out of thin air for the whole crew to stand on.',
    passive: 'Folds the city instantly and without drawing a single stare.', channel: 1, skillS: 10, lenM: 6 },
  { id: 'forger', name: 'Forger', who: 'Juno', hp: 95, dmg: 1, skill: 'Guise', cd: 13, color: '#d98bd0',
    blurb: 'Wear a stranger’s face. Projections lose you and suspicion drains away.',
    passive: 'Draws half the suspicion. The first blow out of disguise is a takedown.', channel: 1.15, skillS: 6 },
  { id: 'pointman', name: 'Point Man', who: 'Bram', hp: 150, dmg: 1.3, skill: 'Breach', cd: 8, color: '#ef7a5a',
    blurb: 'A concussive charge that shatters shields, ice and anyone standing close.',
    passive: 'Half again the health and heavier blows. Sleepers near Bram hold twice as well.', channel: 0.9, skillS: 0, radiusM: 5.5 },
];

export const FOES = {
  civ: { name: 'Projection', hp: 30, mps: 4.2, dmg: 8, wind: 0.55, reach: 1.6, rec: 0.9, score: 30 },
  agent: { name: 'Subsecurity', hp: 55, mps: 5.2, dmg: 12, wind: 0.5, reach: 1.9, rec: 0.8, score: 60 },
  gunner: { name: 'Marksman', hp: 36, mps: 4, dmg: 12, wind: 0.95, reach: 17, rec: 1.7, score: 70, ranged: true },
  brute: { name: 'Bulwark', hp: 120, mps: 3.0, dmg: 20, wind: 0.8, reach: 2.6, rec: 1.2, score: 150, shield: true },
  mimic: { name: 'Mimic', hp: 45, mps: 6.2, dmg: 14, wind: 0.4, reach: 1.8, rec: 0.7, score: 120 },
  shade: { name: 'The Shade', hp: 1500, mps: 6.5, dmg: 16, wind: 0.6, reach: 2.4, rec: 0.7, score: 1500, boss: true },
};
export const FOE_IDS = Object.keys(FOES);

export const LEVELS = [
  { name: 'Rainmarket', short: 'The City', rig: 'the van', gets: null },
  { name: 'Hotel Aurel', short: 'The Hotel', rig: 'the lift charges', gets: 'roll' },
  { name: 'White Citadel', short: 'The Citadel', rig: 'the cliff line', gets: 'quake' },
];

export const CONTRACTS = [
  { id: 'varga', mark: 'Odile Varga', trade: 'Shipping heiress', idea: 'Let the fleet go. Come home.',
    brief: 'Her father built an empire of hulls and left her the debts of his grudges. Plant one thought: the sea was his, the shore is hers.',
    sedativeS: 200, threat: 1, seed: 11, par: 10500 },
  { id: 'rook', mark: 'Casimir Rook', trade: 'Arms broker', idea: 'Open the northern pass.',
    brief: 'Rook trained his subconscious like a private army. His board wants peace through a mountain pass he has kept shut for twenty years.',
    sedativeS: 190, threat: 1.25, seed: 23, par: 11500, twist: 'Militarised: more subsecurity on every level.' },
  { id: 'imre', mark: 'Dr. Ansel Imre', trade: 'Your old mentor', idea: 'You are forgiven. Wake up.',
    brief: 'The man who taught you to build dreams stopped waking up a year ago. Go down and bring him back before the compound runs dry.',
    sedativeS: 170, threat: 1.5, seed: 37, par: 12500, twist: 'Thin compound and a restless Shade.' },
];

export const TOTEMS = [
  { id: 'top', name: 'Brass Top', need: 0, perk: 'Balanced. Reveals for 6 s.', reveal: 1, cd: 1, radius: 1 },
  { id: 'die', name: 'Loaded Die', need: 1, perk: 'Spin again sooner; a tighter pulse.', reveal: 0.9, cd: 0.65, radius: 0.85 },
  { id: 'knight', name: 'Glass Knight', need: 2, perk: 'A far wider pulse that lingers.', reveal: 1.4, cd: 1.15, radius: 1.4 },
  { id: 'coin', name: 'Two-Faced Coin', need: 3, perk: 'Each spin steadies you, restoring 15 health.', reveal: 1, cd: 1, radius: 1, heal: 15 },
];
