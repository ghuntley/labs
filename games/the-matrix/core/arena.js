// Glue between the simulation and the referees in net.js. Pure, so it runs in tests.
import { Actor } from './actor.js';
import { CAST, CLIPS } from './vocab.js';
import { NET, FLAG, ROSTER, LINK, SPAR, SIEGE, link, spar, siege, LocalHub, packPose, waveFoes, isBoss } from './net.js';
import { clamp, damp, dist, hash, lerp, wrap } from './util.js';

export const CLIP_IDS = Object.keys(CLIPS);
const CLIP_IX = new Map(CLIP_IDS.map((c, i) => [c, i + 1]));
export const LOOKS_IX = Object.entries(CAST).flatMap(([id, d]) => d[3].map(c => `${id}:${c}`));
const LOOK_IX = new Map(LOOKS_IX.map((c, i) => [c, i]));
const clipIx = c => CLIP_IX.get(c) || 0;

export function poseOf(a) {
  if (!a) return packPose([]);
  return packPose([a.pos[0] * 100, a.pos[1] * 100, a.pos[2] * 100, wrap(a.yaw) * 100, (a.speed || 0) * 10, a.act ? clipIx(a.act.clip) : 0, (a.actSeq || 0) % 256, clipIx(a.base), LOOK_IX.get(`${a.cast}:${a.costume}`) || 0]);
}
export const flagsOf = (g, a) => (!a ? FLAG.HIDDEN : (a.alive ? 0 : FLAG.DOWN) | (g.cine ? FLAG.CINE : 0) | (a.visible ? 0 : FLAG.HIDDEN) | (g.scale < 0.8 ? FLAG.FOCUS : 0) | (a.grounded ? 0 : FLAG.AIR) | (a.crouch ? FLAG.CROUCH : 0));

// ---------------------------------------------------------------- tolerant combat access
export const C = {
  foes: g => (g.combat?.enemies || []).filter(f => f && f.alive),
  hurt(g, t, n, src) { if (t?.alive && n > 0) g.combat.damage(t, n, src, { remote: true }); },
  kill(g, t, src) { if (!t?.alive) return; t.hpFloor = 0; t.invulnerable = false; t.hp = 0; g.combat.kill(t, src); },
  revive(g, a, frac = 1) {
    if (g.combat.revive) g.combat.revive(a, frac);
    a.alive = true; a.hp = Math.max(1, a.maxHp * frac); a.ragdoll = null; a.stopAnim();
    if (a === g.player) { g.control('walk'); g.grade({ desat: 0, damage: 0 }); }
  },
  boost(g, dmg = 1, taken = 1) { g.combat.boost = { dmg, taken }; },
  heal(g, frac = 1) { const p = g.player; if (p?.alive) { if (g.combat.heal) g.combat.heal(p.maxHp * frac); else p.hp = Math.min(p.maxHp, p.hp + p.maxHp * frac); } },
};

// ---------------------------------------------------------------- remote bodies
export class Track {
  constructor() { this.buf = []; this.serial = -1; }
  push(t, p, f) { const l = this.buf[this.buf.length - 1]; if (l && t <= l.t) t = l.t + 1; this.buf.push({ t, p, f }); if (this.buf.length > 10) this.buf.shift(); }
  get last() { return this.buf[this.buf.length - 1]; }
  apply(a, at, dt) {
    const b = this.buf; if (!b.length) return;
    let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
    const B = b[i], A = b[Math.max(0, i - 1)];
    const far = Math.hypot(B.p[0] - A.p[0], B.p[2] - A.p[2]) > 800;
    const u = B.t > A.t && !far ? clamp((at - A.t) / (B.t - A.t), 0, 1) : 1;
    const np = [0, 1, 2].map(k => lerp(A.p[k], B.p[k], u) / 100);
    const dx = np[0] - a.pos[0], dz = np[2] - a.pos[2], d = Math.hypot(dx, dz);
    if (far || d > 8) a.teleported = (a.teleported || 0) + 1;
    else if (d > 1e-4) a.moveDir = [dx / d, 0, dz / d];
    a.pos = np; a.yaw = A.p[3] / 100 + wrap((B.p[3] - A.p[3]) / 100) * u;
    a.speed = damp(a.speed, lerp(A.p[4], B.p[4], u) / 10, 12, dt || 1);
    a.vel = [a.moveDir[0] * a.speed, 0, a.moveDir[2] * a.speed];
    const S = u > 0.5 ? B : A;
    a.grounded = !(S.f & FLAG.AIR); a.crouch = !!(S.f & FLAG.CROUCH);
    if (S.p[7]) a.base = CLIP_IDS[S.p[7] - 1] || 'idle';
    if (S.p[6] !== this.serial) { const first = this.serial < 0; this.serial = S.p[6]; const c = CLIP_IDS[S.p[5] - 1]; if (c && !first) a.anim(c); }
  }
}
function ghost(g, id, look, name) {
  const a = new Actor(g, 'peer' + id, look, { name, mode: 'fixed', solid: false, team: 'peer' });
  a.ctrl = () => true; a.remote = true; g.remotes.set(a.id, a); return a;
}
function unghost(g, a) { if (a && g) { a.removed = true; g.remotes.delete(a.id); } }

