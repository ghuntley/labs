// Frog simulation. No rendering, no DOM, no clocks of its own.
import { T } from './tuning.js';
import {
  HALF, STAGE, clamp, stageOf, vehicleAt, floatAt, itemX, isWater, isHazard, blocked,
  timeToHit, timeSinceHit, nextVehicle, diveDepth, TRAIN, VEHICLES,
} from './course.js';

export const DIRS = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] };
export const DIR_NAMES = ['up', 'right', 'down', 'left'];

export const leapTiles = held => (held >= T.leapCharge2Sec ? 4 : held >= T.leapCharge1Sec ? 3 : 2);
export const leapDuration = n => T.leapBaseSec + T.leapPerTileSec * n;
export const leapHeight = n => T.leapHeightBaseTiles + T.leapHeightPerTileTiles * n;
// Asymmetric arc: quick rise, slightly heavier fall.
export function arc(u) {
  const a = T.hopApexAt;
  const v = u < a ? (u / a) * 0.5 : 0.5 + ((u - a) / (1 - a)) * 0.5;
  return 4 * v * (1 - v);
}

export function multiplier(chain) {
  return Math.min(T.maxMultiplier, 1 + Math.floor(chain / T.chainPerLevel));
}

export class World {
  constructor(course, { t = 0, onEvent = null } = {}) {
    this.course = course;
    this.t = t;
    this.frogs = [];
    this.onEvent = onEvent;
    this.goldTaken = new Map(); // stage -> frog id
    this.claimGold = null; // set when a referee decides contested dragonflies
    this.remote = []; // [{id, x, row, alive}]
  }
  emit(type, frog, data = {}) {
    const e = { type, frog, t: this.t, ...data };
    this.onEvent?.(e);
    return e;
  }
  add(opts) {
    const f = new Frog(this, opts);
    this.frogs.push(f);
    return f;
  }
  remove(f) {
    const i = this.frogs.indexOf(f);
    if (i >= 0) this.frogs.splice(i, 1);
  }
  step(dt) {
    this.t += dt;
    for (const f of this.frogs) f.step(dt);
  }
  rivalsOf(f) {
    const out = [];
    for (const o of this.frogs) if (o !== f && o.solid) out.push(o);
    for (const o of this.remote) if (o.alive) out.push(o);
    return out;
  }
}

let nextId = 1;

export class Frog {
  constructor(world, { x = 0, row = 0, name = 'You', bot = false, skin = 0, hearts = T.hearts, heron = true, id } = {}) {
    this.world = world;
    this.id = id ?? nextId++;
    this.name = name;
    this.bot = bot;
    this.skin = skin;
    this.hearts = hearts;
    this.maxHearts = Math.max(hearts, T.maxHearts);
    this.useHeron = heron;
    this.endless = false; // practice / attract: never eliminated
    this.score = 0;
    this.points = { distance: 0, flies: 0, style: 0, gates: 0 };
    this.stats = { rows: 0, flies: 0, near: 0, vaults: 0, leapfrogs: 0, grabs: 0, golds: 0, gates: 0, bestChain: 0, deaths: 0, rescues: 0, perfects: 0, bowls: 0, hops: 0, leaps: 0 };
    this.eaten = new Set();
    this.pads = new Map();
    this.pairCool = new Map();
    this.chain = 0;
    this.chainT = 0;
    this.frenzy = 0;
    this.bubble = false;
    this.spring = T.springPips;
    this.cause = null;
    this.input = { buffer: null, tongueBuf: -1, held: null, heldT: 0, repeatT: 0, leapHeld: false };
    this.place(x, row);
    this.startRow = row;
    this.maxRow = row;
    this.heron = row - T.heronStartGapTiles;
    this.heronDelay = T.heronGraceSec;
    this.pace = 1;
  }

  get course() { return this.world.course; }
  get t() { return this.world.t; }
  get alive() { return this.state !== 'dead' && this.state !== 'out'; }
  get solid() { return this.alive && this.state !== 'flail'; }
  get grounded() { return this.state === 'idle' || this.state === 'charge'; }
  get mult() { return multiplier(this.chain); }
  get progress() { return Math.max(0, this.maxRow - this.startRow); }

  place(x, row) {
    this.x = x;
    this.row = row;
    this.y = row; // continuous forward coordinate for drawing
    this.h = 0;
    this.face = 'up';
    this.state = 'idle';
    this.move = null;
    this.ride = null;
    this.charge = 0;
    this.aim = 'up';
    this.tongue = null;
    this.tongueCool = 0;
    this.grabCool = 0;
    this.leapCool = 0;
    this.stun = 0;
    this.shield = 0;
    this.coyote = 0;
    this.flail = 0;
    this.deadT = 0;
    this.idleT = 0;
    this.watch = [];
    this.input.buffer = null;
    this.input.tongueBuf = -1;
    this.input.leapHeld = false;
  }

  // ------------------------------------------------------------ input
  press(dir) {
    if (!DIRS[dir]) return;
    this.input.held = dir;
    this.input.heldT = 0;
    this.input.repeatT = T.repeatDelaySec;
    this.command({ kind: 'hop', dir });
  }
  release(dir) {
    if (this.input.held === dir) this.input.held = null;
  }
  leapDown() {
    this.input.leapHeld = true;
    this.command({ kind: 'charge' });
  }
  leapUp() {
    this.input.leapHeld = false;
    if (this.state === 'charge') this.launchLeap();
  }
  // Direct leap used by bots and by toggle-free taps.
  leapNow(dir, tiles) {
    if (!this.canAct() || !this.hasSpring()) return false;
    this.aim = dir;
    return this.launchLeap(tiles);
  }
  tongueDown() {
    this.command({ kind: 'tongue' });
  }
  clearInput() {
    const i = this.input;
    i.buffer = null; i.tongueBuf = -1; i.held = null; i.leapHeld = false;
    if (this.state === 'charge') { this.state = 'idle'; this.charge = 0; }
  }

  canAct() {
    return (this.state === 'idle' || this.state === 'charge' || (this.state === 'flail' && this.coyote > 0)) && this.stun <= 0;
  }

