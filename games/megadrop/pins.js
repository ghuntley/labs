import { FULL } from './bowling.js';

// Deck coordinates: metres right, above the boards, and down-lane. The
// origin of each pin is its belly. The same tilt axis drives mesh & contacts.
export const HEAD = 95, WALL = HEAD + 11, EDGE = 5, CHANNEL = 5.55;
export const SPACING = 2.36, POCKET = .72, ENTRY = HEAD - 1.55;
export const BELLY = 1.42, RADIUS = .84;
const { abs, sin, cos, hypot, sign, max, min, PI } = Math;
export function rack(ids = FULL, tier = 0, frame = 1) {
  return ids.map(id => {
    const row = Math.floor((Math.sqrt(8 * id - 7) - 1) / 2);
    const x = (id - 1 - row * (row + 1) / 2 - row / 2) * SPACING;
    return { id, x, y: BELLY, d: HEAD + row * SPACING * Math.sqrt(3) / 2, resistance: 4.2 + tier * .32 + (frame - 1) * .22,
      vx: 0, vy: 0, vd: 0, tilt: 0, omega: 0, axis: 0, spin: 0, twist: 0, down: false };
  });
}
export const pocketWidth = (tier, frame) => .34 - tier * .037 - (frame - 1) * .025;
export function pocket(x, vx, speed, tier, frame) {
  return abs(abs(x) - POCKET) < pocketWidth(tier, frame) && -sign(x) * vx > 1 + .25 * tier && speed >= 30 + tier * 1.8;
}

// Compound rounded colliders along the pin's local vertical. A fallen neck
// can sweep a corner pin; a flying pin can also sail clear over its neighbour.
const lobes = [[0, RADIUS], [-.9, .55], [1.15, .53], [2.1, .36], [3.14, .54]];
function contact(p, offset, radius) {
  const side = sin(p.tilt) * offset;
  return { x: p.x + sin(p.axis) * side, y: p.y + cos(p.tilt) * offset, d: p.d + cos(p.axis) * side, radius };
}
function impulse(p, x, y, d, force, source) {
  const energy = hypot(x, d) * force;
  if (!p.down) {
    if (energy < p.resistance) {
      p.axis = Math.atan2(x, d);
      p.omega = energy * .38;
      return;
    }
    p.down = true;
    p.source = source;
    p.axis = Math.atan2(x, d);
    p.omega = 2.7 + energy * .31;
    p.vy += min(8, energy * .21);
  }
  p.vx += x * force; p.vy += y * force; p.vd += d * force;
  p.twist += (x - d * .26) * force * .48;
}
function collide(a, b, aa, bb) {
  if (!a.down && !b.down) return;
  for (const u of aa) for (const v of bb) {
    const x = v.x - u.x, y = v.y - u.y, d = v.d - u.d, radius = u.radius + v.radius;
    const dist2 = x * x + y * y + d * d;
    if (dist2 >= radius * radius || dist2 < 1e-8) continue;
    const speed = (a.vx - b.vx) * x + (a.vy - b.vy) * y + (a.vd - b.vd) * d;
    if (speed <= 0) continue;
    const dist = Math.sqrt(dist2), force = .82 * speed / dist;
    impulse(b, x / dist, y / dist, d / dist, force, a.id);
    impulse(a, -x / dist, -y / dist, -d / dist, force, b.id);
    return;
  }
}
function advance(p, dt) {
  if (!p.down) {
    // Small contacts rock back onto the foot instead of scoring.
    p.omega -= (p.tilt * 80 + p.omega * 6) * dt;
    p.tilt += p.omega * dt;
    return;
  }
  p.vy -= 20 * dt;
  p.x += p.vx * dt; p.y += p.vy * dt; p.d += p.vd * dt;
  p.tilt += p.omega * dt; p.spin += p.twist * dt;
  const floor = max(RADIUS, cos(p.tilt) * BELLY, -.54 - cos(p.tilt) * 4.2);
  if (p.y <= floor) {
    p.y = floor;
    p.vy = abs(p.vy) * .23;
    p.vx *= Math.exp(-dt * 2.8); p.vd *= Math.exp(-dt * 2.8); p.twist *= Math.exp(-dt * 3);
    p.tilt = PI / 2 + (p.tilt - PI / 2) * Math.exp(-dt * 11);
    p.omega *= Math.exp(-dt * 15);
  }
  if (abs(p.x) > 6 - RADIUS) {
    p.x = sign(p.x) * (6 - RADIUS); p.vx *= -.66; p.twist *= -.7;
  }
  if (p.d > WALL - RADIUS) {
    p.d = WALL - RADIUS; p.vd *= -.6; p.omega *= .65;
  }
}
// Project the skater's moving contact patch through the rack. An inward
// hook transfers more momentum into the two shoulders of the pocket.
export function scatter(r, dt) {
  if (r.gutter) return;
  const { pins } = r;
  for (const p of pins) {
    advance(p, dt);
    if (p.down) continue;
    const dx = p.x - r.x, dd = p.d - r.d, dist = hypot(dx, dd);
    if (dist > RADIUS + .67 || dd <= 0) continue;
    const shoulder = r.pocket && p.id <= 3;
    const nx = shoulder ? sign(dx) * .5 : dx / dist, nd = shoulder ? Math.sqrt(.75) : dd / dist;
    const closing = max(0, r.v * nd + r.vx * nx);
    const power = r.busted ? .51 : r.pocket ? 1.08 : min(.62, .28 + r.v * .005);
    const force = closing * power;
    impulse(p, nx, 0, nd, force, 0);
    r.vx -= nx * force * .17;
    r.v = max(0, r.v - nd * force * .19);
  }
  const shapes = pins.map(p => lobes.map(([h, radius]) => contact(p, h, radius)));
  for (let i = 0; i < pins.length; i++) for (let j = i + 1; j < pins.length; j++) {
    collide(pins[i], pins[j], shapes[i], shapes[j]);
  }
}
