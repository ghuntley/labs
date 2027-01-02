// Shared dimensions for the rescue sets. The Blender build scripts in
// tests/the-matrix/rescue/ read this file (dumped to JSON) so art and collision agree.

export const PI = Math.PI, N = PI, S = 0, E = PI / 2, W = -PI / 2;

// ---------------------------------------------------------------- office
// Morpheus sits at the origin facing the bay window (-Z).
export const OFFICE = {
  x0: -4.6, x1: 4.6, z0: -6, z1: 3.2, h: 3.2, cove: 3.65,
  bay: { x: 3.5, fx: 2.5, z: -7.4, sill: 0.12, top: 3.0, panes: 5 },
  door: { z: 1.2, w: 1.2, h: 2.4 },
  corr: { x0: 4.8, x1: 7.2, z0: -6, z1: 12, h: 2.9 },
  desk: { x: -3.3, z: -3.4, sx: 1.0, sz: 2.2, h: 0.78 },
  sofa: { x: 4.05, z: -2.6, sx: 0.95, sz: 2.3, h: 0.8 },
  credenza: { x: -0.6, z: 2.92, sx: 5.2, sz: 0.5, h: 0.85 },
  cart: { x: -1.75, z: 0.55, sx: 0.7, sz: 1.1, h: 0.9 },
  lamps: [[-4.05, -5.45], [4.05, -5.45]],
  smithChair: [0, -1.35],
  sprinklers: [[-2.4, -3.6], [2.4, -3.6], [-2.4, 0.6], [2.4, 0.6], [6, -2], [6, 4], [6, 9]],
};

// Window panes of the bay: centre x, z, width, yaw (pane normal faces outward).
export function bayPanes() {
  const b = OFFICE.bay, out = [], w = (b.fx * 2) / b.panes;
  const side = (s) => {
    const ax = s * b.x, az = OFFICE.z0, bx = s * b.fx, bz = b.z;
    const dx = bx - ax, dz = bz - az;
    return { x: (ax + bx) / 2, z: (az + bz) / 2, w: Math.hypot(dx, dz), yaw: Math.atan2(-dz, dx) };
  };
  out.push(side(-1));
  for (let i = 0; i < b.panes; i++) out.push({ x: -b.fx + w * (i + 0.5), z: b.z, w, yaw: 0 });
  out.push(side(1));
  return out;
}

// ---------------------------------------------------------------- lobby
// Entrance at +Z; the assault runs toward -Z.
export const LOBBY = {
  x: 8.5, z0: -24, z1: 24, h: 5.4, gate: 10, entryH: 8,
  pillarX: 4.3, pillarS: 1.3, pillarZ: [5, -1, -7, -13, -19],
  bank: { x: 2.5, z0: -38, h: 4.2, lifts: [-28, -33.5], end: -38 },
  detector: { x: 0, z: 10, w: 1.3, h: 2.0 },
  xray: { x: -2.3, z: 10, sx: 1.3, sz: 3.0, h: 1.5 },
  desk: { x: 2.6, z: 9.4, sx: 2.2, sz: 0.9, h: 1.1 },
  rev: { x: 0, z: 24, r: 1.6 },
  // Side openings in the hall walls where soldiers enter.
  sideDoors: [-4, -16],
};

// ---------------------------------------------------------------- shaft
export const SHAFT = {
  x: 1.7, z0: -2.1, z1: 1.5, y0: -40, y1: 152,
  car: { x: 1.25, z0: -1.1, z1: 1.25, h: 2.5, roof: 2.85 },
  cable: [0, -0.1],
  weight: [0, -1.8],
  exitY: 138, landingY: 140,        // sill of the landing Neo and Trinity force open
  lightStep: 4,
  hatch: [0.62, -0.66, 0.62],        // x, z, size
  door: 0.62,                        // half width of the car doors
};

// ---------------------------------------------------------------- roof
export const ROOF = {
  x: 16, z0: -12, z1: 16,
  pad: { x: 13, z0: -32, z1: -12, y: 1.0 },
  steps: { x: -7, w: 3, len: 2.4 },
  steps2: { x: 5, w: 4, len: 2.4 },
  hut: { x: -6, z: 12.5, sx: 4, sz: 4, h: 3.2 },
  heli: [0, 1.0, -21, E],
  duel: [-3.5, 0, -1.5],            // Neo stands here facing east; the helicopter lies to his left
  bodies: [[-1, 0, 6.5, 0.5], [-9, 0, 3, 2.2], [5, 0, 7, 1], [1.5, 0, 10.5, 3], [9.5, 0, -7, 4]],
};
// Point in the duel's frame: r to Neo's right (south), u up, f toward the Agent (east).
export const duelAt = (r, u, f) => [ROOF.duel[0] + f, u, ROOF.duel[2] + r];

// ---------------------------------------------------------------- helicopter
// Local frame: origin on the ground under the mast, nose +Z, starboard -X.
export const B212 = {
  floor: 0.6, ceil: 2.1, rotorY: 3.75, rotorR: 7.3, seat: 0.42,
  pilot: [-0.58, 0.6, 2.3], copilot: [0.58, 0.6, 2.3],
  gun: [-1.22, 1.36, 0.35],          // pintle pivot
  grip: [0.13, 0.02, 0.5],           // spade grips: half spacing, rise, distance behind the pivot
  muzzle: 0.95,
  gunner: [-0.36, 0.6, 0.35],
  rope: [-1.25, 0.62, -0.55],
  door: [-1.3, 0.6, 0.35],
  doorZ: [-0.85, 1.55],
  tail: [0, 2.0, -7.4],
  tailRotor: [-0.3, 3.55, -8.55],
  exhaust: [0, 2.62, -2.75],
};

// ---------------------------------------------------------------- city airspace
export const AIR = {
  street: -150,
  tower: { x: 22, z0: -6, z1: 34, top: 18 },
  hover: [0.35, -0.2, -17.5, E],
  land: { x0: 30, x1: 44, z0: -392, z1: -358, y: -72 },
  plant: { x0: 44, x1: 54, z0: -384, z1: -366, h: 5 },
  edgeX: 33.5,                       // where the rope crosses the north kerb, near the open west corner
  glass: { x: 50, z: -432, w: 44, d: 36, top: 40 },
  impact: [50, -94, -432],
};
