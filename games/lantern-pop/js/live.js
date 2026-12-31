import { T } from './tuning.js';

// SDK state is sampled latest-only. Pin a shot (with its final angle/swap)
// until its turn changes, even if subsequent mouse moves arrive before send.
export function live(client, play) {
  let room,
    joining = false,
    suspended = false,
    stopped = false,
    ticket = 0,
    attempts = 0,
    retry,
    resend;
  // navigator.onLine can report false on a perfectly reachable loopback or LAN.
  const wanted = () => !suspended && !stopped && !document.hidden;
  function lost() {
    clearTimeout(resend);
    play.offline();
  }
  function publish() {
    clearTimeout(resend);
    if (!room || !play.online || !wanted()) return;
    const msg = play.packet();
    if (msg && room.send(msg) && msg.action !== 'aim') resend = setTimeout(publish, T.ackMs);
  }
  play.send = publish;
  async function join() {
    if (!wanted() || joining || room) return;
    clearTimeout(retry);
    joining = true;
    const id = ++ticket;
    function closed(reason, delay = 0) {
      if (id !== ticket) return;
      room = null;
      lost();
      if (['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'].includes(reason))
        stopped = true;
      if (wanted()) retry = setTimeout(join, Math.max(delay, Math.min(T.maxRetryMs, T.retryMs * 2 ** attempts++)));
    }
    try {
      const handle = await client.joinLive('river-v1', {
        onView(view) {
          if (id !== ticket || !wanted()) return;
          const me = view.members.find(m => m.online && m.playerId === client.playerId);
          if (!me) return lost();
          const before = play.pending,
            count = play.here.length;
          play.sync(view.shared, me.seatId);
          if (play.pending && play.pending !== before) publish();
          if (!play.pending) {
            clearTimeout(resend);
            if (play.mine && count < play.here.length) publish(); // show aim even if the mouse is still
          }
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
  // Transport loss is not an explicit leave. The SDK resumes the same seat
  // within grace, including points. Visibility/page loss still frees it.
  window.addEventListener('online', join);
  join();
  return {
    leave,
    resume,
    now: () => client.now(),
    close() {
      leave();
      stopped = true;
      window.removeEventListener('online', join);
      client.close();
    },
  };
}
