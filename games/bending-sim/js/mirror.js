// A browser's view of a hub-run valley. The terrain simulation runs here too,
// fed the same strokes and nudged back in line by the hub's tiles; bodies,
// foundries and scores come from the hub alone.
import { LIVE, OP, HURTS, makeBattle, unpackEvent, q } from './arena.js';
import { decodeTiles, unb64, applyTile, TS, TW } from './codec.js';
import { beginStroke, holdStroke } from './bend.js';
import { DT, W, H, RX } from './sim.js';
import { B, TECH, UNITS, UNIT_IDS } from './tuning.js';
import { clamp } from './util.js';

const cx = v => clamp(q(v), 0, W * 2 - 1), cy = v => clamp(q(v), 0, H * 2 - 1);

export class Mirror {
  constructor(seat, nameOf = () => '') {
    this.seat = seat; this.nameOf = nameOf; this.b = null; this.n = -1; this.me = -1;
    this.serial = 0; this.queue = []; this.evSeq = 0; this.inSeq = 0; this.tq = 0; this.wait = 0; this.wins = 0; this.acc = 0;
    this.cur = [W / 2, H / 2]; this.hard = 0;
  }

  apply(w) {
    if (!w?.pl) return false;
    let fresh = false;
    if (w.n !== this.n || !this.b) {
      fresh = true; this.n = w.n;
      this.build(w);
    }
    const b = this.b;
    this.hubTick = w.k;
    b.temple.hp = w.hp; b.score = w.sc; b.kills = w.kl; b.wave = w.wv; b.waveT = w.wt; b.limit = w.ln;
    b.harmony = w.hm; b.ascend = w.as / 10; b.combo = w.cb;
    this.wait = w.nx / 10; this.wins = w.wn;
    for (let r = 0; r < RX.length; r++) if (w.seen & (1 << r)) b.seen.add(r);

    // players
    const ids = new Set();
    for (const [pid, seat, x, y, chi, score, kills, ack, tech, away] of w.pl) {
      if (away && seat !== this.seat) continue;
      ids.add(pid);
      let p = b.players.get(pid);
      if (!p || p.seat !== seat) { if (p) b.players.delete(pid); p = b.addPlayer(pid, { slot: pid, bot: !seat }); p.seat = seat; p.x = x / 2; p.y = y / 2; p.name = this.nameOf(seat, pid); }
      p.score = score; p.kills = kills;
      if (seat === this.seat) {
        this.me = pid;
        if (fresh) this.serial = Math.max(this.serial, ack);
        this.queue = this.queue.filter(c => c[0] > ack);
        // Trust the hub's chi except while our own spending is in flight.
        if (!this.queue.length) p.chi = p.s ? p.chi + (chi - p.chi) * 0.5 : chi;
        else if (chi < p.chi - 25) p.chi = chi;
        if (p.s && !p.ending && tech < 0 && !this.queue.length && p.s.age > 0.8) this.stop(p);
      } else {
        p.chi = chi;
        if (!p.s) { p.gx = x / 2; p.gy = y / 2; }
        if (fresh && tech >= 0) this.start(p, tech, x / 2, y / 2);
        p.stech = tech;
      }
    }
    for (const id of [...b.players.keys()]) if (!ids.has(id)) b.players.delete(id);

    w.fg.forEach(([hp, max, plate, plates, ward, wardMax, heat, fl, hurt, resist], i) => {
      const f = b.forges[i]; if (!f) return;
      Object.assign(f, { hp, max, plate, plates, ward: ward / 10, wardMax, heat: heat / 10, chillMark: fl & 1 ? 1 : 0, hotMark: fl & 2 ? 1 : 0, purge: fl & 4 ? 1 : 0, blocked: fl & 8 ? 0.3 : 0, hurtBy: HURTS[hurt] || '', resist: HURTS[resist] || '', dead: hp <= 0 });
    });

    // units
    const old = new Map(b.units.map(u => [u.id, u])), next = [];
    for (const [id, k, X, Y, hp, fl, z] of w.un) {
      const kind = UNIT_IDS[k]; if (!kind) continue;
      let u = old.get(id); const x = X / 8, y = Y / 8;
      if (!u) { const d = UNITS[kind]; u = { id, k, kind, d, x, y, z: d.flies || 0, fx: -1, fy: 0, max: 100, kx: 0, ky: 0, vx: 0, vy: 0, vz: 0 }; const l = Math.hypot(b.temple.x - x, b.temple.y - y) || 1; u.fx = (b.temple.x - x) / l; u.fy = (b.temple.y - y) / l; }
      const dx = x - (u.gx ?? x), dy = y - (u.gy ?? y), l = Math.hypot(dx, dy);
      if (l > 0.05 && !(fl & 4)) { u.fx = dx / l; u.fy = dy / l; }
      u.gx = x; u.gy = y; u.hp = hp;
      u.frozen = fl & 1 ? 1 : 0; u.burn = fl & 2 ? 1 : 0; u.air = !!(fl & 4); u.swim = !!(fl & 8); u.state = (fl >> 4) & 3;
      u.hitT = fl & 64 ? 0.15 : 0; u.wet = fl & 128 ? 1 : 0; u.chill = fl & 256 ? 0.7 : 0;
      u.gz = z !== undefined ? z / 4 : u.d.flies || 0; if (u.d.flies) u.fall = z !== undefined;
      next.push(u);
    }
    b.units = next;

    // strokes of others
    for (const [seq, pid, code, X, Y] of w.in) {
      if (seq <= this.inSeq) continue;
      this.inSeq = seq;
      if (pid === this.me) continue;
      const p = b.players.get(pid); if (!p) continue;
      (p.inbox ||= []).push([code, X / 2, Y / 2]);
    }
    for (const p of b.players.values()) if (p.id !== this.me && p.s && p.stech < 0 && !p.inbox?.length) { p.stale = (p.stale || 0) + 1; if (p.stale > 5) this.stop(p); } else p.stale = 0;

    // vortices follow the hub
    const vs = [];
    for (const [id, X, Y, kind, life, o, big] of w.vx) {
      let v = b.sim.vortices.find(v => v.hid === id) || b.sim.vortices.find(v => v.hid === undefined && v.o === o);
      if (!v) v = b.sim.addVortex(X / 2, Y / 2, o, big ? B.ascendPower : 1);
      v.hid = id; v.kind = kind; v.pin = true; v.life = life / 10;
      if (!(o === this.me && v.held > 0)) { v.tx = X / 2; v.ty = Y / 2; if (Math.hypot(v.x - v.tx, v.y - v.ty) > 8) { v.x = v.tx; v.y = v.ty; } else { v.x += (v.tx - v.x) * 0.5; v.y += (v.ty - v.y) * 0.5; } }
      vs.push(v);
    }
    for (const v of b.sim.vortices) if (v.hid === undefined && v.o === this.me && (v.born ?? 0) > this.clock - 1) vs.push(v);
    b.sim.vortices = vs;

    // terrain
    if (w.tl && w.tq !== this.tq) {
      this.tq = w.tq;
      const bytes = unb64(w.tl), hard = this.clock < this.hard;
      if (bytes) decodeTiles(bytes, (t, raw) => {
        if (!hard && this.busy(t)) return;
        applyTile(b.sim, t, raw, hard);
      });
    }

    for (const [seq, ...a] of w.ev) {
      if (seq <= this.evSeq) continue;
      this.evSeq = seq;
      const e = unpackEvent(a); if (!e) continue;
      if (e.k === 'ping' && e.o === this.me) continue;
      if (e.k === 'over' || e.k === 'impact') continue;
      if (e.k === 'lob') { b.sim.throwRock(e.x, e.y, e.x2, e.y2, 1, -1, e.kind); continue; }
      if (e.k === 'leak') b.temple.hurt = 0.5;
      b.ev(e);
    }
    if (w.ov && !b.over) {
      const [won, why, stars, bonusHp, bonusTime] = w.ov;
      b.over = { won: !!won, why, stars, bonusHp, bonusTime, t: b.t, score: b.score };
      for (const p of b.players.values()) this.stop(p);
      if (!fresh) b.ev({ k: 'over', won: !!won, why });
    }
    return fresh;
  }