// Batches outgoing hits until the next send.
class Outbox {
  constructor() { this.q = new Map(); this.n = 0; this.h = []; }
  add(k, v) { if (v > 0) this.q.set(k, (this.q.get(k) || 0) + v); }
  // One batch in flight: the next waits until the hub has echoed this one.
  take(wait) {
    if (wait && this.n > (this.ack ?? this.n) && (this.age = (this.age || 0) + 1) < 6) return { n: this.n, h: this.h };
    this.age = 0;
    if (!this.q.size) return { n: this.n, h: this.h };
    const h = [];
    for (const [k, v] of this.q) { const r = Math.round(v); if (r < 1) continue; h.push(k, Math.min(5000, r)); if (v - r >= 1 || r > 5000) this.q.set(k, v - Math.min(5000, r)); else this.q.delete(k); if (h.length >= NET.maxHits * 2) break; }
    if (h.length) { this.n++; this.h = h; }
    return { n: this.n, h: this.h };
  }
  clear() { this.q.clear(); this.h = []; }
}

class Session {
  constructor(mode, rules, on = {}) {
    this.mode = mode; this.rules = rules; this.on = on; this.peers = new Map(); this.out = new Outbox();
    this.hub = new LocalHub(rules, (Math.random() * 1e6) | 0); this.clock = 1000; this.live = false; this.seat = 1; this.w = this.hub.w; this.sendT = 0; this.g = null;
  }
  bind(g) { this.unbind(); this.g = g; g.tap = e => this.note(e); this.bound?.(); }
  unbind() { if (!this.g) return; for (const p of this.peers.values()) this.dropBody(p); this.g.tap = null; this.g.rescue = null; this.g = null; }
  dropBody(p) { if (p.body) { if (p.body.remote) unghost(this.g, p.body); else if (!p.body.removed) p.body.remove(); p.body = null; } }
  goLive(seat, w, prev) { this.goOffline(); this.live = true; this.seat = seat; this.w = w; this.out.clear(); this.out.n = this.out.ack = prev?.n || 0; this.adopt?.(w, true); if (prev?.c) this.c = Math.max(this.c, prev.c); }
  goOffline() { for (const p of this.peers.values()) this.dropBody(p); this.peers.clear(); const was = this.live; this.live = false; this.seat = 1; this.hub = new LocalHub(this.rules, (Math.random() * 1e6) | 0); this.w = this.hub.w; this.out.clear(); if (was) this.adopt?.(this.w, true); }
  // members: [{seatId, name, seq, state}] excluding self
  sync(w, members, now) {
    const seen = new Set();
    for (const m of members) {
      seen.add(m.seatId); let p = this.peers.get(m.seatId);
      if (!p) { this.peers.set(m.seatId, p = { id: m.seatId, name: m.name, seq: -1, track: new Track(), body: null }); this.on.join?.(p); }
      if (m.seq !== p.seq && m.state) { p.seq = m.seq; if (p.s && p.s.m !== m.state.m) p.track = new Track(); p.s = m.state; p.track.push(now, m.state.p, m.state.f); }
    }
    for (const [id, p] of this.peers) if (!seen.has(id)) { this.dropBody(p); this.peers.delete(id); this.on.leave?.(p); }
    this.w = w; this.adopt?.(w, false);
  }
  get count() { return this.peers.size + 1; }
  name(id) { return +id === this.seat ? 'You' : this.peers.get(+id)?.name || 'Someone'; }
  // send(state) transmits when live. now is server time when live.
  update(dt, now, send) {
    this.clock += dt * 1000; if (!this.live) now = this.clock; this.now = now;
    if (!this.g) return;
    this.sendT -= dt;
    if (this.sendT <= 0) {
      this.sendT = 0.1; const s = this.state();
      if (s) { if (this.live) send?.(s); else { this.hub.send(s, now); this.hub.tick(now); this.w = this.hub.w; this.adopt?.(this.w, false); } }
    }
    this.frame(dt, now - 120);
  }
  note() {}
}

