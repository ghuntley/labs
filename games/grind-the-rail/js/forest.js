import {
  clamp,
  mix,
  random,
  poly,
  oval,
  line,
  gradient,
  glow,
  pine,
  cluster,
  leaf,
  leafColors,
  star,
} from './art.js';
import { drawRider } from './rider.js';
import { effects } from './tuning.js';

// Layers of mountains and pines, progressively cooler and darker out of the haze.
export function skyline(c, w, h, sunX, horizon, unit) {
  const r = random(1573),
    u = unit,
    sunY = horizon - 0.145 * u;
  c.fillStyle = gradient(c, 0, 0, 0, horizon, ['#1b6972', '#7ebaa2', '#ffdd79', '#fff6bc']);
  c.fillRect(0, 0, w, h);
  glow(c, sunX, sunY, u * 0.47, ['#fffed3', '#ffef91de', '#ffdd6100']);
  for (let i = 0; i < 36; i++) {
    const x = r() * w,
      y = sunY - r() * 0.25 * u,
      a = u * r() * 0.21;
    poly(c, '#fffadc45', x - a, y, x - a * 0.5, y - 5, x, y - 4, x + a, y, x - a * 0.16, y + 4);
  }
  const cols = ['#a6aea0', '#809689', '#618882', '#3f6f68', '#275654'];
  for (let i = 0; i < cols.length; i++) {
    const tint = cols[i],
      pts = [0, h];
    const ridge = (x) => {
      const t = (x - sunX) / u;
      return (
        horizon +
        u *
          ((i - 2) * 0.023 +
            Math.sin(7 * t + i * 4) * 0.021 -
            Math.min(0.27, Math.abs(t + 0.04 * Math.sin(i * 51)) * 0.39))
      );
    };
    for (let x = 0; x < w + 8; x += 6) pts.push(x, ridge(x) + r() * 7);
    poly(c, tint, ...pts, w, h);
    const size = [0.038, 0.067, 0.105, 0.19, 0.32][i];
    for (let x = -u * 0.05; x < w + u * 0.05; x += size * u * (0.048 + r() * 0.19)) {
      const ht = u * size * (0.22 + r() * 0.85) * (0.42 + 0.58 * clamp(Math.abs(x - sunX) / (u * 0.27)));
      pine(c, r, x, ridge(x) + u * 0.026, ht, ht * (0.1 + r() * 0.08), tint);
    }
    glow(c, sunX, sunY, u * 0.4, ['#fffcd0', '#ffe3838c', '#ffdb7400']);
  }
  // Long raking light, with a few hard-edged slots between the branches.
  for (let i = 0; i < 32; i++) {
    const top = sunX + (r() - 0.5) * 0.3 * u,
      dx = (r() - 0.72) * u * 0.63,
      b = (0.001 + r() ** 3 * 0.07) * u;
    poly(
      c,
      i % 3 ? '#fffac616' : '#ffed8c21',
      top,
      sunY - 0.14 * u,
      top + b * 0.25,
      sunY - 0.14 * u,
      top + dx + b,
      horizon + 0.22 * u,
      top + dx,
      horizon + 0.22 * u
    );
  }
  oval(c, '#fffedd', sunX, sunY, u * 0.052);
  glow(c, sunX, sunY, u * 0.19, ['#fffeda', '#ffed90a1', '#ffe48400']);
}

export function stamp(c, img, x, y, width, height = (width * img.height) / img.width, flip = false) {
  if (flip) {
    c.save();
    c.translate(x, 0);
    c.scale(-1, 1);
    x = 0;
  }
  c.drawImage(img, x - width * 0.5, y - height, width, height);
  if (flip) c.restore();
}

export function sunlight(c, x, y, u) {
  const r = random(587);
  for (let i = 0; i < 16; i++) {
    const a = (r() - 0.26) * u * 0.37,
      s = (0.012 + r() ** 3 * 0.09) * u;
    poly(
      c,
      gradient(c, x, y - 0.2 * u, x - u * 0.3, y + 0.42 * u, ['#fff6ae00', '#fffaaa1b', '#fff38f28', '#fffdd800']),
      x + a + u * 0.15,
      y - u * 0.25,
      x + a + u * 0.15 + s * 0.26,
      y - u * 0.25,
      x + a - u * 0.42 + s,
      y + u * 0.48,
      x + a - u * 0.42,
      y + u * 0.48
    );
  }
  glow(c, x, y, 0.29 * u, ['#fffde1e0', '#ffe67b6e', '#ffb23f00']);
}

