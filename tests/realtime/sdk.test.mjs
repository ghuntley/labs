import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
import { readFile } from 'node:fs/promises';
import { base, board, checkpoint, fixture, score, slot, WebSocket } from './helpers.mjs';
import { createLabs, LabsError } from '../../srv/sdk/labs.js';

const game = 'realtime-demo';
const nativeFetch = globalThis.fetch;
const code = expected => err => err instanceof LabsError && err.code === expected;

// Preserve records across multiple page instances. Transactions run one at a
// time; the browser specs additionally exercise real IndexedDB across reloads.
function storage() {
  const records = new Map();
  const db = { close() {}, transaction() {
    const tx = { objectStore: () => store, abort() { tx.onabort(); } };
    const store = {
      get(key) {
        const req = {};
        queueMicrotask(() => { req.result = structuredClone(records.get(key)); req.onsuccess(); });
        return req;
      },
      put(value, key) { records.set(key, structuredClone(value)); queueMicrotask(() => tx.oncomplete()); },
    };
    return tx;
  } };
  return { records, open() {
    const req = { result: db };
    queueMicrotask(() => req.onsuccess());
    return req;
  } };
}
function browser(t, origin = 'https://example.test') {
  globalThis.document = new EventTarget();
  globalThis.window = new EventTarget();
  globalThis.location = new URL(origin);
  globalThis.indexedDB = storage();
  const env = { requests: [], sockets: [], clients: [], cookie: '',
    open(id = game) { const client = createLabs({ game: id }); env.clients.push(client); return client; },
    visible(show) { document.hidden = !show; document.dispatchEvent(new Event('visibilitychange')); },
  };
  globalThis.fetch = async (path, opts) => {
    if (path.startsWith(origin + '/')) return nativeFetch(path, opts); // peer cookie jar
    env.requests.push({ path, ...opts });
    if (env.intercept) {
      const result = await env.intercept(path, opts);
      if (result) return result;
    }
    const response = await nativeFetch(origin + path, { ...opts, headers: { ...opts.headers, origin, cookie: env.cookie } });
    if (response.headers.has('set-cookie')) env.cookie = response.headers.get('set-cookie').split(';')[0];
    return response;
  };
  globalThis.WebSocket = class extends WebSocket {
    constructor(url) { super(url, { headers: { origin, cookie: env.cookie } }); env.sockets.push(this); }
  };
  t.after(() => {
    for (const c of env.clients) c.close();
    globalThis.fetch = nativeFetch;
  });
  return env;
}
const save = async (s, n) => s.save('auto', checkpoint(n), { ifRev: (await s.load('auto')).rev });
const erase = async s => s.delete('auto', { ifRev: (await s.load('auto')).rev });
const outage = () => { throw new TypeError('offline'); };

test('lazy singleton, durable local edits, tab guard, no implicit sync; memory fallback on storage denial', async t => {
  const env = browser(t);
  env.intercept = outage;
  const c = env.open();
  assert.equal(c, env.open());
  const initial = await c.saves.load('auto');
  assert.equal(initial.durable, true);
  assert.equal(initial.ownerId, null);
  await assert.rejects(save(c.saves, 6), code('invalid'));
  const edited = await save(c.saves, 3);
  assert.equal(edited.status, 'local');
  await assert.rejects(c.saves.delete('auto', { ifRev: initial.rev }), code('local_changed'));
  c.close();
  const next = env.open();
  assert.equal((await next.saves.load('auto')).data.highestUnlocked, 3);
  await erase(next.saves);
  assert.equal((await next.saves.list())[0].data, undefined);
  await next.saves.sync();
  assert.equal(env.requests.length, 0);
  next.close();
  indexedDB.open = () => { throw new Error('denied'); };
  const memory = env.open();
  assert.equal((await save(memory.saves, 4)).durable, false);
  assert.equal((await memory.saves.load('auto')).data.highestUnlocked, 4);
  await assert.rejects(memory.connect(), code('offline'));
  assert.equal((await memory.saves.load('auto')).data.highestUnlocked, 4);
});

test('the skill guide imports only a valid named unlock once, never resurrects after reset', async t => {
  const guide = await readFile(new URL('../../srv/sdk/skill.md', import.meta.url), 'utf8');
  const example = guide.split('```js\n').find(part => part.startsWith('async function importUnlock')).split('```')[0];
  const { importUnlock } = await import(`data:text/javascript,${encodeURIComponent('export ' + example)}`);
  const env = browser(t);
  const keys = new Map([['example.unlock', '{bad']]);
  const storage = { getItem: k => keys.get(k), setItem: (k, v) => keys.set(k, v) };
  const { saves } = env.open();
  await importUnlock(saves, storage);
  assert.equal((await saves.load('auto')).data, null);
  keys.set('example.unlock', '4');
  await importUnlock(saves, storage);
  assert.equal((await saves.load('auto')).data.highestUnlocked, 4);
  await erase(saves);
  keys.delete('example.imported');
  await importUnlock(saves, storage);
  assert.equal((await saves.load('auto')).data, null);
  assert.equal(keys.get('example.unlock'), '4');
  assert.equal(env.requests.length, 0);
});

