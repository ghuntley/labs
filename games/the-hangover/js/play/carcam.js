// Cameras for driving: a low, long-lens chase like a camera car, and mounts for talk in the cabin.
import { P, FEEL } from './tuning.js';
import { clamp, mix, follow, followAngle, wrapAngle, offset, sub, unit, length, along, dist } from '../core/math.js';

// Critically damped spring. s = { x, v }.
function spring(s, to, rate, dt) {
  if (!dt) return s.x;
  const w = rate, e = Math.exp(-w * dt), d = s.x - to, t = (s.v + w * d) * dt;
  s.v = (s.v - w * t) * e; s.x = to + (d + t) * e; return s.x;
}

// o: { road, roadH, dist, up, blend, watch }
export function chaseCam(g, car, top, o = {}) {
  const road = o.road, L = car.size[2], H = car.size[1];
  let yaw = car.heading, t = 0, last = car.speed, x = car.pos[0], z = car.pos[2], reach = 1;
  const S = v => ({ x: v, v: 0 });
  const pull = S(0), lean = S(0), pace = S(clamp(Math.abs(car.speed) / top)), tuck = S(0), lift = S(0);
  // Sit toward the middle of the road, so that the car holds one side of the frame and the lanes ahead stay open.
  const flip = road && Math.cos(o.roadH) > 0 ? -1 : 1;
  const side = road ? (car.pos[0] * flip >= 0 ? -1 : 1) : 0;

  const fn = (c, dt) => {
    const motion = g.opts.motion ?? 1, sp = Math.abs(car.speed), tall = g.aspect < 1;
    const jump = !dt || Math.hypot(car.pos[0] - x, car.pos[2] - z) > 30;
    if (jump) { x = car.pos[0]; last = car.speed; pull.x = pull.v = 0; }
    t += dt; z = car.pos[2];
    const k = spring(pace, clamp(sp / Math.max(top, 24)), 2.5, dt);
    const acc = dt ? clamp((car.speed - last) / dt, -25, 15) : 0; last = car.speed;
    const stretch = spring(pull, clamp(acc / 10, -1, 1) * motion, 4, dt);
    const turn = spring(lean, car.steer * clamp(sp / 15), 3.5, dt);

    // On a road the camera holds the road's line and lets the car swing across it.
    const onRoad = road && Math.abs(wrapAngle(car.heading - o.roadH)) < 0.9;
    const want = onRoad ? o.roadH + wrapAngle(car.heading - o.roadH) * P.driveCamFollow : car.heading;
    yaw = jump ? want : followAngle(yaw, want, onRoad ? P.driveCamLag * 0.6 : P.driveCamLag, dt);
    x = onRoad && !jump ? follow(x, car.pos[0], P.driveCamSlide, dt) : car.pos[0];
    const base = [x, car.pos[1], car.pos[2]];

    const D = (o.dist || (road ? P.driveCamDistM : P.driveCamFreeDistM)) + (L - 4.9) * 0.8 + k * P.driveCamPullM + stretch * P.driveCamStretchM + (tall ? 3.5 : 0);
    let up = (o.up || (road ? P.driveCamHeightM : P.driveCamFreeHeightM)) + (H - 1.45) * 0.9 + k * 0.1 + (tall ? 1.2 : 0);
    const drift = (Math.sin(t * 0.23) * 0.6 + Math.sin(t * 0.41 + 1.3) * 0.4) * P.driveCamDriftM * motion;
    // Near the far edge of the road the offset eases off.
    const room = road ? clamp(1 + (car.pos[0] * flip * -side) / (road.width / 2), 0.3, 1) : 0;
    let across = tall ? 0 : side * P.driveCamSideM * room + drift + turn * 0.4;

    // Keep other vehicles out from between the lens and the car.
    let block = 0, over = 0;
    if (onRoad) {
      const camX = x + across * flip;
      for (const v of g.things.values()) {
        if (v === car || !v.vehicle || !v.visible || v.gone) continue;
        const back = (v.pos[2] - car.pos[2]) * flip, half = v.size[2] / 2;
        const w = v.size[0] / 2 + 0.5;
        // Tall vehicles alongside crowd the frame.
        if (v.size[1] > 2.5 && back > -half - 12 && back - half < D && (v.pos[0] - car.pos[0]) * flip * side > 0 && Math.abs(v.pos[0] - car.pos[0]) < 6) block = 1;
        if (back < -half || back - half > D + 4) continue;
        if (Math.abs(v.pos[0] - camX) < w && Math.abs(v.pos[0] - car.pos[0]) > 1.2) block = 1;
        else if (Math.abs(v.pos[0] - car.pos[0]) < w + 0.4 && back > 1) over = Math.max(over, v.size[1] + 1.2);
      }
    }
    across *= 1 - spring(tuck, block, block ? 5 : 1.5, dt);
    up = Math.max(up, spring(lift, Math.min(over, 4.5), over ? 5 : 1.5, dt));

    let pos = offset(base, yaw, across, up, -D);
    if (!road) {
      const from = [car.pos[0], car.pos[1] + H + 0.3, car.pos[2]], d = sub(pos, from), l = length(d);
      const hit = g.world.ray(from, unit(d), l + 0.3), r = hit ? clamp((hit.t - 0.3) / l, 0.35, 1) : 1;
      reach = jump || r < reach ? r : follow(reach, r, 2, dt);
      pos = along(from, unit(d), l * reach);
    }
    const look = offset(base, yaw, across * 0.45 - turn * 0.8, (road ? P.driveCamLookM : 1.1) + (H - 1.45) * 0.6, road ? P.driveCamAheadM : 6);
    if (o.watch && !o.watch.gone && onRoad && dist(o.watch.pos, car.pos) < 120) look[0] = mix(look[0], o.watch.pos[0], 0.12);
    // Road buzz.
    const buzz = P.driveCamBuzzM * k * k * motion;
    if (buzz > 0) { pos[1] += (Math.sin(t * 23) * 0.5 + Math.sin(t * 37.3 + 1) * 0.3 + Math.sin(t * 7.1) * 0.6) * buzz; look[1] += Math.sin(t * 19 + 2) * buzz * 1.5; look[0] += Math.sin(t * 13.7) * buzz; }

    c.pos = pos; c.look = look;
    c.fov = (road ? P.driveFovDeg : P.driveFreeFovDeg) + (FEEL.speedFov ? (k * P.driveFovGain + Math.max(0, stretch) * 1.5) * motion : 0);
    c.roll = -turn * 0.015 * k * motion;
    c.focusAt = dist(pos, car.pos) + 1; c.blur = P.driveCamBlur;
  };
  g.cam.manual(fn, o.blend || 0, { roam: true });
  return fn;
}