export function sign(c, x, y, s, number, angle = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(s / 90, s / 90);
  poly(c, '#39222b66', -10, 0, -78, 16, -39, 14, 10, 4);
  poly(c, '#382428', -10, 4, -10, -195, 11, -192, 9, 0);
  poly(c, '#be6027', -8, 2, -9, -171, 4, -162, 1, -5);
  poly(c, '#f4aa42', -8, -3, -8, -99, -4, -105, -6, -8);
  c.translate(0, -153);
  c.rotate(-0.04);
  const d = number >= 1000 ? 86 : 69;
  c.fillStyle = '#36252a';
  c.fillRect(-d - 3, -48, 2 * d + 8, 103);
  c.fillStyle = '#fff9d7';
  c.fillRect(-d, -47, 2 * d, 96);
  poly(c, '#dcc793', -d, 49, d, -7, d, 49);
  c.fillStyle = '#fff6d5';
  c.fillRect(-d + 6, -41, 2 * d - 12, 83);
  c.strokeStyle = '#493532';
  c.lineWidth = 2.4;
  c.strokeRect(-d + 6, -41, 2 * d - 12, 83);
  c.font = '1000 78px Arial, sans-serif';
  c.fillStyle = '#17252b';
  c.textAlign = 'center';
  c.fillText(String(number), 0, 28, 2 * d - 31);
  for (const k of [-1, 1]) oval(c, '#453639', 0, k * 36, 3);
  c.restore();
}

// A projected point is the centre of the pipe; its base plate sits 1.28 ft below it.
export function support(c, p) {
  const { x, y, s } = p;
  if (s < 2) return;
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  poly(
    c,
    '#34202883',
    -1.86,
    1.47,
    -0.42,
    1.3,
    -0.12,
    1.22,
    -0.16,
    1.14,
    1.42,
    1.32,
    1.78,
    1.58,
    0.17,
    1.44,
    -0.87,
    1.66,
    -2.2,
    1.6
  );
  poly(c, '#171f2a', -1.52, 1.06, 1.34, 1.27, 1.57, 1.47, 1.54, 1.54, -1.45, 1.29);
  poly(c, '#455060', -1.52, 1.05, 1.34, 1.26, 1.52, 1.41, -1.43, 1.19);
  poly(c, '#f7c87c', -1.53, 1.05, 1.34, 1.26, 1.41, 1.31, -1.5, 1.08);
  poly(c, '#101c27', -0.115, 0, 0.11, 0, 0.11, 1.29, -0.115, 1.28);
  poly(c, '#747680', -0.096, 0, -0.043, 0.08, -0.039, 1.25, -0.108, 1.26);
  poly(c, '#c18f54', -0.11, 0.22, -0.083, 0.21, -0.082, 1.13, -0.11, 1.18);
  poly(c, '#1b232e', -0.22, 1.25, -0.12, 1.14, 0.11, 1.13, 0.2, 1.32, -0.2, 1.3);
  for (const k of [-1, 1]) {
    oval(c, '#17202a', 1.13 * k, 1.22 + k * 0.085, 0.066, 0.037);
    oval(c, '#a4acaa', 1.13 * k, 1.2 + k * 0.085, 0.057, 0.018);
  }
  c.restore();
}
function band(c, points, color, a, b) {
  c.beginPath();
  for (const p of points) c.lineTo(p.x + p.nx * a, p.y + p.ny * a);
  for (let i = points.length - 1; i >= 0; i--) {
    const p = points[i];
    c.lineTo(p.x + p.nx * b, p.y + p.ny * b);
  }
  c.closePath();
  c.fillStyle = color;
  c.fill();
}
export function steel(c, points, shadowOnly = false) {
  if (points.length < 2) return;
  for (let i = 0; i < points.length; i++) {
    const p = points[i],
      a = points[Math.max(0, i - 1)],
      b = points[Math.min(points.length - 1, i + 1)];
    const dx = b.x - a.x,
      dy = b.y - a.y,
      f = (0.17 * p.s + 0.38) / (Math.hypot(dx, dy) || 1);
    p.nx = dy * f;
    p.ny = -dx * f;
  }
  if (shadowOnly) {
    band(c, points, '#42212886', -1.2, 1.2);
    return;
  }
  band(c, points, '#14202e', -1.12, 1.1);
  band(c, points, '#354051', -1, 0.72);
  band(c, points, '#657079', -0.95, 0.06);
  band(c, points, '#a5b1b7', -0.9, -0.27);
  band(c, points, '#fff6c7', -0.85, -0.57);
  band(c, points, '#ffb342', -0.95, -0.84);
  band(c, points, '#53647a', 0.22, 0.52);
  band(c, points, '#da8c52', 0.8, 0.9);
}