// ---------------------------------------------------------------- campaign broadcast
export class LinkSession extends Session {
  constructor(on) { super(LINK, link, on); this.c = 0; this.cf = 0; this.surges = 0; this.seen = {}; this.surgeT = 0; this.ch = 0; }
  bind(g, ch) { this.ch = ch; super.bind(g); }
  bound() {
    this.seen = {}; this.rescued = -1; this.out.clear();
    this.g.rescue = a => {
      const g = this.g; if (!this.partners().length || this.rescued === g.beat) return false;
      this.rescued = g.beat; C.revive(g, a, 0.5); g.fx('jack_in', { actor: a }); g.toast('Your crew pulled you back'); this.on.feed?.('Your crew pulled you back from flatline'); return true;
    };
  }
  get key() { return this.ch * 32 + Math.min(31, this.g?.beat || 0); }
  get setKey() { return this.g?.setId ? hash(this.g.setId) % 2 ** 31 : 0; }
  partners() { return [...this.peers.values()].filter(p => p.s && p.s.k === this.key); }
  get charge() { return this.w.until ? 1 : clamp(this.w.charge / this.w.goal, 0, 1); }
  foeKey(f) { const e = this.g.combat?.enc; const i = e?.list?.indexOf(f) ?? -1; return i < 0 ? 255 : Math.min(254, (Math.max(0, e.wave || 0) % 8) * 32 + Math.min(31, i)); }
  note(e) {
    const g = this.g; let worth = 0;
    if (e.type === 'hit' && e.src && e.src === g.player && !e.remote && e.target?.team !== 'hero' && e.dmg > 0) { this.out.add(this.foeKey(e.target), e.dmg / (e.target.maxHp || 100) * 1000); worth = 1; }
    else if (e.type === 'kill' && e.target !== g.player && e.src === g.player) worth = 6;
    else if (e.type === 'score' && e.why === 'qte') worth = e.n >= 150 ? 8 : 4;
    else if (e.type === 'beatDone') worth = 10;
    else if (e.type === 'beatReset') { this.out.clear(); this.seen = null; }
    else if (/perfect|parry|counter/.test(e.type)) worth = 3;
    if (worth && !this.w.until) { this.cf += worth; const n = Math.floor(this.cf); this.c = Math.min(NET.maxCount, this.c + n); this.cf -= n; }
  }
  state() { const g = this.g; if (!g || g.state === 'idle') return null; const { n, h } = this.out.take(this.live); return { k: this.key, m: this.setKey, p: poseOf(g.player), f: flagsOf(g, g.player), c: this.c, n, h }; }
  adopt(w, fresh) {
    if (fresh) { this.surges = w.surges; this.seen = null; return; }
    if (w.surges > this.surges) this.surge(w.by);
    this.surges = w.surges;
    const g = this.g; if (!g) return;
    const base = this.seen === null; if (base) this.seen = {};
    for (const id in w.seats) {
      if (+id === this.seat) continue; const s = w.seats[id]; if (s.k !== this.key) { delete this.seen[id]; continue; }
      const was = this.seen[id] || {};
      if (!base) for (const k in s.d) { const d = s.d[k] - (was[k] || 0); if (d > 0) this.assist(+k, d / 1000, this.peers.get(+id)); }
      this.seen[id] = { ...s.d };
    }
  }
  assist(k, frac, peer) {
    const g = this.g, e = g.combat?.enc; if (!e || g.cine) return;
    let f = k < 255 && (Math.max(0, e.wave || 0) % 8) === k >> 5 ? e.list?.[k & 31] : null;
    if (!f?.alive) { const from = peer?.body || g.player; f = C.foes(g).sort((a, b) => dist(a.pos, from.pos) - dist(b.pos, from.pos))[0]; }
    if (!f) return;
    C.hurt(g, f, f.maxHp * Math.min(1, frac) * 0.6, peer?.body || null);
  }
  surge(by) {
    const g = this.g; if (!g) return; this.surgeT = NET.surgeMs / 1000;
    C.heal(g, 0.5); C.boost(g, 1.5, 0.6); if ('focus' in g.combat) g.combat.focus = 1;
    this.on.surge?.(this.name(by));
  }
  frame(dt, at) {
    const g = this.g;
    if (this.surgeT > 0) { this.surgeT -= dt; if ('focus' in g.combat && g.combat.focus < 1) g.combat.focus = Math.min(1, g.combat.focus + dt * 0.2); if (this.surgeT <= 0) C.boost(g); else if (g.combat.boost?.dmg !== 1.5) C.boost(g, 1.5, 0.6); }
    for (const p of this.peers.values()) {
      const s = p.s, show = s && Math.floor(s.k / 32) === this.ch && s.m === this.setKey && !(s.f & (FLAG.HIDDEN | FLAG.CINE)) && !g.cine && g.player;
      if (!show) { this.dropBody(p); continue; }
      let look = LOOKS_IX[s.p[8]] || ROSTER[0];
      // Two identical heroes confuse; dress the visitor as another crew member.
      if (look.split(':')[0] === g.player.cast) { const alt = ROSTER.filter(r => r.split(':')[0] !== g.player.cast && !r.startsWith('smith')); look = alt[p.id % alt.length]; if (g.player.costume === 'ship' && CAST[look.split(':')[0]][3].includes('ship')) look = look.split(':')[0] + ':ship'; }
      if (p.body && p.look !== look) this.dropBody(p);
      if (!p.body) { p.body = ghost(g, p.id, look, p.name); p.look = look; p.track.serial = -1; p.track.apply(p.body, at, 0); }
      p.track.apply(p.body, at, dt);
    }
  }
}

