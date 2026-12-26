import { angle, clamp, height, mix } from './desert.js';
import { breach, confirm, place, RECHARGE, rider, STEP, trace } from './arena.js';
import { exact, count } from '../../progress.js';
import { tuning } from './tuning.js';

export const records = {
  initial: { score: 0, streak: 0 }, legacy: () => null,
  valid: d => exact(d, 'score', 'streak') && count(d.score, 999999) && count(d.streak, 999),
  describe: d => `${d.score} points · best streak ×${d.streak}`,
};

// Decimetres (±5120), milliradians, air above sand, flags, rings, score, deaths,
// killer seat (negative for a bot), killer life, breach counter. 253 B max.
export function pose(w) {
  const flags = w.dead ? 1 : (w.dive ? 2 : w.boost ? 4 : 0) | (w.shield ? 8 : 0);
  return [Math.round(w.x * 10), Math.round(w.z * 10), Math.round(w.yaw * 1000),
    Math.min(500, Math.round(w.air * 10)), flags, w.length, w.score, w.life, w.by, w.killerLife, w.rises];
}
export function packet(world, pilot, group) {
  const b = [];
  if (pilot && world.riders.length > 1) {
    for (let i = group * 3; i < group * 3 + 3; i++) {
      const w = world.bots[i];
      if (world.riders.includes(w)) b.push(pose(w));
    }
  }
  return { p: pose(world.me), g: group, b };
}

// A snapshot stream per human or bot. No replay on admission or a new
// pilot. Never interpolate a lethal wake across a respawn / dropped link.
export class Stream {
  constructor(w) {
    this.w = w;
    this.frames = [];
    w.remote = true;
  }
  push(p, now) {
    this.frames.push({ p, now });
    if (this.frames.length > 6) this.frames.shift();
  }
  sample(world, now) {
    const w = this.w, frames = this.frames;
    const t = now - (w.bot ? 220 : 115);
    while (frames.length > 1 && frames[1].now <= t) frames.shift();
    const a = frames[0], b = frames[1];
    if (!a) return;
    const p = a.p, q = b?.p;
    const f = b && p[7] === q[7] && !((p[4] ^ q[4]) & 1) && b.now - a.now < 600 ?
      clamp((t - a.now) / Math.max(1, b.now - a.now)) : 0;
    const x = (f ? mix(p[0], q[0], f) : p[0]) / 10, z = (f ? mix(p[1], q[1], f) : p[1]) / 10;
    const yaw = angle(p[2] / 1000 + (f ? angle((q[2] - p[2]) / 1000) * f : 0));
    const reset = !this.last || w.life !== p[7] || !!w.dead !== !!(p[4] & 1) || Math.hypot(w.x - x, w.z - z) > 19;
    const died = this.last && w.life < p[7];
    const rose = !reset && w.rises < p[10];
    // The wire carries heading, not hook position. Estimate the pull from
    // angular speed rather than how far the head moved in one display frame.
    const dt = Math.max(0, (now - (this.sampledMs ?? now)) / 1000);
    this.sampledMs = now;
    if (reset) place(w, x, z, yaw, 0);
    else if (dt) {
      const pull = clamp(angle(yaw - w.yaw) / (dt * tuning.peerTurnRadPerSec), -1, 1);
      w.bank = mix(w.bank, pull, 1 - Math.exp(-tuning.peerBankRatePerSec * dt));
    }
    w.x = x; w.z = z; w.yaw = yaw;
    w.air = (f ? mix(p[3], q[3], f) : p[3]) / 10;
    w.y = height(x, z) + w.air;
    // A bot can become locally piloted on the very next frame. Flag bits
    // aren't elapsed seconds (an 8 s shield or an instant breach on handoff).
    if (!w.dive && (p[4] & 2)) this.submerged = world.time;
    w.dead = p[4] & 1; w.boost = !!(p[4] & 4);
    w.dive = p[4] & 2 ? world.time - this.submerged + STEP : 0;
    w.shield = p[4] & 8 ? .72 : 0;
    const depth = w.dive ? tuning.diveDepthM : 0;
    w.depth = reset ? depth : mix(w.depth, depth, 1 - Math.exp(-tuning.peerDepthRatePerSec * dt));
    w.length = p[5]; w.score = p[6]; w.life = p[7]; w.by = p[8]; w.killerLife = p[9]; w.rises = p[10];
    w.age = 1;
    if (died) confirm(world, w);
    if (rose) { w.cooldown = RECHARGE; breach(world, w); }
    if (!w.dead) trace(w, world.time);
    this.last = p;
  }
}

