// Arcade vehicle bodies and oriented-box contacts.
import { T } from './tuning.js';
import { clamp, approach, damp } from './util.js';
import { pushCircle, city, rampHeight } from './city.js';
import { VEHICLES, PAINT } from './vehicles.js';

let nextId = 1;
export const resetIds = () => { nextId = 1; };
export function makeVehicle(type, x, z, a, variant = 0) {
  const spec = VEHICLES[type];
  const paints = PAINT[spec.key];
  return {
    id: nextId++, kind: 'car', type, spec, x, z, y: 0, a, vx: 0, vz: 0, vy: 0, v: 0, spin: 0,
    hw: spec.wid / 2, hl: spec.len / 2, variant, color: paints[variant % paints.length],
    hp: spec.hp, mode: 'parked', driver: null, steer: 0, throttle: 0, braking: false, drift: 0,
    air: false, airT: 0, roll: 0, pitch: 0, wheel: 0, boost: false, hitT: 0, flash: 0, hornT: 0,
    wrecked: false, odo: 0,
  };
}

export function forwardSpeed(c) { return c.vx * Math.sin(c.a) + c.vz * Math.cos(c.a); }

/** Surface under a body, ignoring ramp sides when the body is below them. */
export function surface(x, z, y) {
  let h = 0, ramp = null;
  for (const r of city.ramps) {
    if (Math.abs(x - r.x) > 8 || Math.abs(z - r.z) > 8) continue;
    const rh = rampHeight(r, x, z);
    if (rh > h && y > rh - 0.9) { h = rh; ramp = r; }
  }
  return ramp ? { h, ramp } : FLAT;
}
const FLAT = { h: 0, ramp: null };

/**
 * Drive one dynamic body. input: {gas -1..1, steer -1..1 (positive = right), hand, boost}
 * Positive steer turns right, which decreases heading.
 */