// ---------------------------------------------------------------- arenas
const SPOTS = i => { const a = i * 2.39996; const r = 5.5 + (i % 3); return [Math.sin(a) * r, 0, Math.cos(a) * r, a + Math.PI]; };

class ArenaSession extends Session {
  constructor(mode, rules, on, o = {}) { super(mode, rules, on); this.who = clamp(o.who | 0, 0, ROSTER.length - 1); this.round = -1; this.phase = -1; this.score = 0; }
  get look() { return ROSTER[this.who]; }
  // A one-beat chapter that hosts the arena.
  chapter(set) {
    return { id: this.mode, lines: {}, sets: [set], cast: [this.look, ...ROSTER.slice(0, 4)], mode: true, beats: [{ id: 'arena', title: 'Arena', set, run: async g => {
      g.hero(this.look, this.spawnAt(), { kit: this.kit, weapon: this.weapon, hp: 100 });
      g.combat.noSlow = this.mode === SPAR;
      g.music(this.mode === SPAR ? 'dojo' : 'action', { level: 0.8 });
      this.open(g); this.enter(g);
      await g.until(() => false);
    } }] };
  }
  open(g) { this.over = false; g.fight({ external: true, foes: [], until: () => this.over, noFail: true, keep: false, arena: true, pvp: this.mode === SPAR }); }
  state() { const g = this.g; if (!g?.player) return null; const { n, h } = this.out.take(this.live); return { r: Math.max(0, this.w.r), p: poseOf(g.player), f: flagsOf(g, g.player), n, h }; }
  get left() { return this.w.until ? Math.max(0, (this.w.until - (this.now || 0)) / 1000) : 0; }
}