  // Leave ground alone while our own predicted stroke is still shaping it.
  busy(t) {
    const x = (t % TW) * TS + TS / 2, y = ((t / TW) | 0) * TS + TS / 2;
    return this.touch.some(c => Math.abs(c[0] - x) < 10 && Math.abs(c[1] - y) < 10);
  }

  build(w) {
    const b = this.b = makeBattle(w.sd, w.n, { length: w.ln });
    b.mirror = true; b.tick = w.k; b.t = w.k * DT;
    this.queue = []; this.touch = []; this.clock = 0; this.hard = w.k > 40 ? 4 : 0; this.seed = w.sd;
    this.evSeq = w.ev.length ? w.ev[w.ev.length - 1][0] : this.evSeq;
    this.inSeq = w.in.length ? w.in[w.in.length - 1][0] : this.inSeq;
    this.lastSent = null;
    b.press = (id, tech, x, y) => {
      const p = b.players.get(id); if (!p || b.over) return false;
      if (!b.canAfford(p, tech)) { b.ev({ k: 'refuse', o: id, why: 'chi' }); return false; }
      if (p.s) this.stop(p);
      const X = cx(x), Y = cy(y);
      this.send(tech, X, Y);
      if (b.ascend <= 0) p.chi = Math.max(0, p.chi - TECH[tech].tap * 0.8);
      this.start(p, tech, X / 2, Y / 2);
      return true;
    };
    b.move = (id, x, y) => { const p = b.players.get(id); this.cur = [x, y]; if (!p) return; p.tx = x; p.ty = y; if (!p.s) { p.x = x; p.y = y; } };
    b.release = id => {
      const p = b.players.get(id); if (!p?.s || p.ending) return;
      this.send(OP.UP, cx(p.tx), cy(p.ty)); p.ending = true; p.endT = 0;
    };
    b.tryAscend = () => { if (b.harmony < B.harmonyMax || b.ascend > 0 || b.over) return false; this.send(OP.ASCEND, 0, 0); return true; };
  }
  start(p, tech, x, y) {
    const b = this.b;
    if (p.s) this.stop(p);
    p.s = beginStroke(b.sim, tech, clamp(x, 1.5, W - 2.5), clamp(y, 1.5, H - 2.5), p.id, b.power);
    if (p.s.v) p.s.v.born = this.clock;
    p.x = p.tx = x; p.y = p.ty = y; p.ending = false; p.endT = 0;
    b.ev({ k: 'cast', o: p.id, tech, x, y, big: b.ascend > 0 });
  }
  stop(p) { if (!p.s) return; this.b.ev({ k: 'end', o: p.id, tech: p.s.tech, x: p.s.x, y: p.s.y }); p.s = null; p.ending = false; }
  send(code, X, Y) {
    const l = this.queue[this.queue.length - 1];
    // Coalesce path points that have not left yet when the queue backs up.
    if (code === OP.MOVE && l && l[1] === OP.MOVE && this.queue.length > 5) { l[2] = X; l[3] = Y; return; }
    if (this.queue.length >= 40) { if (code === OP.MOVE) return; this.queue.shift(); }
    this.queue.push([++this.serial, code, X, Y]);
  }
  ping(x, y) { this.send(OP.PING, cx(x), cy(y)); this.b.ev({ k: 'ping', x, y, o: this.me }); }
  next() { this.send(OP.NEXT, 0, 0); }
  // Every packet repeats what is still unacknowledged, so a packet the
  // transport coalesces away loses nothing. The hub applies each command once.
  packet() {
    const batch = this.queue.slice(0, LIVE.maxCmds);
    const n = batch.length ? batch[batch.length - 1][0] : this.serial;
    return { r: this.n, x: cx(this.cur[0]), y: cy(this.cur[1]), n, q: batch.map(c => [c[1], c[2], c[3]]) };
  }

