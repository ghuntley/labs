// Live co-op: wire format, room lifecycle and keeping one floor in step with the hub.
import { T } from './tuning.js';
import { clamp, wrap, TAU, dist } from './util.js';
import { CLASSES, SKILLS, SKILL_IDS, resolveSkill } from './classes.js';
import { LOOK, LOOK_KEYS, NAMES } from './content.js';
import { item } from './loot.js';
import { validSave, unpack, heroName } from './hero.js';
import { MAX_FLOOR } from './bestiary.js';
import { nearestOpen } from './level.js';
import { emit, killFoe, openChest, checkClear, finishFloor, heal, clearInput, releaseToken } from './sim.js';
import { addAlly } from './ai.js';
import { allyShoot, receiveBuff, applyBuff } from './skills.js';

export const MODE = 'crew-v1';
export const HP = 1000, MAX_BATCH = 24, MAX_MOBS = 36;
export const EMOTES = ['Over here!', 'Cheers!', 'Help!', 'Nice one!', 'To the lift!', 'Eat the rich!'];
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const V64 = Object.fromEntries([...A64].map((c, i) => [c, i]));
const lim = (v, lo, hi) => clamp(Math.round(Number.isFinite(v) ? v : lo), lo, hi);
const c1 = v => A64[lim(v, 0, 63)];
const c2 = v => { v = lim(v, 0, 4095); return A64[v >> 6] + A64[v & 63]; };
const r1 = (s, i) => V64[s[i]] ?? 0;
const r2 = (s, i) => r1(s, i) * 64 + r1(s, i + 1);
const b36 = v => lim(v, 0, 35).toString(36);

export const records = {
  initial: null,
  legacy: () => null,
  valid: validSave,
  describe: d => { const h = unpack(d); return h ? `${heroName(h)} · level ${h.lv} ${CLASSES[h.cls].name} · ${h.cleared} floors cleared` : 'Unknown survivor'; },
};

// ---------- wire ----------
export function packLook(h) {
  const w = h.gear.weapon && item(h.gear.weapon), o = h.gear.offhand && item(h.gear.offhand);
  return b36(h.cls) + b36(h.name) + LOOK_KEYS.map(k => b36(h.look[k])).join('') +
    b36(w && w.seed > 200 ? w.look + 1 : 0) + b36(w ? w.r : 0) + b36(o ? o.look + 1 : 0) + b36(Math.min(35, h.lv));
}
export function unpackLook(s) {
  const n = i => parseInt(s[i], 36) || 0;
  const look = {}; LOOK_KEYS.forEach((k, i) => (look[k] = Math.min(LOOK[k].opts.length - 1, n(i + 2))));
  const w = n(14), o = n(16);
  return { cls: Math.min(CLASSES.length - 1, n(0)), name: NAMES[n(1)] || 'Stranger', look, lv: n(17),
    gear: { weapon: w && w <= 14 ? w - 1 : undefined, rarity: Math.min(5, n(15)), offhand: o && o <= 8 ? o - 1 : undefined } };
}
export const packHits = list => list.slice(0, MAX_BATCH).map(([i, u]) => c1(i) + c2(lim(u, 1, HP))).join('');
export const unpackHits = s => { const out = []; for (let i = 0; i + 2 < s.length; i += 3) out.push([r1(s, i), r2(s, i + 1)]); return out; };
export const packMobs = list => list.slice(0, MAX_MOBS).map(e => c1(e.i) + c2(e.x * 20) + c2(e.z * 20)).join('');
export const unpackMobs = s => { const out = []; for (let i = 0; i + 4 < s.length; i += 5) out.push([r1(s, i), r2(s, i + 1) / 20, r2(s, i + 3) / 20]); return out; };

