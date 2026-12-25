// Metres: x right, y up, s down the basin (Three's -Z).
export const WATER = -1.22,
  STEP = 1 / 120,
  AXLE = 0.324,
  WHEEL = 0.15;
const GRAVITY = 11.8;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
export const course = [];
let edge = -5;
// Intrinsic degrees: yaw turns right, pitch lifts the nose, roll lifts the
// right edge. Width, length and corner radius are measured ON the slope.
function pad(shape, x, gap, width, length, radius, top, wall, yaw = 0, pitch = 0, roll = 0) {
  const [a, b, c] = [yaw, pitch, roll].map(d => (d * Math.PI) / 180);
  const sa = Math.sin(a),
    ca = Math.cos(a),
    sb = Math.sin(b),
    cb = Math.cos(b),
    sc = Math.sin(c),
    cc = Math.cos(c);
  const forward = { x: sa * cb, y: sb, s: ca * cb };
  const right = { x: ca * cc - sa * sb * sc, y: cb * sc, s: -sa * cc - ca * sb * sc };
  const normal = { x: -ca * sc - sa * sb * cc, y: cb * cc, s: sa * sc - ca * sb * cc };
  // Project the rounded rectangle, not its bounding box, onto each axis.
  const extent = (u, v) =>
    (width / 2 - radius) * Math.abs(u) + (length / 2 - radius) * Math.abs(v) + radius * Math.hypot(u, v);
  const half = extent(right.s, forward.s);
  const start = edge + gap;
  edge = start + 2 * half;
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
    yaw,
    pitch,
    roll,
    right,
    forward,
    normal,
    rise: extent(right.y, forward.y),
    start,
    end: edge,
    s: start + half,
  });
}
// Frames 54–64: the arrows cross the two pink discs downhill. The long
// edges of the green pair converge in plan; their OUTSIDE edges are high.
// The apparent taper of the three purple boxes (65–76) is perspective.
pad('ramp', 0, 0, 3.8, 12.2, 0, 'green', 'black');
pad('circle', 1.35, 1.55, 5.4, 5.4, 2.7, 'pink', 'green', -33, -8, 13);
pad('circle', -1.35, 1.65, 5.4, 5.4, 2.7, 'pink', 'green', 40, -9, -11);
pad('pill', 1.54, 2.05, 2.48, 5.35, 1.04, 'green', 'purple', -16, -2, 15);
pad('pill', -1.28, 1.93, 2.38, 5.2, 0.96, 'green', 'purple', 16, -2, -15);
pad('rail', 0, 2.2, 1.65, 3.2, 0.055, 'purple', 'green');
pad('rail', 0, 2.35, 1.46, 3.1, 0.055, 'purple', 'green');
pad('rail', 0, 2.4, 1.28, 4.1, 0.055, 'purple', 'green');
pad('dock', 0, 2.5, 10, 8, 0, 'black', 'black');

export function heightAt(p, x, s) {
  const n = p.normal;
  return -(n.x * (x - p.x) + n.s * (s - p.s)) / n.y;
}
// Height datum for vertical sweeps and basin-v1's unsigned air clearance.
// Off the sides, stop at the lowest/highest rim instead of extending a
// bank below water. Crossing the datum in the gap is a miss, never a landing.
function level(p, x, s) {
  return clamp(heightAt(p, x, s), -p.rise, p.rise);
}
export function floorAt(count, x, s) {
  const here = course[count],
    next = course[count + 1];
  if (!next || s <= here.end) return level(here, x, s);
  if (s >= next.start) return level(next, x, s);
  return mix(level(here, x, s), level(next, x, s), (s - here.end) / next.gap);
}
export function pointOn(p, u, v, h = 0) {
  const { right: a, forward: b, normal: n } = p;
  return { x: p.x + u * a.x + v * b.x + h * n.x, y: u * a.y + v * b.y + h * n.y, s: p.s + u * a.s + v * b.s + h * n.s };
}
// Invert the horizontal projection of the two surface axes. A yaw-only
// inverse would shrink the usable area on the uphill side of a bank.
export function local(p, x, s) {
  const dx = x - p.x,
    ds = s - p.s;
  return {
    u: (p.forward.s * dx - p.forward.x * ds) / p.normal.y,
    v: (p.right.x * ds - p.right.s * dx) / p.normal.y,
  };
}
function margin(p, u, v) {
  const a = Math.abs(u) - p.width / 2 + p.radius,
    b = Math.abs(v) - p.length / 2 + p.radius;
  return p.radius - (a > 0 && b > 0 ? Math.sqrt(a * a + b * b) : Math.max(a, b));
}
export function clearance(p, x, s) {
  const { u, v } = local(p, x, s);
  return margin(p, u, v);
}

