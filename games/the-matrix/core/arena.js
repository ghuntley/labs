// Glue between the simulation and the referees in net.js. Pure, so it runs in tests.
import { Actor } from './actor.js';
import { CAST, CLIPS, WEAPONS } from './vocab.js';
import { NET, FLAG, ROSTER, LINK, SPAR, SIEGE, STRIKE, link, spar, siege, LocalHub, packPose, waveFoes } from './net.js';
import { T } from './tuning.js';
import { clamp, damp, dist, dist2, hash, lerp, wrap, yawTo, sub, norm, madd } from './util.js';
import { MOVES, GUNS } from '../combat/tuning.js';
import { clearSpot, setState, play, dirTo, isGun } from '../combat/body.js';
import { impact, perfectDodge, startMove } from '../combat/melee.js';
import { muzzle, fireClip } from '../combat/guns.js';

export const CLIP_IDS = Object.keys(CLIPS);
const CLIP_IX = new Map(CLIP_IDS.map((c, i) => [c, i + 1]));
export const LOOKS_IX = Object.entries(CAST).flatMap(([id, d]) => d[3].map(c => `${id}:${c}`));
const LOOK_IX = new Map(LOOKS_IX.map((c, i) => [c, i]));
const ARMS = Object.keys(WEAPONS);
// Library-only variants travel as their nearest shared clip.
const NEAR = [[/^one_/, 'palm'], [/dive/, 'dive_shoot'], [/fire/, 'pistol_fire'], [/reload/, 'reload'], [/^counter/, 'counter_a'], [/^finish/, 'finisher_a'], [/throw/, 'throw_hip'], [/kick/, 'kick_round'], [/^hit/, 'hit_face'], [/^dodge/, 'dodge_back']];
const clipIx = c => CLIP_IX.get(c) || 0;
const actIx = c => clipIx(c) || clipIx(NEAR.find(([r]) => r.test(c))?.[1]);
export const lookOf = p => LOOKS_IX[p[8] & 63];
const armOf = p => ARMS[p[8] >> 6] || 'fists';

// The serial byte also carries whether the clip holds and whether it is upper-body only.
export function poseOf(a) {
  if (!a) return packPose([]);
  const k = a.act;
  return packPose([a.pos[0] * 100, a.pos[1] * 100, a.pos[2] * 100, wrap(a.yaw) * 100, (a.speed || 0) * 10, k ? actIx(k.clip) : 0, ((a.actSeq || 0) % 64) | (k?.hold ? 64 : 0) | (k?.upper ? 128 : 0), clipIx(a.base), ((LOOK_IX.get(`${a.cast}:${a.costume}`) || 0) & 63) | (Math.max(0, ARMS.indexOf(a.weapon)) << 6)]);
}
export const flagsOf = (g, a) => (!a ? FLAG.HIDDEN : (a.alive ? 0 : FLAG.DOWN) | (g.cine ? FLAG.CINE : 0) | (a.visible ? 0 : FLAG.HIDDEN) | (g.scale < 0.8 ? FLAG.FOCUS : 0) | (a.grounded ? 0 : FLAG.AIR) | (a.crouch ? FLAG.CROUCH : 0));

// ---------------------------------------------------------------- combat access
export const C = {
  foes: g => (g.combat?.enemies || []).filter(f => f && f.alive),
  hurt(g, t, n, src, o) { if (t?.alive && n > 0) return g.combat.damage(t, n, src, { ...o, remote: true }); return 0; },
  kill(g, t, src) { if (!t?.alive) return; t.hpFloor = 0; t.invulnerable = false; t.hp = 0; g.combat.kill(t, src); },
  revive(g, a, frac = 1, rise = false) {
    g.combat.revive(a, frac);
    a.alive = true; a.hp = Math.max(1, a.maxHp * frac); a.ragdoll = null;
    if (!rise) { g.combat.interrupt(a); a.stopAnim(); }
    if (a === g.player) { g.control('walk'); g.grade({ desat: 0, damage: 0 }); }
  },
  boost(g, dmg = 1, taken = 1) { g.combat.boost = { dmg, taken }; },
  heal(g, frac = 1) { const p = g.player; if (p?.alive) g.combat.heal(p.maxHp * frac); },
};

