// Live play: companions travelling the story together, and the co-op tournament.
// Solo play starts first and never waits on the network.
import { ROAD, ARENA, BOARDS as IDS, BODIES, HEROES, EMOTES, EV, F, MAX, POT, packBody, readBody, q } from '../engine/wire.js';
import { Actor } from '../engine/actor.js';
import { CLIPS } from '../engine/vocab.js';
import { CLIP_INFO } from '../anim/info.js';
import { CHAPTERS } from '../engine/chapters.js';
import { hash, follow, followAngle, dist } from '../engine/math.js';
import { arenaChapter, ARENA_HEROES } from '../play/arena.js';
import { SETS } from '../engine/registry.js';

export const BOARDS = { [IDS.story]: 'Best chapter', [IDS.arena]: 'Tournament' };
const CLIP_IDS = ['', ...new Set([...Object.keys(CLIPS), ...Object.keys(CLIP_INFO)])], CLIP_IX = new Map(CLIP_IDS.map((c, i) => [c, i]));
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'invalid_mode', 'not_found'];
const COLORS = ['#7fd0ff', '#ff9ad5', '#b6e04a', '#ffb35c', '#c9a6ff', '#6ff0d0'];
const EMOTE_TEXT = { wave: 'waves', cheer: 'cheers', laugh: 'laughs', dance: 'dances', bow: 'bows', flex: 'shows off' };
const NET = { sendSec: 0.12, idleSendSec: 0.5, eventSec: 0.15, retryMs: 1500, retryMaxMs: 30000, cheerCoolSec: 20, cheerHeal: 15, pointsPerDeed: 100 };

export const placeOf = g => (g.setId ? (hash(g.setId + '/' + g.variant) % MAX.place) + 1 : 0);
const bodyIx = a => { const i = BODIES.indexOf(`${a.who}:${a.costume}`); return i >= 0 ? i : Math.max(0, BODIES.indexOf(a.who)); };
const family = i => BODIES[i].split(':')[0];

