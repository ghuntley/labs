// Glue between the simulation and the referees in net.js. Pure, so tests can run it.
import { Actor } from './actor.js';
import { CAST, CLIPS } from './vocab.js';
import { NET, FLAG, ROSTER, PARTY, BRAWL, RUSH, party, brawl, rush, LocalHub, packPose, waveFoes, onionAt, claim, isBossWave } from './net.js';
import { clamp, damp, dist, dist2, hash, lerp, wrap, rng, turnTo, yawTo } from './math.js';

const CLIP_IDS = Object.keys(CLIPS), CLIP_IX = new Map(CLIP_IDS.map((c, i) => [c, i + 1]));
const LOOKS = Object.entries(CAST).flatMap(([id, d]) => d[3].map(c => `${id}:${c}`)), LOOK_IX = new Map(LOOKS.map((c, i) => [c, i]));
const NEAR = [[/slash|thrust|sword/, 'slash'], [/kick/, 'kick'], [/hit|hurt/, 'hit'], [/dodge/, 'dodge'], [/ko/, 'ko'], [/punch|attack|strike/, 'hook']];
const clipIx = c => CLIP_IX.get(c) || CLIP_IX.get(NEAR.find(([r]) => r.test(c))?.[1]) || 0;
export function poseOf(a) {
  if (!a) return packPose([]);
  const k = a.act; return packPose([a.pos[0] * 100, a.pos[1] * 100, a.pos[2] * 100, wrap(a.yaw) * 100, a.speed * 10, k ? clipIx(k.clip) : 0, (a.actSeq % 128) | (k?.hold ? 128 : 0), CLIP_IX.get(a.base) || 0, LOOK_IX.get(`${a.cast}:${a.costume}`) || 0]);
}
const flagsOf = (g, a) => (!a ? FLAG.HIDDEN : (a.alive ? 0 : FLAG.DOWN) | (g.cine ? FLAG.CINE : 0) | (a.visible ? 0 : FLAG.HIDDEN) | (a.grounded ? 0 : FLAG.AIR) | (a.sneak ? FLAG.SNEAK : 0));
const base = l => l.split(':')[0];

class Track {
  constructor() { this.buf = []; this.serial = -1; }
  push(t, p, f) { const l = this.buf[this.buf.length - 1]; if (l && t <= l.t) t = l.t + 1; this.buf.push({ t, p, f }); if (this.buf.length > 10) this.buf.shift(); }
  apply(a, at, dt) {
    const b = this.buf; if (!b.length) return;
    let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
    const B = b[i], A = b[Math.max(0, i - 1)], far = Math.hypot(B.p[0] - A.p[0], B.p[2] - A.p[2]) > 800, u = B.t > A.t && !far ? clamp((at - A.t) / (B.t - A.t)) : 1;
    const np = [0, 1, 2].map(k => lerp(A.p[k], B.p[k], u) / 100), dx = np[0] - a.pos[0], dz = np[2] - a.pos[2], d = Math.hypot(dx, dz);
    if (far || d > 8) a.teleported++; else if (d > 1e-4) a.moveDir = [dx / d, 0, dz / d];
    a.pos = np; a.yaw = A.p[3] / 100 + wrap((B.p[3] - A.p[3]) / 100) * u; a.speed = damp(a.speed, lerp(A.p[4], B.p[4], u) / 10, 12, dt || 1);
    const S = u > 0.5 ? B : A; a.grounded = !(S.f & FLAG.AIR); a.sneak = !!(S.f & FLAG.SNEAK); a.alive = !(S.f & FLAG.DOWN);
    a.base = CLIP_IDS[S.p[7] - 1] || 'idle';
    const serial = S.p[6] & 127, c = CLIP_IDS[S.p[5] - 1], hold = !!(S.p[6] & 128);
    if (serial !== this.serial) { const first = this.serial < 0; this.serial = serial; if (c && (!first || hold)) a.anim(c, { hold, from: first ? a.g.clip(c).dur : 0 }); }
    else if (!c && a.act?.hold) a.stopAnim();
  }
}
function ghost(g, id, look, name) { const a = new Actor(g, 'peer' + id, look, { name, mode: 'fixed', solid: false, team: 'peer' }); a.ctrl = () => true; a.remote = true; g.remotes.set(a.id, a); return a; }

