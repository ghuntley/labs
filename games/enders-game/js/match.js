// Matches outside the story: a Battle Room skirmish and a shared command simulation.
// Both start at once against or beside computer soldiers and join other players when they arrive.
import { Game } from './sim.js';
import { NET, LAYOUTS, FLAG, encodeMatch, encodeJeesh, packBot, unpackBot, packGroup, unpackGroup } from './net.js';
import { T } from './tuning.js';
import { clamp, damp, lerp } from './util.js';

export const MATCHES = {
  skirmish: { title: 'Battle Room skirmish', kicker: 'Battle School', set: 'battle', look: 'default', music: 'battle', engine: 'battle', m: 'skirmish', tip: 'Freeze the other army. First to 25 wins.' },
  jeesh: { title: 'Fleet command', kicker: 'Command School', set: 'sim', look: 'default', music: 'fleet', engine: 'fleet', m: 'coop', tip: 'Hold off five waves together. Each commander leads a squadron.' },
};
const KINDS = ['swarm', 'mass', 'flank', 'spread', 'hold'];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function matchScene(kind, round = 1, o = {}) {
  const M = MATCHES[kind], cfg = { m: M.m, ...o };
  return { id: kind, key: kind, match: kind, title: M.title, set: M.set, look: M.look, music: M.music, i: 0, ci: -1, si: 0, ch: { n: 0, title: M.kicker, scenes: [] },
    opt: kind === 'jeesh' ? { vision: true } : {}, play: { who: 'ender', model: 'flashdragon', at: 'a' }, cast: [],
    steps: [{ k: 'game', id: `${kind}${round}`, engine: M.engine, title: M.title, tip: M.tip, cfg, cues: [], asks: [] }] };
}

class Base {
  constructor(kind, on = {}, o = {}) { this.kind = kind; this.on = on; this.o = o; this.round = 0; this.link = null; this.seat = 0; this.host = true; this.w = null; this.ended = false; this.local = 1; }
  make(cfg) {
    const g = new Game(matchScene(this.kind, this.w ? this.w.round : this.local, cfg), { quick: this.o.quick || 1, difficulty: 'normal' });
    this.g = g; this.G = g.game; this.ended = false;
    return g;
  }
  get live() { return !!this.link; }
  get mirror() { return this.live && !this.host; }
  now() { return this.link.client.now(); }
  sync(link, w, prev, first) {
    this.link = link; this.seat = link.seat; this.w = w;
    const was = this.host; this.host = w.host === this.seat;
    if (first) this.baseline(prev || {});
    const me = w.seats.find(p => p.seatId === this.seat); if (!me) return;
    if (first || w.round !== this.round) { this.round = w.round; this.begin(me, w); this.on.round?.(this.g); }
    else if (was !== this.host) this.handover();
    this.apply(me, w);
    if (w.over && !this.ended) { this.ended = true; this.close(w); }
  }
  // The connection is gone: carry on alone from here.
  drop() {
    if (!this.link) return;
    this.link = null; this.w = null; this.host = true; this.round = 0; this.seat = 0;
    this.release();
  }
  handover() {}
  // Ends the local round so the result can be shown.
  end() { if (this.g.game && this.g.phase === 'intro') this.g.phase = 'play'; }
}