// ---------------------------------------------------------------- remote bodies
export class Track {
  constructor() { this.buf = []; this.serial = -1; this.fired = 0; }
  push(t, p, f) { const l = this.buf[this.buf.length - 1]; if (l && t <= l.t) t = l.t + 1; this.buf.push({ t, p, f }); if (this.buf.length > 10) this.buf.shift(); if (f & FLAG.FIRE) this.fired = Math.min(3, this.fired + 1); }
  get last() { return this.buf[this.buf.length - 1]; }
  apply(a, at, dt, still = false) {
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
    const w = armOf(S.p);
    if (w !== a.weapon) { a.weapon = w; const m = w.replace('dual_', ''); a.hold(isGun(w) ? m : null, 'handR'); a.hold(w.startsWith('dual_') ? m : null, 'handL'); }
    if (still) { this.fired = 0; return; }
    if (S.p[7]) a.base = CLIP_IDS[S.p[7] - 1] || 'idle';
    const serial = S.p[6] & 63, c = CLIP_IDS[S.p[5] - 1], hold = !!(S.p[6] & 64);
    if (serial !== this.serial) {
      const first = this.serial < 0; this.serial = serial;
      if (c && (!first || hold) && !/_fire/.test(c)) a.anim(c, { root: false, fade: 0.08, hold, upper: !!(S.p[6] & 128), from: first ? a.g.clip(c).dur : 0 });
    } else if (!c && a.act?.hold && !a.localAct) a.stopAnim();
    if (this.fired > 0 && isGun(w) && (this.gap = (this.gap || 0) - dt) <= 0) { this.fired--; this.gap = 0.09; remoteShot(a); }
  }
}
// Cosmetic gunfire from another player.
function remoteShot(a) {
  const g = a.g, w = a.weapon, H = GUNS[w] || GUNS.pistol; a.shotHand = w.startsWith('dual_') ? 1 - (a.shotHand || 0) : 0;
  const o = muzzle(a, a.shotHand);
  let d = [Math.sin(a.yaw), 0, Math.cos(a.yaw)], best = 0.5, far = 30;
  for (const e of C.foes(g)) { const v = sub(e.chest, o), l = Math.hypot(...v), n = norm(v), k = n[0] * Math.sin(a.yaw) + n[2] * Math.cos(a.yaw); if (k > Math.max(best, 0.9) && l < 40) { best = k; d = n; far = l; } }
  if (!a.act || a.act.upper) a.anim(fireClip(w), { upper: true, root: false, fade: 0.03, hold: false });
  if (w === 'lightning_rifle') { g.fx('electric', { pos: o, dir: d, kind: 'rifle', weapon: w, shooter: a, hand: 0 }); g.sfx('zap', { pos: o, vol: 0.5 }); return; }
  g.fx(H.heavy ? 'muzzle_big' : 'muzzle', { pos: o, dir: d, actor: a, weapon: w, shooter: a, hand: a.shotHand });
  g.fx('tracer', { pos: o, to: madd(o, d, far), dir: d });
  g.sfx(H.sfx || w.replace('dual_', ''), { pos: o, vol: 0.45 });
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
  flags() { const f = flagsOf(this.g, this.g.player) | (this.shots ? FLAG.FIRE : 0); this.shots = 0; return f; }
}

// ---------------------------------------------------------------- campaign broadcast
export class LinkSession extends Session {
  constructor(on) { super(LINK, link, on); this.c = 0; this.cf = 0; this.surges = 0; this.seen = {}; this.surgeT = 0; this.ch = 0; }
  bind(g, ch) { this.ch = ch; super.bind(g); }
  bound() {
    this.seen = {}; this.rescued = -1; this.out.clear();
    this.g.rescue = a => {
      const g = this.g; if (!this.partners().length || this.rescued === g.beat || !g.combat?.enc) return false;
      this.rescued = g.beat; C.revive(g, a, T.linkRescueFrac, true); if (a.f) a.f.inv = 2.5; g.fx('jack_in', { actor: a }); g.toast('Your crew pulled you back'); this.on.feed?.('Your crew pulled you back from flatline'); return true;
    };
  }
  get key() { return this.ch * 32 + Math.min(31, this.g?.beat || 0); }
  get setKey() { return this.g?.setId ? hash(this.g.setId) % 2 ** 31 : 0; }
  partners() { return [...this.peers.values()].filter(p => p.s && p.s.k === this.key); }
  get charge() { return this.w.until ? 1 : clamp(this.w.charge / this.w.goal, 0, 1); }
  foeKey(f) { const e = this.g.combat?.enc; const i = e?.list?.indexOf(f) ?? -1; return i < 0 ? 255 : Math.min(254, (Math.max(0, e.wave || 0) % 8) * 32 + Math.min(31, i)); }
  note(e) {
    const g = this.g; let worth = 0;
    if (e.type === 'shot' && e.actor === g.player) this.shots = 1;
    if (e.type === 'hit' && e.src && e.src === g.player && !e.remote && e.target?.team === 'foe' && e.dmg > 0) { this.out.add(this.foeKey(e.target), e.dmg / (e.target.maxHp || 100) * 1000); worth = 1; }
    else if (e.type === 'kill' && e.target !== g.player && e.src === g.player) worth = 6;
    else if (e.type === 'score' && e.why === 'qte') worth = e.n >= 150 ? 8 : 4;
    else if (e.type === 'beatDone') worth = 10;
    else if (e.type === 'beatReset') { this.out.clear(); this.seen = null; }
    else if (/perfect|parry|counter/.test(e.type) && e.actor === g.player && !e.perfect) worth = 3;
    if (worth && !this.w.until) { this.cf += worth; const n = Math.floor(this.cf); this.c = Math.min(NET.maxCount, this.c + n); this.cf -= n; }
  }
  state() { const g = this.g; if (!g || g.state === 'idle') return null; const { n, h } = this.out.take(this.live); return { k: this.key, m: this.setKey, p: poseOf(g.player), f: this.flags(), c: this.c, n, h }; }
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
    // Leave alone anyone a script is protecting.
    const open = x => x?.alive && !x.removed && x.team === 'foe' && !x.invulnerable && !x.f?.passive && !x.f?.yielded && !x.f?.puppet && !x.f?.arch?.relentless && x.f?.state !== 'phase';
    let f = k < 255 && (Math.max(0, e.wave || 0) % 8) === k >> 5 ? e.list?.[k & 31] : null;
    if (!open(f)) { const from = peer?.body || g.player; if (!from) return; f = C.foes(g).filter(open).sort((a, b) => dist(a.pos, from.pos) - dist(b.pos, from.pos))[0]; }
    if (!f) return;
    let n = f.maxHp * Math.min(1, frac) * T.linkShareFrac;
    const ph = f.f?.phases?.[f.f.phase || 0];
    if (ph !== undefined) n = Math.min(n, f.hp - (typeof ph === 'number' ? ph : ph.at) * f.maxHp);
    // In scripted fights the finishing blow stays with the player.
    if (e.spec?.until || e.spec?.goal || e.waves?.[e.wave]?.until || e.waves?.[e.wave]?.goal || f.f?.def?.boss || f.f?.arch?.boss) n = Math.min(n, f.hp - Math.max(1, f.maxHp * 0.05));
    if (n > 0) C.hurt(g, f, n, peer?.body || null, { kind: 'assist', quiet: true });
  }
  surge(by) {
    const g = this.g; if (!g) return; this.surgeT = NET.surgeMs / 1000;
    C.heal(g, T.linkSurgeHealFrac); C.boost(g, T.linkSurgeDmgMul, T.linkSurgeTakenMul); if ('focus' in g.combat) g.combat.focus = 1;
    this.on.surge?.(this.name(by));
  }
  frame(dt, at) {
    const g = this.g;
    if (this.surgeT > 0) { this.surgeT -= dt; if ('focus' in g.combat && g.combat.focus < 1) g.combat.focus = Math.min(1, g.combat.focus + dt * 0.2); if (this.surgeT <= 0) C.boost(g); else if (g.combat.boost?.dmg !== T.linkSurgeDmgMul) C.boost(g, T.linkSurgeDmgMul, T.linkSurgeTakenMul); }
    for (const p of this.peers.values()) {
      const s = p.s, show = s && Math.floor(s.k / 32) === this.ch && s.m === this.setKey && !(s.f & (FLAG.HIDDEN | FLAG.CINE)) && !g.cine && g.player;
      if (!show) { this.dropBody(p); continue; }
      let look = lookOf(s.p) || ROSTER[0];
      // Two identical heroes confuse; dress the visitor as another crew member.
      if (look.split(':')[0] === g.player.cast) { const alt = ROSTER.filter(r => r.split(':')[0] !== g.player.cast && !r.startsWith('smith')); look = alt[p.id % alt.length]; if (g.player.costume === 'ship' && CAST[look.split(':')[0]][3].includes('ship')) look = look.split(':')[0] + ':ship'; }
      if (p.body && p.look !== look) this.dropBody(p);
      if (!p.body) { p.body = ghost(g, p.id, look, p.name); p.look = look; p.track.serial = -1; p.track.apply(p.body, at, 0); }
      p.track.apply(p.body, at, dt);
    }
  }
}