// The lowest online seat pilots the spare worms. Alternate banks of three
// at 5 Hz alongside 10 Hz human poses, without a second socket or host gate.
export class Field {
  constructor(client, status) {
    this.client = client; this.status = status;
    this.streams = new Map(); this.epoch = this.errors = this.group = 0;
    client.onStatus(s => { if (['retrying', 'offline', 'closed'].includes(s)) this.clear(); });
    window.addEventListener('offline', () => this.clear());
    window.addEventListener('online', () => this.join());
  }
  clear() {
    this.online = this.pilot = 0;
    this.streams.clear();
    const world = this.world;
    if (world) {
      world.me.seat = 0;
      world.riders = [world.me, ...world.bots];
      for (const bot of world.bots) bot.remote = false;
    }
    this.status(0);
  }
  receive({ members }, now = performance.now()) {
    const world = this.world;
    const live = members.filter(m => m.online).sort((a, b) => a.seatId - b.seatId);
    const self = live.find(m => m.playerId === this.client.playerId);
    if (!self) return this.clear();
    this.online = live.length;
    const leader = live[0], next = [world.me], keep = new Set();
    // Stagger simultaneous starts before either the camera or the wire
    // has committed to a long trail. Never reposition on a later resume.
    if (!world.admitted && world.time < .36 && leader !== self) {
      const lane = live.indexOf(self);
      const x = (lane % 2 ? 1 : -1) * Math.ceil(lane / 2) * 24;
      place(world.me, x, world.me.z - Math.abs(x) * .28, world.me.yaw - Math.atan2(x, 150));
    }
    world.admitted = true;
    world.me.seat = self.seatId;
    if (this.pilot !== leader.seatId) {
      this.pilot = leader.seatId;
      for (const w of world.bots) this.streams.delete(w.seat);
    }
    const push = (id, pose, seq, name, bot) => {
      keep.add(id);
      if (!pose) { this.streams.delete(id); return; }
      let stream = this.streams.get(id);
      if (!stream) {
        const w = bot || rider(name);
        w.seat = id;
        this.streams.set(id, stream = new Stream(w));
      }
      if (stream.seq !== seq) {
        stream.seq = seq;
        stream.push(pose, now);
        if (!stream.last) stream.sample(world, now);
      }
      next.push(stream.w);
    };
    for (const m of live) if (m !== self) push(m.seatId, m.state?.p, m.seq, m.name);
    for (let i = 0; i < 8 - live.length; i++) {
      const w = world.bots[i];
      if (leader === self) { w.remote = false; next.push(w); }
      else if (leader.state?.g === Math.floor(i / 3)) push(w.seat, leader.state.b[i % 3], leader.seq, w.name, w);
      else if (this.streams.has(w.seat)) { keep.add(w.seat); next.push(w); }
    }
    for (const id of this.streams.keys()) if (!keep.has(id)) this.streams.delete(id);
    world.riders = next;
    this.status(live.length);
  }
  play(world) { this.world = world; this.join(); }
  sample(now) {
    if (!this.online) return;
    for (const stream of this.streams.values()) stream.sample(this.world, now);
  }
  send() {
    if (!this.room || !this.online) return;
    const leader = this.online > 1 && this.world.me.seat === this.pilot;
    if (this.room.send(packet(this.world, leader, this.group))) this.group ^= 1;
  }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    this.clear(); this.world = null;
    this.room?.leave(); this.room = null;
  }
  async join() {
    if (!this.world || this.stopped || this.joining || this.room || document.hidden) return;
    this.joining = true; clearTimeout(this.timer);
    const epoch = this.epoch;
    let closed = false;
    const valid = () => !closed && this.epoch === epoch;
    const retry = (reason, after = 0) => {
      if (!valid()) return;
      closed = true; this.clear(); this.room = null;
      if (['policy', 'player_changed', 'replaced', 'closed', 'unauthorized', 'forbidden'].includes(reason)) {
        this.stopped = true; return;
      }
      const delay = Math.min(15000, 750 * 2 ** this.errors++ + Math.random() * 350);
      this.timer = setTimeout(() => this.join(), Math.max(after, delay));
    };
    try {
      const room = await this.client.joinLive('erg-v2', {
        onView: view => { if (valid()) this.receive(view); }, onClose: reason => retry(reason),
      });
      if (valid()) { this.room = room; this.errors = 0; }
      else if (!closed) room.leave();
    } catch (e) { retry(e.code, e.retryAfterMs); }
    finally {
      this.joining = false;
      if (this.epoch !== epoch) this.join();
    }
  }
}
