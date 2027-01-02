// Every number that shapes how The Integral Trees feels. Units are in the names.

export const T = {
  stepHz: 60, maxSteps: 5,

  // ---- flight
  cruiseAccel: 46,        // m/s² toward cruise speed
  brakeAccel: 30,         // m/s² shedding speed with no input
  turnAccel: 70,          // m/s² when reversing
  jetAccel: 42,           // m/s² while jetting
  jetMaxMul: 2.5,         // jet top speed as a multiple of cruise
  hardMaxSpeed: 110,      // m/s
  carryDrag: 0.16,        // 1/s loss of speed above cruise while steering
  idleDrag: 0.55,         // 1/s loss of speed above cruise with hands off
  driftDrag: 0.03,        // 1/s loss while drifting
  driftSteer: 9,          // m/s² of steering while drifting
  carveRate: 1.6,         // 1/s that carried speed bends toward the stick
  energyRegen: 20, energyDelayS: 0.45, jetCost: 26, jetMinEnergy: 8,
  dashSpeed: 30, dashCost: 24, dashCooldownS: 0.7, dashBufferS: 0.18, dashCarryS: 0.35,
  skimRangeM: 7, skimRegenMul: 1.8, skimDragMul: 0.25, skimBonus: 1.12,
  rollRate: 2.6, turnRate: 2.4, levelRate: 1.8, // rad/s
  bounce: 0.15, impactSafe: 45, impactDmg: 0.8,
  waterDrag: 2.2, waterSpeedMul: 0.55, foliageDrag: 0.8,

  // ---- grapnel
  lineRangeM: 140, lineSpeed: 420, lineReel: 34, linePull: 55, lineMinM: 4, lineReleaseKick: 6, lineAimDeg: 5,
  lineHoldS: 8, lineCooldownS: 0.4,

  // ---- combat
  fireBufferS: 0.2, swapS: 0.22, hurtboxMul: 0.75, hitboxMul: 1.35, inherit: 0.6,
  mercyS: 0.25, regenDelayS: 5, regenPerS: 9, selfDmgMul: 0.35, selfKickMul: 1.25,
  directBonus: 1.25, meleeRangeM: 5, meleeDmg: 45, meleeCooldownS: 0.7, meleeKick: 14,
  pickupM: 5, pickupPullM: 14,
  assistConeDeg: 7, assistSlow: 0.6, assistBendDeg: 3,
  spawnShieldS: 2,

  // ---- foes
  tokens: 3, tokensHurt: 2, firstMissS: 0.6, offscreenHoldS: 0.6, lastSliver: 0.15, lastSliverMul: 0.5,
  telegraphS: 0.6, foeHpMul: 1.5, // campaign foes that must be felled
  harryDmgMul: 0.6, // foes that harry the player on the way elsewhere
  preyBias: 0.35, foeErr: 0.025, // how strongly foes prefer the player, and their spread in radians

  // ---- skirmish
  teamSize: 5, seats: 8, captureLimit: 3, matchS: 600, respawnS: 4, intermissionS: 12,
  flagGrabM: 7, flagReturnS: 25, flagCapM: 9, carrierSpeedMul: 1,
  genHp: 500, genRepairPerS: 45, genAutoS: 60, turretHp: 220, turretRangeM: 150, turretRebuildS: 40,
  stationM: 12, stationHeal: 40, ammoTrickleS: 3,
  vehicleRespawnS: 30, boardM: 9,

  // ---- net
  hubStepHz: 20, hubPublishHz: 10, sendHz: 10, interpDelayMs: 130, retryMs: 1500, retryMaxMs: 20000,
  maxCmds: 5, hitBudget: 260, hitBurst: 320, maxSpeedSlack: 160,

  // ---- presentation
  fov: 78, fovSpeed: 16, fovKick: 5,
  shakeDecay: 1.6, shakeMaxDeg: 2.2, hitStopS: 0.05, killStopS: 0.09, slowmoS: 0.6, slowmoScale: 0.35, // on felling a great foe
  flashS: 0.1, hitMarkerS: 0.18, barLagS: 0.4, bankDeg: 6, kickRecover: 12,
  subGapS: 0.25, subMinS: 1.4, subCharsPerS: 16, hintAfterS: 45,
  stickDead: 0.16, stickCurve: 1.6, mouseRad: 0.0022, touchRad: 0.0055,

  // switches for each feel pattern
  on: { carry: true, skim: true, dash: true, buffer: true, mercy: true, tokens: true, firstMiss: true, lastSliver: true, offscreen: true, assist: true, hitStop: true, regen: true, inherit: true, selfKick: true },
};

