// All gameplay uses double-precision chainage (metres). A section can be
// sampled in isolation: its end frame is also the next section's start frame.
export const CHUNK = 125, STRIDE = 117, DESCENT = 45;
export const sector = s => Math.floor(s / CHUNK);
export const origin = id => ({ y: -id * DESCENT, z: -id * STRIDE });
export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const mix = (a, b, t) => a + (b - a) * t;
export function smooth(a, b, v) {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}
export function random(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}
// Independent streams for layout, vegetation and architecture. Fold in the
// high word too; neither a seek nor the order of chunk eviction affects them.
export function stream(id, salt) {
  let n = id ^ Math.imul(Math.floor(id / 4294967296), 0x85ebca6b) ^ salt;
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return random(n ^ (n >>> 16));
}
const features = ['Timber kicker', 'Canyon gap', 'Step-down', 'Tabletop', 'Dirt kicker'];
const names = ['Grand Arch', 'Cloudbreak', 'Slate Peak', 'High Meadow', 'Needle Point', 'North Face', 'Skyline', 'Bell Tower'];
function layout(id) {
  const rand = stream(id, 0x53191), start = id * CHUNK;
  const cycle = Math.floor(id / 5), shift = cycle === 0 ? 0 : Math.floor(stream(cycle, 513)() * 5);
  const kind = features[(id - cycle * 5 + shift) % 5];
  const lip = start + (id === 0 ? 52 : 47 + Math.floor(rand() * 15));
  const gap = kind === 'Canyon gap' ? 18 : kind === 'Step-down' ? 12 : 0;
  const wood = kind === 'Timber kicker' || kind === 'Canyon gap';
  const bridge = wood ? lip - (kind === 'Timber kicker' ? 28 : 16) : 0;
  const height = (kind === 'Step-down' ? 2.3 : 3.6) + rand() * 0.95;
  const wall = id % 5 === 2 || (id > 4 && rand() < 0.21);
  const name = !id ? names[0] : wall ? 'Slate Chute' : names[1 + Math.floor(rand() * (names.length - 1))];
  const rocks = [start + 14, start + 111].map(s => [s, (rand() < 0.5 ? -1 : 1) * (1.13 + rand() * 0.43)]);
  const flock = id % 6 === 4 ? Array.from({ length: 12 }, (_, i) => ({
    s: start + 3 + i * 2.13 + rand(), x: (i % 2 ? 1 : -1) * (0.77 + rand() * 1.21), size: 0.8 + rand() * 0.43,
  })) : [];
  const rollers = id % 3 !== 0;
  return { id, start, name, kind, lip, height, gap, wood, bridge, wall, rocks, flock, rollers, rand };
}

// Interpolate the approach, takeoff straight and runout in heading space.
// Solve two coefficients of that profile so its integral always ends exactly
// STRIDE metres down-valley, at x=0. This preserves metre spacing on bends
// without a global prefix sum or replaying the entire trail after a seek.
function path(c) {
  const { rand } = c, lip = c.lip - c.start, side = !c.id || rand() < 0.5 ? 1 : -1;
  const split = 12 + rand() * 9, exit = lip + 28 + rand() * 8;
  const knots = [[0, 0], [split, 0.66 + rand() * 0.42], [lip - 13, -0.7 - rand() * 0.3],
    [lip, -0.17 + rand() * 0.34], [exit, 0.23 - rand() * 0.46],
    [mix(exit, CHUNK, 0.48), (rand() < 0.5 ? -1 : 1) * (0.55 + rand() * 0.45)], [CHUNK, 0]];
  const shape = [], envelope = [];
  for (let s = 0, j = 1; s <= CHUNK; s++) {
    if (s > knots[j][0]) j++;
    const a = knots[j - 1], b = knots[j];
    shape.push(side * mix(a[1], b[1], smooth(a[0], b[0], s)));
    envelope.push(smooth(0, 19, s) * smooth(CHUNK, CHUNK - 19, s));
  }
  let gain = 0.74, bias = 0;
  for (let iter = 0; iter < 6; iter++) {
    let x = 0, z = STRIDE, dx = 0, dz = 0, bx = 0, bz = 0;
    for (let i = 0; i < CHUNK; i++) {
      const h = (shape[i] + shape[i + 1]) / 2, b = (envelope[i] + envelope[i + 1]) / 2;
      const yaw = gain * h + bias * b, sin = Math.sin(yaw), cos = Math.cos(yaw);
      x += sin; z -= cos;
      dx += cos * h; dz += sin * h;
      bx += cos * b; bz += sin * b;
    }
    if (Math.abs(x) + Math.abs(z) < 1e-9) break;
    const det = dx * bz - dz * bx;
    gain -= (x * bz - z * bx) / det;
    bias -= (z * dx - x * dz) / det;
  }
  const nodes = [], yaw = i => gain * shape[i] + bias * envelope[i];
  let x = 0, z = 0;
  for (let i = 0; i < CHUNK; i++) {
    const a = yaw(i), half = (a + yaw(i + 1)) / 2;
    nodes.push({ x, z, yaw: a, sin: Math.sin(a), cos: Math.cos(a) });
    x += Math.sin(half); z -= Math.cos(half);
  }
  nodes.push({ x: 0, z: -STRIDE, yaw: 0, sin: 0, cos: 1 });
  for (let i = 0; i <= CHUNK; i++) nodes[i].curve = i && i < CHUNK ? (nodes[i + 1].yaw - nodes[i - 1].yaw) / 2 : 0;
  return nodes;
}
const cache = new Array(16);
export function chunk(id) {
  const slot = id & 15;
  if (cache[slot]?.id !== id) {
    const c = layout(id);
    c.nodes = path(c);
    delete c.rand;
    cache[slot] = c;
  }
  return cache[slot];
}

