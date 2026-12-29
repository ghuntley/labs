// Browser ES module. No requests, storage access or listeners until createLabs.
export class LabsError extends Error {
  constructor(code, details) {
    super(code);
    this.code = code;
    Object.assign(this, details);
  }
}
const error = (code, details) => new LabsError(code, details);
const slug = id => typeof id === 'string' && /^[a-z0-9-]{1,40}$/.test(id);
const uid = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('');
const delay = attempt => Math.min(15000, 500 * 2 ** Math.min(attempt, 5) * (1 + Math.random()));
const options = ({ period = 'all-time', limit = 10 } = {}) => ({ period, limit });
const clients = new Map();

export function createLabs({ game, slots }) {
  if (!slug(game)) throw error('invalid');
  if (clients.has(game)) return clients.get(game);
  const path = `/realtime/v1/games/${game}/`;
  const listeners = new Set(), requests = new Set(), controls = new Map();
  let playerId = null, session, status = 'idle', closed = false, stopped = false, hidden = document.hidden;
  let ws, opening, welcomed, room, watch, connectingRoom, offset, seq = 0, attempt = 0;
  let heartbeat, reconnect, poll, sample, latest, welcomeTimer;
  function stopPoll() { clearInterval(poll); poll = null; }
  const now = () => offset === undefined ? Date.now() : performance.now() + offset;
  function setStatus(next) {
    if (status === next || closed && next !== 'closed') return;
    status = next;
    for (const fn of listeners) fn(status);
  }
  function changed() {
    stopped = true;
    session = null;
    saves.pause();
    endRoom('player_changed');
    stopPoll();
    disconnect();
    setStatus('offline');
  }
  async function request(route, method = 'GET', body, version) {
    if (closed) throw error('closed');
    if (location.protocol !== 'https:' && !(location.protocol === 'http:' && location.hostname === 'localhost')) throw error('offline');
    const controller = new AbortController();
    requests.add(controller);
    const timer = setTimeout(() => controller.abort(), 5000);
    const headers = {};
    if (route !== 'session') headers['X-Labs-Player'] = playerId;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (version !== undefined) headers['X-Save-Version'] = String(version);
    try {
      const response = await fetch(path + route, { method, credentials: 'same-origin', cache: 'no-store', redirect: 'error',
        headers, body: JSON.stringify(body), signal: controller.signal });
      const json = await response.json().catch(() => null);
      if (closed) throw error('closed');
      if (controller.signal.aborted) throw error('timeout');
      if (response.ok && !json) throw error('unavailable');
      if (!response.ok) {
        const { code = 'unavailable', retryAfterMs } = json?.error ?? {};
        if (response.status === 401 || code === 'player_changed') changed();
        throw error(code, { retryAfterMs, status: response.status, current: json?.current });
      }
      return json;
    } catch (err) {
      if (err instanceof LabsError) throw err;
      throw error(closed ? 'closed' : controller.signal.aborted ? 'timeout' : 'offline');
    } finally {
      clearTimeout(timer);
      requests.delete(controller);
    }
  }
  function connect() {
    if (closed || stopped) return Promise.reject(error(closed ? 'closed' : 'player_changed'));
    if (!session) {
      setStatus('connecting');
      session = request('session', 'POST', {}).then(profile => {
        if (playerId && playerId !== profile.playerId) { changed(); throw error('player_changed'); }
        playerId = profile.playerId;
        if (!opening) setStatus('online');
        return profile;
      }).catch(err => { session = null; setStatus('offline'); throw err; });
    }
    return session;
  }
  async function http(...args) {
    await connect();
    return request(...args);
  }
  async function claim(kind, code) {
    await connect();
    if (room || connectingRoom || await saves.hasEdits()) throw error('target_in_use');
    try {
      const profile = await request(`${kind}/claim`, 'POST', { code });
      changed(); // No old callbacks or queued writes may follow the cookie switch.
      await saves.selectProfile(profile.playerId);
      return profile;
    } catch (err) {
      if (!err.status || err.status >= 500) {
        session = null;
        await connect(); // An ambiguous response may already have switched the cookie.
      }
      throw err;
    }
  }
  function control(t, fields = {}, id = uid()) {
    return new Promise((resolve, reject) => {
      if (!welcomed) return reject(error('offline'));
      const timer = setTimeout(() => {
        controls.delete(id);
        reject(error('timeout'));
      }, 5000);
      controls.set(id, result => {
        clearTimeout(timer);
        controls.delete(id);
        if (result instanceof LabsError) reject(result); else resolve(result);
      });
      ws.send(JSON.stringify({ t, id, ...fields }));
    });
  }
  function discard() {
    clearInterval(sample);
    sample = latest = undefined;
  }
  function endRoom(reason) {
    const previous = room;
    room = null;
    discard();
    previous?.onClose?.(reason);
  }
  function update(view) {
    if (view.roomId !== room?.view.roomId || view.rev < room.view.rev) return;
    room.view = view;
    room.bound = true;
    room.seq = Math.max(room.seq, view.members.find(m => m.playerId === playerId)?.seq ?? 0);
    room.onView?.(view);
  }
  function receive(m) {
    if (m.t === 'room.closed' && room?.view.roomId === m.roomId) {
      endRoom(m.reason);
      if (!watch && !connectingRoom) disconnect();
    }
    if (m.t === 'room.snapshot' && room) update(m.view);
    if (m.t === 'live.event' && room?.bound && room.view.roomId === m.roomId) room.onEvent?.(m.event, m.seatId);
    if (m.t === 'board.snapshot' && watch?.id === m.watchId) {
      stopPoll();
      watch.onView(m.view);
    }
    const done = controls.get(m.id ?? m.watchId);
    if (done) done(m.t === 'error' ? error(m.code, { retryAfterMs: m.retryAfterMs }) : m);
  }
  function disconnect() {
    clearInterval(heartbeat);
    clearTimeout(reconnect);
    clearTimeout(welcomeTimer);
    if (room) room.bound = false;
    discard();
    const old = ws;
    ws = opening = null;
    welcomed = false;
    seq++;
    for (const done of controls.values()) done(error('offline'));
    old?.close();
  }
  function lost(err) {
    disconnect();
    if (closed || hidden) return;
    if (watch) watch.onError?.(err);
    if (stopped || !room && !watch) { stopPoll(); return setStatus('offline'); }
    setStatus('retrying');
    session = null;
    reconnect = setTimeout(() => socket().catch(() => {}), Math.max(err.retryAfterMs ?? 0, delay(attempt++)));
    if (!watch) return;
    poll ??= setInterval(() => {
      const target = watch;
      target?.read(target.opts).then(view => {
        if (target === watch && !welcomed) target.onView(view);
      }).catch(() => {});
    }, 30000);
  }
  function ping() {
    const start = performance.now(), connection = ws;
    const id = uid();
    const timer = setTimeout(() => {
      if (ws === connection) lost(error('timeout'));
    }, 10000);
    controls.set(id, m => {
      clearTimeout(timer);
      controls.delete(id);
      if (m.t === 'pong') offset = m.serverMs - (start + performance.now()) / 2;
    });
    ws.send(JSON.stringify({ t: 'ping', id }));
  }
  function subscribe() {
    if (!watch || !welcomed) return;
    const target = watch;
    const id = target.id = uid();
    control('board.watch', { board: target.board, ...target.opts }, id).catch(err => {
      if (watch !== target || target.id !== id || !welcomed) return;
      if (err.code === 'timeout' || err.retryAfterMs) lost(err);
      else {
        watch = null;
        stopPoll();
        if (!room && !connectingRoom) disconnect();
        target.onError?.(err);
      }
    });
  }
  function socket() {
    if (hidden || stopped || closed) return Promise.reject(error('offline'));
    if (opening) return opening;
    clearTimeout(reconnect);
    const generation = ++seq;
    opening = connect().then(() => new Promise((resolve, reject) => {
      if (generation !== seq) return reject(error('offline'));
      const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const connection = ws = new WebSocket(`${scheme}//${location.host}${path}ws`);
      const timeout = welcomeTimer = setTimeout(() => reject(error('timeout')), 5000);
      connection.onclose = e => {
        clearTimeout(timeout);
        if (ws !== connection) return reject(error('offline'));
        if (e.code === 1008) { stopped = true; endRoom('policy'); }
        if (!welcomed) reject(error('offline')); else lost(error('offline'));
      };
      connection.onmessage = event => {
        if (ws !== connection) return;
        const m = JSON.parse(event.data);
        if (welcomed) return receive(m);
        clearTimeout(timeout);
        if (m.t !== 'welcome' || m.v !== 1 || m.playerId !== playerId) {
          changed();
          return reject(error('player_changed'));
        }
        welcomed = true;
        attempt = 0;
        offset = m.serverMs - performance.now();
        setStatus('online');
        ping();
        heartbeat = setInterval(ping, 15000);
        if (room) {
          const target = room;
          control('room.resume', { roomId: target.view.roomId, seatId: target.seatId }).catch(err => {
            if (target !== room || connection !== ws) return;
            if (['room_gone', 'forbidden'].includes(err.code)) {
              endRoom(err.code);
              if (!watch && !connectingRoom) disconnect();
            } else lost(err);
          });
        }
        subscribe();
        resolve();
      };
    })).catch(err => {
      if (generation === seq) lost(err);
      throw err;
    });
    return opening;
  }
  async function enter(t, { mode, code, onView, onClose, onEvent }) {
    if (room || connectingRoom) throw error('already_seated');
    connectingRoom = true;
    try {
      await socket();
      const { view } = await control(t, t === 'live.join' ? { mode } : { mode, code });
      const { roomId } = view;
      const running = () => handle === room && welcomed && handle.bound && handle.view.phase === 'running';
      function transmit() {
        if (ws.bufferedAmount < 65536) ws.send(JSON.stringify({ t: 'room.state', roomId, seq: ++handle.seq, state: latest }));
        latest = null;
      }
      const handle = room = {
        view, onView, onClose, seq: 0,
        send(state) {
          if (!running()) return false;
          latest = state;
          if (!sample) sample = setInterval(() => {
            if (!latest) return discard();
            transmit();
          }, 100);
          return true;
        },
        leave({ flush = false } = {}) {
          if (handle !== room) return;
          // Only a shared world can outlive this seat's last pending edit.
          if (flush && handle.view.shared && latest && running()) transmit();
          endRoom('left');
          control('room.leave', { roomId }).catch(() => {}).finally(() => {
            if (!watch && !room && !connectingRoom) disconnect();
          });
        },
      };
      if (t === 'live.join') {
        handle.seatId = view.members.find(m => m.playerId === playerId).seatId;
        handle.onEvent = onEvent;
        handle.emit = event => {
          if (!running() || ws.bufferedAmount >= 65536) return false;
          ws.send(JSON.stringify({ t: 'live.event', roomId, event }));
          return true;
        };
      } else {
        handle.start = () => handle === room ? control('room.start', { roomId }) : Promise.reject(error('room_gone'));
      }
      update(view);
      return handle;
    } finally {
      connectingRoom = false;
      if (!watch && !room) disconnect();
    }
  }
  function board(id) {
    if (!slug(id)) throw error('invalid');
    const route = `boards/${id}`;
    const read = opts => http(`${route}?${new URLSearchParams(options(opts))}`);
    return {
      read,
      rank: async opts => (await read({ ...opts, limit: 1 })).me,
      submit: run => http(`${route}/scores`, 'POST', run),
      watch(opts, onView, onError) {
        const target = watch = { board: id, opts: options(opts), read, onView, onError };
        if (welcomed) subscribe(); else socket().catch(() => {});
        return () => {
          if (watch !== target) return;
          watch = null;
          stopPoll();
          if (target.id && welcomed) control('board.unwatch', { watchId: target.id }).catch(() => {});
          if (!room && !connectingRoom) disconnect();
        };
      },
    };
  }
  const saves = checkpoints(game, slots, connect, http);
  function suspend() {
    hidden = true;
    stopPoll();
    disconnect();
    setStatus('offline');
  }
  function resume() {
    if (document.hidden || closed) return;
    hidden = false;
    if (room || watch) socket().catch(() => {});
    saves.schedule(0);
  }
  const visibility = () => document.hidden ? suspend() : resume();
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', resume);
  window.addEventListener('online', resume);
  const client = {
    get playerId() { return playerId; }, connect, now, board, saves: saves.api,
    onStatus(fn) { listeners.add(fn); fn(status); return () => listeners.delete(fn); },
    createDeviceCode: () => http('device-codes', 'POST', {}),
    createRecoveryCode: () => http('recovery-codes', 'POST', {}),
    linkDevice: code => claim('device-codes', code),
    recover: code => claim('recovery-codes', code),
    joinLive: (mode, opts) => enter('live.join', { ...opts, mode }),
    createRoom: opts => enter('room.create', opts),
    joinRoom: opts => enter('room.join', opts),
    close() {
      if (closed) return;
      closed = true;
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', suspend);
      window.removeEventListener('pageshow', resume);
      window.removeEventListener('online', resume);
      for (const controller of requests) controller.abort();
      endRoom('closed');
      stopPoll();
      watch = null;
      disconnect();
      saves.close();
      setStatus('closed');
      listeners.clear();
      clients.delete(game);
    },
  };
  clients.set(game, client);
  return client;
}

