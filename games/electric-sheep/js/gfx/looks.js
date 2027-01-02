// Casting and per-set adjustments.
const IRIS = { brown: [0.36, 0.22, 0.12], dark: [0.27, 0.16, 0.09], grey: [0.4, 0.43, 0.44], blue: [0.32, 0.4, 0.48], green: [0.33, 0.4, 0.25], hazel: [0.4, 0.3, 0.15] };
const L = (actor, iris = 'brown', o = {}) => ({ actor, iris: IRIS[iris], ...o });

export const LOOKS = {
  deckard: L('deckard', 'hazel'),
  iran: L('iran', 'grey', { expr: 'tired' }),
  barbour: L('barbour', 'blue', { expr: 'warm' }),
  bryant: L('bryant', 'blue', { expr: 'stern' }),
  marsten: L('marsten', 'green'),
  rachael: L('rachael', 'dark', { expr: 'cold' }),
  pris: L('rachael', 'dark', { cloth: [0.75, 0.62, 0.55, 0.3], skin: [0.95, 0.95, 1.0, 0.25], expr: 'wary' }),
  eldon: L('eldon', 'grey'),
  isidore: L('isidore', 'brown', { expr: 'nervous' }),
  sloat: L('sloat', 'brown', { expr: 'stern' }),
  milt: L('milt', 'blue', { expr: 'tired' }),
  pilsen: L('pilsen', 'hazel', { expr: 'sad' }),
  polokov: L('polokov', 'grey', { expr: 'cold' }),
  kadalyi: L('polokov', 'grey', { cloth: [0.55, 0.6, 0.8, 0.5], expr: 'smug' }),
  luba: L('luba', 'hazel'),
  crams: L('crams', 'brown'),
  garland: L('garland', 'blue', { expr: 'smug' }),
  resch: L('resch', 'grey', { expr: 'cold' }),
  roy: L('roy', 'dark', { expr: 'cold', scale: 1.06 }),
  irmgard: L('irmgard', 'blue', { expr: 'calm', scale: 0.96 }),
  buster: L('buster', 'green', { hair: [1.6, 0.7, 0.35, 0], cloth: [1.5, 0.8, 1.3, 0], expr: 'grin' }),
  amanda: L('vera', 'brown', { cloth: [1.6, 0.6, 0.9, 0], expr: 'warm' }),
  // minor parts
  dealer: L('otto', 'brown', { cloth: [1.2, 1.0, 0.8, 0], expr: 'warm' }),
  clerk: L('agnes', 'grey'),
  sergeant: L('kenji', 'dark', { cloth: [0.6, 0.7, 1.2, 0.3] }),
  mcrae: L('isidore', 'blue', { hair: [1.8, 1.7, 1.6, 0.8] }),
  ackers: L('kenji', 'dark', { cloth: [1.2, 1.0, 0.8, 0.2], expr: 'stern' }),
  french: L('vera', 'green', { cloth: [0.7, 1.1, 0.9, 0.3] }),
  operator: L('agnes', 'blue', { cloth: [0.8, 1.0, 1.3, 0.3] }),
  kessler: L('tomas', 'brown', { skin: [1.3, 1.25, 1.2, 0], cloth: [1.1, 0.9, 0.7, 0.4], expr: 'tired' }),
  hedy: L('vera', 'grey', { cloth: [0.8, 1.0, 1.1, 0.6], hair: [1.3, 1.1, 0.9, 0.5], expr: 'tired' }),
  papageno: L('tomas', 'dark', { skin: [1.3, 1.25, 1.2, 0], cloth: [0.8, 1.5, 0.7, 0] }),
  director: L('otto', 'brown', { cloth: [0.6, 0.6, 0.6, 0.5] }),
  guard: L('crams', 'brown', { cloth: [0.9, 0.8, 0.7, 0.6] }),
  visitor1: L('agnes', 'grey', { cloth: [0.8, 1.1, 0.9, 0.2] }),
  visitor2: L('kenji', 'dark'),
  vera: L('vera', 'dark'), agnes: L('agnes', 'blue'), tomas: L('tomas', 'dark', { skin: [1.3, 1.25, 1.2, 0] }), otto: L('otto', 'grey'), kenji: L('kenji', 'dark'),
};

const OUT = { col: [0.9, 0.8, 0.65], k: 0.5, wind: [0.5, -0.12, 0.1], size: 0.02, count: 1, box: 12 };
const IN = { col: [1, 0.85, 0.65], k: 0.3, wind: [0.03, -0.01, 0.02], size: 0.008, count: 0.5, box: 6 };
const NIGHT = { col: [0.6, 0.7, 1], k: 0.35, wind: [0.3, -0.1, 0.1], size: 0.018, count: 0.8, box: 12 };