// ------------------------------------------------------------------ skirmish
export class Skirmish extends Base {
  constructor(on, o) { super('skirmish', on, o); this.n = { m: 0, d: 0, b: 0, i: 0, j: 0, c: 0, o: [] }; this.make({ over: { stars: LAYOUTS[(o?.layout ?? Math.floor(Math.random() * 4)) % 4] } }); }
  baseline(s) { this.n = { m: 0, d: s.d || 0, b: 0, i: s.i || 0, j: s.j || 0, c: 0, o: [] }; }
  begin(me, w) {
    this.make({ over: { stars: LAYOUTS[w.layout] || 'grid', allies: 0, foes: 0 } });
    const G = this.G; this.n.m = w.round; this.n.b = this.n.c = 0;
    G.live = this; G.me.side = me.side; G.me.seat = this.seat; G.me.army = me.side ? G.M.foe : G.M.army;
    G.respawn(G.me); G.place();
    this.bots = Array.from({ length: NET.bots }, (_, i) => { const u = G.unit(i % 2, 0, 0, 0, { bot: i, gone: true, remote: !this.host }); G.respawn(u); u.mercy = 0; return u; });
    this.humans = new Map();
    G.t = Math.max(0, NET.matchS - (w.end - this.now()) / 1000);
  }
  handover() {
    for (const u of this.bots) { u.remote = !this.host; u.tgt = null; u.fire = u.wind = 0; u.hop = 0; u.rest = 1; if (u.out) u.outT = T.thawS; }
  }
  apply(me, w) {
    const G = this.G;
    for (const side of [0, 1]) if (w.score[side] > G.score[side]) G.emit('point', { side });
    G.score = w.score.slice();
    if (me.kills > G.kills) { const n = me.kills - G.kills; G.kills = me.kills; G.good(T.scoreFreeze * n, '', false); G.emit('froze', { u: this.lastTarget || G.me, mine: true, streak: G.streak }); }
    const seen = new Set();
    for (const p of w.seats) {
      const pr = this.link.peers.get(p.seatId);
      if (!p.on || p.seatId === this.seat || !pr || pr.scene !== w.round) continue;
      seen.add(p.seatId);
      let u = this.humans.get(p.seatId);
      if (!u) { u = G.unit(p.side, pr.x, pr.y, pr.z, { remote: true, seat: p.seatId, name: pr.name, pr }); u.yaw = pr.yaw; this.humans.set(p.seatId, u); }
      u.pr = pr;
      const out = !!(pr.f & FLAG.out);
      if (out && !u.out && (this.lastTarget !== u)) G.emit('froze', { u, mine: false, ally: u.side === G.me.side });
      if (out !== u.out && !out) { u.x = pr.x; u.y = pr.y; u.z = pr.z; }
      u.out = out; u.hp = pr.hp; u.firing = !!(pr.f & FLAG.fire); u.guard = !!(pr.f & FLAG.shield);
    }
    for (const [id, u] of this.humans) if (!seen.has(id)) { u.gone = true; this.humans.delete(id); G.units = G.units.filter(x => x !== u); if (G.lock === u) G.lock = null; }
    for (const u of this.humans.values()) { const t = u.pr.t; u.tgt = u.firing ? this.byRef(t) : null; u.fire = u.tgt ? 1 : 0; }
    if (this.host) {
      const n = [0, 0]; for (const p of w.seats) if (p.on) n[p.side]++;
      for (const u of this.bots) {
        const want = (u.bot >> 1) < 3 - n[u.side];
        if (want && u.gone) { u.gone = false; G.respawn(u); } else if (!want && !u.gone) { u.gone = true; if (G.lock === u) G.lock = null; }
      }
    } else {
      const h = this.link.peers.get(w.host);
      if (h && h.scene === w.round) h.o.forEach((v, i) => {
        const u = this.bots[i]; if (!u) return; const b = unpackBot(v);
        if (b.st === 2) { u.gone = true; return; }
        if (u.gone || (u.out && b.st !== 1)) { u.x = b.x; u.y = b.y; u.z = b.z; u.yaw = b.yaw; }
        if (b.st === 1 && !u.out && !u.gone && this.lastTarget !== u) G.emit('froze', { u, mine: false, ally: u.side === G.me.side });
        u.gone = false; u.out = b.st === 1; u.net = b; u.tgt = b.st >= 3 ? this.bySlot(b.st - 3) : null; u.fire = u.tgt ? 1 : 0;
      });
    }
  }
  byRef(t) { return !t ? null : t < 0 ? this.bots[-t - 1] || null : t === this.seat ? this.G.me : this.humans.get(t) || null; }
  slotOf(u) { if (!u) return -1; if (u.bot !== undefined) return 8 + u.bot; return this.w.seats.findIndex(p => p.seatId === u.seat); }
  bySlot(i) { if (i >= 8) return this.bots[i - 8] || null; const p = this.w.seats[i]; return p ? this.byRef(p.seatId) : null; }

