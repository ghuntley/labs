// Gentle per-look grade corrections fitted to measured reference frames by tests/the-hangover/render/fit_grade.py.
// ev in stops; r, b in stops of gain against green; sat multiplies; slope is contrast in scene light; toe adds to the look's.
export const GRADE_FIT = {
  casino: { ev: 0.02, r: 0.01, b: -0.03, sat: 1.01, slope: 1.00, toe: 0.00 },
  chapel_day: { ev: 0.00, r: 0.02, b: -0.05, sat: 1.04, slope: 1.00, toe: 0.00 },
  desert_dawn: { ev: -0.10, r: -0.03, b: 0.02, sat: 1.00, slope: 0.98, toe: -0.01 },
  desert_day: { ev: -0.10, r: -0.02, b: 0.01, sat: 1.00, slope: 0.98, toe: -0.00 },
  golden: { ev: 0.04, r: 0.00, b: 0.00, sat: 1.00, slope: 1.01, toe: 0.00 },
  home_day: { ev: 0.14, r: 0.00, b: 0.00, sat: 1.02, slope: 1.03, toe: 0.00 },
  la_day: { ev: -0.08, r: 0.00, b: 0.00, sat: 1.00, slope: 0.96, toe: 0.00 },
  la_interior: { ev: 0.02, r: 0.01, b: -0.02, sat: 1.06, slope: 1.00, toe: 0.00 },
  lobby: { ev: 0.00, r: 0.00, b: -0.01, sat: 1.00, slope: 1.00, toe: 0.00 },
  office: { ev: -0.08, r: -0.04, b: 0.02, sat: 1.00, slope: 0.99, toe: 0.00 },
  vegas_day: { ev: 0.00, r: 0.00, b: 0.00, sat: 1.00, slope: 1.01, toe: 0.00 },
  vegas_dusk: { ev: -0.06, r: -0.01, b: 0.00, sat: 1.02, slope: 1.00, toe: 0.00 },
  vegas_night: { ev: 0.00, r: 0.01, b: -0.01, sat: 1.00, slope: 1.00, toe: 0.00 },
  villa_day: { ev: 0.02, r: -0.00, b: 0.00, sat: 1.00, slope: 1.00, toe: 0.00 },
  villa_night: { ev: 0.00, r: -0.01, b: 0.00, sat: 1.03, slope: 1.00, toe: 0.00 },
  villa_wreck: { ev: 0.00, r: 0.00, b: 0.00, sat: 1.03, slope: 1.00, toe: 0.00 },
  wedding_night: { ev: 0.01, r: -0.04, b: 0.02, sat: 1.00, slope: 1.00, toe: 0.00 },
};
