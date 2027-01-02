// Cheap rigid bodies for debris: boxes that tumble, bounce off the ground and come to rest. Pure logic.
import { FX_TUNE as T } from './tuning.js';

export function body(p, half, v = [0, 0, 0], w = [0, 0, 0]) {
  return { x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], qx: 0, qy: 0, qz: 0, qw: 1, wx: w[0], wy: w[1], wz: w[2],
    hx: half[0], hy: half[1], hz: half[2], age: 0, still: 0, rest: false, floor: -1e9, scale: 1, life: T.restSec, hits: 0, g: 1, drag: 0.1 };
}

// Half height of the rotated box along world Y.
export function reachY(b) {
  const { qx: x, qy: y, qz: z, qw: w } = b;
  return Math.abs(2 * (x * y + w * z)) * b.hx + Math.abs(1 - 2 * (x * x + z * z)) * b.hy + Math.abs(2 * (y * z - w * x)) * b.hz;
}

export function setQuat(b, x, y, z, w) { b.qx = x; b.qy = y; b.qz = z; b.qw = w; }

// Advances one body. ground(x, y, z) gives the floor height. Returns the impact speed on a hard landing, else 0.
export function stepBody(b, dt, ground) {
  b.age += dt;
  if (b.age > b.life) b.scale = Math.max(0, 1 - (b.age - b.life) / T.sinkSec);
  if (b.rest) return 0;
  const k = Math.exp(-b.drag * dt);
  b.vx *= k; b.vz *= k; b.vy = b.vy * k - T.gravity * b.g * dt;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  // integrate spin
  const hx = b.wx * dt * 0.5, hy = b.wy * dt * 0.5, hz = b.wz * dt * 0.5, { qx, qy, qz, qw } = b;
  let x = qx + hx * qw + hy * qz - hz * qy, y = qy + hy * qw + hz * qx - hx * qz, z = qz + hz * qw + hx * qy - hy * qx, w = qw - hx * qx - hy * qy - hz * qz;
  const l = Math.hypot(x, y, z, w) || 1; b.qx = x / l; b.qy = y / l; b.qz = z / l; b.qw = w / l;

  const ext = reachY(b) * 0.85;
  if (ground && (b.vy < 0 || b.floor < -1e8)) { const g = ground(b.x, b.y + ext, b.z); b.floor = g === null || g === undefined ? -1e9 : g; }
  let hit = 0;
  if (b.y - ext < b.floor) {
    b.y = b.floor + ext;
    if (b.vy < 0) {
      const sp = -b.vy;
      if (sp > 2.5) { hit = sp; b.hits++; }
      b.vy = sp > 1.2 ? sp * T.bounce : 0;
      const f = sp > 1.2 ? 1 - T.friction * 0.5 : Math.exp(-8 * dt);
      b.vx *= f; b.vz *= f;
      const s = sp > 1.2 ? 0.55 : Math.exp(-10 * dt);
      b.wx *= s; b.wy *= s; b.wz *= s;
    }
    settle(b, dt);
    if (Math.abs(b.vy) < 0.5 && Math.hypot(b.vx, b.vz) < 0.4) { b.still += dt; if (b.still > 0.25) { b.rest = true; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; } }
  }
  if (b.age > 6) b.rest = true;
  return hit;
}

// Tip a resting box toward lying on its broadest face.
function settle(b, dt) {
  const { qx: x, qy: y, qz: z, qw: w } = b;
  // world direction of the thinnest local axis
  let ax, ay, az;
  if (b.hx <= b.hy && b.hx <= b.hz) { ax = 1 - 2 * (y * y + z * z); ay = 2 * (x * y + w * z); az = 2 * (x * z - w * y); }
  else if (b.hy <= b.hz) { ax = 2 * (x * y - w * z); ay = 1 - 2 * (x * x + z * z); az = 2 * (y * z + w * x); }
  else { ax = 2 * (x * z + w * y); ay = 2 * (y * z - w * x); az = 1 - 2 * (x * x + y * y); }
  const s = ay < 0 ? -1 : 1, k = 30 * dt * s;
  // torque = axis x up
  b.wx += -az * k; b.wz += ax * k;
}
