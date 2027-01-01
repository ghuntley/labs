// Every feel and balance number for Trickle Down. Units live in the names.
// `T.switches` turns individual assists off for comparison.

export const STEP = 1 / 60;

export const T = {
  clock: { stepHz: 60, maxCatchUpSec: 0.2 },

  switches: {
    buffer: true, magnet: true, tokens: true, lastSliver: true, hitStop: true,
    firstShotMiss: true, offscreenHold: true, pity: true, autoAim: true, slowMo: true,
  },

  move: {
    runMps: 5.6,
    accelSec: 0.07,          // standstill to full speed
    stopSec: 0.05,
    turnMult: 2,             // reversing is twice as quick
    turnRadPerSec: 18,
    bodyRadiusM: 0.38,
    hurtRadiusM: 0.28,       // ~75% of the body
    cornerSlideM: 0.35,      // nudge around door frames
    stickDeadZone: 0.16,
    stickCurve: 1.35,
    stickRadiusPx: 58,
    aimDragStartPx: 22,      // drag this far from a skill button to aim it
    aimDragFullPx: 90,
    waterSlowRatio: 0.82,
    arriveM: 0.25,
  },

  dodge: {
    distM: 4.6,
    durSec: 0.24,
    iframeSec: 0.3,
    charges: 2,
    rechargeSec: 2.6,
    exitSpeedRatio: 0.8,
    perfectWindowSec: 0.26,  // dodging this close to impact is a perfect dodge
    perfectMoxie: 25,
    perfectSlowSec: 0.45,
  },

  combat: {
    bufferSec: 0.22,
    skillBufferExtraSec: 0.15, // skills wait a little longer for a move to end
    startupSec: 0.06,        // player wind-up before contact
    cancelAfterRatio: 0.55,  // recovery can be cancelled by a dodge at any time, by moving after this
    magnetRangeM: 3.4,
    magnetConeDeg: 70,
    magnetSlideM: 1.4,
    aimAssistM: 11,
    aimConeDeg: 50,
    enemyHitPadM: 0.25,
    comboResetSec: 0.9,
    comboFinisherMult: 1.6,
    mercySec: 0.25,
    knockbackMps: 4.5,
    knockDecayPerSec: 11,
    critBase: 0.05,
    critMult: 1.6,
    armorK: 60,
    armorCapRatio: 0.75,
    sliverRatio: 0.25,       // a hit from above this share of health leaves 1 hp
    sliverCooldownSec: 45,
    moxieRegenPerSec: 6,
    moxiePerBasic: 5,
    hpRegenPerSec: 0.004,
    outOfCombatSec: 5,
    restRegenPerSec: 0.03,
    dotTickSec: 0.5,
    chainWindowSec: 1.6,     // using a different skill inside this window links a chain
    chainBonus: 0.08,
    chainCap: 4,
    rampageKills: 25,        // kills to fill the rampage meter
    rampageSec: 10,
    rampageMult: 1.6,
    streakWindowSec: 3.5,
  },

  flask: { charges: 3, healRatio: 0.45, overSec: 1.2, cooldownSec: 1.0, killsPerCharge: 14 },

  enemy: {
    aggroM: 12,
    leashM: 26,
    meleeTokens: 4,
    rangedTokens: 3,
    onscreenGraceSec: 0.5,
    engageM: 12.5,           // no attacks start beyond this
    minWindupSec: 0.4,
    recoverSec: 0.5,
    separationM: 0.9,
    staggerSec: 0.22,
    eliteHpMult: 4,
    eliteDmgMult: 1.35,
    hpBase: 2.1, dmgBase: 2.6, speedMult: 1.18, bossHp: 1.6,
    hpPerLevel: 0.26,
    dmgPerLevel: 0.13,
    hpGrowth: 1.05,
    hpRamp: 1.3, dmgRamp: 1.1, rampLevels: 10, // extra scaling that phases in as builds come online
    bossDmg: 0.75,
    staggerGapSec: 2.5,
    firstShotMissM: 1.4,
  },

  loot: {
    magnetM: 3.2,
    pickupM: 2.7,
    flySec: 0.28,
    dropChance: 0.11,
    scripChance: 0.55,
    eliteDrops: 2,
    bossDrops: 5,
    pityKills: 160,          // guaranteed One-Percent drop by this many dry kills
    bagSize: 24,
    maxUpgrade: 10,
    interactM: 2.4,
  },

  hero: {
    maxLevel: 50,
    attrPerLevel: 3,
    skillPerLevel: 1,
    maxRank: 5,
    modRank: 2,              // rank that unlocks a skill's mutators
    barSlots: 4,
    baseHp: 120,
    hpPerLevel: 14,
    baseDmg: 10,
    dmgPerLevel: 1.6,
    baseMoxie: 100,
    xpRate: 0.8,
  },

  death: { dropRatio: 0.5, reviveSec: 2.2, reviveM: 2.6, bleedSec: 20, respawnSec: 1.2 },

  feel: {
    hitStopLightSec: 0.035,
    hitStopHeavySec: 0.08,
    hitStopKillSec: 0.07,
    hitStopBossSec: 0.16,
    hitStopGapSec: 0.12,
    flashSec: 0.07,
    traumaHit: 0.12,
    traumaHeavy: 0.3,
    traumaHurt: 0.35,
    traumaBoom: 0.45,
    traumaDecayPerSec: 1.6,
    shakeMaxM: 0.35,
    slowMoScale: 0.3,
    slowMoSec: 0.7,
    barHoldSec: 0.4,
    barDrainSec: 0.3,
    maxDecals: 220,
    maxCorpses: 40,
    countUpSec: 1.1,
    retryLockSec: 0.5,
    fadeSec: 0.25,
    autosaveSec: 60,
    idleHintSec: 25,
    vibrateHitMs: 12,
    vibrateHurtMs: 40,
    vibrateBigMs: 120,
  },

  cam: {
    pitchDeg: 52,
    yawDeg: 45,
    fovDeg: 34,
    distM: 19,
    portraitDistM: 25,
    followPerSec: 9,
    leadM: 1.3,
    leadPerSec: 2.2,
    threatWeight: 0.25,
    bossZoom: 1.18,
  },

  coop: {
    seats: 4,
    sendHz: 8,
    mobHz: 4,
    interpSec: 0.15,
    hpPerExtra: 0.6,
    clearRatio: 0.6,         // share of a floor's enemies to open the lift
    fillTo: 2,               // AI crewmates top the crew up to this
    rallyCooldownSec: 30,
    rallyHeal: 0.25,
    rallyM: 8,
    allyDmg: 7,              // AI crewmate hit, in units of foe scaling
  },
};

export const xpFor = lv => Math.round(80 + 45 * lv + 9 * lv * lv);