// ---------------------------------------------------------------- arenas
const SPOTS = (i, r) => { const a = i * 2.39996; return [Math.sin(a) * r, 0, Math.cos(a) * r, a + Math.PI]; };

class ArenaSession extends Session {
  constructor(mode, rules, on, o = {}) { super(mode, rules, on); this.who = clamp(o.who | 0, 0, ROSTER.length - 1); this.round = -1; this.phase = -1; this.score = 0; }
  get look() { return ROSTER[this.who]; }
  // A one-beat chapter that hosts the arena.
  chapter(set) {
    return { id: this.mode, lines: {}, sets: [set], cast: [...new Set([this.look, ...ROSTER, ...(this.extras || [])])], mode: true, beats: [{ id: 'arena', title: 'Arena', set, run: async g => {
      g.hero(this.look, this.spawnAt(), { kit: this.kit, weapon: this.weapon, hp: 100, noFallKill: true });
      g.combat.noSlow = this.mode === SPAR;
      g.music(this.mode === SPAR ? 'dojo' : 'action', { level: 0.8 });
      this.open(g); this.enter(g);
      await g.until(() => false);
    } }] };
  }
  open(g) { this.over = false; const pvp = this.mode === SPAR; g.fight({ external: true, foes: [], until: () => this.over, noFail: true, keep: false, arena: true, pvp, fallKills: false, ...(pvp ? { barks: false, nonlethal: true, drops: false } : { music: 'action', duel: false, maxCorpses: 8 }) }); }
  state() { const g = this.g; if (!g?.player) return null; const { n, h } = this.out.take(this.live); return { r: Math.max(0, this.w.r), p: poseOf(g.player), f: this.flags(), n, h }; }
  get left() { return this.w.until ? Math.max(0, (this.w.until - (this.now || 0)) / 1000) : 0; }
}

const BLOW = [
  { clip: 'cross', tier: 'light', kind: 'punch', knock: 1.8, dmg: 10 },
  { clip: 'kick_side', tier: 'heavy', kind: 'kick', knock: 6, dmg: 22, heavy: true },
  { clip: 'counter_a', tier: 'heavy', kind: 'punch', knock: 5, dmg: 17, heavy: true },
];
const TRAINERS = [['sparring', 'morpheus:dojo', 220], ['sparring', 'trinity', 260], ['master', 'morpheus:dojo', 340], ['agent', 'smith', 400]];

