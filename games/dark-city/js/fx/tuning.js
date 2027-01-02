// Every number that shapes how effects feel. Units are in the names.
// Change these at run time through fx.tuning; `on` switches whole layers off.

export const TUNING = {
  on: {
    distortion: true,   // liquid bending of the picture behind tuning effects
    shimmer: true,      // the faint light carried by tuning
    grit: true,         // grit lifting off surfaces
    lights: true,       // dynamic lights thrown by fire, flashes and beams
    decals: true,       // marks left by impacts and blasts
    softParticles: true,
    refraction: true,   // see-through water
    reflections: true,  // screen-space reflections on water
    piling: true,       // debris resting on debris
    arcs: true,
    setPieces: true,    // effects staged for particular scenes: the breach, the tank, falling towers
    impulse: true,      // camera impulse suggested to the game in fx.impulse
  },

  // overall
  glowGain: 1,            // multiplier on everything emissive
  litGain: 1,             // multiplier on smoke, dust and spray
  maxStepS: 0.1,          // longest step simulated in one update
  cullDistanceM: 140,     // emitters beyond this sleep

  // comfort
  flashesPerS: 3,         // ceiling on bright flashes
  flashFloor: 0.12,       // what remains of a flash when R.settings.flash is 0
  motionFloor: 0.35,      // what remains of distortion when R.settings.motion is 0

  // camera impulse offered to the game (fx never moves the camera itself)
  traumaDecayPerS: 1.6,
  traumaRangeM: 30,

  // tuning
  rippleS: 1.4, rippleRadiusM: 1.8, rippleBend: 0.07,
  pulseS: 0.75, pulseRadiusM: 2.6, pulseBend: 0.07,
  shockwaveS: 1.1, shockwaveRadiusM: 7, shockwaveBend: 0.06, shockwavePushMs: 9, shockwaveTrauma: 0.55,
  spiralS: 2.2, spiralRadiusM: 1.1,
  tuneHitS: 0.6, tuneHitTrauma: 0.3,
  shieldHitS: 0.8,
  travelMs: 22,           // speed of an effect sent from pos to `to`
  gritRiseM: 0.9, gritHangS: 1.6,

  // beams
  beamInS: 0.12, beamOutS: 0.3,
  beamRadiusM: 0.3, clashRadiusM: 0.42,
  beamRings: 0.32,        // strength of the knots of pressure that carry a beam seen from behind; 0 removes them
  beamBend: 1,            // multiplier on how far a current of will bends the picture
  beamGlow: 0.6, alienGlow: 0.9, clashGlow: 1.2,   // light carried in the current itself
  clashSpread: 3.6,       // reach of the front between two wills, in beam radii
  clashDebris: 16,        // loose pieces held in the air about a clash
  crackOpenS: 2.5, crackLingerS: 20,
  clashFollowPerS: 9, clashTremble: 0.012,
  // A clash fought up close, above all against a wall, is held back so that it does not flood the frame.
  clashNearM: 3, clashFullM: 12,   // beam lengths over which full strength returns
  clashNearK: 0.7,                 // strength left at the shortest range in the open
  clashWallK: 0.5,                 // and against masonry
  clashWallLampK: 0.5,             // share of its light kept when it plays on a wall at any range
  clashWallOffM: 1.2,              // how far off the wall that light is held
  arcsPerS: 14, arcLifeS: 0.09,

  // auras
  auraInS: 0.35, auraOutS: 0.4, auraBreatheS: 3.2, auraMinPx: 46,
  auraLargeM: 5,          // beyond this radius a held aura gathers about the point of contact

  // marks of play
  goalOffM: 0.6,          // how far off the masonry the intended roofline is drawn
  goalGain: 1, goalWidthPx: 8,
  rockTrailPerS: 40, rockRim: 0.7,
  boltSizeM: 0.55,

  // impact
  sparkLifeS: 0.55, sparkSpeedMs: 7,
  impactS: 0.35, impactTrauma: 0.12,
  muzzleS: 0.06, muzzleSizeM: 0.42,
  blastS: 1.6, blastRadiusM: 2.5, blastTrauma: 0.7,
  flashS: 0.5, memoryFlashS: 1.8, imprintS: 1.6,

  // alien
  glimpseS: 1.1, alienDeathS: 3.2, alienSizeM: 0.42,

  // physics
  gravityMs2: 9.81,
  physicsHz: 60, physicsMaxSteps: 4,
  sleepSpeedMs: 0.12, sleepSpinRadS: 0.5, sleepAfterS: 0.5,
  debrisRestS: 14,        // how long settled pieces stay before sinking away
  debrisFadeS: 1.5,
  debrisSpeedMs: 4,
  debrisTrailPerS: 14,    // dust left behind heavy falling pieces
  shatterSpeedMs: 5,
  facadeFromM: 1.5,       // stone debris this large and up is torn sections of facade
  breakSpeedMs: 7, breakChance: 0.45,   // masonry landing this hard may break again
  dustLingerS: 7,         // how long fine dust hangs after something breaks
  markLingerS: 40,        // how long settled dust and scorch stay on the ground
  collapsePieces: 26,     // sections shed by a falling tower
  glassDustS: 1.8,

  // water
  rippleLifeS: 3.2,
  waterFollowPerS: 3,

  // weather
  weatherFadeS: 2.5, rainSpeedMs: 11, windX: 0.6, windZ: 0.25,
};

// Response of each kind of debris.
export const MATTER = {
  brick: { bounce: 0.22, friction: 0.7, density: 1800, drag: 0.05, spin: 1, mat: 'brick', dust: [0.42, 0.3, 0.24], size: 0.2 },
  stone: { bounce: 0.25, friction: 0.65, density: 2400, drag: 0.04, spin: 0.8, mat: 'concrete', dust: [0.46, 0.44, 0.4], size: 0.22 },
  wood: { bounce: 0.32, friction: 0.55, density: 600, drag: 0.25, spin: 1.3, mat: 'wood', dust: [0.42, 0.34, 0.25], size: 0.4 },
  glass: { bounce: 0.28, friction: 0.35, density: 2500, drag: 0.3, spin: 1.6, mat: 'glass', dust: [0.6, 0.68, 0.7], size: 0.08 },
  metal: { bounce: 0.35, friction: 0.45, density: 5000, drag: 0.05, spin: 1, mat: 'iron', dust: [0.3, 0.3, 0.3], size: 0.18 },
};

// Linear colours.
export const PALETTE = {
  tune: [0.86, 0.9, 0.92],     // John's will: nearly colourless, like light through moving water
  will: [0.62, 0.9, 1.0],      // the same, driven to its limit against another
  alien: [0.22, 0.56, 1.0],    // the Strangers': cold blue
  clash: [0.4, 0.82, 1.0],     // where two wills meet in the last duel
  shield: [0.72, 0.84, 1.0],
  arc: [0.55, 0.78, 1.0],
  glimpse: [0.25, 0.5, 1.0],
  memory: [1.0, 0.72, 0.4],
  imprint: [0.75, 0.95, 0.7],
  fire: [1.0, 0.45, 0.12],
  spark: [1.0, 0.62, 0.25],
};
