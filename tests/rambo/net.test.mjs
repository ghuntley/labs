import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
import { liveYard } from '../../games/rambo/js/net.js';

function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.window = new EventTarget();
  globalThis.document = { hidden: false };
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete navigator.onLine;
  });
  const attempts = [],
    views = [],
    hits = [];
  const client = {
    playerId: 'self',
    onStatus(fn) {
      this.status = fn;
    },
    joinLive(mode, handlers) {
      const request = Promise.withResolvers();
      attempts.push({ mode, ...handlers, ...request });
      return request.promise;
    },
  };
  const yard = liveYard({
    receive: (members, id) => views.push({ members, id }),
    hit: (event, sender) => hits.push({ event, sender }),
    clear: () => views.push(null),
  });
  return { client, yard, attempts, views, hits };
}

const self = { playerId: 'self', seatId: 4, online: true };
const members = [self, { playerId: 'disconnected', seatId: 1, online: false }];

test('PLAY before SDK readiness, rate-limited admission, reconnect and world expiry all preserve the local run', async t => {
  const { client, yard, attempts, views, hits } = setup(t);
  yard.play();
  assert.equal(attempts.length, 0);
  yard.ready(client);
  assert.equal(attempts[0].mode, 'yard-v1');
  attempts[0].reject({ code: 'rate_limited', retryAfterMs: 5000 });
  await turn();
  t.mock.timers.tick(4999);
  assert.equal(attempts.length, 1);
  t.mock.timers.tick(1);
  const live = attempts[1];
  live.onView({ members });
  live.resolve({});
  await turn();
  assert.deepEqual(views.at(-1), { members: [self], id: 4 });
  live.onEvent({ shot: 1 }, 3);
  assert.deepEqual(hits, [{ event: { shot: 1 }, sender: 3 }]);
  client.status('retrying');
  assert.equal(views.at(-1), null);
  window.dispatchEvent(new Event('online'));
  assert.equal(attempts.length, 2); // SDK still owns this seat
  live.onClose('room_gone');
  t.mock.timers.tick(2000);
  assert.equal(attempts.length, 3);
  attempts[2].reject({ code: 'offline' });
  await turn();
  yard.leave();
  t.mock.timers.tick(30000);
  window.dispatchEvent(new Event('online'));
  assert.equal(attempts.length, 3);
});

test('pausing mid-handshake ignores late views and shots and releases the seat; resume joins exactly once', async t => {
  const { client, yard, attempts, views, hits } = setup(t);
  yard.ready(client);
  yard.play();
  const pending = attempts[0];
  yard.leave();
  let released = 0;
  pending.onView({ members });
  pending.onEvent({ shot: 1 }, 3);
  pending.resolve({
    leave() {
      released++;
      pending.onClose('left');
    },
  });
  await turn();
  assert.equal(released, 1);
  assert.ok(views.every(v => v === null));
  assert.deepEqual(hits, []);
  yard.play();
  window.dispatchEvent(new Event('online'));
  assert.equal(attempts.length, 2);
});
