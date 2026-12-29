import test from 'node:test';
import assert from 'node:assert/strict';
import { Brush } from '../../games/chalk-walk/js/live.js';
import { columns, fromId, hit, pigments, span, sweep, tile, Walk } from '../../games/chalk-walk/js/walk.js';
import { T, chalk } from '../../games/chalk-walk/js/tuning.js';
import { registry } from '../../services/realtime/registry.mjs';

const mode = registry.get('chalk-walk').liveModes['pavement-v2'];

test('alternating 2:1 pavers interlock and every interior slice picks exactly the drawn tile', () => {
  const tiles = [];
  for (let row = -3; row <= 3; row++) for (let col = 0; col < columns; col++) {
    const t = tile(row, col);
    assert.deepEqual(fromId(t.id), t);
    assert.equal(hit(t.x, t.y).id, t.id);
    if (col) assert.equal(tile(row, col - 1).dir, -t.dir);
    tiles.push(t);
  }
  for (let x = 1.001; x < span - 1; x += .053) for (let y = -3.997; y < 4; y += .051) {
    const inside = tiles.filter(t => {
      const dx = x - t.x, dy = y - t.y;
      return Math.abs(dx + t.dir * dy) < 2 && Math.abs(dy - t.dir * dx) < 1;
    });
    const picked = hit(x, y);
    assert.ok(picked);
    assert.ok(inside.length <= 1);
    if (inside.length) assert.equal(picked.id, inside[0].id);
  }
});

test('taps forgive the joint and edge; a fast swipe visits each brick in order without grazing corners', () => {
  assert.equal(hit(-T.edgeReachU + .001, -.5).col, 0);
  assert.equal(hit(span + T.edgeReachU - .001, 0).col, columns - 1);
  assert.equal(hit(span + T.edgeReachU + .001, 0), null);
  assert.ok(hit(3, 0));
  assert.equal(hit(3, 0, T.grazeInsetU), null);
  const path = new Set();
  sweep({ x: -1, y: 0 }, { x: span + 1, y: 0 }, t => path.add(t.id));
  assert.deepEqual([...path], [0, 1, 2, 3, 4]);
});

test('repainting the sample or a fresh mark earns nothing and does not extend the clock', () => {
  const g = new Walk();
  assert.equal(g.paint(tile(-1, 0)).fresh, false);
  assert.equal(g.bricks, 0);
  const t = g.next();
  assert.equal(g.paint(t).fresh, true);
  g.step(T.streakSec - .01);
  g.choice = 3;
  assert.equal(g.paint(t).fresh, false);
  assert.equal(g.colour(t), 3);
  g.step(.02);
  assert.equal(g.streak, 0);
  assert.equal(g.bricks, 1);
  assert.equal(g.ink, '003');
});

test('rainbow wraps; the last gap advances all complete rows and hits the ten-brick milestone', () => {
  const g = new Walk();
  g.choice = chalk.length;
  for (let i = 0; i < 9; i++) {
    const m = g.paint(fromId(9 - i));
    assert.equal(m.colour, i % chalk.length);
    assert.equal(m.advanced, false);
    assert.equal(m.milestone, false);
  }
  const last = g.paint(g.next());
  assert.ok(last.advanced && last.milestone);
  assert.equal(g.front, 2);
  assert.equal(g.best, 10);
  assert.equal(g.next().row, 2);
});

test('on the boundary a streak survives; outside it restarts. Pause ignores strokes and elapsed time', () => {
  for (const gap of [T.streakSec - .0001, T.streakSec, T.streakSec + .0001]) {
    const g = new Walk();
    g.paint(g.next());
    g.step(gap / 2);
    const before = structuredClone({ ...g });
    g.paused = true;
    assert.equal(g.paint(g.next()), undefined);
    g.step(100);
    assert.deepEqual({ ...g, paused: false }, before);
    g.paused = false;
    g.step(gap / 2);
    g.paint(g.next());
    assert.equal(g.streak, gap > T.streakSec ? 1 : 2);
    const fresh = new Walk(g.best);
    assert.equal(fresh.streak, 0);
    assert.equal(fresh.best, g.best);
  }
});

test('camera and expiry agree at 30, 60 and 144 Hz; reduced motion snaps without dropping input', () => {
  for (const rate of [30, 60, 144]) {
    const g = new Walk();
    for (let i = 0; i < columns; i++) g.paint(g.next());
    for (let i = 0; i < rate / 2; i++) g.step(1 / rate);
    assert.ok(Math.abs(g.camera - (1 - Math.exp(-T.cameraPerSec / 2))) < 1e-10);
    g.step(0, true);
    assert.equal(g.camera, 1);
    assert.equal(g.streak, columns);
    for (let i = 0; i < rate; i++) g.step(1 / rate);
    assert.equal(g.streak, 0);
  }
});

