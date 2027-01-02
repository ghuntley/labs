// Tuning for bodies and what they hold. Units are in the names.
export const K = {
  hitFlash: 0.16, fxFlash: 0.25,   // brightness of a hit and of fx.flash
  squashK: 0.45,                   // share of height lost at squash 1
  lodM: 16, lodCrowdM: 7,          // distance at which the coarser mesh takes over
  drapeSagM: 0.22,                 // how far a carried skirt hangs
  furM: 9,                         // fur shells are drawn within this distance
  glowRing: 0.12, glowBody: 0.4,   // share of st.glow shown on the body, with and without a ring
  showCaneK: 1.5,                  // a tiny dancer's cane is drawn larger to read on stage
  bladeM: 1.0, bladeGrowPerS: 7, bladeLight: 4, bladeRangeM: 5,
};