  point(side, by, u) {
    if (u.me) { this.n.d++; this.n.b = by?.seat || 0; }
    else if (this.host) { if (side) this.n.j++; else this.n.i++; this.n.c = by?.seat || 0; if (by?.me) this.lastTarget = u; }
    this.link?.flush();
  }
  follow(u, dt) {
    const s = u.pr || u.net; if (!s) return;
    u.hitT = (u.hitT ?? 9) + dt;
    const k = u.pr ? 30 : 8, x = damp(u.x, s.x, k, dt), y = damp(u.y, s.y, k, dt), z = damp(u.z, s.z, k, dt);
    if (dt > 0) { u.vx = damp(u.vx, (x - u.x) / dt, 8, dt); u.vy = damp(u.vy, (y - u.y) / dt, 8, dt); u.vz = damp(u.vz, (z - u.z) / dt, 8, dt); }
    u.x = x; u.y = y; u.z = z;
    if (u.pr) { u.yaw = s.yaw; u.pitch = s.pitch || 0; } else if (u.tgt) this.G.face(u, u.tgt, dt); else u.yaw = s.yaw;
  }
  step(dt) {
    const G = this.G, me = G.me;
    if (G.lock) this.lastTarget = G.lock;
    G.t = clamp(NET.matchS - (this.w.end - this.now()) / 1000, 0, NET.matchS);
    for (const u of G.units) {
      if (!u.remote || u.gone || u.out || !u.tgt || u.tgt.out || u.tgt.gone) continue;
      const t = u.tgt, d = dist(u, t);
      if (u.seat) {
        const need = lerp(T.freezeNearS, T.freezeFarS, clamp(d / T.beamRangeM, 0, 1)) * T.matchFreezeK;
        if (t === me) G.hurt(T.matchHurtPerS * dt / need * 1.4, u);
        else if (this.host && !t.remote) G.damage(t, dt / need, u);
      } else if (t === me) G.hurt(T.hurtPerS * G.skill * T.matchBotHurtK * dt, u);
    }
  }
  encode() {
    if (!this.w || !this.G.live) return null;
    this.n.o = this.host ? this.bots.map(u => { const s = u.fire > 0 && u.tgt ? this.slotOf(u.tgt) : -1; return packBot(u.x, u.y, u.z, u.yaw, u.gone ? 2 : u.out ? 1 : s >= 0 ? 3 + s : 0); }) : [];
    return encodeMatch(this.G, this.n);
  }
  close() { this.end(); this.G.finishMatch(); }
  release() {
    const G = this.G; if (!G.live) return;
    for (const u of this.humans.values()) u.gone = true;
    G.units = G.units.filter(u => !u.seat || u.me); this.humans.clear(); G.lock = null; G.live = null;
    for (const u of this.bots) { u.remote = false; u.tgt = null; u.fire = u.wind = 0; u.hop = 0; if (u.gone) { u.gone = false; G.respawn(u); } if (u.out) u.outT = T.thawS; }
  }
}

// ------------------------------------------------------------------ shared command
export class Jeesh extends Base {
  constructor(on, o) { super('jeesh', on, o); this.n = this.blank(); this.make({ seed: o?.seed ?? Math.floor(Math.random() * 1e5) }); }
  blank(s = {}) { return { m: 0, q: 0, x: 0, z: 30, t: 0, n: s.n || 0, f: s.f || 0, s: s.s || 0, d: s.d || 0, u: 0, v: 0, w: 0, e: 0, o: [] }; }
  baseline(s) { this.n = this.blank(s); }
  begin(me, w) {
    this.make({ seed: w.seed });
    const G = this.G; G.live = this; this.q = me.q;
    Object.assign(this.n, { m: w.round, q: me.q, x: G.squads[me.q].x, z: 30, t: 0, w: 0, e: 0, o: [] });
    this.seen = new Map(); this.snap = null; this.gid = 0; this.fresh = true;
    if (w.wave > 0) { G.wave = w.wave; if (this.host) G.wave = w.wave - 1; }
    if (!this.host) G.sel = me.q;
  }
  handover() { if (this.host) { for (const G of this.G.groups) { G.hx = G.x; G.hz = G.z; } this.seen.clear(); this.G.sel = -1; } else this.G.sel = this.q; }
  tag(G) { if (G.nid === undefined) G.nid = (this.gid = (this.gid + 1) % 64); return G.nid; }
  group(nid) { return this.G.groups.find(G => G.nid === nid && G.ships.length) || null; }

