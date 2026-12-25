import { series, recordBall } from './bowling.js';
import { EDGE, CHANNEL, ENTRY, WALL, pocket, rack, scatter } from './pins.js';

// Metres, seconds. s is arc length measured from the bottom of the plunge.
// All four starting decks feed the same transition, kicker and landing stage.
export const tiers = [
  { name: 'Warmup', height: 55, goal: 22 },
  { name: 'Pro', height: 65, goal: 30 },
  { name: 'World Record', height: 70, goal: 37 },
  { name: 'Skyscraper Apex', height: 85, goal: 45 },
];
export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const mix = (a, b, f) => a + (b - a) * f;
export function smooth(x) { x = clamp(x); return x * x * (3 - 2 * x); }
export function random(seed) {
  return () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
}
const { sin, cos, PI } = Math;
const slope = 70 * PI / 180, lip = 2.7, bowl = 25, kick = 32, angle = 32 * PI / 180;
export const WIDTH = 12, FLAT = 29, LAUNCH = FLAT + angle * kick, BASE = 3;
export const DECK = BASE + kick * (1 - cos(angle));
export const PUMP = 5, WINDOW = 15;
export const courses = tiers.map(({ height }) => {
  const straight = (height - (bowl + lip) * (1 - cos(slope))) / sin(slope);
  const edge = -bowl * slope - straight;
  const start = edge - lip * slope;
  const topD = -(bowl + lip) * sin(slope) - straight * cos(slope);
  return { edge, start, topD, height };
});
export function track(s, tier = 0) {
  const { edge, start, topD, height } = courses[tier];
  if (s < start) return { d: topD + s - start, y: BASE + height, a: 0 };
  if (s < edge) {
    const a = (s - start) / lip;
    return { d: topD + lip * sin(a), y: BASE + height - lip * (1 - cos(a)), a: -a };
  }
  if (s < -bowl * slope) {
    const back = -(s + bowl * slope);
    return { d: -bowl * sin(slope) - back * cos(slope), y: BASE + bowl * (1 - cos(slope)) + back * sin(slope), a: -slope };
  }
  if (s < 0) return { d: bowl * sin(s / bowl), y: BASE + bowl * (1 - cos(s / bowl)), a: s / bowl };
  if (s < FLAT) return { d: s, y: BASE, a: 0 };
  const a = (s - FLAT) / kick;
  return { d: FLAT + kick * sin(a), y: BASE + kick * (1 - cos(a)), a };
}