const STREET = { dust: { ...NIGHT, col: [1, 0.8, 0.7] }, amb: 0.2, fill: { dir: [0.7, 0.5, 0.5], col: [1, 0.8, 0.6], k: 1.6 } };

const PASTURE = { sheep: { p: [-2.3, 0.14, -5.2], yaw: 1.0 }, goat: { p: [-3.0, 0.14, -7.2], yaw: 1.0 }, horse: { p: [4.0, 0.14, -7.0], yaw: -1.1 }, coop: { p: [-1.0, 0.14, -8.2], yaw: 0.6 },
  pet1: { p: [-1.2, 0.14, -6.6], yaw: 0.9 }, pet2: { p: [-3.6, 0.14, -6.0], yaw: 1.0 }, pet3: { p: [-2.0, 0.14, -8.6], yaw: 0.9 } };

// Beams of light in the air, given in the coordinates the sets were built in (x right, y away, z up).
const B3 = ([x, y, z]) => [x, z, -y];
const beam = (a, b, ra, rb, col) => [B3(a), B3(b), ra, rb, col];
// Sunlight entering at `at` along the direction of the sun that lit the set.
const sunbeam = (at, sun, to, r, col) => {
  const d = [to[0] - sun[0], to[1] - sun[1], to[2] - sun[2]], t = Math.min((at[2] + 0.3) / -d[2], 6 / Math.hypot(...d));
  return beam(at, [at[0] + d[0] * t, at[1] + d[1] * t, at[2] + d[2] * t], r, r * 1.25, col);
};
const SUNL = [1.1, 0.9, 0.68], MOON = [0.6, 0.8, 1.3], COOL = [0.85, 0.95, 1.15];

