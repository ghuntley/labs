// One public seat; SDK owns transport reconnect and grace-period resume.
export function liveValley(client, { receive, event, clear }) {
  let room,
    timer,
    attempt = 0,
    active = false,
    joining = false,
    stopped = false,
    generation = 0;
  const wanted = () => active && !stopped && !document.hidden && navigator.onLine;
  function retry({ code, retryAfterMs = 0 }) {
    if (['policy', 'player_changed', 'replaced', 'closed', 'unauthorized', 'forbidden'].includes(code)) stopped = true;
    if (!wanted()) return;
    clearTimeout(timer);
    const delay = Math.min(15000, 750 * 2 ** Math.min(5, attempt++) + Math.random() * 350);
    timer = setTimeout(join, Math.max(retryAfterMs, delay));
  }
  function detach() {
    generation++;
    clearTimeout(timer);
    const old = room;
    room = null;
    clear();
    old?.leave();
  }
  async function join() {
    if (!wanted() || joining || room) return;
    clearTimeout(timer);
    const epoch = generation;
    // A server close can race the admission promise or a later retry, even
    // when the player hasn't explicitly left this run.
    let closed = false;
    const current = () => !closed && epoch === generation && wanted();
    joining = true;
    try {
      const handle = await client.joinLive('valley-v1', {
        onView(view) {
          if (!current()) return;
          const members = view.members.filter((m) => m.online);
          const self = members.find((m) => m.playerId === client.playerId);
          if (self) receive(members, self.seatId);
          else clear();
        },
        onEvent(e, sender) {
          if (current()) event(e, sender);
        },
        onClose(reason) {
          if (closed || epoch !== generation) return;
          closed = true;
          room = null;
          clear();
          if (reason !== 'left') retry({ code: reason });
        },
      });
      if (current()) {
        room = handle;
        attempt = 0;
      } else if (!closed) handle.leave();
    } catch (err) {
      if (!closed && epoch === generation) {
        closed = true;
        retry(err);
      }
    } finally {
      joining = false;
      if (epoch !== generation && wanted()) join();
    }
  }
  client.onStatus((s) => {
    if (s === 'offline' || s === 'retrying') clear();
  });
  window.addEventListener('online', join);
  // Hide stale actors, but don't turn a transient loss into an explicit
  // leave: the SDK can resume the same seat during the 30-second grace.
  window.addEventListener('offline', clear);
  return {
    play() {
      active = true;
      join();
    },
    leave() {
      active = false;
      detach();
    },
    send: (s) => wanted() && room?.send(s),
    emit: (e) => wanted() && room?.emit(e),
  };
}
