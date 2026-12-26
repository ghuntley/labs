import { tuning } from './tuning.js';

// Metres: x right, y up, s down the basin (Three's -Z).
export const WATER = -1.22,
  STEP = tuning.timedInput.stepSec,
  AXLE = 0.324,
  WHEEL = 0.15,
  MAX_CARVE = tuning.ride.maxCarveMps,
  LAND_SPEED = tuning.ride.maxLandingMps;
const { ride, lipGrace, landingBuffer, counterCarve } = tuning;
const GRAVITY = ride.gravityMps2,
  // Signed outside-wheel clearance. Catch a truck straddling the lip,
  // with a little more room to roll back in as the suspension settles.
  RIM = -0.34,
  LANDING = -0.28;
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
// The arrows cross the pink discs downhill. The long edges of the green
// pair converge in plan; their outside edges are high.
pad('ramp', 0, 0, 3.8, 12.2, 0, 'green', 'black');
pad('circle', 1.35, 1.55, 5.4, 5.4, 2.7, 'pink', 'green', -33, -8, 13);
pad('circle', -1.35, 1.65, 5.4, 5.4, 2.7, 'pink', 'green', 40, -9, -11);
pad('pill', 1.54, 2.05, 2.48, 5.35, 1.04, 'green', 'purple', -16, -2, 15);
pad('pill', -1.28, 1.93, 2.38, 5.2, 0.96, 'green', 'purple', 16, -2, -15);
pad('rail', 0, 2.44, 1.62, 2.96, 0.055, 'purple', 'green');
pad('rail', 0, 2.59, 1.44, 2.86, 0.055, 'purple', 'green');
pad('rail', 0, 2.64, 1.26, 3.86, 0.055, 'purple', 'green');
pad('dock', 0, 2.74, 10, 8, 0, 'black', 'black');

// The brackets painted on the pad and the landing judge use the same
// local coordinates. On the dock the target is the finish stripe.
export function sweetSpot(p) {
  if (p.shape === 'dock') return { halfWidth: 0.85, halfLength: 0.46, v: -3.16 };
  const pink = p.shape === 'circle';
  return { halfWidth: p.width * (pink ? 0.22 : 0.18), halfLength: p.length * (pink ? 0.33 : 0.3), v: 0 };
}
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

