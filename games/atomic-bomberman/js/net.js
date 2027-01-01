import { snapshot } from './sim.js';
import { tileOf } from './sim.js';

export function liveArena({ onPeers, onEvent, onStatus }) {
  let client, world, room, timer;
  let active = false, joining = false, attempt = 0, seq = 1, eventN = 1;
  const wanted = () => active && !document.hidden && navigator.onLine;

  function retry(err) {
    if (!wanted() || ['player_changed', 'closed', 'policy', 'replaced'].includes(err?.code)) return;
    const delay = Math.min(15000, 750 * 2 ** Math.min(attempt++, 5) + Math.random() * 400);
    clearTimeout(timer);
    timer = setTimeout(join, Math.max(delay, err?.retryAfterMs ?? 0));
  }
  function clear() {
    onPeers([], null);
  }
  function detach() {
    clearTimeout(timer);
    if (world) world.leave();
    else if (room) room.leave();
    world = null;
    room = null;
    clear();
  }
  function handleView(view, selfId) {
    if (!wanted()) return;
    const online = view.members.filter(m => m.online);
    const self = online.find(m => m.playerId === selfId);
    onPeers(online, self?.seatId ?? null, view);
  }
  async function join() {
    if (!wanted() || !client || joining || world || room) return;
    clearTimeout(timer);
    joining = true;
    try {
      world = await client.joinLive('arena-v1', {
        onView(view) { handleView(view, client.playerId); },
        onEvent(event, seat) { if (wanted()) onEvent(event, seat); },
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
        onStatus?.(status);
        if ((world || room) && (status === 'offline' || status === 'retrying')) clear();
      });
    },
    play() {
      active = true;
      join();
    },
    async host() {
      if (!client) throw new Error('offline');
      active = true;
      room = await client.createRoom({
        mode: 'party-v1',
        onView(view) { handleView(view, client.playerId); },
        onClose() { room = null; clear(); },
      });
      return room;
    },
    async joinCode(code) {
      if (!client) throw new Error('offline');
      active = true;
      room = await client.joinRoom({
        mode: 'party-v1',
        code,
        onView(view) { handleView(view, client.playerId); },
        onClose() { room = null; clear(); },
      });
      return room;
    },
    startRoom() { return room?.start(); },
    leave() {
      active = false;
      detach();
    },
    send(match, localId) {
      const state = snapshot(match, localId);
      if (!state) return;
      world?.send(state);
      room?.send(state);
    },
    emitBomb(match, localId) {
      const p = match.players[localId];
      if (!p) return;
      const event = { n: eventN++, k: 1, x: tileOf(p.x), y: tileOf(p.y), f: p.gold ? 12 : p.flame };
      world?.emit(event);
      room?.emit?.(event);
    },
    get code() { return room?.view?.code ?? ''; },
    get seated() { return !!(world || room); },
  };
}
