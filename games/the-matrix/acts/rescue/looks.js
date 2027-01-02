// Lighting and grade for the rescue sets under the full renderer. Pure data, shared by the
// set definitions and the skyline shader so both sit in the same light.

// Hard sun through haze: teal mids, pale yellow-green highlights, warm skin.
export const ROOF_SUN = [0.72, 0.56, -0.42];
export const AIR_SUN = [-0.62, 0.6, -0.5];
export const DAY_SKY = { type: 'haze', zenith: '#6fa8ac', horizon: '#e6ecc8', ground: '#7c8a80', gain: 1.35, clouds: 0.5, cloudDark: 0.62, cloudScale: 1.1, sunGlow: 1.0, sunDisc: 10 };

export const daylight = (dir, o = {}) => ({
  interior: false, sky: DAY_SKY, reverb: 'outdoor',
  sun: { dir, color: '#fff2d6', intensity: 5.0, soft: 0.8 },
  ambient: { sky: '#a4d4d4', ground: '#6a6a5c', intensity: 0.8 },
  fog: { color: '#b8d0c4', density: 0.0009, height: -150, falloff: 0.004, start: 60, sun: 0.4 },
  key: 0.2, ev: [-1.2, 0.8],
  grade: { strength: 0.85, contrast: 1.18, sat: 1.05, cool: 0.25, warm: 0.1, teal: 0.8, skin: 0.65, black: 0.015 },
  fill: { key: 0.3, rim: 0.7, color: '#fff0dc', rimColor: '#e8fff4' },
  bloom: 0.06, vignette: 0.28, far: 3000,
  ...o,
});

export const ROOF_ENV = daylight(ROOF_SUN, { wind: [3, 0, 1.5], giBox: [-24, -4, -38, 24, 12, 24], probes: [{ pos: [0, 2, 0] }], shadowRange: 70 });
export const AIR_ENV = daylight(AIR_SUN, { wind: [4, 0, 2], gi: false, probes: [{ pos: [0, 6, -30] }, { pos: [37, -70, -375] }], shadowRange: 60, key: 0.19 });
// Looking into the office from the door gun: let the exposure open up for the room.
export const GUN_LOOK = { key: 0.2, ev: [-1.5, 0.8], fill: { key: 0.3, rim: 0.8, color: '#f0f4ec', rimColor: '#a0f0e8' } };

// The interrogation office: cool overcast daylight from the bay, falling off into the room.
export const OFFICE_SKY = { type: 'overcast', zenith: '#7f9a9c', horizon: '#c8d4cc', ground: '#6a7470', gain: 1.3, clouds: 0.75, cloudDark: 0.6, cloudScale: 1.2, sunGlow: 0.4, sunDisc: 0 };
export const OFFICE_CITY = { sky: OFFICE_SKY, sun: { dir: [-0.5, 0.65, 0.57], color: '#eef4ec', intensity: 2.6 }, ambient: { sky: '#b0c8c8', ground: '#60665e', intensity: 1.1 }, fog: { color: '#a8bcb8' } };
export const OFFICE_ENV = {
  interior: true, sky: OFFICE_SKY, reverb: 'room', far: 3000,
  sun: { dir: [-0.42, 0.5, -0.76], color: '#e8f2ec', intensity: 1.8, soft: 3 },
  ambient: { sky: '#b8ccc4', ground: '#40463e', intensity: 0.28, fill: 0.35 },
  fog: { color: '#34443e', density: 0.004 },
  vol: { density: 0.01, aniso: 0.6, ambient: 0.1, sun: 0.8, lights: 0.3, noise: 0.4, dist: 20 },
  key: 0.1, ev: [-1, 1],
  grade: { from: 'lobby', strength: 0.7, contrast: 1.18, sat: 0.95, balance: [0.97, 1.04, 0.97], teal: 0.6, skin: 0.6, black: 0.02 },
  fill: { key: 0.3, rim: 0.8, color: '#f4f0e4', rimColor: '#d0ece4' },
  bloom: 0.07, vignette: 0.42, autoLight: false,
  giBox: [-5, -0.5, -8, 7.6, 4, 12.4], probes: [{ pos: [0, 1.6, -1.5], box: [-4.6, 0, -7.4, 4.6, 3.4, 3.2] }],
};
export const OFFICE_WET = { wet: 1, grade: { from: 'office', strength: 0.5, contrast: 1.15, sat: 1.0, teal: 0.8, skin: 0.5, black: 0.02 }, fill: { key: 0.35, rim: 1.0, color: '#d8f4f0', rimColor: '#80f0e8' }, reflectors: [{ y: 0.012, strength: 0.8, distort: 0.6 }] };
