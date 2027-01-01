// AI rivals. They read the same deterministic traffic the player sees and
// drive an ordinary Frog through its public controls.
import { T } from './tuning.js';
import { HALF, rng, clamp, floatAt, isHazard, blocked, timeToHit, diveDepth, vehicleAt } from './course.js';
import { DIRS } from './sim.js';

export const BOT_NAMES = ['Pockets', 'Sir Hopsalot', 'Gribbit', 'Lilypad Lou', 'Toadstool', 'Waffles', 'Croakie', 'Bramble', 'Dot', 'Mungo', 'Pebble', 'Fig'];

// How long a frog could sit at (x,row) from time t, capped.
export function dwell(f, lane, x, row, t, cap = 1.6) {
  if (lane.type === 'grass') return blocked(lane, x) ? -1 : cap;
  if (isHazard(lane)) {
    const s = timeToHit(lane, x, t, cap, T.hurtHalfTiles + 0.12);
    return s === Infinity ? cap : s;
  }
  const it = floatAt(lane, x, t, 0.05);
  if (!it) return -1;
  if (lane.type === 'pond') {
    if (!f.padUsable(lane, it)) return -1;
    return it.sink ? Math.min(cap, 0.9) : cap;
  }
  // Time until carried off the edge or dunked.
  const toEdge = (T.edgeLimitTiles - 0.4 - x * lane.dir) / lane.speed;
  let s = Math.min(cap, toEdge);
  if (it.dive) for (let k = 0.1; k < s; k += 0.15) if (diveDepth(it, t + k)) { s = k; break; }
  return s;
}
const drift = (lane, x, dt) => (lane.type === 'river' ? x + lane.dir * lane.speed * dt : x);

function landing(course, x, row, dir, n) {
  const [dx, dr] = DIRS[dir];
  let tx = x + dx * n;
  const tr = row + dr * n;
  if (tr < 0 || Math.abs(tx) > HALF + 0.4) return null;
  const lane = course.row(tr);
  if (lane.type !== 'river') tx = clamp(Math.round(tx), -HALF, HALF);
  if (dx && Math.abs(tx - x) < 0.5) return null;
  return { x: tx, row: tr, lane };
}

export class Bot {
  constructor(frog, { seed = 1, skill = 0.7, nerve = 0.5 } = {}) {
    this.f = frog;
    this.r = rng(seed);
    this.skill = skill; // 0..1: quicker, cleaner decisions
    this.nerve = nerve;
    this.wait = this.r.range(0.2, 0.8);
    this.react = 0.5 - skill * 0.3;
    this.margin = 0.45 - nerve * 0.15;
    this.blunder = (1 - skill) * 0.03 + 0.004;
    this.leapLove = 0.12 + nerve * 0.3;
    this.charging = null;
    this.lane = this.r.range(-2.5, 2.5); // preferred column
    this.stuck = 0;
    this.temper = 1;
    this.lastRow = frog.row;
  }

  update(dt) {
    const f = this.f;
    if (!f.alive) { this.charging = null; return; }
    if (this.charging) {
      this.charging.t -= dt;
      if (f.state !== 'charge') { this.charging = null; return; }
      if (this.charging.t <= 0) {
        const { dir, n } = this.charging;
        this.charging = null;
        f.input.leapHeld = false;
        const p = f.planLeap(dir, n);
        if (this.leapSafe(p)) { f.aim = dir; f.launchLeap(n); }
        else { f.state = 'idle'; f.charge = 0; }
        this.wait = this.react;
      }
      return;
    }
    if (f.state === 'flail') {
      if (f.flail < f.flailMax - 0.25 && this.r() < dt * (2 + this.skill * 6)) f.tongueDown();
      return;
    }
    this.wait -= dt;
    if (f.state !== 'idle' || f.stun > 0) return;
    const here = f.course.row(f.row);
    const urgent = here.type !== 'grass' && dwell(f, here, f.x, f.row, f.t, 0.6) < 0.55;
    if (this.wait > 0 && !urgent) return;
    if (this.cool > f.t) return;
    this.cool = f.t + 0.08;

    // Snack on the way past.
    if (!f.tongue && this.r() < 0.25 + this.skill * 0.3 && f.findFly(2.6)) f.tongueDown();

    const choice = this.choose(urgent);
    const gap = this.react * this.temper * this.r.range(0.7, 1.35);
    this.wait = gap;
    if (!choice) { this.wait = 0.12; this.stuck += 0.12; return; }
    if (choice.kind === 'wait') { this.wait = Math.min(gap, 0.16); this.stuck += this.wait; return; }
    this.stuck = choice.dir === 'up' || choice.kind !== 'hop' ? 0 : this.stuck + 0.05;
    this.lastDir = choice.dir;
    if (choice.kind === 'hop') f.hop(choice.dir);
    else if (choice.kind === 'grab') f.startGrab(choice.g);
    else if (choice.kind === 'leap') {
      const hold = choice.n === 2 ? 0.08 : choice.n === 3 ? T.leapCharge1Sec + 0.02 : T.leapCharge2Sec + 0.02;
      f.state = 'charge'; f.charge = 0; f.aim = choice.dir; f.face = choice.dir;
      f.world.emit('charge', f);
      this.charging = { t: hold, dir: choice.dir, n: choice.n };
    }
  }