export const ACTS = ['slash', 'slash2', 'smash', 'stab', 'throw', 'shoot', 'cast', 'raise', 'shout', 'strum', 'roll', 'dash', 'leap', 'whirl', 'chan', 'punch'];
const ACT_FOR = { arc: 'slash', bolt: 'throw', lob: 'throw', nova: 'shout', zone: 'cast', rain: 'raise', chain: 'cast', dash: 'dash', leap: 'leap', whirl: 'whirl', cone: 'chan', beam: 'chan', summon: 'raise', buff: 'shout', orbit: 'cast', trap: 'throw' };

export function pose(g, act) {
  const p = g.p, f = (p.dead ? 1 : 0) | (g.waiting ? 2 : 0) | (p.rampageT > 0 ? 4 : 0) | (p.barrier > 0 ? 8 : 0);
  return [lim(p.x * 10, 0, 1100), lim(p.z * 10, 0, 1100), lim(((wrap(p.face) + Math.PI) / TAU) * 255, 0, 255), p.dead ? 0 : lim(Math.ceil((p.hp / p.s.maxHp) * 100), 1, 100), f, act];
}

// ---------- room lifecycle ----------
const FATAL = ['policy', 'player_changed', 'replaced', 'unauthorized', 'forbidden', 'closed'];
export class Room {
  constructor(client, hooks) {
    Object.assign(this, { client, hooks, room: null, view: null, me: null, want: false, joining: false, epoch: 0, tries: 0, online: false, n: 0 });
    client.onStatus(s => { if (s === 'offline' || s === 'retrying' || s === 'closed') this.drop(); });
    globalThis.addEventListener?.('online', () => this.join());
  }
  drop() { const was = this.online; this.online = false; if (was) this.hooks.lost?.(); }
  enter() { this.want = true; this.join(); }
  async join() {
    if (!this.want || this.room || this.joining || this.stopped || globalThis.document?.hidden) return;
    this.joining = true;
    const ep = this.epoch; let closed = false;
    const live = () => ep === this.epoch && !closed;
    const retry = (why, after = 0) => {
      if (!live()) return;
      closed = true; this.room = null; this.view = null; this.drop();
      if (FATAL.includes(why)) { this.stopped = true; return; }
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.join(), Math.max(after || 0, Math.min(15000, 1000 * 2 ** this.tries++) + Math.random() * 400));
    };
    try {
      const room = await this.client.joinLive(MODE, {
        onView: v => {
          if (!live()) return;
          const me = v.members.find(m => m.playerId === this.client.playerId); if (!me) return;
          this.view = v; this.me = me; this.online = true;
          if (this.room) this.hooks.view?.(v, me);
        },
        onEvent: (e, from) => { if (live() && this.room) this.hooks.event?.(e, from); },
        onClose: why => retry(why),
      });
      if (live()) { this.room = room; this.tries = 0; this.n = 0; this.hooks.joined?.(); if (this.view) this.hooks.view?.(this.view, this.me); }
      else if (!closed) room.leave();
    } catch (e) { retry(e.code, e.retryAfterMs); }
    finally { this.joining = false; if (ep !== this.epoch && this.want) this.join(); }
  }
  send(s) { return !!(this.online && this.room && this.room.send(s)); }
  emit(k, r, d) { return !!(this.online && this.room && this.room.emit({ n: ++this.n, k, r, d })); }
  leave() {
    this.want = false; this.epoch++; clearTimeout(this.timer);
    const r = this.room; this.room = null; this.view = null; this.me = null;
    r?.leave({ flush: true });
    this.drop();
  }
}

// ---------- one survivor's side of a shared floor ----------
// `link` needs send(state), emit(kind, round, data) and now().
export class Crew {
  constructor(link, hooks = {}) {
    Object.assign(this, { link, hooks, g: null, round: 0, batch: 0, inflight: null, owed: new Map(), peers: new Map(),
      seat: 0, world: null, asked: -1e9, sentAt: -1e9, mobAt: 0, evAt: 0, actN: 0, act: 0, rallyAt: -1e9, fill: hooks.fill ?? T.coop.fillTo });
  }
  get live() { return !!this.g?.net?.live; }
  get humans() { return this.peers.size; }