function elevation(c, s) {
  const d = s - c.lip, u = s - c.start;
  let y = -s * DESCENT / CHUNK + 1.7 * Math.sin(s * 0.056) - 0.38 * Math.sin(s * 0.143);
  // A concave run-in curves up to the lip. Even across open space we
  // define a continuous reference surface for airborne and network poses.
  if (d > -12 && d <= 0) y += c.height * (1 + d / 12) ** 2;
  if (d > 0) {
    if (c.kind === 'Tabletop') y += c.height * smooth(29, 13, d);
    else y += c.height * smooth(14, 0, d);
    if (c.gap) y -= (c.gap === 12 ? 5.3 : 3) * smooth(0, c.gap, d) * smooth(61, 28, d);
    // Raised catch slope, then a concave compression into the next turn.
    y += 1.65 * smooth(16, 29, d) * smooth(54, 29, d);
  }
  if (c.rollers && u > 2 && u < 32) y += (1 - Math.cos((u - 2) * Math.PI / 5)) * 0.42;
  return y;
}
function hermite(a, b, u, v, t) {
  return a + t * (u + t * (3 * (b - a) - 2 * u - v + t * (2 * (a - b) + u + v)));
}
export function track(s) {
  const c = chunk(sector(s)), u = s - c.start, i = Math.min(CHUNK - 1, Math.floor(u)), t = u - i;
  const a = c.nodes[i], b = c.nodes[i + 1], yaw = mix(a.yaw, b.yaw, t);
  const curve = mix(a.curve, b.curve, t), d = s - c.lip;
  const timber = c.wood && s >= c.bridge && d <= 0;
  const ramp = smooth(-16, -9, d) * smooth(9, 0, d);
  const deck = c.wood ? smooth(c.bridge - 3, c.bridge, s) * smooth(5, 0, d) : 0;
  const bank = clamp(curve * 12, -0.84, 0.84) * (1 - Math.max(deck, ramp));
  const catchSlope = smooth(4, 17, d) * smooth(56, 32, d);
  const width = mix(1.02 + Math.abs(bank) * 0.9 + 0.086 * Math.sin(s * 0.58) + 0.058 * Math.sin(s * 1.47) +
    0.59 * catchSlope, 1.38, Math.max(ramp, deck));
  const edge = mix(Math.max(width + 0.94, 4.39 + 1.03 * Math.cos(s * 0.085) + 0.7 * Math.sin(s * 0.23)), 1.42, deck);
  return { x: hermite(a.x, b.x, a.sin, b.sin, t), z: -c.id * STRIDE + hermite(a.z, b.z, -a.cos, -b.cos, t),
    y: elevation(c, s), grade: (elevation(c, s + 0.16) - elevation(c, s - 0.16)) / 0.32,
    yaw, curve, bank, width, edge, timber, deck, gap: d > 0 && d < c.gap,
    rightX: Math.cos(yaw), rightZ: Math.sin(yaw) };
}
export function rise(p, offset) {
  const w = Math.abs(offset), outside = -Math.sign(offset) * p.bank;
  const d = Math.min(w, p.width + 0.22);
  const berm = 0.23 * outside * d + Math.max(0, outside) * d * d * 0.37;
  return (1 - p.deck) * (berm * smooth(4.6, 1.85, w) + 0.11 * smooth(0.52, 1.19, w / p.width) - 0.11 * Math.max(0, w - 1.8) ** 2);
}
const zero = origin(0);
export function place(s, offset = 0, height = 0, base = zero) {
  const p = track(s);
  return { x: p.x + p.rightX * offset, y: p.y - base.y + rise(p, offset) + height, z: p.z - base.z + p.rightZ * offset };
}
export function scatter(sheep, s) {
  return Math.sign(sheep.x) * smooth(-7, 1, s - sheep.s) * (1 - smooth(3, 14, s - sheep.s)) * 0.96;
}
