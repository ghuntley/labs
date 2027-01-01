// Attaches a running session to a live room through /sdk/labs.js.
import { NET } from './referee.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'not_found', 'invalid'];
const A = ['Blazing', 'Swift', 'Iron', 'Golden', 'Silent', 'Wild', 'Crimson', 'Storm', 'Lunar', 'Solar', 'Rogue', 'Noble', 'Feral', 'Astral', 'Jade', 'Onyx'];
const B = ['Comet', 'Fang', 'Tiger', 'Gale', 'Hawk', 'Ember', 'Wolf', 'Spark', 'Drake', 'Fist', 'Crane', 'Bolt', 'Ronin', 'Viper', 'Monk', 'Star'];
export function callsign(name) {
  const m = /^Guest-([0-9A-F]+)/i.exec(name || ''); if (!m) return String(name || 'Guest').slice(0, 16);
  const n = parseInt(m[1].slice(0, 6), 16); return `${A[n % 16]} ${B[(n >> 4) % 16]}`;
}

export class Link {
  constructor(client, session, onStatus = () => {}) {
    this.client = client; this.s = session; this.onStatus = onStatus; this.mode = session.kind === 'duel' ? NET.duelMode : NET.coopMode;
    this.ticket = 0; this.tries = 0; this.want = false; this.room = null; this.status = 'off';
    this.off = client.onStatus(st => {
      if (!this.room) return;
      if (st === 'online') { if (this.lost) { this.lost = false; this.s.attach(this.handle, this.room.seatId); this.s.batch = this.batchSeen; this.s.pending = null; this.s.evn = this.evSeen ?? 0; } this.set('live'); }
      else if (st === 'retrying' || st === 'offline') { if (!this.lost) { this.lost = true; this.batchSeen = this.s.batch; this.evSeen = this.s.evn; this.s.detach(); } this.set('retrying'); }
    });
  }
  set(st, why) { this.status = st; this.why = why; this.onStatus(st, why); }
  start() { this.want = true; this.tries = 0; this.join(); }
  async join() {
    if (!this.want || this.room || this.joining) return;
    const t = ++this.ticket, ok = () => t === this.ticket;
    this.joining = true; this.set('joining');
    let early = null;
    try {
      let room;
      for (let i = 0; ; i++) {
        try {
          room = await this.client.joinLive(this.mode, {
            onView: v => { if (!ok()) return; if (this.room) { if (!this.lost) this.s.view(v); } else early = v; },
            onEvent: (e, seat) => { if (ok() && this.room && !this.lost) this.s.remote(e, seat); },
            onClose: r => { if (ok()) this.closed(r); },
          });
          break;
        } catch (e) { if (e.code === 'already_seated' && i < 5 && ok()) { await new Promise(r => setTimeout(r, 400)); continue; } throw e; }
      }
      if (!ok()) { room.leave(); return; }
      this.room = room; this.tries = 0; this.lost = false;
      this.handle = { send: p => ok() && room.send(p), emit: e => ok() && room.emit(e) };
      this.s.attach(this.handle, room.seatId);
      this.s.view(early ?? room.view);
      this.set('live');
    } catch (e) { if (ok()) this.failed(e.code || 'offline', e.retryAfterMs); }
    finally { if (ok()) this.joining = false; }
  }
  failed(code, after) {
    if (FATAL.includes(code) || !this.want) { this.want = false; this.set('off', code); return; }
    this.set('retrying', code);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.join(), Math.max(after || 0, Math.min(30000, 2000 * 2 ** Math.min(this.tries++, 4))));
  }
  closed(r) {
    this.room = null; this.lost = false; this.s.detach();
    if (r === 'left') return;
    if (r === 'room_gone') this.failed(r); else { this.want = false; this.set('off', r); }
  }
  stop() {
    this.want = false; this.ticket++; this.joining = false; clearTimeout(this.timer);
    const r = this.room; this.room = null; this.lost = false;
    if (r) { r.leave(); this.s.detach(); }
    this.set('off');
  }
  dispose() { this.stop(); this.off?.(); }
}
