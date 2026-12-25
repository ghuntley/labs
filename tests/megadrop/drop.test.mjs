import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tiers, courses, track, rider, release, step, combo, points, target, struck, clamp,
  WALL, DECK, LAUNCH, BASE, PUMP } from '../../games/megadrop/physics.js';
import { encode, decode, interpolate } from '../../games/megadrop/net.js';
import { registry } from '../../services/realtime/registry.mjs';

const game = registry.get('megadrop');
const ramp = game.liveModes['ramp-v1'];
function run(tier = 0, drive = () => ({}), inspect = () => {}, offset = 0) {
  const r = rider(tier);
  r.time = (1.15 + offset) / (3.15 + tier * .36);
  release(r);
  for (let i = 0; i < 3600 && r.phase !== 'result'; i++) {
    step(r, drive(r), 1 / 120);
    inspect(r);
  }
  assert.equal(r.phase, 'result');
  return r;
}
const fast = r => ({ tuck: true, pump: r.s >= PUMP });

test('four smooth arc-length paths drop the advertised metres into one shared bowl', () => {
  assert.deepEqual(tiers.map(t => t.height), [55, 65, 70, 85]);
  for (const [i, c] of courses.entries()) {
    assert.equal(track(c.start, i).y - BASE, tiers[i].height);
    assert.ok(Math.abs(track(LAUNCH, i).y - DECK) < 1e-10);
    assert.deepEqual(track(-30, i), track(-30, 0));
    for (let s = c.start; s < LAUNCH; s += .043) {
      const p = track(s, i), q = track(s + .043, i);
      assert.ok(p.y >= BASE && q.d > p.d && Math.abs(q.a - p.a) < .017);
      assert.ok(Math.abs(Math.hypot(q.y - p.y, q.d - p.d) - .043) < .00001);
    }
  }
});

test('a centred push beats an edge push; tuck, a well-timed pump and tier height increase speed', () => {
  const slow = run(0, undefined, undefined, Math.PI / 2), straight = run(), tucked = run(0, () => ({ tuck: true }));
  const early = run(0, r => ({ tuck: true, pump: r.s >= PUMP - 14 })), perfect = run(0, fast);
  assert.ok(slow.peak < straight.peak && straight.peak > 100 && straight.peak < tucked.peak);
  assert.ok(tucked.peak < early.peak && early.peak < perfect.peak && early.air < perfect.air);
  assert.equal(perfect.pump, 1);
  assert.ok(perfect.bull && perfect.peak >= 130);
  const speeds = tiers.map((_, i) => run(i, fast).peak);
  assert.deepEqual([...speeds].sort((a, b) => a - b), speeds);
});

test('scraping a rail costs speed and cannot escape the ramp or stall the run', () => {
  for (const steer of [-1, 1]) {
    const rough = run(0, () => ({ steer, tuck: true }), r => {
      if (r.phase === 'plunge') assert.ok(Math.abs(r.x) <= 5.35);
    });
    assert.ok(rough.bumps && rough.peak < run().peak && !rough.bull);
    assert.ok(rough.missed && !rough.boxes && rough.d < WALL);
  }
});

test('completed rotations plus grab multiply, unfinished rotations lose the entire combo', () => {
  function stunt(spin, late) {
    let done = false;
    return run(0, r => {
      const start = !done && r.phase === 'air';
      if (start) done = true;
      return { ...fast(r), steer: start && spin ? 1 : 0, flip: start || (late && r.d > WALL - 4), trick: start };
    });
  }
  const clean = stunt(false, false), spin = stunt(true, false), late = stunt(false, true);
  assert.deepEqual(clean.moves, ['Grab', 'Backflip']);
  assert.deepEqual(spin.moves, ['Grab', '360 Spin']);
  assert.equal(combo(clean), 1800);
  assert.equal(combo(late), 0);
  assert.equal(clean.score - late.score, 1800);
  const before = structuredClone(clean);
  step(clean, { flip: true }, 1);
  assert.deepEqual(clean, before);
});

test('all target scores and bullseyes are reachable; the impulse volume is the scored box count', () => {
  for (let i = 0; i < tiers.length; i++) {
    let sent = false;
    const r = run(i, r => {
      const fire = !sent && r.phase === 'air';
      if (fire) sent = true;
      return { ...fast(r), steer: clamp((target(i).x - r.x) * .35, -.28, .28), trick: fire, flip: fire };
    });
    assert.ok(r.bull && r.boxes >= 45 && r.score >= tiers[i].goal, JSON.stringify(r));
    assert.equal(r.boxes, struck(r.x, r.y, r.v).length);
    assert.equal(points(r), r.score);
    const board = game.boards[`drop-${tiers[i].height}-v1`];
    assert.ok(board({ score: r.score, stats: {} }));
    assert.ok(!board({ score: r.score, stats: { bogus: 1 } }));
  }
});

test('every physical phase fits the 256 byte closed wire format across all four heights', () => {
  assert.equal(ramp.max, 8);
  for (let i = 0; i < tiers.length; i++) {
    let prev = encode(rider(i));
    assert.ok(ramp.validate(prev));
    run(i, fast, r => {
      const s = encode(r, { best: 100000, peak: 155 }), pose = decode(s);
      assert.ok(ramp.validate(s, prev));
      assert.ok(Buffer.byteLength(JSON.stringify(s)) <= 256);
      for (const k of ['x', 'y', 'd', 'v', 's', 'lean', 'a']) assert.ok(Math.abs(pose[k] - r[k]) < .0051);
      assert.equal(pose.phase, r.phase);
      prev = s;
    });
    assert.ok(!ramp.validate(encode(rider(i)), prev));
    assert.ok(ramp.validate(encode(rider(i, 2)), prev));
    for (const patch of [{ run: -1 }, { x: 1e7 }, { phase: 5 }, { rogue: true }, { score: 1.5 }, { tier: 4 }, { v: NaN }]) {
      assert.ok(!ramp.validate({ ...prev, ...patch }));
    }
  }
});

test('peer interpolation follows the curve and never interpolates through a reset', () => {
  const a = { ...rider(), phase: 'plunge', s: -6, x: 0 }, b = { ...a, s: -3, x: 2 };
  const mid = interpolate(a, b, .5);
  assert.equal(mid.x, 1); assert.equal(mid.y, track(-4.5).y);
  const next = rider(1, 2);
  assert.deepEqual(interpolate(b, next, .5), next);
});
