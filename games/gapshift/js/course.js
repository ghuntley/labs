// Chainage in metres, +X right, -Z down the road. The public course never
// depends on a room's creation time or on the order sectors were streamed.
import { clamp, mix, smooth, stream } from '../../skyspine/js/course.js';
export { clamp, mix, smooth };
export const SEED = 0x71c506;
export const random = (id, salt = 0) => stream(id, SEED ^ salt);
export const LENGTH = 248, LANES = [-1, 1], LANE = 1.72, HALF = 1.31;
export const OPEN = 13.2, END = 7.45, FACE = HALF + 0.055, DECK = 1.62, ROOF = 4.42;
export const AXLES = [-6.26, -5.13, -4, 6.7, 10.26], TYRE = 0.52;
export const GRIP = 0.39, WHEEL = 0.06, REACH = LANE + FACE + 1;
export const COAST = 2 / 3, DRAG_TIME = 0.5;
export const LIP = 7.8, RUN = 8, HEIGHT = 1.27, RAMP = 1.04;
export const KICK = 50, KICK_HEIGHT = 1.14;
export const sector = s => Math.floor((s - 66) / LENGTH);
export const mod = (n, m) => (n % m + m) % m;
export function layout(id) {
  const rng = random(id), s = id * LENGTH + 112;
  // Every third sector trades the kicker for another independent crossing 96 m later.
  const first = id + Math.floor(id / 3), count = mod(id, 3) === 2 ? 2 : 1;
  const gates = Array.from({ length: count }, (_, i) => {
    const index = first + i, direction = (index & 1) ? 1 : -1;
    const width = [0.52, 0.44, 0.38][index] ?? (32 + Math.floor(rng() * 5)) / 100;
    const x = index ? direction * (0.65 + rng() * 0.78) : 0;
    const tow = index ? 27 + rng() * 2 : 27;
    // The near trailer reaches the ramp line slightly before the far one.
    // Their simultaneous overlap is OPEN/speed - 2*lead. A bike at 2/3
    // tow speed must also spend 2*REACH/v inside the moving walls. Leave
    // half the overlap for arrival error (1s later release = .5s earlier
    // arrival). Thus the *playable release interval* is also width seconds.
    const lead = (REACH / (tow * COAST) - width / 4 + WHEEL * width / OPEN) / (2 - 2 * WHEEL / OPEN);
    const speed = OPEN / (width + 2 * lead), beat = width / 2;
    return { index, s: s + 96 * i, x, direction, width, tow, speed, lead, beat,
      offset: index ? rng() * beat : 0.72, radius: Math.max(0.30, 0.45 - index * 0.05) };
  });
  const bales = [1, -1, 1].map((side, i) => ({ s: s + 24 + i * 8, x: side * (1.85 + rng() * 0.7) }));
  return { id, s, gates, bales, kicker: count === 1 ? s + KICK : null };
}
const ring = [];
export function block(id) {
  const slot = mod(id, 8);
  if (ring[slot]?.id !== id) ring[slot] = layout(id);
  return ring[slot];
}
export function upcoming(s) {
  const id = Math.max(0, sector(s)), { gates } = block(id);
  return gates.find(g => g.s + LIP + RUN >= s) || block(id + 1).gates[0];
}
// Keep intersecting roads, kickers and ramp abutments level. Both height and
// derivative match across the tile seam, including after a staggered pair.
export function height(s) {
  const t = mod(s - 112, LENGTH);
  return 1.25 * smooth(65, 78, t) * smooth(129, 114, t) + 1.9 * smooth(131, 174, t) * smooth(225, 174, t);
}
export function ground(s, x) {
  const c = block(sector(s));
  if (c.kicker && Math.abs(x) < 1.75 && s >= c.kicker - 6 && s <= c.kicker) return KICK_HEIGHT * (1 + (s - c.kicker) / 6);
  for (const g of c.gates) {
    const d = Math.abs(s - g.s);
    if (d >= LIP && d < LIP + RUN && Math.abs(x - g.x) < RAMP) return HEIGHT * (1 - (d - LIP) / RUN);
  }
  return 0;
}
// Snap the opening to one beat of the shared clock. Truck motion itself
// never wraps, so neither cab can reappear behind its own trailer.
export const passAt = (g, earliest) => earliest + mod(g.offset - earliest, g.beat);
export const phase = (g, clock) => clock - (g.at ?? g.offset);
export function truckX(g, clock, lane) {
  const u = (phase(g, clock) - lane * g.lead) * g.speed;
  // Ease in from the shoulders so both cabs are in the approach shot on
  // narrow screens. Full speed well before any solid can reach the road.
  const travel = u < -20 ? -20 + 14 * Math.tanh((u + 20) / 14) : Math.min(u, 170);
  return g.x + lane * g.direction * travel;
}
export function overlap(g, clock, x = g.x) {
  const half = Math.abs(x - g.x) >= GRIP + g.radius ? 0 :
    OPEN / (2 * g.speed) - Math.abs(g.lead + g.direction * (x - g.x) / g.speed);
  const t = phase(g, clock);
  return { width: Math.max(0, 2 * half), margin: half - Math.abs(t), t };
}
// Half of the safe arrival interval after the full wheel sweep, in seconds.
export const clearance = (g, v) => (OPEN / 2 - WHEEL) / g.speed + g.lead - REACH / v;
// The roller doors run along each trailer's two side rails. Their edges
// track the painted ramp line, never the player. u increases toward the cab.
export function door(g, centre, dir, side) {
  return clamp(dir * (g.x - centre) + side * (GRIP + g.radius), -OPEN / 2, OPEN / 2);
}

