// Tuning for bodies and what they hold. Units are in the names.
export const K = {
  hitFlash: 0.16, fxFlash: 0.25,   // brightness of a hit and of fx.flash
  squashK: 0.45,                   // share of height lost at squash 1
  lodM: 16, lodCrowdM: 7,          // distance at which the coarser mesh takes over
  drapeSagM: 0.22,                 // how far a carried skirt hangs
  furM: 9,                         // fur shells are drawn within this distance
  glowRing: 0.12, glowBody: 0.4,   // share of st.glow shown on the body, with and without a ring
  showCaneK: 1.5,                  // a tiny dancer's cane is drawn larger to read on stage
  // principal heads
  skinScatter: 1.0, skinBleed: 0.05, skinThrough: 1.0, skinSpecMax: 0.6, neckRough: 0.56,   // light under and through skin, ceiling on highlights
  eyeGlint: 1.2, mouthLight: 0.7, gazeSideRad: 0.38, gazeUpRad: 0.16, gazeDownRad: 0.22,
  headLodM: 9, headLodLowM: 3.5, lashM: 5, hairSoftM: 3,                    // distances for the coarser head, lashes and soft hair edges
  hairLow: 0.4, hairMid: 0.7, hairScatter: 1.0, hairShine: 1.0,               // share of locks drawn on low and medium; light through and off hair
  hairSpringHz: 2.6, hairDamp: 0.4, hairSwingK: 0.012, hairSwingMaxM: 0.03,
  bladeM: 1.0, bladeGrowPerS: 7, bladeLight: 4, bladeRangeM: 5,
};
