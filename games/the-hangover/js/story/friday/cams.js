// Gameplay framing for each scene of the friday act. See morning/framing.js.
const PI = Math.PI;
const RING = { dist: 4.2, height: 1.45, fov: 50, pitch: -0.06, shoulder: 0.7, yaw: PI - 0.25, keep: true };
const DESK = { dist: 3.6, height: 1.55, fov: 52, pitch: -0.08, shoulder: 0.8, yaw: PI + 0.45 };
const CIRCLE = [[1.6, 1.45, -2.0], [0, 1.45, -6.6], 44];

export const cams = {
  'cold-open/garden': { dist: 4.2, height: 1.45, fov: 50, pitch: -0.06, shoulder: 0.7, yaw: PI + 0.12 },
  'cold-open/voicemail': { dist: 4.0, height: 1.5, fov: 52, pitch: -0.08, yaw: PI - 0.4 },
  'cold-open/linda': { dist: 3.8, height: 1.45, fov: 50, pitch: -0.07, shoulder: 0.6, toward: 'linda', off: 0.3 },

  'fitting/measure': { dist: 3.2, height: 1.45, fov: 52, pitch: -0.08, shoulder: 0.7, toward: 'alan', off: 0.55 },
  'fitting/sendoff': { dist: 3.2, height: 1.45, fov: 52, pitch: -0.1, off: 0.5 },
  'fitting/keys': { dist: 3.6, height: 1.4, fov: 52, pitch: -0.06, shoulder: 0.7, yaw: 0.1 },

  'pickup/class': { dist: 3.0, height: 1.6, fov: 56, pitch: -0.14, shoulder: 0.6, yaw: PI + 0.35 },
  'pickup/escape': { dist: 3.4, height: 1.6, fov: 56, pitch: -0.16, yaw: -0.1 },
  'pickup/car': { dist: 4.0, height: 1.35, fov: 50, pitch: -0.06, shoulder: 0.8, toward: [2, 0, 16], off: 0.45 },
  'pickup/pack': { dist: 2.6, height: 1.55, fov: 60, pitch: -0.14, shoulder: 0.5, yaw: 1.25 },
  'pickup/napa': { dist: 2.8, height: 1.55, fov: 58, pitch: -0.14, shoulder: 0.6, toward: 'melissa', off: 0.25 },

  'road-trip/gas': { dist: 4.0, height: 1.4, fov: 50, pitch: -0.06, shoulder: -0.7, toward: 'oldman', off: 0.1 },
  'road-trip/store': { dist: 2.6, height: 1.6, fov: 58, pitch: -0.12, shoulder: 0.4, yaw: PI - 0.15 },

  'check-in/arrive': { dist: 3.8, height: 1.4, fov: 52, pitch: -0.02, shoulder: 0.8, yaw: PI + 0.2, by: { lobby: { dist: 3.8, height: 1.5, fov: 54, pitch: -0.04, yaw: PI - 0.3 } } },
  'check-in/desk': DESK,
  'check-in/villa': { dist: 3.4, height: 1.55, fov: 56, pitch: -0.1, shoulder: 0.7, yaw: PI + 0.3 },
  'check-in/almonds': { dist: 3.2, height: 1.6, fov: 56, pitch: -0.16 },
  'check-in/cabin': { dist: 3.2, height: 1.55, fov: 56, pitch: -0.1 },
  'check-in/ring': { dist: 2.8, height: 1.5, fov: 54, pitch: -0.1, toward: 'phil', off: 0.6 },
  'check-in/satchel': { dist: 3.0, height: 1.55, fov: 56, pitch: -0.1 },

  'rooftop/sneak': { dist: 3.0, height: 1.6, fov: 56, pitch: -0.1, shoulder: 0.35, yaw: PI, lock: true, by: { 'fri-service': { dist: 3.0, height: 1.7, pitch: -0.18, shoulder: 0.5, yaw: PI, lock: false } } },
  'rooftop/view': { dist: 4.0, height: 1.45, fov: 52, pitch: -0.05, shoulder: 0.7 },
  'rooftop/toast': RING,
  'rooftop/wolves': { ...RING, hold: CIRCLE },
  'rooftop/oath': RING,
  'rooftop/memory': { ...RING, hold: [[-1.8, 1.45, -2.2], [0.2, 1.45, -6.6], 44] },
};
