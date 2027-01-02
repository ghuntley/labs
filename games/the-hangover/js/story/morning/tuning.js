// Feel values for the friday and morning acts. Shared set pieces keep theirs in js/play/tuning.js.
export const FEEL = {
  // staging
  establishSec: 3.2,
  beatSec: 0.6,
  reactHoldSec: 0.9,
  fadeSec: 0.5,
  gatherRadiusM: 1.5,
  gatherWalkM: 7,          // friends further than this are placed instead of walked

  // idle life
  idleMinSec: 5,
  idleMaxSec: 10,
  glanceRadiusM: 4,

  // choices under pressure
  choiceSec: 9,
  easyChoiceScale: 1.6,

  // timed pickups and rescues
  almondSec: 30,
  rescueGraceSec: 0,

  // following a sound
  cooEverySec: 2.6,
  cooNearM: 2.5,
  cooFarM: 14,
  cooRevealSec: 25,

  // keeping a straight face
  coolSec: 6,
  coolDrainPerSec: 0.16,
  coolGainPerPress: 0.09,
  coolHoldPerSec: 0.45,

  // dodging a truck
  swerveWindowSec: 1.6,
  swerveSlow: 0.35,

  // traffic crawl
  crawlM: 18,
  crawlMps: 3,

  // chases on foot
  chaseLeadM: 7,
  chaseWaitM: 11,
  docMps: 2.6,

  // impact
  shakeLight: 0.25,
  shakeHeavy: 0.6,
  hitStopSec: 0.08,

  // points
  pointsChoice: 80,
  pointsBonus: 150,

  on: { idle: true, glance: true, slowmo: true, gather: true },
};
