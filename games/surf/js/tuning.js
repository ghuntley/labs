// Flip one enabled flag at a time to compare. Distances across the track are
// in lanes; touch and mouse distances are CSS pixels, not device pixels.
export const tuning = {
  swipe: {
    enabled: true,
    triggerPx: 18,
    releaseOnlyPx: 30,
  },
  handoff: {
    enabled: true,
    guardSec: 0.18,
    takeoverPx: 12,
    boundaryPx: 6,
  },
  carve: {
    enabled: true,
    travelSecPerLane: 0.096,
    linearLanesPerSec: 9,
  },
  // Centre-to-centre reach, identical on every ride including the demo board.
  // Board + pulse silhouettes span ~0.42 lanes; the glow catches at 1.5×.
  contact: {
    enabled: true,
    pulseRadiusLanes: 0.62,
    shardRadiusLanes: 0.37,
    sharedRadiusLanes: 0.55,
  },
  motion: {
    enabled: true,
    chasePerSec: 10,
    portraitAspectRatio: 0.8,
    portraitFovDeg: 88,
    landscapeFovDeg: 70,
    lensPerSec: 6.3,
    lensDeg: 8,
    skyPerSec: 5,
    kickUnits: 0.2,
    kickHz: 9,
    kickSec: 0.22,
    flashSec: 0.18,
    flashOpacityRatio: 0.32,
    pulseBurstCount: 22,
    pulseBurstUnitsPerSec: 9,
    shardBurstCount: 40,
    shardBurstUnitsPerSec: 14,
    particleDragPerSec: 2.45,
    particleLifeSec: 0.625,
    boardLeanRadPerLane: 0.18,
    boardBobUnits: 0.06,
    boardBobRadPerSec: 6,
    thrustHz: 8,
    thrustDepthRatio: 0.075,
  },
};