test('endless walk bounds artwork and transmits a closed, forward-only latest state', () => {
  const g = new Walk();
  assert.equal(mode.max, 8);
  const brush = new Brush();
  let board = mode.shared.initial(), packet = brush.packet(g);
  assert.ok(mode.validate(packet));
  for (let i = 0; i < 5000; i++) {
    const m = g.paint(g.next());
    brush.add(m.t.id, m.stamp);
    if (i % 11 && i < 4999) continue; // skipped samples
    const next = brush.packet(g);
    assert.ok(mode.validate(next, packet));
    assert.ok(Buffer.byteLength(JSON.stringify(next)) <= 256);
    board = mode.shared.reduce(board, next, packet);
    brush.confirm(next.n);
    assert.equal(board.front, g.front);
    assert.equal(board.paint.length, 2 * columns * T.historyRows);
    assert.equal(board.paint.split('.').join('').length, g.marks.size);
    packet = next;
  }
  assert.equal(g.front, 1000);
  assert.ok(g.marks.size <= T.historyRows * columns);
  assert.equal(g.paint(tile(0, 0)), undefined);
  const last = brush.packet(g);
  assert.ok(mode.validate(last, packet));
  for (const change of [{ p: [54] }, { p: [64 * 200] }, { p: Array(25).fill(0) }, { p: [-1] }, { tip: [1, 1, 12] },
    { tip: [0, 0] }, { base: -101 }, { ink: '6' }, { ink: '0'.repeat(13) }, { bricks: 4999 },
    { n: 0 }, { n: 5001 }, { playerId: 'guest' }, { paint: board.paint }, { front: 6 }]) {
    assert.equal(mode.validate({ ...last, ...change }, last), false);
  }
});

test('batch bounds, far-apart edits, all 54 colour/origin combinations and stale strips', () => {
  const brush = new Brush(), g = new Walk(), { shared } = mode;
  const max = { n: 99999999, bricks: 99999999, base: 999999999, p: Array(24).fill(199 * 64 + 53),
    tip: [352, -13000000000, 11], ink: '012345012345' };
  assert.ok(mode.validate(max, { n: max.n - 24, bricks: 0 }));
  assert.ok(Buffer.byteLength(JSON.stringify(max)) <= 256);
  const board = shared.initial();
  for (let i = 0; i < pigments.length; i++) brush.add(i, i);
  brush.add(200, 0); brush.add(-100, 6);
  let prev, seen = 0;
  while (brush.pending.length) {
    const s = brush.packet(g);
    assert.ok(mode.validate(s, prev));
    assert.ok(s.p.length > 0);
    const next = shared.reduce(board, s, prev);
    if (seen < 54) {
      const start = 100 + seen - columns * next.front;
      assert.equal(next.paint.slice(start, start + Math.min(s.p.length, 54 - seen)), pigments.slice(seen, s.n));
    }
    seen = s.n; brush.confirm(s.n); prev = s;
  }
  assert.equal(seen, 56);
  const stale = { ...prev, base: 1000, p: [0], n: seen + 1 };
  assert.deepEqual(shared.reduce(board, stale, prev), board);
});

test('a long outage preserves the in-flight prefix and compacts repeated repaints to a bounded tail', () => {
  const g = new Walk(), brush = new Brush(), latest = new Map();
  for (let i = 0; i < 24; i++) brush.add(-i - 1, 0);
  const first = brush.packet(g);
  for (let i = 0; i < 5000; i++) {
    const id = -1 - i % 100, stamp = i % pigments.length;
    brush.add(id, stamp); latest.set(id, stamp);
  }
  assert.deepEqual(brush.packet(g), first);
  assert.equal(brush.pending.length, 24 + latest.size);
  let board = mode.shared.initial(), previous;
  while (brush.pending.length) {
    const packet = brush.packet(g);
    assert.ok(mode.validate(packet, previous) && packet.p.length);
    board = mode.shared.reduce(board, packet, previous);
    brush.confirm(packet.n); previous = packet;
  }
  g.reconcile(board, [], true);
  assert.deepEqual(g.marks, latest);
});

test('pending local stroke stays responsive until acknowledged; a subsequent repaint wins for everyone', () => {
  const local = new Walk(), brush = new Brush(), { shared } = mode;
  local.choice = 3;
  const t = local.next(), m = local.paint(t, { x: t.x + 1, y: t.y + t.dir });
  brush.add(t.id, m.stamp);
  assert.equal(m.stamp, 3 * 9 + 8);
  const peer = { n: 1, p: [4], base: t.id };
  let board = shared.reduce(shared.initial(), peer);
  assert.deepEqual(local.reconcile(board, brush.pending), []);
  assert.equal(local.colour(t), 3);
  const packet = brush.packet(local);
  board = shared.reduce(board, packet);
  board = shared.reduce(board, { ...peer, p: [13], n: 2 }, peer);
  brush.confirm(packet.n);
  assert.equal(local.reconcile(board, brush.pending)[0].colour, 1);
  assert.equal(local.colour(t), 1);
  assert.equal(local.bricks, 1);
  assert.equal(local.streak, 1);
  const late = new Walk();
  assert.deepEqual(late.reconcile(board, [], true), []);
  assert.deepEqual(late.marks, local.marks);
  assert.equal(late.bricks, 0);
});