export class SparSession extends ArenaSession {
  constructor(on, o) { super(SPAR, spar, on, o); this.kit = ['melee', 'block', 'dodge', 'counter', 'sprint']; this.weapon = 'fists'; this.myWins = 0; }
  get dueling() { return this.live && this.w.ph > 0; }
  side() { return this.w.pair?.[0] === this.seat || !this.dueling ? 0 : 1; }
  spawnAt() { return this.side() ? [0, 0, 3, Math.PI] : [0, 0, -3, 0]; }
  enter(g) { this.round = -1; this.phase = -1; this.foe = null; this.botT = 1; this.adopt(this.w, true); }
  adopt(w, fresh) {
    const g = this.g; if (!g?.player) return;
    if (fresh) { this.round = -1; this.phase = -1; this.clearFoes(); this.out.clear(); }
    if (!this.dueling) { if (this.wasDuel) { this.wasDuel = false; this.clearFoes(); C.revive(g, g.player); g.player.place(this.spawnAt()); g.ui.boss = null; this.botT = 1.5; this.on.feed?.('Your opponent left. Sparring with a program.'); } return; }
    this.wasDuel = true;
    const oid = w.pair.find(id => id !== this.seat), peer = this.peers.get(oid), me = w.seats[this.seat], them = w.seats[oid];
    if (!me || !them) return;
    if (w.r !== this.round) {
      this.round = w.r; this.out.clear(); this.clearFoes();
      C.revive(g, g.player); g.player.place(this.spawnAt()); g.cam.follow({ snap: true });
      this.lastThem = them.hp; this.lastMe = me.hp;
    }
    if (peer?.s && (!this.foe || this.foe.removed)) {
      let look = LOOKS_IX[peer.s.p[8]] || ROSTER[1]; if (look === this.look) look = ROSTER[(this.who + 1) % ROSTER.length];
      this.foe = g.combat.spawnFoe({ type: 'sparring', puppet: true, cast: look, at: this.side() ? [0, 0, -3, 0] : [0, 0, 3, Math.PI], hp: NET.hp, id: 'rival', name: peer.name, team: 'foe' }, 0);
      this.foe.puppet = true; this.foe.maxHp = this.foe.hp = NET.hp; this.foe.name = peer.name; peer.body = this.foe; this.peer = peer; this.foe.hpFloor = 1;
      if (!g.combat.revive) this.foe.ctrl = () => true;
      g.ui.boss = { name: peer.name, actor: this.foe };
    }
    if (w.ph !== this.phase) {
      this.phase = w.ph;
      if (w.ph === 1) { g.control('none'); g.banner(`Round ${me.w + them.w + 1}`, `${peer?.name || 'Challenger'} steps in`, 2.5); g.sfx('sting'); }
      if (w.ph === 2) { g.control('walk'); g.banner('Fight', '', 1.2); g.sfx('boom_low'); }
      if (w.ph >= 3) {
        g.control('none'); const won = w.win === this.seat;
        if (w.win) { const loser = won ? this.foe : g.player; if (loser) { loser.hpFloor = 0; loser.anim('knockdown', { hold: true }); } }
        g.banner(w.ph === 4 ? (won ? 'Victory' : 'Defeat') : !w.win ? 'Draw' : won ? 'Round won' : 'Round lost', `${me.w} – ${them.w}`, 3);
        g.sfx(won ? 'success' : 'fail');
        if (w.ph === 4) { this.on.match?.(won); }
      }
    }
    if (this.foe) {
      if (them.hp < this.lastThem) this.foe.anim(['hit_face', 'hit_body', 'hit_head_l'][(them.hp | 0) % 3]);
      this.foe.hp = Math.max(1, them.hp); this.lastThem = them.hp;
      const d = this.lastMe - me.hp; this.lastMe = me.hp;
      if (d > 0) { const p = g.player; g.event('hit', { target: p, src: this.foe, dmg: d / 10, remote: true }); g.fx(d > 120 ? 'hit_heavy' : 'hit', { pos: p.chest }); g.sfx(d > 120 ? 'punch_heavy' : 'punch'); g.shake(Math.min(0.5, d / 300)); g.post.damage = 0.5; g.postTarget.damage = 0; if (w.ph === 2 && (d > 80 || !p.act)) p.anim(d > 150 ? 'hit_heavy' : 'hit_face'); }
    }
    g.player.hp = Math.max(w.ph === 2 ? 1 : 0, me.hp / NET.hp * g.player.maxHp);
  }
  clearFoes() { const g = this.g; for (const a of [...g.actors.values()]) if (a !== g.player) { a.alive = false; a.remove(); } for (const p of this.peers.values()) p.body = null; this.foe = null; this.bot = null; }
  note(e) {
    if (e.type === 'hit' && this.dueling && e.target === this.foe && e.src === this.g.player && !e.remote && this.w.ph === 2) {
      // Normalise whatever scale combat uses: a 100-hp-scale light hit is ~10-15.
      this.out.add(0, clamp(e.dmg * (this.hitScale || 6), 10, NET.sparMaxHit));
    }
    if (e.type === 'kill' && !this.dueling) {
      if (e.target === this.bot) { this.myWins++; this.score += 500; this.g.banner('Round won', 'Training program', 2); this.botT = 2.5; }
      if (e.target === this.g.player) { this.g.banner('Round lost', 'Again.', 2); this.botT = 2.5; }
    }
  }
  frame(dt, at) {
    const g = this.g; if (!g.player) return;
    if (this.dueling) {
      if (this.foe && this.peer) { this.peer.track.apply(this.foe, at, dt); if (this.w.ph >= 3 && this.w.win === this.seat && !this.foe.act) this.foe.anim('knockdown', { hold: true, from: 1 }); }
      else if (this.peers.size) this.adopt(this.w, false);
      g.ui.timer = this.w.ph === 2 ? { left: this.left, label: '' } : null;
      return;
    }
    g.ui.timer = null;
    if (this.botT > 0 && (this.botT -= dt) <= 0) {
      this.clearFoes(); C.revive(g, g.player); g.player.place(this.spawnAt()); g.control('walk');
      const ladder = [['sparring', 'morpheus:dojo', 150], ['sparring', 'trinity', 180], ['master', 'morpheus:dojo', 240], ['agent', 'smith', 300]];
      const [type, cast, hp] = ladder[this.myWins % ladder.length];
      this.bot = g.combat.spawnFoe({ type, cast, at: [0, 0, 3, Math.PI], hp, weapon: 'fists', boss: true, id: 'trainer' + this.myWins }, 0);
      g.ui.boss = { name: this.bot.name, actor: this.bot }; g.objective(this.live ? 'Warm up while a challenger connects' : 'Sparring practice');
    }
  }
}

