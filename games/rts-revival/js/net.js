// Live duels over /sdk/labs.js. The hub referees; we send numbered orders
// and resend any it has not acknowledged.
import { F } from './tuning.js';
import { makeView, applySnap, unpackEvent, encodeCmd, MAX_BATCH } from '../core/wire.js';

const NAMES = ['Maren', 'Corwin', 'Isolde', 'Tarek', 'Sefa', 'Brannoc', 'Lio', 'Nerys', 'Oskar', 'Yara', 'Caius', 'Thessaly', 'Rook', 'Anouk', 'Dario', 'Wren'];
export function admiral(name) {
  const m = /^Guest-([0-9A-F]+)/i.exec(name || '');
  if (!m) return String(name || 'Rival').slice(0, 16);
  const n = parseInt(m[1].slice(0, 6), 16);
  return `Admiral ${NAMES[n % 16]}`;
}
export const ERRORS = {
  not_found: 'No duel with that code.', full: 'That duel already has two commanders.', wrong_phase: 'That duel has already started.',
  expired: 'No rival found.', owner_left: 'Your host closed the duel.', rate_limited: 'Too many attempts. Wait a moment.',
  busy: 'The seas are crowded. Try again shortly.', already_seated: 'You are already in a duel in another tab.',
  room_gone: 'The duel was lost.', replaced: 'This duel continued in another tab.', invalid: 'That code doesn’t look right.',
};
export const explain = c => ERRORS[c] || 'Can’t reach the live seas. Solo battles still work.';

export class Lobby {
  constructor(client, on) { this.client = client; this.on = on; this.ticket = 0; this.room = null;
    client.onStatus(s => { if (this.room || this.session) { const ok = s === 'online'; if (this.session) this.session.connected = ok; this.on.status?.(ok); } });
  }
  async enter({ quick, code, faction, steward }) {
    this.leave();
    const ticket = ++this.ticket; this.pick = { f: faction, s: steward }; this.quick = quick;
    const live = () => ticket === this.ticket;
    const opts = { mode: quick ? 'quick-v1' : 'duel-v1', code,
      onView: v => { if (live()) this.view(v); },
      onClose: r => { if (!live()) return; this.room = null; clearInterval(this.beat); const s = this.session; this.session = null; if (s) s.closed(r); else if (r !== 'left') this.on.closed(r); } };
    try {
      // a just-left seat may take a moment to clear
      let room;
      for (let i = 0; ; i++) {
        try { room = await (code ? this.client.joinRoom(opts) : this.client.createRoom(opts)); break; }
        catch (e) { if (e.code === 'already_seated' && i < 5 && live()) { await new Promise(r => setTimeout(r, 300)); continue; } throw e; }
      }
      if (!live()) { room.leave(); return; }
      this.room = room;
      this.beat = setInterval(() => this.pulse(), F.heartbeatMs);
      this.view(room.view);
    } catch (e) { if (live()) this.on.closed(e.code || 'offline'); }
  }
  pulse() {
    if (!this.room) return;
    if (this.session) this.session.pulse(this.room);
    else this.room.send({ n: 0, f: this.pick.f, s: this.pick.s, c: '' });
  }
  view(v) {
    this.last = v;
    const m = v.match;
    if (m && (v.phase === 'running' || v.phase === 'finished')) {
      if (m.down) { const s = this.session; this.leave(); if (s) s.closed('busy'); else this.on.closed('busy'); return; }
      if (!m.g) { if (v.phase === 'finished') { this.leave(); this.on.closed('room_gone'); } else this.on.lobby(v, this); return; }
      if (!this.session) {
        const opp = v.members.find(x => x.playerId !== this.client.playerId);
        this.session = new NetSession(this, m, admiral(opp?.name), v.members.find(x => x.playerId === this.client.playerId));
        this.session.apply(v);
        this.on.start(this.session);
      } else this.session.apply(v);
      return;
    }
    this.on.lobby(v, this);
    // Private duels begin as soon as the guest sits down.
    if (!this.quick && v.phase === 'lobby' && v.ownerId === this.client.playerId && v.members.length === 2 && v.members.every(x => x.online) && this.room && !this.starting) {
      this.starting = true;
      this.room.start().catch(() => {}).finally(() => { this.starting = false; });
    }
  }
  leave() {
    this.ticket++; clearInterval(this.beat);
    const r = this.room; this.room = null; this.session = null; this.starting = false;
    r?.leave();
  }
}

class NetSession {
  constructor(lobby, m, rival) {
    this.lobby = lobby; this.online = true; this.me = m.me; this.rival = rival; this.pick = lobby.pick;
    this.view = makeView(); this.events = []; this.queue = []; this.n = m.ack || 0; this.seenEv = 0; this.errN = m.err ? m.err[0] : 0;
    this.connected = true; this.rivalHere = true; this.ready = false; this.at = 0; this.gap = 0; this.errors = []; this.speed = 1;
    this.first = true;
  }
  apply(v) {
    const m = v.match, g = m.g;
    this.rivalHere = v.members.some(x => x.playerId !== this.lobby.client.playerId && x.online);
    this.queue = this.queue.filter(q => q.n > m.ack);
    if (m.err && m.err[0] > this.errN) { this.errN = m.err[0]; this.errors.push(m.err[1]); }
    for (const e of g.ev) { if (e[0] > this.seenEv) { this.seenEv = e[0]; if (!this.first) this.events.push(unpackEvent(e.slice(1))); } }
    this.first = false;
    const now = performance.now();
    const moved = g.k !== this.view.tick;
    applySnap(this.view, g);
    if (moved) { const gap = this.at ? (now - this.at) / 1000 : 0.1; this.at = now; this.avg = this.avg ? this.avg * 0.8 + Math.min(0.4, gap) * 0.2 : 0.12; this.gap = Math.max(0.1, this.avg * 1.1); }
    else if (!this.gap) this.gap = -1;
  }
  send(c) {
    if (this.over || this.view.winner >= 0) return 'Match over';
    if (!this.connected) return 'Reconnecting…';
    if (this.queue.length > 30) return 'Too many orders';
    this.queue.push({ n: ++this.n, s: encodeCmd(c) });
    return '';
  }
  pulse(room) {
    let c = '', n = this.n, k = 0;
    for (const q of this.queue) { if (k >= MAX_BATCH || c.length + q.s.length + 1 > 200) break; c += (k ? ',' : '') + q.s; n = q.n; k++; }
    room.send({ n, f: this.pick.f, s: this.pick.s, c });
  }
  update() { const g = this.gap; this.gap = 0; return g; }
  drain() { const e = this.events; this.events = []; return e; }
  closed(r) { this.over = r; }
  leave() { if (this.lobby.session === this) this.lobby.leave(); }
}