class Session {
  constructor(mode, rules, on = {}) { Object.assign(this, { mode, rules, on, peers: new Map(), clock: 1000, live: false, seat: 1, sendT: 0, g: null, n: 0, batch: [], q: [] }); this.hub = new LocalHub(rules, (Math.random() * 1e6) | 0); this.w = this.hub.w; }
  bind(g, ch = 0) { this.unbind(); this.g = g; this.ch = ch; g.tap = e => this.note(e); this.bound?.(); }
  unbind() { if (!this.g) return; for (const p of this.peers.values()) this.drop(p); this.g.tap = this.g.rescue = null; this.g = null; }
  drop(p) { if (p.body) { p.body.removed = true; this.g?.remotes.delete(p.body.id); p.body = null; } }
  goLive(seat, w, prev) { this.goOffline(); Object.assign(this, { live: true, seat, w, n: prev?.n || 0, ack: prev?.n || 0, batch: [], q: [] }); if (prev?.c) this.c = Math.max(this.c, prev.c); if (prev?.o) this.o = Math.max(this.o, prev.o); this.adopt(w, true); }
  goOffline() { for (const p of this.peers.values()) this.drop(p); this.peers.clear(); const was = this.live; Object.assign(this, { live: false, seat: 1, batch: [], q: [] }); this.hub = new LocalHub(this.rules, (Math.random() * 1e6) | 0); this.w = this.hub.w; if (was) this.adopt(this.w, true); }
  sync(w, members, now, mine) {
    if (mine?.n !== undefined) this.ack = Math.max(this.ack || 0, mine.n);
    const seen = new Set();
    for (const m of members) {
      seen.add(m.seatId); let p = this.peers.get(m.seatId);
      if (!p) { this.peers.set(m.seatId, p = { id: m.seatId, name: m.name, seq: -1, track: new Track(), body: null }); this.on.join?.(p); }
      if (m.seq !== p.seq && m.state) { p.seq = m.seq; if (p.s && p.s.m !== m.state.m) p.track = new Track(); p.s = m.state; p.track.push(now, m.state.p, m.state.f); }
    }
    for (const [id, p] of this.peers) if (!seen.has(id)) { this.drop(p); this.peers.delete(id); this.on.leave?.(p); }
    this.w = w; this.adopt(w, false);
  }
  get count() { return this.peers.size + 1; }
  get left() { return this.w.until ? Math.max(0, (this.w.until - (this.now || 0)) / 1000) : 0; }
  name(id) { return +id === this.seat ? 'You' : this.peers.get(+id)?.name || 'A friend'; }
  // One batch in flight at a time, since motion samples may be coalesced.
  take(max) { if (this.q.length && (!this.live || this.ack >= this.n)) { this.batch = this.q.splice(0, max); this.n++; this.fresh = true; } return this.n; }
  update(dt, now, send) {
    this.clock += dt * 1000; if (!this.live) now = this.clock; this.now = now; if (!this.g || this.g.loading) return;
    if ((this.sendT -= dt) <= 0) { this.sendT = 0.1; const s = this.state(); if (s) { if (this.live) { if (send?.(s) === false && this.fresh) { this.q.unshift(...this.batch); this.batch = []; this.n--; } this.fresh = false; } else { this.hub.send(s, now); this.hub.tick(now); this.w = this.hub.w; this.adopt(this.w, false); } } }
    this.frame(dt, now - 120);
  }
  show(p, look, at, dt) { if (p.body && p.look !== look) this.drop(p); if (!p.body) { p.body = ghost(this.g, p.id, look, p.name); p.look = look; p.track.serial = -1; p.track.apply(p.body, at, 0); } p.track.apply(p.body, at, dt); }
  note() {}
  get bodies() { return [...this.peers.values()].filter(p => p.body).map(p => ({ target: p.body, label: p.name, peer: true })); }
}