// ---------------------------------------------------------------- in the cabin
const riders = (g, car) => [...g.actors.values()].filter(a => a.ride?.host === car && !a.creature && a.visible);
const openTop = car => car.model === 'classic' && /topdown|ruined/.test(car.state);

// A mount at `rel` that holds `h` metres around `e`, placing it `sx` across the frame.
function aim(g, rel, e, h, sx, blur = 0.5) {
  const dx = e[0] - rel[0], dy = e[1] - rel[1], dz = e[2] - rel[2], d = Math.hypot(dx, dy, dz), l = Math.hypot(dx, dz) || 1;
  const A = g.aspect || 1.78, widen = A < 1.2 ? 1 + (1.2 - A) * 0.75 : 1;
  if (A < 1.1) { sx = 0; h = Math.max(h, 0.6 / A); }
  const k = -sx * h * 0.89;
  return { rel, relAt: [e[0] + (dz / l) * k, e[1] - h * 0.13, e[2] - (dx / l) * k], fov: clamp((Math.atan(h / 2 / d) * 360) / Math.PI / widen, 8, 64), blur, focus: d };
}

function clear(g, car, rel) {
  if (Math.abs(rel[0]) < 1 && Math.abs(rel[2]) < 1.5) return true;
  const p = car.at(...rel), from = car.at(0, 1.6, 0), d = sub(p, from), l = length(d);
  if (g.world.ray(from, unit(d), l + 0.2)) return false;
  const road = g.placeDef?.road; if (road && Math.abs(p[0]) > road.width / 2 + road.shoulder) return false;
  for (const t of g.things.values()) if (t !== car && t.vehicle && t.visible && Math.hypot(t.pos[0] - p[0], t.pos[2] - p[2]) < t.size[2] / 2 + 1) return false;
  return true;
}

