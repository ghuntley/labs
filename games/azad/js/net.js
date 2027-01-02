// Live play: refereed tables and the open hall. Solo play never waits on any of this.
import { QUICK, ROOM, HALL, encode, unpack, validPacket, validPresence } from '../core/wire.js';

const NAMES = ['Adascur', 'Veyrin', 'Oskil', 'Imreth', 'Talvane', 'Sorrel', 'Kesh', 'Marrow', 'Ilyan', 'Dovrey', 'Hesper', 'Corvan', 'Ysolde', 'Brannoc', 'Nerith', 'Quillan'];
export function alias(name) {
  const m = /^Guest-([0-9A-F]+)/i.exec(name || '');
  if (!m) return String(name || 'Rival').slice(0, 18);
  const n = parseInt(m[1].slice(0, 6), 16); return `${NAMES[n % 16]} ${NAMES[(n >> 4) % 16].slice(0, 1)}.`;
}
export const aliasOf = id => alias(`Guest-${String(id).slice(0, 8)}`);
const ERRORS = {
  not_found: 'No table with that code.', full: 'That table is full.', wrong_phase: 'That game has already begun.', expired: 'No rival came to the table.',
  owner_left: 'The host closed the table.', rate_limited: 'Too many attempts. Wait a moment.', busy: 'The halls are crowded. Try again shortly.',
  already_seated: 'You are already seated in another tab.', room_gone: 'The table was lost.', replaced: 'This game continued in another tab.', invalid: 'That code does not look right.',
};
export const explain = c => ERRORS[c] || 'The live halls cannot be reached. Solo play still works.';
export const EMOTES = [['Bow', 'bow'], ['Nod', 'nod'], ['Well played', 'upnod'], ['Hmm', 'shrug'], ['No!', 'shake'], ['Look there', 'point']];
const cm = v => Math.max(-6000, Math.min(6000, Math.round(v * 100)));
const cr = a => Math.round(Math.atan2(Math.sin(a), Math.cos(a)) * 100);

// ------------------------------------------------------------ refereed tables
export class Lobby {
  constructor(client, on) {
    this.client = client; this.on = on; this.ticket = 0; this.room = null; this.session = null;
    client.onStatus(s => { if (this.session) { this.session.connected = s === 'online'; this.session.on?.status?.(s === 'online'); } });
  }
  async enter({ quick, code, pr = 1, b = 3, k = 0 }) {
    this.leave();
    const ticket = ++this.ticket, live = () => ticket === this.ticket; this.pick = { pr, b, k }; this.quick = !!quick;
    const opts = { mode: quick ? QUICK : ROOM, onView: v => { if (live()) this.view(v); },
      onClose: r => { if (!live()) return; this.room = null; clearInterval(this.beat); const s = this.session; this.session = null; if (s) s.close(r); else if (r !== 'left') this.on.closed(r); } };
    if (code) opts.code = code;
    try {
      let room;
      for (let i = 0; ; i++) {
        try { room = await (code ? this.client.joinRoom(opts) : this.client.createRoom(opts)); break; }
        catch (e) { if (e.code === 'already_seated' && i < 6 && live()) { await new Promise(r => setTimeout(r, 350)); continue; } throw e; }
      }
      if (!live()) { room.leave(); return; }
      this.room = room; this.beat = setInterval(() => this.pulse(), 250); this.view(room.view);
    } catch (e) { if (live()) this.on.closed(e.code || 'offline'); }
  }
  get host() { return !!this.last && this.last.ownerId === this.client.playerId; }
  start() { return this.room ? this.room.start().catch(e => this.on.problem?.(e.code)) : null; }
  pulse() {
    if (!this.room || this.last?.phase !== 'running') return;
    if (this.session) this.session.pulse(this.room); else this.room.send({ n: 0, ...this.pick });
  }
  view(v) {
    this.last = v; const m = v.match;
    if (m && (v.phase === 'running' || v.phase === 'finished')) {
      if (m.down) { const s = this.session; this.leave(); if (s) s.close('busy'); else this.on.closed('busy'); return; }
      if (!m.g) { if (v.phase === 'finished') { this.leave(); this.on.closed('room_gone'); } else { this.on.lobby(v, this); this.pulse(); } return; }
      if (!this.session) {
        try { this.session = new NetTable(this, m); } catch { this.leave(); this.on.closed('room_gone'); return; }
        this.session.apply(v); this.on.start(this.session);
      } else this.session.apply(v);
      return;
    }
    this.on.lobby(v, this);
  }
  leave() { this.ticket++; clearInterval(this.beat); const r = this.room; this.room = null; this.session = null; this.last = null; try { r?.leave(); } catch { /* gone */ } }
}