  command(c) {
    if (!this.alive) return;
    if (c.kind === 'tongue') {
      if (this.tryTongue()) return;
      if (T.feel.buffer) this.input.tongueBuf = this.t + T.tongueBufferSec + (this.state === 'air' && this.move ? (1 - this.move.u) * this.move.dur : 0);
      return;
    }
    if (this.state === 'charge') {
      if (c.kind === 'hop') {
        if (this.aim !== c.dir) this.world.emit('aim', this, { dir: c.dir });
        this.aim = c.dir;
        this.face = c.dir;
      }
      return;
    }
    // One sideways correction in mid-leap.
    if (c.kind === 'hop' && this.move?.kind === 'leap' && !this.move.steered && this.steer(c.dir)) return;
    if (this.canAct()) return this.act(c);
    if (T.feel.buffer) this.input.buffer = { ...c, at: this.t };
  }
  act(c) {
    if (c.kind === 'hop') return this.hop(c.dir);
    if (c.kind === 'charge') {
      if (this.state === 'flail') return this.hop(this.face === 'down' ? 'up' : this.face);
      if (!this.hasSpring()) {
        this.world.emit('nospring', this);
        return false;
      }
      if (this.leapCool > 0 && this.frenzy <= 0) {
        if (T.feel.buffer) this.input.buffer = { ...c, at: this.t + this.leapCool - T.bufferSec + 0.05 };
        return false;
      }
      this.state = 'charge';
      this.charge = 0;
      this.aim = 'up'; // steer while charging to go elsewhere
      this.face = this.aim;
      this.world.emit('charge', this);
      if (!this.input.leapHeld) this.launchLeap();
      return true;
    }
  }

  hasSpring() { return this.frenzy > 0 || this.spring >= 1; }
  addSpring(n) {
    const before = Math.floor(this.spring);
    this.spring = Math.min(T.springPips, this.spring + n);
    if (Math.floor(this.spring) > before) this.world.emit('spring', this, { pips: Math.floor(this.spring) });
  }

  // ------------------------------------------------------------ movement
  targetFor(dir, n, x = this.x, row = this.row) {
    const [dx, dr] = DIRS[dir];
    let tx = x + dx * n;
    const tr = row + dr * n;
    const lane = this.course.row(tr);
    if (!isWater(lane) || lane.type === 'pond') {
      // Leaving a drifting log, settle back onto the grid.
      tx = clamp(Math.round(tx), -HALF, HALF);
      if (dx !== 0 && Math.abs(tx - x) < 0.5) tx = clamp(Math.round(x + dx * (n + 0.5)), -HALF, HALF);
    }
    return { x: tx, row: tr, lane };
  }

  refuse(dir) {
    this.face = dir;
    this.world.emit('refuse', this, { dir });
    return false;
  }

  hop(dir) {
    const [dx, dr] = DIRS[dir];
    const tgt = this.targetFor(dir, 1);
    if (tgt.row < 0 || (this.useHeron && dr < 0 && tgt.row < this.heron)) return this.refuse(dir);
    if (dx !== 0 && (Math.abs(tgt.x - this.x) < 0.3 || Math.abs(this.x + dx) > HALF + 0.5)) return this.refuse(dir);
    // Leapfrog: bounce clean over a rival sitting on the target.
    const rival = this.rivalAt(tgt.x, tgt.row);
    // Never an unasked-for bounce into trouble: then both share the cell.
    if (rival && dr > 0) {
      const over = this.targetFor(dir, 2);
      const tl = this.t + T.leapfrogSec;
      if (isWater(over.lane)) over.x = this.assist(over.lane, over.x, tl);
      if (!blocked(over.lane, over.x) && Math.abs(over.x) <= HALF + 0.3 && !this.dangerAt(over.lane, over.x, tl, 0.45)) {
        return this.begin('leapfrog', dir, over.x, over.row, T.leapfrogSec, T.leapfrogHeightTiles, { rival });
      }
    }
    if (blocked(tgt.lane, tgt.x)) {
      // Slide around a clipped corner when coming off a drifting log.
      if (T.feel.assist && dr !== 0 && Math.abs(this.x - Math.round(this.x)) > 0.15) {
        const alt = this.x > tgt.x ? tgt.x + 1 : tgt.x - 1;
        if (Math.abs(alt) <= HALF && !blocked(tgt.lane, alt)) {
          return this.begin('hop', dir, alt, tgt.row, this.hopTime(), T.hopHeightTiles);
        }
      }
      return this.refuse(dir);
    }
    return this.begin('hop', dir, tgt.x, tgt.row, this.hopTime(), T.hopHeightTiles);
  }
  hopTime() { return T.hopSec * (this.frenzy > 0 ? T.frenzyHopScale : 1) * this.pace; }

  rivalAt(x, row) {
    for (const o of this.world.rivalsOf(this)) {
      if (Math.abs(o.row - row) < 0.5 && Math.abs(o.x - x) < T.leapfrogReachTiles) {
        if ((this.pairCool.get(o.id) ?? -1) > this.t) continue;
        if (o.move && o.move.kind !== 'hop') continue;
        return o;
      }
    }
    return null;
  }