export class PartySession extends Session {
  constructor(on) { super(PARTY, party, on); Object.assign(this, { c: 0, cf: 0, o: 0, powers: 0, powerT: 0, seen: {} }); }
  get key() { return this.ch * 32 + Math.min(31, this.g?.beat || 0); }
  get setKey() { return this.g?.setId ? hash(this.g.setId) % 2 ** 31 : 0; }
  get cheer() { return this.w.until ? 1 : clamp(this.w.spirit / this.w.goal); }
  partners() { return [...this.peers.values()].filter(p => p.s && p.s.k === this.key); }
  bound() {
    this.seen = {}; this.saved = -1; this.powerT = 0;
    this.g.rescue = a => { const g = this.g; if (!this.partners().length || this.saved === g.beat) return false; this.saved = g.beat; g.play.revive(a, 0.6); g.control('walk'); g.fx('sparkle', { actor: a, scale: 2 }); g.sfx('heal'); g.toast('A friend helped you back up!'); return true; };
  }
  note(e) {
    const g = this.g; let v = 0;
    if (e.type === 'ko' && e.src === g.player && e.target !== g.player) { v = 6; this.o = Math.min(NET.maxCount, this.o + 1); }
    else if (e.type === 'score') v = e.why === 'coin' ? 0.5 : e.why === 'qte' ? 4 : e.why === 'game' ? 8 : e.why === 'secret' ? 10 : e.why === 'hit' ? 0.5 : 0;
    else if (e.type === 'beatDone') v = 10;
    else if (e.type === 'beatReset') this.seen = null;
    if (v && !this.w.until) { this.cf += v; const n = Math.floor(this.cf); this.c = Math.min(NET.maxCount, this.c + n); this.cf -= n; }
    if (e.type === 'score' && this.powerT > 0 && e.why !== 'power' && e.n > 0) g.score(Math.ceil(e.n / 2), 'power');
  }
  state() { const g = this.g; return !g || g.state === 'idle' ? null : { k: this.key, m: this.setKey, p: poseOf(g.player), f: flagsOf(g, g.player), c: this.c, o: this.o }; }
  adopt(w, fresh) {
    if (fresh) { this.powers = w.powers; this.seen = null; return; }
    const g = this.g;
    if (w.powers > this.powers && g) { this.powerT = NET.powerMs / 1000; g.play?.heal(); if (g.play) g.play.power = 1; if (g.player) g.fx('sparkle', { actor: g.player, scale: 2 }); this.on.power?.(this.name(w.by)); }
    this.powers = w.powers; if (!g) return;
    const first = this.seen === null; if (first) this.seen = {};
    for (const id in w.seats) {
      if (+id === this.seat) continue; const s = w.seats[id]; if (s.k !== this.key) { delete this.seen[id]; continue; }
      const d = s.o - (this.seen[id] ?? 0); this.seen[id] = s.o;
      if (!first && d > 0) this.help(this.peers.get(+id));
    }
  }
  // A friend's knockout in the same scene bowls over one of your foes too.
  help(peer) {
    const g = this.g, e = g.play?.enc; if (!e || g.cine || e.spec?.until) return;
    const from = peer?.body || g.player; if (!from) return;
    const f = g.play.enemies.filter(f => !f.hpFloor && !f.invulnerable && !f.f?.passive && g.ui.boss?.actor !== f).sort((a, b) => dist(a.pos, from.pos) - dist(b.pos, from.pos))[0];
    if (f) { g.play.damage(f, f.maxHp * 0.5, peer?.body || null, { remote: true, heavy: true }); if (peer) this.on.feed?.(`${peer.name} lent a hand`); }
  }
  frame(dt, at) {
    const g = this.g;
    if (g.play) { if (this.powerT > 0) { this.powerT -= dt; g.play.boost = this.powerT > 0 ? { dmg: 1.5, taken: 0.6 } : { dmg: 1, taken: 1 }; } }
    for (const p of this.peers.values()) {
      const s = p.s;
      if (!(s && Math.floor(s.k / 32) === this.ch && s.m === this.setKey && !(s.f & (FLAG.HIDDEN | FLAG.CINE)) && !g.cine && g.player)) { this.drop(p); continue; }
      let look = LOOKS[s.p[8]] || ROSTER[0];
      if (base(look) === g.player.cast) { const alt = ROSTER.filter(r => base(r) !== g.player.cast && !g.actors.has(base(r))); const l = alt.length ? alt : ROSTER.filter(r => base(r) !== g.player.cast); look = l[p.id % l.length]; }
      this.show(p, look, at, dt);
    }
  }
}

