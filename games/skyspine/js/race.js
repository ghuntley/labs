import { LENGTH, KICKER, track, ramps, rocks, flock, scatter, clamp, mix, smooth } from './course.js';

export function racer(s = 0) {
  return { s, x: 0, vx: 0, v: 10, lean: 0, pitch: 0, air: 0, vy: 0, crash: 0, immunity: 0,
    drift: false, steer: 0, tuck: false, pump: 0, flight: 0, whip: 0, dust: 0, land: 0, peak: 0,
    time: 0, style: 0, falls: 0, airtime: 0, bonus: '', flash: 0, finished: false };
}
export const pacers = () => [9, 22, -5].map((s, i) => Object.assign(racer(s), {
  name: ['Rook', 'Echo', 'Pip'][i], bot: true, color: [0, 2, 3][i],
}));
export function collision(r, p) {
  if (r.x < -1.56 && r.s > 348 && r.s < 502) return 'Limestone';
  if (Math.abs(r.x) >= Math.min(p.edge - 0.15, 3.72)) return 'Off the ridge';
  if (r.air > 0.5) return '';
  for (const [s, x] of rocks) if (Math.abs(s - r.s) < 0.42 && Math.abs(x - r.x) < 0.47) return 'Rock strike';
  if (r.s > 860 && r.s < 940) {
    for (const a of flock) if (Math.abs(a.s - r.s) < 0.5 && Math.abs(a.x + scatter(a, r.s) - r.x) < 0.56) return 'Sheep crossing';
  }
  return '';
}
function award(r, text, points) {
  r.style += points;
  r.bonus = `${text} +${points}`;
  r.flash = 1.12;
}
function suspension(r, prev, hop, dt) {
  r.pump = Math.max(0, r.pump - dt);
  r.land = Math.max(0, r.land - dt * 4);
  if (hop && !r.pump && !r.air) {
    r.pump = 1.35;
    r.vy = 3.9;
  }
  for (const [lip, height] of ramps) {
    if (prev < lip && r.s >= lip) {
      const pumped = r.pump > 0.97;
      r.vy = 1.75 + Math.min(1.12, r.v / 18) * height * 2.36 + (pumped ? 1.85 : 0);
      if (pumped) {
        r.v = Math.min(30, r.v + 2.8);
        award(r, 'Perfect pump', 250);
      }
    }
  }
  if (r.vy || r.air) {
    r.vy -= 10.8 * dt;
    r.air = Math.max(0, r.air + r.vy * dt);
    r.flight += dt;
    r.airtime += dt;
    r.whip += Math.abs(r.steer) * dt;
    if (!r.air) {
      r.land = clamp(r.flight * 0.76);
      if (r.flight > 0.79) {
        const whip = r.whip > 0.24;
        award(r, whip ? 'Whip' : 'Big air', Math.round(100 * r.flight) + (whip ? 300 : 0));
      }
      r.flight = r.vy = r.whip = 0;
    }
  }
  const target = r.air ? clamp(0.18 + r.vy * 0.062, -0.2, 0.7) : -r.land * 0.2;
  r.pitch = mix(r.pitch, target, dt * 11);
}
// Fixed steps. The bike tracks the tangent; counter-steering and braking keep
// the outside tyre on the packed line instead of scrubbing speed on the grass.
export function step(r, keys, dt) {
  if (r.finished) return;
  r.time += dt;
  r.flash = Math.max(0, r.flash - dt);
  if (r.crash) {
    r.crash = Math.max(0, r.crash - dt);
    if (!r.crash) {
      const { s, falls, time, style, peak, airtime } = r;
      Object.assign(r, racer(s), { falls, time, style, peak, airtime, v: 9, immunity: 1 });
    }
    return;
  }
  r.immunity = Math.max(0, r.immunity - dt);
  const p = track(r.s), prev = r.s;
  const steer = Number(!!keys.right) - Number(!!keys.left);
  const rough = smooth(p.width * 0.85, p.width * 1.42, Math.abs(r.x));
  const curve = Math.abs(p.bank), carve = Math.sign(p.bank) * steer;
  r.steer = mix(r.steer, steer, 12 * dt);
  r.tuck = !!keys.tuck && !keys.brake;
  r.drift = !!keys.brake && !r.air && r.v > 9 && (curve > 0.18 || !!steer);
  const power = 3.4 - p.grade * 10.5 + (r.tuck ? 4.9 : 0);
  const grip = curve * (carve > 0 ? 2.7 : -5.8) - rough * 12;
  const braking = keys.brake ? (r.drift ? 6 : 13) : 0;
  const accel = r.air ? 0.7 : power + grip - braking - r.v * r.v * 0.018;
  r.v = clamp(r.v + accel * dt, 5, 30);
  const force = p.curve * r.v ** 2 * (r.drift ? 0.14 : 0.52);
  const lateral = r.air ? r.steer * 2.1 : r.steer * (r.drift ? 6.6 : 4.8) - force * 0.21;
  r.vx = mix(r.vx, lateral - r.x * (steer ? 0.39 : 2.28), dt * (r.air ? 3 : 7));
  r.x += r.vx * dt;
  r.s = Math.min(LENGTH, r.s + r.v * dt);
  r.lean = mix(r.lean, clamp(p.bank * 0.8 + r.steer * 0.42, -0.88, 0.88), 8.5 * dt);
  suspension(r, prev, keys.hop, dt);
  r.peak = Math.max(r.peak, r.v);
  r.dust = r.air ? 0 : clamp(0.14 + curve + r.land + (r.drift ? 0.7 : 0));
  if (r.drift && carve > 0 && !rough) r.style += 90 * dt;
  const hit = collision(r, p);
  if (hit && !r.immunity) {
    r.crash = 1.12;
    r.falls++;
    r.v = r.air = r.dust = 0;
    r.bonus = hit;
  } else if (r.s === LENGTH) r.finished = true;
}

