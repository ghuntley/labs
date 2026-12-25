// Packaged service integration gate. See README.md for REALTIME_ROOT.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../realtime/helpers.mjs';
import { rider, step, release, PUMP } from '../../games/megadrop/physics.js';
import { encode, decode } from '../../games/megadrop/net.js';

test('eight profiles see the same ramp, trick, pinfall and reset; a late join sees series stats', async t => {
  const app = await fixture(t);
  const sockets = [], path = '/realtime/v1/games/megadrop';
  let roomId;
  async function enter() {
    const seat = await (await app.guest(path)).socket();
    const { view } = await seat.control('live.join', { mode: 'ramp-v1' });
    roomId ??= view.roomId;
    assert.equal(view.roomId, roomId);
    assert.equal(view.phase, 'running');
    sockets.push(seat);
    return view;
  }
  for (let i = 1; i <= 8; i++) assert.equal((await enter()).members.length, i);
  let seq = 0;
  let r = rider(2);
  async function broadcast() {
    const state = encode(r);
    sockets[0].send({ t: 'room.state', roomId, seq: ++seq, state });
    await sockets[0].control('ping');
    app.advance(150);
    for (const peer of sockets.slice(1)) {
      const { view } = await peer.next('room.snapshot', m => m.view.members[0].seq === seq);
      assert.deepEqual(decode(view.members[0].state), decode(state));
    }
  }
  await broadcast();
  release(r);
  while (r.phase === 'plunge') step(r, { tuck: true, pump: r.s >= PUMP }, 1 / 120);
  step(r, { flip: true }, 1 / 60);
  assert.ok(r.flip);
  await broadcast();
  while (r.phase === 'air') step(r, {}, 1 / 120);
  assert.equal(r.phase, 'lane');
  await broadcast();
  while (r.phase !== 'result') step(r, {}, 1 / 120);
  assert.ok(r.down > 0);
  await broadcast();
  r = rider(r.tier, r.run + 1, 0, r.game);
  await broadcast();
  const departing = sockets.pop();
  await departing.control('room.leave', { roomId });
  const closed = new Promise(resolve => departing.ws.once('close', resolve));
  departing.ws.close(); await closed;
  const view = await enter();
  const { score, frame, strikes, pins } = view.members[0].state;
  assert.deepEqual([score, frame, strikes, pins], [r.game.score, r.frame, r.game.strikes, r.game.pins]);
  assert.equal(view.members.length, 8);
  for (const s of sockets) await s.control('room.leave', { roomId });
  assert.equal(app.hub.counts().rooms, 0);
});
