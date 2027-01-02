// Live sessions: a refereed duel and co-op waves. Works on a bare Core, so
// the same code runs headless in tests. The host calls step() before each
// simulation step, event() for every core event and pump() once a frame.
import { CTRL, ST, KIND } from '../engine/js/consts.js';
import { rng, clamp, damp } from '../engine/js/noise.js';
import { NET, F, POSE, FOE, HIT, CUE, CUES, foeRef, seatRef, packForce, unpackForce, unpackAll, FOES_PER_EVENT, CUES_PER_EVENT, coop, LocalHub, isBossWave } from './referee.js';

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const dirOf = (yaw, pitch = 0) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
export const PVP_DAMAGE = 0.55;
// In these states the move that matters is the one that struck the fighter.
const REACTING = new Set([ST.hitstun, ST.stun, ST.launch, ST.down, ST.victim]);

/** Who may be picked online, in a fixed order both ends agree on. */
export const rosterOf = c => c.fighters.filter(f => f.playable).slice(0, 64).map(f => f.index);

/** Foes for one co-op wave, the same on every screen. */
export function waveRoster(c, live, seed, wave, n) {
  const r = rng((seed ^ Math.imul(wave + 1, 0x9e3779b1)) >>> 0);
  const ids = l => (l ?? []).map(id => c.names.fighter.indexOf(id)).filter(i => i >= 0);
  let mobs = ids(live.mobs), bosses = ids(live.bosses);
  if (!mobs.length) mobs = c.fighters.filter(f => !f.playable && !f.boss && f.moves.ai?.length).map(f => f.index);
  if (!mobs.length) mobs = c.fighters.map(f => f.index);
  const out = [];
  for (let i = 0; i < n; i++) out.push(i === 0 && isBossWave(wave) && bosses.length ? bosses[Math.floor(wave / 4) % bosses.length] : r.pick(mobs));
  return out;
}
export const waveHp = (wave, players) => (1 + Math.min(wave, 20) * 0.08) * (1 + (Math.max(1, players) - 1) * 0.25);

/** A fighter mirrored from network samples. */
class Mirror {
  constructor(i) { this.i = i; this.s = null; this.p = [0, 0, 0]; this.v = [0, 0, 0]; this.yaw = 0; this.age = 0; this.at = 0; this.beam = -1; }
  sample(s, now) {
    const q = [s.x, s.y, s.z];
    if (!this.s) { this.p = [...q]; this.yaw = s.yaw; }
    else {
      const dt = clamp((now - this.at) / 1000, 0.05, 0.5), d = [q[0] - this.s.x, q[1] - this.s.y, q[2] - this.s.z], L = Math.hypot(...d);
      if (L > 40) { this.p = [...q]; this.v = [0, 0, 0]; }
      else this.v = this.v.map((v, k) => v * 0.3 + (d[k] / dt) * 0.7);
    }
    this.s = s; this.at = now; this.age = 0;
  }
  apply(core, dt, to, hp, extra = {}) {
    const s = this.s; if (!s) return;
    this.age += dt;
    const lead = Math.min(this.age, 0.12), k = damp(16, dt);
    if (this.age > 0.6) this.v = [0, 0, 0];
    const goal = [s.x + this.v[0] * lead, s.y + this.v[1] * lead, s.z + this.v[2] * lead];
    for (let a = 0; a < 3; a++) this.p[a] += (goal[a] - this.p[a]) * k;
    this.yaw = wrap(this.yaw + wrap(s.yaw - this.yaw) * damp(18, dt));
    const st = extra.st ?? s.st;
    core.scratch(this.v[0], this.v[1], this.v[2], st, 0, s.sn, s.mv, hp, s.fl & 31, 0, s.pitch ?? 0, to, s.tk ?? 0, Math.max(0, (s.tele ?? 0) - this.age), s.dur, s.t ?? 0, 0, 0, 0, 0);
    core.cmd('remote', this.i, 0, this.p[0], this.p[1], this.p[2], this.yaw);
  }
}