// Pack the field around the local pace without teleporting. The pacers tire
// on the final straight and can be overtaken cleanly with a good tuck.
export function pace(b, i, r, dt) {
  if (b.finished) return;
  const prev = b.s, p = track(b.s), gap = b.s - r.s;
  const target = [8, 19, -12][i] + 3 * Math.sin(b.s * 0.022 + i) - smooth(960, 1190, b.s) * (i === 1 ? 15 : 10);
  const speed = [20.3, 21.4, 18.9][i] - Math.abs(p.bank) * 3.6;
  const pull = clamp((target - gap) * 0.85, -12, 12) * (1 - 0.95 * smooth(1010, 1150, b.s));
  b.v = mix(b.v, clamp(speed + pull, 7, 28), dt * 1.65);
  b.x = 0.38 * Math.sin(b.s * 0.18 + i * 3) + smooth(6, 1, Math.abs(gap)) * (i % 2 ? -0.71 : 0.71);
  b.s = Math.min(LENGTH, b.s + b.v * dt);
  b.lean = mix(b.lean, p.bank + 0.1 * Math.cos(b.s * 0.18 + i * 3), dt * 11);
  b.drift = Math.abs(p.bank) > 0.52;
  b.steer = b.air ? 0.72 : 0;
  b.tuck = !b.drift;
  suspension(b, prev, prev < KICKER - 2 && b.s >= KICKER - 2, dt);
  b.dust = b.air ? 0 : clamp(0.28 + Math.abs(p.bank) + b.land);
  b.finished = b.s === LENGTH;
}
export const ordinal = n => n + (['', 'st', 'nd', 'rd'][n] || 'th');
export const rank = (r, riders) => 1 + riders.filter(o => o.s > r.s || o.finished).length;
export const score = r => Math.max(0, Math.round(135000 - r.time * 1000 + r.style));
export function clock(ms) {
  const whole = Math.floor(ms / 1000);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}.${String(Math.floor(ms / 10) % 100).padStart(2, '0')}`;
}