  step(dt) {
    const b = this.b; if (!b) return;
    this.clock += dt; this.acc = Math.min(this.acc + dt, 0.25);
    const k = 1 - Math.exp(-14 * dt);
    for (const u of b.units) { u.x += (u.gx - u.x) * k; u.y += (u.gy - u.y) * k; u.z += (u.gz - u.z) * k; }
    for (const p of b.players.values()) if (p.id !== this.me && !p.s && p.gx !== undefined) { p.x += (p.gx - p.x) * k * 0.5; p.y += (p.gy - p.y) * k * 0.5; }
    if (b.over) this.wait = Math.max(0, this.wait - dt);
    while (this.acc >= DT) { this.acc -= DT; this.tick(); }
  }
  tick() {
    const b = this.b, sim = b.sim;
    if (b.over && (b.overT += DT) > 6) return;
    b.tick++; b.t = Math.max(b.t + DT, 0); if (Math.abs(b.t - this.hubTick * DT) > 1) b.t = this.hubTick * DT;
    b.temple.hurt = Math.max(0, b.temple.hurt - DT);
    if (b.ascend > 0) b.ascend = Math.max(0.01, b.ascend - DT);
    for (const f of b.forges) if (f.ward > 0) { f.ward = Math.max(0.01, f.ward - DT); if (f.purge && b.tick % 4 === 0) b.purge(f, DT * 4); }
    this.touch = this.touch.filter(c => c[2] > this.clock);
    for (const p of b.players.values()) {
      if (p.inbox?.length) {
        let n = p.inbox.length > 3 ? 3 : 1;
        while (n-- > 0 && p.inbox.length) {
          const [code, x, y] = p.inbox.shift();
          if (code < 8) { this.start(p, code, x, y); break; }
          if (code === OP.MOVE) { p.tx = x; p.ty = y; }
          else if (code === OP.UP && p.s) { p.tx = x; p.ty = y; holdStroke(sim, p.s, x, y, DT); this.stop(p); }
        }
      }
      if (!p.s) continue;
      const mine = p.id === this.me;
      if (mine) {
        if (b.tick % 2 === 0 && !p.ending) {
          const X = cx(p.tx), Y = cy(p.ty), key = X * 1000 + Y;
          if (key !== this.lastSent) { this.lastSent = key; this.send(OP.MOVE, X, Y); }
        }
        if (b.ascend <= 0) { p.chi -= TECH[p.s.tech].cost * 0.8 * DT; if (p.chi <= 0) { p.chi = 0; if (!p.ending) { this.send(OP.UP, cx(p.tx), cy(p.ty)); b.ev({ k: 'empty', o: p.id }); } this.stop(p); continue; } }
        if (b.tick % 3 === 0) this.touch.push([p.s.x, p.s.y, this.clock + 0.7]);
      }
      p.s.power = b.power;
      holdStroke(sim, p.s, p.tx, p.ty, DT);
      p.x = p.s.x; p.y = p.s.y;
      if (p.ending && ((p.endT += DT) > 0.6 || (p.s.age >= B.minStrokeS && Math.hypot(p.tx - p.s.x, p.ty - p.s.y) <= 1))) this.stop(p);
    }
    sim.step();
    sim.impacts.length = 0;
    for (const e of sim.events) if (e.k === 'impact') b.ev(e);
    sim.events.length = 0;
  }
}

