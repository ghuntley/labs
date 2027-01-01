// Runs one shared match for remote players. Bots hold every empty seat.
import { R, DT } from './rules.js';
import { HEROES } from './data.js';
import { Sim } from './sim.js';
import { Bots, skill } from './bots.js';
import { ladderMatch } from './ladder.js';
import { blocked } from './map.js';
import { encode, makeLog, record, decodeCmd, unpackPose, OPT, stageOf } from './wire.js';

const STEP_MS = DT * 1000;
export const REF = { maxCatchup: 6, publishMs: 100, pickWaitMs: 1200, intermissionMs: 15000, idleMs: 30000, ordersPerSec: 14, burst: 30, sideSec: 30 };
const SEATS = R.teamSize * 2;

export class Referee {
  constructor({ seed = 1, now = 0, loop = true, seats = [], versus = false, level = 1, simOpts = {} } = {}) {
    this.seed = seed; this.loop = loop; this.versus = versus; this.level = level; this.simOpts = simOpts;
    this.seats = new Map(); this.serial = 0; this.sim = null; this.view = null;
    this.created = now; this.last = now; this.acc = 0; this.pub = 0; this.endedAt = 0; this.over = false;
    for (const id of seats) this.join(id, now);
  }
  join(id, now) {
    if (this.seats.has(id)) return;
    this.seats.set(id, { id, slot: -1, pick: -1, opt: 0, ack: 0, heard: now, online: true, budget: REF.burst, at: now, joined: now });
  }
  drop(id) {
    const s = this.seats.get(id);
    if (!s) return;
    this.release(s);
    this.seats.delete(id);
    if (this.sim) this.publish();
  }
  setOnline(id, on) { const s = this.seats.get(id); if (s) s.online = on; }
  hero(s) { return this.sim && s.slot >= 0 ? this.sim.heroes[s.slot] : null; }
  release(s) {
    const h = this.hero(s);
    if (h) { this.toBot(h); h.bot = true; h.pilot = false; h.seat = 0; h.ack = 0; h.auto = true; this.sim.autoLearn(h, true); this.sim.ev('left', h.slot); }
    s.slot = -1;
  }
  toBot(h) { h.remote = null; h.order = null; h.path = null; h.target = null; h.steer = null; h.autoT = null; }
  control(h) {
    h.pilot = false; h.order = null; h.path = null; h.target = null; h.steer = null; h.buffer = null;
    h.epoch++;
    h.remote = { x: h.x, z: h.z, face: h.face, epoch: h.epoch, moving: false, idle: true, budget: 1 };
  }
  humans(team) { let n = 0; for (const s of this.seats.values()) if (s.slot >= 0 && (s.slot < R.teamSize ? 0 : 1) === team) n++; return n; }

