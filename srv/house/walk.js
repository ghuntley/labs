// All coordinates are metres in the building's local XZ plane, including
// the plans. A view and its pin need not coincide (e.g. a narrow doorway).
export const levels = ['Ground floor', 'Level 1', 'Exterior'];
export const places = [
  // name, level, camera, look towards, pin, pitch (radians)
  ['Living', 0, 17.86, -.64, 13.84, 3.26, 16.91, 2.68, -.047],
  ['Multipurpose', 0, 13.74, .41, 11.53, 3.89, 12.24, 3.25, -.08],
  ['Kitchen', 0, 18.24, -1.87, 14.07, -4.64, 15.27, -3.76, -.087],
  ['Pantry', 0, 9.42, -4.51, 8.27, -2.67, 8.85, -3.54, -.19],
  ['Hallway', 0, 3.85, -1.08, 16.23, -1.27, 6.94, -1.1, -.075],
  ['Guest room', 0, 4.55, -2.23, 6.64, -4.34, 5.86, -4.27, -.17],
  ['Bath', 0, 2.38, -2.25, 2.94, -4.98, 2.64, -3.51, -.21],
  ['Laundry', 0, 1.44, -1.99, .74, -4.32, .84, -5.07, -.19],
  ['Main bedroom', 0, 8.51, 5.24, 6.18, 2.66, 6.81, 3.84, -.16],
  ['Dressing room', 0, 4.59, .72, 7.34, .72, 4.53, .63, -.09],
  ['Ensuite', 0, 3.36, 2.47, 2.72, 5.47, 2.85, 3.24, -.22],
  ['Workshop', 0, -2.43, -4.53, -10.17, 1.83, -10.75, -2.65, .1],
  ['Utility', 0, .68, .83, 1.32, 3.43, .91, 1.72, -.24],
  ['WC', 0, .39, 5.43, 1.32, 4.67, .82, 5.19, -.38],
  ['Office', 1, .68, 1.73, 5.51, 3.56, 4.69, 3.2, -.115],
  ['Upper hall', 1, -1.21, .59, -9.54, .27, -6.98, .51, -.105],
  ['Media room', 1, -1.57, 2.22, -5.09, 4.09, -4.21, 3.74, -.139],
  ['Gym', 1, -8.11, 2.33, -11.76, 4.39, -10.43, 3.77, -.175],
  ['Porch', 2, 25.63, -6.83, 18.77, -.63, 21, -.96, .084],
  ['Garden', 2, 26.54, 15.41, 11.16, 3.79, 15.41, 7.08, .1],
  ['Approach', 2, -25.81, -18.42, -5.25, -4.33, -15.5, -7.04, .097],
].map(([name, level, x, z, lookX, lookZ, pinX, pinZ, pitch], id) => ({
  id, name, level, x, z, pinX, pinZ, pitch, yaw: Math.atan2(x - lookX, z - lookZ),
}));

export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const tuning = {
  walkMps: 1.65, briskMps: 3.2,
  accelerateSeconds: .09, brakeSeconds: .06, reverseSeconds: .045,
  stickTravelRatio: .32, stickDeadZoneRatio: .15, stickPower: 1.5,
  dragThresholdPx: 4, lookRadPerScreen: 3.64, maxRadPerPx: .0065, maxPitchRad: 1.39,
  arrivalMeters: .025, arrivalRatePerSecond: 7,
};

// Accelerate in camera space so turning the head never lags the mouse or
// makes forward input drift sideways. Integrate the ramp and any time left
// at full speed separately, including when a short stop ends mid-step.
export function stride(velocity, right, forward, fast, dt) {
  const speed = fast ? tuning.briskMps : tuning.walkMps;
  const scale = speed / Math.max(1, Math.hypot(right, forward));
  const r = velocity.right, f = velocity.forward;
  const dr = right * scale - r, df = forward * scale - f;
  const seconds = !right && !forward ? tuning.brakeSeconds :
    right * r + forward * f < 0 ? tuning.reverseSeconds : tuning.accelerateSeconds;
  const ramp = seconds * Math.hypot(dr, df) / speed;
  velocity.right = ramp > dt ? r + dr * dt / ramp : right * scale;
  velocity.forward = ramp > dt ? f + df * dt / ramp : forward * scale;
  const half = Math.min(dt, ramp) / 2;
  return {
    right: r * half + velocity.right * (dt - half),
    forward: f * half + velocity.forward * (dt - half),
  };
}

const height = 3.422;
const radius = .18;

