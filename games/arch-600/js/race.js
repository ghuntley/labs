export const STEP = 1 / 120;
export const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => (t = clamp(t), t * t * (3 - 2 * t));
export const zAt = bar => (300 - bar) * .52;
export const height = bar => 216 - 66 * ((bar - 300) / 300) ** 2;
export const slope = bar => Math.atan(132 * (300 - bar) / (300 * 156));
export const exposure = bar => 1 - ((bar - 300) / 300) ** 2;
export const clock = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(Math.floor(ms / 10) % 100).padStart(2, '0')}`;

export function race() {
  return { bar: 1, elapsed: 0, time: 0, started: false, finished: false,
    angle: -.19, omega: 0, pump: false, sway: 0, wind: 0, move: null, queued: null,
    next: 0, grip: [100, 100], tape: [100, 100], chalk: null, fall: 0,
    combo: 0, chain: 0, best: 0, falls: 0, dynos: 0, events: [] };
}

// Forward angle gates the skip. Charging supplies energy, not a timer bonus:
// even at full energy a release on the back swing won't launch you.
export const power = r => clamp(r.angle / .76);
export const skip = r => power(r) >= .83 ? 3 : power(r) >= .46 ? 2 : 1;
function reach(r, hand, bars) {
  if (r.move) {
    if (hand !== r.move.hand) r.queued = { hand, bars };
    return;
  }
  if (r.started && hand !== r.next) {
    r.events.push('alternate');
    return;
  }
  if (r.grip[hand] <= 0) { r.events.push('weak'); return; }
  r.started = true;
  const count = Math.min(600 - r.bar, bars);
  r.move = { hand, count, t: 0, duration: .285 + .061 * (count - 1) - Math.min(r.combo, 14) * .004 };
  if (count > 1) r.events.push('launch');
  r.omega = Math.max(r.omega, .72) + .28;
}
export function input(r, action) {
  if (action === 'release') {
    if (!r.pump) return;
    r.pump = false;
    if (!r.finished && !r.fall && !r.chalk && skip(r) > 1) reach(r, r.move ? 1 - r.move.hand : r.next, skip(r));
    return;
  }
  if (r.finished || r.fall || r.chalk) return;
  if (action === 'chalk') {
    if (r.move) { r.queued = 'chalk'; return; }
    const hand = r.grip[0] === r.grip[1] ? r.next : +(r.grip[1] < r.grip[0]);
    r.chalk = { hand, t: 0 };
    r.pump = false;
    r.events.push('chalk');
  } else if (action === 'pump') {
    if (!r.pump) r.omega = Math.max(0, r.omega) + 2.95;
    r.pump = true;
  } else if (action === 0 || action === 1) reach(r, action, 1);
}

function arrest(r) {
  r.falls++;
  r.fall = 2.35;
  r.combo = r.chain = r.angle = r.omega = 0;
  r.chalk = r.move = r.queued = null;
  r.pump = false;
  r.events.push('slip');
}
function catchBar(r) {
  const { hand, count } = r.move;
  const previous = r.bar;
  r.move = null;
  r.next = 1 - hand;
  r.bar += count;
  r.combo += count;
  r.chain = 1.55;
  r.best = Math.max(r.best, r.combo);
  r.dynos += +(count > 1);
  r.grip[hand] = Math.max(0, r.grip[hand] - .47 * count);
  r.tape[hand] = Math.max(0, r.tape[hand] - .92 * count);
  // New pivot is ahead of the centre of mass. Successive catches carry
  // forward velocity; gravity then turns it into forward displacement.
  r.angle = clamp(r.angle - .51 * count, -.78, .12);
  r.omega = clamp(r.omega + 1.42 + Math.min(1.25, r.combo * .15), .6, 3.5);
  r.events.push('grab');
  if (count > 1) r.events.push(`dyno${count}`);
  for (const b of [100, 300, 500, 600]) if (previous < b && r.bar >= b) r.events.push(b);
  r.finished = r.bar === 600;
  const queued = r.queued;
  r.queued = null;
  if (r.finished) r.pump = false;
  else if (queued === 'chalk') input(r, 'chalk');
  else if (queued) reach(r, queued.hand, queued.bars);
}

export function tick(r, windTime) {
  if (r.finished) return;
  r.time += STEP;
  if (r.started) r.elapsed += STEP;
  const t = windTime ?? r.time, high = exposure(r.bar);
  r.wind = (.1 + .9 * high ** 3) * (.68 * Math.sin(t * 1.74) + .32 * Math.sin(t * 4.1));
  r.sway += (r.wind * .19 - r.sway) * STEP * 3;
  if (r.fall) {
    if (r.fall > 1.78 && r.fall - STEP <= 1.78) r.events.push('arrest');
    r.fall = Math.max(0, r.fall - STEP);
    if (!r.fall) {
      r.grip.fill(84); r.tape.fill(88);
      r.events.push('reset');
    }
    return;
  }
  // Semi-implicit pendulum, with a driven downswing while pumping.
  const drive = r.pump ? Math.sign(r.omega || 1) * 5.3 : 0;
  r.omega += (drive - 19 * Math.sin(r.angle) - 1.16 * r.omega + r.wind * .66) * STEP;
  r.angle += r.omega * STEP;
  if (Math.abs(r.angle) > .95) { r.angle = Math.sign(r.angle) * .95; r.omega *= -.64; }
  r.chain = Math.max(0, r.chain - STEP);
  if (!r.chain) r.combo = 0;
  const free = (r.chalk ?? r.move)?.hand;
  for (let h = 0; h < 2; h++) {
    if (h === free && r.chalk) {
      r.grip[h] = Math.min(100, r.grip[h] + 102 * STEP);
      r.tape[h] = Math.min(100, r.tape[h] + 80 * STEP);
    } else if (r.started && h !== free) {
      const load = (free === undefined ? 1 : 1.66) * (1 + Math.abs(r.wind) * .32 + (r.pump ? .21 : 0));
      r.tape[h] = Math.max(0, r.tape[h] - load * 2.08 * STEP);
      r.grip[h] = Math.max(0, r.grip[h] - load * (2.59 + (100 - r.tape[h]) * .019) * STEP);
    }
  }
  if (r.started && r.grip.every((g, h) => g <= 0 || free === h)) { arrest(r); return; }
  if (r.chalk && (r.chalk.t += STEP / .84) >= 1) { r.chalk = null; r.events.push('fresh'); }
  if (r.move && (r.move.t += STEP / r.move.duration) >= 1) catchBar(r);
}

// World pose shared by first person, drone and live seats. Secure progress
// never depends on interpolated hand positions, frame rate or a camera cut.
export function pose(r) {
  const p = { bar: r.bar, p: r.bar, l: r.bar, r: r.bar, a: r.angle, sway: r.sway, drop: 0, left: 0, right: 0 };
  if (r.move) {
    const { hand, t, count } = r.move;
    p.p += count * ease(t);
    for (const h of [0, 1]) {
      const flight = count > 1;
      const u = h === hand ? ease(t / (flight ? .89 : .74)) : flight ? ease((t - .13) / .87) : ease((t - .46) / .54);
      p[h ? 'r' : 'l'] += u * count;
      p[h ? 'right' : 'left'] = Math.sin(u * Math.PI) * .84;
    }
  }
  if (r.chalk) p[r.chalk.hand ? 'right' : 'left'] = Math.sin(Math.PI * r.chalk.t);
  if (r.fall) {
    const t = 2.35 - r.fall;
    p.drop = t < .57 ? 4.7 * (t / .57) ** 2 : (4.7 - .91 * Math.sin((t - .57) * 9) * Math.exp(-2 * (t - .57))) * ease(r.fall / 1.48);
    p.left = p.right = clamp(p.drop * 4);
  }
  return p;
}
export function result(r) {
  const ms = Math.round(1000 * r.elapsed);
  const scores = [{ board: 'bars-v1', score: r.bar, stats: {} }];
  if (r.finished && ms > 0 && ms <= 86400000) scores.push({ board: 'time-v1', score: 86400000 - ms, stats: { ms } });
  return scores;
}
