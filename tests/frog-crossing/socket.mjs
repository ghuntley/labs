// The live contract over real sockets. Needs the hub's dependencies:
// pkg=$(nix build .#realtime --no-link --print-out-paths)
// REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/frog-crossing/socket.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../realtime/helpers.mjs';

const { SPRINT, STAGE_ROWS } = await import(`${process.env.REALTIME_ROOT ?? '../../services/realtime'}/frog-crossing.mjs`);
const mode = 'rally-v2';
const pose = (o = {}) => ({ r: 1, x: 0, y: (o.m ?? 0) * 100, m: 0, p: o.m ?? 0, f: 0, a: 0, k: 0, h: 3, s: 0, g: -1, c: 1234, e: 5000, ...o });

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/frog-crossing');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode });
  const me = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0;
  return {
    ...s, guest, view, id: me,
    async put(o) { s.send({ t: 'room.state', roomId: view.roomId, seq: ++seq, state: pose(o) }); await s.control('ping'); app.advance(150); },
    async until(fn) { return (await s.next('room.snapshot', m => fn(m.view.shared, m.view))).view.shared; },
    leave: () => s.control('room.leave', { roomId: view.roomId }),
  };
}
const of = (w, id) => w.seats.find(p => p.seatId === id);

test('one course and clock for the room; sprints, crowns and dragonflies are refereed', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(a.view.shared.claimed, false);
  const t0 = app.now();
  await a.put({ m: 2 });
  let w = await a.until(w => w.claimed);
  assert.equal(w.seed, 1234); assert.equal(w.epoch, t0 - 5000); assert.equal(w.sprint.phase, 'idle');

  const b = await seat(app);
  assert.equal(b.view.shared.seed, 1234);
  await b.put({ c: 999 }); // wrong course: ignored until b switches
  await b.put({ m: 2, p: 0 });
  w = await a.until(w => w.sprint.phase === 'warm');
  assert.notEqual(of(w, a.id).color, of(w, b.id).color);
  assert.equal(w.seed, 1234);

  app.advance(SPRINT.warmMs);
  w = await b.until(w => w.sprint.phase === 'run');
  app.advance(3000);
  await a.put({ m: 12, g: 0 });
  await b.put({ m: 20, p: 18, g: 0 });
  w = await a.until(w => of(w, b.id).gain === 18);
  assert.deepEqual(w.gold, [[0, a.id]]);
  assert.equal(of(w, a.id).gain, 10);

  // A rematch mid-sprint carries the rows already gained.
  await b.put({ r: 2, m: 12, p: 0 });
  await b.put({ r: 2, m: 14, p: 2 });
  w = await a.until(w => of(w, b.id).gain === 20);

  // Implausible leaps forward are capped.
  await a.put({ m: 400, p: 400, g: 0 });
  w = await b.until(w => of(w, a.id).row === 400);
  assert.ok(of(w, a.id).gain < 100);
  assert.deepEqual(w.gates, []);

  for (let i = 0; i < 3; i++) { app.advance(SPRINT.runMs / 3); await a.control('ping'); await b.control('ping'); }
  w = await a.until(w => w.sprint.phase === 'rest');
  assert.ok([a.id, b.id].includes(w.sprint.winner));
  assert.equal(of(w, w.sprint.winner).wins, 1);
  await b.put({ r: 3, m: 4, p: 0 });
  await b.put({ r: 3, m: STAGE_ROWS + 2, p: 44 });
  w = await a.until(w => w.gates.length === 1);
  assert.deepEqual(w.gates[0], [0, b.id]); assert.equal(of(w, b.id).crowns, 1);

  b.send({ t: 'live.event', roomId: b.view.roomId, event: { n: 1, k: 3, x: 0, y: 100, to: a.id } });
  const ev = await a.next('live.event');
  assert.equal(ev.seatId, b.id); assert.equal(ev.event.to, a.id);

  app.advance(SPRINT.restMs);
  await a.until(w => w.sprint.phase === 'warm' && w.sprint.n === 2);
  await b.leave();
  w = await a.until(w => w.seats.length === 1);
  assert.equal(w.sprint.phase, 'idle');

  // Alone again, a fresh run may bring a fresh course.
  await a.put({ r: 2, c: 77 });
  w = await a.until(w => w.seed === 77);
  assert.deepEqual(w.gold, []);
  await a.leave();
  assert.equal(app.hub.counts().rooms, 0);
});

test('bad poses are refused, disconnects hold a seat, eight frogs get distinct colours', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  await a.put({ m: 10, s: 100 });
  for (const bad of [{ m: 10, s: 50 }, { m: 5, p: 10, s: 100 }, { x: 5000 }, { extra: 1 }, { m: 10, s: 100, y: 9000 }]) {
    await a.put(bad);
    assert.equal((await a.next('error')).code, 'invalid');
  }
  a.send({ t: 'live.event', roomId: a.view.roomId, event: { n: 1, k: 9, x: 0, y: 0, to: 0 } });
  assert.equal((await a.next('error')).code, 'invalid');

  const b = await seat(app);
  a.ws.close();
  await b.until(w => of(w, a.id)?.online === false);
  const back = await a.guest.socket();
  const { view } = await back.control('room.resume', { roomId: a.view.roomId, seatId: a.id });
  assert.equal(of(view.shared, a.id).row, 10);
  const more = [];
  for (let i = 0; i < 6; i++) more.push(await seat(app));
  assert.equal(more[5].view.roomId, a.view.roomId);
  assert.equal(new Set(more[5].view.shared.seats.map(s => s.color)).size, 8);
});