  // Where a leap of n tiles would end, and whether that looks wise.
  planLeap(dir, n, tAhead = 0) {
    const [dx, dr] = DIRS[dir];
    let tiles = n;
    // Shorten against the field edge and obstacles on the ground.
    while (tiles > 1) {
      const tx = this.x + dx * tiles, tr = this.row + dr * tiles;
      if (Math.abs(tx) <= HALF + 0.5 && tr >= 0) break;
      tiles--;
    }
    let tgt = this.targetFor(dir, tiles);
    while (tiles > 1 && blocked(tgt.lane, tgt.x)) tgt = this.targetFor(dir, --tiles);
    const dur = leapDuration(tiles);
    let x = tgt.x;
    const land = this.t + tAhead + dur;
    if (isWater(tgt.lane) && T.feel.assist) x = this.assist(tgt.lane, x, land);
    return { x, row: tgt.row, lane: tgt.lane, tiles, dur, land, ok: !blocked(tgt.lane, x) && tgt.row >= 0 && (dr !== 0 || Math.abs(x - this.x) > 0.5) };
  }
  assist(lane, x, t) {
    const direct = floatAt(lane, x, t, 0);
    if (direct && this.padUsable(lane, direct)) {
      if (lane.type === 'pond') return direct.x;
      return x;
    }
    let best = x, bd = T.leapAssistTiles + (lane.type === 'pond' ? 0.5 : 0);
    if (lane.type === 'pond') {
      for (const p of lane.pads) {
        const d = Math.abs(p.x - x);
        if (d < bd && this.padUsable(lane, p)) { bd = d; best = p.x; }
      }
      return best;
    }
    for (const it of lane.items) {
      if (diveDepth(it, t)) continue;
      const c = itemX(lane, it, t);
      const inner = Math.max(0, it.len / 2 - 0.3);
      const near = clamp(x, c - inner, c + inner);
      const d = Math.max(0, Math.abs(x - c) - it.len / 2);
      if (d < bd && Math.abs(near) <= HALF + 0.3) { bd = d; best = near; }
    }
    return best;
  }
  leapPreview() {
    if (this.state !== 'charge') return null;
    const n = leapTiles(this.charge);
    const p = this.planLeap(this.aim, n);
    p.danger = this.dangerAt(p.lane, p.x, p.land) || this.tallBetween(this.x, this.row, p.x, p.row, this.t, p.dur) !== null;
    p.n = n;
    return p;
  }
  dangerAt(lane, x, t, margin = 0.25) {
    if (this.frenzy > 0) return false;
    if (isHazard(lane)) return timeToHit(lane, x, t, margin) <= margin;
    if (isWater(lane)) {
      const f = floatAt(lane, x, t);
      return !f || !this.padUsable(lane, f);
    }
    return false;
  }
  tallBetween(x0, r0, x1, r1, t0, dur) {
    if (this.frenzy > 0) return null;
    const steps = Math.max(2, Math.ceil(Math.max(Math.abs(r1 - r0), Math.abs(x1 - x0)) * 3));
    for (let i = 1; i < steps; i++) {
      const u = i / steps;
      if (u < T.leapClearFrom || u > T.leapClearTo) continue;
      const row = Math.round(r0 + (r1 - r0) * u);
      const lane = this.course.row(row);
      if (!isHazard(lane)) continue;
      const v = vehicleAt(lane, x0 + (x1 - x0) * u, t0 + dur * u, 0.1);
      if (v?.tall) return { row, v, u };
    }
    return null;
  }

  launchLeap(tiles) {
    const n = tiles ?? leapTiles(this.charge);
    const dir = this.aim;
    this.state = 'idle';
    this.charge = 0;
    const p = this.planLeap(dir, n);
    if (!p.ok) return this.refuse(dir);
    this.leapCool = T.leapCooldownSec + p.dur;
    if (this.frenzy <= 0) this.spring = Math.max(0, this.spring - 1);
    this.stats.leaps++;
    return this.begin('leap', dir, p.x, p.row, p.dur, leapHeight(p.tiles), { tiles: p.tiles });
  }

  steer(dir) {
    const m = this.move;
    const [dx, dr] = DIRS[dir];
    if (!dx || m.r1 === m.r0 || m.u > 0.6) return false;
    const lane = this.course.row(m.r1);
    const nx = clamp(m.x1 + dx * T.airSteerTiles, -HALF, HALF);
    if (nx === m.x1 || blocked(lane, nx)) return false;
    m.x1 = nx;
    m.steered = true;
    // Re-base so the correction bends smoothly from here.
    m.bendFrom = m.u;
    m.bendX = this.x;
    this.world.emit('steer', this, { dir });
    return true;
  }

  begin(kind, dir, x1, r1, dur, height, extra = {}) {
    const from = this.course.row(this.row);
    if (isHazard(from) && kind !== 'zip') this.watchLeave(from);
    this.face = dir;
    this.move = { kind, x0: this.x, r0: this.row, x1, r1, dur, height, u: 0, over: [], ...extra };
    this.state = 'air';
    this.ride = null;
    this.coyote = 0;
    this.idleT = 0;
    this.stats.hops++;
    if (extra.rival) {
      this.pairCool.set(extra.rival.id, this.t + T.leapfrogPairCooldownSec);
    }
    this.world.emit('jump', this, { kind, dir, tiles: extra.tiles ?? 1 });
    return true;
  }

  // Remember the lane we just left; if something sweeps through it at once,
  // that was close.
  watchLeave(lane) {
    if (this.frenzy > 0 || this.shield > 0) return;
    const s = timeToHit(lane, this.x, this.t, T.nearMissSec + T.hopSec * 0.5);
    if (s <= T.nearMissSec + T.hopSec * 0.5 && s > 0) {
      this.watch.push({ at: this.t + s, gap: s, x: this.x, row: lane.row, item: nextVehicle(lane, this.x, this.t), dir: lane.dir });
    }
  }

  // ------------------------------------------------------------ pads
  padKey(lane, p) { return lane.row * 16 + p.i; }
  padUsable(lane, p) {
    if (lane.type !== 'pond' || !p.sink) return true;
    const s = this.pads.get(this.padKey(lane, p));
    return s === undefined || this.t - s < T.padSinkSec;
  }
  padState(lane, p) {
    // 0 fresh .. 1 sinking; 2 under
    const s = this.pads.get(this.padKey(lane, p));
    if (s === undefined) return 0;
    const e = this.t - s;
    if (e >= T.padSinkSec + T.padGoneSec) { this.pads.delete(this.padKey(lane, p)); return 0; }
    return e >= T.padSinkSec ? 2 : e / T.padSinkSec;
  }

