// Client side of the shared cove. Local play never waits for any of this.
import { T } from './tuning.js';
import * as Tide from './tide.js';
import { SPECIES, ZONES } from './content.js';
import { FOE_STATES, MOVES, isFoe, dims, foeHp } from './foes.js';
import { clamp, wrap, damp, lerp, TAU } from './util.js';
import * as I from './island.js';

export const POSES = ['idle', 'run', 'cast', 'fish', 'reel', 'yank', 'shoot', 'cheer', 'help', 'down'];
const MOVE_IDS = Object.keys(MOVES);
const FATAL = ['replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'invalid', 'not_found'];
const ci = (v, a, b) => clamp(Math.round(v) || 0, a, b);
const ang = a => ((Math.round((a / TAU) * 256) % 256) + 256) % 256;
const unang = v => (v / 256) * TAU;
const { enc, dec } = Tide;

export function poseOf(g) {
  const p = g.p, L = g.line;
  if (p.down) return 'down';
  if (g.cheerT > g.t) return 'cheer';
  for (const a of g.allies.values()) if (a.down && Math.hypot(a.x - p.x, a.z - p.z) < T.reviveRangeM) return 'help';
  if (p.held === 'gun') return 'shoot';
  return { charge: 'cast', fly: 'cast', wait: 'fish', bite: 'fish', reel: 'reel', yank: 'yank' }[L.st] || (Math.hypot(p.vx, p.vz) > 1 ? 'run' : 'idle');
}
export function packPose(g) {
  const p = g.p, L = g.line, on = L.st === 'fly' || L.st === 'wait' || L.st === 'bite' || L.st === 'reel';
  return [enc(p.x), enc(p.z), ci(p.y * 10, -50, 400), ang(p.yaw), ci((p.pitch * 180) / Math.PI, -90, 90), p.down ? 0 : ci((p.hp / g.st.maxHp) * 100, 1, 100),
    POSES.indexOf(poseOf(g)) + (on ? 16 : 0), p.gun, on ? enc(L.st === 'fly' ? L.tx : L.x) : 0, on ? enc(L.st === 'fly' ? L.tz : L.z) : 0, g.tier];
}
export function packFoes(g) {
  const out = [];
  for (let i = 0; i < Tide.SLOTS; i++) {
    const f = g.fish.find(f => f.slot === i && f.owner === g.me && !f.remote && (isFoe(f) || (f.waitKill && f.st !== 'dead')));
    if (!f) { out.push(0, 0, 0, 0, 0, 0); continue; }
    out.push(f.gen, f.sp, enc(f.x), enc(f.z), ang(f.yaw), Math.max(0, FOE_STATES.indexOf(f.st)) + 16 * (f.st === 'wind' || f.st === 'act' ? Math.max(0, MOVE_IDS.indexOf(f.move)) : 0));
  }
  while (out.length && out.slice(-6).every(v => v === 0)) out.length -= 6;
  return out;
}

export class Link {
  constructor(hooks = {}) {
    this.hooks = hooks; this.client = null; this.room = null; this.game = null; this.epoch = 0; this.fails = 0; this.joining = false; this.stopped = false;
    this.status = 'off'; this.count = 0; this.peers = new Map(); this.evN = 0; this.n = 0; this.a = 0; this.reset();
    if (typeof addEventListener === 'function') addEventListener('online', () => { if (this.game && !this.room && !this.stopped) { this.fails = 0; this.join(); } });
  }
  reset() { this.on = false; this.acc = new Map(); this.flight = null; this.sendT = 0; this.evT = 0; this.kn = 0; this.seat = 0; this.remote = new Map(); }
  set(s) { this.status = s; this.hooks.status?.(s, this.count); }
  setClient(c) {
    this.client = c;
    c.onStatus(s => {
      if (!this.game || this.stopped) return;
      if ((s === 'retrying' || s === 'offline') && this.on) { this.drop(); this.set('retrying'); }
      if (s === 'closed') { this.stopped = true; this.drop(); this.set('offline'); }
    });
    if (this.game) this.join();
  }
  unavailable() { this.none = true; if (this.game) this.set('offline'); }
  attach(g) { this.leave(); this.game = g; this.stopped = false; this.fails = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    const r = this.room; this.room = null;
    if (r) { try { r.leave({ flush: true }); } catch { /* already gone */ } }
    this.drop(); this.game = null; this.joining = false; this.set('off');
  }
  drop() {
    const g = this.game;
    if (g) {
      for (const id of this.peers.keys()) g.allies.delete(id);
      for (const f of this.remote.values()) f.gone = true;
      if (g.live) {
        this.unshare(g);
      }
    }
    const had = this.peers.size; this.peers.clear(); this.count = 0; this.reset();
    if (had) this.hooks.peers?.(0);
  }
  // Alone in the cove the browser keeps its own tide; company hands it to the hub.
  share(g, w) {
    g.live = { w, seat: this.seat, shared: true, now: () => this.client.now() };
    g.net = this; g.raid = null; g.tide.raid = null; g.stop = 0; g.slow = 0;
    this.acc.clear(); this.flight = null;
    for (const f of g.fish) if (f.slot !== undefined && isFoe(f) && f.owner === g.me && f.hp < f.maxHp) this.hit(f, ((f.maxHp - f.hp) / f.maxHp) * Tide.HP);
    // bring some of the tide gathered alone
    this.carry = Math.min(g.tide.tide, 6); g.tide.tide = 0;
  }
  unshare(g) {
    const w = g.live.w;
    g.live = null; g.net = null; g.raid = null;
    g.tide.raid = null; g.tide.tide = Math.min(Tide.TIDE_MAX - 1, w.tide + (this.carry || 0)); this.carry = 0;
    g.tide.restUntil = w.tide === 0 && w.last ? g.tideClock + Tide.RAID_REST_MS : 0;
    for (const f of g.fish) if (f.waitKill && isFoe(f)) g.kill(f, f.lastHit || { by: g.me });
    for (const f of this.remote.values()) f.gone = true;
    this.remote.clear(); this.acc.clear(); this.flight = null;
  }
  async join() {
    const g = this.game;
    if (!g || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.none ? 'offline' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false;
    const cur = () => !ended && ep === this.epoch;
    const retry = (reason, wait) => {
      if (!cur()) return;
      ended = true; this.room = null; this.drop();
      if (FATAL.includes(reason)) { this.stopped = true; this.set('offline'); return; }
      this.set(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'retrying');
      const ms = Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.fails++)) * (0.8 + Math.random() * 0.4);
      this.timer = setTimeout(() => this.join(), ms);
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(Tide.MODE, { onView: v => { if (cur() && this.room) this.sync(v); }, onClose: r => retry(r), onEvent: (e, seat) => { if (cur() && this.on) this.onEvent(e, seat); } });
      if (cur()) { this.room = h; this.fails = 0; this.sync(h.view); this.flush(); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }

  // ---- outgoing
  hit(f, units) {
    const key = f.raid ? 0 : f.remote ? f.key : this.seat * 4 + f.slot, gen = f.raid ? f.rid : f.gen, id = key + ':' + gen;
    const a = this.acc.get(id) || { key, gen, u: 0 }; a.u += units; this.acc.set(id, a);
  }
  emit(k, d) { if (this.room && this.on && this.peers.size) this.room.emit({ n: ++this.evN, k, d: d.map(v => ci(v, -9999, 9999)) }); }
  event(e, g) {
    if (!this.on) return;
    if (e.type === 'caught' && !e.odd && g.live) this.a = Math.min(1e6, this.a + 1);
    if (!this.peers.size) return;
    if (e.type === 'shot' && this.evT <= 0) { this.evT = 0.12; this.emit(0, [enc(e.x), ci(e.y * 10, -500, 3000), enc(e.z), e.gun]); }
    else if (e.type === 'yank' && e.f.sp >= 0) this.emit(2, [e.f.sp, enc(e.x), enc(e.z), enc(e.f.lx), enc(e.f.lz)]);
    else if (e.type === 'wind' && e.f.owner === g.me && e.f.slot !== undefined && !e.f.remote) this.emit(3, [e.f.slot, e.f.gen, MOVE_IDS.indexOf(e.move), enc(e.f.tx), enc(e.f.tz), ang(e.f.yaw)]);
    else if (e.type === 'caught' && !e.killed) g.cheerT = g.t + 1.2;
  }
  emote(k = 0) { this.emit(1, [k]); if (this.game) this.game.cheerT = this.game.t + 1.5; }

  flush() {
    const g = this.game; if (!this.room || !this.on || !g) return;
    if (this.flight && this.clock - this.flight.at > 1.5) { for (const h of this.flight.h) this.merge(h); this.flight = null; }
    if (!this.flight && this.acc.size) {
      const h = [];
      for (const [id, a] of this.acc) {
        if (h.length >= 3) break;
        const u = Math.min(a.key === 0 ? 400 : 1000, Math.floor(a.u)); if (u < 1) continue;
        h.push({ key: a.key, gen: a.gen, u }); a.u -= u; if (a.u < 1) this.acc.delete(id);
      }
      if (h.length) this.flight = { n: ++this.n, h, at: this.clock };
    }
    // a predicted kill the hub hasn't confirmed: insist
    for (const f of g.fish) if (f.waitKill && isFoe(f) && g.t - f.waitKill > 1 && f.slot !== undefined) { f.waitKill = g.t; this.hit(f, 300); }
    if (this.carry > 0) { const k = Math.min(2, this.carry); this.carry -= k; this.a = Math.min(1e6, this.a + k); }
    const pkt = { p: packPose(g), f: g.live ? packFoes(g) : [], n: this.flight ? this.flight.n : this.n, h: this.flight ? this.flight.h.flatMap(h => [h.key, h.gen, h.u]) : [], a: this.a };
    this.room.send(pkt);
  }
  merge(h) { const id = h.key + ':' + h.gen, a = this.acc.get(id) || { key: h.key, gen: h.gen, u: 0 }; a.u += h.u; this.acc.set(id, a); }

  // ---- incoming
  sync(v) {
    const g = this.game, w = v.shared; if (!g || !w) return;
    const me = v.members.find(m => m.playerId === this.client.playerId); if (!me) return;
    if (!this.on) {
      this.on = true; this.seat = me.seatId; this.clock = this.clock || 0;
      const c = w.crew[me.seatId];
      this.n = Math.max(this.n, me.state?.n || 0, c?.n || 0); this.a = Math.max(me.state?.a || 0, c?.a || 0);
      this.kn = w.kn; // baseline: never replay old knockouts
      g.look = me.seatId % 7;
    }
    if (g.live) g.live.w = w;
    const ack = w.crew[me.seatId]?.n || 0;
    if (this.flight && ack >= this.flight.n) this.flight = null;

    // peers
    const now = performance.now(), seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      const id = 'p' + m.seatId; seen.add(id);
      let pr = this.peers.get(id); const s = m.state, p = s.p;
      if (!pr) {
        const body = { id, seat: m.seatId, human: true, name: String(m.name), look: m.seatId % 7, x: dec(p[0]), y: dec(p[2]), z: dec(p[1]), yaw: unang(p[3]), pitch: 0, hp: p[5], maxHp: 100, down: false, pose: 'idle', gun: 0, fights: false };
        if (body.look === g.look) body.look = (body.look + 3) % 7;
        pr = { body, buf: [], seq: -1 }; this.peers.set(id, pr); g.allies.set(id, body); this.hooks.peer?.(body, true);
      }
      if (m.seq !== pr.seq) {
        pr.seq = m.seq; pr.s = s;
        pr.buf.push({ t: now, x: dec(p[0]), y: dec(p[2]), z: dec(p[1]), yaw: unang(p[3]), pitch: (p[4] * Math.PI) / 180 });
        if (pr.buf.length > 12) pr.buf.shift();
        const b = pr.body; const wasDown = b.down; b.hp = p[5]; b.down = p[5] === 0;
        if (b.down && !wasDown) { b.downAt = [dec(p[0]), dec(p[1])]; g.ev('allyDown', { a: b }); }
        if (wasDown && !b.down && b.downAt && !g.p.down && Math.hypot(b.downAt[0] - g.p.x, b.downAt[1] - g.p.z) < T.reviveRangeM + 1 && Math.hypot(b.downAt[0] - dec(p[0]), b.downAt[1] - dec(p[1])) < 2) { g.stats.revives++; const v = g.earn(ZONES[g.tier].value, 'revive'); g.ev('helpedUp', { a: b, value: v }); } b.pose = POSES[p[6] & 15] || 'idle'; b.lineOn = !!(p[6] & 16); b.gun = Math.min(4, p[7]); b.bx = dec(p[8]); b.bz = dec(p[9]); b.tier = p[10];
      }
    }
    for (const [id, pr] of this.peers) if (!seen.has(id)) { this.peers.delete(id); g.allies.delete(id); this.hooks.peer?.(pr.body, false); }
    const count = v.members.filter(m => m.online).length;
    const shared = this.peers.size > 0;
    if (shared !== !!g.live) {
      if (shared) { this.share(g, w); this.kn = w.kn; } else this.unshare(g);
      this.hooks.peers?.(this.peers.size);
    }
    if (count !== this.count || this.status !== 'live') { this.count = count; this.set('live'); }

    // confirmed knockouts
    for (const [n, key, gen, , by, helpers] of w.kills) {
      if (n <= this.kn) continue; this.kn = n;
      const owner = Math.floor(key / 4);
      if (owner === this.seat) {
        const f = g.fish.find(f => f.gen === gen && f.owner === g.me && !f.remote && isFoe(f));
        if (f) { f.waitKill = 0; g.kill(f, { ...(f.lastHit || {}), by: g.me }); if (by !== this.seat) g.ev('saved', { f, name: this.peers.get('p' + by)?.body.name || 'A friend' }); }
      } else {
        const f = this.remote.get(key + ':' + gen);
        if (f) { this.remote.delete(key + ':' + gen); f.st = 'dead'; f.t = 0; f.hp = 0; f.air = 0; f.y = f.gy; f.marks = null; g.ev('kill', { f, x: f.x, y: f.y + f.h * 0.5, z: f.z, big: f.big, mine: by === this.seat }); if (helpers.includes(this.seat)) g.helped(f); }
      }
    }
    // own foes follow the hub's health
    if (shared) for (const f of g.fish) {
      if (f.slot === undefined || f.owner !== g.me || f.remote || !isFoe(f)) continue;
      const key = this.seat * 4 + f.slot, r = w.foes[key]; if (!r || r[0] !== f.gen) continue;
      let pend = this.acc.get(key + ':' + f.gen)?.u || 0; if (this.flight) for (const h of this.flight.h) if (h.key === key && h.gen === f.gen) pend += h.u;
      const hp = (Math.max(0, r[1] - pend) / Tide.HP) * f.maxHp;
      if (hp < f.hp - 0.5) f.flash = Math.max(f.flash, 0.04);
      f.hp = Math.max(0.01, hp);
    }
    // friends' foes
    const live = new Set();
    for (const pr of this.peers.values()) {
      const F = pr.s.f;
      for (let i = 0; i + 5 < F.length; i += 6) {
        const gen = F[i]; if (!gen) continue;
        const key = pr.body.seat * 4 + i / 6, r = w.foes[key], id = key + ':' + gen;
        if (!r || r[0] !== gen || r[1] <= 0) continue;
        live.add(id);
        let f = this.remote.get(id); const sp = SPECIES[F[i + 1]], x = dec(F[i + 2]), z = dec(F[i + 3]);
        if (!f) {
          const d = dims(sp, 1), maxHp = foeHp(sp);
          f = { id: g.nid++, key, gen, remote: true, sp: sp.i, c: { size: 1 }, owner: pr.body.id, tgt: pr.body.id, st: FOE_STATES[F[i + 5] & 15] === 'rise' ? 'rise' : 'chase', t: 0, x, z, y: I.ground(x, z), gy: I.ground(x, z), yaw: unang(F[i + 4]), scale: 1, ...d, hp: maxHp, maxHp, flash: 0, air: 0, kx: 0, kz: 0, boss: !!sp.boss, big: !!(sp.champ || sp.boss), guard: sp.style === 'bruiser', dmg: ZONES[Math.min(sp.zone, g.tier)].dmg * sp.dmgK * 0.7, shots: 1 };
          this.remote.set(id, f); g.fish.push(f);
          // the stand-in that flew out of the water makes way for the real thing
          for (const o of g.fish) if (o.ghost && o.owner === pr.body.id) o.gone = true;
          if (f.st === 'rise') g.ev('rise', { f, x, z, big: f.big });
        }
        f.gx = x; f.gz = z; f.gyaw = unang(F[i + 4]);
        const pend = this.acc.get(id)?.u || 0;
        f.hp = Math.max(1, ((r[1] - pend) / Tide.HP) * f.maxHp);
        const st = FOE_STATES[F[i + 5] & 15] || 'chase';
        if (!f.atk && st !== f.st && st !== 'dead') { if (st === 'wind' || st === 'act') { if (f.st !== 'rec' && MOVE_IDS[F[i + 5] >> 4]) { f.move = MOVE_IDS[F[i + 5] >> 4]; f.st = st; f.t = 0; f.wind = MOVES[f.move]?.wind; } } else if (isFoe({ st })) { f.st = st; f.t = 0; } }
      }
    }
    for (const [id, f] of this.remote) if (!live.has(id)) { f.gone = true; this.remote.delete(id); }
  }

  onEvent(e, seat) {
    const g = this.game, pr = this.peers.get('p' + seat); if (!g || !pr) return;
    const a = pr.body, d = e.d;
    if (e.k === 0 && d.length >= 4) { a.firing = true; a.fireT = 0.25; g.ev('allyShot', { a, x: dec(d[0]), y: dec(d[1]), z: dec(d[2]), gun: clamp(d[3], 0, 4) }); }
    else if (e.k === 1) g.ev('emote', { a, k: d[0] || 0 });
    else if (e.k === 2 && d.length >= 5 && SPECIES[d[0]]) {
      const c = { sp: d[0], size: 1, kg: 1, value: 0, hostile: false, zone: SPECIES[d[0]].zone };
      const f = g.addFish(c, dec(d[1]), dec(d[2]), dec(d[3]), dec(d[4]), { owner: a.id, ghost: true, flopT: 1.3 });
      g.ev('allyYank', { a, f, x: dec(d[1]), z: dec(d[2]) });
    } else if (e.k === 3 && d.length >= 6) {
      const f = this.remote.get((seat * 4 + d[0]) + ':' + d[1]);
      if (f && MOVE_IDS[d[2]]) g.remoteAttack(f, MOVE_IDS[d[2]], dec(d[3]), dec(d[4]), unang(d[5]));
    }
  }

  update(dt) {
    this.clock = (this.clock || 0) + dt;
    if (!this.on || !this.game) return;
    this.evT -= dt; this.sendT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / T.sendHz; this.flush(); }
    const at = performance.now() - T.interpMs;
    for (const pr of this.peers.values()) {
      const b = pr.buf, o = pr.body; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
      const B = b[i], A = b[Math.max(0, i - 1)], u = B.t > A.t ? clamp((at - A.t) / (B.t - A.t), 0, 1) : 1, k = Math.hypot(B.x - A.x, B.z - A.z) > 12 ? 1 : u;
      o.x = lerp(A.x, B.x, k); o.y = lerp(A.y, B.y, k); o.z = lerp(A.z, B.z, k); o.yaw = A.yaw + wrap(B.yaw - A.yaw) * k; o.pitch = lerp(A.pitch, B.pitch, k);
      if (o.fireT > 0) { o.fireT -= dt; if (o.fireT <= 0) o.firing = false; }
    }
    const k = damp(12, dt);
    for (const f of this.remote.values()) {
      const dx = f.gx - f.x, dz = f.gz - f.z; f.moving = Math.hypot(dx, dz) > 0.08 ? 1 : 0;
      f.x += dx * k; f.z += dz * k; f.yaw += wrap(f.gyaw - f.yaw) * k; f.gy = I.ground(f.x, f.z); f.y = f.gy + (f.air || 0);
    }
  }
}
