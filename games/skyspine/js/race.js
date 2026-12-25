import { chunk, sector, track, scatter, clamp, mix, smooth, DESCENT, CHUNK } from './course.js';

export const MAX_SPEED = 25, PUMP_ZONE = 9;
export const tricks = {
  backflip: { name: 'Backflip', duration: 0.88, points: 500, flip: true },
  frontflip: { name: 'Frontflip', duration: 0.88, points: 550, flip: true },
  spinLeft: { name: '360 Left', duration: 0.74, points: 400 },
  spinRight: { name: '360 Right', duration: 0.74, points: 400 },
  tailwhip: { name: 'Tailwhip', duration: 0.62, points: 350 },
  barspin: { name: 'Barspin', duration: 0.48, points: 200 },
  tabletop: { name: 'Tabletop', duration: 0.55, points: 250 },
  superman: { name: 'Superman', duration: 0.68, points: 400 },
};
const classics = ['tailwhip', 'barspin', 'tabletop', 'superman'];
export const comboScore = combo => combo.length * combo.reduce((sum, id) => sum + tricks[id].points, 0);

export function racer(s = 0) {
  return { s, x: 0, vx: 0, v: 10, lean: 0, pitch: 0, air: 0, vy: 0, crash: 0, immunity: 0,
    drift: false, steer: 0, tuck: false, charge: 0, brake: false, pump: 0, flight: 0, whip: 0, dust: 0, land: 0, peak: 0,
    trick: '', phase: 0, nextClassic: 0, combo: [], bank: 0,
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
function freestyle(r, keys, dt) {
  if (!r.trick && (keys.trickTap || keys.trick)) {
    const k = keys.trickTap || keys;
    const id = k.brake ? 'backflip' : k.tuck ? 'frontflip' : k.left ? 'spinLeft' : k.right ? 'spinRight' : classics[r.nextClassic];
    // Holding chains moves, but don't force a final rotation into the dirt.
    // An explicit new press can still risk a late flip.
    if (r.combo.length && !keys.trickTap) {
      const t = tricks[id].duration;
      if (track(r.s).y + r.air + r.vy * t - 5.4 * t * t < track(r.s + r.v * t).y) return;
    }
    if (id === classics[r.nextClassic]) r.nextClassic = (r.nextClassic + 1) % classics.length;
    r.trick = id;
    r.combo.push(id);
  }
  if (!r.trick) return;
  r.phase += dt / tricks[r.trick].duration;
  if (r.phase >= 1) { r.trick = ''; r.phase = 0; }
}
function land(r) {
  r.land = clamp(r.flight * 0.68);
  if (r.flight > 0.79) {
    const whip = r.whip > 0.24;
    award(r, whip ? 'Big air · Whip' : 'Big air', Math.round(150 * r.flight ** 2) + (whip ? 300 : 0));
  }
  // The last fifth eases back to level. Catch the bike, but don't score a
  // move that was barely started, even on a successful landing.
  if (r.trick && r.phase < 0.8) r.combo.pop();
  if (r.combo.length) {
    r.bank = comboScore(r.combo);
    award(r, `Banked ×${r.combo.length}`, r.bank);
    r.v = Math.min(MAX_SPEED, r.v + 1.35);
    r.combo.length = 0;
  }
  r.trick = '';
  r.phase = r.flight = r.vy = r.whip = 0;
}
function suspension(r, prev, ground, next, jump, dt) {
  const c = chunk(sector(prev)), lip = c.lip;
  r.land = Math.max(0, r.land - dt * 3.2);
  // Only a real release produces a jump. Buffer by distance, not time, so
  // even braking all the way up the ramp can't consume the preload early.
  if (jump && !r.air) {
    const pop = smooth(0, 1, r.charge);
    if (prev < lip && lip - prev <= PUMP_ZONE) r.pump = Math.max(r.pump, 0.35 + 0.65 * pop);
    else r.vy = ground.grade * r.v + 4.4 + 2.4 * pop;
  }
  if (prev < lip && r.s >= lip) {
    if (r.pump) award(r, 'Perfect pump', 250);
    // A minimum roll-out clears the actual open deck even under full brake.
    r.v = clamp(r.v + r.pump * 2.6, c.gap ? 13 : 10.5, MAX_SPEED);
    r.vy = 7.35 + c.height * 0.56 + r.pump * 2.1 - r.v * DESCENT / CHUNK;
    r.pump = 0;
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
    r.bank = 0;
  }
  r.charge = r.tuck && !r.air && !jump ? clamp(r.charge + dt / 0.7) : 0;
  const target = r.air ? clamp(0.19 + (r.vy + r.v * 0.36) * 0.047 + (r.brake ? 0.29 : r.tuck ? -0.21 : 0), -0.38, 0.77) : -r.land * 0.25;
  r.pitch = mix(r.pitch, target, dt * 11);
}
// Fixed steps. The bike tracks the tangent; counter-steering and braking keep
// the outside tyre on the packed line instead of scrubbing speed on the grass.
export function step(r, keys, dt) {
  r.time += dt;
  r.flash = Math.max(0, r.flash - dt);
  if (!r.flash) r.bank = 0;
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
  const power = 3.8 - p.grade * 9.3 + (r.tuck ? 4.5 : 0);
  const grip = curve * (carve > 0 ? 2.7 : -4.3) - rough * 12;
  const braking = r.brake ? (r.drift ? 6 : 13) : 0;
  const accel = r.air ? 0.55 : power + grip - braking - r.v * r.v * 0.016;
  r.v = clamp(r.v + accel * dt, 5, MAX_SPEED);
  const force = clamp(p.curve, -0.072, 0.072) * r.v ** 2 * (r.drift ? 0.14 : 0.31) * (1 - p.deck);
  const lateral = r.air ? r.steer * (r.trick ? 0.7 : 2.1) : r.steer * (r.drift ? 6.6 : 4.8) - force * 0.12;
  r.vx = mix(r.vx, lateral - r.x * (steer ? 0.08 : 0.55), dt * (r.air ? 3 : 7));
  r.x = clamp(r.x + r.vx * dt, -8, 8);
  r.s += r.v * dt;
  r.speedPoints += r.v * dt * smooth(13, MAX_SPEED, r.v) * 6;
  r.lean = mix(r.lean, clamp(p.bank * 0.8 + r.steer * 0.42, -0.88, 0.88), 8.5 * dt);
  const next = track(r.s);
  suspension(r, prev, p, next, keys.jump, dt);
  if (r.air) freestyle(r, keys, dt);
  if (r.drift && carve > 0 && !rough) r.style += 90 * dt;
  // Check the actual landing surface before awarding any flight points.
  const bail = !r.air && r.trick && tricks[r.trick].flip && r.phase >= 0.12 && r.phase < 0.8;
  const hit = bail ? 'Bailed flip' : !r.immunity && collision(r, next);
  if (hit) {
    r.crash = 1.12;
    r.falls++;
    r.tuck = false;
    r.trick = '';
    r.v = r.air = r.charge = r.pump = r.phase = r.bank = 0;
    r.combo.length = 0;
    r.bonus = hit;
  } else if (!r.air && r.flight) land(r);
  r.peak = Math.max(r.peak, r.v);
  r.dust = r.air || r.crash ? 0 : clamp(0.14 + curve + r.land + (r.drift ? 0.7 : 0));
}

// Pacers follow the same takeoffs as the player. Vary the chase distance so
// a tuck or a carved switchback can earn a pass, even hours into a ride.
export function pace(b, i, r, dt) {
  const prev = b.s, p = track(prev), gap = b.s - r.s;
  const target = [8, 19, -12][i] + 5 * Math.sin(b.s * 0.022 + i);
  const speed = [18.5, 19.6, 17.2][i] - Math.abs(p.bank) * 3.3;
  const pull = clamp((target - gap) * 0.72, -18, 10);
  b.v = mix(b.v, clamp(speed + pull, b.air ? 13 : 4, MAX_SPEED), dt * 1.65);
  b.x = 0.38 * Math.sin(b.s * 0.18 + i * 3) + smooth(6, 1, Math.abs(gap)) * (i % 2 ? -0.71 : 0.71);
  b.s += b.v * dt;
  b.lean = mix(b.lean, p.bank + 0.1 * Math.cos(b.s * 0.18 + i * 3), dt * 11);
  b.drift = Math.abs(p.bank) > 0.52;
  b.steer = b.air ? 0.72 : 0;
  b.tuck = !b.drift;
  const lip = chunk(sector(prev)).lip;
  suspension(b, prev, p, track(b.s), prev < lip - 2 && b.s >= lip - 2, dt);
  if (!b.air && b.flight) land(b);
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
