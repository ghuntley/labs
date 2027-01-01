// Live races over /sdk/labs.js. Local play never waits for the network.
import { CUP, MAX_S, validPose } from './cup.js';
import { POSES, poseOf, placeAt } from './sim.js';
import { attach, detach, syncCrowns, syncBoss, setBotCount } from './race.js';
import { SKINS } from './content.js';
import { clamp } from './rng.js';
import { T } from './tuning.js';

export const MODE = 'cup-v1';
export const BOARD = 'glory-v1';
const ci = (v, a, b) => clamp(Math.round(Number.isFinite(v) ? v : 0), a, b);

export function encode(race, round = 0, gold = 0) {
  const r = race.me;
  return {
    r: round, d: ci(r.s * 10, 0, MAX_S * 10), x: ci(r.x * 100, -1500, 1500), y: ci(r.y * 100, -3000, 8000), v: ci(r.v * 10, 0, 800),
    a: Math.max(0, POSES.indexOf(race.t < 0 ? 'ready' : poseOf(r))), n: ci(r.stats.sends, 0, 5000), p: ci(r.score, 0, CUP.maxScore),
    k: ci(r.skin, 0, 15), g: ci(gold, 0, CUP.crowns.length), b: ci(r.stats.boss, 0, 500), f: r.finished ? 1 : 0,
    o: race.seed >>> 0, e: ci(race.t * 1000, -CUP.countdownMs - 1000, CUP.raceMs + 60000),
  };
}

// Friendly, stable callsigns for anonymous guests.
const A = ['Fearless', 'Turbo', 'Daring', 'Sunny', 'Rapid', 'Plucky', 'Mighty', 'Breezy', 'Jolly', 'Lucky', 'Zippy', 'Bold', 'Rowdy', 'Peppy', 'Dashing', 'Cosmic'];
const B = ['Nugget', 'Comet', 'Waffle', 'Rocket', 'Biscuit', 'Pickle', 'Mango', 'Tornado', 'Pancake', 'Badger', 'Noodle', 'Falcon', 'Dumpling', 'Meteor', 'Sprout', 'Yeti'];
export function callsign(name = '') {
  const m = /^Guest-([0-9A-F]{4})/i.exec(name);
  if (!m) return String(name).slice(0, 16);
  const n = parseInt(m[1], 16);
  return `${A[n & 15]} ${B[(n >> 4) & 15]}`;
}

export class Peer {
  constructor(m) {
    Object.assign(this, { id: `p${m.seatId}`, seat: m.seatId, name: callsign(m.name), remote: true, ready: false, seq: -1, s: 0, x: 0, y: 0, v: 0, vx: 0, pose: 'ready', score: 0, skin: 0, sends: 0, finished: false, buf: [], sentAt: -9 });
  }
  push(m, now, raceT) {
    if (!m.state || m.seq <= this.seq) return;
    this.seq = m.seq;
    const q = m.state, smp = { t: now, s: q.d / 10, x: q.x / 100, y: q.y / 100, v: q.v / 10, pose: POSES[q.a] ?? 'run' };
    this.skin = q.k % SKINS.length; this.score = Math.max(this.score, q.p); this.finished = !!q.f;
    if (this.ready && q.n > this.sends) { this.sentAt = raceT; this.justSent = true; }
    this.sends = q.n;
    if (!this.ready || Math.abs(smp.s - this.s) > 60) { Object.assign(this, { s: smp.s, x: smp.x, y: smp.y, v: smp.v, pose: smp.pose, ready: true }); this.buf = [smp]; return; }
    this.buf.push(smp); if (this.buf.length > 8) this.buf.shift();
  }
  // Draw about 120 ms in the past, between two samples; extrapolate briefly.
  update(now, dt) {
    const b = this.buf; if (!b.length) return;
    const t = now - 0.13;
    let i = b.length - 1; while (i > 0 && b[i].t > t) i--;
    const p = b[i], q = b[i + 1];
    const px = this.x;
    if (q && t >= p.t) {
      const u = clamp((t - p.t) / Math.max(0.001, q.t - p.t), 0, 1);
      this.s = p.s + (q.s - p.s) * u; this.x = p.x + (q.x - p.x) * u; this.y = p.y + (q.y - p.y) * u; this.v = q.v; this.pose = u < 0.5 ? p.pose : q.pose;
    } else if (!q) {
      const ahead = clamp(t - p.t, 0, 0.25), moving = !['stall', 'ready', 'done'].includes(p.pose);
      const target = p.s + (moving ? p.v * ahead : 0);
      this.s += (target - this.s) * (1 - Math.exp(-18 * dt)); if (Math.abs(target - this.s) > 30) this.s = target;
      this.x += (p.x - this.x) * (1 - Math.exp(-12 * dt)); this.y += (p.y - this.y) * (1 - Math.exp(-12 * dt));
      this.v = t - p.t > 1.5 ? 0 : p.v; this.pose = p.pose;
    }
    if (dt > 0) this.vx += ((this.x - px) / dt - this.vx) * (1 - Math.exp(-10 * dt));
  }
}

