import { tuning } from './tuning.js';

// Metres, seconds, radians. s increases along the coast (world -Z), h above deck.
export const STEP = tuning.clock.stepSec, ALT = 1200, SLOPE = .36;
export const PAD = { s: 3290, x: 16, radius: 24 };
export const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => t * t * (3 - 2 * t);
export const trim = s => ALT - Math.max(0, s - 24) * SLOPE;
export const GATES = [
  // type, forward distance, lane, height from trim, clear radius
  ['ring',    146,   0,   0, 21], ['tower',  320, -13,   6, 20],
  ['tower',   474,   7,  -7, 17], ['drone',  628,  29,  -9, 17],
  ['banner',  814,   4,   8, 16], ['ring',   958, -20,  13, 15],
  ['motor',  1120, -37,  -5, 17], ['motor', 1280,  -9, -14, 16],
  ['jet',    1450,  20,  -4, 16], ['jet',   1600,  36,  12, 15],
  ['diver',  1760,   5,   3, 15], ['diver', 1900, -18,  -9, 14],
  ['tower',  2080, -39, -12, 16], ['tower', 2240, -14,  10, 14],
  ['drone',  2390,  17,  15, 14], ['jet',   2580,  42,  -7, 15],
  ['diver',  2740,  18, -12, 14], ['ring',  2910,  -9,   2, 15],
].map(([kind, s, x, lift, r], i) => ({ kind, s, x, h: trim(s) + lift, r, lift, i }));
export const EXIT = GATES.at(-1).s;
export const TITLES = { ring: 'Sky ring', tower: 'Tower split', drone: 'Drone gate', banner: 'Suspended gate',
  motor: 'Paramotors', jet: 'Jet corridor', diver: 'Diver formation' };
// Local pilot, four pacers, then seven live trail colours.
export const colors = [0xff4925, 0x00dbfc, 0xffb519, 0xcc4dff, 0x5dffae,
  0xff4482, 0x507bff, 0xe1ef31, 0x06aa8d, 0xff88ff, 0xfbfaff, 0x8aff26];