test('recovery switches the device, not its sync consent; rejected old callbacks cannot write under a new owner', async t => {
  const app = await fixture(t);
  const src = await app.guest();
  await src.put(0, 3);
  const recovery = await src.post('/recovery-codes');
  const env = browser(t, app.origin);
  const target = env.open();
  await target.saves.enableSync(); // fresh guest, no writes
  assert.equal((await target.recover(recovery.code)).playerId, src.playerId);
  await assert.rejects(target.connect(), code('player_changed'));
  target.close();
  const linked = env.open();
  assert.equal((await linked.saves.load('auto')).enabled, false);
  assert.equal((await linked.saves.enableSync())[0].data.highestUnlocked, 3);
});

test('rate hints survive reload and prevent an immediate retry of pending saves', async t => {
  const app = await fixture(t);
  const env = browser(t, app.origin);
  const c = env.open();
  await c.saves.enableSync();
  await save(c.saves, 2);
  env.intercept = (_, opts) => opts.method === 'PUT'
    ? Response.json({ error: { code: 'rate_limited', retryAfterMs: 5000 } }, { status: 429 }) : null;
  await assert.rejects(c.saves.sync(), code('rate_limited'));
  c.close();
  const next = env.open();
  const count = env.requests.length;
  assert.equal((await next.saves.sync())[0].status, 'pending');
  assert.equal(env.requests.length, count);
});

test('real integration: opt in, queue across reload, lost response, tombstone conflict, both explicit choices and reset', async t => {
  const app = await fixture(t);
  const env = browser(t, app.origin);
  let c = env.open();
  await save(c.saves, 2);
  await c.connect();
  await c.board('steps-v1').submit(score(10));
  assert.equal((await c.board('steps-v1').rank()).rank, 1);
  assert.ok(!env.requests.some(r => r.path.includes('saves')));
  assert.equal((await c.saves.enableSync())[0].version, 1);
  const peer = await app.guest();
  const { code: transfer } = await c.createDeviceCode();
  assert.equal((await peer.post('/device-codes/claim', { code: transfer })).playerId, c.playerId);
  assert.equal((await peer.call(slot)).data.highestUnlocked, 2);
  env.intercept = outage;
  await save(c.saves, 3);
  await assert.rejects(c.saves.sync(), code('offline'));
  c.close();
  c = env.open();
  const s = c.saves;
  assert.equal((await s.load('auto')).status, 'pending');
  env.intercept = null;
  app.advance();
  await peer.del(1);
  const [conflict] = await s.sync();
  assert.equal(conflict.data.highestUnlocked, 3);
  assert.equal(conflict.remote.data, null);
  assert.equal(conflict.status, 'conflict');
  await assert.rejects(erase(s), code('conflict'));
  await s.resolve('auto', 'local', { ifRev: conflict.rev });
  assert.equal((await s.sync())[0].version, 3);
  await peer.put(3, 5);
  await erase(s);
  const [second] = await s.sync();
  assert.equal(second.remote.data.highestUnlocked, 5);
  await s.resolve('auto', 'remote', { ifRev: second.rev });
  assert.equal((await s.load('auto')).data.highestUnlocked, 5);
  // Simulate a lost reply: an identical write already committed at v4.
  await save(s, 4);
  await peer.put(4, 4);
  const [ack] = await s.sync();
  assert.equal(ack.status, 'synced');
  assert.equal(ack.version, 5);
  await s.disableSync();
  await erase(s);
  assert.equal((await s.enableSync())[0].status, 'conflict');
  assert.equal((await peer.call(slot)).version, 5);
  const { rev } = await s.load('auto');
  await s.resolve('auto', 'local', { ifRev: rev });
  assert.equal((await s.sync())[0].data, null);
  assert.equal((await peer.call(slot)).version, 6);
  assert.equal((await peer.call(board)).me.score, 10);
});