  // ------------------------------------------------------------ tongue
  fliesNear(range, fn) {
    const r0 = Math.floor(this.row - range), r1 = Math.ceil(this.row + range);
    for (let r = Math.max(0, r0); r <= r1; r++) {
      const lane = this.course.row(r);
      for (const f of lane.flies) {
        if (this.eaten.has(f.id)) continue;
        if (f.kind === 'gold' && this.world.goldTaken.has(lane.stage)) continue;
        fn(f, f.x, r, f.kind, f.id, lane);
      }
      if (lane.type === 'river') {
        for (const it of lane.items) {
          if (!it.fly) continue;
          const id = -(r * 64 + it.i) - 1;
          if (this.eaten.has(id)) continue;
          const x = itemX(lane, it, this.t);
          if (Math.abs(x) > HALF + 1.5 || diveDepth(it, this.t)) continue;
          fn(it, x, r, 'fly', id, lane);
        }
      }
    }
  }

  findFly(range = T.tongueReachTiles) {
    let best = null, bs = Infinity;
    const [fx, fr] = DIRS[this.face];
    this.fliesNear(range, (f, x, r, kind, id, lane) => {
      const dx = x - this.x, dr = r - this.y;
      const d = Math.sqrt(dx * dx + dr * dr);
      if (d > range + (kind === 'fly' ? 0 : 0.6)) return;
      if (this.bot && kind !== 'fly') return;
      const along = d > 0.01 ? (dx * fx + dr * fr) / d : 1;
      const s = d - along * 0.8 - (kind === 'gold' ? 3 : kind === 'fly' ? 0 : 1.5);
      if (s < bs) { bs = s; best = { x, row: r, kind, id, lane, item: f }; }
    });
    return best;
  }

  findGrab() {
    const t = this.t;
    if (this.state === 'flail') {
      // Any way out of the water will do.
      let best = null, bs = Infinity;
      for (let r = this.row - 1; r <= this.row + 2; r++) {
        if (r < 0) continue;
        const lane = this.course.row(r);
        const consider = (x, item) => {
          if (Math.abs(x) > HALF + 0.2) return;
          const d = Math.hypot(x - this.x, r - this.row) - (r > this.row ? 0.6 : 0);
          if (Math.abs(x - this.x) <= 3.2 && d < bs) { bs = d; best = { x, row: r, lane, item, kind: 'rescue' }; }
        };
        if (lane.type === 'grass') { if (r !== this.row) consider(this.course.freeCol(r, this.x), null); }
        else if (lane.type === 'pond') { for (const p of lane.pads) if (this.padUsable(lane, p) && !(r === this.row && Math.abs(p.x - this.x) < 0.5)) consider(p.x, p); }
        else if (lane.type === 'river') {
          for (const it of lane.items) {
            const tl = t + T.grabSec;
            if (diveDepth(it, tl) || diveDepth(it, tl + 0.6)) continue;
            const c = itemX(lane, it, tl), inner = Math.max(0, it.len / 2 - 0.4);
            consider(clamp(this.x, c - inner, c + inner), it);
          }
        }
      }
      return best;
    }
    // Blooms first: long reach, always forward.
    let best = null, bs = Infinity;
    for (let r = this.row + 2; r <= this.row + Math.floor(T.grabReachTiles); r++) {
      const lane = this.course.row(r);
      if (!lane.anchor) continue;
      const dx = lane.anchor.x - this.x, dr = r - this.row;
      if (Math.abs(dx) > dr * T.grabConeRatio + 1 || Math.hypot(dx, dr) > T.grabReachTiles + 0.8) continue;
      if (dr < bs) { bs = dr; best = { x: lane.anchor.x, row: r, lane, item: null, kind: 'anchor' }; }
    }
    if (best) return best;
    if (this.grabCool > 0) return null;
    // A rival just ahead makes a fine handle.
    for (const o of this.world.rivalsOf(this)) {
      const dr = o.row - this.row, dx = o.x - this.x;
      if (dr < T.grabMinAheadTiles || dr > T.logGrabReachTiles || Math.abs(dx) > 1.2) continue;
      if ((this.pairCool.get(o.id) ?? -1) > t) continue;
      const r = Math.round(o.row) + 1;
      const lane = this.course.row(r);
      const tl = t + T.grabSec + 0.08;
      let x = isWater(lane) ? this.assist(lane, o.x, tl) : this.course.freeCol(r, o.x);
      if (!isWater(lane) && Math.abs(x - o.x) > 1) continue;
      if (this.dangerAt(lane, x, tl, 0.5)) continue;
      return { x, row: r, lane, item: isWater(lane) ? floatAt(lane, x, tl) : null, kind: 'rival', rival: o };
    }
    // Otherwise the furthest safe float in the cone ahead.
    for (let r = this.row + 3; r >= this.row + 2; r--) {
      const lane = this.course.row(r);
      if (!isWater(lane)) continue;
      // Don't skip a whole hazard for free from dry land onto dry land; floats only.
      const tl = t + T.grabSec;
      const dr = r - this.row;
      let pick = null, pd = Infinity;
      const consider = (x, item) => {
        const dx = Math.abs(x - this.x);
        if (Math.abs(x) > HALF || dx > dr * T.grabConeRatio + 0.5) return;
        if (dx < pd) { pd = dx; pick = { x, row: r, lane, item, kind: 'float' }; }
      };
      if (lane.type === 'pond') { for (const p of lane.pads) if (this.padUsable(lane, p)) consider(p.x, p); }
      else for (const it of lane.items) {
        if (diveDepth(it, tl) || diveDepth(it, tl + 0.8)) continue;
        const c = itemX(lane, it, tl), inner = Math.max(0, it.len / 2 - 0.45);
        // Lead moving logs a little less greedily near the downstream edge.
        const x = clamp(this.x, c - inner, c + inner);
        if (x * lane.dir > HALF - 1) continue;
        consider(x, it);
      }
      if (pick) return pick;
    }
    return null;
  }

  tongueTarget() {
    if (this.state === 'flail') return T.feel.rescue ? this.findGrab() : null;
    return this.findFly() ?? this.findGrab();
  }