export const speed = p => 3.6 * Math.hypot(p.v, p.vx, p.vy);
export const multiplier = p => 1 + Math.min(4, Math.floor(Math.max(0, p.streak - 1) / 3));
export const canPull = p => p.phase === 'fly' && p.s >= EXIT;
export const late = p => p.h <= 106 || p.s >= 3050;
export function pilot() {
  return { phase: 'exit', s: 0, x: 0, h: ALT, v: 5, vx: 0, vy: 0, bank: 0, pitch: 0, tuck: 0,
    time: 0, open: 0, energy: 1, spent: false, flash: 0, hit: 0, flare: false, manual: false, steering: false,
    next: 0, score: 0, gates: 0, perfect: 0, streak: 0, best: 0, peak: 0, impact: -1, jet: -1,
    landing: '', error: 0, points: 0, note: '', stamp: -10, boost: false, pullHeight: 0 };
}
function award(p, name, points) {
  p.note = name; p.points = points; p.score += points; p.stamp = p.time;
  p.flash = points ? 1 : 0;
}
function bump(p, name) {
  p.v *= .72; p.hit = 1; p.streak = 0;
  award(p, name, 0);
}
// The stunt planes approach head-on. Their wing tips reach in from outside
// the hoop; pass slightly off axis for a close flyby without clipping a wing.
export function contact(g, x, h) {
  const dx = Math.abs(x - g.x), dy = Math.abs(h - g.h), d = Math.hypot(dx, dy);
  if (g.kind === 'jet' && dx >= g.r - 1 && dx < g.r + 21 && dy < 2.5) return 'Wing strike';
  if (g.kind === 'drone' && Math.abs(dx - g.r * .85) < 5 && Math.abs(h - g.h - g.r * 1.16) < 3) return 'Drone strike';
  if (d > g.r + 3.2) return 'Missed gate';
  if (d > g.r - .85) return g.kind === 'diver' ? 'Formation break' : 'Rim clip';
  if (g.kind === 'jet' && dx > g.r * .29 && dy < 6) return 'Jet flyby';
  if (d < g.r * .29) return 'Perfect';
  return d > g.r * .73 ? 'Proximity' : 'Through';
}
const rewards = { 'Jet flyby': 370, Perfect: 300, Proximity: 210, Through: 120 };
export function cross(p, g, x, h) {
  p.next++;
  if (p.impact === g.i) return;
  const name = contact(g, x, h), base = rewards[name];
  if (base) {
    p.best = Math.max(p.best, ++p.streak); p.gates++;
    if (name === 'Perfect') p.perfect++;
    p.energy = Math.min(1, p.energy + .16);
    award(p, name, (base + (p.boost ? 60 : 0)) * multiplier(p));
  } else if (name === 'Missed gate') { p.streak = 0; award(p, name, 0); }
  else bump(p, name);
}
// Towers extend 25 m either side of the scoring plane. Deflect along the
// inner face on contact, once per corridor, including after crossing.
function walls(p, g) {
  if (g?.kind !== 'tower' || Math.abs(p.s - g.s) > 26 || p.h > g.h + 73) return;
  const side = Math.sign(p.x - g.x), dx = Math.abs(p.x - g.x), inner = g.r + 2;
  if (dx < inner || dx > inner + 50) return;
  const outside = g.x + side * (inner + 50.1);
  p.x = dx < inner + 26 || Math.abs(outside) > 85 ? g.x + side * (inner - .1) : outside;
  p.vx *= -.24;
  if (p.impact !== g.i) { bump(p, 'Wall graze'); p.impact = g.i; }
}
function deploy(p, manual) {
  p.phase = 'chute'; p.manual = manual; p.pullHeight = p.h;
  p.boost = false; p.tuck = 0;
  award(p, !manual ? 'Auto pull' : late(p) ? 'Late pull' : 'Canopy open', !manual ? 0 : late(p) ? 800 : 300);
}
export function touchdown(p) {
  if (p.phase !== 'chute') return;
  p.phase = 'done'; p.h = p.v = p.vx = p.vy = 0;
  p.error = Math.hypot(p.x - PAD.x, p.s - PAD.s);
  p.landing = p.error <= 4 ? 'Bullseye' : p.error <= 12 ? 'On target' : p.error <= PAD.radius ? 'On deck' : 'Splashdown';
  const pts = p.error <= 4 ? 3000 : p.error <= 12 ? 1800 : p.error <= PAD.radius ? 800 : 0;
  award(p, p.landing, pts && p.flare ? pts + 600 : pts);
}
// Rate-limit corrections, not the glide computer. Once a released bank has
// settled back to trim, leave the original hands-off flight path alone.
function bank(p, steer, trimVx, maxVx, windVx = 0) {
  const b = tuning.bankResponse, canopy = p.phase === 'chute';
  const target = windVx + steer * maxVx + trimVx * (1 - Math.abs(steer));
  if (!b.enabled || (!steer && !p.steering)) {
    const rate = canopy ? b.canopyTrimRatePerSec : b.flightTrimRatePerSec;
    p.vx = mix(p.vx, target, rate * STEP);
    return;
  }
  const reversing = steer && target * p.vx < 0;
  const easingOff = !steer || Math.abs(target) < Math.abs(p.vx);
  const timeSec = reversing ? b.reverseSec : easingOff ? b.releaseSec : b.startSec;
  const change = maxVx * STEP / (timeSec * (canopy ? b.canopyTimeScaleRatio : 1));
  const delta = target - p.vx;
  p.vx = Math.abs(delta) <= change ? target : p.vx + Math.sign(delta) * change;
  p.steering = !!steer || p.vx !== target;
}