// Jambs, glazing, joinery and furniture footprints. Leave the open door
// clearances intact rather than colliding against the wall bounding boxes.
const stairs = [
  [8.97, .1, 9.06, 4.7], [10.11, .18, 10.2, 4.7],
  [-1.05, 1.09, -1, 4.78], [-.2, 1.09, -.11, 4.78],
];
const ground = [
  [-20.05,-6,-19.86,6], [-20,-6,.72,-5.81], [1.61,-6,19.7,-5.81],
  [-20,5.81,19.7,6], [19.51,-6,19.7,-3.76], [19.51,-2.45,19.7,-1.57],
  [18.76,-1.76,19.96,-1.5], [18.76,-.53,18.95,.11], [18.76,0,20.05,.11],
  [19.51,.11,20.05,6.36], [18.79,6,20,6.36], [.72,-6.91,.77,-6],
  [19.01,.11,19.51,4.31], [18.74,4.81,19.28,5.35], [18.13,.32,18.71,.87],
  [14.52,.13,17.5,1.09], [14.52,1.09,15.53,4.83], [16.24,2.06,17.25,3.05],
  [16.25,3.07,16.86,3.77], [14.86,5.13,15.14,5.37], [11.41,1.29,13.05,4.49],
  [7.62,-5.81,19.51,-5.14], [12.51,-3.96,18.14,-2.76], [15.31,-2.76,17.99,-2.39],
  [9.92,-3.96,11.36,-1.76], [7.62,-5.16,8.23,-2.35], [7.62,-2.36,9.97,-1.76],
  [7.53,-5.81,7.62,-1.76], [5.55,-5.78,7.5,-4.11], [5.55,-3.23,7.5,-1.79],
  [3.48,-5.81,4.2,-2.66], [4.13,-2.75,4.22,-2.56], [4.13,-1.86,4.22,-1.76],
  [1.79,-5.81,1.88,-1.66], [2.98,-3.72,3.48,-2.66], [2.93,-4.35,3.48,-3.99],
  [-.11,-5.81,.54,-1.76], [-.11,-1.76,.64,-1.67], [1.88,-1.76,1.98,-1.67],
  [2.83,-1.76,4.32,-1.67], [5.17,-1.76,11.31,-1.67], [2.8,-2.63,2.85,-1.76],
  [4.3,-2.63,4.35,-1.76], [3.95,-.48,4,.39], [-.11,-1.58,.76,-1.54],
  [-.11,4.84,.76,4.89], [-.93,1.04,-.2,1.09], [4.51,-5.46,4.83,-5.16],
  [4.27,5.05,4.59,5.37], [2.13,-4.295,3.05,-4.27], [1.9,1.73,2.99,1.75],
  [-.11,-.42,3.18,.27], [3.18,-.57,3.97,-.48], [4.82,-.57,9.06,-.48],
  [3.18,-.48,3.87,2.01], [5.02,-.48,8.97,.17], [5.02,1.27,7.92,2.01],
  [5.05,2.06,7.85,2.43], [5.55,2.43,7.35,4.06], [8.97,-.48,9.06,5.81],
  [3.83,1.92,3.92,2.14], [3.83,2.98,3.92,5.81], [3.92,2.97,4.8,3.02],
  [1.79,.27,1.88,5.81], [1.88,1.92,2.43,2.01], [1.88,2.01,2.38,3.86],
  [1.88,4.13,2.43,4.49], [2.03,4.96,3.68,5.71], [-.11,4.22,1.79,4.31],
  [-.11,4.31,.89,4.76], [1.16,4.31,1.52,4.86], [-.11,3.62,1.79,4.22],
  [1.19,.27,1.79,3.62], [-.2,-5.81,-.11,-1.56],
  [-.2,-.714,-.11,.37], [-.2,1.07,-.11,4.86], [-.2,5.71,-.11,5.81],
  [-13.39,1.04,-12.68,5.81], [-8.53,1.12,-7.83,5.81], [-3.66,1.12,-2.96,5.81],
  [-9.13,1.12,-8.53,5.81], [-4.26,1.12,-3.66,5.81], [-13.31,5.21,-3.65,5.81],
  [9.06,4.7,10.11,4.79], [-1,1.03,-.2,1.11],
  [-13.39,-.04,-13.29,.06], [-3.66,-.04,-3.55,.06], [-9.72,-.04,-7.23,1.13],
  ...stairs,
];
const upper = [
  [-14,-.2,10.3,0], [-14,5.81,10.3,6], [-14,0,-13.3,6], [10.11,0,10.32,6],
  [-1.09,4.78,-.11,5.81], [8.97,0,10.11,.1], [-.2,0,-.11,.15], [-.2,1,-.11,5.81],
  [.99,0,7.99,.45], [1.67,3.35,4.53,4.29], [4.97,3.35,7.83,4.29],
  [2.76,2.48,3.42,3.35], [6.06,2.48,6.74,3.35], [8.11,4.72,8.55,5.11],
  [.33,4.75,.78,5.21], [-13.3,1.12,-8.39,1.21], [-7.54,1.12,-2.24,1.21],
  [-1.39,1.12,-1,1.21], [-1.09,1.21,-1,5.81], [-7.19,1.21,-7.1,5.81],
  [-.11,.13,.76,.18], [-7.57,1.21,-7.52,2.09], [-1.42,1.21,-1.37,2.09],
  [-13.3,1.21,-8.54,1.81], [-7.1,1.21,-2.49,1.81], [-12.65,3.15,-11.81,5.14],
  [-11.33,3.15,-10.49,5.14], [-8.4,4.61,-7.78,5.29], [-3.55,2.28,-2.33,5.1],
  [-5.18,3.14,-4.05,4.28], [-7.1,1.94,-6.62,5.55], ...stairs,
];