// After a dropped connection, carry the same valley on locally.
export function adopt(arena, m) {
  const src = m.b; if (!src || src.over) return false;
  arena.seed = m.seed; arena.n = m.n - 1; arena.wins = m.wins;
  arena.open();
  const b = arena.b, sim = b.sim, o = src.sim;
  for (const k of ['h', 'w', 'ice', 'lava', 't', 'moist', 'veg', 'fire', 'snow', 'mat', 'scorch', 'vent', 'own']) sim[k].set(o[k]);
  b.t = src.t; b.tick = src.tick; b.score = src.score; b.kills = src.kills; b.wave = src.wave; b.waveT = Math.max(5, src.waveT);
  b.temple.hp = Math.max(1, src.temple.hp); b.harmony = src.harmony; b.seen = new Set(src.seen); b.carried = true;
  src.forges.forEach((f, i) => { const g = b.forges[i]; g.hp = f.dead ? 0 : Math.max(1, f.hp / f.max * g.max); g.dead = f.dead; g.plate = f.plate; g.plates = f.plates; g.ward = f.ward; g.wardMax = f.wardMax; g.resist = f.resist; });
  for (const u of src.units) { const v = b.spawn(u.kind, u.x, u.y); if (v) { v.hp = Math.max(1, v.max * u.hp / 100); v.age = 2; } }
  const me = src.players.get(m.me), mine = [...arena.seats.values()][0], p = mine && b.players.get(mine.pid);
  if (me && p) { p.score = me.score; p.kills = me.kills; p.chi = me.chi; p.x = me.x; p.y = me.y; }
  b.nav.build();
  return true;
}
