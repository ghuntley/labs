// Seat-local layout in metres. The seated player is at the origin facing -z.
export const TABLE_Y = 0.74;
export const TABLE_R = 0.86;
export const SEAT_R = 1.0;           // distance from the table centre to a seat origin
export const SEATS = 3;
// Seat angles around the table. Companions sit across, either side of the window.
export const SEAT_ANGLES = [0, 2.25, -2.25];

export const BODY = {
  eye: [0, 1.20, -0.03],
  shoulder: [0.19, 1.01, -0.01],
  mouth: [0, 1.12, -0.08],
};

const caddy = { x: -0.285, z: -0.50, yaw: 0.5, w: 0.20, h: 0.10, d: 0.17, drawerY: 0.05, hand: 'L' };
// place a point given in caddy space
const onCaddy = (x, z) => ({ x: caddy.x + x * Math.cos(caddy.yaw) + z * Math.sin(caddy.yaw), z: caddy.z - x * Math.sin(caddy.yaw) + z * Math.cos(caddy.yaw) });

export const L = {
  pad: { x: 0, z: -0.41, y: 0.0262, pitch: -0.16, yaw: 0 },
  padHold: { x: 0, y: 0.955, z: -0.37, pitch: 0.55 },
  mug: { x: 0.235, z: -0.54, yaw: -0.65, holdYaw: -0.6, sipYaw: -0.45 },
  mugHold: { x: 0.10, y: 0.90, z: -0.40 },
  ball: { x: 0.27, z: -0.37, dish: 0.008, yaw: 0.05, hand: 'R' },
  ballHold: { x: 0.05, y: 0.93, z: -0.46 },
  caddy,
  // the lamp stands on the caddy; its rocker sits in a wedge on the lid
  sw: { ...onCaddy(0.055, 0.03), y: caddy.h, yaw: caddy.yaw, tilt: 0.35, h: 0.022, hand: 'L', lampAt: [-0.1, -0.06] },
  dock: { x: -0.04, z: -0.62 },
  rest: { x: 0.15, y: 0.03, z: -0.215 },
};