  attach(g) {
    this.g = g; this.owed.clear(); this.inflight = null; this.chests = 0; this.fresh = true;
    for (const c of g.chests) if (c.open) this.chests |= 1 << c.i;
    for (const p of this.peers.values()) p.placed = false;
    g.net = {
      live: false, authority: true, cleared: false,
      hit: (e, frac) => { if (this.live) this.owe(e, frac); },
      chest: i => { this.chests |= 1 << i; this.urgent = true; },
      share: sk => this.event('b', c1(SKILL_IDS.indexOf(sk.id)) + c1((sk.mod ?? -1) + 1), true),
      descend: () => { if (g.waiting) return; g.waiting = true; clearInput(g); this.urgent = true; emit(g, 'lift', {}); },
    };
    this.syncFill();
  }
  // Bigger crews face tougher foes. Health stays a share of the hub's 1000 units.
  rescale() {
    const k = this.live ? 1 + T.coop.hpPerExtra * this.peers.size : 1;
    for (const e of this.g.roster) { if (e.dead) continue; e.base ??= e.maxHp; const f = e.hp / e.maxHp; e.maxHp = e.base * k; e.hp = f * e.maxHp; }
  }
  owe(e, frac) {
    const u = e.hp <= 0 ? HP : frac * HP;
    this.owed.set(e.i, Math.min(HP, (this.owed.get(e.i) || 0) + u));
    if (e.hp <= 0) this.urgent = true;
  }
  pending(i) { return (this.owed.get(i) || 0) + (this.inflight?.map.get(i) || 0); }

  // AI crewmates keep a lone survivor company.
  syncFill() {
    const g = this.g; if (!g) return;
    const want = Math.max(0, this.fill - 1 - this.peers.size);
    let bots = g.allies.filter(a => !a.remote);
    while (bots.length > want) { const b = bots.pop(); g.allies.splice(g.allies.indexOf(b), 1); }
    for (let i = bots.length; i < want; i++) addAlly(g, i);
  }

  joined() { this.round = 0; this.asked = -1e9; this.batch = 0; this.inflight = null; this.propose(this.link.clock()); }
  lost() {
    const g = this.g; this.peers.clear();
    if (!g) return;
    g.net.live = false; g.net.authority = true; g.net.cleared = false;
    g.allies = g.allies.filter(a => !a.remote);
    for (const e of g.roster) e.net = null;
    this.owed.clear(); this.inflight = null;
    if (g.waiting) { g.waiting = false; finishFloor(g); return; }
    this.rescale(); checkClear(g); this.syncFill();
  }
  state(r) {
    const g = this.g;
    return { r, p: pose(g, this.act), l: packLook(g.hero), b: this.batch, d: r && this.inflight ? this.inflight.d : '', c: r ? this.chests : 0, o: g.seed >>> 0, f: lim(g.floor, 1, MAX_FLOOR), n: lim(g.total, 1, 60) };
  }
  propose(now) {
    if (!this.g || now - this.asked < 1500) return;
    if (this.link.send(this.state(0))) this.asked = now;
  }

  view(v, me) {
    const w = v.shared, g = this.g; if (!w || !g) return;
    this.seat = me.seatId; this.world = w;
    const mine = w.crew[me.seatId];
    if (!this.round) {
      if (!mine || !w.round || !me.state || me.state.r !== 0) return;
      this.round = w.round; this.batch = Math.max(this.batch, mine.ack);
      if (w.seed === g.seed && w.floor === g.floor) {
        this.catchUp(w);
      } else if (!this.follow(w, false)) return;
    } else if (w.round !== this.round) {
      this.round = w.round;
      if (!this.follow(w, true)) return;
    } else if (!g.net.live) this.catchUp(w);
    this.apply(v, w, mine);
  }
  // Same floor after a gap: report whatever happened while we were apart.
  catchUp(w) {
    this.g.roster.forEach((e, i) => { const srv = w.hp[i] ?? HP, loc = e.dead ? 0 : (e.hp / e.maxHp) * HP; if (loc < srv - 1) this.owed.set(i, e.dead ? HP : srv - loc); });
    this.fresh = true;
  }
  follow(w, advanced) {
    const g = this.g;
    if (advanced && !g.done && g.open) finishFloor(g);
    g.waiting = false;
    const next = this.hooks.move?.(w.seed, w.floor, advanced);
    if (!next) return false;
    this.attach(next);
    return true;
  }

