// The Shared Weave: wire format, the local copy of the room rules, and the live link.
// Mirrors services/realtime/children-of-time.mjs.
import { T } from './tuning.js';

export const MODE = 'weave-v1';
export const W = { seats: 8, goal: 40, boonMs: 45000, everyMs: 50000, lifeMs: 15000, maxStep: 8, worth: 6 };
const MAX = 1e6, LIM = 2e6;
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));

export const freshWeave = () => ({ kin: 0, boons: 0, until: 0, sig: 0, open: false, by: 0, next: 0 });
export function credit(w, n, now) {
  if (w.until > now) return;
  w.kin = Math.min(W.goal, w.kin + n);
  if (w.kin >= W.goal) { w.boons++; w.until = now + W.boonMs; }
}
export function tickWeave(w, now) {
  if (!w.next) w.next = now + W.everyMs / 2;
  if (w.until && now >= w.until) { w.until = 0; w.kin = 0; }
  if (now >= w.next) {
    if (w.open) { w.open = false; w.by = 0; w.next = now + W.everyMs; }
    else { w.open = true; w.by = 0; w.sig++; w.next = now + W.lifeMs; }
  }
}
export function answer(w, by, now) { if (!w.open) return false; w.open = false; w.by = by; w.next = now + W.everyMs; credit(w, W.worth, now); return true; }

export function encode({ c, b, x = 0, y = 0, z = 0, yaw = 0, active, g = 0, m = 0, k = 0, s = 0 }) {
  const a = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  return { c: ci(c, 0, 63), b: ci(b, 0, 15), p: [ci(x * 10, -LIM, LIM), ci(y * 10, -LIM, LIM), ci(z * 10, -LIM, LIM), ci(a * 100, -400, 400)], f: active ? 1 : 0, g: ci(g * 100, 0, 100), m: ci(m, 0, 255), k: ci(k, 0, MAX), s: ci(s, 0, MAX) };
}
export const decode = s => ({ c: s.c, b: s.b, x: s.p[0] / 10, y: s.p[1] / 10, z: s.p[2] / 10, yaw: s.p[3] / 100, active: !!s.f, g: s.g / 100, m: s.m });
export const nick = n => String(n ?? 'Traveller').replace(/^Guest-/, 'Kin ').slice(0, 14);

// ---- saved progress
export const blankSave = () => ({ at: 0, beat: 0, best: '', seen: '', deeds: 0 });
const int = (v, a, b) => Number.isSafeInteger(v) && v >= a && v <= b;
export const validSave = d => d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 5 &&
  int(d.at, 0, 63) && int(d.beat, 0, 15) && typeof d.best === 'string' && /^([0-9a-z]{3}){0,64}$/.test(d.best) && typeof d.seen === 'string' && /^[0-9a-f]{0,64}$/.test(d.seen) && int(d.deeds, 0, 1e8);
export const bestOf = (d, i) => parseInt(d.best.slice(i * 3, i * 3 + 3) || '0', 36) * 10;
export function withBest(d, i, score) {
  const v = ci(Math.max(1, score / 10), 1, 46655); if (v * 10 <= bestOf(d, i)) return d;
  const s = d.best.padEnd((i + 1) * 3, '0');
  return { ...d, best: s.slice(0, i * 3) + v.toString(36).padStart(3, '0') + s.slice(i * 3 + 3) };
}
// How many scenes of each chapter have been finished at least once.
export const seenOf = (d, i) => parseInt(d.seen[i] ?? '0', 16);
export function withSeen(d, i, n) {
  if (n <= seenOf(d, i)) return d;
  const s = d.seen.padEnd(i + 1, '0');
  return { ...d, seen: s.slice(0, i) + ci(n, 0, 15).toString(16) + s.slice(i + 1) };
}
export function totals(d) { let n = 0, sum = 0; for (let i = 0; i < d.best.length / 3; i++) { const v = bestOf(d, i); if (v) { n++; sum += v; } } return { n, sum }; }

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export class Link {
  constructor(on = {}) {
    this.on = on; this.client = null; this.room = null; this.want = false; this.epoch = 0; this.failures = 0; this.status = 'off';
    this.peers = new Map(); this.weave = null; this.k = 0; this.s = 0; this.ev = 0; this.sendT = 0; this.seat = 0;
    globalThis.addEventListener?.('online', () => { if (this.want && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => {
      if (!this.want || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.want) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.on.status?.(s); } }
  attach() { if (this.want) return; this.want = true; this.stopped = false; this.failures = 0; this.join(); }
  leave() {
    this.want = false; this.epoch++; clearTimeout(this.timer); this.joining = false;
    if (this.room) { const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.drop('off');
  }
  drop(s) { this.peers.clear(); this.weave = null; this.set(s); this.on.change?.(); }
  async join() {
    if (!this.want || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.unavailable ? 'off' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false; const cur = () => !ended && ep === this.epoch;
    const retry = (why, wait = 0) => {
      if (!cur()) return; ended = true; this.room = null;
      if (FATAL.includes(why)) { this.stopped = true; this.drop('off'); return; }
      this.drop('retrying');
      this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.failures++)) * (0.8 + Math.random() * 0.4));
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(MODE, { onView: v => { if (cur()) this.sync(v); }, onClose: r => retry(r), onEvent: (e, seat) => { if (cur()) this.on.event?.(e, this.peers.get(seat)); } });
      if (cur()) { this.room = h; this.failures = 0; this.ev = 0; this.s = 0; this.sync(h.view); this.sendT = 0; } else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); } finally { if (ep === this.epoch) this.joining = false; }
  }
  sync(v) {
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false); if (!me || !v.shared) return;
    this.seat = me.seatId; if (me.state && me.state.k > this.k) this.k = me.state.k;
    const prev = this.weave; this.weave = v.shared; this.set('live');
    const seen = new Set();
    for (const m of v.members) {
      if (m === me || !m.online || !m.state) continue; seen.add(m.seatId);
      const o = this.peers.get(m.seatId), p = { id: m.seatId, name: nick(m.name), ...decode(m.state) };
      this.peers.set(m.seatId, p); this.on.peer?.(p, o);
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) { const o = this.peers.get(id); this.peers.delete(id); this.on.gone?.(o); }
    this.on.weave?.(v.shared, prev); this.on.change?.();
  }
  get live() { return this.status === 'live' && !!this.room; }
  update(dt, sample) {
    if (!this.live) return; this.sendT -= dt; if (this.sendT > 0) return;
    this.sendT = 1 / T.sendHz; this.room.send(encode({ ...sample(), k: this.k, s: this.s }));
  }
  deed(n = 1) { this.k = Math.min(MAX, this.k + n); }
  reply() { if (this.weave?.open) { this.s = this.weave.sig; this.sendT = 0; } }
  emit(t, c, b) { if (this.live && this.peers.size) this.room.emit({ n: ++this.ev, t, c, b }); }
}
