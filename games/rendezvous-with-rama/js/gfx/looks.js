// Lighting and grading for each state of Rama's interior.
export const LOOKS = {
  dark: { day: 0, col: [1, 1, 1], haze: [0.004, 0.004, 0.005], dens: 0.00004, amb: 0.012, key: 0, hemi: 0.08, env: 0.2, exp: 1.6, torch: 1, bloom: 0.09, sat: 0.9, con: 1.05, vig: 0.45 },
  arcs: { day: 0, col: [1, 1, 1], haze: [0.006, 0.006, 0.008], dens: 0.00004, amb: 0.02, key: 2.2, keyCol: [0.85, 0.92, 1], hemi: 0.15, env: 0.4, exp: 1.3, torch: 0, bloom: 0.09, sat: 0.95, con: 1.05, vig: 0.4 },
  beam: { day: 0, col: [1, 1, 1], haze: [0.006, 0.007, 0.009], dens: 0.00004, amb: 0.035, key: 3.0, keyCol: [1, 0.96, 0.9], hemi: 0.14, env: 0.35, exp: 1.4, torch: 0.25, beam: 1, bloom: 0.08, sat: 0.95, con: 1.06, vig: 0.42 },
  dawn: { day: 1.35, col: [0.78, 0.92, 1.12], haze: [0.3, 0.42, 0.58], dens: 0.000026, key: 3.2, hemi: 0.5, env: 1, exp: 1.2, bloom: 0.1, sat: 1.08, con: 1.14, vig: 0.32 },
  cloud: { day: 0.85, col: [1, 0.97, 0.93], haze: [0.55, 0.58, 0.62], dens: 0.00006, key: 2.2, hemi: 0.7, env: 1, exp: 1, cloud: 0.95, bloom: 0.07, sat: 1, con: 1.04, vig: 0.3 },
  day: { day: 1.1, col: [1.04, 0.98, 0.9], haze: [0.44, 0.54, 0.68], dens: 0.00003, key: 3.4, hemi: 0.45, env: 0.9, exp: 1.1, cloud: 0.3, bloom: 0.07, sat: 1.16, con: 1.13, vig: 0.3 },
  dusk: { day: 0.55, col: [1.15, 0.78, 0.55], haze: [0.36, 0.27, 0.24], dens: 0.00005, key: 1.8, hemi: 0.3, env: 0.8, exp: 1.15, cloud: 0.4, bloom: 0.09, sat: 1.05, con: 1.08, vig: 0.4 },
  night2: { day: 0.12, col: [0.6, 0.75, 1.1], haze: [0.05, 0.065, 0.1], dens: 0.00007, key: 0.7, hemi: 0.15, env: 1, exp: 1.7, cloud: 0.5, torch: 0.5, bloom: 0.1, sat: 0.9, con: 1.05, vig: 0.45 },
};
export const SEAS = { ice: [0, 0, -10, 0.3], break: [0.35, 0, 1.5, 0.6], blue: [0.93, 0, -10, 0.3], green: [1, 1, -10, 0.3] };