  apply(v, w, mine) {
    const g = this.g, now = this.link.clock();
    g.net.live = true; g.net.authority = w.lead === this.seat;
    if (this.inflight && mine && mine.ack >= this.inflight.b) this.inflight = null;

    // peers
    const here = new Set();
    for (const m of v.members) {
      if (m.seatId === this.seat || !m.online || !m.state || m.state.r !== this.round) continue;
      here.add(m.seatId);
      let a = this.peers.get(m.seatId);
      if (!a) {
        a = { uid: 100000 + m.seatId, seat: m.seatId, remote: true, ally: true, r: 0.4, maxHp: 100, hp: 100, mv: 0, face: 0, x: 0, z: 0, buf: [], seq: -1, revive: 0, swingT: 0, slot: m.seatId };
        this.peers.set(m.seatId, a); this.syncPeer(a, m, now);
        if (!this.fresh) emit(g, 'crew', { text: `${a.name} joined the crew` });
      } else this.syncPeer(a, m, now);
      a.kills = w.crew[m.seatId]?.kills || 0;
      if (!g.allies.includes(a)) g.allies.push(a);
    }
    for (const [id, a] of this.peers) if (!here.has(id)) { this.peers.delete(id); g.allies = g.allies.filter(o => o !== a); emit(g, 'crew', { text: `${a.name} left the crew` }); }
    this.syncFill(); this.rescale();

    // Drop in beside the crew rather than back at the entrance.
    if (this.fresh && this.peers.size && g.t < 8) {
      const lead = [...this.peers.values()].find(a => !a.dead);
      if (lead && dist(lead, g.p) > 10) {
        const q = nearestOpen(g.lv, lead.x + 1.2, lead.z + 1.2); g.p.x = q.x; g.p.z = q.z; g.flow = null;
        for (const m of g.minions) { m.x = q.x; m.z = q.z; }
        emit(g, 'crew', { text: `Dropped in beside ${lead.name}` });
      }
    }

    // foes
    for (let i = 0; i < w.hp.length && i < g.roster.length; i++) {
      const e = g.roster[i], srv = w.hp[i];
      if (e.dead) { if (srv > 0 && !this.pending(i)) this.owed.set(i, HP); continue; }
      if (srv === 0) {
        this.owed.delete(i);
        if (this.fresh) { e.dead = true; e.hp = 0; releaseToken(g, e); g.killed++; }
        else { e.flash = 0; killFoe(g, e, { remote: true }); }
        continue;
      }
      // Local health is the hub's figure less our unconfirmed hits.
      e.hp = Math.max(0.01, (Math.max(1, srv - this.pending(i)) / HP) * e.maxHp);
    }
    for (const c of g.chests) if (w.chests & (1 << c.i) && !c.open) { if (this.fresh) c.open = true; else openChest(g, c, true); }
    g.net.cleared = w.open; checkClear(g);
    this.fresh = false;
  }