export class Session {
  /**
   * kind: 'duel' | 'coop'. link: { send(state), emit(event) } once online.
   * on(type, data) reports round changes for the interface.
   */
  constructor({ core, content, arena, kind, me, hero, seed = 1, on = () => {}, now = 0 }) {
    Object.assign(this, { core, content, arena, kind, me, hero, on });
    this.live = content.pack.live ?? {};
    this.roster = rosterOf(content);
    this.peers = new Map(); this.foes = []; this.seat = 0; this.w = null; this.link = null;
    this.hits = []; this.cues = []; this.batch = 0; this.evn = 0; this.sendT = 0; this.evT = 0; this.foeT = 0; this.foeCursor = 0;
    this.round = -1; this.phase = ''; this.seen = 0; this.now = now; this.offset = 0; this.bot = -1; this.botT = 0; this.seed = seed; this.r = rng(seed);
    this.names = new Map(); this.downT = 0; this.stats = { wins: 0, kos: 0, waves: 0, rounds: 0 }; this.humans = 1;
    core.cmd('team', me, 0);
    if (kind === 'coop') this.goLocal(); else { core.cmd('scale', me, 0, PVP_DAMAGE, 1); this.spawnBot(); }
  }
  get online() { return !!this.link; }
  get self() { return this.core.fighters[this.me]; }
  get left() { return this.w?.until ? Math.max(0, (this.w.until - (this.now + this.offset)) / 1000) : 0; }
  get leading() { return this.kind === 'coop' && this.w?.lead === this.seat; }

  ground(x, z) { return Math.max(this.core.height(x, z), this.arena.floor); }
  spot(a, r, alt = 0) { const x = Math.sin(a) * r, z = Math.cos(a) * r; return [x, this.ground(x, z) + alt, z]; }

  // ---------- connection ----------
  goLocal() {
    this.clearPeers(); this.clearFoes();
    this.link = null; this.round = -1; this.phase = ''; this.hits = []; this.cues = []; this.offset = 0; this.humans = 1; this.w = null;
    this.core.cmd('team', this.me, 0);
    if (this.kind === 'coop') {
      this.hub = new LocalHub(coop, this.seed, this.now); this.seat = 1;
      this.hub.send(this.packet(), this.now); this.receive(this.hub.w);
    } else { this.hub = null; this.seat = 0; this.revive(this.spot(0, 12)); this.spawnBot(); }
  }
  attach(link, seat) {
    this.clearFoes(); this.removeBot();
    this.hub = null; this.link = link; this.seat = seat; this.pending = null; this.round = -1; this.phase = ''; this.hits = []; this.cues = []; this.batch = 0; this.evn = 0; this.seen = -1; this.w = null;
    if (this.kind === 'duel') this.core.cmd('team', this.me, 1 + (seat % 200));
    link.send(this.packet());
  }
  detach() { if (this.link) this.goLocal(); }

  /** A snapshot from the hub. members: [{seatId, name, online, state}] */
  view(v) {
    if (!this.link || !v.shared) return;
    if (v.serverMs) this.offset = v.serverMs - this.now;
    const live = new Set();
    for (const m of v.members) {
      this.names.set(m.seatId, m.name);
      if (m.seatId === this.seat || !m.online || !m.state) continue;
      live.add(m.seatId);
      let p = this.peers.get(m.seatId);
      const s = POSE.unpack(m.state.p);
      if (!p) {
        const def = this.roster[s.who] ?? this.roster[0];
        const i = this.core.spawn(def, this.kind === 'duel' ? 1 + (m.seatId % 200) : 0, CTRL.remote, s.x, s.y, s.z, s.yaw);
        if (i < 0) continue;
        p = new Mirror(i); p.seat = m.seatId; p.def = def; this.peers.set(m.seatId, p);
        this.on('join', { seat: m.seatId, name: m.name });
      }
      if (p.seq !== m.seq) { p.seq = m.seq; p.sample(s, this.now); p.round = m.state.r; }
    }
    for (const [id, p] of this.peers) if (!live.has(id)) { this.core.cmd('remove', p.i); this.peers.delete(id); this.on('leave', { seat: id, name: this.names.get(id) }); }
    this.humans = 1 + this.peers.size;
    this.receive(v.shared);
  }