// Project the actual velocity into the pad's frame, not the other way
// around. The mesh, wheels and runout all use this same heading.
export function turn(p, r) {
  const dx = r.heading ?? r.vx / r.speed;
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
  return wheelRoom(p, trucks(p, r)) >= RIM;
}
// Distance down the basin to the last supported position, including the
// outside front wheel in a carve. The footprint is convex on every pad.
function runout(p, r) {
  const patch = trucks(p, r);
  let low = 0,
    high = p.length + p.width;
  for (let i = 0; i < 12; i++) {
    const d = (low + high) / 2;
    if (wheelRoom(p, patch, d) >= RIM) low = d;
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
    grace: 0,
    buffer: null,
    flight: 0,
    air: 0,
    age: 0,
    state: 'roll',
    reason: '',
    impact: 0,
    perfect: false,
    streak: 0,
    bestStreak: 0,
    landing: null,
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

export const olliePower = r => r.buffer?.charge ?? r.charge;

// Nominal flat-ground range. The lip supplies the vertical component of
// rolling velocity; lifting off into a lower bank buys more time in the air.
export function range(r) {
  return mix(ride.tapRangeM, ride.fullRangeM, olliePower(r)) + ride.rangePerSpeedSec * (r.speed - ride.referenceSpeedMps);
}
function launch(r) {
  const n = course[r.count].normal;
  // Count the coast off the lip as part of the jump, so even a late
  // charged release doesn't sail straight over the short purple boxes.
  const airtime = range(r) / r.speed - r.grace;
  const vy = (GRAVITY * airtime) / 2 - (r.vx * n.x + r.speed * n.s) / n.y;
  // Estimate time back to course height for the meter and animation only.
  // Nothing about the destination changes the takeoff impulse or trajectory.
  const flight = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * GRAVITY * r.y))) / GRAVITY;
  return { vy, flight };
}
export function cue(r) {
  const p = course[r.count],
    next = course[r.count + 1];
  const dx = next ? next.x - r.x : 0;
  if (!next || r.state !== 'roll') {
    // Keep the direction visible through the longer crossings. Don't call
    // for a full flick to correct a small offset on the straight boxes.
    const cross = r.state === 'air' && p.x !== next.x && r.air < 0.7 && Math.abs(dx) > 0.65;
    return { left: 0, ready: false, dx, cross, reach: 0, latest: 0 };
  }
  const left = r.grace ? 0 : runout(p, r);
  const landing = r.s + left + launch(r).flight * r.speed;
  const inset = next.shape === 'pill' ? 1.04 : next.shape === 'circle' ? 1.12 : 0.72;
  const reach = Math.max(0, landing - next.start - inset);
  const latest = Math.max(0, landing - next.end + 0.28);
  return { left, ready: reach > 0 && left <= reach && left >= latest, dx, reach, latest };
}
// Disarming input must not refill the time left to coast off the lip.
export function cancelOllie(r) {
  r.charge = 0;
  r.buffer = null;
}
function pop(r) {
  Object.assign(r, launch(r));
  r.state = 'air';
  r.air = r.grace = 0;
  if (!r.buffer) r.charge = 0; // A fresh hold after a queued pop belongs to the next ollie.
  r.buffer = null;
  return 'pop';
}
function fall(r, reason) {
  r.reason = reason;
  r.state = 'fall';
  r.streak = 0;
  r.landing = null;
  r.perfect = false;
  r.air = r.grace = 0;
  cancelOllie(r);
  r.lean = Math.sign(r.lean || r.x || 1);
  return 'slip';
}
export function balance(p, r, { sin, cos } = trucks(p, r)) {
  // Project the rider's weight vertically back onto the bank. Standing
  // perpendicular to a steep face already puts weight downhill.
  const dx = 0.78 * p.normal.x + 0.4 * r.lean * (cos * p.right.x - sin * p.forward.x);
  const ds = 0.78 * p.normal.s + 0.4 * r.lean * (cos * p.right.s - sin * p.forward.s);
  const offset = Math.hypot(dx, ds);
  const stable = offset <= 0.61 && Math.abs(r.lean) <= 1 && Math.abs(r.vx) <= LAND_SPEED;
  return { dx, ds, offset, stable };
}
function land(r, p) {
  const patch = trucks(p, r);
  const { u, v } = patch;
  const room = wheelRoom(p, patch);
  r.air = 0;
  if (room < LANDING) {
    if (p.id === r.count || v < -p.length / 2 + AXLE + LANDING) return fall(r, 'short');
    if (v > p.length / 2 - AXLE - LANDING) return fall(r, 'long');
    return fall(r, 'edge');
  }
  const { dx, ds, offset, stable } = balance(p, r, patch);
  // Bend the knees on impact: the rider's weight comes back over the trucks.
  const weight = clearance(p, r.x + 0.55 * dx, r.s + 0.55 * ds);
  if (!stable || weight < RIM) return fall(r, 'balance');
  r.state = 'roll';
  r.impact = 1;
  r.perfect = false;
  r.landing = null;
  if (p.id === r.count) return 'land'; // early hop back onto the takeoff surface
  const target = sweetSpot(p);
  const save = Math.min(room, weight) < 0.035;
  r.perfect =
    !save && Math.abs(u) <= target.halfWidth && Math.abs(v - target.v) <= target.halfLength &&
    offset < 0.28 && Math.abs(r.vx) < 1.8;
  r.streak = save ? 0 : r.streak + 1;
  r.bestStreak = Math.max(r.bestStreak, r.streak);
  // Only a rim catch pushes inward. Sample the local edge slope so a
  // rear-wheel skim on a straight lip doesn't steer the board sideways.
  const nudge = save ? (clearance(p, r.x + 0.1, r.s) - clearance(p, r.x - 0.1, r.s)) / 0.2 : 0;
  r.landing = { x: r.x, y: r.y, s: r.s, time: r.time, grade: save ? 'edge' : r.perfect ? 'perfect' : 'clean', nudge };
  r.vx *= save ? 0.18 : 0.72;
  const kick = save ? -0.08 : 0.12 + 0.055 * r.streak + (r.perfect ? 0.24 : 0);
  r.speed = clamp(r.speed + kick, 4, 7.1);
  r.count++;
  if (r.count === 8) {
    r.state = 'win';
    cancelOllie(r);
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
function carve(vx, steer, acceleration, grip, dt, drift = 0) {
  const push = acceleration * steer;
  let next = vx + (push + drift - grip * vx) * dt;
  if (counterCarve.enabled && vx * steer < 0 && vx * next > 0) {
    // Brake only the old slide, never boost the new one. Fade near zero so
    // fine uphill corrections still balance against the bank's pull.
    const gain = (counterCarve.brakeGainRatio - 1) * clamp(Math.abs(vx) / counterCarve.fullBrakeMps);
    next += Math.sign(steer) * Math.min(Math.abs(next), Math.abs(push) * gain * dt);
  }
  return clamp(next, -MAX_CARVE, MAX_CARVE);
}
// Fixed ticks; caller consumes a release exactly once, even between frames.
export function step(r, { steer = 0, pump = 0, hold = false, release = false, releaseOffsetSec = 0 }) {
  const dt = STEP;
  r.impact = Math.max(0, r.impact - dt * 4);
  if (r.state === 'fall' || r.state === 'win') {
    const splash = r.state === 'fall' && r.age < SPLASH && r.age + dt >= SPLASH;
    r.age = Math.min(4, r.age + dt);
    return splash ? 'splash' : null;
  }
  const p = course[r.count];
  // Store one release, not a held button. A second release replaces it;
  // a second hold can start charging without lengthening that first jump.
  if (release) {
    r.buffer = null;
    if (r.state === 'air') {
      if (landingBuffer.enabled) {
        r.buffer = { charge: r.charge, untilSec: r.time + releaseOffsetSec + landingBuffer.windowSec };
      }
      r.charge = 0;
    }
  } else if (hold) {
    r.charge = clamp(r.charge + dt * (r.count < 2 ? ride.initialChargePerSec : ride.chargePerSec));
  } else r.charge = 0;
  r.time += dt;
  r.lean = mix(r.lean, steer, dt * ride.leanPerSec);
  if (r.state === 'roll') {
    // Settle the kick on the wheels. Pop quickly to carry it across the
    // next gap. The pink discs give more breathing room than the boxes.
    const pace = p.id ? 5.02 + p.id * 0.055 : 5.32;
    const target = pace + pump * ride.pumpSpeedMps + olliePower(r) * ride.chargeSpeedMps;
    r.speed = mix(r.speed, target, dt * (ride.paceResponsePerSec + ride.impactResponsePerSec * r.impact));
    if (release || r.buffer) {
      if (!r.grace && !contact(p, r)) return fall(r, 'edge');
      return pop(r);
    }
    // Extra grip and a brief inward impulse on a save fade with compression.
    // Otherwise only the stick and downhill gravity change the rider's line.
    const drift = ride.bankPullRatio * GRAVITY * p.normal.y * p.normal.x;
    const nudge = ride.rimNudgeMps2 * r.impact * (r.landing?.nudge || 0);
    const grip = ride.groundGripPerSec + ride.impactGripPerSec * r.impact;
    r.vx = carve(r.vx, steer, ride.groundCarveMps2, grip, dt, drift + nudge);
    r.x += r.vx * dt;
    r.s += r.speed * dt;
    r.y = floorAt(r.count, r.x, r.s);
    if (!contact(p, r)) {
      // Coast through the front lip only. Never turn a side exit into a
      // second runway, rewind the board or add a new network pose.
      if (p.end - r.s > lipGrace.frontBandM) return fall(r, 'edge');
      r.grace += dt;
      if (!lipGrace.enabled || r.grace > lipGrace.windowSec) return fall(r, 'late');
    } else r.grace = 0;
  } else {
    const x = r.x,
      s = r.s,
      was = r.y - floorAt(r.count, x, s);
    r.air = clamp(r.air + dt / r.flight);
    // Ease into smaller nudges as the board descends toward the actual
    // surface. The flight timer alone can't account for a high or low bank.
    const settle = ease(-r.vy / ride.settleDescentMps) * ease(1 - was / ride.settleHeightM);
    const push = mix(ride.airCarveMps2, ride.settleCarveMps2, settle);
    const drag = mix(ride.airDragPerSec, ride.settleDragPerSec, settle);
    r.vx = carve(r.vx, steer, push, drag, dt);
    r.x += r.vx * dt;
    r.s += r.speed * dt;
    r.y += (r.vy - 0.5 * GRAVITY * dt) * dt;
    r.vy -= GRAVITY * dt;
    const above = r.y - floorAt(r.count, r.x, r.s);
    // Check expiry at the swept contact time, not at the end of the step.
    // A valid release survives until the first grounded step, exactly once.
    const t = above > 0 ? 1 : was > 0 ? was / (was - above) : 0;
    if (r.buffer && r.time - (1 - t) * dt > r.buffer.untilSec) r.buffer = null;
    if (above <= 0) {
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