const FATAL = ['policy', 'player_changed', 'replaced', 'unauthorized', 'forbidden', 'closed', 'not_found'];

/**
 * hooks: race() current race; adopt({seed, t, s, late}) -> new race; status(text, n);
 *        toast(msg); emote(peer, k); closed(race)
 */
export class Live {
  constructor(client, hooks) {
    Object.assign(this, { client, hooks, peers: new Map(), epoch: 0, errors: 0, active: false, online: false, round: 0, shared: null, gold: 0, goldAt: 0, n: 0, sendT: 0, queued: false, state: 'off', local: 0 });
    client.onStatus(s => {
      this.transport = s;
      if ((s === 'offline' || s === 'retrying' || s === 'closed') && this.online) this.drop();
      this.report();
    });
  }
  get humans() { return this.online ? this.count : 0; }
  report() {
    const st = !this.active ? 'off' : this.stopped ? 'offline' : this.online ? (this.round ? 'live' : 'waiting') : this.transport === 'offline' || this.transport === 'retrying' || this.errors ? 'offline' : 'joining';
    this.state = st; this.hooks.status?.(st, this.online ? this.count : 0);
  }
  clock() { return this.client.now(); }
  elapsed(w = this.shared) { return (this.clock() - w.startAt) / 1000; }

  play() { this.active = true; this.errors = 0; this.queued = false; this.round = 0; this.last = null; this.join(); this.report(); }
  leave() {
    this.active = false; this.queued = false; this.epoch++; clearTimeout(this.timer);
    const room = this.room; this.room = null;
    this.drop(); room?.leave({ flush: true }); this.report();
  }
  drop() {
    const race = this.bound;
    this.online = false; this.count = 0; this.peers.clear(); this.shared = null; this.round = 0; this.bound = null; this.last = null;
    if (race) this.release(race, false);
  }
  release(race, over) {
    const done = over || race.over || race.me.finished;
    if (done) { race.finalPeers = race.peers; race.over = true; race.referee = null; race.pendingGold.clear(); }
    else detach(race);
  }
  async join() {
    if (!this.active || this.room || this.joining || this.stopped) return;
    this.joining = true;
    const epoch = this.epoch; let closed = false;
    const current = () => epoch === this.epoch && !closed;
    const fail = (reason, after = 0) => {
      if (!current()) return;
      closed = true; this.room = null; this.drop();
      if (FATAL.includes(reason)) { this.stopped = true; this.report(); return; }
      const wait = Math.max(after, Math.min(15000, 800 * 2 ** this.errors++) + Math.random() * 400);
      clearTimeout(this.timer); this.timer = setTimeout(() => this.join(), wait); this.report();
    };
    try {
      let handle = null; const early = [];
      handle = await this.client.joinLive(MODE, {
        onView: v => { if (!current()) return; if (handle) this.receive(v); else early.push(v); },
        onClose: reason => { if (reason !== 'left') fail(reason); },
        onEvent: (e, seat) => { if (current()) { const p = this.peers.get(seat); if (p?.ready) this.hooks.emote?.(p, e.k); } },
      });
      if (current()) { this.room = handle; this.errors = 0; this.n = 0; this.seat = handle.seatId; this.receive(early[early.length - 1] ?? handle.view); }
      else if (!closed) handle.leave();
    } catch (err) { fail(err?.code, err?.retryAfterMs); }
    finally { this.joining = false; if (epoch !== this.epoch && this.active) this.join(); }
  }

  propose() {
    const race = this.hooks.race();
    if (!race || !this.room) return;
    this.proposedAt = performance.now();
    const st = this.queued || race.me.finished || race.over ? { ...encode(race, 0), e: CUP.raceMs, f: 0, d: 0, p: 0, n: 0, b: 0 } : encode(race, 0);
    this.room.send(st);
  }

