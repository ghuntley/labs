import { T } from './tuning.js';

// nursery-v1 accepts runs of up to 20 earned stars. Keep the same room and
// start a fresh run for each full verse, reserving ten verses per attempt.
// Reserve a high range so old one-verse clients still display as-is. A
// retry starts at verse zero; late joiners can read the full star total.
const verseSize = 20, verses = 10, firstSet = 1_000_000;
const verseOf = state => state.run < firstSet ? 0 : state.run % verses;
export function cribStars(state) { return state ? verseOf(state) * verseSize + state.stars : 0; }
export function packet(game, run) {
  const verse = Math.max(0, Math.ceil(game.stars / verseSize) - 1);
  const earned = game.earned.slice(verse * verseSize);
  return { run: firstSet + run * verses + verse, stars: earned.length,
    perfect: earned.filter(grade => grade === 'perfect').length, hugging: game.hugging };
}

// Only a new Perfect in an already visible crib gives a spare. A snapshot
// can skip several pats; the spare pocket holds one and never chains gifts.
export function neighbors(previous, members, self) {
  const peers = new Map();
  let gift = false;
  for (const { playerId, seatId, state, online } of members) {
    if (!online || playerId === self) continue;
    const before = previous.get(seatId);
    if (state && before) {
      const newVerse = state.run === before.run + 1 && verseOf(state) > 0;
      if (newVerse ? state.perfect > 0 : state.run === before.run && state.perfect > before.perfect) gift = true;
    }
    peers.set(seatId, state);
  }
  return { peers, gift };
}

export class NightShift {
  constructor(client, render) {
    this.client = client;
    this.render = render;
    this.peers = new Map();
    this.epoch = this.attempts = 0;
    this.stop = client.onStatus(s => {
      if (['retrying', 'offline', 'closed'].includes(s)) this.clear();
    });
    window.addEventListener('online', this.join);
    window.addEventListener('offline', this.clear);
  }
  clear = () => {
    this.peers.clear();
    this.render(false, this.peers, false);
  };
  get wanted() { return this.active && !document.hidden && navigator.onLine && !this.blocked; }
  retry({ code, retryAfterMs = 0 }) {
    if (['closed', 'forbidden', 'unauthorized', 'policy', 'player_changed', 'replaced'].includes(code)) this.blocked = true;
    if (!this.wanted) return;
    const delay = Math.min(T.retryLimitMs, T.retryMs * 2 ** this.attempts++);
    clearTimeout(this.timer);
    this.timer = setTimeout(this.join, Math.max(retryAfterMs, delay));
  }
  join = async () => {
    if (!this.wanted || this.joining || this.room) return;
    this.joining = true;
    clearTimeout(this.timer);
    const epoch = this.epoch;
    let closed = false;
    const current = () => !closed && epoch === this.epoch;
    try {
      const room = await this.client.joinLive('nursery-v1', {
        onView: ({ members }) => {
          if (!current() || !this.wanted) return;
          if (!members.some(m => m.online && m.playerId === this.client.playerId)) return this.clear();
          const { peers, gift } = neighbors(this.peers, members, this.client.playerId);
          this.peers = peers;
          this.render(true, peers, gift);
        },
        onClose: reason => {
          if (!current()) return;
          closed = true;
          this.room = null;
          this.clear();
          if (reason !== 'left') this.retry({ code: reason });
        },
      });
      if (current() && this.wanted) {
        this.room = room;
        this.attempts = 0;
      } else if (!closed) room.leave();
    } catch (error) {
      if (current()) { closed = true; this.clear(); this.retry(error); }
    } finally {
      this.joining = false;
      if (epoch !== this.epoch) this.join();
    }
  };
  play() { this.active = true; this.join(); }
  send(game, run) { this.room?.send(packet(game, run)); }
  leave() {
    this.active = false;
    this.epoch++;
    clearTimeout(this.timer);
    this.clear();
    this.room?.leave();
    this.room = null;
  }
  close() {
    this.leave();
    this.stop();
    this.client.close();
    window.removeEventListener('online', this.join);
    window.removeEventListener('offline', this.clear);
  }
}
