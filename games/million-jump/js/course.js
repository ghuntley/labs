// Metres along the basin, positive right. The wheel plane is y=0 on every pad.
export const WATER = -1.22,
  STEP = 1 / 120;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
export const course = [];
let edge = -5;
function pad(shape, x, gap, width, length, radius, top, wall) {
  const start = edge + gap;
  edge = start + length;
  course.push({
    id: course.length,
    shape,
    x,
    gap,
    width,
    length,
    radius,
    top,
    wall,
    start,
    end: edge,
    s: start + length / 2,
  });
}
pad('ramp', 0, 0, 3.8, 12.2, 0, 'green', 'black');
pad('circle', 0.45, 1.65, 5.8, 5.8, 2.9, 'pink', 'green');
pad('pill', 1.9, 2.05, 3.55, 5.25, 1.775, 'green', 'purple');
pad('pill', -0.9, 2.25, 3.15, 4.85, 1.575, 'green', 'purple');
pad('rail', 0.42, 2.15, 1.75, 4.6, 0.09, 'green', 'purple');
pad('square', 0.2, 2.4, 2.32, 2.32, 0.09, 'purple', 'green');
pad('square', -0.18, 2.55, 2.18, 2.18, 0.09, 'green', 'purple');
pad('rail', 0, 2.45, 1.4, 4.45, 0.07, 'purple', 'green');
pad('dock', 0, 2.65, 10, 8, 0, 'black', 'black');

// Half-width of the actual riding surface at the axles, including curved ends.
export function span(p, s) {
  const d = Math.min(s - p.start, p.end - s);
  if (d < 0) return 0;
  const inset = Math.max(0, p.radius - d);
  return p.width / 2 - p.radius + Math.sqrt(p.radius ** 2 - inset ** 2);
}
export function rider(style = 0) {
  return {
    style,
    x: 0,
    s: 0,
    y: 0,
    vx: 0,
    speed: 4.3,
    lean: 0,
    time: 0,
    count: 0,
    charge: 0,
    flight: 0,
    air: 0,
    line: 0,
    age: 0,
    state: 'roll',
    reason: '',
    impact: 0,
    perfect: false,
  };
}
export const timeScore = ms => 30000 - ms; // Highest integer wins on the shared board.
export const timeLabel = ms => (ms / 1000).toFixed(3) + ' s';
export const records = {
  initial: { best: 0, ms: 0 },
  legacy: () => null,
  valid: d =>
    !!d &&
    Object.keys(d).length === 2 &&
    Number.isInteger(d.best) &&
    d.best >= 0 &&
    d.best <= 8 &&
    (d.best === 8 ? Number.isInteger(d.ms) && d.ms >= 7000 && d.ms <= 20000 : d.ms === 0),
  describe: d => (d.ms ? `Fastest clean run · ${timeLabel(d.ms)}` : `Best run · ${d.best}/8`),
};
export function bestOf(d, r) {
  if (r.state === 'win') return { best: 8, ms: Math.min(d.ms || Infinity, Math.round(1000 * r.time)) };
  return { best: Math.max(d.best, r.count), ms: d.ms };
}

