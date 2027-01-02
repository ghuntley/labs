// League Night on the wire. Mirrors services/realtime/big-lebowski-league.mjs.
import { LIMITS } from './aim.js';
import { turn } from './score.js';

export const MODE = 'league-v1';
export const FORMATS = [3, 5, 10];
export const SEATS = 4;
export const STATUS = { choosing: 0, aiming: 1, rolling: 2, ready: 3 };
export const EMOTE = { cheer: 0, clap: 1, groan: 2, wave: 3 };
export const GESTURES = ['cheerOnce', 'clap', 'facepalm', 'wave'];
export const EMOTES = ['cheers', 'applauds', 'groans', 'waves'];

const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0)) + 0;
export const encodeRolls = rolls => rolls.slice(0, 21).map(n => '0123456789a'[ci(n, 0, 10)]).join('');
export const decodeRolls = r => (typeof r === 'string' ? Array.from(r.slice(0, 21), ch => Math.max(0, '0123456789a'.indexOf(ch))) : []);

// The longest legal prefix of a card.
export function legal(rolls, count) {
  const out = [];
  for (const n of rolls) {
    const t = turn(out, count);
    if (t.done || !Number.isInteger(n) || n < 0 || n > t.standing) break;
    out.push(n);
  }
  return out;
}

export function encode(me) {
  const f = ci(me.f, 0, FORMATS.length - 1), r = legal(me.rolls || [], FORMATS[f]);
  const ok = Array.isArray(me.t) && me.t.length === 5 && r.length > 0;
  const m = ok ? ci(me.m, 0, 1023) : 0, k = ok ? ci(me.k, 0, 1023) & m : 0;
  return { g: ci(me.g, 0, 1e6), f, r: encodeRolls(r), t: ok ? me.t.map((v, i) => ci(v, LIMITS[i][0], LIMITS[i][1])) : [], m, k, c: ci(me.c, 0, 7), x: ci((me.x || 0) * 100, -50, 50), s: ci(me.s, 0, 3) };
}

const name = n => String(n || 'Guest').replace(/^Guest-(\w{4})\w+$/, 'Guest $1').slice(0, 16);

// What this client knows of the room. `me` is the card it reports.
export class Room {
  constructor(link) {
    this.link = link; this.me = { g: 0, f: 1, rolls: [], t: [], m: 0, k: 0, c: 0, x: 0, s: 0 };
    this.w = null; this.peers = new Map(); this.news = []; this.live = false; this.id = null; this.emoteAt = 0;
    this.session = {
      mode: MODE, hz: () => (this.peers.size ? 4 : 1),
      state: () => (this.w ? encode(this.me) : null),
      on: {
        status: s => { if (s !== 'live') { this.live = false; this.w = null; this.peers.clear(); this.news.push({ k: 'lost' }); } },
        view: (v, first) => this.view(v, first),
        event: (e, seat) => { const p = this.peers.get(seat); if (p && GESTURES[e.k]) this.news.push({ k: 'emote', p, e: e.k }); },
      },
    };
  }
  view(v, first) {
    const w = v.shared; if (!w || !Array.isArray(w.seats)) return;
    const seat = this.link.seat, was = this.w;
    if (first || !this.live) {
      const same = this.id === v.roomId && this.me.g === w.g;
      this.id = v.roomId; this.live = true; this.peers.clear();
      this.w = w; this.adopt(w, same);
    }
    this.w = w;
    if (was && !first && was.g !== w.g) this.news.push({ k: 'round', w });
    if (was && !first && was.g === w.g && was.ph !== 2 && w.ph === 2) this.news.push({ k: 'over', w });
    const seen = new Set();
    for (const s of w.seats) {
      if (s.seatId === seat) continue;
      const mem = v.members.find(m => m.seatId === s.seatId); if (!mem) continue;
      seen.add(s.seatId);
      let p = this.peers.get(s.seatId);
      const rolls = s.r ? decodeRolls(s.r) : [];
      if (!p) { p = { id: s.seatId, name: name(mem.name), lane: s.lane, rolls, n: rolls.length, queue: [], on: !!s.on, g: w.g }; this.peers.set(s.seatId, p); if (!first && was) this.news.push({ k: 'join', p }); }
      if (p.g !== w.g) { p.g = w.g; p.queue = []; p.n = 0; p.reset = true; }
      if (rolls.length > p.n) {
        if (rolls.length === p.n + 1 && s.t?.length === 5 && s.on) p.queue.push({ t: s.t, m: s.m, k: s.k, n: rolls.length });
        else p.queue = [];
        p.n = rolls.length;
      }
      Object.assign(p, { rolls, on: !!s.on, c: s.c, done: !!s.done, in: !!s.in, pts: s.pts, k: s.k, x: (mem.state?.x || 0) / 100, s: mem.state?.s || 0, ready: !!s.ready });
    }
    for (const [id, p] of this.peers) if (!seen.has(id)) { this.peers.delete(id); this.news.push({ k: 'leave', p }); }
  }
  // Fits the local card into the room just entered.
  adopt(w, same) {
    const me = this.me;
    if (same) return;
    if (me.s && (w.ph === 0 && !w.by || (w.ph === 1 && w.f === me.f))) me.g = w.g;
    else if (me.s) { me.g = 0; this.news.push({ k: 'apart', w }); }
    else me.g = w.g;
  }
  get others() { return [...this.peers.values()].filter(p => p.on); }
  get count() { return this.others.length; }
  // Whether the local card belongs to the room's current round.
  get together() { return this.live && !!this.w && this.me.g === this.w.g; }
  // The format someone else has fixed for this round, or -1.
  get fixed() { const w = this.w; return this.live && w && (w.ph === 1 || (w.ph === 0 && w.by && w.by !== this.link.seat)) ? w.f : -1; }
  get left() { const w = this.w; return w && w.end ? Math.max(0, (w.end - this.link.now()) / 1000) : 0; }
  begin(f) { Object.assign(this.me, { g: this.w ? this.w.g : 0, f, rolls: [], t: [], m: 0, k: 0, s: STATUS.aiming }); this.send(); }
  send() { if (this.live) this.link.flush(); }
  emote(k) {
    if (!this.live || !this.count) return false;
    const now = this.link.now(); if (now < this.emoteAt) return false;
    this.emoteAt = now + 1200; this.link.emit({ k }); return true;
  }
  take() { return this.news.splice(0); }
}