test('a second linked reset while choosing Keep local requires a fresh decision', async t => {
  const app = await fixture(t);
  const env = browser(t, app.origin);
  const c = env.open(), s = c.saves;
  await s.enableSync();
  const peer = await app.guest();
  const transfer = await c.createDeviceCode();
  await peer.post('/device-codes/claim', { code: transfer.code });
  await save(s, 2);
  assert.equal((await peer.put(0, 3)).status, 200);
  const [first] = await s.sync();
  assert.equal(first.status, 'conflict');
  assert.equal(first.remote.data.highestUnlocked, 3);
  assert.equal((await peer.del(1)).status, 200);
  await s.resolve('auto', 'local', { ifRev: first.rev });
  const [second] = await s.sync();
  assert.equal(second.status, 'conflict');
  assert.equal(second.data.highestUnlocked, 2);
  assert.equal(second.remote.data, null);
  await assert.rejects(s.resolve('auto', 'remote', { ifRev: first.rev }), code('local_changed'));
  assert.equal((await s.resolve('auto', 'remote', { ifRev: second.rev })).data, null);
});

test('edit during upload advances only its base, coalesces latest data; stale owner is quarantined', async t => {
  const app = await fixture(t);
  const env = browser(t, app.origin);
  const c = env.open();
  const s = c.saves;
  await s.enableSync();
  await save(s, 2);
  const gate = Promise.withResolvers(), entered = Promise.withResolvers();
  env.intercept = async (_, opts) => {
    if (opts.method === 'PUT') { entered.resolve(); await gate.promise; }
  };
  const pending = s.sync();
  await entered.promise;
  await save(s, 3);
  await save(s, 4);
  gate.resolve();
  const [result] = await pending;
  assert.equal(result.status, 'pending');
  assert.equal(result.version, 1);
  assert.equal(result.data.highestUnlocked, 4);
  assert.equal((await s.sync())[0].version, 2);
  assert.equal(env.requests.filter(r => r.method === 'PUT').length, 2);
  await save(s, 5);
  await assert.rejects(c.linkDevice('a'.repeat(32)), code('target_in_use'));
  const other = await app.guest();
  env.cookie = other.cookie;
  await assert.rejects(s.sync(), code('player_changed'));
  assert.equal((await s.load('auto')).ownerId, c.playerId);
  c.close();
  const next = env.open();
  await assert.rejects(next.saves.sync(), code('player_changed'));
  assert.equal((await other.call(slot)).version, 0);
  const surviving = await next.saves.load('auto');
  assert.equal(surviving.status, 'pending');
  assert.notEqual(surviving.ownerId, next.playerId);
});

test('unsupported remote schema blocks writes without replacing a good checkpoint, proxy failures do not replay scores', async t => {
  const app = await fixture(t);
  const env = browser(t, app.origin);
  const c = env.open();
  await save(c.saves, 4);
  await c.saves.enableSync();
  app.db.exec('UPDATE saves SET schemaVersion=2,version=version+1');
  const [blocked] = await c.saves.sync();
  assert.equal(blocked.status, 'blocked');
  assert.equal(blocked.data.highestUnlocked, 4);
  await assert.rejects(save(c.saves, 5), code('blocked'));
  env.intercept = () => new Response('<html>bad gateway</html>', { status: 502 });
  await assert.rejects(c.board('steps-v1').submit(score(4)), code('unavailable'));
  window.dispatchEvent(new Event('online'));
  await turn();
  assert.equal(env.requests.filter(r => r.path.endsWith('/scores')).length, 1);
});

test('one HTTPS socket, heartbeat, latest sample throttling, hidden/BFCache resume once, no stale view or timers after close', async t => {
  const env = browser(t);
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const playerId = '1'.repeat(32);
  env.intercept = () => Response.json({ playerId });
  globalThis.WebSocket = class {
    bufferedAmount = 0;
    messages = [];
    constructor(url) {
      assert.equal(url, `wss://example.test${base}/ws`);
      env.sockets.push(this);
      queueMicrotask(() => this.push({ t: 'welcome', v: 1, playerId, serverMs: 1000 }));
    }
    push(m) { this.onmessage({ data: JSON.stringify(m) }); }
    send(raw) {
      const m = JSON.parse(raw);
      this.messages.push(m);
      if (m.t === 'ping') this.push({ t: 'pong', id: m.id, serverMs: 1000 });
      if (m.t === 'board.watch') this.push({ t: 'board.snapshot', watchId: m.id, view: { rows: [] } });
      if (m.t === 'room.create' || m.t === 'room.resume') this.push({ t: 'room.snapshot', id: m.id,
        view: { roomId: 'r1', phase: 'running', rev: env.sockets.length, members: [{ playerId, seq: 5 }] } });
    }
    close() { this.onclose({ code: 1000 }); }
  };
  let seen = 0, ended = 0;
  const client = env.open();
  const stop = client.board('steps-v1').watch({}, () => seen++);
  const room = await client.createRoom({ mode: 'dash-v1', onClose: () => ended++ });
  const first = env.sockets[0];
  assert.equal(env.requests.length, 1);
  assert.equal(env.requests[0].path, `${base}/session`);
  assert.equal(seen, 1);
  for (let steps = 1; steps <= 5; steps++) assert.ok(room.send({ steps }));
  t.mock.timers.tick(100);
  const samples = first.messages.filter(m => m.t === 'room.state');
  assert.equal(samples.length, 1);
  assert.equal(samples[0].state.steps, 5);
  assert.equal(samples[0].seq, 6);
  env.visible(false);
  assert.equal(room.send({ steps: 7 }), false);
  env.visible(true);
  window.dispatchEvent(new Event('pageshow'));
  await turn();
  assert.equal(env.sockets.length, 2);
  assert.deepEqual(env.sockets[1].messages.map(m => m.t), ['ping', 'room.resume', 'board.watch']);
  assert.equal(seen, 2);
  first.push({ t: 'room.closed', roomId: 'r1', reason: 'finished' });
  assert.equal(ended, 0);
  env.sockets[1].close();
  t.mock.timers.tick(1200);
  await turn();
  assert.equal(env.sockets.length, 3);
  assert.equal(seen, 3);
  stop(); stop(); client.close();
  window.dispatchEvent(new Event('online'));
  t.mock.timers.tick(60000);
  await turn();
  assert.equal(env.sockets.length, 3);
  assert.equal(ended, 1);
});