  clearPeers() { for (const p of this.peers.values()) this.core.cmd('remove', p.i); this.peers.clear(); }
  clearFoes() { for (const f of this.foes) if (f && f.i >= 0) this.core.cmd('remove', f.i); this.foes = []; this.core.cmd('clearShots'); }

  // ---------- references ----------
  refOf(i) {
    if (i < 0) return 0;
    if (i === this.me) return seatRef(this.seat);
    for (const p of this.peers.values()) if (p.i === i) return seatRef(p.seat);
    const k = this.foes.findIndex(f => f && f.i === i); return k >= 0 ? foeRef(k) : 0;
  }
  idxOf(ref) {
    if (!ref) return -1;
    if (ref < 64) return this.foes[ref - 1]?.i ?? -1;
    if (ref === seatRef(this.seat)) return this.me;
    for (const p of this.peers.values()) if (seatRef(p.seat) === ref) return p.i;
    return -1;
  }
  peerAt(i) { for (const p of this.peers.values()) if (p.i === i) return p; return null; }

  // ---------- sparring partner while alone in a duel room ----------
  spawnBot() {
    if (this.bot >= 0 || this.kind !== 'duel') return;
    const others = this.roster.filter(d => d !== this.hero), def = (others.length ? others : this.roster)[Math.floor(this.r() * Math.max(1, others.length))];
    const f = this.self, a = this.r() * 6.28, x = clamp(f.x + Math.sin(a) * 18, -60, 60), z = clamp(f.z + Math.cos(a) * 18, -60, 60);
    this.bot = this.core.spawn(def, 250, CTRL.duelist, x, this.ground(x, z) + 1, z, a + Math.PI);
    if (this.bot >= 0) { this.core.cmd('scale', this.bot, 0, 1.2, 0.6); this.core.cmd('aiDelay', this.bot, 0, 1.5); }
    this.botT = 0;
  }
  removeBot() { if (this.bot >= 0) { this.core.cmd('remove', this.bot); this.bot = -1; this.core.cmd('clearShots'); } }

  revive(p, yaw = 0) {
    const c = this.core;
    c.cmd('home', this.me, 0, p[0], p[1] + 1, p[2]);
    c.cmd('respawn', this.me, 0, 0, 1);
    c.cmd('place', this.me, 0, p[0], p[1], p[2], yaw);
    c.cmd('vitals', this.me, 0, this.self.max_hp, this.self.max_ki * 0.6, -1);
    c.cmd('clearInput', this.me);
    c.cmd('invuln', this.me, 0, 0.5);
  }

  // ---------- referee state ----------
  receive(w) {
    this.w = w;
    if (this.kind === 'duel') this.duelState(w); else this.coopState(w);
  }

