import { surface, random, clamp, poly, oval, line, gradient, glow, leaf, leafColors, star, pine } from './art.js';
import { skyline, sunlight, stamp, sign, steel, support, breeze, sparks } from './forest.js';
import { drawRider } from './rider.js';
import { effects } from './tuning.js';

// A handful of overlapping patches, scattered in world space, keep the trail
// detailed without drawing thousands of individual leaves on each animation frame.
function litter(seed) {
  const r = random(seed),
    tile = surface(420, 156),
    c = tile.getContext('2d');
  for (let i = 0; i < 90; i++) {
    const x = 40 + r() * 340,
      y = 28 + r() * 100,
      w = 2 + r() * 40;
    poly(c, i % 3 ? '#ffcb662b' : '#69291b44', x - w, y, x - 6, y - w * 0.16, x + w, y - 3, x + 5, y + w * 0.14);
  }
  for (let i = 0; i < 105; i++) {
    const x = 16 + r() * 386,
      y = 22 + r() * 101,
      s = 0.6 + r() ** 2 * 10;
    oval(c, '#451d1b88', x - 2, y + 4, s * 1.3, s * 0.34);
    const tint = i % 7 < 2 ? '#812814' : leafColors[i % 5];
    if (i % 6) poly(c, tint, x - s, y, x - s * r(), y - s * r(), x + s, y - s * 0.4, x + s * 0.1, y + s * 0.3);
    else leaf(c, x, y, s, r() * 7, tint);
  }
  return tile;
}
function verge(atlas, seed) {
  const r = random(seed),
    tile = surface(620, 208),
    c = tile.getContext('2d');
  oval(c, '#1b171d73', 310, 168, 289, 30);
  for (let i = 0; i < 28; i++) {
    const x = 72 + r() * 475;
    const type = i < 14 ? [1, 2, 0, 3][i % 4] : [5, 6, 5, 3, 0, 7][i % 6];
    stamp(c, atlas.plants[type], x, 136 + r() * 35 + i * 1.22, (i < 14 ? 115 : 66) + r() * 115);
  }
  return tile;
}
function wood(seed) {
  const r = random(seed),
    tile = surface(410, 119),
    c = tile.getContext('2d');
  for (let i = 0; i < 98; i++) {
    const x = r() * 410,
      y = r() * 119,
      w = r() * 36;
    poly(c, i % 2 ? '#83462052' : '#fff4b05e', x - w, y, x, y - r() * 4, x + w, y + 3, x + 4, y + 3);
  }
  for (let i = 0; i < 7; i++) {
    const x = r() * 410,
      y = r() * 119;
    oval(c, '#96501e66', x, y, r() * 12, 2.2);
  }
  return tile;
}
const far = 147,
  deckHeight = 1.28;
const trees = [],
  plants = [];
function populate() {
  const r = random(4398);
  // Repeat beyond the sight line. The same rows always return on retry.
  for (let i = 0; i < 256; i++) {
    const side = i % 2 ? 1 : -1;
    trees.push({
      x: side * (8.8 + r() ** 2 * 23),
      z: r() * 2,
      kind: Math.floor(r() * 5),
      w: 6.6 + r() * 9,
      h: 29 + r() * 25,
    });
    plants.push({
      x: side * (5.4 + r() ** 2 * 12),
      z: r(),
      kind: [0, 1, 2, 3, 4, 5, 6, 7, 5, 3][i % 10],
      w: 1.4 + r() * 5.2,
    });
  }
}
populate();