// Weapons. speed m/s, cd seconds, splash m, kick m/s.
export const W = {
  pod:     { name: 'Burst pod', dmg: 62, speed: 85, cd: 1.15, splash: 9, kick: 24, life: 3.2, r: 0.5, ammo: 20, kind: 'pod' },
  bolt:    { name: 'Repeater', dmg: 9, speed: 190, cd: 0.11, kick: 1.5, life: 1.1, r: 0.25, spread: 0.016, ammo: 160, kind: 'bolt', auto: true },
  harpoon: { name: 'Harpoon', dmg: 58, speed: 170, cd: 1.0, kick: 10, life: 1.8, r: 0.45, ammo: 16, kind: 'spear', pierce: 1 },
  bow:     { name: 'Longbow', dmg: 30, speed: 210, cd: 0.42, kick: 4, life: 1.6, r: 0.35, ammo: 40, kind: 'arrow' },
  fire:    { name: 'Fire arrows', dmg: 30, speed: 190, cd: 0.45, kick: 4, life: 1.6, r: 0.4, ammo: 60, kind: 'fire', burn: 6 },
  footbow: { name: 'Footbow', dmg: 85, speed: 340, cd: 1.7, kick: 12, life: 1.6, r: 0.4, ammo: 10, kind: 'spear', zoom: 1 },
  mortar:  { name: 'Seed mortar', dmg: 95, speed: 62, cd: 2.1, splash: 14, kick: 32, life: 4, r: 0.8, ammo: 8, kind: 'mortar' },
  scatter: { name: 'Thorn scatter', dmg: 8, speed: 150, cd: 0.75, kick: 2, life: 0.45, r: 0.3, spread: 0.07, pellets: 8, ammo: 24, kind: 'thorn' },
  dart:    { name: 'Spitgun', dmg: 7, speed: 160, cd: 0.16, kick: 0.5, life: 0.9, r: 0.25, spread: 0.01, ammo: 120, kind: 'dart', auto: true, slow: 1.2 },
  seeker:  { name: 'Copter swarm', dmg: 16, speed: 60, cd: 1.3, splash: 4, kick: 5, life: 3.5, r: 0.4, pellets: 4, spread: 0.12, homing: 2.6, ammo: 12, kind: 'seeker' },
  torch:   { name: 'Firebrand', dmg: 7, speed: 55, cd: 0.08, kick: 0.5, life: 0.5, r: 0.9, spread: 0.05, ammo: 400, kind: 'flame', auto: true, burn: 4 },
  // mounted and creature weapons
  jet:     { name: 'Attitude jets', dmg: 14, speed: 90, cd: 0.09, kick: 3, life: 0.55, r: 1.6, spread: 0.06, kind: 'jet', auto: true, burn: 5 },
  lance:   { name: 'Drive lance', dmg: 80, speed: 160, cd: 1.2, splash: 12, kick: 26, life: 2.5, r: 1.2, kind: 'lance' },
  maser:   { name: 'Maser', dmg: 40, speed: 900, cd: 0.5, kick: 0, life: 3, r: 2, kind: 'maser' },
  repair:  { name: 'Mending line', dmg: 0, heal: 30, speed: 120, cd: 0.2, kick: 0, life: 0.5, r: 1, kind: 'mend', auto: true },
  turret:  { name: 'Sentry bow', dmg: 11, speed: 150, cd: 0.5, kick: 2, life: 1.4, r: 0.4, spread: 0.02, kind: 'bolt' },
  spine:   { name: 'Spine', dmg: 11, speed: 95, cd: 1.4, kick: 4, life: 2.6, r: 0.6, kind: 'spine' },
  spore:   { name: 'Spore', dmg: 16, speed: 45, cd: 2.4, splash: 7, kick: 12, life: 4, r: 1, kind: 'spore' },
  ebolt:   { name: 'Bolt', dmg: 8, speed: 110, cd: 0.9, kick: 2, life: 1.8, r: 0.4, kind: 'bolt' },
  earrow:  { name: 'Arrow', dmg: 11, speed: 120, cd: 1.3, kick: 3, life: 1.8, r: 0.4, kind: 'arrow' },
  espear:  { name: 'Harpoon', dmg: 14, speed: 100, cd: 1.6, kick: 6, life: 1.8, r: 0.5, kind: 'spear' },
  edart:   { name: 'Dart', dmg: 5, speed: 110, cd: 0.25, kick: 0.5, life: 1.2, r: 0.4, kind: 'dart', slow: 0.8 },
  epod:    { name: 'Burst pod', dmg: 18, speed: 60, cd: 2.6, splash: 8, kick: 14, life: 3, r: 0.6, kind: 'pod' },
  ejet:    { name: 'Jets', dmg: 16, speed: 80, cd: 1.2, splash: 8, kick: 14, life: 2, r: 1.2, kind: 'lance' },
  rock:    { name: 'Debris', dmg: 12, speed: 50, cd: 1, kick: 10, life: 5, r: 1.5, kind: 'rock' },
};
export const WID = Object.keys(W);