// Follow the long axis on the green banks, cut across the discs. Neutral
// steering gently recentres the rider, but never supplies a whole crossover.
function track(p, r) {
  const line = (p.forward.x / p.forward.s) * (p.shape === 'circle' ? 0.35 : 1);
  const error = p.x + line * (r.s - p.s) - r.x;
  return line + clamp(error * 0.43, -0.32, 0.32) * (1 - Math.abs(r.lean)) + r.lean * 0.58;
}
// Heading in the pad's tangent plane. The mesh and the contact patch use
// this same turn, so even a steered board has all four wheels on the plane.
export function turn(p, r) {
  const dx = track(p, r);
  return Math.atan2(p.forward.s * dx - p.forward.x, p.right.x - p.right.s * dx);
}
function trucks(p, r) {
  const { u, v } = local(p, r.x, r.s),
    a = turn(p, r);
  return { u, v, sin: Math.sin(a), cos: Math.cos(a) };
}
function wheelRoom(p, patch, distance = 0) {
  const { u, v, sin, cos } = patch;
  let room = Infinity;
  for (let a = -AXLE; a <= AXLE; a += 2 * AXLE) {
    const x = u + (distance + a) * sin,
      z = v + (distance + a) * cos;
    room = Math.min(room, margin(p, x + WHEEL * cos, z - WHEEL * sin), margin(p, x - WHEEL * cos, z + WHEEL * sin));
  }
  return room;
}
export function contact(p, r) {
  return wheelRoom(p, trucks(p, r)) >= 0;
}
// Distance down the basin to the last supported position, including the
// outside front wheel in a carve. The footprint is convex on every pad.
function runout(p, r) {
  const patch = trucks(p, r);
  let low = 0,
    high = p.length + p.width;
  for (let i = 0; i < 12; i++) {
    const d = (low + high) / 2;
    if (wheelRoom(p, patch, d) >= 0) low = d;
    else high = d;
  }
  return low * (p.forward.s * patch.cos + p.right.s * patch.sin);
}
export function rider(style = 0) {
  return {
    style,
    x: 0,
    s: 0,
    y: 0,
    vx: 0,
    vy: 0,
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

// Nominal flat-ground range. The lip supplies the vertical component of
// rolling velocity; lifting off into a lower bank buys more time in the air.
export function range(r) {
  const p = course[r.count + 1];
  const base = p.shape === 'pill' ? 2.05 : p.shape === 'rail' ? 1.65 : 1.85;
  return p.gap + base + 0.86 * r.charge + 0.21 * (r.speed - 5.3);
}
function launch(r) {
  const p = course[r.count],
    next = course[r.count + 1];
  const vx = r.speed * track(p, r);
  const vy = (GRAVITY * range(r)) / (2 * r.speed) - (vx * p.normal.x + r.speed * p.normal.s) / p.normal.y;
  const assist = next.shape === 'pill' ? 1.14 : 1.4;
  const line = clamp((next.x - r.x) * 0.8, -assist, assist);
  // Estimate the descending intersection for the meter and animation only.
  // Actual touchdown below uses the steered path, not a fixed timer.
  const v = vy + (r.speed * next.normal.s) / next.normal.y;
  const h = r.y - heightAt(next, r.x + line, r.s);
  const flight = (v + Math.sqrt(Math.max(0, v * v + 2 * GRAVITY * h))) / GRAVITY;
  return { vx, vy, line, flight };
}
export function cue(r) {
  const p = course[r.count],
    next = course[r.count + 1];
  const dx = next ? next.x - r.x : 0;
  if (!next || r.state !== 'roll') return { left: 0, ready: false, dx, reach: 0, latest: 0 };
  const left = runout(p, r);
  const landing = r.s + left + launch(r).flight * r.speed;
  const inset = next.shape === 'pill' ? 1.08 : next.shape === 'circle' ? 0.85 : 0.55;
  const reach = Math.max(0, landing - next.start - inset);
  const latest = Math.max(0, landing - next.end + 0.82);
  return { left, ready: left <= reach && left >= latest, dx, reach, latest };
}
function pop(r) {
  Object.assign(r, launch(r));
  r.state = 'air';
  r.air = r.charge = 0;
  return 'pop';
}
function fall(r, reason) {
  r.reason = reason;
  r.state = 'fall';
  r.charge = r.air = 0;
  r.lean = Math.sign(r.lean || r.x || 1);
  return 'slip';
}
function land(r, p) {
  const patch = trucks(p, r);
  const { u, v, sin, cos } = patch;
  r.air = 0;
  if (wheelRoom(p, patch) < 0) {
    if (p.id === r.count || v < -p.length / 2 + AXLE) return fall(r, 'short');
    if (v > p.length / 2 - AXLE) return fall(r, 'long');
    return fall(r, 'edge');
  }
  // Project the rider's weight vertically back onto the bank. Standing
  // perpendicular to a steep face already puts weight downhill.
  const dx = 0.78 * p.normal.x + 0.4 * r.lean * (cos * p.right.x - sin * p.forward.x);
  const ds = 0.78 * p.normal.s + 0.4 * r.lean * (cos * p.right.s - sin * p.forward.s);
  const balance = Math.hypot(dx, ds);
  if (clearance(p, r.x + dx, r.s + ds) < 0 || balance > 0.39 || (Math.abs(r.lean) > 0.94 && Math.abs(r.vx) > 2.45))
    return fall(r, 'balance');
  r.state = 'roll';
  r.impact = 1;
  r.perfect = false;
  if (p.id === r.count) return 'land'; // early hop back onto the takeoff surface
  r.perfect = Math.abs(u) < p.width * 0.26 && balance < 0.23 && v > -p.length / 2 + 0.5;
  r.speed = clamp(r.speed + (r.perfect ? 0.23 : -0.25), 4.45, 6.65);
  r.count++;
  if (r.count === 8) {
    r.state = 'win';
    r.charge = 0;
    return 'win';
  }
  return 'land';
}
export const SPLASH = 0.52;
// Slip off the same local edge on the player's screen and on remote seats.
export function waterEntry(r) {
  const here = course[r.count],
    next = course[r.count + 1];
  if (r.s > here.end - 0.42 && r.s < next.start + 0.42) return { x: r.x + 0.6 * r.lean, s: here.end + next.gap / 2 };
  if (r.s > next.end - 0.42) return { x: r.x + 0.6 * r.lean, s: next.end + 0.86 };
  const p = r.s < here.end ? here : next;
  const { u, v } = local(p, r.x, r.s);
  const side = Math.sign(u || r.lean || 1);
  const entry = pointOn(p, side * (Math.max(p.width / 2, Math.abs(u)) + 0.7), v + 0.3);
  return { x: entry.x, s: entry.s };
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
  const p = course[r.count];
  r.time += dt;
  r.charge = hold ? clamp(r.charge + dt * 2.65) : release ? r.charge : 0;
  r.lean = mix(r.lean, steer, dt * 9);
  if (r.state === 'roll') {
    r.speed = mix(r.speed, 5.32 + pump * 1.06 + r.charge * 0.23, dt * 2.15);
    if (release) return contact(p, r) ? pop(r) : fall(r, 'edge');
    r.vx = r.speed * track(p, r);
    r.x += r.vx * dt;
    r.s += r.speed * dt;
    r.y = heightAt(p, r.x, r.s);
    if (!contact(p, r)) {
      const { u, v } = local(p, r.x, r.s);
      return fall(r, p.length / 2 - v < p.width / 2 - Math.abs(u) ? 'late' : 'edge');
    }
  } else {
    const before = r.air,
      x = r.x,
      s = r.s,
      was = r.y - floorAt(r.count, x, s);
    r.air = clamp(before + dt / r.flight);
    r.vx = mix(r.vx, steer * 2.96, dt * 7.5);
    r.x += r.vx * dt + r.line * (ease(r.air) - ease(before));
    r.s += r.speed * dt;
    r.y += (r.vy - 0.5 * GRAVITY * dt) * dt;
    r.vy -= GRAVITY * dt;
    const above = r.y - floorAt(r.count, r.x, r.s);
    if (above <= 0) {
      // Sweep the last tick so a fast truck cannot skip a rounded lip.
      const t = was > 0 ? was / (was - above) : 0;
      r.x = mix(x, r.x, t);
      r.s = mix(s, r.s, t);
      r.y = floorAt(r.count, r.x, r.s);
      if (r.s <= p.end) return land(r, p);
      const next = course[r.count + 1];
      return r.s < next.start ? fall(r, 'short') : land(r, next);
    }
  }
  return null;
}