  duelState(w) {
    const paired = w.phase !== 'wait' && w.pair.includes(this.seat);
    if (!paired) {
      if (this.phase !== 'wait') {
        const was = this.phase; this.phase = 'wait'; this.round = w.round; this.hits = [];
        this.core.cmd('protect', this.me, 0, 0, 0);
        if (was || this.self.state === ST.dead || this.self.state === ST.held) this.revive(this.spot(0, 12), Math.PI);
        this.spawnBot(); this.on('wait', {});
      }
      return;
    }
    this.removeBot();
    if (w.round !== this.round) {
      this.round = w.round; this.hits = []; this.seen = w.n; this.core.cmd('clearShots');
      const side = w.pair.indexOf(this.seat), a = side ? Math.PI : 0;
      this.revive(this.spot(a, 14), a + Math.PI);
      this.core.cmd('protect', this.me, 0, 0.001, 0);
      this.core.cmd('hold', this.me, 0, 0);
      for (const p of this.peers.values()) p.s = null;
    }
    const mine = w.seats[this.seat], foeSeat = w.pair.find(s => s !== this.seat), foe = this.peers.get(foeSeat);
    const max = this.self.max_hp;
    for (const [n, to, amt, mv, force, dir] of w.log) {
      if (n <= this.seen) continue; this.seen = n;
      if (to !== this.seat) continue;
      const d = dirOf(dir / 100);
      this.core.scratch(mv, unpackForce(force).force, 2);
      this.core.cmd('damage', foe?.i ?? -1, this.me, d[0], 0, d[2], amt / NET.hp * max);
    }
    this.core.publish();
    if (mine && mine.hp > 0 && this.self.state !== ST.dead) this.core.cmd('vitals', this.me, 0, Math.max(0.01, mine.hp / NET.hp * max), -1, -1);
    if (w.phase !== this.phase) {
      this.phase = w.phase;
      if (w.phase === 'ready') this.on('ready', { round: 1 + w.pair.reduce((s, id) => s + (w.seats[id]?.wins ?? 0), 0) });
      if (w.phase === 'fight') { this.core.cmd('release', this.me); this.on('fight', {}); }
      if (w.phase === 'over' || w.phase === 'done') {
        this.core.cmd('protect', this.me, 0, 0, 0);
        if (mine && mine.hp <= 0) { const o = foe ? this.core.fighters[foe.i] : this.self; this.core.cmd('ko', this.me, foe?.i ?? -1, this.self.x - o.x, 0.3, this.self.z - o.z, 25); }
        const won = w.winner === this.seat;
        if (won) this.stats.rounds++;
        if (w.phase === 'done' && won) this.stats.wins++;
        this.on(w.phase, { won, draw: !w.winner });
      }
    }
  }

  coopState(w) {
    if (w.phase === 'wait') return;
    if (w.round !== this.round) {
      const first = this.round < 0;
      this.round = w.round; this.hits = []; this.cues = []; this.clearFoes(); this.phase = '';
      const players = Math.max(1, Object.keys(w.seats).length);
      this.waveDefs = waveRoster(this.content, this.live, w.seed, w.wave, w.foes.length);
      this.waveMult = waveHp(w.wave, players);
      const f = this.self;
      if (f.state === ST.dead || f.hp <= 0) { const a = (this.seat % 8) * 0.8; this.revive(this.spot(a, 6)); }
      else if (!first) this.core.cmd('vitals', this.me, 0, Math.min(f.max_hp, f.hp + f.max_hp * 0.35), -1, -1);
      this.lead = w.lead;
      if (w.phase === 'fight') {
        const r = rng(w.seed + w.round), cx = clamp(f.x, -50, 50), cz = clamp(f.z, -50, 50);
        this.waveDefs.forEach((def, k) => {
          const a = k * 2.4 + r() * 0.6, d = 8 + r() * 6, x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d;
          this.foes[k] = { i: -1, def, x, z, alt: w.wave % 3 === 2 && r() < 0.8 ? 8 + r() * 6 : 0, dead: false, m: null };
          if (w.foes[k] <= 0) this.foes[k].dead = true;
          else if (this.leading) this.spawnFoe(k, CTRL.crowd);
        });
        this.on('wave', { wave: w.wave + 1, boss: isBossWave(w.wave) });
      }
    }
    if (w.lead !== this.lead) {
      this.lead = w.lead;
      this.foes.forEach((f, k) => {
        if (!f || f.dead) return;
        if (this.leading) { if (f.i < 0) this.spawnFoe(k, CTRL.crowd); else { this.core.cmd('handoff', f.i, this.ctrlFor(f.def)); f.m = null; } }
        else if (f.i >= 0) { this.core.cmd('handoff', f.i, CTRL.remote); f.m = new Mirror(f.i); }
      });
    }
    w.foes.forEach((hp, k) => {
      const f = this.foes[k]; if (!f || f.dead || f.i < 0) return;
      const o = this.core.fighters[f.i];
      if (hp <= 0) {
        f.dead = true; f.m = null; this.stats.kos++;
        const by = f.by ?? this.me, s = this.core.fighters[by] ?? this.self;
        if (o.ctrl === CTRL.remote) this.core.cmd('handoff', f.i, CTRL.dummy);
        this.core.cmd('ko', f.i, by, o.x - s.x, 0.4, o.z - s.z, 22);
        this.core.cmd('external', f.i, 1);
      } else if (!f.m) this.core.cmd('vitals', f.i, 0, Math.max(0.01, hp / NET.hp * o.max_hp), -1, -1);
    });
    if (w.phase !== this.phase) {
      const was = this.phase; this.phase = w.phase;
      if (w.phase === 'break' && was === 'fight') { this.stats.waves++; this.on('cleared', { wave: w.wave + 1 }); }
      if (w.phase === 'wipe') this.on('wipe', { wave: w.wave + 1 });
    }
  }
  ctrlFor(def) { return this.content.defs[def].boss > 1 ? CTRL.duelist : CTRL.crowd; }
  spawnFoe(k, ctrl, at) {
    const f = this.foes[k], c = this.ctrlFor(f.def);
    const p = at ?? [f.x, this.ground(f.x, f.z) + (f.alt ? f.alt + 1 : 0), f.z];
    f.i = this.core.spawn(f.def, 1, ctrl === CTRL.remote ? CTRL.remote : c, p[0], p[1], p[2], Math.atan2(-f.x, -f.z));
    if (f.i < 0) return;
    const hp = this.content.fighters[f.def].stats.hp * this.waveMult * (this.content.defs[f.def].boss ? 1.3 : 1);
    this.core.cmd('maxHp', f.i, 0, hp, Math.max(0.001, (this.w.foes[k] ?? NET.hp) / NET.hp));
    this.core.cmd('external', f.i, 1);
    if (ctrl === CTRL.remote) f.m = new Mirror(f.i); else this.core.cmd('aiDelay', f.i, 0, 1.2 + k * 0.15);
  }

