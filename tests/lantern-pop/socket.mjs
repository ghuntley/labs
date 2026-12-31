// Exercise the real packaged API, including its cookies, websocket framing,
// publication clock, leave vs. disconnect grace and isolated world lifecycle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../realtime/helpers.mjs';
import { start, shoot } from '../../games/lantern-pop/js/rules.js';
import { T } from '../../games/lantern-pop/js/tuning.js';

const mode = 'river-v1';
async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/lantern-pop');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode });
  assert.ok(view);
  assert.equal(view.phase, 'running');
  const roomId = view.roomId;
  let seq = 0;
  return {
    ...s,
    guest,
    view,
    send(data) {
      s.send({ t: 'room.state', roomId, seq: ++seq, state: data });
    },
    async submit(data) {
      this.send(data);
      await s.control('ping');
      app.advance(450);
    },
    leave() {
      return s.control('room.leave', { roomId });
    },
  };
}
const snapshot = async (s, when) => (await s.next('room.snapshot', m => when(m.view.shared))).view.shared;
const command = (turn, angle = T.initialMrad, action = 'shoot', swap = false) => ({ turn, angle, action, swap });
const tally = w => w.players.map(p => p.points);

test('one shared board: solo, out-of-turn rejection, aim ghost, two-player alternation, shared loss, attribution, hot join, disconnect, resume, leave', async t => {
  const app = await fixture(t),
    a = await seat(app),
    { roomId } = a.view;
  const initial = a.view.shared;
  assert.equal(initial.active, 1);
  assert.equal(initial.until, 0);
  assert.deepEqual(initial.game, start());
  await a.submit(command(initial.turn));
  const solo = await snapshot(a, w => w.turn === 2);
  assert.equal(solo.active, 1);
  assert.equal(solo.game.score, 150);
  assert.deepEqual(tally(solo), [150]);
  const b = await seat(app);
  assert.equal(b.view.roomId, roomId);
  const joined = await snapshot(a, w => w.players.length === 2);
  assert.deepEqual(joined, b.view.shared);
  assert.deepEqual(joined.game, solo.game);
  assert.equal(joined.active, 1);
  await b.submit(command(2)); // B cannot steal A's shot.
  await a.submit(command(2, 560, 'aim', true));
  const ghost = await snapshot(b, w => w.swap);
  assert.equal(ghost.angle, 560);
  assert.equal(ghost.turn, 2);
  assert.deepEqual(ghost.game, solo.game);
  // Client only sends the final release and swap bit, never points or board.
  await a.submit(command(2));
  const pair = await snapshot(a, w => w.turn === 3);
  assert.deepEqual(await snapshot(b, w => w.turn === 3), pair);
  assert.equal(pair.active, 2);
  assert.equal(pair.swap, false);
  assert.deepEqual(pair.game, shoot(solo.game, T.initialMrad).g);
  assert.deepEqual(tally(pair), [222, 0]);
  await a.submit(command(2)); // resending an old release is idempotent
  await b.submit(command(3, 600));
  const miss = await snapshot(a, w => w.turn === 4);
  assert.deepEqual(await snapshot(b, w => w.turn === 4), miss);
  assert.equal(miss.active, 1);
  assert.equal(miss.game.lives, 4);
  assert.equal(miss.game.score, 222);
  await a.submit(command(4, 600));
  const setup = await snapshot(b, w => w.turn === 5);
  assert.equal(setup.active, 2);
  let chosen;
  for (let angle = -1100; angle <= 1100 && !chosen; angle += 10)
    for (const swap of [false, true]) {
      const f = shoot(setup.game, angle, swap);
      if (f.points) chosen = { f, msg: command(5, angle, 'shoot', swap) };
    }
  assert.ok(chosen);
  await b.submit(chosen.msg);
  const scored = await snapshot(a, w => w.turn === 6);
  assert.equal(scored.active, 1);
  assert.deepEqual(scored.game, chosen.f.g);
  assert.deepEqual(tally(scored), [setup.game.score, chosen.f.points]);
  assert.equal(
    scored.game.score,
    tally(scored).reduce((sum, n) => sum + n)
  );
  assert.deepEqual(await snapshot(b, w => w.turn === 6), scored);
  const c = await seat(app);
  assert.deepEqual(c.view.shared.game, scored.game);
  assert.deepEqual(tally(c.view.shared), [...tally(scored), 0]);
  a.ws.close();
  const grace = await snapshot(b, w => w.players.length === 3 && !w.players[0].online);
  assert.equal(grace.active, 2);
  assert.deepEqual(grace.game, scored.game);
  assert.deepEqual(grace, await snapshot(c, w => w.turn === grace.turn));
  const back = await a.guest.socket();
  const resumed = (await back.control('room.resume', { roomId, seatId: 1 })).view.shared;
  assert.equal(resumed.active, 2);
  assert.deepEqual(tally(resumed), tally(grace));
  await b.leave();
  const passed = await snapshot(c, w => w.active === 3);
  assert.equal(passed.left[0].points, chosen.f.points);
  assert.equal(passed.game.score, scored.game.score);
  await c.leave();
  const alone = await snapshot(back, w => w.players.length === 1);
  assert.equal(alone.active, 1);
  assert.equal(alone.until, 0);
  assert.equal(alone.game.score, alone.players[0].points + alone.left[0].points);
  await back.control('room.leave', { roomId });
  assert.equal(app.hub.counts().rooms, 0);
});

test('invalid replacements rejected, four seat capacity, idle pass exactly on deadline, last disconnect expires', async t => {
  const app = await fixture(t),
    a = await seat(app),
    b = await seat(app);
  const { shared } = b.view;
  for (const extra of [{ angle: 1200 }, { score: 10000 }, { seatId: 2 }, { game: start() }]) {
    a.send({ ...command(1), ...extra });
    assert.equal((await a.next('error')).code, 'invalid');
  }
  const c = await seat(app),
    d = await seat(app),
    e = await seat(app);
  assert.notEqual(e.view.roomId, a.view.roomId);
  assert.equal(d.view.roomId, a.view.roomId);
  assert.equal(new Set(d.view.shared.players.map(p => p.coat)).size, 4);
  app.advance(T.turnMs - 1);
  assert.equal(shared.until, app.now() + 1);
  await a.control('ping');
  app.advance(1);
  const idle = await snapshot(b, w => w.active === 2);
  assert.deepEqual(idle.game, start());
  assert.equal(idle.until, app.now() + T.turnMs);
  for (const s of [b, c, d, e]) await s.leave();
  await snapshot(a, w => w.players.length === 1);
  a.ws.close();
  await new Promise(resolve => a.ws.once('close', resolve));
  app.advance(30001);
  assert.equal(app.hub.counts().rooms, 0);
});
