// Lighting and grade for the rescue sets under the full renderer. Pure data, shared by the
// set definitions and the skyline shader so both sit in the same light.

// Hard sun through haze: teal mids, pale yellow-green highlights, warm skin.
// The grades stay a little lighter than the measured film balance, so materials and skin keep their own colour.
export const ROOF_SUN = [0.72, 0.56, -0.42];
export const AIR_SUN = [-0.62, 0.6, -0.5];
export const DAY_SKY = { type: 'haze', zenith: '#72a8b0', horizon: '#e6ecd2', ground: '#7c8a82', gain: 1.35, clouds: 0.5, cloudDark: 0.62, cloudScale: 1.1, sunGlow: 1.0, sunDisc: 10 };

export const daylight = (dir, o = {}) => ({
  interior: false, sky: DAY_SKY, reverb: 'outdoor',
  sun: { dir, color: '#fff2d6', intensity: 5.0, soft: 0.8 },
  ambient: { sky: '#aad2d8', ground: '#6a6a5e', intensity: 0.8 },
  fog: { color: '#bad0ca', density: 0.0009, height: -150, falloff: 0.004, start: 60, sun: 0.4 },
  key: 0.2, ev: [-1.2, 0.8],
  grade: { strength: 0.72, contrast: 1.17, sat: 1.08, balance: [1.0, 0.99, 1.06], cool: 0.2, warm: 0.15, teal: 0.6, skin: 0.8, black: 0.015 },
  fill: { key: 0.3, rim: 0.6, color: '#fff0dc', rimColor: '#eef6fa' },
  bloom: 0.06, vignette: 0.28, far: 3000,
  ...o,
});

export const ROOF_ENV = daylight(ROOF_SUN, { wind: [3, 0, 1.5], giBox: [-24, -4, -38, 24, 12, 24], probes: [{ pos: [0, 2, 0] }], shadowRange: 70, finish: { imperfect: 1, weather: 1.2, wear: 1.1 } });
// gov-air spans 400 m of open air between two small stages; one bounce-light grid cannot cover both.
export const AIR_ENV = daylight(AIR_SUN, { wind: [4, 0, 2], gi: false, probes: [{ pos: [0, 6, -30] }, { pos: [37, -70, -375] }], shadowRange: 60, key: 0.19, finish: { imperfect: 1, weather: 1.1, wear: 1 } });
// Looking into the office from the door gun. The room's own rig (rigs.js) carries most of the light;
// this holds the exposure steady through the muzzle flashes and keeps blacks and skin clean.
export const GUN_LOOK = { key: 0.16, ev: [0.4, 0.9], vignette: 0.2, bloom: 0.05, charLimit: 0.8,
  grade: { strength: 0.5, contrast: 1.16, sat: 1.1, balance: [1.06, 1.0, 1.06], cool: 0.1, warm: 0.2, teal: 0.45, skin: 0.9, black: 0.02 },
  fill: { key: 0.3, rim: 0.7, color: '#fff4e8', rimColor: '#c0e8f0' } };
// What GUN_LOOK changed, put back.
export const GUN_DONE = { key: AIR_ENV.key, ev: AIR_ENV.ev, vignette: AIR_ENV.vignette, bloom: AIR_ENV.bloom, charLimit: 1, grade: AIR_ENV.grade, fill: AIR_ENV.fill };

// The interrogation office: cool overcast daylight from the bay, falling off into the room.
export const OFFICE_SKY = { type: 'overcast', zenith: '#7f9a9c', horizon: '#c8d4cc', ground: '#6a7470', gain: 1.3, clouds: 0.75, cloudDark: 0.6, cloudScale: 1.2, sunGlow: 0.4, sunDisc: 0 };
export const OFFICE_CITY = { sky: OFFICE_SKY, sun: { dir: [-0.5, 0.65, 0.57], color: '#eef4ec', intensity: 2.6 }, ambient: { sky: '#b0c8c8', ground: '#60665e', intensity: 1.1 }, fog: { color: '#a8bcb8' } };
export const OFFICE_ENV = {
  interior: true, sky: OFFICE_SKY, reverb: 'room', far: 3000,
  sun: { dir: [-0.42, 0.5, -0.76], color: '#dcecee', intensity: 1.6, soft: 2 },
  ambient: { sky: '#a8c4c4', ground: '#34382f', intensity: 0.18, fill: 0.25 },
  gi: 0.75, envI: 0.9,
  fog: { color: '#1e2a28', density: 0.003, exact: true },
  vol: { density: 0.006, aniso: 0.6, ambient: 0.04, sun: 0.6, lights: 0.2, noise: 0.4, dist: 20 },
  key: 0.065, ev: [-1.5, 0.8], levels: 0.7,
  grade: { from: 'lobby', strength: 0.7, contrast: 1.18, sat: 1.1, balance: [0.97, 1.02, 1.02], teal: 0.6, warm: 0.05, skin: 0.6, black: 0.008 },
  // Faces take their key from the bay and a teal edge from the monitors.
  shotLight: { from: [1.5, 2.4, -7], color: '#dcecea', rimColor: '#8fd8d4', fillColor: '#5a8a88', angle: 68, range: [55, 88], elevation: 24, gain: 1.35, key: 1.05, fill: 0.12, rim: 1, keep: 0.25 },
  skinLight: { color: 0.5 },
  fill: { key: 0.12, rim: 0.45, color: '#e4f0ec', rimColor: '#c8e4e8' },
  bloom: 0.07, vignette: 0.5, autoLight: false, finish: { imperfect: 0.7, weather: 0.4, wear: 0.5 },
  giBox: [-5, -0.5, -8, 7.6, 4, 12.4], probes: [{ pos: [0, 1.6, -1.5], box: [-4.6, 0, -7.4, 4.6, 3.4, 3.2] }],
};
export const OFFICE_WET = { wet: 1, grade: { from: 'office', strength: 0.4, contrast: 1.14, sat: 1.0, balance: [1.0, 1.0, 1.06], teal: 0.6, warm: 0.1, skin: 0.8, black: 0.02 }, fill: { key: 0.35, rim: 0.7, color: '#f4f2ec', rimColor: '#b8e4ec' }, reflectors: [{ y: 0.012, strength: 0.8, distort: 0.6 }] };

