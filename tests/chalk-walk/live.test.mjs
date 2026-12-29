import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { Brush, live } from '../../games/chalk-walk/js/live.js';
import { Walk, fromId } from '../../games/chalk-walk/js/walk.js';

// Only the lifecycle and snapshot handling are mocked. browser.mjs exercises
// the real /sdk/labs.js and service with independent browser profiles.
globalThis.window = new EventTarget();
globalThis.document = { hidden: false };
Object.defineProperty(navigator, 'onLine', { value: true });
const flush = () => new Promise(resolve => setImmediate(resolve));
const { shared } = registry.get('chalk-walk').liveModes['pavement-v3'];

test('hot join never turns a solo swipe into an attack; subsequent repairs are confirmed once', async t => {
  const g = new Walk(), sent = [], changes = [], events = [];
  g.paint(g.next()); g.paint(g.next());
  const me = { playerId: 'me', seatId: 2, online: true };
  const peer = { playerId: 'them', seatId: 1, online: true };
  const view = { roomId: 'world', members: [peer, me], shared: shared.initial() };
  shared.presence(view.shared, view.members, 0);
  const first = { epoch: 1, base: 0, p: [4, 132, 260, 388, 516], n: 5 };
  shared.reduce(view.shared, first, null, { seatId: 1, now: 0 });
  let update;
  const room = live({
    playerId: me.playerId, onStatus: () => () => {}, close() {},
    async joinLive(_, { onView }) {
      update = () => onView(structuredClone(view)); update();
      return { send: s => sent.push(s), leave() {} };
    },
  }, () => g, (_, __, log) => events.push(...log), () => {}, moves => changes.push(...moves));
  t.after(() => room.close());
  room.play(); await flush();
  assert.deepEqual(sent[0].p, []);
  assert.equal(g.tool, 4);
  assert.equal(g.lines[0].run, 1);
  assert.deepEqual(events, []);
  const m = g.paint(fromId(1)); room.paint(m);
  assert.equal(m.colour, 4);
  assert.equal(g.lines[0].run, 1, 'unconfirmed cuts change pigment but not the rail');
  me.state = sent.at(-1); shared.reduce(view.shared, me.state, null, { seatId: 2, now: 1 }); update(); update();
  assert.equal(g.lines[0].run, 0);
  assert.deepEqual(changes, []);
  assert.deepEqual(events.map(e => e.type), ['cut']);
  shared.reduce(view.shared, { epoch: 1, base: 1, p: [4], n: 6 }, first, { seatId: 1, now: 2 }); update();
  assert.deepEqual(changes.map(m => m.t.id), [1]);
  assert.equal(g.front, 0);
  assert.equal(g.bricks, 2);
  peer.online = false; shared.presence(view.shared, view.members, 3); update();
  assert.equal(g.front, 1);
  assert.equal(g.match, null);
  assert.equal(g.tool, 0, 'restore my solo selection');
});

test('pause invalidates late seats; disconnect restores solo; reconnect baselines and replacement stops admission', async () => {
  const local = new Walk(), joins = [], strokes = [], sent = [];
  const board = shared.initial();
  const peer = { playerId: 'them', name: 'Neighbour', seatId: 14, online: true, seq: 1 };
  const members = [{ playerId: 'me', seatId: 20, online: true }, peer];
  shared.presence(board, members, 0);
  const brush = new Brush(board.epoch, true);
  peer.state = brush.packet([15, 7, 8]);
  let status, count, leaves = 0;
  const client = {
    playerId: 'me', close() {}, onStatus(fn) { status = fn; return () => {}; },
    joinLive(mode, callbacks) {
      assert.equal(mode, 'pavement-v3');
      return new Promise(resolve => joins.push({ ...callbacks, admit() {
        resolve({ leave() { leaves++; callbacks.onClose('left'); }, send: p => sent.push(p) });
      } }));
    },
  };
  const room = live(client, () => local, (others, here) => { count = Number(here) + others.size; },
    (seat, name, score) => strokes.push([seat, name, score]), () => {});
  const view = () => structuredClone({ roomId: 'r', shared: board, members });
  room.play(); room.leave(); room.play();
  assert.equal(joins.length, 1);
  joins[0].onView(view()); joins[0].admit(); await flush();
  assert.equal(count, 0);
  assert.equal(leaves, 1);
  assert.equal(joins.length, 2);
  const seat = joins[1];
  seat.onView(view()); seat.admit(); await flush();
  assert.equal(count, 2);
  assert.deepEqual(sent, [brush.packet()]);
  assert.deepEqual(strokes, []);
  peer.seq++; seat.onView(view()); seat.onView(view());
  status('retrying'); assert.equal(count, 0);
  assert.equal(local.match, null);
  for (let i = 0; i < 5; i++) room.paint(local.paint(local.next()));
  assert.equal(local.front, 1);
  assert.equal(sent.length, 1);
  peer.seq++; seat.onView(view());
  assert.equal(count, 2); assert.deepEqual(sent.at(-1), brush.packet());
  assert.deepEqual(strokes, [[14, 'Neighbour', 0]]);
  seat.onClose('replaced'); room.play(); window.dispatchEvent(new Event('online'));
  assert.equal(joins.length, 2); assert.equal(count, 0);
  room.close();
});