export class SparSession extends ArenaSession {
  constructor(on, o) { super(SPAR, spar, on, o); this.kit = ['melee', 'block', 'dodge', 'counter', 'sprint']; this.weapon = 'fists'; this.myWins = 0; this.extras = ['morpheus:dojo']; this.resetDuel(); }
  get dueling() { return this.live && this.w.ph > 0; }
  side() { return this.w.pair?.[0] === this.seat || !this.dueling ? 0 : 1; }
  spawnAt() { return this.side() ? [0, 0, 3, Math.PI] : [0, 0, -3, 0]; }
  resetDuel() { this.seenQ = [0, 0, 0]; this.claims = []; this.owed = 0; this.safeT = 0; this.safeKind = ''; this.blockT = 9; this.chain = 0; this.chainT = 9; this.mercyT = 0; this.poiseT = 0; this.ctrCool = 0; }
  enter(g) { this.round = -1; this.phase = -1; this.foe = null; this.botT = 1; this.adopt(this.w, true); }
  adopt(w, fresh) {
    const g = this.g; if (!g?.player) return;
    if (fresh) { this.round = -1; this.phase = -1; this.clearFoes(); this.out.clear(); this.resetDuel(); }
    if (!this.dueling) { if (this.wasDuel) { this.wasDuel = false; this.clearFoes(); C.revive(g, g.player); g.player.place(this.spawnAt()); g.cam.follow({ snap: true }); g.ui.boss = null; this.botT = 1.5; this.on.feed?.('Your opponent left. Sparring with a program.'); } return; }
    this.wasDuel = true;
    const oid = w.pair.find(id => id !== this.seat), peer = this.peers.get(oid), me = w.seats[this.seat], them = w.seats[oid];
    if (!me || !them) return;
    if (w.r !== this.round) {
      this.round = w.r; this.out.clear(); this.clearFoes(); this.resetDuel();
      C.revive(g, g.player); if (g.player.f) { g.player.f.inv = 0; g.player.f.pguard = T.sparGuardMax; g.combat.dropCombo(g.player); }
      g.player.place(this.spawnAt()); g.cam.follow({ snap: true });
      g.objective('');
      this.lastThem = them.hp; this.lastMe = me.hp; this.seenQ = [...(me.q || [0, 0, 0])];
    }
    if (peer?.s && (!this.foe || this.foe.removed)) {
      let look = lookOf(peer.s.p) || ROSTER[1]; if (look === this.look) look = ROSTER[(this.who + 1) % ROSTER.length];
      this.foe = g.combat.spawnFoe({ type: 'sparring', puppet: true, cast: look, at: this.side() ? [0, 0, -3, 0] : [0, 0, 3, Math.PI], hp: NET.hp, id: 'rival', name: peer.name, team: 'foe', bark: false }, 0);
      this.foe.puppet = true; this.foe.maxHp = this.foe.hp = NET.hp; this.foe.name = peer.name; peer.body = this.foe; this.peer = peer; this.foe.hpFloor = 1;
      peer.track.serial = -1; peer.track.apply(this.foe, (this.now || 0) - 120, 0);
      g.ui.boss = { name: peer.name, actor: this.foe };
      if (w.ph === 2) g.combat.lockOn(this.foe);
    }
    if (w.ph !== this.phase) {
      this.phase = w.ph;
      if (w.ph === 1) { g.control('none'); g.banner(`Round ${me.w + them.w + 1}`, `${peer?.name || 'Challenger'} steps in`, 2.5); g.sfx('sting'); g.player.anim('salute_bow'); }
      if (w.ph === 2) { g.control('walk'); g.player.stopAnim(); g.banner('Fight', '', 1.2); g.sfx('boom_low'); g.intensity(1); if (this.foe) g.combat.lockOn(this.foe); g.combat.hintOnce('duel', '{counter} as they strike to counter. Hold it to block. {dodge} slips away.', 6); }
      if (w.ph >= 3) {
        this.claims = []; this.owed = 0; this.out.clear();
        g.combat.interrupt(g.player); g.control('none'); const won = w.win === this.seat;
        if (w.win) { const loser = won ? this.foe : g.player; if (loser) { loser.hpFloor = 0; loser.anim('knockdown', { hold: true, root: false }); g.sfx('ko', { pos: loser.pos }); } if (won) g.player.anim('salute_bow'); }
        g.banner(w.ph === 4 ? (won ? 'Victory' : 'Defeat') : !w.win ? 'Draw' : won ? 'Round won' : 'Round lost', `${me.w} – ${them.w}`, 3);
        g.sfx(won ? 'success' : 'fail'); g.intensity(0.6);
        if (won) this.score += w.ph === 4 ? 1500 : 500;
        if (w.ph === 4) { this.on.match?.(won); }
      }
    }
    if (w.ph === 2 && me.q) {
      // Strikes claimed against us wait a moment so a late defence still counts.
      me.q.forEach((v, k) => { const d = v - this.seenQ[k]; if (d > 0) { this.seenQ[k] = v; this.claims.push({ k, d, t: 0 }); } });
    }
    if (this.foe) {
      if (them.hp < this.lastThem) { this.score += Math.round((this.lastThem - them.hp) / 5); if (w.ph === 2 && !this.foe.act) this.flinch(this.lastThem - them.hp > 45); }
      this.foe.hp = Math.max(1, them.hp); this.lastThem = them.hp;
    }
    const lost = this.lastMe - me.hp; this.lastMe = me.hp;
    if (lost > 0) { const extra = lost - this.owed; this.owed = Math.max(0, this.owed - lost); if (extra > 1 && this.foe && w.ph === 2) this.suffer(extra, STRIKE.LIGHT); }
    g.player.hp = Math.max(w.ph === 2 ? 1 : 0, (me.hp - this.owed) / NET.hp * g.player.maxHp);
  }
  flinch(heavy) { const e = this.foe; this.flip = !this.flip; e.anim(heavy ? 'hit_heavy' : this.flip ? 'hit_head_l' : 'hit_face', { root: false, fade: 0.04, speed: 1.2 }); }
  clearFoes() { const g = this.g; for (const a of [...g.actors.values()]) if (a !== g.player) { a.alive = false; g.combat.removeFighter(a); a.remove(); } for (const p of this.peers.values()) p.body = null; this.foe = null; this.bot = null; }
  note(e) {
    const g = this.g, p = g.player;
    if (this.dueling) {
      if (this.w.ph !== 2) return;
      if (e.type === 'hit' && e.target === this.foe && e.src === p && !e.remote) {
        const m = MOVES[e.move] || {}, k = m.counter ? STRIKE.SURE : m.heavy || e.tier === 'heavy' || (!e.tier && e.dmg >= 18) ? STRIKE.HEAVY : STRIKE.LIGHT;
        this.out.add(k, clamp(e.dmg * (this.hitScale || T.sparHitScale), T.sparMinHit, NET.sparMaxHit));
        // Answer at once; the referee confirms a moment later.
        if (e.move && k !== STRIKE.SURE) {
          if (this.foe.base === 'guard') { this.foe.anim('block_mid', { root: false, fade: 0.04 }); g.sfx('block', { pos: this.foe.pos }); }
          else if (!/^(dodge|duck)/.test(this.foe.act?.clip || '') && (k === STRIKE.HEAVY || !this.foe.act?.hits?.length)) this.flinch(k === STRIKE.HEAVY);
        }
      } else if (e.actor === p) {
        if (e.type === 'counter') { this.safeT = T.sparGuardSec; this.safeKind = 'counter'; this.ctrCool = 1.2; }
        else if (e.type === 'perfectDodge') { this.safeT = T.sparGuardSec; this.safeKind = 'dodge'; }
        else if (e.type === 'dodge') { this.safeT = Math.max(this.safeT, T.sparMemorySec * 0.8); this.safeKind = 'dodge'; }
      }
      return;
    }
    if (e.type === 'kill') {
      if (e.target === this.bot) { this.myWins++; this.score += 500; g.banner('Round won', 'Training program', 2); this.botT = T.sparBotRestSec; }
      if (e.target === p) { g.banner('Round lost', 'Again.', 2); this.botT = T.sparBotRestSec; }
    }
  }
  // Decide what a claimed strike does to us.
  judge({ k, d }) {
    const g = this.g, c = g.combat, p = g.player, f = p.f, e = this.foe;
    let took = d;
    if (e && f && k !== STRIKE.SURE) {
      const heavy = k === STRIKE.HEAVY;
      if (this.safeT <= 0 && f.counterT < T.sparMemorySec * 0.6 && this.ctrCool <= 0 && f.state !== 'down') this.counter();
      if (this.safeT > 0) {
        took = 0;
        if (this.safeKind === 'dodge' && f.state === 'dodge') perfectDodge(c, p, e);
        else if (this.safeKind === 'dodge' && !f.dodged) { f.dodged = true; c.callout('Evaded', 'good'); }
      } else if (this.mercyT > 0 || (!heavy && this.poiseT > 0)) took = 0;
      else if ((f.blocking || this.blockT < 0.2) && Math.abs(wrap(yawTo(p.pos, e.pos) - p.yaw)) < 2.2) {
        f.pguard -= heavy ? T.sparGuardHeavyCost : T.sparGuardCost; f.pguardT = 0;
        const dir = dirTo(e.pos, p.pos);
        if (f.pguard <= 0) {
          f.pguard = T.sparGuardMax; f.blocking = false; this.blockT = 9; took = d * 0.5;
          c.interrupt(p); setState(p, 'hurt', T.sparBreakSec); play(p, 'guard_break'); c.sfx('parry', p, { rate: 0.7 }); c.shake(p, 0.3); c.callout('Guard broken', 'warn');
          g.event('guardBreak', { actor: p, src: e });
          return this.settle(d, took, k, true);
        }
        took = d * (heavy ? T.sparChipHeavyFrac : T.sparChipFrac);
        p.yaw = yawTo(p.pos, e.pos); this.flip = !this.flip; play(p, this.flip ? 'block_mid' : 'block_high', { fade: 0.04 });
        f.kv = [dir[0] * 2.5, 0, dir[2] * 2.5];
        g.fx('hit', { pos: p.at(0, 1.4, 0.4), dir, scale: 0.5, color: '#bcd7ff' }); c.sfx('block', p); c.shake(p, 0.12);
        g.event('block', { actor: p, src: e });
        return this.settle(d, took, k, true);
      }
    }
    this.settle(d, took, k, false);
  }
  counter() {
    const g = this.g, c = g.combat, p = g.player, f = p.f;
    c.interrupt(p); f.counterT = 9; f.ctrN = ((f.ctrN || 0) + 1) % 3; f.pvpCool = g.time + 1.2;
    const id = ['counter_a', 'counter_b', 'counter_c'][f.ctrN];
    g.event('counter', { actor: p, target: this.foe, n: 1 }); c.sfx('parry', p); c.callout('Counter', 'good');
    startMove(c, p, id, { target: this.foe, maxTravel: 0.4, force: true, def: { ...MOVES.counter_a, clip: id, dmg: 17 } });
  }
  settle(d, took, k, quiet) {
    took = Math.round(took);
    if (took > 0) { this.out.add(STRIKE.TOOK, took); this.owed += took; if (!quiet) this.suffer(took, k); }
    if (d - took > 0) this.out.add(STRIKE.AVOIDED, d - took);
    this.sendT = Math.min(this.sendT, 0.02);
    const g = this.g, me = this.w.seats[this.seat]; if (me) g.player.hp = Math.max(1, (me.hp - this.owed) / NET.hp * g.player.maxHp);
  }
  suffer(d, k) {
    const g = this.g, c = g.combat, p = g.player, f = p.f, e = this.foe; if (!f || !e) return;
    const m = BLOW[k] || BLOW[0], dir = dirTo(e.pos, p.pos);
    p.hpFloor = 1; c.damage(p, Math.max(0.1, d / NET.hp * p.maxHp), e, { remote: true, kind: 'melee', quiet: true, dir }); p.hpFloor = 0;
    impact(c, e, p, m, dir, false);
    if (f.state === 'down' || f.countering) return;
    c.interrupt(p); f.blocking = false; f.queue = null; f.kv = [dir[0] * m.knock, 0, dir[2] * m.knock];
    this.chain = this.chainT > T.sparChainResetSec ? 1 : this.chain + 1; this.chainT = 0;
    if (this.chain >= T.sparChainMax || k === STRIKE.SURE) {
      // Nobody stays locked in a string forever.
      this.chain = 0; this.mercyT = T.sparMercySec;
      if (p.grounded && k !== STRIKE.SURE) { setState(p, 'down', 1.0); f.getup = false; play(p, 'knockdown', { hold: true, speed: 1.5 }); return; }
    }
    this.poiseT = T.sparPoiseSec;
    setState(p, 'hurt', m.heavy ? T.sparStunHeavySec : T.sparStunSec);
    this.flip = !this.flip; play(p, m.heavy ? 'hit_heavy' : this.flip ? 'hit_head_l' : 'hit_body', { speed: 1.25, fade: 0.04 });
  }
  frame(dt, at) {
    const g = this.g; if (!g.player) return;
    if (this.dueling) {
      const p = g.player, f = p.f;
      if (this.foe && this.peer) {
        const over = this.w.ph >= 3, seq = this.foe.actSeq;
        this.peer.track.apply(this.foe, at, dt, over);
        const act = this.foe.act;
        // Replayed strikes arrive late; keep them answerable a little longer.
        if (act && this.foe.actSeq !== seq && act.hits?.length && !/^counter/.test(act.clip)) act.hits = [...act.hits, act.hits[act.hits.length - 1] + T.sparGraceSec];
        if (over && this.w.win === this.seat && !this.foe.act) this.foe.anim('knockdown', { hold: true, from: 1, root: false });
        if (over) this.foe.speed = 0;
      } else if (this.peers.size) this.adopt(this.w, false);
      this.safeT -= dt; this.mercyT -= dt; this.poiseT -= dt; this.ctrCool -= dt; this.chainT += dt; this.blockT = f?.blocking ? 0 : this.blockT + dt;
      if (this.w.ph === 2) while (this.claims.length) {
        const q = this.claims[0];
        for (const x of this.claims) x.t += dt;
        dt = 0;
        const ready = q.t >= T.sparGraceSec || q.k === STRIKE.SURE || this.safeT > 0 || f?.blocking;
        if (!ready) break;
        this.judge(this.claims.shift());
      }
      g.ui.timer = this.w.ph === 2 ? { left: this.left, label: '' } : null;
      return;
    }
    g.ui.timer = null;
    if (this.botT > 0 && (this.botT -= dt) <= 0) {
      this.clearFoes(); C.revive(g, g.player); if (g.player.f) g.player.f.inv = 0; g.player.place(this.spawnAt()); g.control('walk'); g.cam.follow({ snap: true });
      let [type, cast, hp] = TRAINERS[this.myWins % TRAINERS.length];
      if (cast.split(':')[0] === g.player.cast) cast = g.player.cast === 'smith' ? 'neo:coat' : 'neo:dojo';
      this.bot = g.combat.spawnFoe({ type, cast, at: [0, 0, 3, Math.PI], hp: hp * (1 + Math.floor(this.myWins / TRAINERS.length) * 0.25), weapon: 'fists', style: 'melee', boss: true, enter: 'code', id: 'trainer' + this.myWins }, 0);
      g.combat.lockOn(this.bot);
      g.objective(this.live ? 'Warm up while a challenger connects' : 'Sparring practice');
    }
  }
}