  tryTongue() {
    if (!this.alive) return true;
    if (this.tongue || this.tongueCool > 0) return false;
    if (this.state === 'flail') {
      const g = T.feel.rescue ? this.findGrab() : null;
      if (g) { this.startGrab(g); return true; }
      this.whiff();
      return true;
    }
    const fly = this.findFly();
    if (fly) {
      this.tongue = { kind: 'fly', t: 0, dur: T.tongueOutSec + T.tongueBackSec, x: fly.x, row: fly.row, fly, got: false };
      this.eaten.add(fly.id);
      if (Math.abs(fly.x - this.x) > Math.abs(fly.row - this.y) + 0.5 && this.grounded && this.state !== 'charge') this.face = fly.x > this.x ? 'right' : 'left';
      else if (this.state === 'idle') this.face = fly.row >= this.row ? 'up' : 'down';
      this.world.emit('tongue', this, { x: fly.x, row: fly.row, kind: fly.kind });
      return true;
    }
    if (this.state === 'air') {
      // Holding the press until touchdown keeps grabs reliable.
      return false;
    }
    if (this.stun > 0) return false;
    const g = this.findGrab();
    if (g) { this.startGrab(g); return true; }
    this.whiff();
    return true;
  }
  whiff() {
    const [dx, dr] = DIRS[this.face];
    this.tongue = { kind: 'whiff', t: 0, dur: T.tongueOutSec + T.tongueBackSec, x: this.x + dx * 1.6, row: this.y + dr * 1.6 };
    this.world.emit('whiff', this);
  }
  startGrab(g) {
    const dur = g.kind === 'rival' ? T.grabSec + 0.08 : g.kind === 'anchor' ? T.grabSec + 0.03 * (g.row - this.row) : T.grabSec;
    const x1 = g.x;
    this.tongue = { kind: 'grab', t: 0, dur: dur + 0.05, x: x1, row: g.row, grab: g };
    if (g.kind !== 'rescue' && g.kind !== 'anchor') this.grabCool = T.grabCooldownSec;
    if (g.rival) this.pairCool.set(g.rival.id, this.t + T.leapfrogPairCooldownSec);
    this.charge = 0;
    this.input.leapHeld = false;
    const wasFlail = this.state === 'flail';
    if (wasFlail) this.state = 'idle';
    const height = g.kind === 'rival' ? 1.2 : g.kind === 'anchor' ? 1.0 : 0.55;
    this.begin('zip', g.row >= this.row ? 'up' : 'down', x1, g.row, dur, height, { grab: g.kind, rival: g.rival, item: g.item });
    this.world.emit('grab', this, { kind: g.kind, x: x1, row: g.row });
  }

  collect(fly) {
    const { kind } = fly;
    if (kind === 'fly') {
      this.stats.flies++;
      this.award('flies', T.flyPoints, 'fly', fly);
    } else if (kind === 'gold') {
      const stage = fly.lane.stage;
      if (this.world.goldTaken.has(stage)) return;
      this.world.goldTaken.set(stage, this.id);
      if (this.world.claimGold?.(this, stage, fly)) return;
      this.payGold(fly);
    } else if (kind === 'frenzy') {
      this.frenzy = T.frenzySec;
      this.world.emit('power', this, { kind });
    } else if (kind === 'bubble') {
      this.bubble = true;
      this.world.emit('power', this, { kind });
    }
  }

  payGold(at = this) {
    this.stats.golds++;
    this.award('flies', T.goldPoints, 'gold', at);
  }

  // ------------------------------------------------------------ scoring
  add(cat, n) {
    n = Math.round(n);
    const room = T.maxScore - this.score;
    if (n > room) n = room;
    this.score += n;
    this.points[cat] += n;
    return n;
  }
  // Stunts build the chain and are multiplied by it. Snacks are flat points
  // that keep the chain warm.
  award(cat, base, kind, at = this, extra = {}) {
    const stunt = cat === 'style';
    const before = stunt ? this.mult : 1;
    const n = this.add(cat, base * before);
    if (kind === 'fly') this.addSpring(T.springPerFly);
    else if (kind === 'gold') this.addSpring(T.springPips);
    else if (kind === 'near' || kind === 'close' || kind === 'leapfrog') this.addSpring(T.springPerStyle);
    if (stunt || kind === 'gold') {
      this.chain++;
      this.chainT = T.chainWindowSec;
      if (this.chain > this.stats.bestChain) this.stats.bestChain = this.chain;
    } else if (this.chain > 0) this.chainT = Math.min(T.chainWindowSec, this.chainT + 1);
    this.world.emit('score', this, { kind, n, x: at.x, row: at.row, mult: before, chain: this.chain, ...extra });
    if (stunt && this.mult > before) this.world.emit('mult', this, { mult: this.mult });
    return n;
  }
  breakChain() {
    if (this.chain >= T.chainPerLevel) this.world.emit('chainlost', this, { chain: this.chain });
    this.chain = 0;
    this.chainT = 0;
  }

  advance() {
    if (this.row <= this.maxRow) return;
    const gained = this.row - this.maxRow;
    const prev = this.maxRow;
    this.maxRow = this.row;
    this.stats.rows += gained;
    this.add('distance', gained * T.rowPoints);
    // Keep the chain simmering while you push on.
    if (this.chain > 0) this.chainT = Math.min(T.chainWindowSec, this.chainT + T.chainPerRowSec * gained);
    for (let r = prev + 1; r <= this.row; r++) {
      if (this.course.row(r).gate) this.passGate(stageOf(r));
    }
  }
  passGate(stage) {
    this.stats.gates++;
    const w = this.world;
    const line = (stage + 1) * STAGE - 1;
    let place = 1, field = 1;
    for (const o of w.frogs) if (o !== this) { field++; if (o.maxRow >= line) place++; }
    for (const o of w.remote) { field++; if (o.maxRow >= line) place++; }
    const healed = this.hearts < this.maxHearts;
    if (healed) this.hearts++;
    // Alone on the course there is nobody to beat: a flat bonus instead.
    if (field === 1) place = 0;
    const bonus = place ? T.placePoints[place - 1] ?? 0 : T.soloGatePoints;
    const n = this.add('gates', T.gatePoints + bonus);
    this.heronDelay = Math.max(this.heronDelay, 1.5);
    w.emit('gate', this, { stage, place, n, healed, next: this.course.row(line + 1).biome });
  }