export const PHASES = ['lip', 'plunge', 'air', 'impact', 'result'];
export function oil(tier, frame) {
  const width = 1.26 - .14 * tier - .09 * (frame - 1);
  const side = frame === 2 ? -1 : 1;
  return [{ s: -42, x: side * (.7 + .42 * tier), width }, { s: 22, x: side * (1.8 + tier * .4), width }];
}
export function wind(tier, frame, ball, time) {
  const strength = .52 + tier * .86 + (frame - 1) * .5;
  const phase = time * (1.76 + tier * .23) + frame * 2.3 + ball * .87;
  // A sustained side wind under the shorter gusts. Reverse the prevailing
  // direction between frames and on the spare attempt.
  const side = (frame === 2 ? -1 : 1) * (ball === 2 ? -1 : 1);
  const drift = (.14 * tier + .17 * (frame - 1)) * (1 - cos(time * .76));
  return side * drift + strength * (.72 * sin(phase) + .28 * sin(phase * 2.7));
}
export function rider(tier = 0, run = 1, x = 0, game = series()) {
  const s = courses[tier].start - .75, frame = game.frames.length, ball = game.frames.at(-1).length + 1;
  return { tier, run, s, x, ...track(s, tier), phase: 'lip', time: 0, v: 0, vx: 0, lean: 0, tuck: 0,
    peak: 0, push: 0, pump: -1, air: 0, airtime: 0, scrape: 0, slam: 0,
    flip: 0, spin: 0, grab: 0, moves: [], queue: {}, busted: false, boosts: 0, hook: 0,
    game, frame, ball, strips: oil(tier, frame), wind: wind(tier, frame, ball, 0),
    pins: rack(game.standing, tier, frame), gutter: false, pocket: false, down: 0 };
}
export function timing(r) { return sin(r.time * (3.15 + r.tier * 0.36) - 1.15); }
export function release(r) {
  if (r.phase !== 'lip') return;
  const offset = timing(r);
  r.push = clamp(1.23 - Math.abs(offset) * 1.2);
  r.v = 3 + 7.5 * r.push;
  r.vx = offset * 2.9 + r.lean * 3;
  r.phase = 'plunge';
  r.time = 0;
}
export function multiplier(r) {
  if (r.busted || r.gutter) return 1;
  return 1 + Math.min(3, r.moves.length) * .5 + Math.floor(clamp((r.peak - 100) / 80) * 10) / 10;
}
export function smash(r) {
  if (r.phase !== 'lane') return;
  r.phase = 'impact';
  r.d = ENTRY;
  r.pocket = r.pins.length === 10 && !r.gutter && !r.busted && pocket(r.x, r.vx, r.v, r.tier, r.frame);
}
function impact(r, dt, cue) {
  r.slam += dt;
  r.d = Math.min(WALL - .8, r.d + r.v * dt);
  r.x = clamp(r.x + r.vx * dt, -CHANNEL, CHANNEL);
  if (r.d >= WALL - .8) r.v = r.vx = 0;
  scatter(r, dt);
  const standing = r.pins.filter(p => !p.down).map(p => p.id);
  while (r.down < r.pins.length - standing.length) {
    r.down++;
    cue('pin');
  }
  if (!r.result && (!standing.length || r.slam >= 1.55)) {
    r.game.peak = Math.max(r.game.peak, r.peak);
    r.result = recordBall(r.game, standing, r.gutter, multiplier(r));
    if (r.result.mark === 'X') cue('strike');
    if (r.result.mark === '/') cue('spare');
  }
  if (r.slam >= 1.55) r.phase = 'result';
}
const duration = { flip: 0.66, spin: 0.52, grab: 0.38 };
const label = { flip: 'Backflip', spin: '360 Spin', grab: 'Grab' };
// Buffer requests over the last shoulder of the kicker. A tap commits;
// holding a button doesn't restart a move as it finishes.
function stunt(r, keys, dt, cue) {
  if (r.s < LAUNCH - 13) return;
  if (keys.flip) r.queue[Math.abs(keys.steer) > 0.3 ? 'spin' : 'flip'] = true;
  if (keys.trick) r.queue.grab = true;
  if (r.phase !== 'air') return;
  for (const move of ['flip', 'spin', 'grab']) {
    if (!r[move] && r.queue[move]) {
      if (move === 'spin' && r.flip || move === 'flip' && r.spin) continue;
      delete r.queue[move];
      r[move] = 0.0001;
      cue(label[move]);
    }
    if (!r[move]) continue;
    r[move] += dt / duration[move];
    if (r[move] >= 1) {
      r[move] = 0;
      r.moves.push(label[move]);
      cue('combo');
    }
  }
}
// Hold a carve under tuck to load spin. The slick plunge barely bites;
// the dry boards on the rollout convert stored spin into a late break.
function carve(r, dt, cue) {
  const air = r.phase === 'air', lane = r.phase === 'lane';
  r.wind = wind(r.tier, r.frame, r.ball, r.time);
  if (!r.gutter && !r.busted) {
    const load = r.lean * r.tuck * (1.9 + r.boosts * .38);
    r.hook = clamp(r.hook + dt * (load - r.hook * (air ? .27 : .72)), -1, 1);
    const bite = lane ? 4.2 + r.moves.length * .6 : air ? .72 : .43;
    const line = r.lean * (air ? 3.4 : lane ? 5 : 6.6 - r.tuck * .9);
    r.vx = mix(r.vx, line + r.wind + r.hook * bite, 1 - Math.exp(-dt * (air ? 2.6 : 5.8)));
    r.x += r.vx * dt;
  }
  if (!r.gutter && Math.abs(r.x) >= EDGE) {
    r.gutter = true; r.scrape = .47; r.hook = 0; r.vx = 0;
    cue('gutter');
  }
  if (r.gutter) r.x = mix(r.x, Math.sign(r.x) * CHANNEL, 1 - Math.exp(-dt * 14));
}
export function step(r, keys, dt, cue = () => {}) {
  if (r.phase === 'result') return;
  r.time += dt;
  if (r.phase === 'impact') return impact(r, dt, cue);
  const steer = clamp(keys.steer || 0, -1, 1);
  r.lean = mix(r.lean, steer, 1 - Math.exp(-dt * 8));
  if (r.phase === 'lip') return;
  r.scrape = Math.max(0, r.scrape - dt);
  const flying = r.phase === 'air';
  r.tuck = mix(r.tuck, !flying && keys.tuck ? 1 : 0, 1 - Math.exp(-dt * 9));
  carve(r, dt, cue);
  if (r.phase === 'lane') {
    r.d += r.v * dt;
    r.y = DECK - (r.gutter ? .32 : 0);
    if (r.d >= ENTRY) smash(r);
    return;
  }
  if (!r.gutter) stunt(r, keys, dt, cue);
  if (flying) {
    r.airtime += dt;
    r.d += r.forward * dt;
    r.y += (r.up - .5 * r.gravity * dt) * dt;
    r.up -= r.gravity * dt;
    r.air = Math.max(r.air, r.y - DECK);
    r.a = Math.atan2(r.up, r.forward);
    const floor = DECK - (r.gutter ? .32 : 0);
    if (r.up < 0 && r.y <= floor) {
      r.y = floor; r.a = 0; r.phase = 'lane';
      r.busted = !!(r.flip || r.spin || r.grab);
      r.flip = r.spin = r.grab = 0;
      if (r.busted && !r.gutter) {
        r.v = 9; r.hook = r.vx = 0;
        cue('bail');
      } else {
        r.v = Math.min(49, r.v + r.moves.length * .85);
        r.hook = clamp(r.hook * (1 + .24 * r.moves.length), -1, 1);
      }
    }
    return;
  }
  const old = r.s;
  const drag = (0.00225 - 0.00182 * r.tuck) * r.v ** 2 + Math.abs(r.x) * 0.15 + Math.abs(r.lean) * 0.6;
  r.v = Math.max(3, r.v + (-9.81 * sin(r.a) - drag) * dt);
  if (r.pump === -1 && keys.pump && Math.abs(r.s - PUMP) <= WINDOW) {
    r.pump = clamp(1.24 - Math.abs(r.s - PUMP) / WINDOW * 1.2);
    r.v += 5.6 * r.pump;
    cue('pump');
  }
  r.s = Math.min(LAUNCH, old + r.v * dt);
  for (const strip of r.strips) {
    if (old < strip.s && r.s >= strip.s && Math.abs(strip.x - r.x) <= strip.width) {
      r.boosts++;
      r.v += 2.15;
      cue('boost');
    }
  }
  r.v = Math.min(49, r.v);
  r.peak = Math.max(r.peak, r.v * 3.6);
  Object.assign(r, track(r.s, r.tier));
  if (r.gutter) { r.y -= .32 * cos(r.a); r.d += .32 * sin(r.a); }
  if (Math.floor(old / 2.4) !== Math.floor(r.s / 2.4)) cue('seam');
  if (old < -17 && r.s >= -17) cue('bowl');
  if (old < PUMP + WINDOW && r.s >= PUMP + WINDOW && r.pump === -1) { r.pump = 0; cue('miss'); }
  if (r.s === LAUNCH) {
    r.phase = 'air';
    r.forward = r.v * cos(angle);
    r.up = r.v * sin(angle);
    // Speed-dependent downforce brings even an Apex boost back onto the lane.
    r.gravity = 9.81 + .02 * r.v ** 2;
    cue('air');
  }
}
