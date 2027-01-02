// The shared Oathbound world: presence, the Unity meter and the Oathgate arena.
import { MODE, NET, OP, validState } from '../core/shared.js';
import { LocalHub } from '../core/arena.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'not_found', 'invalid'];
const A = ['Bright', 'Storm', 'Dawn', 'High', 'Wind', 'Stone', 'Ember', 'Dusk', 'Glass', 'Iron', 'Sky', 'Ash', 'Sun', 'Mist', 'Oath', 'Far'];
const B = ['walker', 'caller', 'warden', 'seeker', 'runner', 'binder', 'singer', 'keeper', 'weaver', 'rider', 'watcher', 'bearer', 'lancer', 'scholar', 'scout', 'herald'];
export function callsign(name) {
  const m = /^Guest-([0-9A-F]+)/i.exec(name || ''); if (!m) return String(name || 'Traveller').slice(0, 16);
  const n = parseInt(m[1].slice(0, 6), 16); return `${A[n % 16]}${B[(n >> 4) % 16]}`;
}

/** Presents either the live room or a private copy through one interface. */
export class Hub {
  constructor(on = {}) {
    this.on = on; this.local = new LocalHub(11); this.live = null; this.ticket = 0; this.tries = 0; this.want = false; this.status = 'off'; this.peers = []; this.evn = 0; this.sendT = 0; this.seen = 0;
  }
  get cur() { return this.live || this.local; }
  get w() { return this.cur.w; }
  get id() { return this.cur.id; }
  get now() { return this.live ? this.client.now() : this.local.now; }
  get online() { return !!this.live; }
  op(o, a = 0, b = 0) {
    if (!this.live) return this.local.op(o, a, b);
    const L = this.live;
    if (o === OP.HIT) { const q = L.q.slice(Math.max(0, L.q.length - (L.n - L.sent))).find(x => x[0] === OP.HIT && x[1] === a); if (q) { q[2] = Math.min(NET.hitCap, q[2] + b); return; } }
    if (L.n - L.ack >= NET.maxOps) return;
    L.n++; L.q.push([o, a, b]); if (L.q.length > NET.maxOps) L.q.shift();
  }
  emit(k, v = 0) { if (this.live) this.room.emit({ n: ++this.evn, k, v }); }
  set(st) { this.status = st; this.on.status?.(st); }

  start(client) { if (!client) return; this.client = client; if (!this.off) this.off = client.onStatus(st => this.transport(st)); this.want = true; this.tries = 0; this.join(); }
  transport(st) {
    if (!this.room) return;
    if (st === 'online') { if (this.lost) { this.lost = false; this.attach(); this.view(this.room.view); } this.set('live'); }
    else if ((st === 'retrying' || st === 'offline') && !this.lost) { this.lost = true; this.detach(); this.set('retrying'); }
  }
  attach() { const me = this.room.view?.members.find(m => m.seatId === this.room.seatId); const n = Math.max(me?.state?.n || 0, this.keepN || 0); this.live = { id: this.room.seatId, w: this.room.view?.shared, n, sent: n, ack: n, q: [] }; this.seen = this.live.w?.logN || 0; this.on.swap?.(); }
  detach() { if (!this.live) return; this.keepN = this.live.n; this.live = null; this.peers = []; this.on.swap?.(); }
  async join() {
    if (!this.want || this.room || this.joining) return;
    const t = ++this.ticket, ok = () => t === this.ticket; this.joining = true; this.set('joining'); let early = null;
    try {
      let room;
      for (let i = 0; ; i++) {
        try { room = await this.client.joinLive(MODE, { onView: v => { if (!ok()) return; if (this.room) { if (!this.lost) this.view(v); } else early = v; }, onEvent: (e, seat) => { if (ok() && this.live) this.on.event?.(e, seat); }, onClose: r => { if (ok()) this.closed(r); } }); break; }
        catch (e) { if (e.code === 'already_seated' && i < 5 && ok()) { await new Promise(r => setTimeout(r, 400)); continue; } throw e; }
      }
      if (!ok()) { room.leave(); return; }
      this.room = room; this.tries = 0; this.lost = false; this.keepN = 0; this.evn = 0; this.attach(); this.view(early ?? room.view); this.set('live');
    } catch (e) { if (ok()) this.failed(e.code || 'offline', e.retryAfterMs); }
    finally { if (ok()) this.joining = false; }
  }
  failed(code, after) {
    if (FATAL.includes(code) || !this.want) { this.want = false; this.set('off'); return; }
    this.set('retrying'); clearTimeout(this.timer);
    this.timer = setTimeout(() => this.join(), Math.max(after || 0, Math.min(30000, 2000 * 2 ** Math.min(this.tries++, 4))));
  }
  closed(r) { this.room = null; this.lost = false; this.detach(); if (r === 'left') return; if (r === 'room_gone') this.failed(r); else { this.want = false; this.set('off'); } }
  stop() { this.want = false; this.ticket++; this.joining = false; clearTimeout(this.timer); const r = this.room; this.room = null; this.lost = false; if (r) { r.leave(); this.detach(); } this.set('off'); }

  view(v) {
    if (!v || !this.live) return; this.live.w = v.shared;
    const me = v.members.find(m => m.seatId === this.live.id); if (me?.state) this.live.ack = Math.max(this.live.ack, me.state.n);
    this.peers = v.members.filter(m => m.online && m.seatId !== this.live.id).map(m => ({ id: m.seatId, name: callsign(m.name), s: m.state }));
    this.logs();
  }
  logs() { const w = this.w; if (!w) return; const key = this.live ? 'seen' : 'lseen'; for (const l of w.log) if (l[0] > (this[key] || 0)) { this[key] = l[0]; this.on.log?.(l); } }
  nameOf(id) { return id === this.id ? 'You' : this.peers.find(p => p.id === id)?.name || 'A traveller'; }

  update(dt, p, h, z) {
    this.state = { p, h, z };
    if (!this.live) { this.local.step(dt, p, z); this.logs(); return; }
    if ((this.sendT -= dt) <= 0) { this.sendT = 0.12; this.flush(); }
  }
  flush() {
    const L = this.live; if (!L || !this.state) return;
    const st = { ...this.state, n: L.n, q: L.q.map(o => [...o]) };
    if (validState(st) && this.room.send(st)) L.sent = L.n;
  }
}