  syncPeer(a, m, now) {
    if (m.seq === a.seq && a.placed) return;
    const s = m.state, [x, z, f, hp, fl, act] = s.p;
    if (a.lookKey !== s.l) { a.lookKey = s.l; Object.assign(a, unpackLook(s.l)); a.ranged = CLASSES[a.cls].basic.kind !== 'arc'; }
    const tx = x / 10, tz = z / 10, face = (f / 255) * TAU - Math.PI;
    if (!a.placed) { a.placed = true; a.x = tx; a.z = tz; a.face = face; a.buf = []; a.lastAct = act; }
    if (act !== a.lastAct) { a.lastAct = act; a.anim = `${ACTS[act & 15]}:${act}`; this.peerSwing(a, ACTS[act & 15], face); }
    if (!!(fl & 1) !== !!a.dead && a.seq >= 0) emit(this.g, fl & 1 ? 'allydown' : 'allyup', { name: a.name, x: tx, z: tz });
    a.seq = m.seq; a.hp = hp; a.dead = !!(fl & 1); a.away = !!(fl & 2); a.hidden = a.away;
    a.buf.push({ t: now, x: tx, z: tz, face });
    if (a.buf.length > 6) a.buf.shift();
  }
  peerSwing(a, act, face) {
    const g = this.g, B = CLASSES[a.cls].basic;
    if (act === 'slash' || act === 'slash2' || act === 'smash') emit(g, 'swing', { x: a.x, z: a.z, dir: face, r: 2.5, arc: 120, el: 'phys', ally: true, hit: 1 });
    else if ((act === 'shoot' || act === 'throw' || act === 'strum' || act === 'cast') && B.kind !== 'arc' && g.shots.length < 120) allyShoot(g, a, face, { cosmetic: true, el: B.el, fx: B.icon, o: { ally: true }, range: 10, sp: 24 });
  }

  // A cosmetic sketch of a crewmate's skill. Their own client reports the damage.
  peerSkill(a, sk, x, z) {
    const g = this.g, el = sk.el, r = Math.min(4, sk.radius || 3), dir = Math.atan2(x - a.x, z - a.z);
    const later = (t, fn) => { if (g.timers.length < 200) g.timers.push({ t, fn }); };
    const nova = (nx, nz, nr = r) => emit(g, 'nova', { x: nx, z: nz, r: nr, el, ally: true });
    const zap = (x1, z1, x2, z2) => emit(g, 'zap', { x: x1, z: z1, x2, z2, el, ally: true });
    switch (sk.kind) {
      case 'chain': {
        zap(a.x, a.z, x, z);
        let px = x, pz = z;
        const near = g.foes.filter(f => f.hp > 0 && f.awake && Math.hypot(f.x - x, f.z - z) > 1 && Math.hypot(f.x - x, f.z - z) < 7).slice(0, 3);
        near.forEach((f, i) => { const [x1, z1] = [px, pz]; px = f.x; pz = f.z; later(0.07 * (i + 1), () => zap(x1, z1, f.x, f.z)); });
        return;
      }
      case 'beam': for (let i = 0; i < 4; i++) later(i * 0.3, () => zap(a.x, a.z, x, z)); return;
      case 'rain': {
        emit(g, 'rain', { x, z, r, dur: 1.6, el, fx: sk.fx, id: sk.id, ally: true });
        for (let i = 0; i < 5; i++) {
          const an = i * 2.4, d = r * 0.8 * Math.sqrt((i + 0.5) / 5);
          later(0.15 + i * 0.3, () => emit(g, 'strike', { x: x + Math.cos(an) * d, z: z + Math.sin(an) * d, r: 1.6, el, fx: sk.fx || 'blast', ally: true }));
        }
        return;
      }
      case 'lob': case 'trap': emit(g, 'boom', { x, z, r: Math.min(3, r), el, ally: true }); return;
      case 'leap': later(0.4, () => emit(g, 'boom', { x, z, r: Math.min(3, r), el, ally: true })); return;
      case 'bolt': {
        const n = Math.min(8, sk.n || 1), spread = (sk.spread || 0) * Math.PI / 180;
        for (let i = 0; i < n && g.shots.length < 120; i++) {
          const off = n < 2 ? 0 : sk.spread >= 360 ? (i / n) * TAU : (i / (n - 1) - 0.5) * spread;
          allyShoot(g, a, dir + off, { cosmetic: true, el, fx: sk.fx || sk.icon || 'bolt', o: { ally: true }, range: sk.range || 10, sp: sk.speed || 22, r: sk.size || 0.4 });
        }
        return;
      }
      case 'cone': for (let i = 0; i < 8; i++) later(i * 0.15, () => emit(g, 'flame', { x: a.x, z: a.z, dir, el, ally: true })); return;
      case 'whirl': for (let i = 0; i < 6; i++) later(i * 0.3, () => emit(g, 'swing', { x: a.x, z: a.z, dir: i * 2, r, arc: 360, el, ally: true })); return;
      case 'arc': emit(g, 'swing', { x: a.x, z: a.z, dir: a.face, r: sk.range || 3, arc: sk.arc || 120, el, ally: true }); return;
      case 'summon': emit(g, 'summon', { x, z, kind: sk.minion, el, ally: true }); return;
      default: nova(x, z);
    }
  }

