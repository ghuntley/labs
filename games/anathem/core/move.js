// Locomotion shared by the campaign and the arena.
import { T, FEEL } from './tuning.js';
import { turn } from './util.js';

export const emptyInput = () => ({ x: 0, z: 0, sprint: false, act: false, dash: false, p1: false, p2: false });

export function body(x, z, yaw = Math.PI, kind = 'ground') {
  return { x, z, vx: 0, vz: 0, yaw, speed: 0, kind, stam: T.staminaMax, rest: 0, tired: false, dashT: 0, dashCd: 0, dx: 0, dz: 1, buf: 0, kx: 0, kz: 0, mercy: 0, boost: 1, cap: 0, sprinting: false, stepD: 0 };
}

// Returns a list of events: 'dash', 'refuse', 'step'.
export function move(b, inp, dt, collide, out = []) {
  let ix = inp.x, iz = inp.z; const m = Math.hypot(ix, iz);
  if (m > 1) { ix /= m; iz /= m; }
  const drift = b.kind === 'drift', ice = b.kind === 'ice';

  b.dashCd = Math.max(0, b.dashCd - dt); b.mercy = Math.max(0, b.mercy - dt);
  if (inp.dash && FEEL.dash) {
    if (b.dashCd <= 0) startDash(b, ix, iz, m, out);
    else if (FEEL.buffer && b.dashCd <= T.inputBufferMs / 1000) b.buf = T.inputBufferMs / 1000;
    else out.push('refuse');
  } else if (b.buf > 0) { b.buf -= dt; if (b.dashCd <= 0) { b.buf = 0; startDash(b, ix, iz, m, out); } }

  let want = inp.sprint && m > 0.3 && !b.tired && !b.cap;
  if (want) { b.stam -= T.sprintDrainPerS * dt; b.rest = T.staminaDelayS; if (b.stam <= 0) { b.stam = 0; b.tired = true; want = false; } }
  else if ((b.rest -= dt) <= 0) { b.stam = Math.min(T.staminaMax, b.stam + T.staminaRegenPerS * dt); if (b.stam > 30) b.tired = false; }
  b.sprinting = want;

  if (b.dashT > 0) {
    b.dashT -= dt; b.vx = b.dx * T.dashSpeedMps; b.vz = b.dz * T.dashSpeedMps;
    if (b.dashT <= 0) { const k = (T.runSpeedMps + (T.dashSpeedMps - T.runSpeedMps) * T.dashCarry * 0.5) / T.dashSpeedMps; b.vx *= k; b.vz *= k; }
  } else {
    const top = (b.cap || (drift ? T.driftSpeedMps * (want ? 1.3 : 1) : want ? T.sprintSpeedMps : T.runSpeedMps)) * b.boost;
    const tx = ix * top, tz = iz * top;
    let ex = tx - b.vx, ez = tz - b.vz; const e = Math.hypot(ex, ez);
    if (e > 1e-6) {
      const acc = drift ? T.driftAccelTimeS : ice ? T.iceAccelTimeS : T.accelTimeS, stop = drift ? T.driftStopTimeS : ice ? T.iceStopTimeS : T.stopTimeS;
      const cur = Math.hypot(b.vx, b.vz);
      let rate = T.runSpeedMps / (m > 0.05 ? acc : stop);
      if (m > 0.05 && cur > 0.5 && (b.vx * ix + b.vz * iz) < 0) rate *= T.turnBoost;
      if (cur > top + 0.2 && m > 0.05 && (b.vx * ix + b.vz * iz) > 0) rate = T.runSpeedMps / 0.5; // excess speed bleeds off
      const s = Math.min(1, rate * dt / e); b.vx += ex * s; b.vz += ez * s;
    }
  }
  const ox = b.x, oz = b.z;
  b.x += (b.vx + b.kx) * dt; b.z += (b.vz + b.kz) * dt;
  const kd = Math.exp(-8 * dt); b.kx *= kd; b.kz *= kd;
  const px = b.x, pz = b.z; collide(b);
  // drop the velocity that went into a wall so the body slides
  const cx = b.x - px, cz = b.z - pz, c = Math.hypot(cx, cz);
  if (c > 1e-6) { const nx = cx / c, nz = cz / c, d = b.vx * nx + b.vz * nz; if (d < 0) { b.vx -= nx * d; b.vz -= nz * d; } }
  b.speed = Math.hypot(b.x - ox, b.z - oz) / dt;
  if (m > 0.1 || b.dashT > 0) b.yaw = turn(b.yaw, b.dashT > 0 ? Math.atan2(b.dx, b.dz) : Math.atan2(ix, iz), b.dashT > 0 ? 30 : T.turnRate, dt);
  b.stepD += b.speed * dt;
  const stride = b.speed > 3 ? 1.9 : 1.1;
  if (b.stepD > stride) { b.stepD = 0; if (!drift) out.push('step'); }
  return out;
}
function startDash(b, ix, iz, m, out) {
  if (m > 0.1) { const l = Math.hypot(ix, iz); b.dx = ix / l; b.dz = iz / l; } else { b.dx = Math.sin(b.yaw); b.dz = Math.cos(b.yaw); }
  b.dashT = T.dashTimeS; b.dashCd = T.dashCooldownS; out.push('dash');
}
export function knock(b, fx, fz, k = T.knockMps) {
  if (b.mercy > 0 || b.dashT > 0) return false;
  let dx = b.x - fx, dz = b.z - fz; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
  b.kx = dx * k; b.kz = dz * k; b.vx *= 0.3; b.vz *= 0.3; b.mercy = FEEL.mercy ? T.mercyS : 0.1; return true;
}
export function halt(b) { b.vx = b.vz = b.kx = b.kz = b.speed = 0; b.dashT = 0; b.buf = 0; b.sprinting = false; }

// A walker that follows nav paths.
export function walker(x, z, yaw = 0) { return { x, z, yaw, speed: 0, path: null, goal: null, wait: 0 }; }
export function goTo(w, L, x, z) { w.goal = { x, z }; w.path = L.nav.path(w.x, w.z, x, z); }
export function follow(w, sp, dt) {
  if (!w.path || !w.path.length) { w.speed = 0; return true; }
  let left = sp * dt; w.speed = sp;
  while (left > 0 && w.path.length) {
    const t = w.path[0], dx = t.x - w.x, dz = t.z - w.z, d = Math.hypot(dx, dz);
    if (d > 0.01) w.yaw = turn(w.yaw, Math.atan2(dx, dz), 10, dt);
    if (d <= left) { w.x = t.x; w.z = t.z; left -= d; w.path.shift(); } else { w.x += dx / d * left; w.z += dz / d * left; left = 0; }
  }
  if (!w.path.length) { w.path = null; w.speed = 0; return true; }
  return false;
}
export const pathLen = (a, path) => { let n = 0, c = a; for (const p of path) { n += Math.hypot(p.x - c.x, p.z - c.z); c = p; } return n; };
