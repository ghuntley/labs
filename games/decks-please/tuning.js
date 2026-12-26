// Desk feel only. No deal, scoring or checkpoint rules live here.
export const tuning = {
  arrows: { enabled: true, repeatDelaySec: .17, repeatIntervalSec: .09 },
  tapGuard: { enabled: true, repeatWindowSec: .24, radiusPx: 24 },
  evidencePins: { enabled: true },
  swipe: { enabled: true, slopPx: 10, travelPx: 52, flickPx: 26, flickSec: .22, horizontalRatio: 1.5 },
  quickVerdict: {
    enabled: true,
    quick: { strikeSec: .14, recoilPx: 3, printDelaySec: .05, printSec: .18 },
    original: { strikeSec: .34, recoilPx: 5, printDelaySec: .16, printSec: .65 },
    contactRatio: .34, stampReturnSec: .045, printerTickSec: .039,
  },
  refusal: { durationSec: .08, gainRatio: .17, startHz: 225, endHz: 82 },
  pageTurnSec: .12,
  pageTravelPx: 7,
  ledgerRevealSec: .18,
  founderTalkSec: .48,
  doubleTapZoomSec: .32,
};

export function verdictTiming(v = tuning.quickVerdict) {
  const timing = v.enabled ? v.quick : v.original;
  // Contact is the compressed pose in @keyframes strike, not the end of the recoil.
  return { ...timing, contactSec: timing.strikeSec * v.contactRatio };
}