  // ------------------------------------------------------------ step
  step(dt) {
    if (this.state === 'out') return;
    const inp = this.input;
    if (this.state === 'dead') {
      this.deadT += dt;
      this.stepHeron(dt);
      if (this.deadT >= T.respawnSec) this.respawn();
      return;
    }
    this.tongueCool -= dt;
    if (this.spring < T.springPips) this.addSpring(dt / T.springRegenSec);
    this.grabCool -= dt;
    this.leapCool -= dt;
    this.shield -= dt;
    if (this.stun > 0) this.stun -= dt;
    if (this.chain > 0) {
      this.chainT -= dt;
      if (this.chainT <= 0) this.breakChain();
    }
    if (this.frenzy > 0) {
      const before = this.frenzy;
      this.frenzy -= dt;
      if (before > T.frenzyWarnSec && this.frenzy <= T.frenzyWarnSec) this.world.emit('frenzywarn', this);
      if (this.frenzy <= 0) {
        this.frenzy = 0;
        this.shield = Math.max(this.shield, T.frenzyShieldSec);
        this.world.emit('frenzyend', this);
        if (this.grounded) this.settle(true);
      }
    }

    // Tongue travel
    if (this.tongue) {
      const tg = this.tongue;
      tg.t += dt;
      if (tg.kind === 'fly') {
        if (tg.fly.item.off !== undefined) tg.x = itemX(tg.fly.lane, tg.fly.item, this.t);
        if (!tg.got && tg.t >= T.tongueOutSec) { tg.got = true; this.collect(tg.fly); }
      }
      if (tg.t >= tg.dur) { this.tongue = null; this.tongueCool = T.tongueCooldownSec * 0.5; }
    }

    if (this.state === 'air') this.stepAir(dt);
    else if (this.state === 'flail') this.stepFlail(dt);
    else this.stepGround(dt);
    if (!this.alive) return;

    // Held direction repeats.
    if (inp.held && !this.bot) {
      inp.heldT += dt;
      inp.repeatT -= dt;
      if (inp.repeatT <= 0 && this.state === 'idle' && this.stun <= 0) {
        inp.repeatT = T.repeatEverySec;
        this.hop(inp.held);
      }
    }
    // Buffered presses.
    if (inp.buffer) {
      if (this.t - inp.buffer.at > T.bufferSec) inp.buffer = null;
      else if (this.canAct() && this.state !== 'charge') {
        if (!(inp.buffer.kind === 'charge' && this.leapCool > 0 && this.frenzy <= 0)) {
          const c = inp.buffer;
          inp.buffer = null;
          this.act(c);
        }
      }
    }
    if (inp.tongueBuf >= 0) {
      if (this.t > inp.tongueBuf) inp.tongueBuf = -1;
      else if (this.tryTongue()) inp.tongueBuf = -1;
    }

    // Pending near misses.
    if (this.watch.length) {
      for (let i = this.watch.length - 1; i >= 0; i--) {
        const w = this.watch[i];
        if (this.t < w.at) continue;
        this.watch.splice(i, 1);
        const row = this.move ? this.move.r1 : this.row, x = this.move ? this.move.x1 : this.x;
        if (row !== w.row || Math.abs(x - w.x) > 0.8) this.nearMiss(w.gap - T.hopSec * 0.5, w);
      }
    }
    this.stepHeron(dt);
  }

  nearMiss(gap, w) {
    this.stats.near++;
    const close = gap <= T.closeCallSec;
    this.award('style', close ? T.closeCallPoints : T.nearMissPoints, close ? 'close' : 'near', this, { item: w.item, dir: w.dir, lane: w.row });
  }

  stepGround(dt) {
    const lane = this.course.row(this.row);
    this.idleT += dt;
    this.y = this.row;
    this.h = 0;
    if (this.state === 'charge') {
      const before = leapTiles(this.charge);
      this.charge += dt * (this.frenzy > 0 ? 1.6 : 1);
      const now = leapTiles(this.charge);
      if (now !== before) this.world.emit('charged', this, { tiles: now });
      if (this.charge >= T.leapMaxHoldSec) { this.input.leapHeld = false; this.launchLeap(); return; }
    }
    if (lane.type === 'river') {
      if (this.ride) {
        this.x += lane.dir * lane.speed * dt;
        if (Math.abs(this.x) > T.edgeLimitTiles) {
          if (this.frenzy > 0) { this.x = clamp(this.x, -T.edgeLimitTiles, T.edgeLimitTiles); }
          else return this.die('swept');
        }
        if (diveDepth(this.ride, this.t) && this.frenzy <= 0) return this.fall(true);
      } else if (this.frenzy <= 0) return this.settle(true);
    } else if (lane.type === 'pond') {
      if (this.ride) {
        if (this.ride.sink && this.padState(lane, this.ride) === 2 && this.frenzy <= 0) return this.fall(true);
      } else if (this.frenzy <= 0) return this.settle(true);
    } else if (isHazard(lane)) {
      this.checkHit(lane, this.x);
    }
    if (this.grounded) this.touchFlies();
  }

  touchFlies() {
    const lane = this.course.row(this.row);
    for (const f of lane.flies) {
      if (Math.abs(f.x - this.x) > T.flyPickupTiles || this.eaten.has(f.id)) continue;
      if (f.kind === 'gold' && this.world.goldTaken.has(lane.stage)) continue;
      if (this.bot && f.kind !== 'fly') continue;
      this.eaten.add(f.id);
      this.collect({ kind: f.kind, x: f.x, row: this.row, lane, id: f.id });
    }
  }

  checkHit(lane, x) {
    const v = vehicleAt(lane, x, this.t);
    if (!v) return false;
    if (this.frenzy > 0) {
      if (v !== TRAIN) {
        const key = lane.row * 64 + v.i;
        this.bowled ??= new Set();
        if (!this.bowled.has(key)) {
          this.bowled.add(key);
          this.stats.bowls++;
          this.award('style', T.bowlPoints, 'bowl', this, { item: v, lane: lane.row });
        }
      }
      return false;
    }
    if (this.shield > 0) return false;
    this.die(v === TRAIN ? 'train' : 'car', v, lane);
    return true;
  }