test('joinLive uses the shared socket, emits only while attached, resumes and leaves without stopping the board', async t => {
  const app = await fixture(t);
  const peer = await (await app.guest('/realtime/v1/games/rambo')).socket();
  const mode = 'yard-v1';
  const { roomId } = (await peer.control('live.join', { mode })).view;
  const env = browser(t, app.origin);
  const c = env.open('rambo');
  const stop = c.board('streak-v1').watch({}, () => {});
  const incoming = Promise.withResolvers(), resumed = Promise.withResolvers();
  let reason;
  const world = await c.joinLive(mode, {
    onEvent: (data, seat) => incoming.resolve({ data, seat }),
    onClose: value => { reason = value; },
    onView: view => { if (env.sockets.length === 2) resumed.resolve(view); },
  });
  assert.equal(world.view.roomId, roomId);
  assert.equal(world.start, undefined);
  assert.equal(env.sockets.length, 1);
  await assert.rejects(c.joinLive(mode), code('already_seated'));
  const event = { w: 0, shot: 1, hits: [[1, 0, 36, 403, 0]] };
  assert.ok(world.emit(event));
  assert.deepEqual((await peer.next('live.event')).event, event);
  const reply = { ...event, hits: [[2, 0, 36, 403, 0]] };
  peer.send({ t: 'live.event', roomId, event: reply });
  assert.deepEqual(await incoming.promise, { data: reply, seat: 1 });
  env.visible(false);
  assert.equal(world.emit(event), false);
  await peer.next('room.snapshot', m => !m.view.members[1].online);
  env.visible(true);
  assert.equal((await resumed.promise).members[1].seatId, 2);
  world.leave();
  assert.equal(reason, 'left');
  assert.equal(world.send({}), false);
  assert.equal(world.emit(event), false);
  await peer.next('room.snapshot', m => m.view.members.length === 1);
  assert.equal(env.sockets[1].readyState, 1);
  stop();
});

test('explicit shared-room leave flushes only the latest pending sample before releasing the seat', async t => {
  const app = await fixture(t);
  const peer = await (await app.guest('/realtime/v1/games/chalk-walk')).socket();
  const mode = 'pavement-v2';
  await peer.control('live.join', { mode });
  const client = browser(t, app.origin).open('chalk-walk');
  const room = await client.joinLive(mode);
  const state = { n: 1, base: 0, p: [2], tip: null, bricks: 1, ink: '0' };
  assert.ok(room.send(state));
  assert.ok(room.send({ ...state, p: [3] }));
  room.leave({ flush: true });
  const last = await peer.next('room.snapshot', m => m.view.members.length === 1);
  assert.equal(last.view.shared.paint[100], 'D');
  assert.equal(room.send(state), false);
});

test('HTTP deadline and real SDK board/room sharing one WebSocket', async t => {
  const app = await fixture(t);
  const env = browser(t, app.origin);
  const c = env.open();
  const received = Promise.withResolvers();
  const stop = c.board('steps-v1').watch({ period: 'daily' }, received.resolve, received.reject);
  const room = await c.createRoom({ mode: 'dash-v1' });
  assert.equal((await received.promise).period, 'daily');
  assert.equal(env.sockets.length, 1);
  assert.equal(room.view.ownerId, c.playerId);
  room.leave(); stop();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  env.intercept = (_, opts) => new Promise((_, reject) => opts.signal.addEventListener('abort', () => reject(new Error())));
  const timeout = assert.rejects(c.board('steps-v1').read(), code('timeout'));
  await turn();
  t.mock.timers.tick(5001);
  await timeout;
});