  begin(now) {
    const list = [...this.seats.values()];
    for (const s of list) s.slot = -1;
    const host = list[0];
    const versus = this.loop ? null : !!(host && host.opt & OPT.versus) || this.versus;
    const picks = new Array(SEATS).fill(-1), taken = new Array(SEATS).fill(false);
    const count = [0, 0];
    list.forEach((s, n) => {
      let team;
      if (this.loop) team = this.chooseTeam(s, count);
      else team = versus ? n % 2 : count[0] < R.teamSize ? 0 : 1;
      if (count[team] >= R.teamSize) team = 1 - team;
      const slot = team * R.teamSize + count[team]++;
      taken[slot] = true; s.slot = slot;
      let p = s.pick;
      if (p >= 0 && p < HEROES.length && picks.slice(team * 3, team * 3 + 3).includes(p)) p = -1;
      picks[slot] = p >= 0 && p < HEROES.length ? p : -1;
    });
    this.serial++;
    const seed = (this.seed + this.serial * 7919) >>> 0;
    // Friends on one side can challenge a ladder rival together.
    const stage = !this.loop && !versus && host && !count[1] ? stageOf(host.opt) : -1;
    if (stage >= 0) {
      const m = ladderMatch(stage, { picks });
      this.sim = new Sim({ ...m.sim, ...this.simOpts, seed });
      this.bots = new Bots(this.sim, m.levels.map(skill));
    } else {
      this.sim = new Sim({ ...this.simOpts, seed, picks });
      this.bots = new Bots(this.sim, [this.level, this.level]);
    }
    this.log = makeLog();
    for (const s of list) this.seat(s, s.slot, now);
    this.sim.assignLanes();
    this.last = now; this.acc = 0; this.endedAt = 0;
    this.publish();
  }
  // Public matches: friends of the first arrival join their side unless someone asked to fight.
  chooseTeam(s, count) {
    const total = count[0] + count[1];
    if (!total) return 0;
    const fight = (s.opt & OPT.versus) || [...this.seats.values()].some(o => o !== s && o.slot >= 0 && o.opt & OPT.versus);
    if (fight && !(s.opt & OPT.coop)) return count[0] < count[1] ? 0 : count[1] < count[0] ? 1 : 0;
    const main = count[0] >= count[1] ? 0 : 1;
    return count[main] < R.teamSize ? main : 1 - main;
  }
  seat(s, slot, now) {
    const h = this.sim.heroes[slot];
    s.slot = slot; s.heard = now; s.sat = this.sim.t;
    h.bot = false; h.seat = s.id; h.ack = s.ack;
    h.auto = !(s.opt & OPT.manual); h.autoBuy = !!(s.opt & OPT.autobuy);
    this.control(h);
  }
  // Take over a bot in a running match.
  sitIn(s, now, want = -1) {
    const count = [this.humans(0), this.humans(1)];
    let team = want >= 0 ? want : this.chooseTeam(s, count);
    if (count[team] >= R.teamSize) team = 1 - team;
    if (count[team] >= R.teamSize) return false;
    const free = this.sim.heroes.filter(h => h.team === team && h.bot);
    if (!free.length) return false;
    let h = free.find(o => o.type === s.pick);
    if (!h) {
      h = free.find(o => !o.dead) || free[0];
      if (s.pick >= 0 && s.pick < HEROES.length && !this.sim.heroes.some(o => o.team === team && o.type === s.pick)) this.sim.repick(h, s.pick);
    }
    this.seat(s, h.slot, now);
    if (!h.dead) h.immune = Math.max(h.immune, 1.5);
    this.sim.ev('joined', h.slot);
    return true;
  }