  stepAir(dt) {
    const m = this.move;
    m.u = Math.min(1, m.u + dt / m.dur);
    const u = m.u;
    // Zips home in on a drifting target.
    if (m.kind === 'zip' && m.item && m.item.off !== undefined) {
      m.x1 += this.course.row(m.r1).dir * this.course.row(m.r1).speed * dt;
      if (this.tongue) this.tongue.x = m.x1;
    }
    const e = m.kind === 'zip' ? u * u * (3 - 2 * u) * 0.5 + u * 0.5 : u;
    if (m.bendFrom !== undefined) {
      const k = (u - m.bendFrom) / (1 - m.bendFrom || 1);
      this.x = m.bendX + (m.x1 - m.bendX) * k;
    } else this.x = m.x0 + (m.x1 - m.x0) * e;
    this.y = m.r0 + (m.r1 - m.r0) * e;
    this.h = arc(u) * m.height;
    const row = Math.round(this.y);
    const lane = this.course.row(row);

    if (m.kind === 'hop') {
      if (isHazard(lane) && Math.abs(this.y - row) < 0.5 - (0.5 - T.hurtHalfDepth) * 0.4) {
        if (this.checkHit(lane, this.x)) return;
      }
    } else if (m.kind === 'leap' || m.kind === 'bonk') {
      if (isHazard(lane)) {
        const inside = u >= T.leapClearFrom && u <= T.leapClearTo;
        if (!inside) {
          if (m.kind === 'leap' && (row === m.r1 || (row === m.r0 && m.r1 !== m.r0)) && this.checkHit(lane, this.x)) return;
        } else if (m.kind === 'leap') {
          const v = vehicleAt(lane, this.x, this.t, 0.1);
          if (v) {
            if (v.tall && this.frenzy <= 0 && this.shield <= 0) return this.bonk(row, v, lane);
            if (!m.over.includes(v) && this.frenzy <= 0) m.over.push(v);
            if (this.frenzy > 0) this.checkHit(lane, this.x);
          }
        }
      }
      if (m.kind === 'leap' && !m.rival) {
        for (const o of this.world.rivalsOf(this)) {
          if (Math.abs(o.row - this.y) < 0.5 && Math.abs(o.x - this.x) < 0.6 && (this.pairCool.get(o.id) ?? -1) <= this.t && Math.round(o.row) !== m.r0) {
            m.rival = o;
            this.pairCool.set(o.id, this.t + T.leapfrogPairCooldownSec);
            break;
          }
        }
      }
    }
    if (u >= 1) this.land();
  }

  bonk(row, v, lane) {
    const m = this.move;
    this.world.emit('bonk', this, { item: v, x: this.x, row });
    if (m.r0 === m.r1) return this.die(v === TRAIN ? 'train' : 'car', v, lane);
    const back = row - Math.sign(m.r1 - m.r0);
    const bl = this.course.row(back);
    let x = isWater(bl) && bl.type === 'river' ? this.x : this.course.freeCol(back, this.x);
    if (bl.type !== 'grass' && bl.type !== 'river') x = clamp(Math.round(this.x), -HALF, HALF);
    this.move = { kind: 'bonk', x0: this.x, r0: this.y, x1: x, r1: back, dur: 0.22, height: 0.5, u: 0, over: [] };
    this.stun = T.bonkStunSec + 0.22;
    this.input.buffer = null;
  }

  land() {
    const m = this.move;
    this.x = m.x1;
    this.row = m.r1;
    this.y = m.r1;
    this.h = 0;
    this.move = null;
    this.state = 'idle';
    if (this.tongue?.kind === 'grab') this.tongue = null;
    const lane = this.course.row(this.row);
    this.settle(false, m);
    if (this.state !== 'idle') return;
    this.world.emit('land', this, { kind: m.kind, surface: lane.type, tiles: m.tiles ?? 1, ride: this.ride });
    if (m.kind === 'leap') {
      const n = Math.min(3, m.over.length);
      for (let i = 0; i < n; i++) { this.stats.vaults++; this.award('style', T.vaultPoints, 'vault', this, { item: m.over[i] }); }
    }
    if (m.rival) {
      this.stats.leapfrogs++;
      this.award('style', T.leapfrogPoints, 'leapfrog', this, { rival: m.rival });
      if (m.rival instanceof Frog) m.rival.world.emit('leapfrogged', m.rival, { by: this });
    }
    if (m.kind === 'zip') {
      if (m.grab === 'rescue') { this.stats.rescues++; this.world.emit('rescued', this); }
      else if (m.grab !== 'rival') {
        this.stats.grabs++;
        if (m.grab === 'anchor') this.award('style', T.grabPoints, 'grab');
      } else this.stats.grabs++;
    }
    // Dropping in right behind a passing car is cheeky too.
    if (lane.type === 'road' && m.kind !== 'bonk' && this.frenzy <= 0 && this.shield <= 0 && m.r0 !== m.r1) {
      const s = timeSinceHit(lane, this.x, this.t, T.nearMissSec * 0.75);
      if (s && s.s > 0) this.nearMiss(s.s, { item: s.item, dir: lane.dir, row: lane.row });
    }
  }