// A tap at the lip still has enough range. Compression adds about a metre,
// allowing an earlier release. Fast pumps carry a little extra distance.
export function range(r) {
  const p = course[r.count + 1];
  return p.gap + (p.length < 3 ? 0.83 : 1.1) + 1.02 * r.charge + 0.21 * (r.speed - 5.3);
}
export function cue(r) {
  const p = course[r.count],
    next = course[r.count + 1];
  const left = p.end - r.s;
  const reach = next ? range(r) - next.gap : 0;
  // Leave enough roll-out on the tiny pads to set up the next pop.
  const latest = next ? Math.max(0, reach - next.length + 0.65) : 0;
  const ready = r.state === 'roll' && left <= reach - 0.26 && left >= latest;
  return { left, ready, dx: next ? next.x - r.x : 0, reach, latest };
}
function pop(r) {
  const p = course[r.count + 1];
  r.flight = range(r) / r.speed;
  r.state = 'air';
  r.air = r.charge = 0;
  // A natural carve towards the next pad, not a snap. Long crossovers still
  // need a steering input. The rider can correct the entire line in the air.
  r.line = clamp((p.x - r.x) * 0.69, -1.17, 1.17);
  return 'pop';
}
function fall(r, reason) {
  r.reason = reason;
  r.state = 'fall';
  r.charge = r.y = r.air = 0;
  r.lean = Math.sign(r.lean || r.x || 1);
  return 'slip';
}
function land(r) {
  const p = course[r.count + 1],
    side = r.x - p.x;
  r.y = r.air = 0;
  if (r.s < p.start + 0.09) {
    // A launch far back on the runway may land on the same surface.
    // Don't award a pad or let the rider fall through solid concrete.
    const here = course[r.count];
    if (r.s < here.end - 0.16 && Math.abs(r.x - here.x) + 0.12 < span(here, r.s)) {
      r.state = 'roll';
      r.perfect = false;
      r.impact = 1;
      return 'land';
    }
    return fall(r, 'short');
  }
  if (r.s > p.end - 0.23) return fall(r, 'long');
  // Both the contact patch and projected centre of mass must be supported.
  const room = span(p, r.s) - 0.105;
  if (Math.abs(side) > room) return fall(r, 'edge');
  if (Math.abs(side + r.lean * 0.4) > room || (Math.abs(r.lean) > 0.94 && Math.abs(r.vx) > 2.45))
    return fall(r, 'balance');
  r.perfect = Math.abs(side) < room * 0.55 && Math.abs(r.lean) < 0.46 && r.s > p.start + 0.35;
  r.speed = clamp(r.speed + (r.perfect ? 0.23 : -0.25), 4.45, 6.65);
  r.vx *= 0.18;
  r.impact = 1;
  r.count++;
  if (r.count === 8) {
    r.state = 'win';
    r.charge = 0;
    return 'win';
  }
  r.state = 'roll';
  return 'land';
}
export const SPLASH = 0.52;
// Aim the tumble at open water, even when slipping off the near side of
// a pad. The same computation on remote seats locates their spray.
export function waterEntry(r) {
  const here = course[r.count],
    next = course[r.count + 1];
  const on = r.s <= here.end ? here : next;
  const width = span(on, r.s);
  if (r.s < here.end - 0.27 || (r.s > next.start + 0.22 && r.s < next.end - 0.41)) {
    const edge = Math.sign(r.x - on.x || r.lean);
    return { x: on.x + edge * (Math.max(width, Math.abs(r.x - on.x)) + 0.79), s: r.s + 0.42 };
  }
  return { x: r.x + 0.6 * r.lean, s: r.s >= next.end - 0.41 ? next.end + 0.92 : here.end + next.gap / 2 };
}
// Fixed ticks; caller consumes a release exactly once, even between frames.
export function step(r, { steer = 0, pump = 0, hold = false, release = false }) {
  const dt = STEP;
  r.impact = Math.max(0, r.impact - dt * 4);
  if (r.state === 'fall' || r.state === 'win') {
    const splash = r.state === 'fall' && r.age < SPLASH && r.age + dt >= SPLASH;
    r.age = Math.min(4, r.age + dt);
    return splash ? 'splash' : null;
  }
  const p = course[r.count],
    rolling = r.state === 'roll';
  r.time += dt;
  r.charge = hold ? clamp(r.charge + dt * 2.65) : release ? r.charge : 0;
  r.lean = mix(r.lean, steer, dt * 9);
  if (rolling) {
    r.speed = mix(r.speed, 5.32 + pump * 1.06 + r.charge * 0.23, dt * 2.15);
    if (release) return pop(r);
  }
  const settle = rolling && !steer ? clamp((p.x - r.x) * 1.65, -0.96, 0.96) : 0;
  r.vx = mix(r.vx, steer * 2.96 + settle, dt * (rolling ? 10 : 7.5));
  r.x += r.vx * dt;
  r.s += r.speed * dt;
  if (rolling) {
    if (r.s > p.end + 0.15) return fall(r, 'late');
    const support = span(p, clamp(r.s, p.start + 0.2, p.end - 0.32));
    if (Math.abs(r.x - p.x) > support + 0.05) return fall(r, 'edge');
  } else {
    const before = r.air;
    r.air = clamp(before + dt / r.flight);
    r.x += r.line * (ease(r.air) - ease(before));
    r.y = 8.6 * r.flight ** 2 * r.air * (1 - r.air);
    if (r.air >= 1) return land(r);
  }
  return null;
}
