// Metres, seconds. s is arc length measured from the bottom of the plunge.
// All four starting decks feed the same transition, kicker and landing stage.
export const tiers = [
  { name: 'Warmup', height: 55, goal: 3000 },
  { name: 'Pro', height: 65, goal: 4800 },
  { name: 'World Record', height: 70, goal: 6500 },
  { name: 'Skyscraper Apex', height: 85, goal: 8500 },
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
export const WALL = FLAT + kick * sin(angle) + 33, BOX = 1.12, ROWS = 21, COLS = 17;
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
export function rider(tier = 0, run = 1, x = 0) {
  const s = courses[tier].start - 0.75;
  return { tier, run, s, x, ...track(s, tier), phase: 'lip', time: 0, v: 0, vx: 0, lean: 0, tuck: 0,
    peak: 0, push: 0, pump: -1, air: 0, airtime: 0, scrape: 0, bumps: 0, score: 0, slam: 0,
    flip: 0, spin: 0, grab: 0, moves: [], queue: {}, boxes: 0, accuracy: 0, bull: false, busted: false };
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
export function target(tier) {
  return { x: [0, -1.9, 2.55, -3.1][tier], y: DECK + [14.9, 15.7, 16, 16.7][tier] };
}
export function boxPosition(i) {
  return { x: (i % COLS - (COLS - 1) / 2) * BOX, y: DECK - 4 + (Math.floor(i / COLS) + 0.5) * BOX };
}
// A faster rider pushes a larger cone of boxes out of the stack. Both the
// score and renderer use this exact set; it doesn't depend on frame rate.
export function struck(x, y, v) {
  const hits = [];
  const radius = 1.5 + v * 0.105;
  for (let i = 0; i < ROWS * COLS; ++i) {
    const b = boxPosition(i);
    if (Math.hypot(b.x - x, b.y - y) < radius) hits.push(i);
  }
  return hits;
}
export function combo(r) {
  if (r.busted) return 0;
  return r.moves.reduce((sum, m) => sum + (m === 'Grab' ? 300 : 600), 0) * r.moves.length;
}
export function points(r) {
  return Math.round(r.peak * 9 + r.air * 62 + r.boxes * 22 + r.accuracy * 1500 +
    (r.bull ? 1100 : 0) + combo(r) + r.push * 300 + Math.max(0, r.pump) * 500);
}
export function smash(r) {
  if (r.phase !== 'air') return;
  r.phase = 'impact';
  r.d = WALL;
  r.busted = !!(r.flip || r.spin || r.grab);
  const mark = target(r.tier), dist = Math.hypot(r.x - mark.x, r.y - mark.y);
  r.bull = dist < 1.45;
  r.accuracy = clamp(1 - dist / 6);
  r.boxes = struck(r.x, r.y, r.v).length;
  r.score = points(r);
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
export function step(r, keys, dt, cue = () => {}) {
  if (r.phase === 'result') return;
  r.time += dt;
  if (r.phase === 'impact') {
    r.slam += dt;
    if (r.slam >= 1.65) r.phase = 'result';
    return;
  }
  const steer = clamp(keys.steer || 0, -1, 1);
  r.lean = mix(r.lean, steer, 1 - Math.exp(-dt * 8));
  if (r.phase === 'lip') return;
  r.scrape = Math.max(0, r.scrape - dt);
  const flying = r.phase === 'air';
  r.tuck = mix(r.tuck, !flying && keys.tuck ? 1 : 0, 1 - Math.exp(-dt * 9));
  const gust = (0.65 + r.tier * 0.32) * sin(r.time * 2.4 + r.run * 1.6);
  r.vx = mix(r.vx, r.lean * (flying ? 3.1 : 6.8 - r.tuck * 1.6) + gust, 1 - Math.exp(-dt * (flying ? 1.8 : 4.4)));
  r.x += r.vx * dt;
  if (!flying && Math.abs(r.x) > WIDTH / 2 - 0.65) {
    r.x = Math.sign(r.x) * (WIDTH / 2 - 0.65);
    r.vx = -Math.sign(r.x) * 4.5;
    if (!r.scrape) {
      r.v *= 0.81;
      r.scrape = 0.48;
      r.bumps++;
      cue('rail');
    }
  }
  stunt(r, keys, dt, cue);
  if (flying) {
    r.airtime += dt;
    r.d += r.forward * dt;
    r.y += (r.up - 4.905 * dt) * dt;
    r.up -= 9.81 * dt;
    r.air = Math.max(r.air, r.y - DECK);
    r.a = Math.atan2(r.up, r.forward);
    if (r.y < DECK - 3.8) {
      // After repeated rail hits the rider can come up short. Land on the
      // safety mats instead of manufacturing velocity to reach the wall.
      r.phase = 'impact';
      r.missed = r.busted = true;
      r.score = points(r);
      cue('bail');
    } else if (r.d >= WALL) {
      smash(r);
      cue('smash');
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
  r.peak = Math.max(r.peak, r.v * 3.6);
  r.s = Math.min(LAUNCH, old + r.v * dt);
  Object.assign(r, track(r.s, r.tier));
  if (Math.floor(old / 2.4) !== Math.floor(r.s / 2.4)) cue('seam');
  if (old < -17 && r.s >= -17) cue('bowl');
  if (old < PUMP + WINDOW && r.s >= PUMP + WINDOW && r.pump === -1) { r.pump = 0; cue('miss'); }
  if (r.s === LAUNCH) {
    r.phase = 'air';
    r.forward = r.v * cos(angle);
    r.up = r.v * sin(angle);
    cue('air');
  }
}
