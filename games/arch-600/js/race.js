export const STEP = 1 / 120;
export const IMPACT_TIME = .75;
export const ROPE_BARS = 30;
export const ROPE_DROP = 2.5;
export const isRoped = bar => bar <= ROPE_BARS;
export const laneX = lane => lane * 1.05;
export const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => (t = clamp(t), t * t * (3 - 2 * t));
export const GAP = .52;
const ARM = .46, G = 9.81, CATCH_RADIUS = .16, CATCH_ANGLE = -.55, START_ANGLE = -.78;
export const zAt = bar => (300 - bar) * GAP;
export const height = bar => 216 - 66 * ((bar - 300) / 300) ** 2;
export const slope = bar => Math.atan(132 * (300 - bar) / (300 * 156));
export const exposure = bar => 1 - ((bar - 300) / 300) ** 2;
export const clock = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(Math.floor(ms / 10) % 100).padStart(2, '0')}`;

export function race() {
  return { bar: 0, elapsed: 0, time: 0, held: 0, started: false, finished: false,
    angle: START_ANGLE, omega: 0, pump: false, sway: 0, wind: 0, move: null,
    next: 0, grip: [100, 100], tape: [100, 100], chalk: null, fall: null,
    combo: 0, chain: 0, best: 0, dynos: 0, events: [] };
}

// Extend the hand through the last few centimetres as it approaches the bar.
// The camera, pose and flight meter all arrive at the near edge of the catch.
export function flightProgress(m) {
  return clamp((m.x - m.start) / (m.target - m.radius - m.start));
}

export function timing(r) {
  if (r.move) {
    const pos = flightProgress(r.move);
    return { pos, low: 0, high: pos, ready: false, perfect: false };
  }
  // Keep the early beat steady. Both bands use the same angles for input and HUD.
  const level = r.bar / 600;
  const center = .30 + ease(level) * (.05 + .07 * Math.sin(r.bar * .73));
  const half = mix(.23, .10, level), sweet = half / 3;
  const error = Math.abs(r.angle - center);
  const ready = !r.finished && !r.fall && !r.chalk && r.omega > 1 && error <= half;
  const count = r.pump ? Math.min(600 - r.bar, r.angle < center ? 2 : 3) : 1;
  return { pos: .5 + r.angle * .5, low: .5 + (center - half) * .5, high: .5 + (center + half) * .5,
    sweetLow: .5 + (center - sweet) * .5, sweetHigh: .5 + (center + sweet) * .5,
    ready, perfect: ready && error <= sweet, count };
}

function plunge(r, reason) {
  // Only a secure catch moves the clip, even on a dyno past the last anchor.
  const p = pose(r), roped = isRoped(r.bar);
  r.fall = { reason, roped, at: p.p, depth: roped ? ROPE_DROP : height(p.p), drop: 0, drift: 0, speed: 0,
    forward: r.move?.speed ?? ARM * r.omega * Math.cos(r.angle), age: 0, impact: false, after: 0 };
  r.angle = p.a;
  r.combo = r.chain = 0;
  r.move = r.chalk = null;
  r.pump = false;
  r.events.push('slip');
}

function launch(r) {
  const { ready, perfect, count } = timing(r);
  r.pump = false;
  if (!ready) return plunge(r, r.omega < 0 ? 'Backswing' : r.angle < .3 ? 'Early release' : 'Late release');
  const speed = ARM * r.omega * Math.cos(r.angle) * (1 + .82 * (count - 1)) * (perfect ? 1.2 : 1);
  const start = ARM * Math.sin(r.angle), duration = .6 + .08 * (count - 1);
  // Aim past intervening bars on a dyno, but take a nearer one if the
  // launch lacks the range. Even the first bar still has to be reached.
  const range = start + speed * duration + CATCH_RADIUS;
  const bars = clamp(Math.floor(range / GAP), 1, count);
  r.move = { hand: r.next, count: bars, start, x: start, target: GAP * bars,
    speed, perfect, radius: CATCH_RADIUS, age: 0, duration };
  r.events.push('launch');
  if (perfect) r.events.push('perfect');
}

function grab(r) {
  const { hand, count, speed, perfect } = r.move;
  r.grip[hand] = Math.max(0, r.grip[hand] - .8 * count);
  if (!r.grip[hand]) return plunge(r, 'Grip lost');
  // Only a secure catch earns the rebate. It never rescues an empty hand.
  if (perfect) r.grip[hand] += .55;
  const previous = r.bar;
  r.move = null;
  r.next = 1 - hand;
  r.bar += count;
  r.held = 0;
  r.combo += count;
  r.chain = perfect ? 2.75 : 1.65;
  r.best = Math.max(r.best, r.combo);
  r.dynos += +(count > 1);
  r.tape[hand] = Math.max(0, r.tape[hand] - 1.2 * count);
  // Absorb the extra speed of a dyno so the next beat stays readable.
  r.angle = CATCH_ANGLE;
  r.omega = Math.min(2.65 + 2 * r.bar / 600, speed / ARM * Math.cos(r.angle) + .32);
  r.events.push('grab');
  if (count > 1) r.events.push(`dyno${count}`);
  // A triple can cross a milestone without landing on it.
  for (let n = r.combo - count + 1; n <= r.combo; n++) {
    if (n === 5 || n === 10 || n % 25 === 0) r.events.push('streak');
  }
  if (isRoped(previous) && !isRoped(r.bar)) r.events.push('ropeOff');
  for (const b of [100, 300, 500, 600]) if (previous < b && r.bar >= b) r.events.push(b);
  r.finished = r.bar === 600;
}

export function input(r, action) {
  if (r.finished || r.fall || r.move) return;
  if (action === 'release') {
    if (r.pump) launch(r);
    return;
  }
  if (action !== 0 && action !== 1 && action !== 'pump' && action !== 'chalk') return;
  r.started = true;
  if (r.chalk) return plunge(r, 'Hand off bar');
  if (r.pump) return plunge(r, 'Release dyno first');
  if (action === 'chalk' || action === 'pump') {
    if (action === 'pump') { r.pump = true; return; }
    const hand = r.grip[0] === r.grip[1] ? r.next : +(r.grip[1] < r.grip[0]);
    r.chalk = { hand, t: 0 };
    r.events.push('chalk');
    return;
  }
  if (action !== r.next) return plunge(r, 'Wrong hand');
  launch(r);
}

function haulBack(r, f) {
  f.after += STEP;
  const t = ease(f.after / .72);
  f.drop = f.depth * (1 - t);
  f.drift = f.caught.drift * (1 - t);
  f.at = mix(f.caught.at, r.bar, t);
  r.angle = mix(f.caught.angle, START_ANGLE, t);
  if (t < 1) return;
  r.fall = null;
  r.held = r.omega = 0;
  r.grip = r.grip.map(g => Math.max(g, 65));
}

export function tick(r, windTime) {
  if (r.finished) return;
  if (r.fall?.impact) { r.fall.after = Math.min(IMPACT_TIME, r.fall.after + STEP); return; }
  r.time += STEP;
  // Rope saves cost race time. Only a terminal plunge freezes the clock.
  if (r.started && (!r.fall || r.fall.roped)) r.elapsed += STEP;
  if (r.fall?.caught) return haulBack(r, r.fall);
  if (r.fall) {
    // Start at real speed, then compress the long descent. Integrate in
    // metres and seconds so impact and the remote pose use the same depth.
    const f = r.fall, dt = STEP * Math.min(3, 1 + 1.8 * f.age);
    f.age += STEP;
    f.speed += G * dt;
    f.drop = Math.min(f.depth, f.drop + f.speed * dt);
    f.drift += f.forward * dt;
    f.forward *= Math.exp(-(f.roped ? 5 : .8) * dt);
    if (f.drop < f.depth) return;
    if (f.roped) {
      f.speed = f.forward = 0;
      f.caught = { drift: f.drift, at: f.at, angle: r.angle };
      r.events.push('ropeCatch');
    } else {
      f.impact = true;
      r.events.push('impact');
    }
    return;
  }
  const t = windTime ?? r.time, level = r.bar / 600;
  const gust = .03 + .87 * ease(level) + .55 * exposure(r.bar) ** 5;
  r.wind = gust * (.64 * Math.sin(t * 1.74) + .36 * Math.sin(t * 4.1));
  r.sway += (r.wind * .21 - r.sway) * STEP * 3;
  r.chain = Math.max(0, r.chain - STEP);
  if (!r.chain) r.combo = 0;
  if (r.move) {
    const m = r.move, prev = m.x, dt = Math.min(STEP, m.duration - m.age);
    m.age += dt;
    m.x += m.speed * dt;
    // Sweep the entire forward step, even if both endpoints miss the bar.
    if (prev <= m.target + m.radius && m.x >= m.target - m.radius) grab(r);
    else if (prev > m.target + m.radius) plunge(r, 'Overshot');
    else if (m.age >= m.duration) plunge(r, 'Fell short');
    return;
  }
  // Leg drive replaces lost energy, not direction. Pumping cannot reverse a
  // backswing. Faster spans and gusts change the instant of the next beat.
  const k = 9.6 + ease(level) * (5 + 2.3 * Math.sin(r.bar * .49));
  const energy = .5 * r.omega ** 2 + k * (1 - Math.cos(r.angle));
  const drive = clamp(k * (1 - Math.cos(r.pump ? .98 : .78)) - energy, -6, 3);
  r.omega += (-k * Math.sin(r.angle) + drive * r.omega + 2.1 * r.wind) * STEP;
  r.angle += r.omega * STEP;
  if (!r.started) return;
  r.held += STEP;
  // Light opening loads reward a steady rhythm, not hanging indefinitely.
  const wear = r.chalk ? 1 : .42 + .58 * ease(r.bar / 340);
  const fatigue = Math.max(0, r.held - mix(1.35, 1, level)) ** 2 * (4.5 + 5 * level);
  for (let h = 0; h < 2; h++) {
    if (h === r.chalk?.hand) {
      r.grip[h] = Math.min(100, r.grip[h] + 115 * STEP);
      r.tape[h] = Math.min(100, r.tape[h] + 98 * STEP);
    } else {
      const load = (r.chalk ? 1.8 : 1) * (1 + Math.abs(r.wind) * .42 + (r.pump ? .32 : 0));
      r.tape[h] = Math.max(0, r.tape[h] - load * wear * 3 * STEP);
      r.grip[h] = Math.max(0, r.grip[h] - load * (wear * (3.5 + (100 - r.tape[h]) * .024) + fatigue) * STEP);
      if (!r.grip[h]) return plunge(r, 'Grip lost');
    }
  }
  if (r.chalk && (r.chalk.t += STEP / .68) >= 1) { r.chalk = null; r.events.push('fresh'); }
}

// World pose shared by first person, drone and live seats. Secure progress
// never depends on interpolated hand positions, frame rate or a camera cut.
export function pose(r) {
  const p = { bar: r.bar, p: r.bar, l: r.bar, r: r.bar, a: r.angle, sway: r.sway, drop: 0, drift: 0, left: 0, right: 0 };
  if (r.move) {
    const { hand, start, count } = r.move;
    const t = flightProgress(r.move);
    p.p += count * t;
    p.a = mix(r.angle, CATCH_ANGLE, ease(t));
    for (const h of [0, 1]) {
      const lead = h === hand;
      p[h ? 'r' : 'l'] += lead ? mix(start / GAP, count, t) * ease(t * 5) : count * t * ease(t);
      p[h ? 'right' : 'left'] = lead ? ease(t * 5) : Math.sin(Math.PI * t);
    }
  }
  if (r.chalk) p[r.chalk.hand ? 'right' : 'left'] = Math.sin(Math.PI * r.chalk.t);
  if (r.fall) {
    p.p = p.l = p.r = r.fall.at;
    p.drop = r.fall.drop;
    p.drift = r.fall.drift;
    p.left = p.right = r.fall.roped ? ease(p.drop / .45) : 1;
  }
  return p;
}
export function result(r) {
  const ms = Math.round(1000 * r.elapsed);
  const scores = r.bar ? [{ board: 'bars-v2', score: r.bar, stats: {} }] : [];
  if (r.finished && ms > 0 && ms <= 86400000) scores.push({ board: 'time-v2', score: 86400000 - ms, stats: { ms } });
  return scores;
}