  // ---------- outgoing ----------
  pose() {
    const f = this.self;
    const fl = (f.flying ? F.fly : 0) | (f.form ? F.form : 0) | (f.boost > 0.5 ? F.boost : 0) | (f.aura > 0.7 ? F.aura : 0) | (f.invuln > 0 ? F.invuln : 0) | (f.state === ST.dead ? F.down : 0);
    return POSE.pack({ who: Math.max(0, this.roster.indexOf(this.hero)), x: f.x, y: f.y, z: f.z, yaw: f.yaw, st: f.state, mv: f.mv, sn: f.serial, fl, to: this.refOf(f.pair === 1 && f.partner >= 0 ? f.partner : f.target), pitch: f.pitch, dur: f.dur, t: f.t, hp: f.hp / Math.max(1, f.max_hp) });
  }
  packet() {
    let h = '';
    if (this.hits.length) { h = this.hits.splice(0, NET.maxHits).map(x => HIT.pack(x)).join(''); this.batch++; }
    return { r: Math.max(0, this.round), b: this.batch, p: this.pose(), h };
  }
  hit(to, amt, e) {
    amt = Math.max(1, Math.round(amt));
    const last = this.hits[this.hits.length - 1];
    if (last && last.to === to && last.mv === e.mv && e.w === 0 && this.hits.length > 3) { last.amt = Math.min(4000, last.amt + amt); return; }
    if (this.hits.length >= 40) { const o = this.hits.find(x => x.to === to); if (o) o.amt = Math.min(4000, o.amt + amt); return; }
    this.hits.push({ to, amt: Math.min(amt, this.kind === 'duel' ? NET.duelMaxHit : NET.hp), mv: e.mv, force: packForce(e.w), dir: Math.atan2(e.dx, e.dz) });
  }
  cue(k, from, to, e, amt = 0) {
    if (!this.link || !this.peers.size || this.cues.length > 48) return;
    const L = Math.hypot(e.dx, e.dy, e.dz) || 1;
    this.cues.push({ k: CUES[k], from, to, mv: e.mv, amt, force: packForce(Math.min(e.w, 7)), dir: Math.atan2(e.dx, e.dz), pitch: Math.asin(clamp(e.dy / L, -1, 1)) });
  }

