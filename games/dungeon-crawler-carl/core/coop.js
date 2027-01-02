// Fellow crawlers. Live players and AI stand-ins go through the same shared rules in net.js.
import * as N from './net.js';
import * as S from './state.js';
import { clampIn, walkable } from './layout.js';
import { T } from './tuning.js';
import { clamp, dist, angleTo, wrap, rng } from './util.js';

export const AI_NAMES = ['Hekla', 'Lucia Mar', 'Florin', 'Prepotente', 'Miriam Dom', 'Gwen', 'Quan Ch', 'Bautista'];
const ci = (v, a, b) => clamp(Math.round(v) || 0, a, b);
const MAX_SHOWN = 3;

export class Coop {
  constructor(g, o = {}) {
    this.g = g; this.r = rng(o.seed ?? 7); this.ai = o.ai ?? true;
    this.peers = new Map(); this.now = 0; this.mine = { d: 0, y: 0, k: 0 }; this.base = null; this.giftAt = -1e9; this.seen = null;
    this.link = null; this.seat = 1; this.w = null; this.prev = null; this.tickT = 0; this.dt = 0;
    this.rebase(); this.goLocal();
  }
  rebase() { const g = this.g; this.base = { d: g.dealt, y: g.hypeGain || 0, k: g.s.kills }; }
  /** Fold what happened locally into the monotonic counters. */
  sample() {
    const g = this.g, b = this.base, y = g.hypeGain || 0;
    const take = (k, v) => { const d = Math.floor(v - b[k]); if (d > 0) { this.mine[k] += d; b[k] += d; } else if (v < b[k]) b[k] = v; };
    take('d', g.dealt); take('y', y); take('k', g.s.kills);
    const p = g.p, fight = g.mode === 'play' && g.foes().length > 0;
    return { c: g.ch.n, m: ci(g.setN, 0, 99), l: ci(g.s.lvl, 1, 99), p: [ci(p.x * 10, -N.R.lim, N.R.lim), ci(p.z * 10, -N.R.lim, N.R.lim), ci(wrap(p.yaw) * 100, -400, 400)],
      f: (fight ? N.FLAG.FIGHT : 0) | (g.mode === 'dead' ? N.FLAG.DOWN : 0) | (g.mode !== 'play' ? N.FLAG.TALK : 0) | (g.ride ? N.FLAG.RIDE : 0),
      h: ci(p.hp / p.max * 100, 0, 100), d: ci(this.mine.d, 0, 1e9), y: ci(this.mine.y, 0, 1e9), k: ci(this.mine.k, 0, 1e9) };
  }
  get live() { return !!this.link; }
  /** Shared events stay quiet until the tutorial is over. */
  get open() { return this.g.ch.n >= 8; }
  get humans() { let n = 0; for (const p of this.peers.values()) if (!p.ai) n++; return n; }

  goLocal() {
    this.clear(); this.link = null; this.seat = 1; this.now = 1000; this.prev = null;
    this.w = N.initial(this.r.int(2 ** 31)); this.fill();
    N.presence(this.w, [{ seatId: 1 }, ...[...this.peers.keys()].map(seatId => ({ seatId }))], this.now);
    this.seen = this.mark(this.w);
  }
  fill() {
    if (!this.ai) return;
    const names = this.r.shuffle([...AI_NAMES]);
    for (let i = 0; i < 3; i++) this.peers.set(-1 - i, { id: -1 - i, ai: true, name: names[i], ch: clamp(this.g.ch.n + i * 3 - 2, 1, 48), lvl: this.g.s.lvl, hp: 100, f: 0, st: { d: 0, y: 0, k: 0 }, prev: null, busy: this.r() * 8, fighting: i === 0 });
  }
  goLive(link, seat, w) { this.clear(); this.link = link; this.seat = seat; this.w = w; this.seen = this.mark(w); this.rebase(); this.fill(); }
  mark(w) { return { rounds: w.rounds, raid: w.raid.n, live: w.raid.live }; }
  clear() { for (const p of this.peers.values()) this.unbody(p); this.peers.clear(); }

  say(text, tone = 'live') { this.g.emit('feed', { text, tone }); }

