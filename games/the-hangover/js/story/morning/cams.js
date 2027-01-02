// Gameplay framing for each scene of the morning act. See framing.js.
const PI = Math.PI;
const HALLWAY = { dist: 3.2, height: 1.55, fov: 54, pitch: -0.08, shoulder: 0.45 };
const NAVE = { dist: 3.4, height: 1.55, fov: 54, pitch: -0.08, shoulder: 0.7, yaw: PI - 0.3 };

export const cams = {
  'wake-up/wake': { dist: 3.2, height: 1.55, fov: 56, pitch: -0.14 },
  'wake-up/tiger': { dist: 3.2, height: 1.5, fov: 54, pitch: -0.1 },
  'wake-up/check': { dist: 3.4, height: 1.5, fov: 54, pitch: -0.08, shoulder: 0.7, toward: 'bath_door', off: 0.25 },
  'wake-up/search': { dist: 3.2, height: 1.6, fov: 56, pitch: -0.14, yaw: -1.2 },
  'wake-up/baby': { dist: 3.2, height: 1.55, fov: 56, pitch: -0.12, yaw: -1.1 },
  'wake-up/spiral': { dist: 3.0, height: 1.55, fov: 56, pitch: -0.1 },

  'clues/hunt': { dist: 4.0, height: 1.5, fov: 54, pitch: -0.06, shoulder: 0.8, toward: 'desk2', off: 0.25 },
  'clues/before': { dist: 3.6, height: 1.6, fov: 54, pitch: -0.14 },

  'cruiser/valet': { dist: 3.6, height: 1.4, fov: 52, pitch: -0.04, shoulder: 0.8, yaw: 0.15 },
  'cruiser/mattress': { dist: 4.2, height: 1.35, fov: 54, pitch: 0.04, shoulder: 0.9, toward: [14, 0, 22], off: 0.12 },
  'cruiser/officers': { dist: 3.8, height: 1.45, fov: 52, pitch: -0.08, off: 0.4 },

  'hospital/exam': { dist: 2.6, height: 1.6, fov: 60, pitch: -0.14, shoulder: 0.3, yaw: -2.8 },
  'hospital/chase': { ...HALLWAY, off: 0.05 },
  'hospital/lead': { ...HALLWAY, off: 0.05 },

  'chapel/arrive': { dist: 4.2, height: 1.4, fov: 52, pitch: -0.02, shoulder: 0.8, toward: 'door', off: 0.25 },
  'chapel/eddie': { ...NAVE, dist: 3.0, shoulder: 0.4, yaw: PI },
  'chapel/photo': NAVE,
  'chapel/annul': { ...NAVE, yaw: PI + 0.3 },
  'chapel/evidence': { dist: 4.0, height: 1.5, fov: 52, pitch: -0.1, toward: [0.5, 0, -6], off: 0.2 },
};
