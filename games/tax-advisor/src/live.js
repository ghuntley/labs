// Drop-in seating for the shared firm. Solo play never waits on this.
import { FX } from './tuning.js';
import { exact, count } from '../../progress.js';

export const records = {
  initial: { best: 0, streak: 0, wins: 0, stars: '00000', known: '0'.repeat(32) },
  legacy: () => null,
  valid: d => exact(d, 'best', 'streak', 'wins', 'stars', 'known') && count(d.best, 2_000_000) && count(d.streak, 999) &&
    count(d.wins, 99_999) && typeof d.stars === 'string' && /^[0-3]{5}$/.test(d.stars) &&
    typeof d.known === 'string' && /^[0-9a-f]{32}$/.test(d.known),
  describe: d => `Best ${d.best.toLocaleString('en-CA')} · ${[...d.stars].reduce((a, b) => a + +b, 0)}/15 stars · ${decode(d.known).length} rules`,
};
export function decode(hex) {
  const out = [];
  for (let i = 0; i < 128; i++) if (parseInt(hex[i >> 2], 16) & (1 << (i & 3))) out.push(i);
  return out;
}
export function encode(list) {
  const n = Array(32).fill(0);
  for (const i of list) if (i >= 0 && i < 128) n[i >> 2] |= 1 << (i & 3);
  return n.map(v => v.toString(16)).join('');
}
export function merge(d, g, won) {
  return {
    best: Math.max(d.best, Math.min(2_000_000, g.score)),
    streak: Math.max(d.streak, Math.min(999, g.best)),
    wins: Math.min(99_999, d.wins + (won ? 1 : 0)),
    stars: [...d.stars].map((s, i) => Math.max(+s, g.stars[i])).join(''),
    known: encode([...decode(d.known), ...g.known]),
  };
}

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
export const nick = name => String(name).replace(/^Guest-(.{4}).*$/, 'Guest $1');

export class Live {
  constructor(client, office, onChange) {
    Object.assign(this, { client, office, onChange, want: false, joining: false, stopped: false, epoch: 0, tries: 0, room: null, seated: false, humans: 0 });
    client.onStatus(s => { if (['offline', 'retrying', 'closed'].includes(s)) this.drop(); });
    addEventListener('online', () => this.join());
    this.beat = setInterval(() => { if (office.live && office.pending) office.flush(true); }, FX.ackMs);
  }
  // Keep the computer colleague until a real one sits down.
  view(v) {
    const here = v.members.filter(m => m.online);
    const me = here.find(m => m.playerId === this.client.playerId);
    if (!me || !v.shared) return this.drop();
    this.seated = true; this.humans = here.length; this.last = v;
    const names = new Map(v.members.map(m => [m.seatId, nick(m.name)]));
    const acked = me.state?.n ?? 0;
    const idle = () => this.room?.send({ n: acked, q: me.state?.q ?? [], t: 5, d: 0, a: 0 });
    if (this.office.live) {
      if (here.length < 2) { this.office.detach(); idle(); }
      else this.office.sync(v.shared, names, acked);
    } else if (here.length > 1 && this.room) {
      const room = this.room;
      this.office.attach({ send: p => room.send(p) }, v.shared, me.seatId, names);
      this.office.n = this.office.acked = acked;
      this.office.q = me.state?.q?.slice() ?? [];
      this.office.clock = () => this.client.now();
      this.office.flush(true);
    } else if (here.length < 2 && !me.state) idle();
    this.onChange();
  }
  drop() {
    this.seated = false; this.humans = 0;
    this.office.detach();
    this.onChange();
  }
  enter() { this.want = true; this.join(); }
  leave() {
    this.want = false; this.epoch++;
    clearTimeout(this.timer);
    const r = this.room; this.room = null;
    r?.leave({ flush: true });
    this.drop();
  }
  async join() {
    if (!this.want || this.room || this.joining || this.stopped || document.hidden) return;
    clearTimeout(this.timer);
    this.joining = true;
    const id = ++this.epoch;
    let failed = false;
    const closed = (reason, after = 0) => {
      if (id !== this.epoch) return;
      failed = true; this.epoch++; this.room = null; this.drop();
      if (FATAL.includes(reason)) { this.stopped = true; return; }
      if (this.want) this.timer = setTimeout(() => this.join(), Math.max(after, Math.min(FX.maxRetryMs, FX.retryMs * 2 ** this.tries++)));
    };
    try {
      const room = await this.client.joinLive('firm-v1', {
        onView: v => { if (id === this.epoch) this.view(v); },
        onClose: closed,
      });
      if (id !== this.epoch) room.leave();
      else { this.room = room; this.tries = 0; this.view(room.view); }
    } catch (err) { closed(err.code, err.retryAfterMs); }
    finally { this.joining = false; if (!failed && id !== this.epoch) this.join(); }
  }
}
