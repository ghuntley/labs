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
  ambient: { sky: '#5894a8', ground: '#262c30', intensity: 0.42, fill: 0.4 },
  fog: { color: '#10262e', density: 0.006 },
  vol: { density: 0.014, ambient: 0.1, lights: 0.9 },
  key: 0.06, ev: [-1.5, 2.0],
  grade: { bands: [[0.5, 1.08], [0.6, 1.1], [0.74, 1.08], [0.86, 1.05], [0.94, 1.02]], strength: 0.8, balance: [0.95, 1.0, 1.06], contrast: 1.14, sat: 0.86, skin: 0.85, warm: -0.1, teal: 0.55 },
  fill: { key: 0.7, rim: 1.1, color: '#f6f2ee', rimColor: '#80c4dc' },
  autoLight: { color: '#a8d0e0' }, halationColor: '#6090c0',
});
export const deck = (o = {}) => over(DECK, o);
// Variants lit by other acts keep the stock look they were tuned against.
export const stock = (o = {}) => ({ ...Object.fromEntries(Object.keys(SHIP).map(k => [k, null])), interior: true, ...o });
