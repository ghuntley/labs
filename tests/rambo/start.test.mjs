import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
import { warmEngine } from '../../games/rambo/js/loader.js';
import { sound } from '../../games/rambo/js/audio.js';
import { lockZoom } from '../../games/rambo/js/input.js';
import { createProgress } from '../../games/progress.js';

function downloads(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const requests = [];
  const engine = warmEngine(url => {
    const request = Promise.withResolvers();
    requests.push({ url, ...request });
    return request.promise;
  });
  return { engine, requests };
}

test('warming the real engine needs neither a DOM nor a working canvas', async () => {
  const { Game } = await warmEngine()();
  assert.equal(typeof Game, 'function');
});

test('a warm title starts and restarts without another download, even after a long idle', async t => {
  const { engine, requests } = downloads(t);
  const module = {};
  requests[0].resolve(module);
  t.mock.timers.tick(60000);
  assert.equal(await engine(), module);
  assert.equal(await engine(), module);
  assert.equal(requests.length, 1);
});

test('failed preload retries on PLAY; a failed retry is not cached for the next tap', async t => {
  const { engine, requests } = downloads(t);
  requests[0].reject(new Error('offline'));
  const first = engine();
  await turn();
  requests[1].reject(new Error('still offline'));
  await assert.rejects(first, /still offline/);
  const retry = engine();
  await turn();
  requests[2].resolve('online');
  assert.equal(await retry, 'online');
  assert.equal(new Set(requests.map(r => r.url)).size, 3);
});

test('a hung download times out; late completion cannot replace a successful retry', async t => {
  const { engine, requests } = downloads(t);
  const first = engine();
  t.mock.timers.tick(15000);
  await assert.rejects(first, /timed out/);
  const retry = engine();
  await turn();
  requests[1].resolve('new');
  assert.equal(await retry, 'new');
  requests[0].resolve('late');
  assert.equal(await engine(), 'new');
});

test('zoom guard cancels surface double taps and pinches, never single taps or menu touchend', t => {
  globalThis.document = new EventTarget();
  t.after(() => delete globalThis.document);
  const surface = new EventTarget();
  lockZoom(surface);
  const allowed = (target, type, fingers = 0) =>
    target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { touches: Array(fingers) }));
  assert.ok(allowed(surface, 'touchstart', 1));
  assert.ok(allowed(surface, 'touchend'));
  assert.ok(!allowed(surface, 'touchend'));
  assert.ok(!allowed(surface, 'touchstart', 2));
  assert.ok(allowed(document, 'touchstart', 1));
  assert.ok(allowed(document, 'touchmove', 1));
  assert.ok(!allowed(document, 'touchmove', 2));
  assert.ok(allowed(document, 'touchend'));
  assert.ok(allowed(document, 'touchend'));
  assert.ok(!allowed(document, 'gesturestart'));
});

test('a partially initialized prefixed audio context is discarded, including the bus', t => {
  let closed = 0;
  globalThis.window = {
    webkitAudioContext: class {
      createGain() {
        return { gain: {} };
      }
      createDynamicsCompressor() {
        throw new Error('unavailable');
      }
      close() {
        closed++;
      }
    },
  };
  t.after(() => delete globalThis.window);
  const audio = sound(); // No HTMLAudioElement either.
  audio.unlock();
  audio.play(true);
  audio.shot();
  audio.play(false);
  audio.clearMusic();
  assert.equal(closed, 1);
});

test('a saved game can boot and checkpoint on WebViews without hasOwn or structuredClone', t => {
  let save;
  globalThis.localStorage = {
    getItem: () => save,
    setItem: (_, v) => {
      save = v;
    },
  };
  const { hasOwn } = Object,
    clone = globalThis.structuredClone;
  t.after(() => {
    Object.hasOwn = hasOwn;
    globalThis.structuredClone = clone;
    delete globalThis.localStorage;
  });
  Object.hasOwn = globalThis.structuredClone = undefined;
  const progress = createProgress('rambo');
  const record = { ...progress.data, bestScore: 100 };
  progress.checkpoint(record);
  record.bestScore = 900;
  assert.equal(progress.data.bestScore, 100);
  assert.equal(createProgress('rambo').data.bestScore, 100);
});
