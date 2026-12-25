import { chunk, sector, track, scatter, clamp, mix, smooth, DESCENT, CHUNK } from './course.js';

export function racer(s = 0) {
  return { s, x: 0, vx: 0, v: 10, lean: 0, pitch: 0, air: 0, vy: 0, crash: 0, immunity: 0,
    drift: false, steer: 0, tuck: false, brake: false, pump: 0, flight: 0, whip: 0, dust: 0, land: 0, peak: 0,
    time: 0, style: 0, speedPoints: 0, falls: 0, jumps: 0, airtime: 0, bonus: '', flash: 0 };
}
export const pacers = () => [9, 22, -5].map((s, i) => Object.assign(racer(s), {
  name: ['Rook', 'Echo', 'Pip'][i], bot: true, color: [0, 2, 3][i],
}));
export function collision(r, p) {
  const c = chunk(sector(r.s));
  if (r.air) return '';
  if (c.wall && r.x < -1.7 && r.s > c.start + 4 && r.s < c.start + 34) return 'Limestone';
  if (p.gap) return 'Short landing';
  if (Math.abs(r.x) >= Math.min(p.edge - 0.08, 3.72)) return p.timber ? 'Missed deck' : 'Off the ridge';
  for (const [s, x] of c.rocks) if (Math.abs(s - r.s) < 0.42 && Math.abs(x - r.x) < 0.47) return 'Rock strike';
  for (const a of c.flock) if (Math.abs(a.s - r.s) < 0.5 && Math.abs(a.x + scatter(a, r.s) - r.x) < 0.56) return 'Sheep crossing';
  return '';
}
function award(r, text, points) {
  r.style += points;
  r.bonus = `${text} +${points}`;
  r.flash = 1.12;
}
function suspension(r, prev, ground, next, hop, dt) {
  const c = chunk(sector(prev)), lip = c.lip;
  r.pump = Math.max(0, r.pump - dt);
  r.land = Math.max(0, r.land - dt * 3.2);
  // Buffer the pump on the curved face rather than bunny-hopping through it.
  if (hop && !r.pump && !r.air) {
    r.pump = 1.1;
    if (lip - prev > 9 || prev >= lip) r.vy = ground.grade * r.v + 4.6;
  }
  if (prev < lip && r.s >= lip) {
    const pumped = r.pump > 0.54;
    if (pumped) award(r, 'Perfect pump', 250);
    // A minimum roll-out clears the actual open deck even under full brake.
    r.v = clamp(r.v + (pumped ? 3 : 0), c.gap ? 14 : 11, 30);
    r.vy = 7.6 + c.height * 0.59 + (pumped ? 1.85 : 0) - r.v * DESCENT / CHUNK;
    // Only the fraction past the lip is in free flight. A small initial
    // clearance keeps the last centimetres of uphill from eating the jump.
    dt = (r.s - lip) / r.v;
    ground = track(lip);
    r.air = Math.max(r.air, 0.06);
    r.jumps++;
  }
  if (r.vy || r.air) {
    // Integrate a ballistic WORLD height. The compact `air` pose is measured
    // relative to the same analytic trail on every client, including gaps.
    r.vy -= 10.8 * dt;
    r.air = Math.max(0, r.air + (ground.y - next.y) + r.vy * dt);
    r.flight += dt;
    r.airtime += dt;
    r.whip += Math.abs(r.steer) * dt;
    if (!r.air) {
      r.land = clamp(r.flight * 0.68);
      if (r.flight > 0.79) {
        const whip = r.whip > 0.24;
        award(r, whip ? 'Big air · Whip' : 'Big air', Math.round(150 * r.flight ** 2) + (whip ? 300 : 0));
      }
      r.flight = r.vy = r.whip = 0;
    }
  }
  const target = r.air ? clamp(0.19 + (r.vy + r.v * 0.36) * 0.047 + (r.brake ? 0.29 : r.tuck ? -0.21 : 0), -0.38, 0.77) : -r.land * 0.25;
  r.pitch = mix(r.pitch, target, dt * 11);
}
// Fixed steps. The bike tracks the tangent; counter-steering and braking keep
// the outside tyre on the packed line instead of scrubbing speed on the grass.
export function step(r, keys, dt) {
  r.time += dt;
  r.flash = Math.max(0, r.flash - dt);
  if (r.crash) {
    r.crash = Math.max(0, r.crash - dt);
    if (!r.crash) {
      const { s, falls, time, style, speedPoints, jumps, peak, airtime } = r;
      Object.assign(r, racer(s), { falls, time, style, speedPoints, jumps, peak, airtime, v: 9, immunity: 1 });
    }
    return;
  }
  r.immunity = Math.max(0, r.immunity - dt);
  const p = track(r.s), prev = r.s;
  const steer = Number(!!keys.right) - Number(!!keys.left);
  const rough = smooth(p.width * 0.85, p.width * 1.42, Math.abs(r.x));
  const curve = Math.abs(p.bank), carve = Math.sign(p.bank) * steer;
  r.steer = mix(r.steer, steer, 12 * dt);
  r.brake = !!keys.brake;
  r.tuck = !!keys.tuck && !r.brake;
  r.drift = r.brake && !r.air && r.v > 9 && (curve > 0.18 || !!steer);
  const power = 4.3 - p.grade * 10.5 + (r.tuck ? 5.2 : 0);
  const grip = curve * (carve > 0 ? 2.7 : -4.3) - rough * 12;
  const braking = r.brake ? (r.drift ? 6 : 13) : 0;
  const accel = r.air ? 0.7 : power + grip - braking - r.v * r.v * 0.016;
  r.v = clamp(r.v + accel * dt, 5, 30);
  const force = clamp(p.curve, -0.072, 0.072) * r.v ** 2 * (r.drift ? 0.14 : 0.31) * (1 - p.deck);
  const lateral = r.air ? r.steer * 2.1 : r.steer * (r.drift ? 6.6 : 4.8) - force * 0.17;
  r.vx = mix(r.vx, lateral - r.x * (steer ? 0.39 : 2.28), dt * (r.air ? 3 : 7));
  r.x += r.vx * dt;
  r.s += r.v * dt;
  r.speedPoints += r.v * dt * smooth(14, 30, r.v) * 6;
  r.lean = mix(r.lean, clamp(p.bank * 0.8 + r.steer * 0.42, -0.88, 0.88), 8.5 * dt);
  const next = track(r.s);
  suspension(r, prev, p, next, keys.hop, dt);
  r.peak = Math.max(r.peak, r.v);
  r.dust = r.air ? 0 : clamp(0.14 + curve + r.land + (r.drift ? 0.7 : 0));
  if (r.drift && carve > 0 && !rough) r.style += 90 * dt;
  const hit = collision(r, next);
  if (hit && !r.immunity) {
    r.crash = 1.12;
    r.falls++;
    r.v = r.air = r.dust = 0;
    r.bonus = hit;
  }
}