  // ---- incoming
  peer(id, name, s, x, z, yaw) {
    let p = this.peers.get(id);
    if (!p) {
      for (const q of [...this.peers.values()]) if (q.ai) this.drop(q.id);
      this.peers.set(id, p = { id, name, d: s.d }); this.say(`${name} joined the crawl`);
    }
    const dd = s.d - p.d; p.d = s.d;
    if (p.ch && s.c > p.ch && s.c - p.ch === 1) this.say(`${name} reached chapter ${s.c}`);
    Object.assign(p, { ch: s.c, m: s.m, lvl: s.l, f: s.f, hp: s.h, x, z, yaw });
    if (dd > 0) this.assist(p, Math.min(dd, N.R.maxDmg));
  }
  drop(id) { const p = this.peers.get(id); if (!p) return; this.unbody(p); this.peers.delete(id); if (!p.ai && !this.peers.size) this.fill(); }
  shared(w) {
    this.w = w; const g = this.g, s = this.seen, r = w.raid;
    if (w.rounds > s.rounds && this.open) { g.favor(true); this.say('The whole crawl is trending! Fan Favorite for everyone', 'gold'); }
    if (r.live && (r.n !== s.raid || !s.live) && this.open) g.emit('raid', { on: true, name: N.RAIDS[r.kind] });
    if (!r.live && (s.live || r.n !== s.raid) && r.n >= s.raid) {
      const mine = r.won && r.by.includes(this.seat);
      if (mine) { S.addBox(g.s, { tier: 'gold', kind: 'World Event', items: [] }, 'carl', true); g.score(1000); g.feat('raid'); g.emit('inv'); }
      if ((s.live || r.won) && (this.open || mine)) g.emit('raid', { on: false, won: r.won, mine, name: N.RAIDS[r.kind] });
    }
    this.seen = this.mark(w);
  }
  /** A share of another crawler's damage lands on your nearest foe. */
  assist(p, d) {
    const g = this.g;
    if (g.mode !== 'play' || g.ride) return;
    p.swing = (p.swing || 0) + 1;
    const e = p.body && !p.body.gone ? p.body : null;
    const f = g.nearestFoe(e || g.p, 30); if (!f || f.hold) return;
    p.bank = (p.bank || 0) + d;
    if (p.bank < (p.ai ? 12 : 4)) return;
    // measured against an ordinary mob, so that a tough lone foe is not melted
    const share = Math.min(2, p.bank / 20) * (p.ai ? T.assistAi : T.assistLive); p.bank = 0;
    const amt = f.boss ? f.max * share * 20 / 400 : Math.min(f.max, S.curve(g.s.lvl).hit * 6.5 * T.foeHp * g.diff.hp) * share;
    if (e) { e.yaw = angleTo(e, f); g.emit('anim', { e, a: 'slash', dur: 0.45 }); }
    g.emit('assist', { from: e || g.p, e: f, name: p.name });
    g.damage(f, Math.max(1, amt), e || { x: f.x, z: f.z, assist: true }, { kind: 'assist' });
    if (!p.ai) g.feat('coop');
  }
  event(id, e, v) {
    const p = this.peers.get(id); if (!p) return;
    const g = this.g;
    if (e === N.EV.GIFT) {
      if (this.g.time - (p.giftAt ?? -99) < N.R.giftGapMs / 2000) return;
      p.giftAt = g.time;
      S.give(g.s, 'potion', 1); g.emit('loot', { id: 'potion', n: 1 }); g.emit('inv');
      if (!g.p.dead && g.p.hp < g.p.max) g.healP(0.15);
      this.say(`${p.name} sent you a Healing Potion`, 'gold');
    } else if (e === N.EV.CHEER) { g.addHype(6); this.say(`${p.name} cheered you on`); if (p.body) g.emit('anim', { e: p.body, a: 'cheer', dur: 1.2 }); }
    else if (e === N.EV.BOSS) this.say(`${p.name} defeated a boss!`, 'gold');
    else if (e === N.EV.DIED) this.say(`${p.name} was killed in chapter ${v || p.ch}`);
  }

  // ---- outgoing
  emit(e, v = 0) { if (this.link) this.link.emit(e, v); }
  get canGift() { return this.g.time - this.giftAt >= N.R.giftGapMs / 1000 && this.peers.size > 0; }
  gift() {
    const g = this.g;
    if (!this.peers.size) return g.refuse('No other crawlers nearby');
    if (!this.canGift) return g.refuse('Gift is recharging');
    this.giftAt = g.time; this.emit(N.EV.GIFT); g.score(50); g.addHype(8);
    this.say('You sent a Healing Potion to the crawl', 'gold');
    if (this.humans) g.feat('gift');
    else { const p = this.r.pick([...this.peers.values()]); this.reply = { at: g.time + 2.5, id: p.id }; }
    return true;
  }
  observe(events) {
    for (const e of events) {
      if (e.t === 'die' && e.e.boss) this.emit(N.EV.BOSS, this.g.ch.n);
      else if (e.t === 'dead') this.emit(N.EV.DIED, this.g.ch.n);
      else if (e.t === 'sfx' && e.n === 'cheer') this.emit(N.EV.CHEER);
    }
  }