// Test the whole tick in truck-local coordinates. Clip the rider's segment
// against each solid expanded by its half-extents, including the sliding
// limits of the doors. No trigger plane or global 'miss' outside a truck.
function strike(g, lane, centre, r, prev, dt, w, length, bottom, top) {
  const dir = lane * g.direction, z = prev.s - g.s - lane * LANE, dz = r.s - prev.s;
  const u = dir * (prev.x - centre) + g.speed * dt, du = dir * (r.x - prev.x) - g.speed * dt;
  const y = prev.air, dy = r.air - y;
  let enter, exit;
  function clip(p, delta, lo, hi) {
    if (!delta) return p >= lo && p <= hi;
    const a = (lo - p) / delta, b = (hi - p) / delta;
    enter = Math.max(enter, Math.min(a, b)); exit = Math.min(exit, Math.max(a, b));
    return enter <= exit;
  }
  function box(a, b, low, high, near = -FACE, far = FACE) {
    enter = 0; exit = 1;
    return clip(z, dz, near - length, far + length) && clip(u, du, a - w, b + w) && clip(y, dy, low - top, high - bottom);
  }
  if (box(8.2, 11.41, 0.28, 4.05, -1.28, 1.28)) return 'Cab strike';
  for (const side of [-1, 1]) {
    if (box(10.83, 11.11, 2.44, 3.27, side * 1.53 - 0.08, side * 1.53 + 0.08)) return 'Cab strike';
  }
  if (Math.min(prev.air, r.air) + bottom <= 2 * TYRE) {
    for (const x of AXLES) {
      if (box(x - 0.095, x + 0.095, TYRE - 0.095, TYRE + 0.095, -1.09, 1.09)) return 'Axle strike';
      for (const side of [-1, 1]) {
        const axle = side * 1.09;
        if (!box(x - TYRE, x + TYRE, 0, 2 * TYRE, axle - 0.18, axle + 0.18)) continue;
        const t = du ? clamp((x - u) / du, enter, exit) : enter;
        const dx = Math.max(0, Math.abs(u + t * du - x) - w);
        const rise = y + t * dy - TYRE;
        const gap = Math.max(0, rise + bottom, -rise - top);
        if (dx * dx + gap * gap <= TYRE ** 2) return 'Wheel strike';
      }
    }
    if (box(-8.77, 10.73, 0.567, 0.807, -0.85, 0.85)) return 'Chassis strike';
  }
  for (const side of [-1, 1]) {
    if (box(-7.1, 7.1, 0.775, 1.465, side * 0.75 - 0.065, side * 0.75 + 0.065)) return 'Chassis strike';
  }
  if (box(-END, -OPEN / 2, DECK - 0.16, ROOF + 0.22) || box(OPEN / 2, END, DECK - 0.16, ROOF + 0.22)) return 'Bulkhead';
  if (box(-END, END, DECK - 0.16, DECK)) return 'Deck strike';
  if (box(-END, END, ROOF, ROOF + 0.22)) return 'Canopy strike';
  for (const side of [-1, 1]) {
    const face = side * HALF;
    for (const edge of [-1, 1]) {
      if (box(-OPEN / 2, OPEN / 2, DECK, ROOF, face - 0.055, face + 0.055) &&
        clip(edge * (prev.x - g.x), edge * (r.x - prev.x), GRIP + g.radius - w, Infinity)) return 'Side frame';
    }
  }
  return '';
}
export function contact(g, clock, r, prev = r, dt = 0) {
  for (const lane of LANES) {
    if (Math.abs(r.s - g.s - lane * LANE) > 1 + 1.61 + Math.abs(r.s - prev.s)) continue;
    const centre = truckX(g, clock, lane);
    if (Math.abs(centre - r.x) > 12 + g.speed * dt) continue;
    // The 2 m tyre envelope reaches the frame before the wider bars.
    const hit = strike(g, lane, centre, r, prev, dt, WHEEL, 1, 0, 0.76) ||
      strike(g, lane, centre, r, prev, dt, GRIP, 0.53, 0.76, 1.92);
    if (hit) return hit;
  }
  return '';
}