class Arena extends Session {
  constructor(mode, rules, on, o = {}) { super(mode, rules, on); this.who = clamp(o.who | 0, 0, ROSTER.length - 1); this.place = o.place || { set: 'meadow', center: [0, 0, 0], radius: 14 }; this.round = -1; this.phase = -1; this.score = 0; }
  get look() { return ROSTER[this.who]; }
  spot(a, r) { const c = this.place.center, p = [c[0] + Math.sin(a) * r, c[1], c[2] + Math.cos(a) * r]; return [...(this.g ? this.g.world.spot(p, 0.5) : p), a + Math.PI]; }
  home() { return this.spot((this.seat % 6) * 1.047, 2.5); }
  chapter() { return { id: this.mode, mode: true, lines: {}, sets: [this.place.set], cast: [...ROSTER, ...(this.extras || [])], beats: [{ id: 'arena', title: 'Arena', set: this.place.set, stage: this.place.stage, run: async g => { g.hero(this.look, this.home(), { kit: this.kit, noFall: true }); this.enter(g); await g.task(() => false, { kind: 'arena', bot: () => this.bot?.(g) }); } }] }; }
  peersFrame(dt, at) { for (const p of this.peers.values()) if (p.s) this.show(p, LOOKS[p.s.p[8]] || ROSTER[1], at, dt); }
}

