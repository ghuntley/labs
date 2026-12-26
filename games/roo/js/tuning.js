// Times are seconds, distances are world metres unless marked CSS px.
// Flip one enabled flag at a time to compare with the original behaviour.
export const tuning = {
  swipe: { enabled: true, thresholdPx: 24, releaseThresholdPx: 30 },
  buffer: { enabled: true, windowSec: 0.14 },
  punch: {
    enabled: true,
    jab:   { durationSec: 0.26, contactSec: 0.075, costStamina: 11 },
    hook:  { durationSec: 0.48, contactSec: 0.16,  costStamina: 20 },
    shove: { durationSec: 0.4,  contactSec: 0.10,  costStamina: 12 },
    break: { durationSec: 0.2,  contactSec: 0.065, costStamina: 12 },
    eat:   { durationSec: 0.8,  contactSec: 0.32,  costStamina: 0 },
    tiredDurationRatio: 1.5, originalContactRatio: 0.4, originalHookContactRatio: 0.5,
    guardRatePerSec: 28,
  },
  evade: {
    enabled: true,
    dodgeSec: 0.45, duckSec: 0.55, dodgeCostStamina: 10,
    dodgeRecoverySec: 0.03, duckRecoverySec: 0.05, originalKickStartupSec: 0.03,
    outSec: 0.095, returnSec: 0.21, slideM: 0.48, dipM: 0.34,
    originalSlideM: 0.6, originalDipM: 0.42, rollRadPerM: 0.12,
  },
  clock: {
    enabled: true, stepSec: 1 / 120, maxCatchUpSec: 0.1,
    hitstopSec: 0.045, hookHitstopSec: 0.085,
    knockoutSpeedRatio: 0.25, winSlowSec: 1.8, lossSlowSec: 1.4,
  },
  stamina: { maxStamina: 100, regenStaminaPerSec: 24, guardingStaminaPerSec: 8 },
  effects: {
    shakeRatio: 1, flashRatio: 1, flashSec: 0.25, flashIntervalSec: 0.35,
    shakeDecayPerSec: 1.6, shakeXM: 0.12, shakeYM: 0.1, shakeRollRad: 0.03,
    lightShakeRatio: 0.15, hookShakeRatio: 0.35, knockoutShakeRatio: 0.8,
    hurtShakeRatio: 0.25, hurtShakePerHp: 0.025, reducedTravelRatio: 0.25,
  },
  doubleTapSec: 0.35,
};
