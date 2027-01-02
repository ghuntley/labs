// Light balance aboard the Nebuchadnezzar. `ship` is the milder balance the bunk and the cockpit
// build on; `deck` is the dark teal of the main deck, the infirmary and the mess.
export const SHIP = {
  interior: true,
  ambient: { sky: '#5e98a6', ground: '#3a342e', intensity: 0.42, fill: 0.4 },
  fog: { color: '#142a30', density: 0.006 },
  vol: { density: 0.016, aniso: 0.55, ambient: 0.1, lights: 1.0, noise: 0.5 },
  key: 0.07, ev: [-1.5, 2.0],
  grade: { bands: [[0.56, 1.1], [0.7, 1.09], [0.86, 1.05], [0.98, 1.01], [1.03, 0.98]], strength: 0.85, balance: [0.98, 0.99, 1.06], contrast: 1.14, sat: 0.95, skin: 0.8, warm: 0.03, teal: 0.4 },
  fill: { key: 0.65, rim: 1.0, color: '#fff0e6', rimColor: '#98cce0' },
  autoLight: { color: '#e8e0d0' }, halationColor: '#ff8a50',
  // Decades of hard service: the shared surface finish (relief/) runs heavier than neutral.
  finish: { imperfect: 1.1, weather: 1.35, wear: 1.35, damp: 0.5, dust: 0.6 },
};
const over = (base, o) => {
  const e = { ...base, ...o };
  for (const k of ['ambient', 'fog', 'vol', 'grade', 'fill', 'finish']) if (o[k]) e[k] = { ...base[k], ...o[k] };
  return e;
};
export const ship = (o = {}) => over(SHIP, o);
// Working spaces: cool air, deep teal shadows and darker walls behind the faces. The tint lives in
// `bands`, which other acts' own adjustments to `neb-core` leave in place, and skin resists it.
const DECK = ship({
  ambient: { sky: '#6a94a0', ground: '#262a2c', intensity: 0.32, fill: 0.25 },
  fog: { color: '#0c1c22', density: 0.005 },
  vol: { density: 0.012, ambient: 0.05, lights: 0.8 },
  key: 0.048, ev: [-1.5, 2.2], gi: 0.8, vignette: 0.46,
  grade: { bands: [[0.55, 1.05], [0.62, 1.04], [0.76, 1.07], [0.9, 1.07], [0.9, 1.08]], strength: 0.75, balance: [1.0, 1.0, 1.03], contrast: 1.18, sat: 0.82, skin: 0.65, warm: -0.05, teal: 0.4 },
  fill: { key: 0.3, rim: 0.7, color: '#e8eef0', rimColor: '#80c4dc' },
  autoLight: { color: '#a8d0e0' }, halationColor: '#6090c0',
});
export const deck = (o = {}) => over(DECK, o);
// Variants lit by other acts keep the stock look they were tuned against.
export const stock = (o = {}) => ({ ...Object.fromEntries([...Object.keys(DECK), 'fxShare'].map(k => [k, null])), interior: true, ...o });
