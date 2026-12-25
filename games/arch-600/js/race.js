export const STEP = 1 / 120;
export const IMPACT_TIME = .75;
export const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => (t = clamp(t), t * t * (3 - 2 * t));
export const GAP = .52;
const ARM = .46, G = 9.81;
export const zAt = bar => (300 - bar) * GAP;
export const height = bar => 216 - 66 * ((bar - 300) / 300) ** 2;
export const slope = bar => Math.atan(132 * (300 - bar) / (300 * 156));
export const exposure = bar => 1 - ((bar - 300) / 300) ** 2;
export const clock = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(Math.floor(ms / 10) % 100).padStart(2, '0')}`;

export function race() {
  return { bar: 0, elapsed: 0, time: 0, held: 0, started: false, finished: false,
    angle: -.78, omega: 0, pump: false, sway: 0, wind: 0, move: null,
    next: 0, grip: [100, 100], tape: [100, 100], chalk: null, fall: null,
    combo: 0, chain: 0, best: 0, dynos: 0, events: [] };
}

// The display and both input edges use exactly the same intervals. During
// flight the needle tracks distance travelled, not a tween to the next bar.
export function timing(r) {
  const m = r.move;
  if (m) {
    const scale = .78 / (m.target - m.start), pos = (m.x - m.start) * scale;
    const width = m.radius * scale;
    return { pos, low: .78 - width, high: .78 + width, ready: Math.abs(m.target - m.x) <= m.radius };
  }
  const level = r.bar / 600;
  const center = .30 + level * (.05 + .07 * Math.sin(r.bar * .73));
  const half = .16 - .06 * level;
  const count = r.pump ? Math.min(600 - r.bar, r.angle < center ? 2 : 3) : 1;
  return { pos: .5 + r.angle * .5, low: .5 + (center - half) * .5, high: .5 + (center + half) * .5,
    ready: !r.finished && !r.fall && !r.chalk && r.omega > 1 && Math.abs(r.angle - center) <= half, count };
}

function plunge(r, reason) {
  const p = pose(r);
  r.fall = { reason, at: p.p, depth: height(p.p), drop: 0, drift: 0, speed: 0,
    forward: r.move?.speed ?? ARM * r.omega * Math.cos(r.angle), age: 0, impact: false, after: 0 };
  r.angle = p.a;
  r.combo = r.chain = 0;
  r.move = r.chalk = null;
  r.pump = false;
  r.events.push('slip');
}

function launch(r) {
  const { ready, count } = timing(r);
  r.pump = false;
  if (!ready) return plunge(r, r.omega < 0 ? 'Backswing' : r.angle < .3 ? 'Early release' : 'Late release');
  // A pull multiplies the horizontal component of the departing pendulum.
  // Nothing steers the outstretched hand once it has left the steel.
  const speed = ARM * r.omega * Math.cos(r.angle) * (1 + .82 * (count - 1));
  const start = ARM * Math.sin(r.angle), target = GAP * count;
  const radius = Math.min(.065 + .026 * (count - 1), speed * (.066 - .026 * r.bar / 600));
  r.move = { hand: r.next, count, start, x: start, target, speed, radius, age: 0 };
  r.events.push('launch');
}

function grab(r) {
  const { hand, count, speed, x, target } = r.move;
  if (!timing(r).ready) return plunge(r, 'Early grab');
  r.grip[hand] = Math.max(0, r.grip[hand] - .8 * count);
  if (!r.grip[hand]) return plunge(r, 'Grip lost');
  const previous = r.bar;
  r.move = null;
  r.next = 1 - hand;
  r.bar += count;
  r.held = 0;
  r.combo += count;
  r.chain = 1.65;
  r.best = Math.max(r.best, r.combo);
  r.dynos += +(count > 1);
  r.tape[hand] = Math.max(0, r.tape[hand] - 1.2 * count);
  // The new pivot is ahead of the shoulders. A deeper reach trades more
  // forward speed for height on the back side of the next swing.
  r.angle = Math.asin((x - target - .24) / ARM);
  r.omega = speed / ARM * Math.cos(r.angle) + .32;
  r.events.push('grab');
  if (count > 1) r.events.push(`dyno${count}`);
  for (const b of [100, 300, 500, 600]) if (previous < b && r.bar >= b) r.events.push(b);
  r.finished = r.bar === 600;
}

export function input(r, action) {
  if (r.finished || r.fall) return;
  if (action === 'release') {
    if (r.pump) launch(r);
    return;
  }
  if (action !== 0 && action !== 1 && action !== 'pump' && action !== 'chalk') return;
  r.started = true;
  if (r.chalk) return plunge(r, 'Hand off bar');
  if (r.pump) return plunge(r, 'Release dyno first');
  if (action === 'chalk' || action === 'pump') {
    if (r.move) return plunge(r, 'Missed reach');
    if (action === 'pump') { r.pump = true; return; }
    const hand = r.grip[0] === r.grip[1] ? r.next : +(r.grip[1] < r.grip[0]);
    r.chalk = { hand, t: 0 };
    r.events.push('chalk');
    return;
  }
  if (action !== r.next) return plunge(r, 'Wrong hand');
  if (r.move) grab(r);
  else launch(r);
}

export function tick(r, windTime) {
  if (r.finished) return;
  if (r.fall?.impact) { r.fall.after = Math.min(IMPACT_TIME, r.fall.after + STEP); return; }
  r.time += STEP;
  if (r.fall) {
    // Start at real speed, then compress the long descent. Integrate in
    // metres and seconds so impact and the remote pose use the same depth.
    const f = r.fall, dt = STEP * Math.min(3, 1 + 1.8 * f.age);
    f.age += STEP;
    f.speed += G * dt;
    f.drop = Math.min(f.depth, f.drop + f.speed * dt);
    f.drift += f.forward * dt;
    f.forward *= Math.exp(-.8 * dt);
    if (f.drop === f.depth) { f.impact = true; r.events.push('impact'); }
    return;
  }
  if (r.started) r.elapsed += STEP;
  const t = windTime ?? r.time, level = r.bar / 600;
  r.wind = (.06 + .55 * exposure(r.bar) ** 3 + .58 * level) * (.64 * Math.sin(t * 1.74) + .36 * Math.sin(t * 4.1));
  r.sway += (r.wind * .21 - r.sway) * STEP * 3;
  r.chain = Math.max(0, r.chain - STEP);
  if (!r.chain) r.combo = 0;
  if (r.move) {
    const m = r.move;
    m.age += STEP;
    m.x += m.speed * STEP;
    if (m.x > m.target + m.radius) plunge(r, 'Missed grab');
    else if (m.age > .6 + .08 * (m.count - 1)) plunge(r, 'Fell short');
    return;
  }
  // Leg drive replaces lost energy, not direction. Pumping cannot reverse a
  // backswing. Faster spans and gusts change the instant of the next beat.
  const k = 9.6 + level * (4 + 2.3 * Math.sin(r.bar * .49));
  const energy = .5 * r.omega ** 2 + k * (1 - Math.cos(r.angle));
  const drive = clamp(k * (1 - Math.cos(r.pump ? .98 : .78)) - energy, -6, 3);
  r.omega += (-k * Math.sin(r.angle) + drive * r.omega + 2.1 * r.wind) * STEP;
  r.angle += r.omega * STEP;
  if (!r.started) return;
  r.held += STEP;
  const fatigue = Math.max(0, r.held - 1) ** 2 * (4.5 + 5 * level);
  for (let h = 0; h < 2; h++) {
    if (h === r.chalk?.hand) {
      r.grip[h] = Math.min(100, r.grip[h] + 115 * STEP);
      r.tape[h] = Math.min(100, r.tape[h] + 98 * STEP);
    } else {
      const load = (r.chalk ? 1.8 : 1) * (1 + Math.abs(r.wind) * .42 + (r.pump ? .32 : 0));
      r.tape[h] = Math.max(0, r.tape[h] - load * 3 * STEP);
      r.grip[h] = Math.max(0, r.grip[h] - load * (3.5 + (100 - r.tape[h]) * .024 + fatigue) * STEP);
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
    const { hand, x, start, count, target } = r.move;
    const t = (x - start) / (target - start);
    p.p += count * t;
    p.a = mix(r.angle, -.55, ease(t));
    for (const h of [0, 1]) {
      const lead = h === hand;
      p[h ? 'r' : 'l'] += lead ? x / GAP * ease(t * 5) : count * t * ease(t);
      p[h ? 'right' : 'left'] = lead ? ease(t * 5) : Math.sin(Math.PI * clamp(t));
    }
  }
  if (r.chalk) p[r.chalk.hand ? 'right' : 'left'] = Math.sin(Math.PI * r.chalk.t);
  if (r.fall) {
    p.p = p.l = p.r = r.fall.at;
    p.drop = r.fall.drop;
    p.drift = r.fall.drift;
    p.left = p.right = 1;
  }
  return p;
}
export function result(r) {
  const ms = Math.round(1000 * r.elapsed);
  const scores = r.bar ? [{ board: 'bars-v2', score: r.bar, stats: {} }] : [];
  if (r.finished && ms > 0 && ms <= 86400000) scores.push({ board: 'time-v2', score: 86400000 - ms, stats: { ms } });
  return scores;
}