// One small record per game. Read/check/write are in the same IDB transaction,
// including the owner pointer, so a stale tab cannot clobber a newer edit.
function cache(game) {
  let db, opening, memory = { owner: 'local', profiles: {} }, durable = true, queue = Promise.resolve();
  function open() {
    return opening ??= new Promise((resolve, reject) => {
      const req = indexedDB.open('labs-checkpoints', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('games');
      req.onerror = req.onblocked = () => reject();
      req.onsuccess = () => { db = req.result; resolve(); };
    });
  }
  async function run(fn) {
    if (durable) {
      try {
        await open();
        return await new Promise((resolve, reject) => {
          const tx = db.transaction('games', 'readwrite');
          const store = tx.objectStore('games');
          const req = store.get(game);
          let value, result, failure;
          req.onsuccess = () => {
            try {
              if (req.result) memory = req.result;
              value = structuredClone(memory);
              result = fn(value);
              store.put(value, game);
            } catch (err) { failure = err; tx.abort(); }
          };
          tx.oncomplete = () => { memory = value; resolve(structuredClone(result)); };
          tx.onabort = () => reject(failure ?? tx.error);
        });
      } catch (err) {
        if (err instanceof LabsError) throw err;
        durable = false;
      }
    }
    const value = structuredClone(memory);
    const result = structuredClone(fn(value));
    memory = value;
    return result;
  }
  return {
    run(fn) {
      const result = queue.then(() => run(fn));
      queue = result.catch(() => {});
      return result;
    },
    get durable() { return durable; },
    close() { queue.then(() => db?.close()); },
  };
}

const demoSlots = { auto: (schema, data) => schema === 1 && data && Object.keys(data).length === 1 &&
  Number.isInteger(data.highestUnlocked) && data.highestUnlocked >= 1 && data.highestUnlocked <= 5 };
const empty = (slot, owner) => ({ slot, version: 0, updatedAt: null, schemaVersion: null, data: null, rev: `${owner}:0`, status: 'local' });
const payload = row => ({ schemaVersion: row.schemaVersion, data: row.data });
const normalized = row => JSON.stringify(payload(row), (_, value) => value && typeof value === 'object' && !Array.isArray(value)
  ? Object.fromEntries(Object.keys(value).sort().map(k => [k, value[k]])) : value);
const equal = (a, b) => normalized(a) === normalized(b);

function checkpoints(game, slots = game === 'realtime-demo' ? demoSlots : {}, connect, http) {
  const store = cache(game), listeners = new Set(), keys = Object.keys(slots);
  if (keys.length > 3 || keys.some(k => !['auto', 'slot-1', 'slot-2'].includes(k))) throw error('invalid');
  let timer, syncing, retry = 0, epoch = 0, paused = false, closed = false;
  function access(fn) {
    if (closed) throw error('closed');
    return store.run(root => {
      const p = root.profiles[root.owner] ??= { enabled: false, rows: {} };
      return fn(p, root);
    });
  }
  function valid(row, slot = row?.slot) {
    if (!row || row.slot !== slot || !keys.includes(slot)) return false;
    try {
      return row.data === null ? row.schemaVersion === null : !!slots[slot](row.schemaVersion, row.data);
    } catch { return false; }
  }
  function get(p, root, slot) {
    if (!keys.includes(slot)) throw error('invalid');
    const row = p.rows[slot] ??= empty(slot, root.owner);
    if (typeof row.rev !== 'string' || !Number.isSafeInteger(row.version) || row.version < 0 || !valid(row, slot) ||
        row.status === 'conflict' && !valid(row.remote, slot)) return { ...empty(slot, root.owner), status: 'blocked' };
    return row;
  }
  async function load(slot) {
    // Public identity only. UIs need to distinguish a first local import from
    // moving a surviving checkpoint to a different guest after cookie loss.
    const result = await access((p, root) => ({ ...get(p, root, slot), enabled: p.enabled,
      ownerId: root.owner === 'local' ? null : root.owner }));
    result.untouched = result.status === 'local' && result.rev === 'local:0';
    if (!result.enabled && result.status === 'synced') result.status = 'local';
    return { ...result, durable: store.durable };
  }
  async function notify(slot) {
    const view = await load(slot);
    if (!closed) for (const fn of listeners) fn(view);
    return view;
  }
  function schedule(ms = 400) {
    if (closed || paused || !keys.length) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (syncing) syncing.then(() => schedule(0), () => {});
      else sync().catch(() => {});
    }, ms);
  }
  async function edit(slot, choice, { ifRev } = {}, resolving = false) {
    await access((p, root) => {
      const row = get(p, root, slot);
      if (row.rev !== ifRev) throw error('local_changed');
      if (row.status === 'blocked' || resolving !== (row.status === 'conflict')) throw error(row.status);
      if (!resolving && typeof choice === 'string') throw error('invalid');
      const base = resolving ? row.remote : row;
      const next = choice === 'remote' ? base : choice === 'local' ? row : choice;
      if (!next || !valid({ ...next, slot }) || JSON.stringify(next.data) === undefined ||
          new TextEncoder().encode(JSON.stringify(next.data)).length > 3072) throw error('invalid');
      const status = choice === 'remote' ? 'synced' : p.enabled ? 'pending' : 'local';
      p.rows[slot] = { slot, version: base.version, updatedAt: base.updatedAt, ...payload(next), status, rev: uid() };
    });
    schedule();
    return notify(slot);
  }
  function pause() { paused = true; epoch++; clearTimeout(timer); }
  async function enableSync({ importLocal = false } = {}) {
    const { playerId } = await connect();
    await access((previous, root) => {
      if (root.owner !== playerId) {
        const profile = root.profiles[playerId] ??= { rows: {} };
        if (root.owner === 'local' || importLocal) {
          for (const slot of keys) {
            const row = previous.rows[slot];
            if (row && row.data !== null && !profile.rows[slot] && valid(row)) {
              profile.rows[slot] = { ...empty(slot, playerId), ...payload(row), rev: uid(), import: true };
            }
          }
        }
        root.owner = playerId;
      }
      root.profiles[playerId].enabled = true;
    });
    paused = false;
    return sync();
  }
  async function reconcile() {
    const generation = epoch;
    const owner = await access((p, root) => p.enabled && root.owner);
    if (!owner || paused) return Promise.all(keys.map(load));
    const wait = await access(p => (p.retryAt ?? 0) - Date.now());
    if (wait > 0) { schedule(wait); return Promise.all(keys.map(load)); }
    const profile = await connect();
    if (profile.playerId !== owner) { pause(); throw error('player_changed'); }
    const active = () => generation === epoch && !closed;
    // Recheck the pointer in the same transaction as each queue read and ack:
    // another tab can link or disable sync while the metadata GET is in flight.
    const apply = (slot, fn) => access((p, root) => {
      if (!active() || !p.enabled || root.owner !== owner) throw error('paused');
      const row = get(p, root, slot);
      const next = fn?.(row);
      if (next) p.rows[slot] = next;
      return next ?? row;
    });
    const { slots: metadata } = await http('saves');
    for (const slot of keys) {
      if (!active()) break;
      const meta = metadata.find(m => m.slot === slot);
      if (!meta) throw error('invalid');
      const route = `saves/${slot}`;
      let row = await apply(slot);
      if (row.status === 'conflict' || row.status === 'blocked' && !row.resumeStatus) continue;
      if (row.status === 'blocked' || row.status === 'local' || row.status === 'synced' && meta.version !== row.version) {
        const remote = await http(route);
        row = await apply(slot, current => {
          if (current.rev !== row.rev) return;
          const previous = current.resumeStatus ?? current.status;
          if (!valid(remote, slot)) return { ...current, status: 'blocked', resumeStatus: previous };
          if (previous !== 'synced' && !current.rev.endsWith(':0') && !equal(current, remote)) {
            if (current.import && remote.version === 0) return { ...current, status: 'pending', import: false };
            return { ...current, status: 'conflict', remote, rev: uid() };
          }
          return { ...remote, status: 'synced', rev: uid() };
        });
      }
      if (row.status === 'pending' && active()) {
        let remote, conflict = false;
        try {
          remote = row.data === null ? await http(route, 'DELETE', undefined, row.version)
            : await http(route, 'PUT', payload(row), row.version);
        } catch (err) {
          if (err.code !== 'version_conflict') throw err;
          remote = err.current;
          conflict = !equal(remote, row);
        }
        await apply(slot, current => {
          if (current.status !== 'pending' || current.version !== row.version) return;
          if (!valid(remote, slot)) return { ...current, status: 'blocked', resumeStatus: current.status };
          if (conflict) return { ...current, status: 'conflict', remote, rev: uid() };
          if (current.rev !== row.rev) {
            schedule(); // A newer edit sits on top of this acknowledgement.
            return { ...current, version: remote.version, updatedAt: remote.updatedAt };
          }
          return { ...remote, status: 'synced', rev: current.rev };
        });
      }
      if (active()) await notify(slot);
    }
    retry = 0;
    return Promise.all(keys.map(load));
  }
  function sync() {
    if (!syncing) syncing = reconcile().catch(async err => {
      if (err.retryAfterMs && !closed && !paused) await access(p => { p.retryAt = Date.now() + err.retryAfterMs; });
      if (!err.status || err.status === 429 || err.status >= 500) schedule(Math.max(err.retryAfterMs ?? 0, delay(retry++)));
      throw err;
    }).finally(() => { syncing = null; });
    return syncing;
  }
  const api = {
    load, enableSync, sync,
    async disableSync() {
      pause();
      await access(p => { p.enabled = false; });
      return Promise.all(keys.map(notify));
    },
    list: () => Promise.all(keys.map(async slot => { const { data, remote, ...meta } = await load(slot); return meta; })),
    save: (slot, value, opts) => value?.data == null ? Promise.reject(error('invalid')) : edit(slot, value, opts),
    delete: (slot, opts) => edit(slot, { data: null, schemaVersion: null }, opts),
    resolve: (slot, choice, opts) => edit(slot, choice, opts, true),
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  return { api, schedule, pause,
    selectProfile: id => access((_, root) => { root.owner = id; }),
    hasEdits: () => access(p => Object.values(p.rows).some(row => row.status !== 'synced' && !row.rev.endsWith(':0'))),
    close() { closed = true; pause(); store.close(); listeners.clear(); },
  };
}