export class Online {
  constructor(hooks) { this.hooks = hooks; this.status = 'off'; this.client = null; this.room = null; this.epoch = 0; this.peers = new Map(); this.fails = 0; this.emoteN = 0; this.reset(); }
  reset() { this.live = false; this.deeds = 0; this.ev = 0; this.evq = []; this.hits = new Map(); this.sendT = 0; this.evT = 0; this.world = null; this.boons = -1; this.ops = []; this.ack = 0; this.inflight = 0; this.body = null; this.cheerT = 0; }
  setClient(c) {
    this.client = c;
    c.onStatus(s => { if (!this.g) return; if (s === 'retrying' || s === 'offline') { this.drop(); this.status = 'retrying'; } else if (s === 'closed') { this.stopped = true; this.drop(); this.status = 'off'; } });
    if (this.g) this.connect();
  }
  modes() {
    return [{ id: 'arena', title: 'Tournament Together', blurb: 'Up to four heroes hold the DuLoc arena through ten rounds of knights. Friends from the story fill in when you play alone.', board: IDS.arena,
      picks: ARENA_HEROES.map(h => ({ who: h, label: { shrek: 'Shrek', donkey: 'Donkey', fiona: 'Fiona', 'fiona:ogre': 'Ogre Fiona' }[h] })),
      chapter: o => arenaChapter({ sets: SETS, ...o, online: !!this.client && this.hooks.prefs?.online !== false && !o.solo }) }];
  }
  join(g, info) {
    this.leave();
    if (info.kind === 'arena' && (this.hooks.prefs?.online === false || info.solo)) return;
    this.g = g; this.info = info; this.mode = info.kind === 'arena' ? ARENA : ROAD; this.stopped = false; this.fails = 0;
    if (this.mode === ARENA) {
      const self = this;
      this.ref = { get seat() { return self.seat; }, get world() { return self.live ? self.world : null; }, peer: id => self.peers.get(id)?.a,
        step(dt, body, ops) { self.body = body; for (const o of ops) self.op(o); } };
      if (g.arena) g.arena.link = this.ref;
    }
    this.connect();
  }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch {} }
    this.drop(); this.g = null; this.joining = false; this.status = 'off';
  }
  drop() { for (const p of this.peers.values()) this.unsee(p); this.peers.clear(); this.reset(); }
  async connect() {
    if (!this.g || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.status = 'off'; return; }
    clearTimeout(this.timer); this.joining = true; this.status = 'connecting';
    const ep = this.epoch; let ended = false; const cur = () => !ended && ep === this.epoch;
    const retry = (why, wait = 0) => {
      if (!cur()) return; ended = true; this.room = null; this.drop();
      if (FATAL.includes(why)) { this.stopped = true; this.status = 'off'; return; }
      this.status = 'retrying';
      this.timer = setTimeout(() => this.connect(), Math.max(wait || 0, Math.min(NET.retryMaxMs, NET.retryMs * 2 ** this.fails++)) * (0.8 + Math.random() * 0.4));
    };
    try {
      const h = await this.client.joinLive(this.mode, { onView: v => cur() && this.sync(v), onClose: r => retry(r), onEvent: (e, seat) => cur() && this.live && this.heard(e, seat) });
      if (cur()) { this.room = h; this.fails = 0; this.ev = 0; this.sync(h.view); this.flush(); } else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }

  sync(v) {
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false); if (!me || !v.shared) return;
    if (!this.live || this.seat !== me.seatId || this.roomId !== v.roomId) {
      const ev = this.ev; this.drop(); this.ev = ev; this.live = true; this.seat = me.seatId; this.roomId = v.roomId; this.first = true;
      this.deeds = me.state?.d ?? 0; this.ack = me.state?.n ?? 0; this.boons = v.shared.boons ?? 0;
    } else if (this.mode === ARENA) { const done = Math.max(0, (me.state?.n ?? 0) - this.ack); this.ops.splice(0, done); this.inflight = Math.max(0, this.inflight - done); this.ack += done; }
    this.status = 'live';
    if (this.mode === ARENA && this.world && this.world.g !== v.shared.g) this.ops.splice(this.inflight);
    this.world = v.shared;
    if (this.mode === ROAD && v.shared.boons > this.boons) { this.boons = v.shared.boons; if (this.peers.size) this.boon(); }
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue;
      seen.add(m.seatId); let p = this.peers.get(m.seatId);
      if (!p) { this.peers.set(m.seatId, p = { id: m.seatId, name: String(m.name).replace(/^Guest-?/i, 'Traveller ').slice(0, 18), color: COLORS[m.seatId % COLORS.length], seq: -1, a: null }); if (!this.first) this.hooks.feed?.(`${p.name} joined`); }
      if (m.seq !== p.seq) { p.seq = m.seq; p.s = readBody(m.state.b); p.c = m.state.c; p.sc = m.state.s; p.w = m.state.w; }
    }
    for (const [id, p] of this.peers) if (!seen.has(id)) { this.unsee(p); this.peers.delete(id); this.hooks.feed?.(`${p.name} left`); }
    this.first = false;
  }

  // ------------------------------------------------------------ outgoing
  op([k, id, d]) {
    for (let i = this.ops.length - 1; i >= this.inflight; i--) { const o = this.ops[i]; if (o[1] === id && o[0] !== 2 && k !== 2 && o[2] + d <= MAX.hit) { o[2] += d; o[0] = Math.max(o[0], k); return; } }
    if (this.ops.length < 30) this.ops.push([k, id, d]);
  }
  emit(k, i = 0, v = 0) { if (this.live && this.peers.size && this.evq.length < 10) this.evq.push({ k, w: this.mode === ARENA ? 0 : placeOf(this.g), i: q(i, 0, 1023), v: q(v, 0, 1000) }); }
  packet() {
    const g = this.g, a = g.player; if (!a) return null;
    const C = this.mode === ARENA ? g.arena?.center || [0, 0, 0] : [0, 0, 0];
    const flags = (a.grounded === false && a.mode === 'walk' ? F.AIR : 0) | (a.up ? 0 : F.DOWN) | (!a.visible || g.cine || a.mount || (this.mode === ROAD && (g.control !== 'walk' || g.cam.back)) || g.ui.game && g.control === 'none' ? F.HIDE : 0) | (a.act?.hold ? F.HOLD : 0) | (a.sneaking ? F.SNEAK : 0);
    const b = packBody({ x: a.pos[0] - C[0], y: a.pos[1] - C[1], z: a.pos[2] - C[2], yaw: a.yaw, speed: a.speed, who: bodyIx(a), stance: CLIP_IX.get(a.stance) || 0, act: a.act ? CLIP_IX.get(a.act.clip) || 0 : 0, n: a.acts, flags, hp: a.hp / (a.maxHp || 100) });
    if (this.mode === ROAD) return { c: q(this.info.chapter, 0, 63), s: q(g.index, 0, 63), w: placeOf(g), b, d: this.deeds };
    if (!this.world || g.arena?.ref !== this.ref) return null;
    if (g.arena.gen !== this.world.g) b[9] &= ~F.DOWN;
    const n = this.inflight || Math.min(MAX.cmds, this.ops.length);
    return { g: this.world.g, b, n: this.ack + n, q: this.ops.slice(0, n) };
  }
  flush() { if (!this.room || !this.live || !this.g) return; const s = this.packet(); if (s && this.room.send(s) && s.q) this.inflight = s.q.length; }

  event(e, g) {
    if (g !== this.g || !this.live || this.mode !== ROAD) return;
    const deed = n => { this.deeds = Math.min(MAX.count, this.deeds + n); };
    if (e.type === 'hurt' && e.src === g.player && !e.remote && e.target.side === 'foe') { const i = g.sys.fighters.indexOf(e.target); if (i >= 0) this.hits.set(i, (this.hits.get(i) || 0) + e.dmg / e.target.maxHp * 1000); }
    else if (e.type === 'ko' && e.target.side === 'foe' && !e.remote) deed(2);
    else if (e.type === 'score' && (e.why === 'secret' || e.why === 'prompt')) deed(e.why === 'secret' ? 5 : 1);
    else if (e.type === 'score' && !g.sys?.fight && e.n > 0) { this.earned = (this.earned || 0) + e.n; const n = Math.floor(this.earned / NET.pointsPerDeed); if (n) { this.earned -= n * NET.pointsPerDeed; deed(Math.min(n, 3)); } }
    else if (e.type === 'sceneDone') deed(3);
    else if (e.type === 'roar') this.emit(EV.ROAR);
  }
  emote() {
    const g = this.g, a = g?.player; if (!a || !g.free || !a.up) return;
    const i = this.emoteN++ % EMOTES.length, clip = EMOTES[i];
    a.play(clip, { dur: 1.4, upper: a.speed > 0.5 }); g.fx('notes', { pos: a.eye });
    this.emit(EV.EMOTE, i);
    if (this.mode === ROAD && this.live) this.deeds++;
    if (this.cheerT <= 0 && [...this.peers.values()].some(p => p.a)) { this.cheerT = NET.cheerCoolSec; this.emit(EV.CHEER); }
  }

  // ------------------------------------------------------------ incoming
  heard(e, seat) {
    const p = this.peers.get(seat), g = this.g; if (!p || !g) return;
    if (this.mode === ROAD && e.w !== placeOf(g)) return;
    const a = p.a;
    if (e.k === EV.EMOTE && a) { const clip = EMOTES[e.i]; a.play(clip, { dur: 1.4 }); g.fx('notes', { pos: a.eye }); this.hooks.feed?.(`${p.name} ${EMOTE_TEXT[clip]}`); }
    else if (e.k === EV.CHEER && a && g.player?.up && g.sys?.fight) { g.sys.heal(NET.cheerHeal); g.sys.spirit = Math.min(1, g.sys.spirit + 0.25); g.fx('sparkle', { pos: g.player.chest }); this.hooks.feed?.(`${p.name}'s cheer lifts you`); }
    else if (e.k === EV.ROAR && a) { g.fx('roar_wave', { pos: a.eye, dir: [Math.sin(a.yaw), 0, Math.cos(a.yaw)] }); g.sound(a.who === 'donkey' ? 'bray' : a.who === 'shrek' ? 'roar' : 'whoosh_big', { pos: a.pos, vol: 0.5 }); }
    else if (e.k === EV.HIT && this.mode === ROAD && p.c === this.info.chapter && p.sc === g.index && g.sys?.fight) {
      const t = g.sys.fighters[e.i];
      // Help, but leave the last blow and scripted floors to the owner of this fight.
      if (t?.up && t.side === 'foe' && t.f && !t.f.spec.boss) { const n = Math.min(e.v / 1000 * t.maxHp * 0.5, t.hp - Math.max(1, t.f.floor || 0)); if (n > 0) g.sys.hurt(t, n, a, { remote: true, knock: 1 }); }
    }
  }
  boon() {
    const g = this.g, a = g.player; if (!a) return;
    if (a.up) { g.sys.heal(); g.sys.spirit = 1; }
    g.fx('magic_burst', { pos: a.chest }); g.sound('magic_chime'); g.toast('Fellowship! Your company earned a boon.', 3);
  }

  // ------------------------------------------------------------ companions in the world
  unsee(p) { if (p.a) { p.a.gone = true; this.g?.guests.delete(p.a.id); p.a = null; } }
  cast(p) {
    // Two of the same hero look odd in the story, so a double becomes another friend.
    let i = p.s.who; const me = this.g.player;
    if (this.mode === ROAD && me) {
      const taken = new Set([me.who, ...[...this.peers.values()].filter(o => o !== p && o.a).map(o => o.a.who)]);
      if (taken.has(family(i))) i = HEROES.find(h => !taken.has(family(h))) ?? [10, 11, 12, 13].find(h => !taken.has(family(h))) ?? i;
    }
    return BODIES[i];
  }
  update(g, dt) {
    if (g !== this.g) return;
    if (this.mode === ARENA && g.arena && !g.arena.link) g.arena.link = this.ref;
    if (!this.live) return;
    this.cheerT -= dt;
    if ((this.sendT -= dt) <= 0) { this.sendT = this.peers.size || this.ops.length || this.mode === ARENA ? NET.sendSec : NET.idleSendSec; this.flush(); }
    if ((this.evT -= dt) <= 0) {
      this.evT = NET.eventSec; let e = this.evq.shift();
      if (!e && this.hits.size) { const [i, v] = this.hits.entries().next().value; this.hits.delete(i); e = { k: EV.HIT, w: placeOf(g), i: q(i, 0, 1023), v: q(v, 1, 1000) }; }
      if (e) this.room?.emit({ n: ++this.ev, ...e });
    }
    const here = placeOf(g), C = this.mode === ARENA ? g.arena?.center || [0, 0, 0] : [0, 0, 0];
    for (const p of this.peers.values()) {
      const s = p.s, show = s && (this.mode === ARENA || (p.w === here && !g.cine && !g.cam.back && !(s.flags & F.HIDE)));
      if (!show) { this.unsee(p); continue; }
      const pos = [s.x + C[0], s.y + C[1], s.z + C[2]];
      if (p.a && p.who !== s.who) this.unsee(p);
      if (!p.a) {
        const a = p.a = new Actor(g, 'guest' + p.id, this.cast(p), { name: p.name, solid: false, seed: p.id });
        a.brain = () => true; a.pos = pos; a.yaw = s.yaw; a.side = 'none'; p.who = s.who; p.n = s.n; g.guests.set(a.id, a);
        if (s.flags & F.DOWN) a.play('knockdown', { from: 1 });
      }
      const a = p.a;
      if (dist(a.pos, pos) > 8) { a.pos = pos; a.warps++; } else for (let k = 0; k < 3; k++) a.pos[k] = follow(a.pos[k], pos[k], 10, dt);
      a.yaw = followAngle(a.yaw, s.yaw, 12, dt); a.speed = s.speed; a.dir = [Math.sin(a.yaw), 0, Math.cos(a.yaw)];
      a.grounded = !(s.flags & F.AIR); a.sneaking = !!(s.flags & F.SNEAK); a.hp = s.hp * 100;
      const st = CLIP_IDS[s.stance] || 'idle'; if (a.stance !== st) a.stance = st;
      if (s.n !== p.n) { p.n = s.n; const c = CLIP_IDS[s.act]; if (c) a.play(c, { hold: !!(s.flags & F.HOLD) }); }
      else if (!s.act && a.act?.ended) a.halt();
    }
  }
  extras(g) {
    if (g !== this.g || !this.live) return {};
    const guests = [], elsewhere = [];
    for (const p of this.peers.values()) { if (p.a) guests.push(p); else if (this.mode === ROAD && CHAPTERS[p.c] && (p.c !== this.info.chapter || p.sc !== g.index)) elsewhere.push({ name: p.name, ch: p.c, sc: p.sc }); }
    return { guests, elsewhere };
  }
  get label() {
    if (!this.g || this.status === 'off') return '';
    if (this.status !== 'live') return this.status === 'connecting' ? 'Looking for company…' : '';
    const n = this.peers.size;
    if (this.mode === ARENA) return n ? `${n + 1} heroes together` : 'Open arena · others may join';
    if (!n) return '';
    const near = [...this.peers.values()].filter(p => p.a).length;
    return `${near ? `${near} companion${near > 1 ? 's' : ''} here` : `${n} traveller${n > 1 ? 's' : ''} elsewhere`} · fellowship ${Math.round((this.world?.pot || 0) / POT * 100)}%`;
  }
}
