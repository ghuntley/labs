// Feel and comfort tuning for the renderer. Every timing is in seconds.
export const TUNE = {
  // Quality governor: lowers resolution first, then drops a tier.
  governor: true,
  govTargetMs: 1000 / 50,      // frame time the governor tries to hold
  govSlowMs: 1000 / 38,        // sustained frames slower than this reduce quality
  govFastMs: 1000 / 57,        // sustained frames faster than this restore resolution
  govWindowSec: 1.5,           // averaging window
  govSettleSec: 3,             // ignore frames this long after a load or tier change
  govStepDown: 0.1, govStepUp: 0.05,
  govMinScale: 0.6,
  govDropSec: 6,               // time pinned at minimum scale before dropping a tier
  govCapMs: 1000 / 30,         // cadence of battery savers that cap the frame rate
  govRegretSec: 8,             // slowing again this soon after recovering doubles the next wait

  // Exposure adaptation.
  autoExposure: true,
  adaptUpPerSec: 2.2,          // rate when the scene gets brighter
  adaptDownPerSec: 1.2,        // rate when the scene gets darker
  meterTrimLow: 0.1,           // share of the darkest and brightest parts the meter ignores
  meterTrimHigh: 0.97,
  meterBias: -0.15,            // stops added to the trimmed mean, so `key` keeps its meaning
  highlightCeiling: 3.5,       // exposed level the brightest 5% of the frame should stay under
  highlightPull: 1,            // most stops that protection may take away
  exposureReadSec: 0.15,       // how often the metered exposure is read back for R.exposure

  // Lower key (lookfit.js). Frames whose body sits above the look's level are brought down.
  lowKeyCine: 0.55,            // stops play sits above cutscenes
  lowKeySlope: 0.85, lowKeySlopePlay: 0.6, // share of the excess taken away
  lowKeyMax: 1.5, lowKeyMaxPlay: 0.7,      // most stops taken away
  lowKeyLift: 0.25,            // most stops given to a frame far below the level
  lowKeyFollow: 0.4,           // how far a set's own key moves the level
  lowKeyFixed: 0.6,            // share of that correction where exposure was fixed by hand
  lowKeyPerSec: 1.6, lowKeySettleSec: 0.25, // how fast it follows, and how long after a cut it lands at once
  lowKeyToe: 0.5,              // share of the reduction the deepest shadows are spared
  lowKeyHold: 0.3,             // and the lit parts of the frame, which widens the ratio of lit to unlit
  lowKeyShape: 0.2,            // stops of that shaping every cutscene gets, reduced or not
  lowKeyFace: 0.6,             // share of it faces follow
  lowKeyClose: 0.45,           // stops of excess forgiven in a close-up, where the lit face is the body of the frame
  fitSkin: 0.6,                // share of the grade's skin protection kept
  // Less of the flat light that veils a frame.
  fitOwnGrade: 0.5,            // share of the fitted colour where an author graded by hand
  // Each is thinned by a factor, down to a floor at most, so authors who cut it themselves are not cut twice.
  veilInside: 0.55, veilOutside: 0.8, veilInsideFloor: 0.16, veilOutsideFloor: 0.1, // flat ambient fill
  veilBounce: 0.8,             // bounce light indoors
  veilHaze: 0.5, veilHazeFloor: 0.05, // ambient in volumetric haze
  veilFog: 0.6,                // glow of indoor fog
  veilCharFill: 0.75, veilCharFloor: 0.3, // camera-side fill on characters
  veilBloom: 0.8,              // broad glow around mid tones

  // Adaptive levels: remove stray light that lifts the blacks and restore missing range.
  veilRemoval: 0.65,           // share of the measured veil taken out
  veilMax: 0.3,                // never more than this share of the mean
  veilFloor: 0.18,             // level the darkest part may sit at untouched, relative to the key
  rangeStops: 4.8,             // wanted spread between the 5th and 95th percentile
  rangeGainMax: 1.2,
  levelsPerSec: 1.2,

  // Comfort. settings.flash and settings.motion scale these down to zero.
  maxFlashesPerSec: 3,
  flashGain: 1.6,
  flashLightComfort: 0.35,     // share of flashLight energy kept when settings.flash is 0
  strobeMaxHz: 3,
  motionBlurShutter: 0.5,      // fraction of the frame interval
  motionBlurMaxPx: 28,         // at 1080p
  damagePulseHz: 1.4,
  glitchHz: 14,

  // Depth of field. aperture 1 maps to this f-number-like strength.
  dofStrength: 1.0,
  dofBoost: 1.6,               // exaggeration over a physical 35 mm lens
  dofMaxPx: 14,                // at 1080p
  dofFocusPerSec: 10,
  // Focus held on the eyes (focus.js).
  focusOnEyes: true,
  focusReachM: 0.22, focusReachK: 0.06, // a focus this near a face was meant for it
  focusSpanM: 2.2,             // height in metres the frame may cover at that face
  focusFrontM: 0.06, focusBackM: 0.12, // kept sharp in front of and behind the eyes
  focusGroupM: 0.5, focusFollowPerSec: 8,
  dofBokehMaxPx: 18,           // widest blur of the finer lens on high and up, at 1080p
  dofBokehGain: 1.0,           // how much bright points stand out in it
  // Faint softening of the far background behind the gameplay camera.
  playDofPx: 3,                // radius at 1080p
  playDofStartM: 14, playDofRampM: 40,          // metres beyond the player kept sharp, then the ramp
  playDofStartInsideM: 7, playDofRampInsideM: 14,
  playDofPerSec: 4,

  fxaa: true,

  // Temporal antialiasing (taa.js).
  taa: true,
  taaFrames: 12,               // frames gathered while the picture is still
  taaFramesMoving: 5,          // and under fast motion
  taaClip: 1.25,               // width of the accepted colour range, in deviations
  taaReactive: 1.0,            // how readily transparent effects shed their history
  taaSharpen: 0.6,             // 0..1 contrast-adaptive sharpening after the resolve
  taaLodBias: -0.3,            // textures are sampled a little finer to make up for it
  taaSettle: 6,                // frames gathered for a still
  taaJumpM: 6, taaJumpCos: 0.8, // a camera that moves further in one frame has cut
  taaMinScale: 0.5,            // lowest internal resolution upscaling starts from
  velocityDraws: 400, velocityInstances: 4096, velocityJumpM: 2.5,
  objBlurTaps: 1.75,           // samples of per-object motion blur relative to the tier's count

  // Bloom. Beside the glow of true highlights, a faint broad one starts nearer the frame's mean.
  bloomGain: 2.4,
  bloomSoftAt: 2,              // where the broad glow starts, in multiples of the mean
  bloomSoft: 0.11,             // its strength at bloom 0.08

  // Atmosphere. Authored fog above the knee is compressed; its colour is held near the scene's level.
  fogKneeInside: 0.01, fogKneeOutside: 0.004,
  fogExcess: 0.5,              // share of the density above the knee that is kept
  fogStartInside: 3, fogStartOutside: 8,    // metres kept clear in front of the camera
  fogMaxInside: 0.85, fogMaxOutside: 0.95,
  fogLiftInside: 1.4, fogLiftKnee: 0.008,   // thin indoor fog is lifted so depth reads across a room
  fogGlowInside: 1.15,         // level of a look's own indoor fog, relative to the key
  fogGlowMax: 0.6,             // opacity thin indoor fog stops at, so views out of windows survive
  fogLevelOutside: 4,          // brightest fog, relative to the look's key
  fogLevelInside: 1,
  volGain: 0.7,                // overall strength of the global volumetric pass
  volLampGain: 4, volLiftKnee: 0.007, volDense: 0.02, // thin volumetric haze answers lamps more strongly, dense haze as before
  vastInsideM: 80,             // interiors whose haze reaches further than this are caverns and get no lift
  volCeiling: 0.6,             // exposed brightness it rolls off toward
  volExtinction: 0.5,          // share of extinction applied, so haze adds light more than it greys
  shaftGain: 0.8,
  shaftCompensation: 0.5,      // how far authored shafts ignore auto exposure

  // Lights.
  lightFadeSec: 0.25,          // fade when a light enters or leaves the active set
  flashDecayPow: 2,
  // Severe light trimming on low and medium (lightshare.js). Shares are of a light's own range.
  trimMild: 0.6,               // the median light keeps at least this: the plain trim stands
  trimSevere: 0.42,            // keeps this or less: floors are separated and the cut is shared
  trimLayerM: 2.5,             // thinnest layer of the grid
  trimLayerSpanM: 4,           // lights spread over less height than this stay in one layer
  trimBias: 0.3,               // how much longer stronger lights hold their range (0 = all alike)
  trimCharsHold: 2,            // lights for characters only give up range this many times slower
  trimReach: 1.4,              // a spot resists ending nearer than this multiple of its target's distance
  trimReachHold: 1.6,
  trimKeepPlain: 0.9,          // below this share of what the plain trim gave, a light resists too
  trimKeepHold: 2.5,
  trimEaseSec: 0.4,            // time over which ranges grow back after a change
  specularLimit: 16,           // exposed brightness at which highlights from lamps roll off
  charSpecularLimit: 0.7,      // ceiling for lamp highlights on characters (exposed)
  charLightLimit: 1.6,         // ceiling for lamp light on characters (exposed irradiance / pi)
  ownEnvLevel: 4,              // brightest a material's own studio envMap may average, relative to local light
  charLightRadius: 0.4,        // metres; lamps nearer than this stop getting stronger on characters

  // Atmosphere faked by set authors with sprites and cards.
  cardCompensation: 0.5,       // how far additive cards ignore exposure above 1
  beamCardGain: 0.8,
  cardCeiling: 0.4,            // exposed brightness beams ease toward
  hazeCardLight: 1.5,          // brightest haze, relative to the set's mean radiance
  hazeCardOpacity: 0.75,

  // Character fill.
  charFill: true,
  charFillScale: 1,
  rimGain: 2.4,                // strength of the rim light on characters
  rimDaylight: 0.6,            // share of it kept in full daylight
  rimPower: 2.8,               // higher keeps it closer to the silhouette

  // Characters in shadow maps and reflections on low and medium (figures.js).
  // Distances are metres as seen through a 50 degree lens.
  figCloseM: 3,                // nearer than this a face casts its shadow at full detail
  figMidM: 7, figMidExtraM: 4.5, // beyond this the coarsest body casts (leads, extras)
  figFineTexelM: 0.03,         // shadow texels larger than this cannot show a full-detail face
  figCoarseTexelM: 0.05,       // nor anything finer than the coarsest body
  figPropShadowM: 0.15,        // radius under which held props cast nothing from afar
  figCrowd: 6, figCrowdLow: 4, // more casters than this and distant extras are limited
  figKeepNearM: 7, figKeepNearLowM: 5,       // extras nearer than this always cast
  figFarCasters: 3, figFarCastersLow: 1,     // how many of the others may
  figFarM: 25, figFarLowM: 14,
  figFloorNearM: 5,            // leads nearer than this keep a medium body in floor reflections
  figMirrorNearM: 6,           // in clear mirrors, faces nearer than this keep eyes and glasses
  figPropFloorM: 0.3, figPropMirrorM: 0.12,  // radius under which held props are not reflected

  // Photographed environments (hdri.js).
  hdriMatch: 0.85,             // how far a panorama takes on the look's colours
  hdriTunedContrast: 0.7,      // contrast of the photograph under a sky whose colours a set chose
  hdriGradient: 0.7,           // how far its vertical gradient follows the look's sky
  hdriShape: 0.8,              // direction it lends the ambient fill
  hdriRoomLean: 0.25,          // most a room panorama may lean to one side
  hdriLend: 0.6,               // and the bounce light indoors
  hdriSkyBounce: 0.6,          // sky light bounced off surfaces where only one gather runs
  hdriMixInside: 0.25,         // share blended into captured reflections indoors
  hdriMixOutside: 0.3,         // outdoors, where the panorama is not the visible sky
  hdriMixChosen: 0.5,          // the same when a set names its panorama
  hdriCity: 0.8,               // city panorama around the horizon in reflections
  hdriCityGen: 0.6,
  hdriStudio: 0.5,             // studio reflections in a white void

  // Contact shadows and grounding (contact.js).
  contactStrength: 1,
  contactLengthM: 0.4,         // ray length where a shadow map already covers the light
  contactLengthOpenM: 0.6,     // and where none does
  contactOpen: 0.7,            // strength under lamps without a shadow map
  contactReachM: 30,           // distance from the camera they fade out by
  contactMax: 0.55,            // most light a contact shadow takes away
  contactMaxRadiusM: 1.2,      // broader lamps are fills and cast none
  contactFadeSec: 0.4,
  groundStrength: 1,
  groundMax: 0.6,
  groundInShadow: 0.35,        // share kept where a shadow map grounds the body already
  groundProps: 0.8,

  // Characters in close-up (closeup.js). Distances are the height in metres the frame covers at the head.
  closeupNearM: 2.2, closeupFarM: 3.6,
  sssStrength: 1,
  sssProfile: [2.2, 0.8, 0.4], // spread of red, green and blue under skin in mm (mean radius is 2.5 times this)
  sssShare: [0.9, 0.6, 0.4],  // share of each channel that spreads; the rest keeps fine relief crisp
  sssDetail: 0.7,              // share of the finest relief (pores, creases) laid back over it
  sssKeepWrap: 0.6, sssKeepWrapOpen: 0.9, // share of the skin shader's own wrapped diffuse kept while light spreads on screen, in lit shots and outside them
  fineNearM: 1.4, fineFarM: 2.6,
  fineLengthM: 0.045, fineThickM: 0.03, fineShadow: 1.0,  // short shadows traced across the face
  fineAoM: 0.035, fineAo: 1.5, fineAoDirect: 0.45,
  sssShadow: 0.7,              // crisper face shadows where spreading on screen softens them
  sssThrough: 2.5,              // light passing through ears, nostrils and fingers, measured in the face shadow map
  sunFaceM: 3,                 // nearest head the sun's fine shadow follows outside lit shots
  strandMinPx: 1,              // thinnest a strand is drawn
  taaHairFrames: 1.6, taaHairClip: 1.8, // longer history and a wider accepted range on hair

  // Shot lighting (shotlight.js).
  shotAuto: true,              // light staged shots nobody described
  shotKey: 1.25,               // exposed irradiance / pi of a key of level 1 in a look keyed at 0.1
  shotFollow: 0.4,             // how closely that follows the look's key
  shotRound: 0.5,              // extra key when it sits behind the subject
  shotFillFloor: 0.05, shotFill: 0.45, // calibration of `fill`: whole up to the floor, this share of what lies above it
  shotRefl: 0.3,               // reflections kept on a subject, before `keep` is added
  shotSculpt: 0.8,             // how firmly the key turns from light into shade
  shotHoldM: 0.2, shotTail: 0.3,   // the key holds this far from the face and eases to this share below the chest
  shotRim: 0.55,               // strength of a rim of level 1, relative to the key
  shotRimPower: 4,
  shotExpose: 0.85,            // how far the rig compensates for live exposure
  shotKeepFill: 0.6,           // share of that counted as fill
  shotKeepMax: 0.06,           // most of the set's lamp light left on a subject, relative to the key
  shotEven: 0.4,               // share of the gap between dark and fair skin made up with light
  shotEvenOwn: 0.15,           // the same where the skin shader already does most of it
  shotEvenSkin: 0.25,          // and further, on skin alone
  shotSoftM: 0.004,            // penumbra of the face shadow in metres
  shotFadeSec: 0.25, shotSettleSec: 0.4,
  // Taking over from the per-act rigs (handover.js).
  shotTakeOver: true,
  handoverFollow: 0.6,         // how far their differences in level carry over
  handoverSide: 1.3,           // how much their choice of side weighs
  handoverPlay: 0.5,           // share kept in gameplay where they lit it
  handoverHold: 0.85, handoverAbsolute: 1.2, handoverRim: 0.9, // how far levels set by hand in exposed units are kept, and their scale
  handoverFinaleGain: 1.15,    // that rig's key skipped the limits on skin
  handoverRoom: 0.4,           // share of the room's colour in a key that used to add to the room's light
  handoverAwakening: [0.6, 1.2], handoverBetrayal: [1.1, 1.2], handoverFinale: [1.0, 0.8], // their usual key and rim
  shotUnshape: 0.9,            // share of the characters' own baked shaping given up under a shadowed key
  shotUnshapeOpen: 0.2,        // and under one without a shadow map
  shotSkinColor: 0.3,          // how far skin in a lit shot takes the colour of its light
  shotSkinExposure: 0.85,      // and its level
  skinColor: 0.45,             // the same for skin everywhere
  skinExposure: 0,

  // Lightning in storm skies.
  lightningMinGapSec: 5, lightningMaxGapSec: 13, lightningSec: 0.9,
};
