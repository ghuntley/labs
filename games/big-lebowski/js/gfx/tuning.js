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
  velocityDraws: 400, velocityInstances: 4096,
  velocityJumpM: 4,           // an object that moves further in one frame has jumped
  velocityInstJumpM: 0.6,     // the same for one instance of many
  velocitySpinDeg: 8,         // a round body turning further in one frame is followed by its travel alone

  // Motion blur. v.comfort.motion scales it down to zero.
  blurShutter: 0.3,           // share of the frame interval the shutter stays open
  blurCamera: 0.35,           // share of the camera's own motion that blurs
  blurMaxPx: 16,              // longest streak at 1080p
  blurMinPx: 0.75,
};