  leapSafe(p) {
    const f = this.f;
    if (!p.ok) return false;
    if (dwell(f, p.lane, p.x, p.row, p.land, 1.2) < this.margin + 0.25) return false;
    return f.tallBetween(f.x, f.row, p.x, p.row, f.t, p.dur) === null;
  }

  // Sideways distance to the nearest usable way forward from (x,row).
  detour(x, row) {
    const c = this.f.course, here = c.row(row), next = c.row(row + 1);
    if (next.type !== 'pond' && next.type !== 'grass') return 0;
    if (next.type === 'grass' && !next.blocks.length) return 0;
    const open = k => Math.abs(k) <= HALF && (here.type === 'pond' ? here.pads.some(p => p.x === k) : !blocked(here, k));
    const fwd = k => (next.type === 'pond' ? next.pads.some(p => p.x === k && this.f.padUsable(next, p)) : !blocked(next, k));
    const k0 = Math.round(x);
    if (fwd(k0)) return 0;
    let best = 8;
    for (const s of [-1, 1]) for (let i = 1; i < best; i++) {
      if (!open(k0 + s * i)) break;
      if (fwd(k0 + s * i)) { best = i; break; }
    }
    return best;
  }

  // Value of standing at a cell at time t, looking a few hops ahead.
  // Comparable across depths: roughly ten points per row reachable.
  value(x, row, t, depth) {
    const c = this.f.course;
    const lane = c.row(row);
    const d = dwell(this.f, lane, x, row, t, 1.4);
    if (d < this.margin) return row * 10 - 200 + d * 20;
    const side = -Math.abs(x - this.lane) * 0.3 - Math.max(0, Math.abs(x) - 3.5) * 1.2;
    if (lane.type === 'grass') return row * 10 + side + 6 + 10 - this.detour(x, row) * 4;
    const v = row * 10 + side + d * 2.5 - (lane.type === 'pond' ? this.detour(x, row) * 4 : 0);
    if (depth === 0) return v + (this.escape(x, row, t, d) ? 8 : -25);
    let best = -Infinity;
    const hold = Math.min(d - this.margin * 0.7, 0.9);
    const waits = hold > 0.5 ? [0.12, 0.45, hold] : hold > 0.25 ? [0.12, hold] : [0.12];
    for (const w of waits) {
      if (w > d - 0.12) continue;
      const xx = drift(lane, x, w);
      for (const dir of ['up', 'left', 'right']) {
        if (dir !== 'up' && (w > 0.12 || (lane.type !== 'pond' && depth < 2))) continue;
        const L = landing(c, xx, row, dir, 1);
        if (!L) continue;
        const val = this.value(L.x, L.row, t + w + T.hopSec, dir === 'up' ? depth - 1 : depth - 1) - w * 4 - (dir === 'up' ? 2 : 5);
        if (val > best) best = val;
      }
      if (best > v + 5) break;
    }
    if (best < v - 60) return d >= 1.4 && lane.type !== 'pond' ? v - 6 : v - 30;
    return Math.max(best, d >= 1.4 ? v - 4 : -Infinity) ;
  }
  escape(x, row, t, d) {
    const c = this.f.course, lane = c.row(row);
    if (lane.type === 'pond') return this.detour(x, row) < 8;
    for (let w = 0.1; w <= Math.max(0.1, d - 0.1); w += 0.3) {
      const L = landing(c, drift(lane, x, w), row, 'up', 1);
      if (L && dwell(this.f, L.lane, L.x, L.row, t + w + T.hopSec, 0.8) >= this.margin) return true;
    }
    return false;
  }