  event(e) {
    const F_ = this.core.fighters;
    switch (e.type) {
      case 'remoteHit': {
        const o = F_[e.b]; if (!o) return;
        if (this.kind === 'duel') {
          const p = this.peerAt(e.b); if (!p || e.a !== this.me || this.phase !== 'fight') return;
          if (e.w === 9) this.cue('parry', seatRef(this.seat), seatRef(p.seat), e);
          else this.hit(seatRef(p.seat), e.v / Math.max(1, o.max_hp) * NET.hp, e);
          return;
        }
        const k = this.foes.findIndex(f => f && f.i === e.b);
        if (k >= 0) {
          if (e.a !== this.me) return;
          this.foes[k].by = this.me;
          this.hit(k, e.v / Math.max(1, o.max_hp) * NET.hp, e);
          if (this.foes[k].m) this.cue('react', seatRef(this.seat), foeRef(k), e, e.v / Math.max(1, o.max_hp) * NET.hp);
        } else {
          const p = this.peerAt(e.b), from = this.refOf(e.a);
          if (p && from && from < 64 && e.w !== 9) this.cue('hurt', from, seatRef(p.seat), e, e.v / Math.max(1, o.max_hp) * NET.hp);
        }
        return;
      }
      case 'counter': if (this.kind === 'coop' && e.a === this.me && !this.leading) { const to = this.refOf(e.b); if (to && to < 64) this.cue('counter', seatRef(this.seat), to, e); } return;
      case 'grab':
        // Ask the leader to hold still whoever this follower has taken hold of.
        if (this.kind === 'coop' && e.a === this.me && !this.leading) for (const f of this.foes) {
          const o = f && !f.dead && f.i >= 0 ? F_[f.i] : null;
          if (o && o.pair === 2 && o.partner === this.me) this.cue('counter', seatRef(this.seat), this.refOf(f.i), e, Math.round((e.v + 0.6) * 1000));
        }
        return;
      case 'fire': case 'beamFire': case 'beamEnd': case 'burst': {
        const f = F_[e.a]; if (!f || f.ctrl === CTRL.remote || e.type === 'fire' && e.w) return;
        const from = this.refOf(e.a); if (!from) return;
        this.cue({ fire: 'bolt', beamFire: 'beam', beamEnd: 'beamEnd', burst: 'burst' }[e.type], from, this.refOf(e.b), { ...e, w: 0 });
        return;
      }
      case 'ko': if (this.kind === 'duel' && (e.b === this.bot || (e.b === this.me && this.bot >= 0))) this.botT = 2.5; return;
    }
  }