export function driveBody(c, inp, dt, power = 1) {
  const S = c.spec;
  let fx = Math.sin(c.a), fz = Math.cos(c.a);
  let vf = c.vx * fx + c.vz * fz;
  let vl = c.vx * fz - c.vz * fx; // leftward
  const gas = c.wrecked ? 0 : inp.gas || 0;
  const target = clamp(inp.steer || 0, -1, 1);
  const rate = Math.abs(target) > Math.abs(c.steer) && target * c.steer >= 0 ? T.steerInPerSec : T.steerOutPerSec;
  c.steer = approach(c.steer, target, rate * dt);
  c.throttle = gas;
  c.braking = false;

  if (c.air) {
    c.a -= c.steer * T.airYawPerSec * dt * 0.6;
    c.vy -= T.gravityMps2 * dt;
    c.airT += dt;
    c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt;
    const g = surface(c.x, c.z, c.y + 0.3).h;
    c.pitch = damp(c.pitch, clamp(-c.vy * 0.025, -0.3, 0.35), 3, dt);
    c.landed = 0;
    if (c.y <= g) {
      c.landed = -c.vy; c.y = g; c.vy = 0; c.air = false;
      c.lastAir = c.airT;
    }
    c.v = vf;
    return;
  }
  c.landed = 0;

  const boosting = !!inp.boost && !c.wrecked;
  c.boost = boosting;
  const top = S.top * power * (boosting ? T.boostTopRatio : 1);
  const g = boosting ? Math.max(gas, 1) : gas;
  if (g > 0.05) {
    if (vf < -0.5) { vf = approach(vf, 0, S.brake * dt); c.braking = true; }
    else if (vf < top) {
      const k = clamp(vf / top, 0, 1);
      const acc = S.acc * power * (1.25 - 0.95 * k * k) * (boosting ? T.boostAccelRatio : 1);
      vf = Math.min(top, vf + acc * g * dt);
    }
  } else if (g < -0.05) {
    if (vf > 0.5) { vf = approach(vf, 0, S.brake * -g * dt); c.braking = true; }
    else vf = Math.max(-S.top * 0.35, vf + S.acc * 0.8 * g * dt);
  } else {
    vf = approach(vf, 0, (1.2 + Math.abs(vf) * 0.06) * dt);
  }
  if (vf > top) vf = approach(vf, top, 5 * dt);

  const sp = Math.abs(vf);
  if (inp.hand) {
    vf = approach(vf, 0, (S.bike ? 9 : 4.5) * dt);
    c.braking = true;
    if (sp > 7 && Math.abs(c.steer) > 0.2) c.drift = 1;
  }
  c.drift = inp.hand && sp > 5 ? Math.min(1, c.drift + dt * 4) : Math.max(0, c.drift - dt * (Math.abs(vl) > 3 && Math.abs(c.steer) > 0.3 ? 0.6 : 2.2));

  // yaw
  const bite = clamp(sp / 5, 0, 1);
  const fade = 1 - 0.45 * clamp(sp / 38, 0, 1);
  let yaw = -c.steer * S.turn * bite * fade * (1 + (T.driftYawRatio - 1) * c.drift) * (vf < -0.1 ? -1 : 1);
  yaw += c.spin;
  c.spin = damp(c.spin, 0, 3.5, dt);

  // keep momentum in world space through the turn, then let the tyres bite
  const wx = fx * vf + fz * vl, wz = fz * vf - fx * vl;
  c.a += yaw * dt;
  fx = Math.sin(c.a); fz = Math.cos(c.a);
  let nf = wx * fx + wz * fz;
  vl = wx * fz - wz * fx;
  const grip = S.grip * (1 + (T.driftGripRatio - 1) * c.drift) * (inp.loose ? 0.35 : 1);
  const keep = Math.exp(-grip * dt);
  const lost = vl * (1 - keep);
  vl -= lost;
  // hand some of the scrubbed sideways speed back as forward drive
  if (!inp.loose && nf > 0 && vf > 0) nf = Math.min(Math.max(nf, vf), nf + (vf - nf) * (0.97 - c.drift * 0.12));
  if (inp.loose) nf = approach(nf, 0, 7 * dt);
  vf = nf;
  c.slip = Math.abs(vl);
  c.vx = fx * vf + fz * vl; c.vz = fz * vf - fx * vl;
  c.x += c.vx * dt; c.z += c.vz * dt;
  c.v = vf;
  c.odo += vf * dt;
  c.wheel += (vf * dt) / 0.33;

  // body attitude
  const latAcc = yaw * vf;
  const rollT = S.bike ? clamp(-latAcc * 0.03, -0.6, 0.6) : clamp(latAcc * (S.wheels === 3 ? 0.012 : 0.004), -0.16, 0.16);
  c.roll = damp(c.roll, rollT, 8, dt);

  // ramps
  const s = surface(c.x, c.z, c.y);
  if (s.ramp) {
    const along = (fx * s.ramp.fx + fz * s.ramp.fz) * vf;
    c.y = s.h; c.ramp = s.ramp; c.rampVy = (along * s.ramp.h) / s.ramp.len;
    c.pitch = damp(c.pitch, -Math.atan(s.ramp.h / s.ramp.len) * (fx * s.ramp.fx + fz * s.ramp.fz), 14, dt);
  } else if (c.y > 0.25) {
    c.air = true; c.airT = 0;
    c.vy = Math.max(0, c.rampVy || 0) * 1.25 + (sp > 12 ? 2.2 : 0);
    c.y += 0.02;
    c.launched = c.ramp;
  } else {
    c.y = 0; c.rampVy = 0; c.ramp = null;
    c.pitch = damp(c.pitch, c.braking ? 0.025 : -g * 0.012 * (1 - clamp(sp / top, 0, 1)), 6, dt);
  }
}

/** Collide a body with static geometry using a row of circles. Returns impact speed. */
export function collideStatic(c) {
  const r = c.hw;
  const n = Math.max(1, Math.ceil((c.hl - r) / (r * 0.9)) + 1);
  const span = Math.max(0, c.hl - r);
  let impact = 0;
  const count = span < 0.05 ? 1 : n * 2 - 1;
  for (let i = 0; i < count; i++) {
    const off = count === 1 ? 0 : -span + (2 * span * i) / (count - 1);
    const fx = Math.sin(c.a), fz = Math.cos(c.a);
    const px = c.x + fx * off, pz = c.z + fz * off;
    const h = pushCircle(px, pz, r, c.y);
    if (!h) continue;
    c.x += h.x - px; c.z += h.z - pz;
    const vn = c.vx * h.nx + c.vz * h.nz;
    if (vn < 0) {
      impact = Math.max(impact, -vn);
      c.hitNx = h.nx; c.hitNz = h.nz; c.hitX = px - h.nx * r; c.hitZ = pz - h.nz * r;
      const tx = c.vx - vn * h.nx, tz = c.vz - vn * h.nz;
      const head = -vn / (Math.hypot(c.vx, c.vz) || 1);
      const keep = head > 0.8 ? 0.6 : 0.985;
      c.vx = tx * keep - vn * h.nx * T.wallBounce * head;
      c.vz = tz * keep - vn * h.nz * T.wallBounce * head;
      // glance off: swing the nose along the wall
      if (T.on.cornerAssist && Math.abs(off) > 0.1) {
        const side = (fx * h.nz - fz * h.nx) * Math.sign(off);
        if (head < 0.85) c.a -= side * Math.min(0.08, -vn * 0.012 + 0.01);
        else c.spin -= side * Math.min(2, -vn * 0.15);
      }
    }
  }
  return impact;
}

