// Written by tests/foundation/art/hdri.py. Sun elevation (radians), sun colour and irradiance,
// mean sky radiance and horizon radiance of each sky in assets/pbr/env_*.webp.
export const SKY_KEEP = 0.5625;
export const SKIES = {
  gold: {"el": 0.2224, "sun": [1.0, 0.893, 0.577], "power": 13.13, "sky": [0.505, 0.576, 0.779], "hor": [1.18, 1.465, 1.51]},
  day: {"el": 0.836, "sun": [0.993, 1.0, 0.912], "power": 5.81, "sky": [0.481, 0.566, 0.841], "hor": [0.413, 0.438, 0.538]},
  cloud: {"el": 0.2316, "sun": [1.0, 0.759, 0.526], "power": 0.12, "sky": [0.561, 0.57, 0.594], "hor": [0.447, 0.415, 0.371]},
  dusk: {"el": 0.2163, "sun": [1.0, 0.888, 0.655], "power": 0.0, "sky": [0.485, 0.602, 0.717], "hor": [0.406, 0.48, 0.507]},
  mist: {"el": 0.4985, "sun": [1.0, 0.986, 0.919], "power": 0.97, "sky": [0.675, 0.692, 0.751], "hor": [0.463, 0.477, 0.516]},
  night: {"el": 0.2991, "sun": [0.796, 0.862, 1.0], "power": 5.44, "sky": [0.429, 0.549, 0.764], "hor": [0.839, 0.999, 1.163]},
};