  // ---- bodies in the world
  unbody(p) { if (p.body) { p.body.gone = true; p.body = null; } }
  place(p, i) {
    const g = this.g, me = g.p;
    const same = !p.ai && p.ch === g.ch.n && p.m === g.setN && !(p.f & N.FLAG.RIDE);
    // crawlers elsewhere in the dungeon are projected in beside you during fights
    const fighting = g.mode === 'play' && (g.goal?.kind === 'fight' && g.goal.engaged || g.goal?.kind === 'boss');
    const want = i < MAX_SHOWN && !g.ride && g.ch.n > 1 && (same || (fighting && !g.goal.done && (p.ai ? i < 2 : true)));
    if (!want) { if (p.body && (g.ride || !this.g.ents.includes(p.body) || (p.linger -= this.dt) <= 0 || i >= MAX_SHOWN)) this.unbody(p); return; }
    p.linger = 1.5;
    if (p.body && !g.ents.includes(p.body)) p.body = null;
    if (!p.body) {
      const a = me.yaw + (i % 2 ? 1.6 : -1.6) + i * 0.4, q = same ? clampIn(g.L, p.x, p.z, 0.4) : clampIn(g.L, me.x + Math.sin(a) * 3, me.z + Math.cos(a) * 3, 0.5);
      p.body = g.ent({ kind: 'peer', look: Math.abs(p.id) % 2 ? 'crawler' : 'crawler2', team: 'peer', peer: p.id, name: p.name, x: q.x, z: q.z, yaw: me.yaw, crawler: true, ai2: !!p.ai, hp: 100, max: 100, lvl: p.lvl });
      g.emit('fx', { n: 'teleport', x: q.x, z: q.z, quiet: true });
    }
    const b = p.body; b.hp = p.hp; b.down = p.f & N.FLAG.DOWN ? 1 : 0; b.same = same;
  }
  move(p, dt) {
    const g = this.g, b = p.body; if (!b) return;
    b.speed = 0;
    if (b.same) {
      const q = walkable(g.L, p.x, p.z, 0.2) ? p : clampIn(g.L, p.x, p.z, 0.3), d = Math.hypot(q.x - b.x, q.z - b.z);
      if (d > 12) { b.x = q.x; b.z = q.z; } else { const k = Math.min(1, dt * 12); b.x += (q.x - b.x) * k; b.z += (q.z - b.z) * k; b.speed = d * 12 > 0.6 ? Math.min(9, d * 12) : 0; }
      b.yaw = p.yaw; return;
    }
    if (g.mode !== 'play') return;
    const f = g.nearestFoe(b, 25);
    if (f && !f.hold) { if (dist(b, f) > f.r + 1.5) g.steer(b, f.x, f.z, 6.5, dt); else b.yaw = angleTo(b, f); }
    else if (dist(b, g.p) > 4) g.steer(b, g.p.x, g.p.z, 6, dt, 3);
  }

  update(dt) {
    const g = this.g; this.dt = dt;
    if (!this.link && g.mode === 'play') this.now += dt * 1000;
    {
      if ((this.tickT -= dt) <= 0) {
        this.tickT = 0.25;
        if (!this.link) { N.tick(this.w, this.now); const s = this.sample(); N.reduce(this.w, s, this.prev, { seatId: 1, now: this.now }); this.prev = s; }
        const mine = g.mode === 'play' && g.foes().length > 0;
        for (const p of this.peers.values()) {
          if (!p.ai) continue;
          if ((p.busy -= 0.25) <= 0) { p.fighting = !p.fighting; p.busy = p.fighting ? this.r.range(8, 16) : this.r.range(6, 14); if (!p.fighting && this.r() < 0.3) p.ch = Math.min(48, p.ch + 1); }
          p.lvl = g.s.lvl; const on = p.fighting || (mine && p.body);
          p.f = on ? N.FLAG.FIGHT : 0;
          if (on && g.mode === 'play') {
            const d = Math.round(this.r.range(1, 4)); p.st.d += d; p.st.y += this.r() < 0.5 ? 2 : 0; if (this.r() < 0.08) p.st.k++;
            p.hp = clamp(p.hp + this.r.range(-6, 5), 25, 100); this.assist(p, d);
          } else p.hp = Math.min(100, p.hp + 3);
          if (!this.link) { const st = { ...p.st }; N.reduce(this.w, st, p.prev, { seatId: p.id, now: this.now }); p.prev = st; }
          if (mine && g.p.hp < g.p.max * 0.35 && g.time - (this.aiGift ?? -99) > 90) { this.aiGift = g.time; this.event(p.id, N.EV.GIFT, 0); }
        }
        if (this.reply && g.time > this.reply.at) { this.event(this.reply.id, N.EV.CHEER, 0); this.reply = null; }
        if (!this.link) this.shared(this.w);
      }
    }
    let i = 0;
    const order = [...this.peers.values()].sort((a, b) => (b.ch === g.ch.n) - (a.ch === g.ch.n));
    for (const p of order) { this.place(p, i++); this.move(p, dt); }
  }
}
