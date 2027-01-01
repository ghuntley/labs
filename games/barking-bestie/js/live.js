// Keeps the game in a pack: computer dogs at once, live ones when someone else is around.
import { Crew, LocalPack, callsign } from './crew.js';
import { MODE } from './pack.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'not_found'];

export class Session {
  constructor() { this.client = null; this.room = null; this.epoch = 0; this.fails = 0; this.active = false; this.live = null; this.local = null; this.g = null; this.others = 0; this.sendT = 0; this.carry = 0; }
  setClient(c) {
    if (this.client) return; this.client = c;
    c.onStatus(s => { if (s === 'retrying' || s === 'offline' || s === 'closed') this.lost(); });
    addEventListener('online', () => { this.fails = 0; this.join(); });
    this.join();
  }
  get crew() { return this.live ?? this.local?.crew ?? null; }
  get status() {
    if (!this.g) return 'off';
    if (this.live) return 'live';
    if (this.room && this.connected) return 'open';
    return this.active && this.client && !this.dead && navigator.onLine ? 'joining' : 'offline';
  }
  start(g, online = true, seed = (Date.now() % 100000) + 1) {
    this.stop(); this.g = g; this.dead = false; this.fails = 0;
    this.local = new LocalPack(g, seed);
    this.want = online; this.active = online; if (online) this.join();
  }
  stop() { this.want = this.active = false; this.drop(); this.crew?.detach(); this.local = this.live = this.g = null; }
  pause() { this.active = false; this.drop(); this.toLocal(); }
  resume() {
    if (!this.g || !this.want || this.active) return;
    this.active = true; this.fails = 0; clearTimeout(this.timer);
    this.timer = setTimeout(() => this.join(), Math.max(0, 3000 - (Date.now() - (this.leftAt ?? 0))));
  }
  setOnline(on) { this.want = on; if (on) { this.dead = false; this.resume(); } else this.pause(); }
  drop() { this.held = null; this.epoch++; clearTimeout(this.timer); const r = this.room; if (r) this.leftAt = Date.now(); this.room = null; this.connected = false; this.others = 0; try { r?.leave(); } catch { /* already gone */ } }
  toLocal() { if (!this.live) return; this.carry = Math.max(this.carry, this.live.seq); this.live.detach(); this.live = null; this.local?.sync(); }
  lost() { this.held = null; this.connected = false; this.others = 0; this.toLocal(); }
  async join() {
    if (!this.active || !this.client || this.room || this.joining || this.dead || document.hidden) return;
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let over = false; const ok = () => !over && ep === this.epoch;
    const retry = (why, after = 0) => {
      if (!ok()) return; over = true; this.room = null; this.lost();
      if (FATAL.includes(why)) { this.dead = true; return; }
      this.timer = setTimeout(() => this.join(), Math.max(after || 0, Math.min(30000, 1000 * 2 ** this.fails++)) + Math.random() * 500);
    };
    try {
      let first = null, ready = false;
      const room = await this.client.joinLive(MODE, { onView: v => { if (!ok()) return; if (ready) this.view(v); else first = v; }, onClose: r => retry(r) });
      if (ok()) { this.room = room; this.fails = 0; this.carry = 0; ready = true; this.view(first ?? room.view); } else if (!over) room.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { this.joining = false; if (ep !== this.epoch && this.active && !this.room) this.timer = setTimeout(() => this.join(), 600); }
  }
  view(v) {
    if (!v?.shared || !this.active || !this.g) return;
    const on = v.members.filter(m => m.online), me = on.find(m => m.playerId === this.client.playerId);
    if (!me) return this.lost();
    const others = on.filter(m => m !== me);
    this.connected = true; this.others = others.length;
    if (me.state) for (const o of me.state.o) this.carry = Math.max(this.carry, o[0]);
    if (!others.length) return this.toLocal();
    if (!this.live) {
      // Finish a raid already under way with the strays before switching over.
      if (this.g.a.mode === 'raid') { this.held = v; return; }
      this.held = null;
      this.local.crew.detach();
      this.live = new Crew(this.g, { now: () => this.client.now(), live: true }); this.live.me = me.seatId;
      this.live.seq = Math.max(this.carry, v.shared.rows.find(r => r.id === me.seatId)?.ack ?? 0);
      this.live.urgent = true; this.g.emit('liveOn', { n: others.length });
    }
    const c = this.live;
    for (const id of [...c.peers.keys()]) if (!others.some(m => m.seatId === id)) c.peers.delete(id);
    for (const m of others) {
      const p = c.peer(m.seatId, callsign(m.playerId), m.state ?? { l: 0, z: 0, r: 0, m: 5 });
      p.guest = m.name;
    }
    // Two guests can hash to one callsign; number the later ones.
    const used = new Map();
    for (const p of [...c.peers.values()].sort((a, b) => a.id - b.id)) { const base = p.name.replace(/ \d+$/, ''), k = (used.get(base) ?? 0) + 1; used.set(base, k); p.name = k > 1 ? `${base} ${k}` : base; }
    c.apply(v.shared);
  }
  step(dt) {
    if (!this.g) return;
    if (this.live) {
      this.live.step(dt); this.sendT -= dt;
      if (this.room && (this.sendT <= 0 || (this.live.urgent && this.sendT < 1.3))) {
        if (this.room.send(this.live.encode()) !== false) { this.live.urgent = false; this.carry = this.live.seq; }
        this.sendT = 1.5;
      }
    } else { this.local?.step(dt); if (this.held && this.g.a.mode !== 'raid') { const v = this.held; this.held = null; if (this.room) this.view(this.room.view ?? v); } }
  }
}
