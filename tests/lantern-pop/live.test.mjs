import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { Play } from '../../games/lantern-pop/js/play.js';
import { live } from '../../games/lantern-pop/js/live.js';
import { start } from '../../games/lantern-pop/js/rules.js';
import { T } from '../../games/lantern-pop/js/tuning.js';
const { shared, validate } = registry.get('lantern-pop').liveModes['river-v1'];
const seats = (...ids) => ids.map(seatId => ({ seatId, online: true }));
const move = (w, action = 'shoot') => ({ angle: T.initialMrad, turn: w.turn, swap: false, action });

test('closed input shape, expiry boundary, sole shooter and retry are hub decisions', () => {
  const w = shared.initial();
  shared.presence(w, seats(1), 0);
  for (const bad of [
    null,
    {},
    [],
    { ...move(w), turn: -1 },
    { ...move(w), swap: 0 },
    { ...move(w), angle: NaN },
    { ...move(w), lives: 9 },
  ])
    assert.equal(validate(bad), false);
  assert.equal(validate(move(w)), true);
  assert.equal(shared.tick(w, 900000), false);
  shared.presence(w, seats(1, 2), 1000);
  assert.equal(shared.tick(w, 1000 + T.turnMs - 1), false);
  assert.equal(w.active, 1);
  assert.equal(shared.tick(w, 1000 + T.turnMs), true);
  assert.equal(w.active, 2);
  const run = (seatId, action) => shared.reduce(w, move(w, action), null, { seatId, now: 50000 });
  assert.equal(run(1), null);
  assert.equal(run(2, 'retry'), null);
  while (w.game.lives) assert.ok(run(w.active));
  const active = w.active;
  assert.equal(run(active), null);
  assert.equal(run(active === 1 ? 2 : 1, 'retry'), null);
  assert.ok(run(active, 'retry'));
  assert.equal(w.active, active);
  assert.deepEqual(w.game, start());
  assert.equal(
    w.players.reduce((s, p) => s + p.points, 0),
    0
  );
});
test('score ledger is conserved and bounded during seat churn', () => {
  const w = shared.initial();
  shared.presence(w, seats(1), 0);
  for (let i = 1; i < 101; i++) {
    w.players[0].points += 15;
    w.game.score += 15;
    shared.presence(w, seats(i + 1), i);
    assert.equal(
      w.left.reduce((s, p) => s + p.points, w.earlier),
      w.game.score
    );
    assert.ok(w.left.length <= 4);
    assert.equal(w.players[0].points, 0);
  }
});
test('local launch precedes acknowledgement, latest-only samples cannot eat swap or duplicate score; spectator baselines do not fire', () => {
  const w = shared.initial();
  shared.presence(w, seats(1, 2), 0);
  const sounds = [],
    a = new Play(s => sounds.push(s)),
    b = new Play(() => {});
  const view = () => [a, b].forEach((p, i) => p.sync(structuredClone(w), i + 1));
  view();
  a.act('swap');
  a.point(-365);
  a.act('shoot');
  const msg = a.packet();
  assert.equal(msg.action, 'shoot');
  assert.equal(msg.swap, true);
  assert.equal(a.game.shots, 0);
  assert.deepEqual(sounds, ['swap', 'launch']);
  a.point(450);
  assert.deepEqual(msg, a.packet());
  shared.reduce(w, msg, null, { seatId: 1, now: 0 });
  view();
  view();
  assert.deepEqual(a.game, b.game);
  assert.equal(a.game.shots, 1);
  assert.deepEqual(a.flight.ray, b.flight.ray);
  assert.equal(sounds.filter(s => s === 'launch').length, 1);
  const c = new Play(() => {});
  shared.presence(w, seats(1, 2, 3), 25);
  c.sync(structuredClone(w), 3);
  assert.equal(c.flight, null);
  assert.deepEqual(b.game, c.game);
  b.offline();
  b.step(1);
  assert.ok(b.ready);
  assert.equal(b.here.length, 1);
});
test('first shot before admission and empty solo rejoin preserve progress; no catchup in an occupied room', () => {
  const p = new Play(() => {});
  p.act('shoot');
  p.step(1);
  const before = p.game;
  const w = shared.initial();
  shared.presence(w, seats(1), 0);
  p.sync(structuredClone(w), 1);
  assert.deepEqual(p.game, before);
  assert.ok(validate(p.packet()));
  shared.reduce(w, p.packet(), null, { seatId: 1, now: 0 });
  p.sync(structuredClone(w), 1);
  assert.equal(p.pending, null);
  assert.deepEqual(p.game, before);
  assert.ok(p.ready);
  p.offline();
  p.act('shoot');
  p.step(1);
  shared.presence(w, seats(1, 2), 1000);
  p.sync(structuredClone(w), 2);
  assert.deepEqual(p.game, before);
  assert.equal(p.packet(), undefined);
});

test('a slow solo catch-up does not block the next shot and stops on hot join', () => {
  const p = new Play(() => {}),
    w = shared.initial();
  shared.presence(w, seats(1), 0);
  p.act('shoot');
  p.step(1);
  p.sync(structuredClone(w), 1);
  const packet = p.packet();
  assert.ok(p.ready);
  p.act('shoot');
  p.step(1);
  assert.equal(p.game.shots, 2);
  assert.equal(p.packet(), packet);
  shared.reduce(w, packet, null, { seatId: 1, now: 0 });
  p.sync(structuredClone(w), 1);
  assert.equal(p.packet().turn, 2);
  shared.presence(w, seats(1, 2), 5);
  p.sync(structuredClone(w), 1);
  assert.equal(p.game.shots, 1);
  assert.equal(p.packet().action, 'aim');
});

test('visibility cancels slow admission; swaps survive first sync and a hot join publishes a stationary aim', async () => {
  globalThis.document = { hidden: false };
  globalThis.window = new EventTarget();
  const p = new Play(() => {}),
    joins = [],
    packets = [];
  let leaves = 0,
    status;
  const w = shared.initial();
  shared.presence(w, seats(1), 0);
  const client = {
    playerId: 'one',
    close() {},
    onStatus(fn) {
      status = fn;
    },
    joinLive(mode, opts) {
      assert.equal(mode, 'river-v1');
      const view = () =>
        opts.onView({ shared: structuredClone(w), members: [{ playerId: 'one', seatId: 1, online: true }] });
      return new Promise(resolve =>
        joins.push({
          view,
          opts,
          admit() {
            view();
            resolve({
              send(data) {
                packets.push(data);
                return true;
              },
              leave() {
                leaves++;
                opts.onClose('left');
              },
            });
          },
        })
      );
    },
  };
  const tick = () => new Promise(r => setImmediate(r));
  const link = live(client, p);
  link.leave();
  link.resume();
  joins[0].admit();
  await tick();
  assert.equal(leaves, 1);
  assert.equal(p.online, false);
  p.point(406);
  p.act('swap');
  joins[1].admit();
  await tick();
  assert.equal(p.online, true);
  assert.equal(p.swap, true);
  assert.equal(p.angle, 406);
  p.point(712);
  shared.presence(w, seats(1, 2), 10);
  joins[1].view();
  assert.deepEqual(packets.at(-1), { action: 'aim', angle: 712, turn: 1, swap: true });
  status('retrying');
  assert.equal(p.here.length, 1);
  assert.ok(p.ready);
  joins[1].view();
  assert.equal(p.here.length, 2);
  joins[1].opts.onClose('replaced');
  link.resume();
  assert.equal(joins.length, 2);
  link.close();
});