  // ---------- incoming cues ----------
  remote(ev, seat) {
    if (!this.link || ev.r !== this.round) return;
    if (ev.k === 'f') {
      if (this.kind !== 'coop' || seat !== this.w?.lead || this.leading) return;
      for (const s of unpackAll(FOE, ev.d)) {
        const f = this.foes[s.id]; if (!f || f.dead) continue;
        if (f.i < 0) this.spawnFoe(s.id, CTRL.remote, [s.x, s.y, s.z]);
        if (f.m) { if (s.mv >= this.content.moves.length) s.mv = -1; f.m.sample(s, this.now); }
      }
      return;
    }
    const nm = this.content.moves.length;
    for (const c of unpackAll(CUE, ev.d)) {
      const from = this.idxOf(c.from), to = this.idxOf(c.to), d = dirOf(c.dir, c.pitch), mv = c.mv < nm ? c.mv : -1;
      const fromMe = c.from === seatRef(seat), fromLead = this.kind === 'coop' && seat === this.w?.lead && c.from > 0 && c.from < 64;
      if (!fromMe && !fromLead) continue;
      const { force } = unpackForce(c.force);
      switch (c.k) {
        case CUES.bolt: if (from >= 0 && from !== this.me && mv >= 0) this.core.cmd('bolt', from, mv, d[0], d[1], d[2], to); break;
        case CUES.beam: if (from >= 0 && from !== this.me && mv >= 0 && this.content.moves[mv].kind === KIND.beam) this.core.cmd('remoteBeam', from, mv, d[0], d[1], d[2], to); break;
        case CUES.beamEnd: if (from >= 0 && from !== this.me) this.core.cmd('remoteBeam', from, -1); break;
        case CUES.burst: if (from >= 0 && mv >= 0) { const o = this.core.fighters[from]; this.on('fx', { type: 'burst', a: from, b: -1, x: o.x, y: o.y, z: o.z, dx: 0, dy: 1, dz: 0, v: this.content.moves[mv].radius, w: this.content.moves[mv].fx, mv }); } break;
        case CUES.parry: if (to === this.me) { const o = this.self; this.on('fx', { type: 'counter', a: this.me, b: from, x: o.x, y: o.y, z: o.z, dx: d[0], dy: 0, dz: d[2], v: 1, w: 0, mv }); } break;
        case CUES.hurt:
          if (fromLead && to === this.me && from >= 0 && mv >= 0) {
            this.core.scratch(mv, force, 0);
            this.core.cmd('damage', from, this.me, d[0], d[1], d[2], Math.min(c.amt, 400) / NET.hp * this.self.max_hp);
          }
          break;
        case CUES.react:
          if (this.leading && c.to > 0 && c.to < 64 && to >= 0) {
            const f = this.foes[c.to - 1]; f.by = from >= 0 ? from : this.me;
            this.core.scratch(mv, force, 2);
            this.core.cmd('damage', from, to, d[0], 0, d[2], 0);
          }
          break;
        case CUES.counter: if (this.leading && c.to > 0 && c.to < 64 && to >= 0) this.core.cmd('countered', to, 0, Math.min(c.amt, 4000) / 1000); break;
      }
    }
  }

  // ---------- per step ----------
  step(dt) {
    const w = this.w;
    for (const p of this.peers.values()) {
      if (!p.s) continue;
      if (p.s.mv >= this.content.moves.length) p.s.mv = -1;
      let hp = p.s.hp, st;
      if (this.kind === 'duel') {
        if (p.round !== this.round) continue;
        hp = (w?.seats[p.seat]?.hp ?? NET.hp) / NET.hp;
        if (hp <= 0) st = ST.dead; else if (p.s.st === ST.dead) st = ST.free;
      }
      p.apply(this.core, dt, this.idxOf(p.s.to), hp, { st });
    }
    this.foes.forEach((f, k) => {
      if (!f?.m || f.dead) return;
      // Ease back from wherever a local grapple or knockdown left the body.
      const o = this.core.fighters[f.i];
      if (f.m.s && (o.flags & 4096)) { f.m.p = [o.x, o.y, o.z]; f.m.yaw = o.yaw; f.m.v = [0, 0, 0]; }
      f.m.apply(this.core, dt, this.idxOf(f.m.s?.to), (w.foes[k] ?? 0) / NET.hp);
    });
    // A fallen fighter rejoins after a while if a teammate is still standing.
    if (this.kind === 'coop' && this.phase === 'fight' && this.self.state === ST.dead && this.peers.size) {
      if ((this.downT += dt) > 8) { this.downT = 0; const o = this.core.fighters[[...this.peers.values()][0].i]; this.revive([o.x + 3, this.ground(o.x + 3, o.z), o.z]); }
    } else this.downT = 0;
    if (this.kind === 'duel' && this.botT > 0 && (this.botT -= dt) <= 0) {
      this.removeBot();
      const f = this.self;
      if (f.state === ST.dead) this.revive(this.spot(0, 12), Math.PI); else this.core.cmd('vitals', this.me, 0, f.max_hp, -1, -1);
      this.spawnBot();
    }
  }

