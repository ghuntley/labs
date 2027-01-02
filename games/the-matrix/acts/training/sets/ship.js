// Shared light balance for the Nebuchadnezzar's living spaces: teal in the shadows and the air,
// near-neutral mids and faintly warm highlights, so skin and worn metal keep their own colour.
export const SHIP = {
  interior: true,
  ambient: { sky: '#6e9aa4', ground: '#403a34', intensity: 0.55, fill: 0.55 },
  fog: { color: '#142a30', density: 0.006 },
  vol: { density: 0.016, aniso: 0.55, ambient: 0.1, lights: 1.0, noise: 0.5 },
  key: 0.08, ev: [-1.5, 2.2],
  grade: { bands: [[0.6, 1.08], [0.74, 1.07], [0.9, 1.04], [1.0, 1.0], [1.03, 0.98]], strength: 0.8, balance: [1.0, 0.98, 1.06], contrast: 1.1, sat: 0.92, skin: 0.8, warm: 0.05, teal: 0.3 },
  fill: { key: 0.65, rim: 1.0, color: '#fff0e6', rimColor: '#98cce0' },
  autoLight: { color: '#e8e0d0' }, halationColor: '#ff8a50',
};
export const ship = (o = {}) => {
  const e = { ...SHIP, ...o };
  for (const k of ['ambient', 'fog', 'vol', 'grade', 'fill']) if (o[k]) e[k] = { ...SHIP[k], ...o[k] };
  return e;
};
// Variants lit by other acts keep the stock look they were tuned against.
export const stock = (o = {}) => ({ ...Object.fromEntries(Object.keys(SHIP).map(k => [k, null])), interior: true, ...o });