// Loadouts for skirmish. speed is cruise m/s.
export const CLASSES = {
  light:  { name: 'Scout', hp: 90, speed: 27, energy: 120, mass: 0.8, r: 1.0, kit: ['pod', 'bolt', 'bow'], blurb: 'Fastest flier, deepest jets. Made for running the standard.' },
  medium: { name: 'Hunter', hp: 130, speed: 23, energy: 100, mass: 1, r: 1.1, kit: ['pod', 'bolt', 'harpoon'], blurb: 'Balanced. Chases, escorts and holds the middle.' },
  heavy:  { name: 'Warden', hp: 210, speed: 18, energy: 90, mass: 1.6, r: 1.4, kit: ['mortar', 'bolt', 'footbow'], blurb: 'Slow and hard to move. Breaks generators and guards the stand.' },
};
export const CID = Object.keys(CLASSES);

// Bodies the campaign puts you in.
export const FRAMES = {
  climber: { name: 'Climber', hp: 120, speed: 16, energy: 100, mass: 1, r: 1.0 },
  flier:   { name: 'Flier', hp: 130, speed: 22, energy: 120, mass: 1, r: 1.0 },
  rider:   { name: 'Pod rider', hp: 160, speed: 30, energy: 160, mass: 1.3, r: 1.4 },
  carm:    { name: 'CARM', hp: 600, speed: 40, energy: 200, mass: 8, r: 4.5, kit: ['jet', 'lance'], carm: true },
  eye:     { name: 'Telescope', hp: 100, speed: 0, energy: 100, mass: 1, r: 1, kit: ['maser'], fixed: true },
  bound:   { name: 'Bound', hp: 100, speed: 0, energy: 100, mass: 1, r: 1, kit: [], fixed: true },
  gunner:  { name: 'CARM gunner', hp: 400, speed: 0, energy: 100, mass: 8, r: 4.5, kit: ['jet', 'lance'], fixed: true, carm: true },
  raft:    { name: 'Raft', hp: 200, speed: 0, energy: 100, mass: 4, r: 2, fixed: true },
};