export class SiegeSession extends ArenaSession {
  constructor(on, o) { super(SIEGE, siege, on, o); this.kit = 'hero'; this.weapon = 'dual_pistol'; this.foes = []; this.best = 0; this.downT = 0; }
  spawnAt() { const i = this.live ? this.seat % 4 : 0; return [[0, 0, 0, 0], [1.5, 0, 0, 0], [-1.5, 0, 0, 0], [0, 0, 1.5, 0]][i]; }
  enter(g) { this.round = -1; this.phase = -1; this.foes = []; this.adopt(this.w, true); }
  clear() { for (const f of this.foes) if (f && !f.removed) { f.alive = false; f.remove(); } this.foes = []; if (this.g) this.g.ui.boss = null; }
  adopt(w, fresh) {
    const g = this.g; if (!g?.player) return;
    if (fresh) { this.clear(); this.round = -1; this.phase = -1; this.out.clear(); if (!g.player.alive) C.revive(g, g.player); }
    if (w.r !== this.round && w.ph === 1) {
      this.round = w.r; this.clear(); this.out.clear();
      if (!g.player.alive) { C.revive(g, g.player); g.player.place(this.spawnAt()); } else C.heal(g, 0.35);
      if ('focus' in g.combat) g.combat.focus = 1;
      g.arm(g.player, g.player.weapon === 'fists' ? this.weapon : g.player.weapon);
      const R = g.setId === 'dojo' ? 0.85 : 1.6;
      this.foes = waveFoes(w.seed, w.wave, w.foes.length).map((d, i) => {
        const s = SPOTS(i + w.wave); const f = g.combat.spawnFoe({ ...d, at: [s[0] * R, 0, s[2] * R, s[3]], id: `w${w.r}_${i}`, floor: 0.001 }, i);
        f.siegeIx = i; f.hpFloor = Math.max(f.hpFloor || 0, 0.01); f.shown = f.hp = f.maxHp * w.foes[i] / NET.hp; return f;
      });
      g.banner(`Wave ${w.wave + 1}`, isBoss(w.wave) ? 'An Agent has entered the program' : `${w.foes.length} hostiles`, 2.2); g.sfx('sting');
      g.objective(`Survive wave ${w.wave + 1}`);
    }
    if (w.r === this.round) w.foes.forEach((hp, i) => {
      const f = this.foes[i]; if (!f || !f.alive) return;
      if (hp <= 0) { C.kill(g, f, f.lastLocal ? g.player : null); if (f.alive) { f.alive = false; } }
      else { const want = f.maxHp * hp / NET.hp; if (want < f.hp - 0.5) f.hp = want; }
    });
    if (w.ph !== this.phase) {
      const was = this.phase; this.phase = w.ph;
      if (w.ph === 2) { this.best = Math.max(this.best, w.wave + 1); this.score += 250 * (w.wave + 1); g.banner('Wave cleared', `Next wave in ${NET.breakMs / 1000}`, 2.5); g.sfx('success'); g.objective(''); this.on.wave?.(w.wave + 1); }
      if (w.ph === 3) { g.banner('Flatline', `Reached wave ${w.wave + 1}`, 4); g.objective(''); this.on.wipe?.(w.wave, this.score); }
      if (w.ph === 1 && was === 3) { this.score = 0; g.stats.score = 0; }
    }
  }
  note(e) {
    const g = this.g;
    if (e.type === 'hit' && e.target?.siegeIx !== undefined && !e.remote && e.dmg > 0 && this.foes[e.target.siegeIx] === e.target) { e.target.lastLocal = e.src === g.player; this.out.add(e.target.siegeIx, Math.max(1, e.dmg / e.target.maxHp * NET.hp)); if (e.src === g.player) this.score += Math.round(e.dmg); }
    if (e.type === 'kill' && e.target?.siegeIx !== undefined) { if (this.w.foes[e.target.siegeIx] > 0) this.out.add(e.target.siegeIx, NET.hp); this.score += 100; }
    if (e.type === 'kill' && e.target === g.player) { this.downT = 0; g.objective(this.count > 1 ? 'You are down. Hold on until your crew clears the wave.' : ''); }
  }
  frame(dt, at) {
    const g = this.g; if (!g.player) return;
    // A foe pinned at its floor keeps reporting so overkill still lands.
    for (const f of this.foes) if (f.alive && f.hp <= f.hpFloor + 0.01 && this.w.foes[f.siegeIx] > 0) { f.pin = (f.pin || 0) + dt; if (f.pin > 0.5) { f.pin = 0; this.out.add(f.siegeIx, 200); } }
    if (!g.player.alive && this.w.ph === 1) { this.downT += dt; if (this.downT > 12 && this.count > 1) { C.revive(g, g.player, 0.5); g.player.place(this.spawnAt()); g.objective(`Survive wave ${this.w.wave + 1}`); } }
    g.ui.timer = this.w.ph >= 2 ? { left: this.left, label: this.w.ph === 2 ? 'Next wave' : 'Restarting' } : null;
    for (const p of this.peers.values()) {
      if (!p.s) continue; let look = LOOKS_IX[p.s.p[8]] || ROSTER[1];
      if (p.body && p.look !== look) this.dropBody(p);
      if (!p.body) { p.body = ghost(g, p.id, look, p.name); p.body.hold('pistol'); p.look = look; p.track.apply(p.body, at, 0); }
      p.track.apply(p.body, at, dt);
    }
  }
}