function groundStroke(c, r, x, y, s, color) {
  const w = (0.2 + r()) * s,
    h = (0.05 + r() * 0.22) * s;
  poly(
    c,
    color,
    x - w,
    y,
    x - w * r(),
    y - h,
    x + w * 0.41,
    y - h * r(),
    x + w,
    y + h * 0.12,
    x + w * 0.13,
    y + h,
    x - w * 0.66,
    y + h * r()
  );
}

// The title camera sits across a bend, rather than looking along the board.
export function coverCamera(w, h) {
  const portrait = w / h < 1.04;
  const u = portrait ? Math.min(w * 1.16, h * 0.588) : Math.min(w * 0.76, h * 1.05);
  const x = w * (portrait ? 0.537 : 0.711);
  const y = h * (portrait ? 0.7 : 0.765);
  const horizon = y - u * 0.355;
  return { portrait, u, x, y, horizon, sunX: x - u * 0.18 };
}
export function cover(c, w, h, atlas) {
  const cam = coverCamera(w, h);
  const { portrait, u, x, y, horizon, sunX } = cam,
    r = random(7385);
  const road = (t) => {
    // Hermite bend into the near, straight foreground.
    const q = clamp(t / 0.45),
      center = 0.018 + 0.17 * (3 - 2 * q) * q * q;
    const k = t - 0.45;
    const bend = k <= 0 ? 0 : k < 0.55 ? k * k * (0.451 * k - 0.87) : -0.188 - 0.545 * (k - 0.55);
    return x + (center + bend) * u;
  };
  const point = (t) => ({ x: road(t), y: horizon + 0.355 * t * u, s: u * 0.072 * t });
  const floor = (t) => horizon + t * u * 0.447;
  skyline(c, w, h, sunX, horizon, u);
  // Tall sentinels breaking up the distant slopes.
  for (let j = 0; j < 2; j++) {
    for (let a = -u * 0.17; a < w + 0.18 * u; a += u * (0.019 + r() * 0.067)) {
      const d = Math.abs(a - sunX) / u;
      if (d < 0.105) continue;
      const ht = u * (0.33 + 0.67 * r()) * clamp(d * 3.2) * (0.58 + j * 0.42);
      pine(
        c,
        r,
        a,
        horizon + 0.1 * u,
        ht,
        ht * (0.1 + r() * 0.08),
        j ? '#143b3c' : '#29554d',
        j ? '#234841' : '#54714b'
      );
    }
  }
  for (let i = 0; i < 45; i++) {
    const a = r() * w;
    if (Math.abs(a - sunX) < 0.13 * u) continue;
    stamp(c, atlas.plants[i % 4], a, horizon + u * 0.07, u * (0.18 + r() * 0.32));
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const a = sunX + side * (0.15 + r() * 0.58) * u;
      stamp(
        c,
        atlas.trees[i % 5],
        a,
        horizon + u * (0.024 + r() * 0.044),
        u * (0.115 + r() * 0.2),
        u * (0.83 + r() * 0.45),
        side === 1
      );
    }
  }
  // The leaf-strewn singletrack.
  const depth = (h - horizon) / (0.447 * u);
  c.fillStyle = gradient(c, 0, horizon, 0, h, ['#ffe184', '#e79338', '#bd4b1b', '#641e1a', '#241b25']);
  c.fillRect(0, horizon, w, h - horizon);
  for (let i = 0; i < 1000; i++) {
    const t = r() * depth,
      sx = road(t) + (r() - 0.5) * u * (0.092 + t * 1.56);
    groundStroke(c, r, sx, floor(t), (0.012 + r() * 0.136) * t * u, i % 3 ? '#ffbe452b' : '#7b291938');
  }
  for (let i = 0; i < 24; i++) {
    const t = r() * depth,
      sx = road(t),
      sy = floor(t),
      width = (t * 0.8 + 0.03) * u,
      d = t * (0.005 + r() * 0.048) * u;
    const a = sx + width * (r() - 0.5),
      b = sy - (a - sx) * 0.17;
    poly(
      c,
      '#4323375e',
      a - width,
      b + width * 0.15,
      a + width,
      b - width * 0.15,
      a + width * 0.74,
      b - width * 0.12 + d,
      a - width,
      b + width * 0.16 + d * 0.4
    );
  }
  for (const side of [-1, 1]) {
    const pts = [side < 0 ? 0 : w, horizon - 0.043 * u];
    for (let i = 0; i <= 50; i++) {
      const t = (i * depth) / 50;
      pts.push(road(t) + side * u * t * (0.35 + r() * 0.12), floor(t));
    }
    poly(
      c,
      gradient(c, 0, horizon, 0, h, ['#96502a', '#8d371a', '#421f1d', '#10232a']),
      ...pts,
      side < 0 ? 0 : w,
      h
    );
  }
  const litter = ['#753023', '#672121', '#c3380b', '#ed5613', '#f77e16', '#ffbc24', '#fec447', '#ffdf72'];
  for (let i = 0; i < 4300; i++) {
    const t = r() ** 1.3 * depth,
      side = r() < 0.5 ? -1 : 1;
    const a = r() ** 0.6,
      sx = road(t) + side * a * u * t * 0.74;
    const size = (0.0007 + r() ** 2 * 0.014) * u * t;
    const color = litter[Math.floor(r() * litter.length)];
    if (i % 12 === 0) leaf(c, sx, floor(t), size, r() * 7, color);
    else groundStroke(c, r, sx, floor(t), size, color);
  }
  for (let i = 0; i < 7; i++) {
    const t = 0.08 + r() * 0.68;
    poly(
      c,
      '#ffe68448',
      road(t) + 0.25 * u * t,
      floor(t),
      road(t) + 0.48 * u * t,
      floor(t),
      road(t) - 0.25 * u * t,
      floor(t) + 0.13 * u * t,
      road(t) - 0.57 * u * t,
      floor(t) + 0.17 * u * t
    );
  }
  for (let i = 0; i < 120; i++) {
    const t = 0.03 + i * 0.011,
      side = i % 2 ? 1 : -1,
      a = road(t) + side * u * t * (0.415 + r() * 0.42);
    const size = u * (0.039 + t * (0.094 + r() * 0.38));
    const type = [0, 1, 2, 3, 4, 5, 6, 7][i % 8];
    stamp(c, atlas.plants[type], a, floor(t), size);
  }
  for (let j = 0; j < 44; j++) {
    const a = (j - 23) * 0.027;
    if (a > -0.07 && a < 0.125) continue;
    stamp(
      c,
      atlas.plants[j % 5],
      x + a * u,
      horizon + u * (0.025 + 0.042 * Math.sin(j * 2.3)),
      u * (0.14 + 0.058 * Math.sin(j * 3.2))
    );
  }
  sunlight(c, sunX, horizon - 0.145 * u, u);
  // Backlit oaks, with a few trunks close enough to frame the camera.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const t = 0.12 + i * 0.079;
      const a = sunX + side * ((side > 0 ? 0.51 : 0.31) + i * 0.093) * u;
      const width = (0.26 + t * 0.61) * u;
      stamp(c, atlas.trees[(i + 3) % 5], a, horizon + t * 0.4 * u, width, u * (1.29 + t * 0.39), side > 0);
      for (let j = 0; j < 5; j++)
        stamp(
          c,
          atlas.plants[(i + j) % 5],
          a + (r() - 0.48) * width,
          horizon + (t * 0.44 + r() * 0.14) * u,
          width * (0.36 + r() * 0.36)
        );
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const a = sunX + side * u * (0.19 + r() * 0.73);
      const b = horizon - u * (0.385 + r() * 0.29) + Math.min(0.14, (Math.abs(a - sunX) * 0.15) / u) * u;
      cluster(c, r, a, b, u * (0.11 + r() * 0.117), u * (0.04 + r() * 0.06), [0, 2, 1, 3, 2, 4][i % 6], 55);
    }
  }
  // Cool shadow behind the logotype.
  c.fillStyle = portrait
    ? gradient(c, 0, 0, 0, h * 0.48, ['#081b29e0', '#0b212a85', '#0c232800'])
    : gradient(c, 0, 0, w * 0.59, 0, ['#061823cf', '#0d242c88', '#08182300']);
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 54; i++) {
    const side = i % 2 ? 1 : -1,
      t = 0.5 + r() * 0.96;
    const a = road(t) + side * u * t * (0.42 + r() * 0.37);
    stamp(c, atlas.plants[[3, 1, 5, 0, 6, 5, 7][i % 7]], a, floor(t), u * t * (0.128 + r() * 0.22));
  }
  const pts = Array.from({ length: 153 }, (_, i) => point(0.009 + i * 0.014));
  steel(
    c,
    pts.map((p) => ({ x: p.x - p.s * 1.41, y: p.y + p.s * 1.46, s: p.s })),
    true
  );
  for (const t of [0.064, 0.085, 0.113, 0.15, 0.202, 0.286, 0.41, 0.59, 0.89, 1.268, 1.9]) support(c, point(t));
  steel(c, pts);
  for (const t of [0.236, 0.552, 0.85, 1.21]) {
    const p = point(t);
    star(c, p.x - p.s * 0.08, p.y - p.s * 0.094, u * 0.016 * t);
  }
  sign(c, x + 0.281 * u, floor(0.691), u * 0.07, 50, 0.07);
  for (let i = 0; i < 42; i++) {
    const edge = (r() - 0.5) * 0.17 * u;
    groundStroke(c, r, x + 0.281 * u + edge, floor(0.691) + r() * 0.022 * u, 0.012 * u, leafColors[i % 5]);
  }
  for (let i = 0; i < 44; i++) {
    const side = i % 2 ? 1 : -1;
    const a = r() * 0.215 * w;
    stamp(
      c,
      atlas.plants[[3, 5, 6, 0, 5, 1][i % 6]],
      side === 1 ? w - a : a,
      h + u * (0.037 + r() * 0.111),
      u * (0.24 + r() * 0.38)
    );
  }
  // Sun specks, dust and large, close leaves.
  for (let i = 0; i < 300; i++) {
    const a = r() * w,
      b = r() * h,
      size = u * (0.0004 + r() ** 5 * 0.003);
    oval(c, i % 2 ? '#fff8999e' : '#ffbe37aa', a, b, size, size * 0.72);
  }
  for (let i = 0; i < 56; i++) {
    const a = r() * w,
      b = r() * h;
    if (Math.abs(a - x) > 0.28 * u || b < y - 0.48 * u)
      leaf(c, a, b, u * (0.003 + r() ** 3 * 0.02), r() * 7, leafColors[i % 5]);
  }
  glow(c, sunX, horizon - 0.145 * u, u * 0.15, ['#fffef6c9', '#ffe77d27', '#ffcc5800']);
  return cam;
}