  apply(me, w) {
    const G = this.G;
    for (const q of G.squads) { const p = w.seats.find(s => s.on && s.q === q.i); q.owner = p ? p.seatId : 0; q.pilot = p && p.seatId !== this.seat ? this.link.peers.get(p.seatId)?.name || '' : ''; }
    if (this.host) {
      for (const p of w.seats) {
        const r = this.link.peers.get(p.seatId)?.raw; if (!r || r.m !== w.round) continue;
        const q = G.squads[p.q], a = this.seen.get(p.seatId);
        this.seen.set(p.seatId, r);
        if (!a) continue; // the first sample is a baseline
        if (r.n > a.n && q.ships.length) { q.gx = r.x / 10; q.gz = r.z / 10; q.target = r.t ? this.group(r.t - 1) : null; q.off = 0; }
        if (r.f > a.f) { q.focus = T.focusS; G.emit('ability', { a: 'focus' }); }
        if (r.s > a.s) { q.scatter = T.scatterS; G.emit('ability', { a: 'scatter' }); }
        if (r.d > a.d) { const c = G.chainFrom(r.u / 10, r.v / 10), from = q.ships.length ? q : G.alive[0]; if (c.length && from) G.launch(from, c[0]); }
      }
    } else {
      const r = this.link.peers.get(w.host)?.raw;
      if (r && r.m === w.round && r.o.length >= 4 && r !== this.snap) this.take(r);
    }
  }
  // Bring the mirrored field in line with the host's report.
  take(r) {
    const G = this.G, first = this.fresh; this.snap = r; this.fresh = false;
    if (r.w > G.wave) { if (G.wave > 0) G.good(200, `Wave ${G.wave} held`); G.wave = r.w; G.emit('wave', { n: r.w }); }
    r.o.slice(0, 4).forEach((v, i) => {
      const s = unpackGroup(v), q = G.squads[i]; q.net = s;
      if (first || !q.ships.length) { q.x = q.gx = s.x; q.z = q.gz = s.z; }
      while (q.ships.length > s.n) G.kill(q.ships.pop());
      while (q.ships.length < s.n) G.reinforce(q);
      if (!q.ships.length && G.sel === i) G.sel = -1;
      if (q.ships.length && i === this.q && G.sel !== i) G.sel = i;
      if (i !== this.q) { q.focus = s.tag & 1 ? 1 : 0; q.scatter = s.tag & 2 ? 1 : 0; }
    });
    const live = new Set();
    for (const v of r.o.slice(4)) {
      const s = unpackGroup(v); let E = this.group(s.id);
      if (!E) { E = G.group(s.x, s.z, s.n, KINDS[s.tag] || 'swarm'); E.nid = s.id; this.gid = Math.max(this.gid, s.id); }
      E.net = s; live.add(E);
      while (E.ships.length > s.n) G.kill(E.ships.splice(Math.floor(Math.random() * E.ships.length), 1)[0]);
    }
    for (const E of G.groups) if (!live.has(E)) for (const s of E.ships) G.kill(s);
  }
  follow(dt) {
    const G = this.G;
    for (const q of G.squads) {
      const s = q.net; if (!s || !q.ships.length) continue;
      const d = Math.hypot(s.x - q.x, s.z - q.z);
      if (q.i !== this.q) { q.gx = s.x; q.gz = s.z; q.target = null; }
      else if (d > 8) { q.x = damp(q.x, s.x, 2, dt); q.z = damp(q.z, s.z, 2, dt); }
      else if (Math.hypot(q.gx - q.x, q.gz - q.z) < 1 && !q.target && d > 1.5) { q.x = damp(q.x, s.x, 1, dt); q.z = damp(q.z, s.z, 1, dt); }
    }
    for (const E of G.groups) if (E.net) { E.x = damp(E.x, E.net.x, 4, dt); E.z = damp(E.z, E.net.z, 4, dt); }
  }
  order(list) {
    if (this.host) return;
    const q = list.find(q => q.i === this.q); if (!q) return;
    this.n.n++; this.n.x = q.gx; this.n.z = q.gz; this.n.t = q.target ? q.target.nid + 1 : 0; this.link.flush();
  }
  ability(a) { if (this.host) return; if (a === 'focus') this.n.f++; else if (a === 'scatter') this.n.s++; this.link.flush(); }
  doctor(x, z) { if (this.host) return; this.n.d++; this.n.u = x; this.n.v = z; this.link.flush(); }
  encode() {
    if (!this.w || !this.G.live) return null;
    const G = this.G, n = this.n;
    if (this.host) {
      n.w = Math.min(G.wave, this.w.wave + 1); n.e = G.result ? (G.result.won ? 1 : 2) : 0;
      n.o = [...G.squads.map(q => packGroup(q.x, q.z, q.ships.length, (q.focus > 0 ? 1 : 0) | (q.scatter > 0 ? 2 : 0))),
        ...G.groups.slice(0, NET.groups).map(E => packGroup(E.x, E.z, E.ships.length, Math.max(0, KINDS.indexOf(E.kind)), this.tag(E)))];
    } else { n.o = []; n.w = 0; n.e = 0; }
    return encodeJeesh(n);
  }
  close(w) { this.end(); this.G.wave = Math.max(this.G.wave, w.wave); this.G.finishWaves(w.won); }
  release() { const G = this.G; if (!G.live) return; G.live = null; G.sel = -1; for (const q of G.squads) { q.owner = 0; q.pilot = ''; } if (G.wave > 0 && !G.groups.length && !G.over) G.wave--; }
}

export const makeMatch = (kind, on, o) => (kind === 'jeesh' ? new Jeesh(on, o) : new Skirmish(on, o));
