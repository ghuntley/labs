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

// One character per filled paver: eight colours × nine starting points along
// its long axis. The same code drives the wipe and the permanent rub texture.
export const pigments = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!$%&()*+,-';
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
    this.match = this.me = null;
    this.lines = [];
  }
  stamp(t) {
    return this.marks.get(t.id) ?? (t.row < 0 ? Number(start[(-t.row - 1) % start.length][t.col]) * 9 + 4 : undefined);
  }
  colour(t) { return ink(this.stamp(t)); }
  get tool() { return this.me?.colour ?? (this.choice === chalk.length ? this.rainbow : this.choice); }
  guarded(t) {
    const ward = this.match?.ward;
    return ward?.row === t.row && ward.colour !== this.tool && ward.colour === this.colour(t);
  }
  next(preferred = this.front) {
    const rows = this.match ? T.arenaRows : 1;
    for (let i = 0; i < rows; i++) {
      const row = this.front + (preferred - this.front + i) % rows;
      for (const col of [2, 1, 3, 0, 4]) {
        const t = tile(row, col);
        if (this.match ? this.colour(t) !== this.tool && !this.guarded(t) : !this.marks.has(t.id)) return t;
      }
    }
    // A full optimistic board still waits for the hub, never scroll locally.
    if (this.match) return tile(this.front, 2);
  }
  solo() {
    this.match = this.me = null;
    this.lines = [];
    this.advance();
  }
  advance() {
    while (!this.match && !this.next()) {
      for (let c = 0; c < columns; c++) this.marks.delete(tileId(this.front - T.historyRows, c));
      this.front++;
    }
  }
  paint(t, point = t) {
    if (!t || this.paused || t.row < this.front - T.historyRows || t.row >= this.front + T.historyRows) return;
    const previous = this.stamp(t), colour = this.tool;
    if (this.match) {
      if (t.row < this.front || t.row >= this.front + T.arenaRows || this.guarded(t)) return;
      if (ink(previous) === colour && t.id !== this.match.pigeon?.id &&
          t.id !== this.match.engraving && t.id !== this.match.mystery) return;
    }
    const fresh = !this.match && previous === undefined && t.row >= this.front;
    if (!this.match && this.choice === chalk.length) this.rainbow = (colour + 1) % chalk.length;
    const stamp = imprint(t, point, colour);
    this.marks.set(t.id, stamp);
    if (!this.match) this.ink = (this.ink + colour).slice(-12);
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
  // Draw my rub immediately, but light the 1–2–3 rail only from confirmed
  // colours. Never use the local fresh-brick combo as a competitive score.
  reconcile({ front, paint, match, players }, pending, baseline, seatId) {
    this.match = match;
    this.me = match ? players.find(p => p.seatId === seatId) : null;
    const startId = (front - T.historyRows) * columns;
    const marks = new Map();
    for (let i = 0; i < paint.length; i++) {
      if (paint[i] !== '.') marks.set(startId + i, pigments.indexOf(paint[i]));
    }
    this.lines = [];
    if (match) for (let r = 0; r < T.arenaRows; r++) {
      const first = tileId(front + r, 0);
      let colour = ink(marks.get(first));
      for (let c = 1; c < columns; c++) if (ink(marks.get(first + c)) !== colour) colour = undefined;
      const prev = this.lines.at(-1);
      const run = colour === undefined ? 0 : prev?.colour === colour ? prev.run + 1 : 1;
      this.lines.push({ colour, run });
    }
    for (const { id, stamp } of pending) {
      if (match && (id < front * columns || id >= (front + T.arenaRows) * columns)) continue;
      if (id >= startId && id < startId + paint.length) marks.set(id, stamp);
    }
    const changes = [];
    if (!baseline) for (const [id, stamp] of marks) {
      if (this.marks.get(id) === stamp) continue;
      const t = fromId(id);
      changes.push({ t, previous: this.stamp(t), stamp, colour: ink(stamp) });
    }
    // A peck, contested ward or abandoned seat can also restore bare clay.
    if (!baseline) for (const id of this.marks.keys()) {
      if (!marks.has(id) && id >= startId && id < startId + paint.length) changes.push({ t: fromId(id) });
    }
    this.marks = marks;
    this.front = front;
    this.advance();
    if (baseline) this.camera = this.front;
    return changes;
  }
}