export class BrawlSession extends Arena {
  constructor(on, o) { super(BRAWL, brawl, on, o); Object.assign(this, { kit: 'fight', foes: [], queue: [], extras: ['pirate', 'knight:evil', 'knight:royal', 'witch', 'dwarf:evil', 'tree:plain', 'hook', 'cyclops', 'evilqueen', 'charming:stage'] }); }
  enter(g) { this.round = this.phase = -1; this.foes = []; this.queue = []; this.over = false; g.music('brawl', { level: 0.8 }); g.brawl({ external: true, foes: [], until: () => this.over, noFail: true, arena: true, coins: false, fallKills: false }); this.adopt(this.w, true); }
  state() { const g = this.g; if (!g?.player) return null; const m = new Map(); for (let i = 0; i < this.q.length; i += 2) m.set(this.q[i], (m.get(this.q[i]) || 0) + this.q[i + 1]); this.q = [...m].flatMap(([k, v]) => [k, clamp(Math.round(v), 1, 1000)]); const n = this.take(NET.maxHits * 2); return { r: this.w.r, p: poseOf(g.player), f: flagsOf(g, g.player), n, h: this.batch }; }
  clear() { for (const f of this.foes) if (f && !f.removed) { f.alive = false; f.remove(); } this.foes = []; this.queue = []; if (this.g) { this.g.ui.boss = null; this.g.ui.markers = []; } }
  spawn(i) {
    const g = this.g, d = this.defs[i], f = g.play.spawnFoe({ ...d, at: this.spot(i * 2.4 + this.w.wave, this.place.radius), id: `w${this.w.r}_${i}`, floor: 0.001 }, i);
    if (d.hpMul) f.maxHp = Math.round(f.maxHp * d.hpMul); if (d.boss) f.maxHp = Math.round(f.maxHp * (1 + 0.5 * (this.count - 1)));
    f.ix = i; f.hpFloor = Math.max(0.01, f.maxHp * 0.001); f.hp = Math.max(f.hpFloor, f.maxHp * this.w.foes[i] / NET.foeHp); this.foes[i] = f; g.play.enc?.list.push(f);
  }
  rise(frac = 1) { const g = this.g; g.play.revive(g.player, frac); g.control('walk'); g.fx('sparkle', { actor: g.player, scale: 1.5 }); }
  adopt(w, fresh) {
    const g = this.g; if (!g?.player) return;
    if (fresh) { this.clear(); this.round = this.phase = -1; this.q = []; if (!g.player.alive) this.rise(); }
    if (w.r !== this.round && w.ph === 1) {
      this.round = w.r; this.clear(); this.q = []; this.batch = [];
      if (!g.player.alive) { this.rise(); g.player.place(this.home()); } else g.play.heal(g.player.maxHp * 0.4);
      this.defs = waveFoes(w.seed, w.wave, w.foes.length); this.queue = this.defs.map((_, i) => i); this.admitT = 0;
      g.banner(`Wave ${w.wave + 1}`, isBossWave(w.wave) ? 'Here comes a big one!' : `${w.foes.length} troublemakers`, 2.2); g.sfx(isBossWave(w.wave) ? 'gong' : 'fanfare');
      g.music(isBossWave(w.wave) ? 'boss' : w.wave > 5 ? 'brawl_big' : 'brawl', { level: 0.9 });
    }
    if (w.r === this.round) w.foes.forEach((hp, i) => { const f = this.foes[i]; if (!f?.alive) return; if (hp <= 0) { f.hpFloor = 0; g.play.ko(f, f.mine ? g.player : null); } else { const want = f.maxHp * hp / NET.foeHp; if (want < f.hp - 0.5) f.hp = want; } });
    if (w.ph !== this.phase) {
      const was = this.phase; this.phase = w.ph;
      if (w.ph === 2) { this.score += 250 * (w.wave + 1); this.queue = []; g.banner('Wave cleared!', 'Catch your breath', 2.5); g.sfx('success'); g.objective(''); g.ui.markers = []; g.player.anim('celebrate'); this.on.wave?.(w.wave + 1); }
      if (w.ph === 3) { g.banner('Overrun!', `You reached wave ${w.wave + 1}`, 4); g.objective(''); g.ui.markers = []; g.sfx('fail'); this.on.over?.(this.score); }
      if (w.ph === 1 && was === 3) this.score = 0;
    }
  }
  note(e) {
    const g = this.g;
    if (e.type === 'hit' && e.target?.ix !== undefined && !e.remote && e.dmg > 0 && this.foes[e.target.ix] === e.target) { e.target.mine = true; this.q.push(e.target.ix, Math.max(1, e.dmg / e.target.maxHp * NET.foeHp)); this.score += Math.round(e.dmg); }
    if (e.type === 'ko' && e.target?.ix !== undefined) this.score += 100;
    if (e.type === 'ko' && e.target === g.player) { this.downT = 0; this.helpT = 0; g.objective(this.count > 1 ? 'You are down! A friend can help you up.' : ''); }
  }
  frame(dt, at) {
    const g = this.g, p = g.player; if (!p) return; this.peersFrame(dt, at);
    const fighting = this.w.ph === 1 && this.w.r === this.round;
    if (fighting && this.queue.length && (this.admitT -= dt) <= 0 && this.foes.filter(f => f?.alive).length < 5 + 2 * (this.count - 1)) { this.admitT = 0.7; const i = this.queue.shift(); if (this.w.foes[i] > 0) this.spawn(i); }
    for (const f of this.foes) if (f && !f.alive && fighting && this.w.foes[f.ix] > 0 && (f.pin = (f.pin || 0) + dt) > 0.5) { f.pin = 0; this.q.push(f.ix, 1000); }
    for (const f of this.foes) if (f?.alive) { if (f.hp <= f.hpFloor + 0.01 && (f.pin = (f.pin || 0) + dt) > 0.4) { f.pin = 0; this.q.push(f.ix, 200); } if (dist2(f.pos, this.place.center) > this.place.radius * 3) f.place(this.spot(f.ix, this.place.radius)); }
    const peers = [...this.peers.values()].filter(q => q.body), fallen = peers.filter(q => q.s.f & FLAG.DOWN); let meter = null;
    if (fighting && !p.alive && this.count > 1) {
      this.downT += dt; const near = peers.some(q => !(q.s.f & FLAG.DOWN) && dist2(q.body.pos, p.pos) < 3); this.helpT = near ? this.helpT + dt : 0;
      if (this.helpT) meter = ['Getting up', this.helpT / 2]; if (this.helpT > 2 || this.downT > 20) { this.rise(0.6); meter = null; }
    } else if (fighting && p.alive) {
      const q = fallen.find(q => dist2(q.body.pos, p.pos) < 3); this.helpT = q ? (this.helpT || 0) + dt : 0; if (q) meter = [`Helping ${q.name}`, this.helpT / 2];
      const left = this.w.foes.filter(v => v > 0).length; g.ui.objective = `Wave ${this.w.wave + 1}: ${left} left`;
      g.ui.markers = [...fallen.map(q => ({ target: q.body, label: `Help ${q.name}` })), ...(left <= 2 ? this.foes.filter(f => f?.alive).map(f => ({ target: f })) : [])];
    }
    if (meter) g.meter(...meter); else g.ui.meter = null;
    g.ui.timer = this.w.ph >= 2 ? { left: this.left, label: this.w.ph === 2 ? 'Next wave' : 'Again in' } : null;
  }
}

