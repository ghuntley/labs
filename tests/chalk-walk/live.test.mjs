import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { Brush, live } from '../../games/chalk-walk/js/live.js';
import { Walk } from '../../games/chalk-walk/js/walk.js';

// Only the lifecycle and snapshot handling are mocked. browser.mjs exercises
// the real /sdk/labs.js and service with independent browser profiles.
globalThis.window = new EventTarget();
globalThis.document = { hidden: false };
Object.defineProperty(navigator, 'onLine', { value: true });
const flush = () => new Promise(resolve => setImmediate(resolve));
const mode = registry.get('chalk-walk').liveModes['pavement-v2'];

test('a swipe before SDK load fills only gaps on a hot join; a neighbour can finish the band', async t => {
  const g = new Walk(), sent = [], changes = [];
  g.paint(g.next()); g.paint(g.next()); // centre, then the brick on its left
  const me = { playerId: 'me', seatId: 2, online: true };
  const peer = { playerId: 'them', seatId: 1, online: true };
  const first = { base: 2, p: [13], n: 1 };
  const view = { roomId: 'world', members: [peer, me], shared: mode.shared.reduce(mode.shared.initial(), first) };
  let update;
  const room = live({
    playerId: me.playerId, onStatus: () => () => {}, close() {},
    async joinLive(_, { onView }) {
      update = onView; update(view);
      return { send: s => sent.push(s), leave() {} };
    },
  }, () => g, () => {}, () => {}, moves => changes.push(...moves));
  t.after(() => room.close());
  room.play(); await flush();
  assert.equal(g.marks.get(2), 13);
  assert.deepEqual(sent[0].p, [4]);
  assert.equal(sent[0].base, 1);
  view.shared = mode.shared.reduce(view.shared, sent[0]);
  me.state = sent[0]; update(view);
  assert.deepEqual(changes, []); // baseline and our own acknowledgement
  view.shared = mode.shared.reduce(view.shared, { base: 0, p: [13, 3 * 64 + 13, 4 * 64 + 13], n: 4 }, first);
  update(view);
  assert.deepEqual(changes.map(m => m.t.id), [0, 3, 4]);
  assert.equal(g.front, 1);
  assert.equal(g.bricks, 2);
  assert.equal(g.streak, 2);
});

test('pause invalidates a late seat, reconnect baselines strokes, replacement stops admission', async () => {
  const local = new Walk(), peer = new Walk(), joins = [], strokes = [], sent = [];
  const shared = mode.shared.initial();
  const brush = new Brush();
  let status, count, leaves = 0;
  const client = {
    playerId: 'me', close() {}, onStatus(fn) { status = fn; return () => {}; },
    joinLive(mode, callbacks) {
      assert.equal(mode, 'pavement-v2');
      return new Promise(resolve => joins.push({ ...callbacks, admit() {
        resolve({ leave() { leaves++; callbacks.onClose('left'); }, send: p => sent.push(p) });
      } }));
    },
  };
  const room = live(client, () => local, (others, here) => { count = Number(here) + others.size; },
    (seat, name, count) => strokes.push([seat, name, count]), () => {});
  function view(online = true) {
    return { roomId: 'r', shared, members: [
      { playerId: 'me', seatId: 20, online: true },
      { playerId: 'them', name: 'Neighbour', seatId: 14, online, seq: peer.bricks, state: brush.packet(peer, [15, 7, 6]) },
    ] };
  }
  room.play(); room.leave(); room.play();
  assert.equal(joins.length, 1);
  joins[0].onView(view()); joins[0].admit(); await flush();
  assert.equal(count, 0);
  assert.equal(leaves, 1);
  assert.equal(joins.length, 2);
  const seat = joins[1];
  peer.paint(peer.next()); seat.onView(view()); seat.admit(); await flush();
  assert.equal(count, 2);
  assert.deepEqual(sent, [brush.packet(local)]);
  assert.deepEqual(strokes, []);
  peer.paint(peer.next()); seat.onView(view()); seat.onView(view());
  seat.onView(view(false)); assert.equal(count, 1);
  status('retrying'); assert.equal(count, 0);
  const move = local.paint(local.next()); room.paint(move); brush.add(move.t.id, move.stamp);
  assert.equal(sent.length, 1);
  peer.paint(peer.next()); seat.onView(view());
  assert.equal(count, 2); assert.deepEqual(sent.at(-1), brush.packet(local));
  assert.deepEqual(strokes, [[14, 'Neighbour', 2]]);
  seat.onClose('replaced'); room.play(); window.dispatchEvent(new Event('online'));
  assert.equal(joins.length, 2); assert.equal(count, 0);
  room.close();
});
