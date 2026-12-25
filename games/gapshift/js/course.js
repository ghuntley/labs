// Chainage in metres, +X right, -Z down the road. The public course never
// depends on a room's creation time or on the order sectors were streamed.
import { clamp, mix, smooth, stream } from '../../skyspine/js/course.js';
export { clamp, mix, smooth };
export const SEED = 0x71c506;
export const random = (id, salt = 0) => stream(id, SEED ^ salt);
export const LENGTH = 248, PERIOD = 2.4, OPEN = 14.4, LANE = 1.72, HALF = 1.31;
export const EDGE = 0.16, REACH = HALF + LANE + 0.12;
export const LIP = 7.8, RUN = 8, HEIGHT = 1.27, DECK = 1.06, ROOF = 4.42;
export const KICK = 50, KICK_HEIGHT = 1.14;
export const sector = s => Math.floor((s - 66) / LENGTH);
export const mod = (n, m) => (n % m + m) % m;
export function layout(id) {
  const rng = random(id), s = id * LENGTH + 112, double = mod(id, 3) === 2;
  const first = id + Math.floor(id / 3);
  const offset = first ? rng() * PERIOD : 0.72;
  const gates = Array.from({ length: double ? 2 : 1 }, (_, i) => {
    const index = first + i, direction = (index & 1) ? 1 : -1;
    const width = Math.max(0.40, 0.85 - Math.max(0, index) * 0.048 - (index ? rng() * 0.06 : 0));
    const x = !index ? 0.18 : direction * Math.min(1.53, 0.22 + index * 0.29 + rng() * 0.25);
    return { index, s: s + 96 * i, x, direction, width, speed: OPEN / width,
      // The follow-up is reachable at 20–24 m/s including the first landing.
      offset: i ? mod(offset + 4.46 + rng() * 0.55, PERIOD) : offset,
      radius: Math.max(0.78, 1.14 - index * 0.048), double, second: !!i };
  });
  const bales = [1, -1, 1].map((side, i) => ({ s: s + 24 + i * 8, x: side * (1.85 + rng() * 0.7) }));
  return { id, s, gates, bales, kicker: double ? null : s + KICK };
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
    if (d >= LIP && d < LIP + RUN && Math.abs(x - g.x) < g.radius) return HEIGHT * (1 - (d - LIP) / RUN);
  }
  return 0;
}
// phase = seconds from the closest simultaneous centre. Adjacent pairs are
// PERIOD seconds apart. Never integrate X from the last rendered truck pose.
export const phase = (g, clock) => mod(clock - g.offset + PERIOD / 2, PERIOD) - PERIOD / 2;
export const truckX = (g, clock, lane, pair = 0) => g.x + lane * g.direction * (phase(g, clock) + pair * PERIOD) * g.speed;
// At lateral offset dx the two open time intervals are shifted in opposite
// directions. Their intersection shrinks by 2*|dx| / velocity.
export function overlap(g, clock, x = g.x) {
  const half = Math.max(0, g.width / 2 - Math.abs(x - g.x) / g.speed), t = phase(g, clock);
  return { width: 2 * half, margin: half - Math.abs(t), t };
}
export const slotFor = (g, clock, eta) => clock + eta - phase(g, clock + eta);
// Full swept test is performed at 120 Hz throughout both lane slabs, not
// just at a single trigger plane. u runs from the rear toward the cab.
export function contact(g, clock, r) {
  for (const lane of [-1, 1]) {
    if (Math.abs(r.s - g.s - lane * LANE) > REACH - LANE) continue;
    const u = lane * g.direction * (r.x - truckX(g, clock, lane));
    if (u > OPEN / 2 + 0.46 && u < OPEN / 2 + 4.35) return 'Cab strike';
    if (Math.abs(u) >= OPEN / 2 - EDGE) return Math.abs(u) < OPEN / 2 + 0.65 ? 'Bulkhead' : 'Missed window';
    if (r.air <= DECK) return 'Deck strike';
    if (r.air + 1.9 >= ROOF) return 'Canopy strike';
  }
  return '';
}
