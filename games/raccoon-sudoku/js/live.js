// One lazy Labs client. Quick play uses the hub's ownerless, automatically
// starting queue; private rooms use normal invite ownership and countdowns.
export class Live {
  ticket = 0;
  room = null;
  connected = false;
  constructor(update, closed, lost) {
    this.update = update;
    this.closed = closed;
    this.lost = lost;
  }
  async join(quick, code) {
    const ticket = ++this.ticket;
    const current = () => ticket === this.ticket;
    try {
      const { createLabs } = await import('/sdk/labs.js');
      if (!current()) return;
      if (!this.client) {
        this.client = createLabs({ game: 'raccoon-sudoku' });
        this.client.onStatus(status => {
          if (this.room && ['offline', 'retrying', 'closed'].includes(status)) {
            this.connected = false;
            this.lost();
          }
        });
      }
      const opts = {
        mode: quick ? 'quick-v1' : 'battle-v1', code,
        onView: room => {
          if (!current()) return;
          this.connected = true;
          const me = room.members.find(m => m.playerId === this.client.playerId);
          this.update(room, me);
        },
        onClose: reason => {
          if (!current()) return;
          this.room = null;
          this.connected = false;
          this.closed(reason);
        },
      };
      const room = await (code ? this.client.joinRoom(opts) : this.client.createRoom(opts));
      if (current()) this.room = room;
      else room.leave();
    } catch (err) {
      if (current()) this.closed(err.code ?? 'offline');
    }
  }
  now() { return this.client.now(); }
  leave() {
    this.ticket++;
    this.connected = false;
    this.room?.leave();
    this.room = null;
  }
}
