// Feel values for every set piece.
export const P = {
  // help
  easyScale: 1.5,            // windows widen by this with the assist setting
  assistScale: 0.3,          // and by this much more at full help from friends
  mercyPerMiss: 0.12,        // each miss widens the next window
  mercyMax: 0.5,
  quickSec: 0.25,
  tapSec: 0.18,              // a press shorter than this latches a hold-and-release control

  // timing
  timingSweepSec: 1.3,
  timingPerfect: 0.35,       // share of the zone that counts as perfect
  timingGraceSec: 0.08,
  timingMaxMisses: 3,

  // balance
  balancePush: 2.6,
  balanceDrift: 1.5,
  balanceZone: 0.4,
  balanceDrain: 0.5,

  // effort
  effortPerTap: 0.11,
  effortDecay: 0.16,
  effortHoldRate: 0.42,

  // search
  searchPulseM: 30,
  searchPulseSec: 5,
  searchCooldownSec: 2,
  inspectCursorSpeed: 0.9,
  inspectRadius: 0.13,
  inspectSnap: 0.2,

  // bluff
  bluffHeatScale: 0.5,
  bluffCoolPerSec: 0.01,

  // driving
  driveTopMps: 34,
  driveAccel: 9,
  driveBrake: 20,
  driveCoast: 3,
  driveReverseMps: 7,
  driveSteerRate: 5.5,
  driveTurn: 1.9,            // rad/s at moderate speed
  driveGrip: 7,
  driveDriftGrip: 2.2,
  driveLaneAssist: 1.6,
  driveBumpLoss: 0.45,
  driveBumpGraceSec: 1.0,
  driveNearMissM: 1.6,
  driveNearMissPts: 40,
  driveTrafficGapM: 46,
  driveTrafficMps: 15,
  driveSpawnAheadM: 190,
  driveCamDistM: 9.4,       // chase camera on a road
  driveCamHeightM: 2.1,
  driveCamAheadM: 12,
  driveCamLookM: 1.05,
  driveFovDeg: 34,
  driveFovGain: 5,
  driveCamFreeDistM: 7.6,   // and off the road
  driveCamFreeHeightM: 2.1,
  driveFreeFovDeg: 46,
  driveCamLag: 5,
  driveCamFollow: 0.35,     // share of the car's turn the camera takes on a road
  driveCamSlide: 5,         // how quickly it slides after a lane change
  driveCamPullM: 0.8,       // extra distance at top speed
  driveCamStretchM: 0.7,    // and under hard acceleration
  driveCamSideM: 1.7,
  driveCamDriftM: 0.35,
  driveCamBuzzM: 0.012,
  driveCamBlur: 0.12,
  driveSmokeEverySec: 0.3,
  driveSirenRangeM: 70,
  driveBumpsAllowed: 6,
  driveDefaultM: 700,
  driveChaseGapM: 30,
  driveHunterPace: 0.8,     // share of top speed a pursuer holds when close
  driveHunterHeadStartSec: 4,
  driveHunterStrikes: 3,

  // push
  pushBeatSec: 0.9,
  pushWindowSec: 0.22,
  pushMps: 2.2,
  pushDriftRate: 0.5,

  // dodge
  dodgeWindupSec: 0.85,
  dodgeMinWindupSec: 0.55,
  dodgeActiveSec: 0.45,
  dodgePerfectSec: 0.22,
  dodgeRestSec: 0.7,
  dodgeMercySec: 0.8,
  hitStopSec: 0.09,

  // scuffle
  scuffleFoeHp: 3,
  scuffleHp: 5,
  scuffleReachM: 1.9,
  scuffleMagnetM: 1.4,
  scuffleCooldownSec: 0.38,
  scuffleKnockM: 1.3,
  scuffleTokens: 1,
  scuffleWindupSec: 0.8,

  // sneak
  sneakRangeM: 7,
  sneakFov: 1.1,
  sneakNoticeSec: 1.3,
  sneakForgetSec: 2.5,

  // toss
  tossChargeSec: 1.1,
  tossFlightSec: 0.8,
  tossZone: 0.22,

  // catch
  catchFallSec: 1.7,
  catchGapSec: 1.1,
  catchReach: 0.16,
  catchSpeed: 1.5,

  // haul
  haulMps: 1.3,
  haulSafe: 0.7,
  haulNoiseRise: 0.55,
  haulNoiseFall: 0.3,

  // rhythm
  rhythmLeadSec: 1.6,
  rhythmGoodSec: 0.2,
  rhythmPerfectSec: 0.08,

  // tables
  crapsRolls: 6,
  bjMaxHands: 14,
  bjHeatPerWin: 0.12,
  bjCountHint: true,
  bjFreeBet: 0.16,           // steady bet in free play, as a share of the bankroll
  bjFreeEdge: [0.05, 0.25, 0.6], // chance of a kind deal in free play: cold, even, hot
  bjFreeHeat: 0.5,
};

export const FEEL = { mercy: true, hitStop: true, laneAssist: true, speedFov: true, magnet: true, firstMiss: true, nearMiss: true };
