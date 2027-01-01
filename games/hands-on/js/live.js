// Drop-in seating at a shared table. Local play never waits on the network.
import { T } from './tuning.js';

const FINAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

/**
 * hooks.view(view, mySeatId) on every snapshot while seated
 * hooks.clear() whenever peers should disappear
 * hooks.status(text) 'offline' | 'joining' | 'live'
 */
export function live(client, hooks) {
  let room = null, joining = false, wanted = false, stopped = false, ticket = 0, attempts = 0, timer = 0, last = '';
  const on = () => wanted && !stopped && !document.hidden;

  function retry(delay = 0) {
    clearTimeout(timer);
    if (!on()) return;
    timer = setTimeout(join, Math.max(delay, Math.min(T.maxRetryMs, T.retryMs * 2 ** attempts++)));
  }
  async function join() {
    if (!on() || joining || room) return;
    clearTimeout(timer);
    joining = true;
    const id = ++ticket;
    hooks.status('joining');
    const closed = (reason, delay) => {
      if (id !== ticket) return;
      room = null; last = '';
      hooks.clear(); hooks.status('offline');
      if (FINAL.includes(reason)) stopped = true;
      if (reason !== 'left') retry(delay);
    };
    try {
      const handle = await client.joinLive('table-v1', {
        onView(view) {
          if (id !== ticket || !on()) return;
          const me = view.members.find(m => m.online && m.playerId === client.playerId);
          if (!me) return hooks.clear();
          hooks.status('live');
          hooks.view(view, me.seatId);
        },
        onClose: closed,
      });
      if (id !== ticket || !on()) handle.leave();
      else { room = handle; attempts = 0; last = ''; }
    } catch (err) {
      closed(err?.code, err?.retryAfterMs);
    } finally {
      joining = false;
      if (id !== ticket) join();
    }
  }
  function leave() {
    ticket++; clearTimeout(timer);
    const r = room; room = null; last = '';
    r?.leave({ flush: true });
    hooks.clear(); hooks.status('offline');
  }
  client.onStatus(s => {
    if (s === 'offline' || s === 'retrying' || s === 'closed') { last = ''; hooks.clear(); hooks.status('offline'); }
  });
  const again = () => join();
  window.addEventListener('online', again);

  return {
    get seated() { return !!room; },
    play() { wanted = true; join(); },
    pause() { wanted = false; leave(); },
    send(state) {
      if (!room) return;
      const key = JSON.stringify(state);
      if (key !== last && room.send(state)) last = key;
    },
    now: () => client.now(),
    close() { wanted = false; leave(); stopped = true; window.removeEventListener('online', again); },
  };
}