  // Called every frame.
  update(dt) {
    const g = this.g; if (!g) return;
    const now = this.link.clock();
    for (const a of this.peers.values()) {
      const b = a.buf; if (!b.length) continue;
      const t = now - T.coop.interpSec * 1000;
      while (b.length > 2 && b[1].t <= t) b.shift();
      const A = b[0], B = b[1] && t > A.t ? b[1] : A;
      const u = B === A ? 0 : clamp((t - A.t) / Math.max(1, B.t - A.t));
      const jump = Math.hypot(B.x - A.x, B.z - A.z) > 8;
      const x = jump ? B.x : A.x + (B.x - A.x) * u, z = jump ? B.z : A.z + (B.z - A.z) * u;
      const sp = dt > 0 ? Math.hypot(x - a.x, z - a.z) / dt : 0;
      a.vx = dt > 0 ? (x - a.x) / dt : 0; a.vz = dt > 0 ? (z - a.z) / dt : 0;
      a.mv += (Math.min(1.3, sp / T.move.runMps) - a.mv) * Math.min(1, dt * 10);
      a.x = x; a.z = z; a.face = A.face + wrap(B.face - A.face) * u;
      if (a.dead) { const near = !g.p.dead && dist(a, g.p) < T.death.reviveM; a.revive = near ? Math.min(1, a.revive + dt / T.death.reviveSec) : Math.max(0, a.revive - dt * 0.2); } else a.revive = 0;
    }
    if (!this.link.online) return;
    if (!this.round) return this.propose(now);
    const gap = 1000 / T.coop.sendHz;
    if (now - this.sentAt >= (this.urgent ? 110 : gap)) {
      if (!this.inflight && this.owed.size) {
        const list = [...this.owed].filter(([, u]) => u >= 1).sort((p, q) => q[1] - p[1]).slice(0, MAX_BATCH).map(([i, u]) => [i, Math.ceil(u)]);
        if (list.length) { for (const [i] of list) this.owed.delete(i); this.inflight = { b: ++this.batch, d: packHits(list), map: new Map(list) }; }
      }
      if (this.link.send(this.state(this.round))) { this.sentAt = now; this.urgent = false; }
    }
    if (this.live && g.net.authority && this.peers.size && now - this.mobAt >= 1000 / T.coop.mobHz) {
      this.mobAt = now;
      const mobs = g.roster.filter(e => e.awake && e.hp > 0);
      if (mobs.length) { if (mobs.length > MAX_MOBS) mobs.sort((p, q) => dist(p, g.p) - dist(q, g.p)); this.link.emit('m', this.round, packMobs(mobs)); }
    }
  }