// The granite lobby and the lift shaft.
export const LOBBY_GRADE = { strength: 0.72, contrast: 1.18, sat: 1.0, balance: [0.98, 1.0, 1.12], gain: [0.98, 1.0, 1.03], teal: 0.5, warm: 0.1, skin: 0.8, black: 0.015 };
export const LOBBY_ENV = {
  interior: true, reverb: 'hall',
  sky: { type: 'haze', zenith: '#e8e8c0', horizon: '#fff4cc', gain: 2.6, clouds: 0.2 },
  sun: { dir: [0.18, 0.42, 0.89], color: '#fff4dc', intensity: 3.6, soft: 1.6 },
  ambient: { sky: '#aec2bc', ground: '#404846', intensity: 0.22, fill: 0.25 },
  fog: { color: '#34443f', density: 0.006 },
  vol: { density: 0.01, aniso: 0.6, ambient: 0.1, sun: 1.2, lights: 0.6, noise: 0.5, dist: 50 },
  key: 0.085, ev: [-1.2, 1.0], levels: 0.8,
  grade: LOBBY_GRADE,
  fill: { key: 0.25, rim: 0.75, color: '#fff2e4', rimColor: '#cfeeee' },
  shotLight: { from: [0, 6, 12], color: '#e6f2ee', rimColor: '#bfe6ec', angle: 60, range: [40, 85], elevation: 38, key: 1, fill: 0.18, rim: 1.1, keep: 0.35 },
  // The pillars bring their own craters (view/ruin.js); the effects library may add its haze.
  fx: { haze: 0.6, craters: 0, follow: 'wreck' },
  bloom: 0.08, vignette: 0.42, giBox: [-9, -0.5, -41, 9, 8.2, 25],
  probes: [{ pos: [0, 1.8, -7], box: [-8.5, 0, -24, 8.5, 5.4, 24] }, { pos: [0, 1.8, 16], box: [-8.5, 0, -24, 8.5, 8, 24] }, { pos: [0, 1.6, -31], box: [-2.5, 0, -38, 2.5, 4.2, -24] }],
  reflectors: [{ y: 0, strength: 1, distort: 0.2 }],
  finish: { imperfect: 0.7, weather: 0.4, wear: 0.6 },
};
export const SHAFT_GRADE = { strength: 0.45, contrast: 1.1, sat: 0.95, balance: [1.06, 0.99, 1.04], teal: 0.3, warm: 0.1, skin: 0.8 };

// The hoistway is dark between its strip lights. Without this it takes the lobby's bright exposure.
export const SHAFT_ENV = {
  interior: true, fog: { color: '#1c2224', density: 0.01 }, reverb: 'tunnel', hdri: 'industrial',
  ambient: { sky: '#b8c4c8', ground: '#4a5054', intensity: 0.3, fill: 0.2 },
  gi: 0.5, key: 0.06, ev: [-2, 0.8], finish: { imperfect: 1.2, weather: 1.3, wear: 1.2 },
  grade: SHAFT_GRADE, fill: { key: 0.45, rim: 0.65, color: '#fff2e6', rimColor: '#d8e8f0' },
};

// Shot light and grade for sets this act visits. Their owners light only their own chapters.
export const VISITS = {
  // The main deck: a cool key from the side the face turns toward, a blue edge, and monitor glow behind.
  'neb-core': {
    light: { color: '#cfe2ff', rimColor: '#60c0ff', fillColor: '#4a88b8', side: 'short', angle: 72, range: [62, 90], elevation: 20, key: 2.1, fill: 0.1, rim: 1.4,
      soft: 0.9, keep: 0.15, skin: { color: 0.65 }, pool: 0.6, poolColor: '#50b8f0', poolSize: 1.8, wide: [1.6, 3.6] },
    grade: { tint: [0.9, 1.02, 1.1], sat: 1.08 },
  },
  // The white void wraps everyone in soft, bright light.
  construct: { light: { strength: 0.7, color: '#f4f8ff', angle: 45, range: [30, 60], elevation: 25, key: 1.3, fill: 0.4, keep: 0.6, rim: 0.4, soft: 2 } },
};
