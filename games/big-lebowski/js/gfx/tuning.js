// Tuning for the renderer. Times in seconds, distances in metres, angles in degrees.
export const TUNE = {
  // Temporal antialiasing (taa.js).
  taaFrames: 14,              // frames gathered while the picture holds still
  taaFramesMoving: 6,         // and under fast motion
  taaFastPx: 24,              // motion per frame, in pixels, counted as fast
  taaClip: 1.25,              // width of the accepted colour range, in deviations
  taaClipMoving: 0.8,
  taaReactive: 1.0,           // how readily particles and other moving effects shed their history
  taaReactiveMild: 0.35,      // the same for glows and other soft transparencies
  taaSharpen: 0.55,           // 0..1 contrast-adaptive sharpening after the resolve
  taaSharpenUp: 0.25,         // added when the picture is enlarged
  taaLodBias: -0.3,           // textures are read a little finer to make up for the gathering
  taaSettleFrames: 8,         // frames gathered for a still
  taaJumpM: 4, taaJumpCos: 0.8, // a camera that moves further in one frame has cut
  taaMinScale: 0.5,           // lowest internal resolution that upscaling starts from
  taaHairSpread: 0.6,         // width of the dithered edge of cut-out hair
  taaCoverSpread: 1.5,        // width of the dithered edge of other cut-outs, in pixels
  taaStrand: 1,               // 0 turns off the steadier gathering of strands and dithered coverage
  taaStrandFrames: 24,        // frames gathered on strands while still
  taaStrandFramesMoving: 10,  // and under fast motion
  taaStrandClip: 2.5,         // width of the accepted colour range there
  taaStrandSmooth: 0.7,       // how far sparse strands are smoothed over their neighbours while history is young
  taaStrandCalmPx: [2, 7],    // motion per frame, in pixels at 1080p, over which that leeway fades
  taaStrandSharpen: 0.5,      // share of the sharpening left on strands
  taaGroomSteady: 1,          // steadiness given to the cast's dithered strand grooms
  taaHairSteady: 0,           // steadiness given to the cast's existing hair cards, which are mostly solid
  velocityDraws: 400, velocityInstances: 4096,
  velocityJumpM: 4,           // an object that moves further in one frame has jumped
  velocityInstJumpM: 0.6,     // the same for one instance of many
  velocitySpinDeg: 8,         // a round body turning further in one frame is followed by its travel alone

  // Light spreading under skin (scatter.js).
  scatterRadiusM: 0.007,      // reach of the spreading
  scatterMinPx: 1.5,          // below this many pixels of reach it is skipped
  scatterMaxPx: 24,           // most pixels of reach at 1080p
  scatterAuto: 0,             // strength given to the cast's skin when it has not asked; 0 waits to be asked

  // Motion blur. v.comfort.motion scales it down to zero.
  blurShutter: 0.3,           // share of the frame interval the shutter stays open
  blurCamera: 0.35,           // share of the camera's own motion that blurs
  blurMaxPx: 16,              // longest streak at 1080p
  blurMinPx: 0.75,

  // Shot lighting (shotlight.js). Levels are radiance off a white surface after exposure.
  lightLevel: 0.7,            // on the lit cheek at strength 1
  lightFollow: 0.45,          // how far that follows the brightness the face had without the rig
  lightDrift: 0.8,            // how far it follows changes the scene makes to its light within a shot
  lightFloor: 0.6, lightCeil: 1.35, // bounds on that following
  lightEven: 0.35,            // share of the gap between dark and fair skin made up
  lightRim: 0.7,              // strength of a rim of 1, relative to the key
  lightRimPower: 3.0,         // higher keeps the rim closer to the outline
  lightRound: 0.3,            // extra key when it sits round behind the subject
  lightLean: 1.5,             // pull of the place's own light on the choice of side
  lightShort: 0.8,            // pull toward the cheek turned from the lens
  lightMotivate: 0.7,         // how far the key swings toward its source
  lightSoftM: 0.006,          // penumbra of the face shadow
  lightBiasM: 0.004,          // depth bias of the face shadow
  lightSunShadowM: 2.0,       // in daylight, frames narrower than this get a fine shadow of the sun on the face
  lightSunReachM: 0.26,        // how far round the head that shadow reaches
  lightSunSoft: 0.5,          // softness of that shadow
  lightSunGain: 0.3, lightSunCut: 0.22, // sun added and sky taken off a face under that shadow
  lightShapeSun: 0.65, lightSunOwn: 0.6, // the cast's shaping and fill kept under that shadow
  lightWrap: 0.1,             // how far the key wraps round forms
  lightDistM: 1.6,            // distance of the key from the face
  lightShape: 0.35,           // share of the cast's own baked shaping kept under a shadowed key
  lightShapeOpen: 0.8,        // and under one without a shadow map
  lightBalance: 0.5,          // share of the cast's colour correction kept
  lightCheek: 0.75,           // share of the key the lit cheek returns
  lightHair: 0.7,             // key on hair relative to skin
  lightGroom: 1.0, lightGroomFill: 1.4, lightGroomRim: 0.6, // key, fill and rim on strand grooms
  lightCloth: 1.0,            // key on clothing relative to skin
  lightClothFollow: 0.5,      // share of the levelling of skin that clothing follows
  lightSunFill: 0.35,         // bounce added in full sun, relative to the sky's light
  lightDim: 0.3,              // light at a face indoors, after exposure, below which the place counts as dim
  lightGame: 0.8,             // share of the rig in close game cameras
  lightGameM: 2.2,            // game cameras wider than this are left alone
  lightSpare: 0.18,           // fill for people outdoors at night where the rig stands aside
  lightFadeSec: 0.3, lightEaseSec: 0.5, lightSettleSec: 0.3,
  lightSpill: 0.5,            // share of an older scene's camera fill left on the set
  lightOthers: 3,             // most people lit at once
  lightGroupM: 3.5,           // others this near the subject share the rig
};
