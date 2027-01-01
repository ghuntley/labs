import { posePacket } from './rules.js';

export function liveZone({ receive, event, clear }) {
  let client, world, timer;
  let active = false, joining = false, attempt = 0;
  const wanted = () => active && !document.hidden && navigator.onLine;

  function retry(err) {
    if (!wanted() || ['player_changed', 'closed', 'policy', 'replaced'].includes(err.code)) return;
    const delay = Math.min(15000, 750 * 2 ** Math.min(attempt++, 5) + Math.random() * 500);
    clearTimeout(timer);
    timer = setTimeout(join, Math.max(delay, err.retryAfterMs ?? 0));
  }
  function detach() {
    clearTimeout(timer);
    if (world) world.leave();
    else clear();
  }
  async function join() {
    if (!wanted() || !client || joining || world) return;
    clearTimeout(timer);
    joining = true;
    try {
      world = await client.joinLive('zone-v1', {
        onView(view) {
          if (!wanted()) return;
          const online = view.members.filter(m => m.online);
          const self = online.find(m => m.playerId === client.playerId);
          receive(online, self?.seatId, view.shared, view.serverMs);
        },
        onEvent(ev, sender) {
          if (wanted()) event(ev, sender);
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
    send(hero, hit) {
      world?.send(posePacket(hero, hit));
    },
    emit(ev) {
      world?.emit(ev);
    },
    get client() { return client; },
    get seat() { return world; },
  };
}

export function validSlot(schema, d) {
  if (schema !== 1 || !d || typeof d !== 'object') return false;
  const keys = ['cls', 'lv', 'xp', 'gold', 'essence', 'hp', 'quest', 'qn', 'kills', 'harvests', 'boss', 'gear', 'infuse', 'x', 'z'];
  if (Object.keys(d).length !== keys.length) return false;
  return keys.every(k => Object.hasOwn(d, k));
}