// Candidate mounts on one rider, best first. [across, up, fwd, height, place]; across is positive on the rider's own side.
const MOUNTS = {
  open: { front: [[-1.15, 0.25, 3.2, 0.6, 0.3], [1.1, 0.32, 3.3, 0.6, -0.3], [2.6, 0.12, 1.0, 0.62, -0.3]], rear: [[2.4, 0.05, 1.3, 0.66, -0.3], [2.8, 0.1, 0.7, 0.7, -0.3]] },
  shut: { front: [[-0.9, 0.1, 3.4, 0.7, 0.25], [0.5, 0.12, 3.6, 0.72, -0.25]], rear: [[2.2, 0.05, 0.9, 0.7, -0.3]] },
};

export function cabinShot(g, car, a, n = 0) {
  const all = riders(g, car);
  const who = a?.ride?.host === car && !a.creature ? a : all[0];
  const open = openTop(car), classic = car.model === 'classic';
  let m = null;
  if (who && (classic || car.model === 'cruiser')) {
    const [x, , z] = who.ride.off, s = x < 0 ? -1 : 1, y = who.eye[1] - car.pos[1] - 0.02, e = [x, y, z + 0.03], rear = z < -0.4;
    const list = MOUNTS[open ? 'open' : 'shut'][rear ? 'rear' : 'front'];
    const pair = !rear && n % 3 === 0 && all.some(o => o !== who && o.ride.off[2] >= -0.4) && g.aspect >= 1;
    if (pair) m = aim(g, [0.3 * s, y + (open ? 0.3 : 0.1), z + 4.6], [0, y + (open ? 0.02 : 0.1), z], 1.0, 0, 0.4);
    if (!m || !clear(g, car, m.rel)) {
      m = null;
      for (let i = 0; i < list.length && !m; i++) {
        const [ac, up, fw, h, sx] = list[(n + i) % list.length], rel = [s * ac, y + up, z + fw];
        if (clear(g, car, rel)) m = aim(g, rel, e, h, s * sx);
      }
    }
    m ||= rear ? aim(g, [-s * (classic ? 0.15 : 0.55), y + (classic ? 0.2 : 0.08), z + (classic ? 0.75 : 0.4)], e, 0.62, 0, 0.3) : aim(g, [-s * (classic ? 0.2 : 0.55), y + 0.06, z + 0.62], e, 0.55, 0, 0.3);
  } else if (who) {
    const [x, , z] = who.ride.off, s = x < 0 ? -1 : 1, y = who.eye[1] - car.pos[1];
    m = aim(g, [s * (car.size[0] / 2 + 2.4), y + 0.05, z + 1.2], [x, y, z], 1.1, 0, 0.4);
  } else m = outsideShot(g, car, n);
  g.cam.shot({ mount: car, rel: m.rel, relAt: m.relAt, fov: m.fov, blur: m.blur, focus: m.focus, subject: who || undefined, from: car.at(...m.rel), at: car.at(...m.relAt) });
  return g.cam.shotNow;
}

const OUTSIDE = [
  { rel: [2.2, 0.9, 11], at: [0, 0.85, 0], h: 3.2 },
  { rel: [-7, 1.1, 1.5], at: [0, 0.9, 0], h: 3.4 },
  { rel: [3.4, 1.5, 5], at: [0, 1.0, -0.3], h: 2.2 },
  { rel: [1.2, 1.3, -10], at: [0, 1.0, 2], h: 4.5 },
  { rel: [7, 1.0, -1], at: [0, 0.9, 0.3], h: 3.4 },
];
function outsideShot(g, car, n) {
  for (let i = 0; i < OUTSIDE.length; i++) {
    const o = OUTSIDE[(n + i) % OUTSIDE.length];
    if (clear(g, car, o.rel) || i === OUTSIDE.length - 1) return aim(g, o.rel, o.at, o.h * (car.size[1] / 1.45), 0, 0.35);
  }
}
export function carShot(g, car, n = 0) {
  const m = outsideShot(g, car, n);
  g.cam.shot({ mount: car, rel: m.rel, relAt: m.relAt, fov: m.fov, blur: m.blur, focus: m.focus, from: car.at(...m.rel), at: car.at(...m.relAt) });
  return g.cam.shotNow;
}
