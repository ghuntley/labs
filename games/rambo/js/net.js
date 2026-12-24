import { $, show, text } from './hud.js';

// createProgress owns the one lazy Labs client, including panel, sync and
// teardown. Nothing on this path is awaited by the solo simulation.
export function rooms({ prepare, play, receive, finish }) {
  let client,
    room,
    view,
    pending = false,
    interrupted = false,
    started = false;
  const note = message => text('room-note', message);
  const dialog = $('room');
  function buttons() {
    show('enter', !room);
    show('lobby', !!room);
    show('room-close', !room);
    $('create').disabled = $('join').disabled = pending || !client;
    if (room) {
      const owner = view.ownerId === client.playerId;
      show('start', owner);
      $('start').disabled = pending || view.members.length < 2 || view.members.some(m => !m.online);
    }
  }
  function error(e) {
    note(
      {
        not_found: 'Room not found. Check the invite code.',
        full: 'Room full.',
        wrong_phase: 'That match has already started.',
        already_seated: 'This profile is already in a room.',
        rate_limited: 'Too many attempts. Try again in a minute.',
      }[e.code] || 'Online play unavailable. Solo still works.'
    );
  }
  function onView(next) {
    view = next;
    if (view.phase === 'lobby') {
      text('invite', view.code);
      $('members').replaceChildren(
        ...view.members.map(m => {
          const li = document.createElement('li');
          li.textContent =
            m.name +
            (m.playerId === client.playerId ? ' · you' : '') +
            (m.playerId === view.ownerId ? ' · host' : '') +
            (m.online ? '' : ' · offline');
          return li;
        })
      );
      note(
        view.members.length < 2
          ? 'Waiting for a second player…'
          : view.ownerId === client.playerId
            ? 'Ready to deploy.'
            : 'Waiting for host…'
      );
      buttons();
      return;
    }
    if (!started) {
      started = true;
      interrupted = false;
      dialog.close();
      play(view.members.findIndex(m => m.playerId === client.playerId));
    }
    receive(view.members, client.playerId);
  }
  function onClose(reason) {
    room = null;
    if (started) {
      started = false;
      finish(interrupted || reason !== 'finished');
    } else if (dialog.open) {
      buttons();
      note(reason === 'left' ? '' : 'Room closed. Create or join another.');
    }
    view = null;
  }
  async function enter(code) {
    if (!client || pending || room) return;
    pending = true;
    buttons();
    note('Connecting…');
    try {
      await prepare();
      if (!dialog.open) return;
      const opts = { mode: 'deathmatch-v1', onView, onClose };
      room = await (code ? client.joinRoom({ ...opts, code }) : client.createRoom(opts));
      if (!dialog.open) room.leave();
    } catch (e) {
      error(e);
    } finally {
      pending = false;
      buttons();
    }
  }
  function open() {
    dialog.showModal();
    buttons();
    note(client ? '' : 'Connecting to Labs… If offline, choose Play solo.');
  }
  $('multi').onclick = $('rematch').onclick = open;
  $('create').onclick = () => enter();
  $('join-form').onsubmit = e => {
    e.preventDefault();
    const code = $('code').value.trim().toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) return note('Enter the 8-character room code.');
    enter(code);
  };
  $('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(view.code);
      note('Invite code copied.');
    } catch {
      note('Select the invite code to copy it.');
    }
  };
  $('start').onclick = async () => {
    pending = true;
    buttons();
    try {
      await room.start();
    } catch (e) {
      error(e);
    } finally {
      pending = false;
      buttons();
    }
  };
  $('leave').onclick = () => {
    room?.leave();
    dialog.close();
  };
  dialog.oncancel = e => {
    if (room || pending) e.preventDefault();
  };
  dialog.onclose = () => {
    if (!started) room?.leave();
    $('code').value = '';
  };
  return {
    ready(c) {
      client = c;
      buttons();
      if (dialog.open) note('');
      client.onStatus(status => {
        if (started && ['retrying', 'offline'].includes(status)) interrupted = true;
      });
    },
    get interrupted() {
      return interrupted;
    },
    get members() {
      return view?.members || [];
    },
    get id() {
      return client?.playerId;
    },
    remaining: () => (view ? (view.endsAt - client.now()) / 1000 : 0),
    wait: () => (view ? Math.max(view.phase === 'countdown' ? 0.01 : 0, (view.startsAt - client.now()) / 1000) : 0),
    send: state => room?.send(state),
    interrupt() {
      if (started) interrupted = true;
    },
    leave() {
      room?.leave();
    },
  };
}