  settle(quiet, m) {
    const lane = this.course.row(this.row);
    this.ride = null;
    if (isWater(lane)) {
      let f = floatAt(lane, this.x, this.t);
      if (f && !this.padUsable(lane, f)) f = null;
      if (!f) {
        if (this.frenzy > 0) { this.advance(); return; }
        return this.fall(false);
      }
      this.ride = f;
      if (lane.type === 'pond') {
        const off = Math.abs(this.x - f.x);
        this.x = f.x;
        if (f.sink) {
          const k = this.padKey(lane, f);
          this.padState(lane, f);
          if (!this.pads.has(k)) this.pads.set(k, this.t);
        }
        if (m && m.kind === 'leap' && off < T.perfectTiles && !quiet) {
          this.stats.perfects++;
          this.award('style', T.perfectPoints, 'perfect');
        }
      } else {
        const c = itemX(lane, f, this.t), inner = Math.max(0, f.len / 2 - 0.25);
        if (m && m.kind === 'leap' && Math.abs(this.x - c) < T.perfectTiles + 0.1) {
          this.stats.perfects++;
          this.award('style', T.perfectPoints, 'perfect');
        }
        this.x = clamp(this.x, c - inner, c + inner);
      }
    } else if (isHazard(lane)) {
      if (this.checkHit(lane, this.x)) return;
    } else {
      this.x = clamp(Math.round(this.x), -HALF, HALF);
      if (blocked(lane, this.x)) this.x = this.course.freeCol(this.row, this.x);
    }
    this.advance();
  }

  fall(slipped) {
    this.state = 'flail';
    this.ride = null;
    this.charge = 0;
    this.move = null;
    this.h = 0;
    this.y = this.row;
    this.input.leapHeld = false;
    this.coyote = slipped && T.feel.coyote ? T.coyoteSec : 0;
    if (this.bubble) return this.pop();
    const hope = T.feel.rescue && this.findGrab();
    this.flail = hope ? T.flailSec : T.flailNoHopeSec;
    this.flailMax = this.flail;
    this.world.emit('flail', this, { hope: !!hope });
  }
  stepFlail(dt) {
    const lane = this.course.row(this.row);
    this.coyote -= dt;
    this.flail -= dt;
    if (lane.type === 'river') this.x = clamp(this.x + lane.dir * lane.speed * 0.5 * dt, -T.edgeLimitTiles, T.edgeLimitTiles);
    if (this.flail <= 0) this.die('water');
  }

  pop() {
    this.bubble = false;
    this.shield = T.shieldSec;
    this.world.emit('pop', this);
    const lane = this.course.row(this.row);
    if (isWater(lane)) {
      // The bursting bubble bounces you to the nearest bank ahead or behind.
      this.state = 'flail';
      const g = this.findGrab();
      this.state = 'idle';
      const r = g ? g.row : this.course.safeAfter(this.row);
      const x = g ? g.x : this.course.freeCol(r, this.x);
      this.move = { kind: 'zip', x0: this.x, r0: this.row, x1: x, r1: r, dur: T.grabSec, height: 1, u: 0, over: [], grab: 'bubble', item: g?.item };
      this.state = 'air';
    }
  }

  die(cause, item = null, lane = null) {
    if (!this.alive) return;
    if (this.bubble && cause !== 'heron') return this.pop();
    if (this.godMode) return;
    this.state = 'dead';
    this.deadT = 0;
    this.cause = cause;
    this.causeName = cause === 'car' ? VEHICLES[item.kind]?.name : null;
    this.hitDir = lane?.dir ?? 0;
    this.move = null;
    this.tongue = null;
    this.ride = null;
    this.h = 0;
    this.charge = 0;
    this.watch = [];
    this.frenzy = 0;
    this.input.buffer = null;
    this.input.tongueBuf = -1;
    this.input.leapHeld = false;
    this.breakChain();
    this.stats.deaths++;
    if (!this.endless) this.hearts = Math.max(0, this.hearts - 1);
    this.world.emit('die', this, { cause, item, dir: this.hitDir, left: this.hearts });
  }

  respawn() {
    if (this.hearts <= 0 && !this.endless) {
      this.state = 'out';
      this.world.emit('out', this);
      return;
    }
    let row;
    const floor = this.useHeron ? Math.ceil(this.heron + 3) : 0;
    if (this.cause === 'heron') row = this.course.safeAfter(Math.max(this.row, Math.ceil(this.heron)) + T.heronFlingTiles);
    else {
      row = this.course.safeBefore(Math.round(this.y), 0);
      if (row < floor) row = this.course.safeAfter(floor);
    }
    const x = this.course.freeCol(row, clamp(this.x, -HALF + 1, HALF - 1));
    this.place(x, row);
    this.input.held = null;
    this.shield = T.shieldSec;
    if (this.useHeron) {
      this.heron = Math.min(this.heron, row - (this.cause === 'heron' ? 9 : 6));
      this.heronDelay = Math.max(this.heronDelay, this.cause === 'heron' ? 2.5 : 1.2);
    }
    // Being carried forward by the heron earns nothing.
    if (row > this.maxRow) this.forgive(row);
    this.world.emit('respawn', this);
  }
  forgive(row) {
    // Rows skipped without hopping don't score, but gates passed still count once.
    const skipped = row - this.maxRow;
    this.maxRow = row;
    this.startRow += skipped;
  }
  relocate(row, x = this.x) {
    const r = this.course.safeAfter(row);
    this.place(this.course.freeCol(r, x), r);
    if (r > this.maxRow) this.forgive(r);
    this.heron = r - T.heronStartGapTiles;
    this.heronDelay = 2.5;
    this.shield = T.shieldSec;
  }

  heronSpeed() {
    const k = clamp(this.row / T.heronRampRows, 0, 1);
    const creep = Math.max(0, this.row - T.heronRampRows) * T.heronCreepPerRow;
    return Math.min(6, T.heronBaseSpeed + (T.heronMaxSpeed - T.heronBaseSpeed) * k + creep) * (this.heronScale ?? 1);
  }
  stepHeron(dt) {
    if (!this.useHeron) { this.heron = -1e9; return; }
    if (this.heronDelay > 0) this.heronDelay -= dt;
    else if (this.state !== 'dead') this.heron += this.heronSpeed() * dt * (this.frenzy > 0 ? 0.3 : 1);
    if (this.heron < this.maxRow - T.heronMaxGapTiles && this.row >= this.maxRow - 2) this.heron = this.maxRow - T.heronMaxGapTiles;
    if (this.alive && this.state !== 'air' && this.heron >= this.row - 0.3) {
      if (this.frenzy > 0 || this.shield > 0) { this.heron = this.row - 0.3; return; }
      this.bubble = false;
      this.die('heron');
    }
  }
}
