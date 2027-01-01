import test from 'node:test';
import assert from 'node:assert/strict';
import { Course, BIOMES, STAGE, HALF, LOOP, VEHICLES, biomeIndex, itemX, laneTravel, laneFlow, vehicleAt, timeToHit,
  timeSinceHit, trainSignal, trainX, trainPhase, isWater, isHazard, blocked, mod } from '../../games/frog-crossing/src/course.js';
import { T } from '../../games/frog-crossing/src/tuning.js';

const seeds = [1, 7, 42, 2024, 0xdeadbeef, 4294967295];

test('the same seed builds the same course, in any order', () => {
  const a = new Course(99), b = new Course(99);
  const late = JSON.stringify(b.row(500));
  for (let i = 0; i < 600; i++) assert.deepEqual(a.row(i), b.row(i));
  assert.equal(JSON.stringify(a.row(500)), late);
  assert.notEqual(JSON.stringify(new Course(100).stage(2)), JSON.stringify(a.stage(2)));
});

test('every biome appears on the first lap and later laps visit them all', () => {
  for (const s of seeds) {
    assert.deepEqual([0, 1, 2, 3, 4].map(i => biomeIndex(s, i)), [0, 1, 2, 3, 4]);
    assert.notEqual(biomeIndex(s, 5), 4);
    for (let lap = 1; lap < 4; lap++) assert.equal(new Set([0, 1, 2, 3, 4].map(i => biomeIndex(s, lap * 5 + i))).size, BIOMES.length);
  }
});

test('stages are well formed: open gates, bounded hazards, reachable anchors, one dragonfly', () => {
  const seen = new Set();
  for (const s of seeds) {
    const c = new Course(s);
    for (let st = 0; st < 18; st++) {
      const rows = c.stage(st);
      assert.equal(rows.length, STAGE);
      assert.ok(rows[STAGE - 1].gate && rows[0].type === 'grass' && rows[STAGE - 2].type === 'grass');
      let run = 0, golds = 0;
      rows.forEach((l, i) => {
        assert.equal(l.row, st * STAGE + i);
        seen.add(l.type); if (l.style) seen.add(l.style);
        run = l.type === 'grass' ? 0 : run + 1;
        assert.ok(run <= 9, `hazard run of ${run}`);
        for (const f of l.flies) {
          if (f.kind === 'gold') golds++;
          assert.ok(Math.abs(f.x) <= HALF && !blocked(l, f.x));
          if (l.type === 'pond') assert.ok(l.pads.some(p => p.x === f.x));
        }
        if (l.type === 'grass') {
          assert.ok(l.blocks.length <= 4);
          if (l.anchor) assert.ok(!blocked(l, l.anchor.x) && Math.abs(l.anchor.x) <= HALF);
        }
        if (l.items.length) {
          let used = 0;
          l.items.forEach((it, k) => {
            used += it.len;
            const nx = l.items[(k + 1) % l.items.length];
            const gap = mod(nx.off - it.off, LOOP) - (it.len + nx.len) / 2;
            if (l.type === 'road') {
              assert.ok(VEHICLES[it.kind]);
              // Every gap admits an unhurried hop.
              assert.ok(gap >= 2.3, `gap ${gap}`);
              if (!l.pulse) assert.ok((gap - 2 * T.hurtHalfTiles) / l.speed > T.hopSec * 3, `window ${(gap / l.speed).toFixed(2)}s`);
            } else assert.ok(gap > 0.5);
          });
          if (l.type === 'river') assert.ok(used / LOOP > 0.25, 'rivers keep enough afloat');
        }
      });
      assert.equal(golds, 1);
    }
  }
  for (const k of ['road', 'river', 'pond', 'rail', 'fast', 'heavy', 'jam', 'turtles', 'slow']) assert.ok(seen.has(k), k);
});

test('every pond can be crossed with plain hops', () => {
  for (const s of seeds) {
    const c = new Course(s);
    for (let r = 1; r < STAGE * 12; r++) {
      if (c.row(r).type !== 'pond' || c.row(r - 1).type === 'pond') continue;
      let reach = new Set(c.row(r).pads.map(p => p.x));
      let k = r + 1;
      for (; c.row(k).type === 'pond'; k++) {
        const xs = new Set(c.row(k).pads.map(p => p.x));
        const next = new Set([...reach].filter(x => xs.has(x)));
        for (let grew = true; grew;) { grew = false; for (const x of xs) if (!next.has(x) && (next.has(x - 1) || next.has(x + 1))) { next.add(x); grew = true; } }
        assert.ok(next.size, `pond broken at ${k}`);
        reach = next;
      }
      assert.ok([...reach].some(x => !blocked(c.row(k), x)));
    }
  }
});

test('traffic queries agree with brute force', () => {
  const c = new Course(5);
  let checked = 0;
  for (let r = 0; r < 400 && checked < 60; r++) {
    const l = c.row(r);
    if (l.type !== 'road') continue;
    checked++;
    for (const t of [0, 3.3, 1234.5]) {
      const x = (r % 7) - 3;
      const eta = timeToHit(l, x, t, 3);
      let brute = Infinity;
      for (let s = 0; s <= 3; s += 0.005) if (vehicleAt(l, x, t + s)) { brute = s; break; }
      if (brute < 2.9) assert.ok(Math.abs(eta - brute) < 0.07, `${eta} vs ${brute}`);
      const since = timeSinceHit(l, x, t + 5, 0.5);
      if (since && !vehicleAt(l, x, t + 5)) assert.ok(vehicleAt(l, x, t + 5 - since.s - 0.01) || vehicleAt(l, x, t + 5 - since.s, 0.3));
      for (const it of l.items) assert.ok(Math.abs(itemX(l, it, t)) <= LOOP / 2);
    }
  }
  assert.ok(checked > 20);
});

test('stop-and-go lanes move continuously and do stop', () => {
  const lane = { speed: 3, pulse: { period: 5, go: 2.75, ramp: 0.45, phase: 1 } };
  let prev = laneTravel(lane, 0), halted = 0;
  for (let t = 0.01; t < 20; t += 0.01) {
    const d = laneTravel(lane, t);
    assert.ok(d >= prev - 1e-9 && d - prev <= 0.0301);
    if (laneFlow(lane, t) === 0) halted++;
    prev = d;
  }
  assert.ok(halted > 500);
});

test('trains always warn before they arrive and leave a long clear window', () => {
  const c = new Course(3);
  let rails = 0;
  for (let r = 0; r < STAGE * 16; r++) {
    const l = c.row(r);
    if (l.type !== 'rail') continue;
    rails++;
    let clear = 0, warned = 0;
    const t0 = 100 - trainPhase(l, 100) + l.period;
    for (let s = 0; s < l.period; s += 0.01) {
      const hit = [-HALF, 0, HALF].some(x => vehicleAt(l, x, t0 + s));
      if (hit) { assert.ok(s >= T.trainWarnSec); assert.equal(trainSignal(l, t0 + s), 2); }
      else clear += 0.01;
      const sig = trainSignal(l, t0 + s);
      if (sig > 0 && sig <= 1) { warned += 0.01; assert.equal(trainX(l, t0 + s), null); }
    }
    assert.ok(warned > 1.5 && clear > 2.5, `clear ${clear}`);
  }
  assert.ok(rails > 5);
  assert.ok(isWater({ type: 'pond' }) && isHazard({ type: 'rail' }));
});