  /** The opponent to lock on to in a duel. */
  rival() { if (this.kind !== 'duel') return -1; if (this.bot >= 0) return this.bot; for (const p of this.peers.values()) return p.i; return -1; }

  pump(dt, now) {
    this.now = now;
    if (this.hub) {
      if (this.hits.length || (this.sendT -= dt) <= 0) { this.sendT = 0.1; this.hub.send(this.packet(), now); this.receive(this.hub.w); }
      if (this.hub.tick(now)) this.receive(this.hub.w);
      return;
    }
    if (!this.link) return;
    if ((this.sendT -= dt) <= 0) {
      // Keep a batch until the hub acknowledges it; snapshots may coalesce.
      const ack = this.w?.seats[this.seat]?.ack ?? 0;
      if (this.pending && this.pending.b > ack && this.pending.r === this.round) { this.pending.p = this.pose(); this.link.send(this.pending); }
      else { const pk = this.packet(); this.pending = pk.h ? pk : null; this.link.send(pk); }
      this.sendT = 1 / NET.sendHz;
    }
    // Events share the 20/s budget with state; stay well under it.
    this.evT -= dt; this.foeT -= dt;
    if (this.evT > 0 || !this.peers.size) { if (!this.peers.size) this.cues.length = 0; return; }
    if (this.cues.length) {
      const d = this.cues.splice(0, CUES_PER_EVENT).map(c => CUE.pack(c)).join('');
      this.link.emit({ n: ++this.evn, r: Math.max(0, this.round), k: 'c', d }); this.evT = 0.14;
    } else if (this.leading && this.foeT <= 0) {
      const alive = this.foes.map((f, k) => k).filter(k => this.foes[k] && !this.foes[k].dead && this.foes[k].i >= 0);
      if (!alive.length) return;
      let d = '';
      for (let n = 0; n < Math.min(FOES_PER_EVENT, alive.length); n++) {
        const k = alive[this.foeCursor++ % alive.length], f = this.core.fighters[this.foes[k].i];
        d += FOE.pack({ id: k, x: f.x, y: f.y, z: f.z, yaw: f.yaw, st: f.state, mv: REACTING.has(f.state) && f.hit_mv >= 0 ? f.hit_mv : f.mv, sn: f.serial, fl: (f.flying ? F.fly : 0) | (f.form ? F.form : 0) | (f.boost > 0.5 ? F.boost : 0) | (f.aura > 0.7 ? F.aura : 0),
          to: this.refOf(f.pair === 2 ? f.partner : f.target), tk: f.tele_kind, tele: f.telegraph, dur: f.dur });
      }
      this.link.emit({ n: ++this.evn, r: Math.max(0, this.round), k: 'f', d }); this.evT = 0.14; this.foeT = 0.12;
    }
  }
}

/** The empty arena a live session runs in. */
export function liveEncounter(c, kind) {
  const L = c.pack.live?.[kind] ?? {}, hero = rosterOf(c)[0] ?? 0;
  return { name: L.name ?? (kind === 'duel' ? 'Live duel' : 'Live co-op'), blurb: L.blurb ?? '', mode: kind === 'duel' ? 'pvp' : 'coop', hidden: true, music: L.music ?? (kind === 'duel' ? 'duel' : 'battle'),
    arena: c.arenas[L.arena] ? L.arena : Object.keys(c.arenas)[0], player: c.names.fighter[hero], start: [0, 0, 10], facing: Math.PI,
    rules: kind === 'duel' ? { pvp: 1, noEnd: 1, escapeAfter: 5, mercyTimeSec: 0, reachOpenM: 14, comboTimeoutSec: 2, finisherAt: 14, finisherCost: 14, kiRegenPerSec: 5, ...(L.rules ?? {}) }
      : { noEnd: 1, maxAlive: 14, ...(L.rules ?? {}) },
    stages: [{ until: 'never' }] };
}