// Pacers follow the same takeoffs as the player. Vary the chase distance so
// a tuck or a carved switchback can earn a pass, even hours into a ride.
export function pace(b, i, r, dt) {
  const prev = b.s, p = track(prev), gap = b.s - r.s;
  const target = [8, 19, -12][i] + 5 * Math.sin(b.s * 0.022 + i);
  const speed = [20.3, 21.4, 18.9][i] - Math.abs(p.bank) * 3.6;
  const pull = clamp((target - gap) * 0.72, -20, 12);
  b.v = mix(b.v, clamp(speed + pull, b.air ? 14 : 4, 30), dt * 1.65);
  b.x = 0.38 * Math.sin(b.s * 0.18 + i * 3) + smooth(6, 1, Math.abs(gap)) * (i % 2 ? -0.71 : 0.71);
  b.s += b.v * dt;
  b.lean = mix(b.lean, p.bank + 0.1 * Math.cos(b.s * 0.18 + i * 3), dt * 11);
  b.drift = Math.abs(p.bank) > 0.52;
  b.steer = b.air ? 0.72 : 0;
  b.tuck = !b.drift;
  const lip = chunk(sector(prev)).lip;
  suspension(b, prev, p, track(b.s), prev < lip - 2 && b.s >= lip - 2, dt);
  b.dust = b.air ? 0 : clamp(0.28 + Math.abs(p.bank) + b.land);
}
export const ordinal = n => n + (['', 'st', 'nd', 'rd'][n] || 'th');
export const rank = (r, riders) => 1 + riders.filter(o => o.s > r.s).length;
export const score = r => Math.round(10 * r.s + r.speedPoints + r.style);
export const distance = s => s < 1000 ? `${Math.floor(s)} m` : `${(Math.floor(s) / 1000).toFixed(3)} km`;
export function records(old, r, ended) {
  // Classic sprint times and points aren't comparable to an endless ride.
  const classic = old.bestMs !== undefined ? old : old.classic;
  return { bestDistance: Math.max(old.bestDistance || 0, Math.floor(r.s)),
    bestScore: Math.max(old.bestMs !== undefined ? 0 : old.bestScore, score(r)),
    runs: Math.min(1_000_000, old.runs + Number(ended)), classic };
}
