import { T } from './tuning.js';
import { applyRemote, packet, receiveAid } from './rules.js';

export function live(client, box, onStatus) {
  let room,
    joining = false,
    suspended = false,
    stopped = false,
    ticket = 0,
    attempts = 0,
    retry,
    lastSend = 0,
    seq = 0;
  const game = () => box.g;
  const wanted = () => !suspended && !stopped && !document.hidden && document.body.dataset.screen !== 'title';
  function lost() {
    room = null;
    onStatus?.({ live: false, players: 1, names: [] });
  }
  function publish() {
    if (!room || !wanted()) return;
    const now = performance.now();
    if (now - lastSend < 1000 / T.packetHz) return;
    lastSend = now;
    const p = packet(game());
    p.n = ++seq;
    room.send(p);
  }
  async function join() {
    if (!wanted() || joining || room) return;
    clearTimeout(retry);
    joining = true;
    const id = ++ticket;
    function closed(reason, delay = 0) {
      if (id !== ticket) return;
      lost();
      if (['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'].includes(reason))
        stopped = true;
      if (wanted()) retry = setTimeout(join, Math.max(delay, Math.min(T.maxRetryMs, T.retryMs * 2 ** attempts++)));
    }
    try {
      const handle = await client.joinLive('shire-v1', {
        onView(view) {
          if (id !== ticket || !wanted()) return;
          const me = view.members.find(m => m.online && m.playerId === client.playerId);
          if (!me) return lost();
          const g = game();
          applyRemote(g, view.members, me.seatId);
          const helpers = view.members.filter(m => m.online && m.seatId !== me.seatId && m.state?.ad);
          if (helpers.length && !g.gotAid) {
            g.gotAid = true;
            receiveAid(g);
          }
          onStatus?.({
            live: true,
            players: view.members.filter(m => m.online).length,
            names: view.members.filter(m => m.online).map(m => m.name),
          });
          publish();
        },
        onEvent(event) {
          const g = game();
          if (event?.k === 'aid') receiveAid(g);
          if (event?.k === 'spark') g.sparksIn = 1;
        },
        onClose: closed,
      });
      if (id !== ticket || !wanted()) handle.leave();
      else {
        room = handle;
        attempts = 0;
        publish();
      }
    } catch (err) {
      closed(err.code, err.retryAfterMs);
    } finally {
      joining = false;
      if (id !== ticket) join();
    }
  }
  function leave() {
    suspended = true;
    ticket++;
    clearTimeout(retry);
    room?.leave({ flush: true });
    room = null;
    lost();
  }
  function resume() {
    suspended = false;
    join();
  }
  client.onStatus(s => {
    if (['offline', 'retrying', 'closed'].includes(s)) lost();
  });
  window.addEventListener('online', join);
  join();
  return {
    leave,
    resume,
    publish,
    emitAid() {
      room?.emit({ k: 'aid', n: ++seq });
    },
    close() {
      leave();
      stopped = true;
      window.removeEventListener('online', join);
      client.close();
    },
  };
}
