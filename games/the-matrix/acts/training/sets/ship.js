// Shared light balance for the Nebuchadnezzar's living spaces: teal in the shadows and the air,
// near-neutral mids and faintly warm highlights, so skin and worn metal keep their own colour.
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
export const ship = (o = {}) => {
  const e = { ...SHIP, ...o };
  for (const k of ['ambient', 'fog', 'vol', 'grade', 'fill', 'finish']) if (o[k]) e[k] = { ...SHIP[k], ...o[k] };
  return e;
};
// Variants lit by other acts keep the stock look they were tuned against.
export const stock = (o = {}) => ({ ...Object.fromEntries(Object.keys(SHIP).map(k => [k, null])), interior: true, ...o });
