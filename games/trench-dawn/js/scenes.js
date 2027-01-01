// Staged moments of the real simulation, seen from outside the sentry's
// head: the title backdrop, the closing shot and trailer coverage.
import * as THREE from 'three';
import { Watch } from './sim.js';
import { L, alongRoute, groundY } from './layout.js';
import { frontAt } from './gfx/world.js';
import { lerp, smooth } from './rng.js';

export const look = (pos, at, fov, roll = 0) => {
  const d = new THREE.Vector3().subVectors(at, pos);
  return { pos: pos.clone(), yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)), fov, roll };
};
export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// Put the sentry's body where the simulation says he is.
export function poseSelf(view) {
  view.showSelf = true;
  view.poseSelf = (me, dt) => {
    const w = view.w, p = w.p, o = view.selfPose;
    let x = 0.75, y = L.stepY, z = frontAt(0.75) + 0.36, yaw = 0.12, pose = p.up ? 'watch' : 'crouch';
    if (w.out) {
      const q = alongRoute(w.route, w.out.s); x = q.x; z = q.z; y = groundY(x, z);
      yaw = Math.atan2(-q.dx, -q.dz) + (w.out.phase === 'back' ? Math.PI : 0);
      pose = w.out.drag ? 'drag' : Math.abs(w.out.speed) > 0.2 ? 'crawl' : w.out.phase === 'reach' ? 'kneel' : 'prone';
      if (w.out.drag) yaw += Math.PI;
    } else if (!p.up) { y = L.floorY; z = -0.55; pose = 'cower'; x = 0.9; yaw = 0.6; }
    if (o) ({ x = x, y = y, z = z, yaw = yaw, pose = pose } = o);
    me.root.position.set(x, y, z); me.root.rotation.y = yaw;
    me.mask.visible = p.mask; me.rifle.visible = !w.out && !(o?.noRifle);
    const t = view.time;
    me.pose(pose, dt, me.cur ? 6 : Infinity, q => {
      q.spine[0] += Math.sin(t * 1.8) * 0.015;
      if (pose === 'watch') q.head[1] += Math.sin(t * 0.35) * 0.35;
      if (pose === 'crawl') { const s = Math.sin(view.crawlPh); q.fL = [-0.28, 0.2 + Math.max(0, s) * 0.25, -0.03]; q.fR = [0.28, 0.2 + Math.max(0, -s) * 0.25, -0.03]; q.rp[1] += s * 0.06; }
      if (pose === 'drag') { const s = Math.sin(view.crawlPh); q.fL[2] += s * 0.2; q.fR[2] -= s * 0.2; }
      if (view.kickP > 0.01 && pose === 'aim') q.rp[2] += view.kickP * 0.06;
      return q;
    });
  };
}
// Frame the sentry on the fire step from behind his right shoulder, with
// `off` radians of the trench and the wire opening to his left.
const POST_X = 0.6, postZ = () => frontAt(POST_X) + 0.36;
function overShoulder(pos, off, lift, fov) {
  const yaw = Math.atan2(-(POST_X - pos.x), -(postZ() - pos.z)) + off;
  return look(pos, v3(pos.x - Math.sin(yaw) * 5, pos.y + lift, pos.z - Math.cos(yaw) * 5), fov);
}
export function clearCine(view) { view.cine = null; view.showSelf = false; view.poseSelf = null; view.selfPose = null; view.forceDawn = undefined; view.cast.you.cur = null; view.zoom = 1; }

// A quiet stretch of night behind the title.
export function titleScene(view) {
  const w = new Watch({ seed: 1917, calm: true });
  w.p.up = true; w.p.stance = 1; w.water = 0.45;
  view.bind(w); clearCine(view); poseSelf(view);
  view.selfPose = { x: POST_X, y: L.stepY, z: postZ(), yaw: 0.15, pose: 'aim' };
  let t = 0, nextFlare = 13, nextGun = 6;
  w.addFlare(-8, -40, 'left', { power: 0.8, burn: 12 }).t = 1.6;
  view.cine = (v, dt) => {
    t += dt;
    const portrait = v.cam.aspect < 1;
    const drift = Math.sin(t * 0.05) * v.prefs.motion;
    const pos = v3(1.7 + drift * 0.2, 0.2 + Math.sin(t * 0.07) * 0.03 * v.prefs.motion, 1.1);
    return portrait ? overShoulder(pos, 0, -2.8, 75) : overShoulder(pos, 0.36, 0.1, 55);
  };
  return {
    w,
    update(dt) {
      nextFlare -= dt; nextGun -= dt;
      w.stepFlareOnly(dt); w.rain = 0.8;
      if (nextFlare <= 0) { nextFlare = 15; w.addFlare(-4 - Math.random() * 12, -40, 'left', { power: 0.8, burn: 12 }); }
      if (nextGun <= 0) { nextGun = 8 + Math.random() * 10; const x = -50 - Math.random() * 30, z = -45 - Math.random() * 25; w.emit('burst', { x, y: groundY(x, z), z, big: 1.3 }); }
    },
  };
}

// Closing shot: pull away from the post.
export function endScene(view, w) {
  poseSelf(view);
  const won = w.over.won; let t = 0;
  if (won) { view.selfPose = { x: POST_X, y: L.stepY, z: postZ(), yaw: -0.3, pose: 'watch' }; w.p.mask = false; for (const m of Object.values(w.men)) m.mask = false; }
  else view.selfPose = { x: 0.6, y: L.floorY + Math.max(0, w.water * 0.85 - 0.2), z: -0.5, yaw: 2.6, pose: w.over.why === 'broken' ? 'slump' : 'propped', noRifle: true };
  view.cast.you.cur = null;
  view.cine = (v, dt) => {
    t += dt; const k = smooth(0, 14, t), portrait = v.cam.aspect < 1;
    if (won) return overShoulder(v3(lerp(1.7, 1.9, k), lerp(0.2, 1.1, k), lerp(1.1, 2.0, k)), portrait ? 0 : lerp(0.36, 0.42, k), portrait ? lerp(-1.2, -0.8, k) : lerp(0.1, -0.2, k), portrait ? 75 : 55);
    return look(v3(lerp(-1.2, -1.9, k), lerp(-0.5, 0.3, k), lerp(0.5, 1.0, k)), v3(0.8, -1.1, -0.6), portrait ? 72 : 55);
  };
}