export function sparks(c, x, y, size, time, amount = 40) {
  const r = random(127);
  glow(c, x, y, size * 0.39, ['#fffed8dd', '#ff96054f', '#ff6e0000']);
  for (let i = 0; i < amount; i++) {
    const k = (time * (1.55 + r() * 1.7) + r()) % 1,
      angle = (r() - 0.42) * 2.5;
    const len = (0.36 + r() * 0.96) * size,
      b = Math.cos(angle) * len,
      d = Math.sin(angle) * len * 0.72;
    const a = x - k * b,
      v = y + d * k + k * k * size * 0.19,
      tail = r() * 0.34 * (1 - k * 0.75);
    poly(
      c,
      ['#fffbd1', '#ffd629', '#ff8221'][i % 3],
      a,
      v,
      a + b * tail,
      v - d * tail,
      a + size * 0.016,
      v + size * 0.025
    );
  }
}
export function coverRider(c, cam, t) {
  const { x, y, u } = cam;
  sparks(c, x - u * 0.065, y + u * 0.049, u * 0.122, t, 59);
  sparks(c, x + u * 0.049, y - u * 0.039, u * 0.065, t, 23);
  drawRider(c, x, y, u * 0.001077, { wave: Math.sin(t * 1.95) * 0.24, lean: -0.042 + Math.sin(t * 1.37) * 0.02 });
  star(c, x - u * 0.064, y + u * 0.047, u * (0.017 + Math.sin(t * effects.sparkPulseHz * 2 * Math.PI) * 0.006));
}
export function breeze(c, w, h, t, velocity = 0) {
  const r = random(599);
  for (let i = 0; i < 43; i++) {
    const p = (r() + t * (0.03 + r() * 0.056) + velocity * 0.003) % 1;
    const a = r() * w + Math.sin(p * 8 + i) * w * 0.055,
      b = h * (p * 1.16 - 0.08);
    if (i < 24) oval(c, '#fff59598', a, b, 1.3);
    else {
      const s = Math.min(w, h) * (0.003 + r() ** 2 * 0.012);
      c.save();
      c.translate(a, b);
      c.rotate(t * (r() - 0.55) * 6);
      c.scale(Math.sin(t * 2 + i), 1);
      leaf(c, 0, 0, s, p * 5, leafColors[i % 5]);
      c.restore();
    }
  }
}