class NetTable {
  constructor(lobby, m) {
    this.lobby = lobby; this.me = m.me; this.ids = m.ids; this.n = m.ack || 0; this.flight = null; this.seen = 0; this.rev = -1; this.connected = true; this.on = null; this.inbox = []; this.beat = 0; this.pos = null; this.over = '';
    this.state = this.read(m); this.seen = m.ev.length ? m.ev[m.ev.length - 1].n : 0; this.rev = m.rev;
  }
  read(m) { const s = unpack(m.g); s.pl.forEach((p, i) => { p.name = i < this.ids.length ? (i === this.me ? 'You' : aliasOf(this.ids[i])) : `${p.name} (house)`; }); return s; }
  listen(on) { this.on = on; for (const b of this.inbox.splice(0)) on.batch(b.s, b.ev); if (this.over) on.closed(this.over); }
  apply(v) {
    const m = v.match;
    this.left = m.left; this.leftAt = performance.now(); this.others = m.pos; this.auto = m.auto;
    this.away = this.ids.map(id => !v.members.some(x => x.playerId === id && x.online));
    let acked = false;
    if (this.flight && m.ack >= this.flight.n) { this.flight = null; acked = true; if (m.err) this.on?.error(m.err); }
    if (m.rev !== this.rev) {
      this.rev = m.rev; const ev = m.ev.filter(e => e.n > this.seen); if (ev.length) this.seen = ev[ev.length - 1].n;
      try { this.state = this.read(m); } catch { return; }
      if (this.on) this.on.batch(this.state, ev); else this.inbox.push({ s: this.state, ev });
    } else if (acked) this.on?.idle();
  }
  get clock() { return Math.max(0, (this.left || 0) - (performance.now() - this.leftAt)); }
  send(a) {
    if (this.over) return 'The table has closed';
    if (!this.connected) return 'Reconnecting…';
    if (this.flight) return 'Waiting for the table';
    const s = encode(a); if (!s) return 'Not possible';
    this.flight = { n: ++this.n, a: s }; this.pulse(this.lobby.room, true); return '';
  }
  stand(x, z, r) { this.pos = { x: cm(x), z: cm(z), r: cr(r) }; }
  pulse(room, now) {
    if (!room || this.state.over) return;
    const key = this.pos ? `${this.pos.x >> 4},${this.pos.z >> 4},${this.pos.r >> 4}` : '';
    if (!now && !this.flight && key === this.sentKey && ++this.beat < 6) return;
    this.beat = 0; this.sentKey = key;
    const pkt = { n: this.n, ...(this.pos || {}) }; if (this.flight) pkt.a = this.flight.a;
    if (validPacket(pkt)) room.send(pkt);
  }
  close(r) { if (this.over) return; this.over = r; this.on?.closed(r); }
  leave() { this.on = null; if (this.lobby.session === this) this.lobby.leave(); }
}

// ------------------------------------------------------------ the open hall
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
export class Hall {
  constructor(on = {}) { this.on = on; this.client = null; this.room = null; this.want = false; this.epoch = 0; this.fails = 0; this.peers = new Map(); this.status = 'off'; this.ev = 0; this.t = 0; addEventListener('online', () => { if (this.want && !this.room) this.join(); }); }
  setClient(c) { this.client = c; c.onStatus(s => { if (!this.want || this.stopped) return; if (s === 'retrying' || s === 'offline') this.drop('retrying'); if (s === 'closed') { this.stopped = true; this.drop('off'); } }); if (this.want) this.join(); }
  set(s) { if (s !== this.status) { this.status = s; this.on.status?.(s); } }
  attach() { if (!this.want) { this.want = true; this.stopped = false; this.fails = 0; } this.join(); }
  leave() { this.epoch++; clearTimeout(this.timer); const r = this.room; this.room = null; try { r?.leave(); } catch { /* gone */ } this.want = false; this.joining = false; this.drop('off'); }
  drop(s) { this.peers.clear(); this.set(s); }
  async join() {
    if (!this.want || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.unavailable ? 'off' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true; const ep = this.epoch; let ended = false;
    const cur = () => !ended && ep === this.epoch;
    const retry = (why, wait = 0) => { if (!cur()) return; ended = true; this.room = null; if (FATAL.includes(why)) { this.stopped = true; this.drop('off'); return; } this.drop('retrying'); this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(30000, 1500 * 2 ** this.fails++)) * (0.8 + Math.random() * 0.4)); };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(HALL, { onView: v => { if (cur()) this.sync(v); }, onClose: r => retry(r), onEvent: (e, seat) => { const p = cur() && this.peers.get(seat); if (p) this.on.emote?.(p, e.k); } });
      if (cur()) { this.room = h; this.fails = 0; this.ev = 0; this.t = 0; this.key = ''; this.sync(h.view); } else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); } finally { if (ep === this.epoch) this.joining = false; }
  }
  sync(v) {
    if (!this.want) return;
    const seen = new Set();
    for (const m of v.members) {
      if (m.playerId === this.client.playerId || !m.online || !m.state) continue;
      seen.add(m.seatId); const s = m.state; let p = this.peers.get(m.seatId);
      if (!p) { p = { id: m.seatId, name: alias(m.name), e: s.e }; this.peers.set(m.seatId, p); }
      else if (s.e > p.e) { p.e = s.e; this.on.triumph?.(p); }
      Object.assign(p, { x: s.x / 100, z: s.z / 100, r: s.r / 100, v: s.v, m: s.m, score: s.p, g: s.g });
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) this.peers.delete(id);
    this.set('live');
  }
  update(dt, st) {
    if (!this.room || this.status !== 'live' || (this.t -= dt) > 0) return;
    this.t = 0.2;
    const pkt = { x: cm(st.x), z: cm(st.z), r: cr(st.r), v: st.v, m: st.m, p: Math.max(0, Math.min(100000, Math.round(st.p))), g: st.g & 63, e: st.e };
    const key = JSON.stringify(pkt); if (key === this.key || !validPresence(pkt)) return;
    if (this.room.send(pkt)) this.key = key;
  }
  emote(k) { if (this.room && this.status === 'live') this.room.emit({ n: ++this.ev, k }); }
}