  choose(urgent) {
    const f = this.f, c = f.course, t = f.t;
    const here = c.row(f.row);
    const stay = dwell(f, here, f.x, f.row, t, 1.4);
    const depth = this.skill > 0.5 ? 2 : 1;
    let best = null, bv = -Infinity;
    const offer = (o, v) => { v += this.r() * (1.1 - this.skill) * 3; if (v > bv) { bv = v; best = o; } };
    const blunder = !this.careful && this.r() < this.blunder;

    // Baseline: sitting tight. Comparable with moving on.
    const patience = Math.min(10, this.stuck * 2);
    if (here.type === 'grass') offer({ kind: 'wait' }, f.row * 10 + 14 - patience - this.detour(f.x, f.row) * 4);
    else if (stay > this.margin + 0.15) {
      const w = 0.3;
      offer({ kind: 'wait' }, this.value(drift(here, f.x, w), f.row, t + w, depth) - 2 - patience * 0.5);
    }
    for (const dir of ['up', 'left', 'right', 'down']) {
      if (dir === 'down' && !urgent && this.stuck < 3) continue;
      const L = landing(c, f.x, f.row, dir, 1);
      if (!L) continue;
      if (dir === 'down' && L.row < f.heron + 2) continue;
      if (blunder && dir === 'up' && !blocked(L.lane, L.x)) return { kind: 'hop', dir };
      if (isHazard(L.lane) && vehicleAt(L.lane, L.x, t + T.hopSec * 0.6, 0.3)) continue;
      if (dwell(f, L.lane, L.x, L.row, t + T.hopSec, 1) < this.margin) continue;
      let v = this.value(L.x, L.row, t + T.hopSec, here.type === 'grass' || dir === 'up' ? depth : depth - 1 < 0 ? 0 : depth - 1);
      if (dir !== 'up') {
        v -= dir === 'down' ? 6 : 1.5;
        if (L.lane.type === 'grass' || L.lane.type === 'pond') {
          const gain = this.detour(f.x, f.row) - this.detour(L.x, L.row);
          if (gain > 0 && dir !== 'down') v = Math.max(v, f.row * 10 + 16);
        }
        if (this.lastDir && this.lastDir !== dir && DIRS[this.lastDir][0] === -DIRS[dir][0] && dir !== 'down') v -= 4;
      }
      for (const o of f.world.frogs) {
        if (o === f || !o.alive) continue;
        const ox = o.move ? o.move.x1 : o.x, orow = o.move ? o.move.r1 : o.row;
        if (orow === L.row && Math.abs(ox - L.x) < 0.8) v -= o.bot ? 7 : (dir === 'up' ? -2 : 5);
      }
      if (L.lane.flies.some(q => q.x === L.x && q.kind === 'fly' && !f.eaten.has(q.id))) v += 2;
      offer({ kind: 'hop', dir }, v);
    }
    const spare = f.spring >= 2 || this.stuck > 0.8 || urgent || f.frenzy > 0;
    if (f.leapCool <= 0 && f.hasSpring() && spare && this.r() < this.leapLove + (this.stuck > 1 || urgent ? 0.5 : 0)) {
      for (const n of [2, 3, 4]) {
        const hold = n === 2 ? 0.08 : n === 3 ? T.leapCharge1Sec + 0.02 : T.leapCharge2Sec + 0.02;
        if (here.type !== 'grass' && stay < hold + this.margin) continue;
        const saveX = f.x;
        f.x = drift(here, saveX, hold);
        const p = f.planLeap('up', n, hold);
        const tall = f.tallBetween(f.x, f.row, p.x, p.row, t + hold, p.dur);
        f.x = saveX;
        if (!p.ok || tall || p.tiles < n) continue;
        if (dwell(f, p.lane, p.x, p.row, p.land, 1.2) < this.margin + 0.3) continue;
        offer({ kind: 'leap', dir: 'up', n }, this.value(p.x, p.row, p.land, 1) - hold * 10 - 6);
      }
    }
    if (!f.tongue && this.r() < 0.15 + this.skill * 0.3) {
      const g = f.findGrab();
      if (g && g.row > f.row && dwell(f, g.lane, g.x, g.row, t + T.grabSec + 0.1, 1.2) > this.margin + 0.3) {
        offer({ kind: 'grab', g }, this.value(g.x, g.row, t + T.grabSec + 0.1, 1) - 2);
      }
    }
    return best;
  }
}
