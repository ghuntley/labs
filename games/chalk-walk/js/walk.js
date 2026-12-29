import { T, chalk, clamp } from './tuning.js';

// Alternating columns of 2:1 dominoes turned ±45°. Odd columns slide down
// one half-diagonal to interlock. The two small saw cuts are edging, not goals.
export const columns = 5;
export const span = columns * 2 + 1;
export const tileId = (row, col) => row * columns + col;
export function tile(row, col) {
  const dir = col & 1 ? -1 : 1;
  return { id: tileId(row, col), row, col, dir, x: 1.5 + 2 * col, y: -row * 2 - dir * .5 };
}
export function fromId(id) {
  const row = Math.floor(id / columns);
  return tile(row, id - row * columns);
}

// Transform back to the brick's long / short axes. Taps include the mortar;
// while dragging, ignore tiny corner clips rather than painting a neighbour.
export function hit(x, y, inset = 0) {
  if (x < -T.edgeReachU || x > span + T.edgeReachU) return null;
  x = clamp(x, 0, span);
  for (let col = 0; col < columns; col++) {
    const u = x - 1.5 - col * 2, dir = col & 1 ? -1 : 1;
    if (Math.abs(u) > 1.5) continue;
    // The centre of a vertical slice follows the diagonal until the end cap.
    const centre = dir * (clamp(u, -.5, .5) - .5);
    const t = tile(Math.round((centre - y) / 2), col);
    const v = (y - t.y) * t.dir;
    if (Math.abs(u + v) <= 2 - inset && Math.abs(u - v) <= 1 - inset) return t;
  }
  // Give the triangular cut-offs on the two kerbs to the nearest whole brick.
  if (!inset && (x < 1 || x > span - 1)) return tile(Math.round((-.5 - y) / 2), x < 1 ? 0 : columns - 1);
  return null;
}

export function sweep(a, b, visit) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const steps = Math.ceil(Math.hypot(dx, dy) / T.sweepStepU);
  for (let i = 1; i <= steps; i++) {
    const t = hit(a.x + dx * i / steps, a.y + dy * i / steps, T.grazeInsetU);
    if (t) visit(t);
  }
}

// One character per filled paver: six colours × nine starting points along
// its long axis. The same code drives the wipe and the permanent rub texture.
export const pigments = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz01';
export const origin = stamp => (stamp % 9 - 4) * 1.1 / 4;
export const ink = stamp => stamp === undefined ? undefined : Math.floor(stamp / 9);
function imprint(t, point, colour) {
  const u = (point.x - t.x + (point.y - t.y) * t.dir) / Math.SQRT2;
  return colour * 9 + Math.round(clamp(u / 1.1, -1, 1) * 4 + 4);
}

// The finished section below the first goal teaches the palette by example.
const start = ['03245', '12453', '25310', '34502', '45031', '50124'];
export class Walk {
  constructor(best = 0) {
    this.marks = new Map();
    this.front = this.camera = this.bricks = this.streak = 0;
    this.time = this.choice = this.rainbow = 0;
    this.lastFresh = -Infinity;
    this.best = best;
    this.ink = '';
    this.paused = false;
  }
  stamp(t) {
    return this.marks.get(t.id) ?? (t.row < 0 ? Number(start[(-t.row - 1) % start.length][t.col]) * 9 + 4 : undefined);
  }
  colour(t) { return ink(this.stamp(t)); }
  next() {
    for (const col of [2, 1, 3, 0, 4]) {
      const t = tile(this.front, col);
      if (!this.marks.has(t.id)) return t;
    }
  }
  advance() {
    while (!this.next()) {
      for (let c = 0; c < columns; c++) this.marks.delete(tileId(this.front - T.historyRows, c));
      this.front++;
    }
  }
  paint(t, point = t) {
    if (!t || this.paused || t.row < this.front - T.historyRows || t.row >= this.front + T.historyRows) return;
    const previous = this.stamp(t), fresh = previous === undefined && t.row >= this.front;
    const cycle = this.choice === chalk.length;
    const colour = cycle ? this.rainbow : this.choice;
    if (cycle) this.rainbow = (colour + 1) % chalk.length;
    const stamp = imprint(t, point, colour);
    this.marks.set(t.id, stamp);
    this.ink = (this.ink + colour).slice(-12);
    const before = this.front;
    if (fresh) {
      this.bricks++;
      this.streak++;
      this.best = Math.max(this.best, this.streak);
      this.lastFresh = this.time;
      this.advance();
    }
    return { t, previous, stamp, colour, fresh, advanced: this.front > before,
      milestone: fresh && this.streak % T.milestoneBricks === 0 };
  }
  step(dt, reduced) {
    if (this.paused) return;
    this.time += dt;
    if (this.time - this.lastFresh > T.streakSec) this.streak = 0;
    const gap = this.front - this.camera;
    if (reduced || gap < T.settleRows) this.camera = this.front;
    else this.camera += gap * (1 - Math.exp(-T.cameraPerSec * dt));
  }
  // Server art plus only our unconfirmed edits. A neighbour can finish a
  // band, but can never inflate our local combo or change the selected chalk.
  reconcile({ front, paint }, pending, baseline) {
    const startId = (front - T.historyRows) * columns;
    const marks = new Map();
    for (let i = 0; i < paint.length; i++) {
      if (paint[i] !== '.') marks.set(startId + i, pigments.indexOf(paint[i]));
    }
    for (const { id, stamp } of pending) {
      if (id >= startId && id < startId + paint.length) marks.set(id, stamp);
    }
    const changes = [];
    if (!baseline) for (const [id, stamp] of marks) {
      if (this.marks.get(id) === stamp) continue;
      const t = fromId(id);
      changes.push({ t, previous: this.stamp(t), stamp, colour: ink(stamp) });
    }
    this.marks = marks;
    this.front = front;
    this.advance();
    if (baseline) this.camera = this.front;
    return changes;
  }
}
