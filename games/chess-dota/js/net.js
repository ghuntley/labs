// Live play over /sdk/labs.js: a public drop-in court and private rooms.
import { LIVE_MODE, ROOM_MODE } from '../core/wire.js';
import { NetSession } from './session.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
const FIRST = ['Ash', 'Briar', 'Cato', 'Dara', 'Emrys', 'Faye', 'Galen', 'Iris', 'Jory', 'Kestrel', 'Lark', 'Maren', 'Nils', 'Orla', 'Perrin', 'Rhea'];
const LAST = ['Vale', 'Thorne', 'Quill', 'Marsh', 'Crowe', 'Frost', 'Hale', 'Wilde'];
export function callsign(name) {
  const m = /^Guest-([0-9A-F]+)/i.exec(name || '');
  if (!m) return String(name || 'Guest').slice(0, 16);
  const n = parseInt(m[1].slice(0, 6), 16);
  return `${FIRST[n % 16]} ${LAST[(n >> 4) % 8]}`;
}
const ERR = {
  not_found: 'No court with that code.', full: 'That court is full.', wrong_phase: 'That match has already begun.', expired: 'The invitation expired.',
  owner_left: 'The host closed the court.', rate_limited: 'Too many attempts. Wait a moment.', busy: 'Every court is busy. Try again shortly.',
  already_seated: 'You are already seated in another tab.', room_gone: 'The connection to that court was lost.', replaced: 'You continued in another tab.', invalid: 'That code doesn’t look right.',
};
export const explain = c => ERR[c] || 'Can’t reach the live courts. Solo play still works.';

export class Net {
  constructor(client, on) {
    this.client = client; this.on = on; this.ticket = 0; this.room = null; this.session = null; this.want = null; this.tries = 0;
    client.onStatus(s => { if (this.session) this.session.connected = s === 'online'; this.status = s; });
  }
  get active() { return !!this.want; }

  // kind: 'live' | 'create' | 'join'
  async enter(kind, { code, pick, opt }) {
    this.leave();
    this.want = { kind, code, pick, opt }; this.tries = 0;
    await this.connect();
  }
  async connect() {
    const w = this.want; if (!w || this.room || this.joining) return;
    const ticket = ++this.ticket, ok = () => ticket === this.ticket;
    this.joining = true;
    const link = this.link = { heartbeat: w.kind !== 'live', send: p => !!this.room && ok() && this.room.send(p), leave: () => { if (ok()) this.leave(); } };
    const session = new NetSession(link, 0, w.pick, w.opt);
    const opts = { mode: w.kind === 'live' ? LIVE_MODE : ROOM_MODE, code: w.code,
      onView: v => { if (ok()) this.view(v, session); },
      onClose: r => { if (ok()) this.closed(r); } };
    try {
      let room;
      for (let i = 0; ; i++) {
        try { room = await (w.kind === 'live' ? this.client.joinLive(LIVE_MODE, opts) : w.code ? this.client.joinRoom(opts) : this.client.createRoom(opts)); break; }
        catch (e) { if (e.code === 'already_seated' && i < 6 && ok()) { await new Promise(r => setTimeout(r, 350)); continue; } throw e; }
      }
      if (!ok()) { room.leave(); return; }
      this.room = room; this.session = session; this.tries = 0;
      clearInterval(this.beat);
      // keeps the seat alive while no game loop is pumping (lobby, results)
      this.beat = setInterval(() => { if (this.session && (!this.pumped || performance.now() - this.pumped > 400)) this.session.flush(true); }, 250);
      session.flush(true);
      this.view(room.view, session);
    } catch (e) {
      if (ok()) this.failed(e.code || 'offline', e.retryAfterMs);
    } finally { if (ok()) this.joining = false; }
  }
  view(v, s) {
    this.last = v;
    const live = this.want.kind === 'live';
    const box = live ? v.shared : v.match;
    if (live) { s.seat = v.members.find(m => m.playerId === this.client.playerId)?.seatId ?? s.seat; for (const m of v.members) s.names.set(m.seatId, callsign(m.name)); }
    if (!box) { this.on.lobby?.(v, this); return; }
    if (!live) { s.seat = box.me; box.ids.forEach((id, i) => { const m = v.members.find(x => x.playerId === id); if (m) s.names.set(i + 1, callsign(m.name)); }); }
    if (box.down) { const started = s.started; this.leave(); this.on.lost?.('busy', started); return; }
    if (!box.m) { if (v.phase === 'finished') { this.leave(); this.on.lost?.('room_gone', false); } else if (!live) this.on.lobby?.(v, this); return; }
    if (!this.room) return; // the opening view is replayed once we hold the handle
    s.receive(box.m);
    if (!s.started && s.me >= 0) { s.started = true; s.changed = false; this.on.start(s); }
  }
  pump() { this.pumped = performance.now(); }
  start() { return this.room?.start?.(); }
  failed(code, after) {
    const w = this.want; if (!w) return;
    if (w.kind === 'live' && !FATAL.includes(code) && code !== 'already_seated' && this.tries < 6) {
      this.on.waiting?.(code);
      clearTimeout(this.retry); this.retry = setTimeout(() => this.connect(), Math.max(after || 0, Math.min(15000, 1500 * 2 ** this.tries++)));
      return;
    }
    this.want = null; this.on.lost?.(code, false);
  }
  closed(r) {
    const s = this.session, w = this.want; clearInterval(this.beat);
    this.room = null; this.session = null; if (s) s.over = r;
    if (r === 'left' || !w) return;
    if (s?.started) { this.want = null; this.on.lost?.(r, true, s); return; }
    if (w.kind === 'live' && r === 'room_gone') { this.failed(r); return; }
    this.want = null; this.on.lost?.(r, false);
  }
  leave() {
    this.ticket++; this.want = null; this.joining = false; clearTimeout(this.retry); clearInterval(this.beat);
    const r = this.room; this.room = null; this.session = null; this.pumped = 0;
    r?.leave();
  }
}