export class RushSession extends Arena {
  constructor(on, o) { super(RUSH, rush, on, o); Object.assign(this, { kit: 'explore', items: [], bots: [], rand: rng(11) }); }
  enter(g) { this.round = this.phase = -1; this.items = []; this.bots = []; g.music('party', { level: 0.8 }); this.adopt(this.w, true); }
  state() { const g = this.g; if (!g?.player) return null; const n = this.take(8); return { r: this.w.r, p: poseOf(g.player), f: flagsOf(g, g.player), n, g: this.batch }; }
  where(i) { const [a, r, h, gold] = onionAt(this.w.seed, this.w.r, i, this.w.gen[i]), p = this.spot(a, r * this.place.radius); return { pos: [p[0], p[1] + 0.9 + (h > 0.5 ? 1.3 : 0), p[2]], gold }; }
  clearItems() { for (const it of this.items) if (it) this.g?.pickups.delete(it.id); this.items = []; }
  adopt(w, fresh) {
    const g = this.g; if (!g?.player) return;
    if (fresh) { this.clearItems(); this.round = this.phase = -1; this.q = []; }
    // Computer rivals keep a lonely player company.
    const want = Math.max(0, 3 - this.count);
    while (this.bots.length > want) this.bots.pop().a.remove();
    while (this.bots.length < want) { const k = this.bots.length, look = ROSTER[(this.who + 1 + k) % ROSTER.length], a = g.spawn('rival' + k, look, this.spot(k * 2 + 1, 4), { mode: 'fixed' }); a.ctrl = () => true; this.bots.push({ a, s: 0, t: null, wait: 0, v: 4.6 + k * 0.5 }); }
    if (w.r !== this.round && w.ph) { this.round = w.r; this.clearItems(); this.q = []; this.batch = []; this.score = 0; g.player.place(this.home()); for (const b of this.bots) { b.s = 0; b.t = null; b.a.place(this.spot(this.rand() * 6, 4)); } }
    if (w.ph >= 2) this.score = w.seats[this.seat]?.s || 0;
    if (w.ph !== this.phase) {
      this.phase = w.ph;
      if (w.ph === 1) { g.control('none'); g.banner('Onion Rush', 'Grab more onions than anyone else', 3); g.sfx('drumroll'); }
      if (w.ph === 2) { g.control('walk'); g.banner('Go!', '', 1.2); g.sfx('go'); g.objective('Collect onions. Big golden ones are worth 5.'); }
      if (w.ph === 3) { this.clearItems(); g.objective(''); const t = this.table(), won = t[0]?.me; g.banner(won ? 'You win!' : `${t[0]?.name} wins`, `You gathered ${this.score}`, 5); g.sfx(won ? 'tada' : 'success'); g.player.anim(won ? 'celebrate' : 'shrug'); this.on.over?.(this.score); }
    }
  }
  bot(g) { const p = g.player; if (!p || this.w.ph !== 2) return; const it = this.items.filter(i => i && !i.got).sort((a, b) => dist2(a.pos, p.pos) - dist2(b.pos, p.pos))[0]; if (it) { if (this.bt?.m !== it) this.bt = { m: it }; g.botWalk(it.pos, this.bt); } }
  table() { return [...Object.entries(this.w.seats).map(([id, s]) => ({ name: this.name(id), s: s.s, me: +id === this.seat })), ...this.bots.map(b => ({ name: b.a.name, s: b.s }))].sort((a, b) => b.s - a.s); }
  frame(dt, at) {
    const g = this.g, w = this.w, p = g.player; if (!p) return; this.peersFrame(dt, at);
    g.ui.timer = w.ph ? { left: this.left, label: w.ph === 1 ? 'Ready' : w.ph === 3 ? 'Next round' : '' } : null;
    if (w.ph !== 2) { for (const b of this.bots) b.a.speed = 0; return; }
    for (let i = 0; i < NET.onions; i++) {
      let it = this.items[i];
      if (it && it.gen !== w.gen[i]) { g.pickups.delete(it.id); it = this.items[i] = null; }
      if (it?.got && (it.wait += dt) > 1.5) it = this.items[i] = null;
      if (!it && this.now >= w.at[i]) { const o = this.where(i), gen = w.gen[i]; this.items[i] = g.pickup(o.pos, { id: 'on' + i, kind: 'onion', model: 'secret', pos: o.pos, scale: o.gold ? 1.5 : 0.9, value: 0, gen, wait: 0, magnet: 1.5, sfx: o.gold ? 'secret' : 'coin', onGet: () => { this.q.push(i, gen); this.sendT = 0; } }); }
    }
    for (const b of this.bots) {
      const a = b.a; if ((b.wait -= dt) > 0) { a.speed = 0; continue; }
      if (b.t === null || !this.items[b.t] || this.items[b.t].got) { let best = 1e9; b.t = null; this.items.forEach((it, i) => { if (it && !it.got && !this.bots.some(o => o !== b && o.t === i)) { const d = dist2(it.pos, a.pos) + this.rand() * 6; if (d < best) { best = d; b.t = i; } } }); }
      const it = this.items[b.t]; if (!it) { a.speed = 0; continue; }
      const d = dist2(it.pos, a.pos), y = yawTo(a.pos, it.pos); a.yaw = turnTo(a.yaw, y, 10 * dt); a.speed = b.v; a.moveDir = [Math.sin(y), 0, Math.cos(y)];
      const s = Math.min(d, b.v * dt); a.pos = [a.pos[0] + Math.sin(y) * s, a.pos[1], a.pos[2] + Math.cos(y) * s]; a.pos[1] = damp(a.pos[1], g.world.ground(a.pos[0], a.pos[1] + 1, a.pos[2])?.y ?? a.pos[1], 15, dt);
      if (d < 1) { if (!this.live) b.s += claim(this.hub.w, b.t, it.gen, this.now); else { b.s += 1; g.pickups.delete(it.id); it.got = true; it.wait = -3; } b.t = null; b.wait = 0.6 + this.rand(); }
    }
  }
}