  event(k, d, force) {
    if (!this.live || !this.peers.size) return false;
    const now = this.link.clock();
    if (!force && now - this.evAt < 250) return false;
    this.evAt = now;
    return this.link.emit(k, this.round, d);
  }
  // Local simulation events worth showing the crew.
  local(e) {
    if (e.type === 'dodge') this.mark('roll');
    else if (e.type === 'cast') {
      const C = CLASSES[this.g.hero.cls];
      let act = ACT_FOR[e.kind] || 'cast';
      if (e.basic) act = e.kind === 'arc' ? ['slash', 'slash2', 'smash'][e.combo] : C.id === 'architect' ? 'shoot' : C.id === 'busker' ? 'strum' : act;
      this.mark(act);
      if (!e.basic) this.event('s', c1(SKILL_IDS.indexOf(e.id)) + c2(e.tx * 20) + c2(e.tz * 20));
    }
  }
  mark(act) { this.actN = (this.actN + 1) & 63; this.act = this.actN * 16 + Math.max(0, ACTS.indexOf(act)); }

  rallyLeft() { return Math.max(0, T.coop.rallyCooldownSec - (this.link.clock() - this.rallyAt) / 1000); }
  rally() {
    const g = this.g; if (!g || g.p.dead || this.rallyLeft() > 0) return false;
    this.rallyAt = this.link.clock();
    this.boost(g.p, 'You');
    for (const a of g.allies) if (!a.remote && !a.dead && dist(a, g.p) < T.coop.rallyM) { a.hp = Math.min(a.maxHp, a.hp + a.maxHp * T.coop.rallyHeal); a.buffT = 8; }
    this.event('y', '', true);
    return true;
  }
  boost(from, name) {
    const g = this.g;
    emit(g, 'rally', { x: from.x, z: from.z, r: T.coop.rallyM, name });
    if (g.p.dead || dist(from, g.p) > T.coop.rallyM) return;
    heal(g, g.p.s.maxHp * T.coop.rallyHeal, false);
    applyBuff(g, 'rally', { dmgPct: 0.2, moveSpd: 0.15 }, 8, 'Solidarity');
  }
  emote(i) { if (!EMOTES[i] || !this.g) return; emit(this.g, 'emote', { text: EMOTES[i], name: 'You', x: this.g.p.x, z: this.g.p.z, me: true }); this.event('e', c1(i)); }

  remote(e, from) {
    const g = this.g; if (!g || !this.live || e.r !== this.round) return;
    const d = e.d;
    if (e.k === 'm') {
      if (g.net.authority || from !== this.world?.lead) return;
      for (const [i, x, z] of unpackMobs(d)) { const f = g.roster[i]; if (f && !f.dead) f.net = { x, z, t: g.t, awake: true }; }
      return;
    }
    const a = this.peers.get(from); if (!a) return;
    if (e.k === 's') {
      const sk = SKILLS[SKILL_IDS[r1(d, 0)]]; if (!sk) return;
      const x = r2(d, 1) / 20, z = r2(d, 3) / 20, self = ['nova', 'whirl', 'buff', 'orbit', 'summon', 'arc'].includes(sk.kind) || sk.at === 'self';
      if (sk.kind === 'buff') emit(g, 'buff', { x: a.x, z: a.z, id: sk.id, el: sk.el, r: 3 });
      else this.peerSkill(a, sk, self ? a.x : x, self ? a.z : z);
    } else if (e.k === 'b') {
      const id = SKILL_IDS[r1(d, 0)]; if (!id || g.p.dead || dist(a, g.p) > 12) return;
      const sk = resolveSkill(id, 1, r1(d, 1) - 1);
      if (sk.share && sk.buff) { receiveBuff(g, sk); emit(g, 'crew', { text: `${a.name} shared ${sk.name}` }); }
    } else if (e.k === 'y') {
      if (g.t - (a.rallied ?? -99) < T.coop.rallyCooldownSec * 0.8) return;
      a.rallied = g.t; this.boost(a, a.name);
    } else if (e.k === 'e') { const t = EMOTES[r1(d, 0)]; if (t) emit(g, 'emote', { text: t, name: a.name, x: a.x, z: a.z, uid: a.uid }); }
  }
}