// Glide computer trims the downrange speed. Input changes the projected
// landing point; below 30 m there is no more automatic lateral correction.
function glide(p, steer, pitch, brake) {
  p.open = Math.min(1, p.open + STEP * 1.45);
  p.flare = brake && p.h <= 16;
  const sink = p.flare ? 6 : 15;
  const aim = (PAD.s - p.s) / Math.max(1, p.h);
  const drift = clamp((PAD.x - p.x) * .14, -6, 6) * clamp((p.h - 30) / 12);
  const wind = -1.25 * clamp(p.h / 17);
  bank(p, steer, drift, tuning.bankResponse.canopySpeedMps, wind);
  p.vy = mix(p.vy, -sink, STEP * 5);
  p.v = mix(p.v, clamp(aim * sink + pitch * 17, 0, 54), STEP * 4);
  p.x = clamp(p.x + p.vx * STEP, -140, 140);
  p.h += p.vy * STEP; p.s += p.v * STEP;
  p.bank = mix(p.bank, -.38 * steer, STEP * 4); p.pitch = mix(p.pitch, 0, STEP * 6);
  if (p.h <= 0) touchdown(p);
}
const neutral = {};
export function step(p, input = neutral) {
  if (p.phase === 'done') return;
  p.time += STEP; p.hit = Math.max(0, p.hit - STEP * 1.9); p.flash = Math.max(0, p.flash - STEP * 2);
  const { steer = 0, pitch = 0, boost = false, pull = false } = input;
  if (p.phase === 'chute') return glide(p, steer, pitch, pull);
  const oldS = p.s, oldX = p.x, oldH = p.h, g = GATES[p.next];
  if (p.phase === 'exit') {
    p.v = Math.min(67, p.v + STEP * 103); p.s += p.v * STEP;
    if (p.s >= 24) p.phase = 'fly';
    return;
  }
  if (p.spent && p.energy >= .35) p.spent = false;
  p.boost = boost && !p.spent;
  p.energy = clamp(p.energy + (p.boost ? -.31 : .093) * STEP);
  if (!p.energy) p.spent = true;
  p.tuck = mix(p.tuck, +p.boost, 7 * STEP);
  const v = 61 - pitch * 15 + p.tuck * 26;
  p.v = mix(p.v, v, STEP * (v > p.v ? 2.4 : 1.55));
  const dx = (g?.x ?? PAD.x) - p.x, dh = trim(p.s) + (g?.lift ?? 0) - p.h;
  // Weak trim on released axes. Pull up for range, dive for kinetic energy.
  const { flightSpeedMps, tuckPenaltyMps } = tuning.bankResponse;
  bank(p, steer, clamp(dx * .2, -10, 10), flightSpeedMps - p.tuck * tuckPenaltyMps);
  const lift = clamp(dh * .56, -15, 15) * (1 - Math.abs(pitch)) + pitch * 20;
  p.vy = mix(p.vy, Math.min(-1.6, -SLOPE * p.v + lift), 6.4 * STEP);
  p.s += p.v * STEP;
  p.x = clamp(p.x + p.vx * STEP, -85, 85);
  p.h = clamp(p.h + p.vy * STEP, trim(p.s) - 45, Math.min(ALT, trim(p.s) + 45));
  p.bank = mix(p.bank, -p.vx * .026, 8 * STEP);
  p.pitch = mix(p.pitch, Math.atan2(p.vy, p.v), 7 * STEP);
  p.peak = Math.max(p.peak, speed(p));
  walls(p, GATES[p.next - 1]); walls(p, g);
  if (g?.kind === 'jet' && g.s - p.s <= 50) p.jet = g.i;
  if (g && p.s >= g.s) {
    const t = (g.s - oldS) / (p.s - oldS);
    cross(p, g, mix(oldX, p.x, t), mix(oldH, p.h, t));
  }
  if (canPull(p) && (pull || p.h <= 76 || p.s >= 3100)) deploy(p, pull);
}

// Non-contact local opponents pace the flight, trading the lead and aiming
// for different parts of the opening. Independent of network seat changes.
const start = { x: 0, lift: 0, s: 0 }, end = { x: PAD.x, lift: 0, s: 3100 };
export function pace(bot, p, i) {
  const a = i * 2.26 + p.time * .49, side = i % 2 ? 1 : -1;
  const lead = (i < 2 ? 17 + i * 9 : 25 + i * 13) + Math.sin(a) * (i < 2 ? 13 : 22);
  const s = bot.s = p.s + lead;
  let n = 0;
  while (GATES[n] && GATES[n].s < s) n++;
  const g = GATES[n] || end, last = GATES[n - 1] || start;
  const u = clamp((s - last.s) / (g.s - last.s));
  const t = ease(u);
  bot.x = mix(last.x, g.x, t) + side * (6.5 + Math.sin(a * 1.5) * 3.5);
  bot.h = trim(s) + mix(last.lift, g.lift, t) + Math.cos(a) * 4;
  bot.bank = clamp((last.x - g.x) * 6 * u * (1 - u) / 70, -.7, .7) + Math.sin(a) * .14;
  bot.pitch = -.28 + .08 * Math.sin(a); bot.open = 0;
  if (p.phase === 'chute' || p.phase === 'done') {
    bot.open = clamp(p.open * 1.2 - .06 * i);
    bot.h = Math.max(0, p.h - lead * .26);
    bot.s = mix(s, PAD.s + 12 + i, clamp(1 - bot.h / 80));
    bot.x = mix(bot.x, PAD.x + side * (12 + i), clamp(1 - bot.h / 80));
  }
  return bot;
}