export class Trail {
  constructor(atlas) {
    this.atlas = atlas;
    this.litter = [13, 31, 25].map(litter);
    this.plywood = wood(73);
    this.verges = [verge(atlas, 152), verge(atlas, 589)];
  }
  resize(w, h, dpr) {
    this.w = w;
    this.h = h;
    this.parked = null;
    this.top = h * 0.348;
    this.s = h * 0.061;
    this.f = Math.max(w * 0.58, Math.min(h * 0.86, w * 1.08));
    this.lag = this.f / this.s;
    this.extra = Math.ceil(h * 0.3);
    const bg = (this.sky = surface((w + this.extra * 2) * dpr, h * 0.5 * dpr)),
      c = bg.getContext('2d');
    c.scale(dpr, dpr);
    const sun = w * 0.52 + h * 0.092 + this.extra;
    skyline(c, w + this.extra * 2, h, sun, this.top, h * 0.84);
    const r = random(357);
    for (let i = 0; i < 2; i++) {
      for (let x = 0; x < w + this.extra * 2; x += h * (0.011 + r() * 0.046)) {
        const d = clamp(Math.abs(x - sun) / (h * 0.45));
        const height = h * (0.13 + r() * 0.46) * d;
        pine(c, r, x, this.top + 0.036 * h, height, height * 0.15, i ? '#274943' : '#3f6352', '#606a38');
      }
    }
    for (let x = 0; x < w + this.extra * 2; x += h * 0.074) {
      stamp(c, this.verges[Number(r() > 0.5)], x, h * (0.417 + r() * 0.045), h * (0.26 + r() * 0.36));
    }
    sunlight(c, sun, this.top - h * 0.11, h * 0.85);
  }
  project(z) {
    const depth = z - this.cam;
    const s = this.f / Math.max(depth, 0.1);
    const offset = this.rail.x(z) - this.anchor - (z - this.z) * this.yaw;
    const x = this.cx + this.aim * (1 - s / this.s) + offset * s;
    const y = this.top + this.height * s;
    return { x, y, s };
  }
  draw(c, fg, run, rail, time) {
    const { w, h, lag } = this;
    const pose = run.pose;
    const { z, tilt } = pose;
    this.rail = rail;
    this.z = z;
    this.cam = z - lag;
    this.anchor = rail.x(z);
    this.yaw = rail.slope(z) * 0.56 + ((rail.x(z + 21) - rail.x(z)) * 0.44) / 21;
    this.aim = Math.min(0.168 * h, 0.237 * w);
    this.cx = w * 0.46;
    const rise = clamp((z + 7) / 7) * clamp(1 - (z - rail.length) / 9);
    this.height = 6.58 + 0.69 * rise;
    if (!effects.reduced && run.moving) {
      this.cx -= tilt * h * effects.lateralSwayHeightRatio;
      this.height += Math.sin(time * effects.cameraBobRadPerSec) * effects.cameraBobFt + run.bump * effects.contactKickFt;
    }
    // A stationary player still idles, but the scene behind them can be reused.
    if (this.parked !== run || run.moving) {
      this.parked = run.moving ? null : run;
      this.terrain(c, run);
    }
    this.rider(fg, run, time, pose);
  }
  terrain(c, run) {
    const { w, h, f, top, extra, z, rail } = this;
    const start = this.cam + ((f * this.height) / (h - top)) * 0.75;
    this.near = start;
    this.end = this.cam + far;
    const dx = Math.sin(z * 0.008) * h * 0.05 - this.yaw * h * 0.28;
    c.drawImage(this.sky, dx - extra, 0, w + extra * 2, h * 0.5);
    const horizon = top + (this.height * f) / far;
    const dirt = gradient(c, 0, horizon, 0, h, ['#ffd67b00', '#d98231', '#a14521', '#58261d', '#38202a']);
    dirt.addColorStop(0.084, '#da8731');
    c.fillStyle = dirt;
    c.fillRect(0, horizon - 0.5, w, h);
    for (let side of [-1, 1]) {
      const edge = [side > 0 ? w : 0, horizon];
      for (let a = this.end; a > start - 4; a -= 3) {
        const p = this.project(a);
        edge.push(p.x + side * p.s * (5.7 + Math.sin(a * 0.41 + side) * 0.49), p.y);
      }
      poly(
        c,
        gradient(c, 0, horizon, 0, h, ['#53502800', '#60311d', '#291d24', '#101f2a']),
        ...edge,
        side > 0 ? w : 0,
        h
      );
    }
    for (let j = Math.floor(this.end / 4); j >= Math.floor(start / 4); j--) {
      const p = this.project(j * 4),
        s = p.s,
        a = p.x,
        b = p.y;
      if (b > h + s * 4) continue;
      const slope = s * (0.58 + Math.sin(j * 12));
      poly(
        c,
        j % 3 ? '#42223a48' : '#ffdb653b',
        a - 18 * s,
        b + slope * 2,
        a + 18 * s,
        b - slope * 2,
        a + 18 * s,
        b - slope * 2 + s * 0.64,
        a - 18 * s,
        b + slope * 2 + s * 1.43
      );
      for (let k = -1; k <= 1; k++) {
        if (k === 0 && j % 2 === 0) continue;
        const sx = a + (k * 4.7 + Math.sin(j * 5 + k) * 1.82) * s;
        c.drawImage(this.litter[Math.abs(j + k) % 3], sx - 3.6 * s, b - 2.1 * s, 7.2 * s, 3.4 * s);
      }
    }
    this.scenery(c, horizon);
    if (start < 0) this.runway(c, run);
    this.pipe(c, rail);
    const sun = w * 0.52 + h * 0.092 + dx;
    glow(c, sun, top - h * 0.095, h * 0.265, ['#fffedacf', '#ffe57943', '#ffb31c00']);
    for (let j = 0; j < 6; j++) {
      const a = sun + Math.sin(j * 26) * h * 0.156;
      poly(
        c,
        '#fff7a50f',
        a,
        top - h * 0.26,
        a + h * 0.024,
        top - h * 0.26,
        a - h * 0.49,
        top + h * 0.31,
        a - h * 0.64,
        top + h * 0.31
      );
    }
  }
  rider(fg, run, time, { z, tilt, altitude }) {
    const { phase, age } = run;
    const { w, h, s, rail } = this;
    fg.clearRect(0, 0, w, h);
    const base = this.project(z);
    if (effects.reduced && phase === 'grind') altitude = deckHeight;
    let x = this.cx,
      y = base.y - s * altitude;
    const bank = clamp(rail.curve(z) * 10, -0.38, 0.38);
    const lean = tilt * 0.87 + run.input * 0.19 + bank;
    // Match the deck's tangent to the pipe even while the camera is panning.
    const tangent = (this.aim + (rail.slope(z) - this.yaw) * this.f) / (s * (this.height - altitude));
    const shear = clamp((0.51 - tangent) / 0.77, -0.38, 0.42);
    const pose = {
      lean,
      crouch: run.crouch,
      wave: effects.reduced ? 0 : Math.sin(time * 3.4) * 0.49,
      kick: run.kick,
      deck: -0.16,
      shear,
    };
    if (phase === 'bail') {
      const t = clamp(age / 1.03),
        sign = Math.sign(tilt);
      x += sign * (1 - (1 - t) ** 3) * Math.min(4.7 * s, w * 0.29);
      y -= s * Math.sin(t * Math.PI) * 1.7;
      y += s * 2.17 * clamp((t - 0.23) * 2.2);
      pose.spin = sign * (t * 4.99 + Math.sin(t * 3) * 0.67);
      pose.loose = { x: -sign * 633 * t, y: -Math.sin(t * Math.PI) * 236 - t * 321, rot: t * 8 };
      pose.lean = 0;
      pose.crouch = 0.55;
      if (!effects.reduced) this.debris(fg, age, x, base.y, s);
    }
    oval(fg, '#34172466', x - s * 0.83, base.y, s * 2.19, s * 0.34, -0.13);
    oval(fg, '#36161ea3', x - s * 0.31, base.y, s * 1.29, s * 0.2, -0.13);
    if (altitude < 0.12) oval(fg, '#230e1a9c', x, base.y, s * 1.19, s * 0.18, -1.04);
    if (!effects.reduced && (phase === 'grind' || (phase === 'clear' && age < 0.14))) {
      const hot = run.segment.id === 'bend';
      sparks(fg, x - s * 0.33, y + s * 0.55, s * (hot ? 2.2 : 1.5), time, hot ? 55 : 22);
      if (run.bump > 0.28) star(fg, x - s * 0.35, y + s * 0.52, s * run.bump * 0.82);
    }
    fg.save();
    fg.translate(x, y);
    fg.scale(0.77, 1);
    drawRider(fg, 0, 0, s * 0.0109, pose);
    fg.restore();
    if (!effects.reduced) breeze(fg, w, h, time, z + 44);
  }
  scenery(c, horizon) {
    const { w, h, near, end, atlas } = this;
    // Draw the back rows through warm air, then interleave near trees and brush.
    for (let j = Math.floor(end); j >= Math.floor(near); j--) {
      if (j % 6 === 0) {
        const pos = this.project(j);
        for (const side of [-1, 1]) {
          const drift = Math.sin(j * 5.42 + side);
          const x = pos.x + (side * 20 + drift * 3) * pos.s,
            width = (20 + drift * 4) * pos.s;
          if (x + width * 0.5 >= 0 && x - width * 0.5 <= w) {
            stamp(c, this.verges[Number(drift > 0)], x, pos.y + 0.8 * pos.s, width);
          }
        }
      }
      if (j === Math.floor(this.cam + 54)) {
        c.fillStyle = gradient(c, 0, horizon - 0.34 * h, 0, horizon + 0.15 * h, [
          '#fffcb400',
          '#ffdc7544',
          '#ffe8a488',
          '#f7c86200',
        ]);
        c.fillRect(0, 0, w, horizon + 0.15 * h);
      }
      if (j % 2 === 0) {
        const t = trees[(j / 2) & 255],
          p = this.project(j + t.z);
        const x = p.x + t.x * p.s,
          width = t.w * p.s;
        if (x + width * 0.5 >= 0 && x - width * 0.5 <= w && p.y < h * 1.3) {
          oval(c, '#23152272', x, p.y - p.s * 0.08, p.s * 3.15, p.s * 0.53, -0.09);
          stamp(c, atlas.trees[t.kind], x, p.y, width, p.s * t.h, t.x > 0);
        }
      }
      const b = plants[j & 255],
        p = this.project(j + b.z),
        x = p.x + b.x * p.s,
        width = b.w * p.s;
      if (x + width * 0.5 >= 0 && x - width * 0.5 <= w) stamp(c, atlas.plants[b.kind], x, p.y, width);
      if (j > 0 && j <= this.rail.length && j % 50 === 0) {
        const q = this.project(j);
        sign(c, q.x + q.s * 3.8, q.y, q.s * 1.5, j, 0.037);
      }
    }
  }
  runway(c, run) {
    const width = run.upgrades.runway ? 2.84 : 2.38;
    for (let z = 0; z > this.near; z -= 4) {
      const a = this.project(z),
        b = this.project(Math.max(this.near, z - 4));
      const x = a.x - width * a.s,
        y = a.y,
        d = b.x - width * b.s,
        v = b.y;
      const right = b.x + width * b.s;
      poly(c, '#60281a', x - 4, y, a.x + width * a.s, y, right + 4, v + 9, d - 5, v + 9);
      poly(c, z % 8 ? '#de9c54' : '#f0b765', x, y + 1, a.x + width * a.s, y + 1, right, v - 2, d, v - 2);
      c.drawImage(this.plywood, x, y, a.s * width * 2, v - y);
      line(c, '#fff59b', 1.5, d, v - 3, right, v - 3);
      for (const k of [-1, 1])
        oval(c, '#693c26', b.x + k * b.s * (width - 0.26), v - b.s * 0.135, b.s * 0.053, b.s * 0.036);
      if (z === 0) {
        for (let i = -2; i <= 1; i++) {
          poly(
            c,
            '#2a2826',
            a.x + i * a.s,
            y + 1,
            a.x + (i + 0.5) * a.s,
            y + 1,
            a.x + i * a.s,
            y + a.s * 0.33,
            a.x + (i - 0.5) * a.s,
            y + a.s * 0.33
          );
        }
      }
    }
  }
  pipe(c, rail) {
    const end = Math.min(rail.length, this.end),
      start = Math.max(0, this.near - 2);
    if (start > end) return;
    const pts = [];
    for (let z = end; z > start - 1; z -= 1) {
      const p = this.project(Math.max(start, z));
      p.y -= deckHeight * p.s;
      pts.push(p);
    }
    steel(
      c,
      pts.map((p) => ({ x: p.x - p.s * 1.42, y: p.y + p.s * 1.46, s: p.s })),
      true
    );
    for (let z = Math.floor(end / 8) * 8; z >= start; z -= 8) {
      const p = this.project(z);
      p.y -= p.s * deckHeight;
      support(c, p);
      if (z % 16 === 0) oval(c, '#273442', p.x, p.y, p.s * 0.21, p.s * 0.11, 0.31);
    }
    steel(c, pts);
    for (let z = Math.floor(end / 16) * 16; z >= start; z -= 16) {
      const { x, y, s } = this.project(z);
      line(c, '#352938', s * 0.083, x - s * 0.17, y - s * 1.33, x + s * 0.17, y - s * 1.21);
      line(c, '#ffe296', s * 0.03, x - s * 0.17, y - s * 1.28, x + s * 0.17, y - s * 1.16);
      if (!effects.reduced && z % 32 === 0) star(c, x - s * 0.1, y - s * 1.34, s * 0.29);
      if (z === 0) oval(c, '#17222a', x, y - s * deckHeight, s * 0.17, s * 0.12);
    }
  }
  debris(c, t, x, y, s) {
    const r = random(791);
    for (let j = 0; j < 61; j++) {
      const k = clamp((t - 0.24 - r() * 0.32) * 1.6);
      if (k <= 0 || k >= 1) continue;
      const a = x + (r() - 0.5) * s * (1 + k * 12),
        b = y - Math.sin(k * Math.PI) * r() * s * 3;
      if (j % 3) leaf(c, a, b, s * (0.064 + r() * 0.18), k * 12, leafColors[j % 5]);
      else glow(c, a, b, (k + 0.21) * s * 1.51, ['#ffb65f88', '#db6e2600']);
    }
  }
}
