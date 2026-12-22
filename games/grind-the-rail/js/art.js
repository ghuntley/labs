// Shared drawing primitives and the forest's small, generated sprite atlas.
export const TAU = Math.PI * 2;
export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const mix = (a, b, t) => a + (b - a) * t;
export function random(seed) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296;
}
export function surface(w, h) {
  const el = document.createElement('canvas');
  el.width = Math.ceil(w);
  el.height = Math.ceil(h);
  return el;
}
export function poly(c, color, ...p) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.closePath();
  c.fill();
}
export function oval(c, color, x, y, w, h = w, angle = 0) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, w, h, angle, 0, TAU);
  c.fill();
}
export function line(c, color, w, ...p) {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.stroke();
}
export function gradient(c, x, y, a, b, colors) {
  const g = c.createLinearGradient(x, y, a, b);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
export function glow(c, x, y, radius, colors) {
  const g = c.createRadialGradient(x, y, 0, x, y, radius);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  c.fillStyle = g;
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

// The sharp, drooping fans are built on a tapered central leader.
export function pine(c, r, x, y, h, w, color, lit = color) {
  const t = y - h;
  const lean = (r() - 0.5) * w * 0.45;
  poly(c, color, x - w * 0.065, y, x + lean, t, x + w * 0.065, y);
  const tiers = 16 + Math.floor(r() * 8);
  for (let i = 0; i < tiers; i++) {
    const p = (i + 0.5) / tiers;
    const u = x + lean * (1 - p),
      v = t + h * p * 0.87;
    for (let sign = -1; sign <= 1; sign += 2) {
      const b = v + r() * h * 0.038;
      const span = (0.09 + Math.pow(p, 0.84)) * w * (0.48 + r() * 0.56) * sign;
      const d = h * (0.04 + 0.04 * r()) + Math.abs(span) * 0.21;
      const pts = [u - sign * w * 0.04, b - h * 0.05];
      for (let j = 1; j <= 6; j++) {
        const k = j / 6;
        pts.push(
          u + span * k,
          b + d * k * (0.75 + r() * 0.35),
          u + span * (k - 0.08),
          b + d * k * 0.9 - r() * h * 0.024
        );
      }
      for (let j = 6; j > 0; j--) {
        const k = j / 6;
        pts.push(u + span * k, b + d * k + r() * h * 0.04, u + span * (k - 0.19), b + d * k * 0.94);
      }
      pts.push(u, b + h * 0.072);
      poly(c, sign === 1 && r() > 0.55 ? lit : color, ...pts);
    }
  }
}

const bushes = [
  ['#142e30', '#21453a', '#3f633d', '#809639', '#c0bd44'],
  ['#522432', '#953824', '#ce5420', '#f59022', '#ffd54c'],
  ['#272c28', '#555322', '#948321', '#d8a128', '#ffe076'],
  ['#0e2128', '#112f32', '#184239', '#3c653b', '#90a53a'],
  ['#803a22', '#bd5815', '#e88312', '#ffb522', '#ffea68'],
];
// Angular, broken edges give the leaf masses a cut-paper silhouette.
export function cluster(c, r, x, y, w, h, pal, n = 38) {
  const colors = bushes[pal];
  const lobes = [];
  for (let i = 0; i < n; i++) {
    const a = r() * TAU,
      d = Math.sqrt(r());
    lobes.push([Math.cos(a) * d, Math.sin(a) * d, 0.1 + 0.28 * r()]);
  }
  lobes.sort((a, b) => b[1] - a[1]);
  for (const [u, v, size] of lobes) {
    const b = x + w * u,
      t = y + h * v;
    const m = clamp(Math.floor(1.4 - v * 1.35 + r() * 1.45), 0, 4);
    const pw = size * w,
      ph = size * h;
    const points = [];
    for (let k = 0; k < 16; k++) {
      const a = (TAU * k) / 16,
        s = 0.56 + r() * 0.87;
      points.push(b + pw * Math.cos(a) * s, t + ph * Math.sin(a) * s);
    }
    poly(c, colors[Math.max(0, m - 1)], ...points);
    for (let k = 0; k < 15; k++) {
      const lx = b + (r() - 0.5) * pw * 2.6,
        ly = t + (r() - 0.72) * ph * 2.3;
      const s = (0.055 + r() * 0.22) * pw,
        f = (0.22 + r() * 0.57) * s;
      const slope = s * (r() - 0.57);
      poly(
        c,
        colors[k < 10 ? m : Math.min(4, m + 1)],
        lx - s,
        ly,
        lx,
        ly - f,
        lx + s,
        ly + slope,
        lx + f,
        ly + f * 0.8
      );
    }
  }
}

function makeBush(seed, pal) {
  const el = surface(380, 200),
    c = el.getContext('2d'),
    r = random(seed);
  cluster(c, r, 190, 118, 135, 82, pal, 75);
  return el;
}

function makeTree(seed, dark) {
  const el = surface(500, 1320),
    c = el.getContext('2d'),
    r = random(seed);
  const bark = dark
    ? ['#0d2028', '#16272a', '#302a28', '#543626', '#a24e20', '#ffad33']
    : ['#243837', '#393730', '#583a2b', '#884622', '#c36426', '#ffbe46'];
  const w = 31 + r() * 24,
    x = 250,
    lean = (r() - 0.5) * 210;
  const cx = (y) => x + (1 - y / 1300) * lean + Math.sin(y * 0.008 + seed) * 5;
  const width = (y) => w * (0.52 + y / 2650);
  for (let i = 0; i < 32; i++) {
    const sign = i % 2 ? -1 : 1;
    const y = r() * 980,
      b = cx(y),
      size = 125 + r() * 170;
    const tx = b + sign * size,
      ty = y - size * (0.26 + r() * 0.65);
    const mx = b + sign * size * 0.42,
      my = mix(y, ty, 0.63);
    poly(c, bark[0], b, y + 24, mx, my + 6, tx, ty, mx, my - 8, b, y - 22);
    poly(c, bark[2], b, y - 5, mx, my - 8, tx, ty, mx, my - 2);
    for (let j = 0; j < 4; j++) {
      const t = r(),
        bx = mix(mx, tx, t),
        by = mix(my, ty, t);
      poly(c, bark[0], bx, by, bx + sign * r() * 88, by - r() * 95, bx + sign * 6, by);
    }
    if (i % 4 === 0) cluster(c, r, clamp(tx, 94, 406), ty - 20, 89, 50, dark ? 3 : 2, 20);
  }
  // Feather branch tips before the sprite boundary, not the central trunk.
  c.globalCompositeOperation = 'destination-in';
  c.fillStyle = gradient(c, 0, 0, 500, 0, ['#0000', '#000', '#000', '#000', '#000', '#000', '#0000']);
  c.fillRect(0, 0, 500, 1320);
  c.globalCompositeOperation = 'source-over';
  const p = [];
  for (const side of [-1, 1]) {
    for (let j = 0; j <= 26; j++) {
      const y = (side === -1 ? j : 26 - j) * 50;
      p.push(cx(y) + side * (width(y) + r() * 5 + Math.max(y - 1205, 0) * 0.35), y);
    }
  }
  poly(c, gradient(c, x - w, 0, x + w, 0, bark.slice(0, 4)), ...p);
  c.save();
  c.clip();
  for (let i = 0; i < 560; i++) {
    const y = r() * 1480 - 180,
      k = r() * 2.5 - 1.2;
    const bx = cx(y) + k * width(y),
      d = r() * 220 + 12;
    const dx = cx(y + d) - cx(y) + r() * 12 - 6,
      b = r() * 12 + 2;
    const col = Math.floor(clamp(1.1 + k * 1.65 + (r() - 0.48) * 3 + (k > 0.85 ? 1 : 0), 0, 5));
    poly(
      c,
      bark[col],
      bx,
      y,
      bx + b,
      y + d * 0.16,
      bx + b + dx,
      y + d * 0.76,
      bx + dx,
      y + d,
      bx - b * 0.22 + dx * 0.4,
      y + d * 0.54
    );
  }
  for (let i = 0; i < 48; i++) {
    const y = r() * 1270;
    poly(c, '#081c244f', 0, y, 500, y - 182, 500, y - 100, 0, y + 35);
  }
  c.restore();
  for (let i = 0; i < 17; i++) {
    const s = i % 2 ? -1 : 1;
    const b = x + s * r() * 58;
    const tip = b + s * r() * 131;
    poly(c, bark[i % 3], b, 1300 - r() * 105, tip, 1310, b - s * 30, 1305);
    poly(c, bark[3], b, 1260, tip, 1310, b + s * 9, 1274);
  }
  c.globalCompositeOperation = 'destination-in';
  c.fillStyle = gradient(c, 0, 0, 0, 160, ['#0000', '#000']);
  c.fillRect(0, 0, 500, 1320);
  return el;
}

function makeFern(seed, golden) {
  const el = surface(360, 220),
    c = el.getContext('2d'),
    r = random(seed);
  const colors = golden
    ? ['#582625', '#9a3820', '#c95310', '#fb8a13', '#ffd13f']
    : ['#0d2228', '#133733', '#335937', '#729036', '#b5be3d'];
  for (let i = 0; i < 15; i++) {
    const side = i % 2 ? -1 : 1;
    const w = side * (28 + r() * 145),
      h = (65 + r() * 115) * (1 - Math.abs(w) / 470);
    const bend = r() * 65,
      col = Math.floor(r() * 4);
    for (let j = 0; j < 17; j++) {
      const k = j / 17;
      const x = 180 + w * k,
        y = 216 - h * k - bend * Math.sin(k * Math.PI);
      const dx = w / 17,
        dy = -(h + bend * Math.PI * Math.cos(k * Math.PI)) / 17;
      line(c, colors[col], 2, x, y, x + dx, y + dy);
      const l = (1 - k * 0.7) * (0.9 + r() * 1.2);
      for (const s of [-1, 1]) {
        poly(
          c,
          colors[col + (s === side ? 1 : 0)],
          x,
          y,
          x + dx * 2 + dy * l * s,
          y + dy * 2 - dx * l * s,
          x + dx * 0.94,
          y + dy * 0.94
        );
      }
    }
  }
  return el;
}
function makeRock(seed) {
  const el = surface(240, 125),
    c = el.getContext('2d'),
    r = random(seed);
  for (let i = 0; i < 4; i++) {
    const x = i ? 50 + r() * 150 : 120,
      y = i ? 116 : 100,
      w = i ? 15 + r() * 37 : 95,
      h = w * (0.45 + 0.45 * r());
    poly(
      c,
      '#19272a',
      x - w,
      y,
      x - w * 0.71,
      y - h * 0.75,
      x + w * 0.45,
      y - h,
      x + w * 0.94,
      y - h * 0.6,
      x + w,
      y,
      x,
      y + 7
    );
    poly(c, '#473739', x - w, y, x - w * 0.7, y - h * 0.75, x + w * 0.22, y - h * 0.7, x + w * 0.5, y - h * 0.19);
    poly(
      c,
      '#705041',
      x + w * 0.22,
      y - h * 0.7,
      x + w * 0.45,
      y - h,
      x + w * 0.94,
      y - h * 0.6,
      x + w,
      y,
      x + w * 0.5,
      y - h * 0.19
    );
    poly(
      c,
      '#ca8b44',
      x - w * 0.7,
      y - h * 0.75,
      x - w * 0.45,
      y - h,
      x + w * 0.45,
      y - h,
      x + w * 0.62,
      y - h * 0.86,
      x + w * 0.22,
      y - h * 0.65
    );
  }
  return el;
}
export function atlas() {
  const trees = Array.from({ length: 5 }, (_, i) => makeTree(119 + i * 4, i < 3));
  const plants = bushes.map((_, i) => makeBush(376 + i, i));
  plants.push(makeFern(42, false), makeFern(123, true), makeRock(29));
  return { trees, plants };
}

export const leafColors = ['#c34416', '#ed6515', '#ff9a12', '#ffcb26', '#db4910', '#ffe17c'];
export function leaf(c, x, y, s, rot, color) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(s, s);
  poly(
    c,
    color,
    -0.08,
    0.5,
    -0.8,
    0.25,
    -0.62,
    0.1,
    -1,
    -0.37,
    -0.43,
    -0.3,
    -0.5,
    -0.66,
    -0.25,
    -0.52,
    0.02,
    -1.03,
    0.24,
    -0.48,
    0.56,
    -0.71,
    0.51,
    -0.3,
    0.97,
    -0.4,
    0.68,
    0.08,
    0.83,
    0.19,
    0.06,
    0.5,
    0,
    1,
    -0.06,
    1
  );
  poly(c, '#9e230d66', 0, 0.51, -0.45, 0.24, 0, 0.29, -0.06, -0.56, 0.09, 0.19, 0.59, -0.13, 0.25, 0.28);
  c.restore();
}
export function star(c, x, y, size, color = '#fffed4') {
  poly(
    c,
    color,
    x - size,
    y,
    x - size * 0.13,
    y - size * 0.12,
    x,
    y - size * 0.82,
    x + size * 0.1,
    y - size * 0.12,
    x + size,
    y,
    x + size * 0.1,
    y + size * 0.09,
    x,
    y + size * 0.82,
    x - size * 0.12,
    y + size * 0.11
  );
}