  input(id, m, now) {
    const s = this.seats.get(id);
    if (!s) return;
    if (s.pick < 0) { s.pick = m.h; s.opt = m.o; }
    if (!this.sim) { s.ack = Math.max(s.ack, m.n); return; }
    if (s.slot < 0) { if (this.sim.winner < 0) this.sitIn(s, now); s.ack = Math.max(s.ack, m.n); const h = this.hero(s); if (h) h.ack = s.ack; this.publish(); return; }
    const h = this.hero(s);
    const first = m.n - m.c.length + 1;
    const fresh = m.n > s.ack;
    if (m.r !== this.serial || this.sim.winner >= 0) { s.ack = Math.max(s.ack, m.n); h.ack = s.ack; if (m.r === this.serial) s.opt = m.o; return; }
    const pose = unpackPose(m.p);
    const active = fresh || (pose.moving && pose.epoch === h.epoch);
    if (active) s.heard = now;
    if (h.pilot) { if (active && s.online) this.control(h); else { s.ack = Math.max(s.ack, m.n); h.ack = s.ack; return; } }
    const rm = h.remote;
    if (rm && pose.epoch === h.epoch) {
      Object.assign(rm, pose);
      // Apply orders from where the player actually stood.
      if (!h.dead && !h.dash && !h.forced && !h.chan && h.stun <= 0 && h.root <= 0 && fresh) {
        const d = Math.hypot(pose.x - h.x, pose.z - h.z);
        if (d <= rm.budget + 0.5 && !blocked(pose.x, pose.z)) { h.x = pose.x; h.z = pose.z; rm.budget = Math.max(0, rm.budget - d); }
      }
    }
    s.budget = Math.min(REF.burst, s.budget + Math.max(0, now - s.at) / 1000 * REF.ordersPerSec); s.at = now;
    for (let i = 0; i < m.c.length; i++) {
      const n = first + i;
      if (n <= s.ack) continue;
      s.ack = n;
      if (s.budget < 1) continue;
      s.budget--;
      this.order(s, decodeCmd(m.c[i]), now);
    }
    s.ack = Math.max(s.ack, m.n);
    const cur = this.hero(s); if (cur) cur.ack = s.ack;
  }
  order(s, c, now) {
    const h = this.hero(s), sim = this.sim;
    if (!h || !c) return;
    if (c.t === 'side') {
      if (sim.stage >= 0 || (sim.t > REF.sideSec && sim.t - s.sat > 15)) return;
      const other = 1 - h.team;
      if (this.humans(other) >= R.teamSize) return;
      const pick = h.type; this.release(s); s.pick = pick;
      if (!this.sitIn(s, now, other)) this.seat(s, h.slot, now);
      return;
    }
    if (c.t === 'stop') { sim.cancelRecall(h); h.target = null; h.order = null; h.autoT = null; return; }
    if (c.t === 'auto') s.opt = c.i ? s.opt & ~OPT.manual : s.opt | OPT.manual;
    if (c.t === 'autobuy') s.opt = c.i ? s.opt | OPT.autobuy : s.opt & ~OPT.autobuy;
    const err = sim.cmd(h.slot, c);
    if (!err && c.t === 'ping') this.bots.ping(h.slot, c.i, c.x, c.z);
    if (err && c.t === 'leap') h.epoch++; // send the browser back to the true square
  }

  // Returns true when a fresh snapshot is ready.
  advance(now) {
    if (this.over) return false;
    if (!this.sim) {
      const all = [...this.seats.values()];
      if (all.length && (all.every(s => s.pick >= 0) || now - this.created >= REF.pickWaitMs)) { this.begin(now); this.pub = now; return true; }
      return false;
    }
    const sim = this.sim;
    for (const s of this.seats.values()) {
      const h = this.hero(s);
      if (!h) { if (s.pick < 0 && now - s.joined > REF.pickWaitMs && sim.winner < 0) { s.pick = HEROES.length; this.sitIn(s, now); } continue; }
      if (!h.pilot && (!s.online || now - s.heard > REF.idleMs)) { this.toBot(h); h.pilot = true; h.epoch++; }
      if (h.pilot) this.bots.brains[h.slot].shop = true;
    }
    if (sim.winner >= 0) {
      if (!this.endedAt) { this.endedAt = now; this.publish(); return true; }
      if (now - this.endedAt >= (this.loop ? REF.intermissionMs : 500)) {
        if (!this.loop) { this.over = true; return true; }
        for (const s of this.seats.values()) s.slot = -1;
        this.begin(now); this.pub = now; return true;
      }
      return false;
    }
    this.acc = Math.min(this.acc + Math.max(0, now - this.last), STEP_MS * REF.maxCatchup);
    this.last = now;
    while (this.acc >= STEP_MS - 0.01 && sim.winner < 0) { this.acc -= STEP_MS; this.bots.update(); sim.step(); record(this.log, sim); }
    if (now - this.pub >= REF.publishMs - 5 || sim.winner >= 0) { this.pub = now; this.publish(); return true; }
    return false;
  }
  publish() {
    record(this.log, this.sim);
    this.view = encode(this.sim, this.log, this.serial);
    if (this.endedAt && this.loop) this.view.nx = Math.round(REF.intermissionMs / 1000);
  }
}
