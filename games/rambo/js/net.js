// The SDK resumes a bound seat during grace. We retry initial admission and
// expired seats only while playing. The local run never waits on either path.
export function liveYard({ receive, hit, clear }) {
  let client, world, timer;
  let active = false,
    joining = false,
    attempt = 0;
  const wanted = () => active && !document.hidden && navigator.onLine;

  function retry(err) {
    if (!wanted() || ['player_changed', 'closed', 'policy', 'replaced'].includes(err.code)) return;
    const delay = Math.min(15000, 750 * 2 ** Math.min(attempt++, 5) + Math.random() * 500);
    clearTimeout(timer);
    timer = setTimeout(join, Math.max(delay, err.retryAfterMs ?? 0));
  }
  function detach() {
    clearTimeout(timer);
    // onClose clears the roster synchronously.
    if (world) world.leave();
    else clear();
  }
  async function join() {
    if (!wanted() || !client || joining || world) return;
    clearTimeout(timer);
    joining = true;
    try {
      // v2 peers know about the saw and honor shielded motion samples.
      world = await client.joinLive('yard-v2', {
        onView({ members }) {
          if (!wanted()) return;
          const online = members.filter(m => m.online);
          const self = online.find(m => m.playerId === client.playerId);
          receive(online, self.seatId);
        },
        onEvent(event, sender) {
          if (wanted()) hit(event, sender);
        },
        onClose(reason) {
          world = null;
          clear();
          if (reason !== 'left') retry({ code: reason });
        },
      });
      attempt = 0;
      if (!wanted()) detach();
    } catch (err) {
      retry(err);
    } finally {
      joining = false;
    }
  }
  window.addEventListener('online', join);
  window.addEventListener('offline', detach);
  return {
    ready(c) {
      client = c;
      client.onStatus(status => {
        if (world && (status === 'offline' || status === 'retrying')) clear();
      });
      join();
    },
    play() {
      active = true;
      join();
    },
    leave() {
      active = false;
      detach();
    },
    send: state => world?.send(state),
    emit: event => world?.emit(event),
  };
}