/** Separating-axis test between two boxes. Normal points from b to a. */
const out = { nx: 0, nz: 0, pen: 0, x: 0, z: 0 };
export function overlap(a, b, pad = 0) {
  const dx = a.x - b.x, dz = a.z - b.z;
  const rr = a.hl + a.hw + b.hl + b.hw + pad * 2;
  if (dx * dx + dz * dz > rr * rr) return null;
  const afx = Math.sin(a.a), afz = Math.cos(a.a), bfx = Math.sin(b.a), bfz = Math.cos(b.a);
  let best = Infinity, bnx = 0, bnz = 0;
  for (let k = 0; k < 4; k++) {
    const ax = k === 0 ? afx : k === 1 ? afz : k === 2 ? bfx : bfz;
    const az = k === 0 ? afz : k === 1 ? -afx : k === 2 ? bfz : -bfx;
    const ra = a.hl * Math.abs(afx * ax + afz * az) + a.hw * Math.abs(afz * ax - afx * az);
    const rb = b.hl * Math.abs(bfx * ax + bfz * az) + b.hw * Math.abs(bfz * ax - bfx * az);
    const d = dx * ax + dz * az;
    const pen = ra + rb + pad - Math.abs(d);
    if (pen <= 0) return null;
    if (pen < best) { best = pen; const s = d < 0 ? -1 : 1; bnx = ax * s; bnz = az * s; }
  }
  out.nx = bnx; out.nz = bnz; out.pen = best;
  // contact point: midpoint between the two supporting faces, clamped into b
  let px = a.x - bnx * (a.hw), pz = a.z - bnz * a.hw;
  const lf = clamp((px - b.x) * bfx + (pz - b.z) * bfz, -b.hl, b.hl);
  const ll = clamp((px - b.x) * bfz - (pz - b.z) * bfx, -b.hw, b.hw);
  out.x = b.x + bfx * lf + bfz * ll; out.z = b.z + bfz * lf - bfx * ll;
  return out;
}

/** Gap between two boxes (approximate, via closest points). */
export function boxGap(a, b) {
  // distance from sample points on a's outline to b's box
  const bfx = Math.sin(b.a), bfz = Math.cos(b.a), afx = Math.sin(a.a), afz = Math.cos(a.a);
  let best = Infinity;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j += 2) {
      for (let k = 0; k < 2; k++) {
        const f = k ? j * a.hl : i * a.hl, l = k ? i * a.hw : j * a.hw;
        const px = a.x + afx * f + afz * l - b.x, pz = a.z + afz * f - afx * l - b.z;
        const qf = Math.max(0, Math.abs(px * bfx + pz * bfz) - b.hl), ql = Math.max(0, Math.abs(px * bfz - pz * bfx) - b.hw);
        best = Math.min(best, Math.hypot(qf, ql));
      }
    }
  return best;
}

export function pointBoxDist(x, z, b) {
  const fx = Math.sin(b.a), fz = Math.cos(b.a), dx = x - b.x, dz = z - b.z;
  const f = Math.max(0, Math.abs(dx * fx + dz * fz) - b.hl), l = Math.max(0, Math.abs(dx * fz - dz * fx) - b.hw);
  return Math.hypot(f, l);
}

/** Resolve a contact. mb = Infinity pins b. Returns closing speed. */
export function resolve(a, b, o, ma, mb, bounce = 0.3) {
  const { nx, nz, pen } = o;
  const ia = 1 / ma, ib = mb === Infinity ? 0 : 1 / mb, sum = ia + ib;
  a.x += nx * pen * (ia / sum); a.z += nz * pen * (ia / sum);
  b.x -= nx * pen * (ib / sum); b.z -= nz * pen * (ib / sum);
  const rv = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (rv >= 0) return 0;
  const j = (-(1 + bounce) * rv) / sum;
  a.vx += nx * j * ia; a.vz += nz * j * ia;
  b.vx -= nx * j * ib; b.vz -= nz * j * ib;
  // a little scrub
  const tvx = a.vx - b.vx - (rv + j * sum) * nx, tvz = a.vz - b.vz - (rv + j * sum) * nz;
  const f = 0.12;
  a.vx -= tvx * f * (ia / sum); a.vz -= tvz * f * (ia / sum);
  b.vx += tvx * f * (ib / sum); b.vz += tvz * f * (ib / sum);
  // torque
  const ra = (o.x - a.x) * nz - (o.z - a.z) * nx;
  a.spin = clamp(a.spin - ra * j * ia * 0.12, -4, 4);
  if (ib) {
    const rb = (o.x - b.x) * nz - (o.z - b.z) * nx;
    b.spin = clamp(b.spin + rb * j * ib * 0.12, -4, 4);
  }
  return -rv;
}