// Both flights are continuous ramps between the centres of the end treads.
export function rise(x, z, storey) {
  if (x > 9 && x < 10.17 && z >= .1 && z <= 4.71) return clamp((z + .05) / 4.75, 0, 1);
  if (x > -1.04 && x < -.16 && z >= 1.08 && z <= 4.8) return clamp((4.85 - z) / 3.73, 0, 1);
  return storey;
}
export function floorY(x, z, storey) {
  const yard = Math.max(Math.abs(z) - 6, x - 19.84, -20.05 - x);
  return rise(x, z, storey) * height - .15 * clamp(yard * 1.65, 0, 1);
}

export function roomAt(x, z, storey) {
  const r = rise(x, z, storey);
  if (r > 0 && r < 1) return { name: 'Stairs', level: storey, id: storey ? 14 : 1 };
  if (storey) return places[x > -.15 ? 14 : z < 1.17 ? 15 : x > -7.14 ? 16 : 17];
  if (z < -5.93 || z > 5.94 || x < -19.96 || x > 19.61 || (x > 18.85 && z > -1.65 && z < 0)) {
    return places[z > .05 ? 19 : x > 13 ? 18 : 20];
  }
  if (x < -.15) return places[11];
  if (z < -1.715) return places[x < 1.84 ? 7 : x < 3.55 ? 6 : x < 7.58 ? 5 : x < 10.57 ? 3 : 2];
  if (x > 9.02) return places[x > 13.89 ? 0 : 1];
  if (z < -.526) return places[4];
  if (x < 1.83) return places[z > 4.27 ? 13 : z > .2 ? 12 : 7];
  if (x < 3.87) return places[z < .2 ? 7 : 10];
  return places[z < 1.96 ? 9 : 8];
}

// Search only when a floor tap is obstructed, e.g. by the return of the
// sofa. A short local flood, followed by straightening, avoids zigzags.
export function route(p, hit) {
  const spacing = .16;
  const clear = (from, to) => {
    const test = { x: from.x, z: from.z, storey: p.storey };
    move(test, to.x - from.x, to.z - from.z);
    return Math.hypot(test.x - to.x, test.z - to.z) < .005;
  };
  if (clear(p, hit)) return [hit];
  const grid = p.storey ? upper : ground;
  const xmin = Math.min(p.x, hit.x) - 3, xmax = Math.max(p.x, hit.x) + 3;
  const zmin = Math.min(p.z, hit.z) - 3, zmax = Math.max(p.z, hit.z) + 3;
  const queue = [{ x: p.x, z: p.z, i: 0, j: 0 }];
  const seen = new Set([0]);
  let best = queue[0], distance = Math.hypot(hit.x - p.x, hit.z - p.z);
  for (let k = 0; k < queue.length && k < 9000; k++) {
    const prev = queue[k];
    const d = Math.hypot(hit.x - prev.x, hit.z - prev.z);
    if (d < distance) { distance = d; best = prev; }
    if (distance <= spacing) break;
    for (const [i,j] of [[prev.i+1,prev.j],[prev.i-1,prev.j],[prev.i,prev.j+1],[prev.i,prev.j-1]]) {
      const key = i * 1024 + j;
      if (seen.has(key)) continue;
      seen.add(key);
      const x = p.x + i * spacing, z = p.z + j * spacing;
      if (x < xmin || x > xmax || z < zmin || z > zmax || Math.abs(x) > 32 || Math.abs(z) > 21) continue;
      if (grid.some(([l,t,r,b]) => x >= l-radius && x <= r+radius && z >= t-radius && z <= b+radius)) continue;
      queue.push({ x, z, i, j, prev });
    }
  }
  const points = [];
  if (distance <= spacing && clear(best, hit)) points.push(hit);
  for (let node = best; node.prev; node = node.prev) {
    if (!points.length || !clear(node.prev, points.at(-1))) points.push(node);
  }
  return points.reverse();
}

// Resolve a circle against each nearby footprint, keeping the tangential
// component. Sub-step so even a fast walk cannot tunnel through a thin rail.
export function move(p, dx, dz) {
  const count = Math.ceil(Math.hypot(dx, dz) / .064);
  for (let step = 0; step < count; step++) {
    let x = clamp(p.x + dx / count, -32, 32);
    let z = clamp(p.z + dz / count, -21, 21);
    for (const [x0,z0,x1,z1] of p.storey ? upper : ground) {
      if (x < x0-radius || z < z0-radius || x > x1+radius || z > z1+radius) continue;
      const vx = x - clamp(x, x0, x1), vz = z - clamp(z, z0, z1);
      const dist = Math.hypot(vx, vz);
      if (dist === 0) return;
      if (dist < radius) {
        x += vx * (radius / dist - 1);
        z += vz * (radius / dist - 1);
      }
    }
    p.x = x;
    p.z = z;
    p.storey = Math.round(rise(x, z, p.storey));
  }
}
