// Camera direction and hero pose for the title screen.
import { districtX } from './world.js';

// The hero hangs large in the right of frame (or top, in portrait)
// while the street carries on behind.
export function titleShot(v, t, out) {
  const cam = v.cam, asp = cam.aspect, ox = districtX(out.district ?? 0);
  const tall = asp < 1, short = !tall && v.h < 520;
  const sway = Math.sin(t * 0.25) * 0.6 * v.comfort.motion;
  cam.fov = tall ? 55 : 38;
  cam.position.set(ox - 3 + sway, 3.4 + Math.sin(t * 0.4) * 0.1, 13.5);
  v.look.set(ox + (tall ? -1.5 : 0.5) + sway * 0.5, tall ? 4.6 : 3.9, 0);
  cam.up.set(0, 1, 0); cam.lookAt(v.look); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  // Place the bird at a fixed screen anchor.
  const ax = tall ? 0.52 : short ? 0.87 : 0.7, ay = tall ? 0.26 : short ? 0.3 : 0.47, d = tall ? 6.4 : short ? 8 : 4.6;
  const p = v.v.set(ax * 2 - 1, 1 - ay * 2, 0.5).unproject(cam).sub(cam.position).normalize();
  out.x = cam.position.x + p.x * d + Math.sin(t * 0.6) * 0.12; out.y = cam.position.y + p.y * d + Math.sin(t * 1.3) * 0.1; out.z = cam.position.z + p.z * d;
  out.turn = Math.atan2(-p.x, -p.z); // yaw that squares the bird to this view ray
  return out;
}

// A banked glide toward the menu, broken up by bursts of flapping and a carol.
export function titlePose(t, out = {}, turn = 0) {
  const cyc = t % 8, burst = Math.max(0, Math.sin(Math.min(1, cyc / 2.2) * Math.PI));
  const call = cyc > 4.5 && cyc < 5.5;
  return Object.assign(out, {
    dir: -1, mode: 'glide', fold: 0, wind: 7, spread: 0.7,
    yaw: turn - 2.68 + Math.sin(t * 0.45) * 0.12,
    pitch: -0.18 + burst * 0.3 + Math.sin(t * 1.3) * 0.06,
    roll: -0.68 + burst * 0.15 + Math.sin(t * 0.6) * 0.08,
    flap: 0.12 + burst * 0.6, lift: 0.42 - burst * 0.25, rate: 11,
    beak: call ? 0.5 + Math.sin(t * 30) * 0.4 : 0.08,
    look: call ? 0.35 : 0,
    headYaw: 0.3 + Math.sin(t * 0.7) * 0.3,
    legs: 0.15 + burst * 0.5,
  });
}