  receive(view) {
    const here = view.members.filter(m => m.online), w = view.shared;
    if (!w || !here.some(m => m.seatId === this.seat)) { this.drop(); this.report(); return; }
    const first = !this.online;
    this.online = true; this.count = here.length; this.shared = w;
    let race = this.hooks.race();
    const row = w.rows.find(r => r.id === this.seat);

    if (this.round && this.round !== w.round) { // our round is gone
      const old = this.bound; this.round = 0; this.bound = null; this.peers.clear();
      this.release(old, true); this.hooks.closed?.(old);
    }
    if (!this.round) {
      const wants = this.queued || (race && !race.over && !race.me.finished);
      if (!wants) { if (first) this.leave(); else this.report(); return; }
      const key = `${view.roomId}:${w.round}`;
      if (row && !row.f && !w.closed) {
        // One seat gets one go at a round.
        if (this.played === key && !(race && !this.queued && race.liveRound === key)) { if (!this.queued) { this.leave(); return; } }
        else this.bind(w, row);
      }
      else if (this.queued && w.round && !w.closed && !row && w.rolled && this.elapsed(w) < 5) this.bind(w, null);
      else if (first) this.propose();
      if (!this.round) { this.report(); return; }
    }
    race = this.bound;
    const now = this.local;
    const rows = new Map(w.rows.map(r => [r.id, r]));
    for (const [id, p] of this.peers) if (!here.some(m => m.seatId === id) || !rows.has(id)) { if (!(p.finished && rows.has(id))) this.peers.delete(id); }
    for (const m of here) {
      if (m.seatId === this.seat || !rows.has(m.seatId)) continue;
      let p = this.peers.get(m.seatId);
      if (!p) { p = new Peer(m); this.peers.set(m.seatId, p); this.announce(p); }
      if (m.state && m.state.r === w.round) p.push(m, now, race.t);
      const rw = rows.get(m.seatId); p.score = Math.max(rw.p, p.ready ? Math.min(p.score, rw.p + 3000) : 0); if (rw.f) { p.finished = true; p.place = rw.f; }
      if (!p.ready) { p.s = rw.d / 10; p.skin = rw.k % SKINS.length; }
    }
    race.peers = [...this.peers.values()];
    setBotCount(race, race.peers.length ? Math.max(0, 4 - race.peers.length) : T.bots);
    syncCrowns(race, w.crowns, this.seat);
    if (this.gold && w.crowns[this.gold - 1]) this.gold = 0;
    syncBoss(race, w.boss);
    race.endAt = (w.endAt - w.startAt) / 1000;
    if (w.closed && !race.over) { race.over = true; this.hooks.closed?.(race); }
    this.report();
  }
  announce(p) { if (this.time0 && performance.now() - this.time0 > 1500) this.hooks.toast?.(`${p.name} joined the race`); }

  bind(w, row) {
    let race = this.hooks.race();
    const t = this.elapsed(w);
    const mine = race && !this.queued && !race.over && race.seed === w.seed && (Math.abs(race.t - t) < 4 || race.liveRound === `${this.room.view.roomId}:${w.round}`);
    const others = w.rows.filter(r => r.id !== this.seat && !r.f).map(r => r.d / 10).sort((a, b) => a - b);
    if (mine && t - race.t > 4 && others.length && others[0] - race.me.s > 150 && !race.me.finished) {
      // Back from a long pause: rejoin at the tail of the pack.
      placeAt(race.me, others[0] - 25); race.late = true; this.hooks.toast?.('Caught back up with the pack');
    }
    if (!mine) {
      const late = !!row?.late || t > 8;
      const s = t > 1.5 ? Math.max(0, (others.length ? others[Math.floor(others.length / 2)] : t * 22) - 6) : 0;
      race = this.hooks.adopt({ seed: w.seed, t, s, late });
      if (!race) return;
    }
    race.liveRound = this.played = `${this.room.view.roomId}:${w.round}`;
    this.queued = false; this.round = w.round; this.bound = race; this.gold = 0; this.last = null; this.peers.clear(); this.time0 = performance.now();
    race.t = t;
    attach(race, { claim: i => { this.gold = i + 1; this.goldAt = 0; this.sendT = 0; } });
  }

  // Called every frame while a race or the results screen is up.
  update(dt) {
    this.local += dt;
    if (!this.online || !this.room) return;
    const race = this.bound;
    if (!race) {
      const cur = this.hooks.race();
      if ((this.queued || (cur && !cur.over && !cur.me.finished)) && performance.now() - (this.proposedAt ?? -1e9) > 1500) {
        // A race that has gone on alone for a while stays solo.
        if (!this.queued && cur.t > 45 && this.shared?.round) { this.hooks.toast?.('That live race is wrapping up. Flying solo!'); this.leave(); return; }
        this.propose();
      }
      return;
    }
    const now = this.local;
    for (const p of race.peers) { p.update(now, dt); if (p.justSent) { p.justSent = false; this.hooks.peerSend?.(p); } }
    // Follow the hub's clock.
    const drift = this.elapsed() - race.t;
    if (Math.abs(drift) > 0.25 && !race.over) race.t += Math.abs(drift) > 2 ? drift : drift * 0.1;
    this.sendT -= dt;
    if (this.sendT > 0) return;
    this.sendT = 0.1;
    if (this.gold && (this.goldAt += 0.1) > 2) { race.pendingGold.delete(this.gold - 1); this.gold = 0; }
    const st = encode(race, this.round, this.gold);
    if (this.last) { for (const k of ['n', 'p', 'b', 'f']) st[k] = Math.max(st[k], this.last[k]); if (this.last.f) return; }
    if (validPose(st, this.last) && this.room.send(st)) this.last = st;
  }
  emote(k) {
    if (!this.online || !this.room || !this.round) return false;
    const now = performance.now(); if (now - (this.emoteAt ?? -1e9) < 700) return false;
    this.emoteAt = now; return this.room.emit({ n: ++this.n, k });
  }
  // From the results screen: line up for the next live race.
  again() {
    this.queued = true;
    if (this.bound) { this.release(this.bound, true); this.bound = null; this.round = 0; this.peers.clear(); }
    if (!this.online) { this.active = true; this.join(); this.report(); return; }
    this.receive(this.room.view);
    if (!this.round) this.propose();
    this.report();
  }
}