// wide: default framing. move: marks shifted from where the set put them. desk: height of the surface in front of mark 'a' for the apparatus.
export const SETS = {
  home: { dust: IN, amb: 0.2, slats: 0.5, beam: sunbeam([0.9, 5.7, 1.7], [12, 30, 16], [0, 2, 0], 1.3, SUNL) },
  home_night: { dust: { ...IN, k: 0.15 }, amb: 0.12, light: 0.75, shaft: 0.6, beam: beam([0.9, 5.7, 1.8], [0.3, 2.6, -0.3], 1.2, 1.6, MOON) },
  bedroom: { dust: IN, amb: 0.2, slats: 0.8, beam: sunbeam([2.6, 1.8, 1.6], [20, 4, 9], [0, 2.5, 0], 0.9, SUNL) },
  roof: { dust: OUT, amb: 0.3, shadow: 0.4, sun: [B3([-30, 40, 22]), 0.25, SUNL], move: { ...PASTURE, a: { p: [0.1, 0, -3.1], yaw: -0.34 } } },
  roof_night: { dust: NIGHT, amb: 0.14, shaft: 0.8, beam: beam([-3, 8, 3.2], [-3, 6, -0.3], 0.3, 1.8, SUNL), move: { ...PASTURE, b: { p: [-0.1, 0, -3.0], yaw: -0.3 }, a: { p: [1.1, 0.14, -4.3], yaw: -0.45 }, horse: { p: [4.3, 0.14, -7.8], yaw: -1.1 }, sheep: { p: [-1.7, 0.14, -7.4], yaw: 1.0 }, goat: { p: [-2.7, 0.14, -4.5], yaw: 0.9 }, pet1: { p: [-3.3, 0.14, -7.2], yaw: 0.9 }, pet2: { p: [-1.1, 0.14, -5.6], yaw: 0.8 } } },
  squat: { dust: { ...IN, k: 0.4, count: 1 }, amb: 0.13, desk: 0.75, beam: sunbeam([-1.4, 5.2, 1.6], [-8, 20, 12], [0, 2, 0], 0.85, MOON) },
  squat_dark: { dust: { ...IN, col: [0.8, 0.85, 1], k: 0.4, count: 1 }, amb: 0.08, shaft: 1.2, beam: sunbeam([-1.4, 5.2, 1.6], [-8, 20, 12], [0, 2, 0], 0.85, MOON) },
  ruin: { dust: { ...IN, k: 0.5, count: 1 }, amb: 0.14, desk: 0.75, shaft: 1.5, slats: 0.5, beam: sunbeam([1.3, 5.2, 1.6], [10, 25, 10], [0, 2, 0], 0.85, [1.3, 0.8, 0.5]) },
  hall: { dust: { ...IN, k: 0.4, count: 1 }, amb: 0.12, shaft: 0.9, beam: beam([0, 6, 2.7], [0, 5.9, -0.3], 0.25, 1.4, SUNL) },
  stairwell: { dust: { ...IN, col: [0.8, 0.85, 1], k: 0.4, count: 1 }, amb: 0.12, shaft: 1.2, beam: beam([1.4, 7.8, 4.4], [0, 2, -0.3], 0.8, 1.6, MOON), move: { step: { p: [1.3, 0.36, -2.4] } } },
  street: STREET,
  street2: { ...STREET, move: { a: { p: [-5.9, 0.15, -16.6], yaw: 0.5 }, shopgoat: { p: [-9.3, 0.65, -16.0], yaw: 0.6 }, shop2: { p: [-9.0, 0.65, -13.9], yaw: 1.0 } } },
  office: { dust: IN, amb: 0.2, desk: 0.76, slats: 0.8, shaft: 1, beam: sunbeam([-1.3, 5.4, 1.8], [-14, 25, 12], [0, 2, 0], 0.95, SUNL) },
  menagerie: { dust: { ...OUT, k: 0.3 }, amb: 0.3, shadow: 0.4, sun: [B3([-12, 40, 14]), 0.18, SUNL] },
  rosen: { dust: IN, amb: 0.16, desk: 0.72, shaft: 0.6, beam: sunbeam([1.2, 5.9, 1.8], [25, 50, 14], [0, 0, 0], 1.4, [1.25, 0.85, 0.55]) },
  vet: { dust: { ...IN, col: [0.9, 1, 0.95] }, amb: 0.18, shaft: 0.8, beam: beam([-1.7, 5.4, 2.1], [-1, 2.4, -0.3], 0.8, 1.3, COOL) },
  tenderloin: { dust: OUT, amb: 0.3, shadow: 0.4, sun: [B3([20, 40, 16]), 0.22, SUNL] },
  car: { dust: { k: 0 }, amb: 0.1, shadow: 0 },
  car_day: { dust: { k: 0 }, amb: 0.25, shadow: 0 },
  opera: { dust: { ...IN, k: 0.5, size: 0.03, box: 20, count: 1 }, amb: 0.12, shaft: 0.7, beam: beam([-9, 14, 10], [2, 26, 0.5], 0.5, 3, [0.7, 0.8, 1.3]) },
  dressing: { dust: IN, amb: 0.16 },
  lobby: { dust: { ...IN, col: [0.85, 0.9, 1] }, amb: 0.2, shaft: 0.7, beam: beam([-4, 11.8, 3.6], [-1.5, 4, -0.3], 1.3, 2.2, COOL) },
  mission: { dust: { ...IN, col: [0.85, 0.9, 1] }, amb: 0.12, desk: 0.76, slats: 0.8, beam: sunbeam([0, 5.4, 1.9], [6, 25, 10], [0, 2, 0], 1.0, COOL), shaft: 1 },
  museum: { dust: { ...IN, k: 0.15 }, amb: 0.22, shaft: 0.5, beam: beam([-2.6, 4.6, 4.4], [-4.4, 4.6, 1.4], 0.1, 0.9, SUNL) },
  elevator: { dust: { k: 0 }, amb: 0.18 },
  hotel: { dust: { ...IN, k: 0.2 }, amb: 0.13, shaft: 0.7, beam: beam([0, 5.9, 2], [-0.8, 2.6, -0.3], 1.1, 1.5, MOON) },
  garden: { dust: NIGHT, amb: 0.1 },
  hill: { dust: { ...OUT, k: 0.7, wind: [-0.6, -0.2, 0.6], size: 0.03 }, amb: 0.3, sat: 0.85, sun: [B3([14, 40, 34]), 0.25, SUNL] },
  tomb: { move: { donkey: { p: [-1.3, 0.1, -6.8], yaw: 0.6 }, a: { p: [0.9, 0.16, -7.2], yaw: -0.1 }, floor: { p: [-0.6, 0.02, -3.6] } }, dust: { col: [0.7, 0.7, 0.7], k: 0.5, wind: [0.05, -0.25, 0], size: 0.03, count: 1, box: 12 }, amb: 0.12, sat: 0.5, shaft: 0.6, beam: beam([0, 14, 20], [0, 10, -0.3], 1.2, 5, SUNL) },
  waste: { dust: { ...OUT, wind: [1.2, -0.05, 0.2] }, amb: 0.3, shadow: 0.4, sun: [B3([20, 40, 12]), 0.2, SUNL] },
  checkpoint: { dust: NIGHT, amb: 0.14, desk: 0.76, calm: [5, 0.2, 0.3], shaft: 0.7, beam: beam([6.8, 5, 5], [0, 8, -0.3], 0.3, 3, [1.05, 1, 0.9]) },
};