const DROPS = ['rifle', 'dual_smg', 'shotgun', 'deagle', 'minigun', 'lightning_rifle'];
const supply = w => (w === 'minigun' ? 300 : w === 'lightning_rifle' ? 10 : WEAPONS[w].mag * 5);
// Fixed cover, identical for every player: [x, z, sx, sy, sz, yaw].
const COVER = [
  ...Array.from({ length: 4 }, (_, i) => { const a = i * Math.PI / 2 + Math.PI / 4; return [Math.sin(a) * 7, Math.cos(a) * 7, 1.3, 4.5, 1.3, 0]; }),
  ...Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3; return [Math.sin(a) * 10.5, Math.cos(a) * 10.5, 3.2, 1.1, 0.7, a]; }),
];

export class SiegeSession extends ArenaSession {
  constructor(on, o) { super(SIEGE, siege, on, o); this.kit = 'hero'; this.weapon = 'dual_pistol'; this.foes = []; this.best = 0; this.downT = 0; this.extras = ['civilian:casual', 'civilian:club', 'cop', 'cop:tactical', 'guard', 'soldier', 'jones', 'brown']; this.kitHelp = o?.help || null; }
  spawnAt() { const i = this.live ? this.seat % 4 : 0; if (this.arena?.home) return this.arena.home(i); return [[0, 0, 0, 0], [1.5, 0, 0, 0], [-1.5, 0, 0, 0], [0, 0, 1.5, 0]][i]; }
  enter(g) {
    this.round = -1; this.phase = -1; this.foes = []; this.queue = []; this.helpT = 0;
    this.open_ = g.setId === 'construct'; this.arena = null;
    if (this.open_) {
      if (this.kitHelp?.setupSiege) { this.arena = this.kitHelp.setupSiege(g); g.player.place(this.spawnAt()); }
      else {
        const B = T.siegeArenaM;
        for (const [x, z, sx, sz] of [[B, 0, 1, 2 * B], [-B, 0, 1, 2 * B], [0, B, 2 * B, 1], [0, -B, 2 * B, 1]]) g.world.add({ box: [x, 10, z, sx, 40, sz], clip: true, tag: 'arena-edge' });
        COVER.forEach(([x, z, sx, sy, sz, yaw], i) => g.addProp(`cover${i}`, { kind: 'block', model: 'combat-block', pos: [x, 0, z], size: [sx, sy, sz], yaw, solid: true, mat: 'concrete', tag: sy < 1.5 ? 'cover' : 'wallrun', data: { delay: i * 0.06 } }));
      }
    }
    this.adopt(this.w, true);
  }
  spot(i, wave) {
    const g = this.g;
    if (this.open_ && this.kitHelp?.siegeSpot) return this.kitHelp.siegeSpot(g, i, wave);
    const s = SPOTS(i + wave * 3, this.open_ ? T.siegeSpawnM + (i % 3) : 5 + (i % 3) * 0.6);
    return [...clearSpot(g, s), s[3]];
  }
  clear() { for (const f of this.foes) if (f && !f.removed) { f.alive = false; this.g.combat.removeFighter(f); f.remove(); } this.foes = []; this.queue = []; if (this.g) { this.g.ui.boss = null; this.g.ui.markers = []; } }
  rearm() {
    const g = this.g, p = g.player, c = g.combat;
    if (!isGun(p.weapon)) { const s = p.f.slots.find(s => s.weapon === this.weapon) || p.f.slots[0]; if (s) c.equip(p, s.weapon); else c.arm(p, this.weapon); }
    if (p.weapon !== 'minigun' && p.weapon !== 'lightning_rifle') p.f.reserve = Math.max(p.f.reserve, WEAPONS[p.weapon].mag * 4);
    for (const s of p.f.slots) if (s.weapon !== 'minigun' && s.weapon !== 'lightning_rifle') s.reserve = Math.max(s.reserve, WEAPONS[s.weapon].mag * 3);
  }
  spawn(i) {
    const g = this.g, w = this.w, d = this.defs[i], extra = (this.open_ && this.kitHelp?.siegeFoe?.(d.type, w.wave)) || {};
    const hp = (d.boss ? d.hp * (1 + T.siegeBossHpPerPeer * (this.count - 1)) : extra.hp || d.hp);
    const f = g.combat.spawnFoe({ ...d, ...extra, ...(d.boss ? d : {}), hp, at: this.spot(i, w.wave), id: `w${w.r}_${i}`, floor: 0.001, enter: /agent|smith/.test(d.type) ? 'morph' : 'code', ...(d.type === 'thug' ? { name: 'Brawler' } : {}) }, i);
    f.siegeIx = i; f.hpFloor = Math.max(f.hpFloor || 0, 0.01); f.hp = f.maxHp * w.foes[i] / NET.hp;
    this.foes[i] = f; return f;
  }
  admit(all) {
    const cap = T.siegeAlive + T.siegeAlivePerPeer * (this.count - 1);
    let n = this.foes.filter(f => f?.alive).length;
    while (this.queue.length && (all || n < cap)) { const i = this.queue.shift(); if (this.w.foes[i] > 0) { this.spawn(i); n++; if (!all) break; } }
  }
  adopt(w, fresh) {
    const g = this.g; if (!g?.player) return;
    if (fresh) { this.clear(); this.round = -1; this.phase = -1; this.out.clear(); this.helping = false; g.meter(null); if (!g.player.alive) C.revive(g, g.player); }
    if (w.r !== this.round && w.ph === 1) {
      this.round = w.r; this.clear(); this.out.clear();
      if (!g.player.alive) { C.revive(g, g.player); g.player.place(this.spawnAt()); } else C.heal(g, T.siegeHealFrac);
      g.combat.focus = 1;
      if (w.wave === 0) { g.player.f.slots = []; g.combat.pickups = []; g.combat.arm(g.player, this.weapon); }
      this.rearm();
      this.defs = waveFoes(w.seed, w.wave, w.foes.length);
      this.foes = this.defs.map(() => null); this.queue = this.defs.map((_, i) => i); this.admitT = 0;
      for (let i = 0; i < 3; i++) this.admit();
      if (w.wave > 0 && w.wave % T.siegeDropEvery === 0) {
        const gun = DROPS[(w.wave / T.siegeDropEvery - 1) % DROPS.length];
        g.combat.pickups = g.combat.pickups.filter(k => !k.auto);
        g.combat.addPickup(gun, clearSpot(g, SPOTS(w.wave + this.seat, 3.5)), { auto: true, ammo: supply(gun) });
        g.toast(`${GUNS[gun].label} loaded nearby`, 2.5);
      }
      const boss = this.defs.find(d => d.boss);
      g.banner(`Wave ${w.wave + 1}`, boss ? `${boss.name} has entered the program` : `${w.foes.length} hostiles`, 2.2); g.sfx(boss ? 'boom_low' : 'sting');
      const tune = boss ? 'duel' : w.wave >= 5 ? 'action_big' : 'action';
      if (g.musicId !== tune) { g.music(tune, { level: 0.9 }); if (g.combat.enc) g.combat.enc.spec.music = tune; }
      this.shown = -1;
    }
    if (w.r === this.round) w.foes.forEach((hp, i) => {
      const f = this.foes[i]; if (!f || !f.alive) return;
      if (hp <= 0) { C.kill(g, f, f.lastLocal ? g.player : null); if (f.alive) { f.alive = false; } }
      else { const want = f.maxHp * hp / NET.hp; if (want < f.hp - 0.5) f.hp = want; }
    });
    if (w.ph !== this.phase) {
      const was = this.phase; this.phase = w.ph;
      if (w.ph === 2) { this.best = Math.max(this.best, w.wave + 1); this.score += 250 * (w.wave + 1); this.queue = []; g.banner('Wave cleared', `Next wave in ${NET.breakMs / 1000}`, 2.5); g.sfx('success'); g.objective(''); g.ui.markers = []; g.intensity(0.4); this.on.wave?.(w.wave + 1); }
      if (w.ph === 3) { g.banner('Flatline', `Reached wave ${w.wave + 1} · ${Math.round(this.score).toLocaleString('en-US')} points`, 4); g.objective(''); g.ui.markers = []; g.sfx('flatline'); this.on.wipe?.(w.wave, this.score); }
      if (w.ph === 1 && was === 3) { this.score = 0; g.stats.score = 0; }
    }
  }
  note(e) {
    const g = this.g;
    if (e.type === 'shot' && e.actor === g.player) this.shots = 1;
    if (e.type === 'hit' && e.target?.siegeIx !== undefined && !e.remote && e.dmg > 0 && this.foes[e.target.siegeIx] === e.target) { e.target.lastLocal = e.src === g.player; this.out.add(e.target.siegeIx, Math.max(1, e.dmg / e.target.maxHp * NET.hp)); if (e.src === g.player) this.score += Math.round(e.dmg / 2); }
    if (e.type === 'kill' && e.target?.siegeIx !== undefined) { if (this.w.foes[e.target.siegeIx] > 0) this.out.add(e.target.siegeIx, NET.hp); this.score += 100; }
    if (e.type === 'kill' && e.target === g.player) { this.downT = 0; this.helpT = 0; this.shown = -1; g.ui.markers = []; g.objective(this.count > 1 ? 'You are down. A crewmate can revive you by standing close.' : ''); }
  }
  rise() { const g = this.g; C.revive(g, g.player, T.siegeReviveFrac, true); g.player.f.inv = 2.5; g.fx('jack_in', { actor: g.player }); g.sfx('jack_in'); this.shown = -1; this.helpT = 0; g.meter(null); }
  frame(dt, at) {
    const g = this.g, p = g.player; if (!p) return;
    const fighting = this.w.ph === 1 && this.w.r === this.round;
    if (fighting && this.queue.length && (this.admitT -= dt) <= 0) { this.admitT = T.siegeStaggerSec; this.admit(); }
    // A foe pinned at its floor keeps reporting so overkill still lands.
    for (const f of this.foes) if (f?.alive && f.hp <= f.hpFloor + 0.01 && this.w.foes[f.siegeIx] > 0) { f.pin = (f.pin || 0) + dt; if (f.pin > 0.5) { f.pin = 0; this.out.add(f.siegeIx, 200); } }
    for (const q of this.peers.values()) {
      if (!q.s) continue; const look = lookOf(q.s.p) || ROSTER[1];
      if (q.body && q.look !== look) this.dropBody(q);
      if (!q.body) { q.body = ghost(g, q.id, look, q.name); q.look = look; q.track.serial = -1; q.track.apply(q.body, at, 0); }
      q.track.apply(q.body, at, dt);
      const down = !!(q.s.f & FLAG.DOWN);
      if (down && !q.body.act) q.body.anim('death_back', { hold: true, from: 1.4, root: false });
      if (!down && q.body.act?.hold && /^death/.test(q.body.act.clip)) q.body.stopAnim();
    }
    const peers = [...this.peers.values()].filter(q => q.body);
    const fallen = peers.filter(q => q.s.f & FLAG.DOWN);
    let meter = null; this.helping = false;
    if (fighting && !p.alive && this.count > 1) {
      this.downT += dt;
      const near = peers.some(q => !(q.s.f & FLAG.DOWN) && dist2(q.body.pos, p.pos) < T.siegeReviveM + 0.5);
      this.helpT = near ? this.helpT + dt : Math.max(0, this.helpT - dt * 0.5);
      if (this.helpT > 0) meter = ['Being revived', this.helpT / T.siegeReviveSec];
      if (this.helpT >= T.siegeReviveSec || this.downT > T.siegeSelfReviveSec) { if (this.helpT < T.siegeReviveSec) p.place(this.spawnAt()); this.rise(); meter = null; }
    } else if (fighting && p.alive) {
      const q = fallen.find(q => dist2(q.body.pos, p.pos) < T.siegeReviveM);
      if (q) { this.helping = true; this.helpT += dt; meter = [`Reviving ${q.name}`, this.helpT / T.siegeReviveSec]; } else this.helpT = 0;
      if (this.open_) for (const f of this.foes) if (f?.alive && Math.hypot(f.pos[0], f.pos[2]) > T.siegeStrayM) f.place(this.spot(f.siegeIx, this.w.wave));
      const left = this.w.foes.filter(v => v > 0).length, key = left * 10 + fallen.length;
      if (key !== this.shown) {
        this.shown = key; g.objective(`Wave ${this.w.wave + 1} · ${left} hostile${left === 1 ? '' : 's'} left`);
        g.ui.markers = [...fallen.map(q => ({ target: q.body, label: `Revive ${q.name}` })), ...(left <= 2 ? this.foes.filter(f => f?.alive).map(f => ({ target: f, label: '' })) : [])];
        if (left <= 2 && g.ui.markers.length - fallen.length < left) this.shown = -1;
      }
    }
    if (meter) g.meter(meter[0], meter[1]); else if (g.ui.meter) g.meter(null);
    g.ui.timer = this.w.ph >= 2 ? { left: this.left, label: this.w.ph === 2 ? 'Next wave' : 'Restarting' } : null;
  }
}
