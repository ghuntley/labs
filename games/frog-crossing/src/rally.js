// One run: the player's frog, the pack around it and the standings.
import { T } from './tuning.js';
import { Course, rng, hash, clamp } from './course.js';
import { World } from './sim.js';
import { Bot, BOT_NAMES } from './bots.js';

export class Rally {
  constructor({ seed = 1, t = 0, skin = 0, bots = T.packSize - 1, hearts = T.hearts, heron = true, autopilot = false, row = 0, onEvent } = {}) {
    this.course = new Course(seed);
    this.world = new World(this.course, { t });
    this.world.onEvent = e => this.handle(e);
    this.listener = onEvent;
    this.rand = rng(hash(seed, 99));
    this.time = 0;
    this.pace = 1.6;
    this.over = false;
    this.botTarget = bots;
    this.player = this.world.add({ x: this.course.freeCol(row, 0), row, skin, hearts, heron, name: 'You', id: 'me' });
    this.bots = [];
    this.pilot = autopilot ? new Bot(this.player, { seed: hash(seed, 5), skill: 0.9, nerve: 0.7 }) : null;
    if (this.pilot) this.pilot.careful = true;
    this.serial = 0;
    this.fillBots(true);
  }
  handle(e) {
    if (e.frog === this.player && e.type === 'out') this.over = true;
    this.listener?.(e);
  }
  get humans() { return this.world.remote.length; }

  fillBots(initial = false) {
    const want = Math.max(0, Math.min(this.botTarget, T.packSize - 1 - this.humans));
    while (this.bots.length > want) {
      // The rival furthest from view bows out for a live racer.
      this.bots.sort((a, b) => Math.abs(a.f.row - this.player.row) - Math.abs(b.f.row - this.player.row));
      const b = this.bots.pop();
      this.world.remove(b.f);
    }
    while (this.bots.length < want) {
      const i = this.serial++;
      const cols = [-2, 2, -4, 4, -1, 1, 3, -3];
      const row = initial ? this.player.row : this.course.safeBefore(Math.max(0, this.player.row - 6));
      const x = this.course.freeCol(row, cols[i % cols.length]);
      const skin = (this.player.skin + 1 + i) % 8;
      const f = this.world.add({ x, row, bot: true, heron: false, name: BOT_NAMES[(hash(this.course.seed, 3) + i * 5) % BOT_NAMES.length], skin, id: `b${i}` });
      f.endless = true;
      const slot = i % 4, tier = [0.4, 0.6, 0.8, 0.6][slot];
      const b = new Bot(f, { seed: hash(this.course.seed, i, 11), skill: tier, nerve: this.rand.range(0.3, 0.8) });
      b.lane = x * 0.7;
      b.react = [0.62, 0.52, 0.44, 0.5][slot];
      b.blunder = [0.035, 0.025, 0.018, 0.025][slot];
      b.leapLove = 0.1 + slot * 0.05;
      b.lead = T.botLeadTiles[slot];
      b.phase = this.rand() * 6;
      if (initial) b.wait = 0.3 + i * 0.3 + this.rand() * 0.4;
      this.bots.push(b);
    }
  }

  step(dt) {
    this.time += dt;
    const me = this.player;
    if (this.pilot) this.pilot.update(dt);
    // Rivals pace off the player's own recent speed.
    this.paceT = (this.paceT ?? 0) + dt;
    if (this.paceT >= 1) {
      const moved = clamp(me.maxRow - (this.paceRow ?? me.maxRow), 0, 8);
      this.paceRow = me.maxRow; this.paceT = 0;
      if (me.alive) this.pace += (moved - this.pace) * 0.12;
    }
    for (const b of this.bots) {
      const gap = b.f.row - me.row;
      if (b.lead !== undefined) {
        // Rivals have their own pace, lean partway toward yours, and surge
        // and fade so places change hands. A quick player can still drop them.
        const cruise = 1.25 + b.skill * 0.75 + Math.min(0.6, me.row / 500);
        const target = cruise + (clamp(this.pace, 0.8, 3.2) - cruise) * 0.5;
        const want = b.lead + Math.sin(this.time * 0.13 + b.phase) * 3;
        const pull = clamp((gap - want) / 7, -1, 1);
        const speed = target * (1 - pull * (pull > 0 ? 0.45 : 0.3));
        // Measured: rows/s ≈ 1.25 × react^-0.72 for these rivals.
        const react = Math.pow(1.25 / Math.max(0.5, speed), 1.39);
        b.temper = clamp(react / b.react, 0.4, 4) * (gap > 12 ? 2 : 1);
        b.f.pace = 1 + pull * T.botRubberBand;
      }
      if (gap < -T.botCatchUpTiles && me.alive && b.f.state !== 'air') {
        const row = this.course.safeBefore(Math.max(0, me.row - 9));
        if (row > b.f.row) { b.f.relocate(row, b.lane); b.charging = null; }
      }
      // Rivals hold at the line until the player sets off.
      if (!this.pilot && me.stats.hops === 0 && this.time < 6) continue;
      b.update(dt);
    }
    this.world.step(dt);
  }

  standings() {
    const list = [{ id: 'me', name: 'You', row: this.player.maxRow, me: true, skin: this.player.skin, f: this.player }];
    for (const b of this.bots) list.push({ id: b.f.id, name: b.f.name, row: b.f.maxRow, skin: b.f.skin, f: b.f, bot: true });
    for (const r of this.world.remote) list.push({ id: r.id, name: r.name, row: r.maxRow, skin: r.skin, f: r, live: true });
    list.sort((a, b) => b.row - a.row || (a.me ? -1 : b.me ? 1 : 0));
    return list;
  }
  place() { return this.standings().findIndex(s => s.me) + 1; }

  // The free column on `row` furthest from anyone already there.
  openCol(row, prefer = 0) {
    let best = this.course.freeCol(row, prefer), score = -Infinity;
    for (const c of [0, -2, 2, -4, 4, -1, 1, -3, 3]) {
      const x = this.course.freeCol(row, c);
      let d = 6;
      for (const o of this.world.remote) if (Math.abs((o.ty ?? o.y) - row) < 3) d = Math.min(d, Math.abs((o.tx ?? o.x) - x));
      const s = Math.min(d, 3) * 10 - Math.abs(x - prefer) - Math.abs(x) * 0.1;
      if (s > score) { score = s; best = x; }
    }
    return best;
  }

  // Move this run onto another course (joining friends mid-run).
  rebase(seed, t, row) {
    const me = this.player;
    const earned = me.progress;
    this.course = new Course(seed);
    this.world.course = this.course;
    this.world.t = t;
    this.world.goldTaken.clear();
    for (const b of this.bots) this.world.remove(b.f);
    this.bots = [];
    me.eaten.clear();
    me.pads.clear();
    me.bowled = new Set();
    const r = row <= 0 ? 0 : this.course.safeBefore(row);
    if (me.state !== 'out') {
      const x = this.openCol(r);
      me.relocate(r, x);
      me.place(x, r);
      me.shield = T.shieldSec;
    }
    me.maxRow = r;
    me.startRow = r - earned;
    me.heron = r - T.heronStartGapTiles;
    me.heronDelay = 3;
    this.paceRow = r;
    this.fillBots(true);
  }
}
