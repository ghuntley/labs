// Chainage in metres. Positive lateral displacement, heading and lean turn right.
export const LENGTH = 1200;
export const KICKER = 574;
export const SECTORS = [
  [0, 'Grand Arch Drop-In'], [148, 'Cliffside Berms'], [348, 'Limestone Chute'],
  [525, 'Sky Kicker'], [636, 'Spectator Ridge'], [846, 'Sheep Gauntlet'], [970, 'Knife-Edge Sprint'],
];
export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const mix = (a, b, t) => a + (b - a) * t;
export function smooth(a, b, v) {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}
export function random(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}
export function sector(s) {
  let i = 0;
  while (i + 1 < SECTORS.length && SECTORS[i + 1][0] <= s) ++i;
  return i;
}

// Integrate a smooth heading profile instead of fitting a curve through XYZ
// points: this keeps an even metre scale through the reversing switchbacks.
const bends = [
  [-18, -7], [4, 1], [17, 22], [42, -18], [71, 14], [109, -6], [142, 37],
  [197, -98], [226, -88], [281, 53], [309, 45], [354, -24], [386, 8],
  [444, -19], [477, 21], [518, -9], [562, 0], [630, 0], [664, -29],
  [720, 102], [751, 82], [816, -60], [854, -28], [896, 6], [920, -13],
  [948, 17], [986, -8], [1026, 14], [1085, -27], [1142, 16], [1185, 0],
];
function heading(s) {
  let a = bends[0];
  for (const b of bends) {
    if (s < b[0]) return mix(a[1], b[1], smooth(a[0], b[0], s)) * Math.PI / 180;
    a = b;
  }
  return 0;
}
export const ramps = [[103, 0.68], [320, 0.78], [KICKER, 2.85], [1010, 0.91], [1137, 1.08]];
function elevation(s) {
  let y = -s * 0.31 + 1.9 * Math.sin(s * 0.044) + 0.46 * Math.sin(s * 0.129) + 0.1 * Math.sin(s * 0.42);
  // Convex crest above the crowd and a deepening pitch through the chute.
  y -= 13 * (1 - (1 - clamp((s + 8) / 58)) ** 2) - 3.35 + 13 * smooth(375, 480, s) + 7 * smooth(950, 1070, s);
  for (const [lip, rise] of ramps) {
    const d = s - lip;
    if (d > -10 && d < 10) y += rise * (d <= 0 ? (1 + d / 10) ** 2 : smooth(10, 0, d));
  }
  return y;
}
const nodes = [];
let x = 0, z = 0;
for (let s = -24; s <= LENGTH + 55; ++s) {
  const yaw = heading(s), h = heading(s + 0.5);
  nodes.push({ x, y: elevation(s), z, yaw, grade: (elevation(s + 1) - elevation(s - 1)) / 2,
    curve: (heading(s + 2) - heading(s - 2)) / 4 });
  const next = heading(s + 1);
  x += (Math.sin(yaw) + 4 * Math.sin(h) + Math.sin(next)) / 6;
  z -= (Math.cos(yaw) + 4 * Math.cos(h) + Math.cos(next)) / 6;
}
function hermite(a, b, u, v, t) {
  return a + t * (u + t * (3 * (b - a) - 2 * u - v + t * (2 * (a - b) + u + v)));
}
export function track(s) {
  s = clamp(s, -23, LENGTH + 54);
  const i = Math.floor(s), t = s - i, a = nodes[i + 24], b = nodes[i + 25];
  const yaw = heading(s), curve = mix(a.curve, b.curve, t);
  const bank = clamp(curve * 13, -0.82, 0.82);
  const width = 1.03 + Math.abs(bank) * 0.94 + 0.09 * Math.sin(s * 0.58) + 0.06 * Math.sin(s * 1.47);
  const edge = 4.9 + 1.05 * Math.cos(s * 0.085) + 0.55 * Math.sin(s * 0.23) - 1.27 * smooth(960, 1000, s);
  return {
    x: hermite(a.x, b.x, Math.sin(a.yaw), Math.sin(b.yaw), t),
    z: hermite(a.z, b.z, -Math.cos(a.yaw), -Math.cos(b.yaw), t),
    y: hermite(a.y, b.y, a.grade, b.grade, t),
    yaw, grade: mix(a.grade, b.grade, t), curve, bank, width, edge,
    rightX: Math.cos(yaw), rightZ: Math.sin(yaw),
  };
}
export const DROP = Math.round(track(0).y - track(LENGTH).y);
export function rise(p, offset) {
  const w = Math.abs(offset), outside = -Math.sign(offset) * p.bank;
  const d = Math.min(w, p.width + 0.22);
  const berm = 0.23 * outside * d + Math.max(0, outside) * d * d * 0.37;
  return berm * smooth(4.6, 1.85, w) + 0.11 * smooth(0.52, 1.19, w / p.width) - 0.11 * Math.max(0, w - 1.8) ** 2;
}
export function place(s, offset = 0, height = 0) {
  const p = track(s);
  return { x: p.x + p.rightX * offset, y: p.y + rise(p, offset) + height, z: p.z + p.rightZ * offset };
}
export const rocks = [[83, -1.18], [214, 1.28], [374, -1.13], [408, 1.04], [465, -0.96], [501, 1.17],
  [655, 1.1], [773, -1.2], [987, 1.1], [1052, -1.04], [1104, 1.18], [1168, -1.2]];
const rand = random(7);
export const flock = Array.from({ length: 26 }, (_, i) => ({
  s: 864 + i * 2.78 + rand() * 1.8, x: (i % 2 ? 1 : -1) * (0.82 + rand() * 1.5), size: 0.8 + rand() * 0.43,
}));
export function scatter(sheep, s) {
  return Math.sign(sheep.x) * smooth(-7, 1, s - sheep.s) * (1 - smooth(3, 14, s - sheep.s)) * 0.96;
}
