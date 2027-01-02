// Per-look grade corrections fitted to measured reference frames by tests/the-hangover/render/fit_grade.py.
// ev in stops; r, b in stops of gain against green; sat multiplies; slope is contrast in scene light; toe adds to the look's.
// `day` and `room` lend part of their correction to looks without one.
export const GRADE_FIT = {
  casino: { ev: 0.04, r: -0.11, b: -0.18, sat: 0.95, slope: 1.00, toe: 0.01 },
  chapel_day: { ev: -0.38, r: 0.03, b: -0.18, sat: 1.08, slope: 1.15, toe: 0.03 },
  clinical: { ev: 0.09, r: -0.14, b: 0.06, sat: 1.13, slope: 1.04, toe: 0.00 },
  day: { ev: 0.04, r: -0.13, b: -0.03, sat: 1.24, slope: 1.30, toe: 0.08 },
  desert_dawn: { ev: 0.17, r: -0.13, b: 0.00, sat: 1.03, slope: 1.12, toe: 0.00 },
  desert_day: { ev: 0.04, r: -0.11, b: -0.03, sat: 1.24, slope: 1.10, toe: -0.04 },
  golden: { ev: 0.50, r: 0.13, b: 0.05, sat: 0.95, slope: 1.15, toe: 0.07 },
  home_day: { ev: -0.21, r: -0.10, b: 0.06, sat: 1.11, slope: 1.18, toe: 0.03 },
  la_interior: { ev: 0.17, r: -0.15, b: 0.10, sat: 1.25, slope: 1.05, toe: 0.03 },
  lobby: { ev: -0.10, r: -0.18, b: -0.02, sat: 0.92, slope: 1.10, toe: 0.00 },
  office: { ev: -0.30, r: -0.26, b: 0.10, sat: 1.16, slope: 1.04, toe: 0.05 },
  room: { ev: -0.26, r: -0.11, b: -0.03, sat: 1.03, slope: 1.18, toe: 0.05 },
  vegas_day: { ev: 0.04, r: -0.10, b: -0.03, sat: 1.25, slope: 1.30, toe: 0.11 },
  vegas_dusk: { ev: -0.20, r: -0.12, b: 0.06, sat: 1.15, slope: 1.12, toe: 0.01 },
  vegas_night: { ev: 0.00, r: -0.21, b: -0.19, sat: 1.05, slope: 1.13, toe: 0.03 },
  villa_night: { ev: 0.20, r: -0.15, b: 0.06, sat: 1.15, slope: 1.15, toe: 0.02 },
  villa_wreck: { ev: -0.21, r: 0.06, b: -0.14, sat: 1.19, slope: 1.04, toe: 0.00 },
  wedding_night: { ev: -0.26, r: -0.15, b: 0.09, sat: 1.02, slope: 1.02, toe: 0.00 },
};
