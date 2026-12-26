import { series, recordBall } from './bowling.js';
import { tuning } from './tuning.js';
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
export const PUMP = tuning.pump.centerM, WINDOW = tuning.pump.halfWindowM;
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
// A cancelled touch drops just its request. Pause drops all requests but
// never lets the rider cancel an already committed stunt.
export function clearActions(r, action) {
  if (action === 'flip') delete r.queue.rotation;
  else if (action === 'trick') delete r.queue.grab;
  else if (action === 'pump') delete r.queue.pumpUntilSec;
  else r.queue = {};
}

// Integrate up to the opening before applying a buffered impulse. It earns
// the edge value, never the value of a later (possibly perfect) sample.
function roll(r, tap, nowSec, dt, cue) {
  const distance = r.v * dt;
  if (r.gutter || r.pump !== -1) return distance;
  const p = tuning.pump;
  if (tap) r.queue.pumpUntilSec = nowSec + (p.enabled ? p.bufferSec : 0);
  const untilSec = r.queue.pumpUntilSec;
  if (untilSec === undefined) return distance;
  const waitSec = Math.max(0, (PUMP - WINDOW - r.s) / r.v);
  if (waitSec <= dt && nowSec + waitSec <= untilSec && r.s <= PUMP + WINDOW) {
    delete r.queue.pumpUntilSec;
    const offset = Math.abs(Math.max(PUMP - WINDOW, r.s) - PUMP) / WINDOW;
    r.pump = clamp(p.peakRatio - offset * p.falloffRatio);
    const boost = p.maxBoostMps * r.pump;
    r.v += boost;
    cue('pump');
    return distance + boost * (dt - waitSec);
  }
  if (untilSec <= r.time) { delete r.queue.pumpUntilSec; cue('earlyPump'); }
  return distance;
}

export const stuntNames = { flip: 'Backflip', spin: '360 Spin', grab: 'Grab' };
function queueStunts(r, keys, nowSec) {
  const t = tuning.stunts, air = r.phase === 'air';
  if (!air && !t.enabled) return;
  const windowSec = air ? t.chainBufferSec : t.takeoffBufferSec;
  const untilSec = nowSec + (t.enabled ? windowSec : 0);
  if (keys.flip) {
    const move = Math.abs(keys.flipSteer ?? keys.steer ?? 0) > t.spinThresholdRatio ? 'spin' : 'flip';
    r.queue.rotation = { move, untilSec };
  }
  if (keys.trick) r.queue.grab = { move: 'grab', untilSec };
}
// Rotations replace each other; grabs can overlap. At takeoff dt is zero:
// commit immediately but don't advance a trick using time spent on the ramp.
function stunts(r, nowSec, dt, cue) {
  const t = tuning.stunts;
  for (const slot of ['rotation', 'grab']) {
    const active = slot === 'grab' ? 'grab' : r.spin ? 'spin' : 'flip';
    let waitSec = 0;
    if (r[active]) {
      const durationSec = t[active + 'Sec'];
      waitSec = (1 - r[active]) * durationSec;
      if (waitSec > dt) r[active] += dt / durationSec;
      else {
        r[active] = 0;
        r.moves.push(stuntNames[active]);
        cue('combo');
      }
    }
    const next = r.queue[slot];
    if (!next) continue;
    if (r.phase === 'air' && waitSec <= dt && nowSec + waitSec <= next.untilSec) {
      delete r.queue[slot];
      r[next.move] = Math.max(Number.EPSILON, (dt - waitSec) / t[next.move + 'Sec']);
      cue(stuntNames[next.move]);
    } else if (next.untilSec <= nowSec + dt) delete r.queue[slot];
  }
}

function lean(value, target, dt) {
  const c = tuning.carve;
  if (!c.enabled) return mix(value, target, 1 - Math.exp(-dt * c.legacyLeanPerSec));
  // Spend only the time it takes to cross neutral at the faster turn rate.
  if (value * target < 0) {
    const brakingSec = Math.abs(value) * c.reverseToCenterSec;
    if (dt < brakingSec) return value - Math.sign(value) * dt / c.reverseToCenterSec;
    dt -= brakingSec;
    value = 0;
  }
  const travel = dt / (Math.abs(target) < Math.abs(value) ? c.centerSec : c.leanInSec);
  return value + clamp(target - value, -travel, travel);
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
    const rate = air ? tuning.carve.airBitePerSec : tuning.carve.groundBitePerSec;
    r.vx = mix(r.vx, line + r.wind + r.hook * bite, 1 - Math.exp(-dt * rate));
    r.x += r.vx * dt;
  }
  if (!r.gutter && Math.abs(r.x) >= EDGE) {
    r.gutter = true; r.scrape = tuning.motion.scrapeSec; r.hook = 0; r.vx = 0;
    clearActions(r);
    cue('gutter');
  }
  if (r.gutter) r.x = mix(r.x, Math.sign(r.x) * CHANNEL, 1 - Math.exp(-dt * 14));
}
export function step(r, keys, dt, cue = () => {}) {
  if (r.phase === 'result') return;
  const nowSec = r.time;
  r.time += dt;
  if (r.phase === 'impact') return impact(r, dt, cue);
  const steer = clamp(keys.steer || 0, -1, 1);
  r.lean = lean(r.lean, steer, dt);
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
  if (!r.gutter && (keys.flip || keys.trick)) queueStunts(r, keys, nowSec);
  if (flying) {
    if (!r.gutter) stunts(r, nowSec, dt, cue);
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
      clearActions(r);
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
  const distance = roll(r, keys.pump, nowSec, dt, cue);
  r.s = Math.min(LAUNCH, old + distance);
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
  if (r.queue.rotation || r.queue.grab) {
    // Judge expiry at the crossing, not the end of a tick that overshot it.
    const elapsed = r.s === LAUNCH ? dt * (LAUNCH - old) / distance : dt;
    stunts(r, nowSec + elapsed, 0, cue);
  }
}