// Foes and wildlife. ai: chase, strafe, snipe, ram, swarm, drift, anchor, boss.
export const FOES = {
  musrum:   { name: 'Musrum', hp: 30, speed: 8, r: 1.4, ai: 'drift', score: 50 },
  flasher:  { name: 'Flasher', hp: 15, speed: 16, r: 0.9, ai: 'drift', score: 20 },
  drillbit: { name: 'Drillbit', hp: 12, speed: 24, r: 1.1, ai: 'ram', seek: true, bite: 8, score: 30 },
  swordbird:{ name: 'Swordbird', hp: 900, speed: 30, r: 5, bulk: 11, ai: 'boss', bite: 22, gun: 'spine', score: 1000, mass: 10 },
  dumbo:    { name: 'Nose-arm', hp: 520, speed: 12, r: 4.5, bulk: 8, ai: 'boss', bite: 16, gun: 'spore', score: 600, mass: 10 },
  shell:    { name: 'Shell burrower', hp: 40, speed: 12, r: 1.2, ai: 'chase', bite: 8, score: 40 },
  triune:   { name: 'Triune', hp: 260, speed: 26, r: 3.2, ai: 'strafe', bite: 14, gun: 'spine', score: 300, mass: 5 },
  trikid:   { name: 'Young triune', hp: 200, speed: 18, r: 2, ai: 'drift', score: 0, mass: 3 },
  moby:     { name: 'Moby', hp: 3000, speed: 14, r: 16, ai: 'boss', bite: 20, gun: 'spore', score: 1000, mass: 100 },
  mobyhand: { name: 'Harpoon finger', hp: 80, speed: 20, r: 2.4, ai: 'chase', bite: 10, score: 150 },
  salmon:   { name: 'Salmon bird', hp: 70, speed: 24, r: 1.8, ai: 'chase', bite: 10, score: 80 },
  waterbird:{ name: 'Waterbird', hp: 20, speed: 10, r: 1, ai: 'drift', score: 40 },
  mite:     { name: 'Borer swarm', hp: 25, speed: 20, r: 1.5, ai: 'chase', bite: 5, score: 30 },
  triunesq: { name: 'Triune warrior', hp: 80, speed: 18, r: 1.2, ai: 'strafe', gun: 'earrow', bite: 12, score: 100, human: true },
  sal:      { name: 'Sal', hp: 320, speed: 20, r: 1.5, ai: 'strafe', gun: 'earrow', gun2: 'espear', bite: 14, score: 500, human: true },
  smitta:   { name: 'Smitta', hp: 220, speed: 26, r: 1.4, ai: 'chase', bite: 16, score: 400, human: true },
  raider:   { name: 'Intruder', hp: 70, speed: 14, r: 1.2, ai: 'strafe', gun: 'espear', score: 100, human: true },
  navy:     { name: 'Navy bowman', hp: 80, speed: 18, r: 1.2, ai: 'strafe', gun: 'earrow', score: 100, human: true },
  navysnipe:{ name: 'Navy marksman', hp: 70, speed: 12, r: 1.2, ai: 'snipe', gun: 'espear', score: 150, human: true },
  navyheavy:{ name: 'Navy breacher', hp: 180, speed: 13, r: 1.5, ai: 'strafe', gun: 'epod', gun2: 'ebolt', score: 200, human: true, mass: 1.6 },
  overseer: { name: 'Overseer', hp: 90, speed: 14, r: 1.3, ai: 'chase', bite: 12, gun: 'ebolt', score: 120, human: true },
  silver:   { name: 'The Silver Man', hp: 1500, speed: 20, r: 1.8, ai: 'boss', gun: 'edart', gun2: 'epod', bite: 20, score: 1000, human: true, mass: 4, armor: 0.5 },
  carther:  { name: 'Carther warrior', hp: 80, speed: 22, r: 1.4, ai: 'strafe', gun: 'ebolt', score: 100, human: true },
  ecarm:    { name: 'CARM', hp: 2500, speed: 26, r: 6, ai: 'boss', gun: 'ejet', bite: 25, score: 0, mass: 50 },
  debris:   { name: 'Splinter', hp: 30, speed: 30, r: 2.5, ai: 'ram', bite: 12, score: 20 },
  // allies
  ally:     { name: 'Ally', hp: 400, speed: 22, r: 1.2, ai: 'strafe', gun: 'ebolt', score: 0, human: true },
};
export const FID = Object.keys(FOES);

export const DIFF = {
  story: { name: 'Story', dmg: 0.5, hp: 0.8, aim: 1.6, tokens: -1 },
  normal: { name: 'Citizen', dmg: 1, hp: 1, aim: 1, tokens: 0 },
  hard: { name: 'Go for Gold', dmg: 1.45, hp: 1.25, aim: 0.65, tokens: 1 },
};
