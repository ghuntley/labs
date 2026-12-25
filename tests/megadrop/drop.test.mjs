import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tiers, courses, track, rider, release, step, multiplier, wind, oil, smash,
  DECK, LAUNCH, BASE, PUMP } from '../../games/megadrop/physics.js';
import { HEAD, WALL, EDGE, CHANNEL, BELLY, RADIUS, SPACING, POCKET, pocketWidth, rack } from '../../games/megadrop/pins.js';
import { series, recordBall, leave, FULL } from '../../games/megadrop/bowling.js';
import { encode, decode, interpolate } from '../../games/megadrop/net.js';
import { registry } from '../../services/realtime/registry.mjs';

const game = registry.get('megadrop');
const ramp = game.liveModes['ramp-v1'];
const fast = r => ({ tuck: true, pump: r.s >= PUMP });
function run(tier = 0, drive = () => ({}), inspect = () => {}, offset = 0, r = rider(tier)) {
  r.time = (1.15 + offset) / (3.15 + tier * .36);
  release(r);
  for (let i = 0; i < 3600 && r.phase !== 'result'; i++) {
    step(r, drive(r), 1 / 120);
    inspect(r);
  }
  assert.equal(r.phase, 'result');
  return r;
}
function hit(x, v, vx = 0, game = series(), tier = 0) {
  const r = Object.assign(rider(tier, 1, x, game), { phase: 'lane', v, vx, y: DECK });
  smash(r);
  return r;
}
function resolve(r, dt = 1 / 120) {
  while (r.phase === 'impact') step(r, {}, dt);
  return r;
}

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

test('rack is an equilateral 1-2-3-4 with 7 and 10 on the outside, no contacts at rest', () => {
  const pins = rack();
  assert.deepEqual(pins.map(p => p.id), FULL);
  assert.deepEqual([...new Set(pins.map(p => p.d))].map(d => pins.filter(p => p.d === d).length), [1, 2, 3, 4]);
  assert.equal(pins[0].d, HEAD);
  assert.equal(pins[6].x, -1.5 * SPACING);
  assert.equal(pins[9].x, 1.5 * SPACING);
  for (const p of pins) {
    assert.equal(p.y, BELLY);
    const closest = Math.min(...pins.filter(q => q !== p).map(q => Math.hypot(q.x - p.x, q.d - p.d)));
    assert.ok(closest > 2 * RADIUS && Math.abs(closest - SPACING) < 1e-9);
  }
});

test('both hooked pockets strike via successive physical contacts, including in slow motion', () => {
  for (const tier of tiers.keys()) for (const side of [-1, 1]) for (const dt of [1 / 120, .38 / 120]) {
    const r = hit(side * POCKET, 40, -side * 3, series(), tier);
    assert.ok(r.pocket);
    const sounds = [], counts = new Set();
    let lifted = false, turned = false, reflected = false;
    while (r.phase === 'impact') {
      step(r, {}, dt, event => sounds.push(event));
      counts.add(r.down);
      for (const p of r.pins) {
        lifted ||= p.y > BELLY + .5;
        turned ||= Math.abs(p.spin) > .5 && p.tilt > .9;
        reflected ||= p.d >= WALL - RADIUS - .01 && p.vd < -1;
        assert.ok(p.d <= WALL - RADIUS && Math.abs(p.x) <= 6 - RADIUS && p.y >= RADIUS);
      }
    }
    assert.ok(lifted && turned && reflected && counts.size >= 4);
    assert.equal(r.pins[0].source, 0);
    assert.ok(r.pins.filter(p => p.source > 0).length >= 5, 'pin-to-pin chain, not a blast radius');
    assert.equal(sounds.filter(s => s === 'pin').length, 10);
    assert.equal(sounds.filter(s => s === 'strike').length, 1);
    assert.equal(r.result.mark, 'X');
    assert.equal(r.game.strikes, 1);
    assert.equal(r.game.frames.length, 2);
    assert.equal(rider(tier, 2, 0, r.game).pins.length, 10);
  }
});

test('real light and off-axis leaves; Ball 2 resets only the survivors and can convert the 7–10', () => {
  const first = resolve(hit(.8, 24));
  assert.equal(first.result.mark, '8');
  assert.deepEqual(first.game.standing, [7, 10]);
  assert.equal(leave(first.game.standing), '7–10 split');
  assert.equal(leave(resolve(hit(1.5, 36, -5)).game.standing), 'Baby split');
  assert.equal(leave(resolve(hit(.7, 24)).game.standing), '10 pin');
  assert.ok(resolve(hit(4.7, 29)).down <= 2);
  const second = hit(4.2, 44, 0, first.game);
  assert.equal(second.ball, 2);
  assert.deepEqual(second.pins.map(p => p.id), [7, 10]);
  resolve(second);
  assert.equal(second.result.mark, '/');
  assert.ok(second.result.split);
  assert.equal(second.result.multiplier, 2);
  assert.equal(second.game.spares, 1);
  assert.equal(second.game.score, 10);
});

test('tenpin bonuses wait for future balls; style never changes regulation points', () => {
  const g = series();
  assert.equal(recordBall(g, [], false, 2.5).mark, 'X');
  assert.equal(g.style, 2500);
  assert.deepEqual(g.totals, [null, null]);
  assert.equal(recordBall(g, [7, 9, 10]).mark, '7');
  assert.equal(recordBall(g, []).mark, '/');
  assert.deepEqual(g.totals, [20, null, null]);
  recordBall(g, [2, 6, 7, 10]);
  assert.deepEqual(g.totals, [20, 36, null]);
  recordBall(g, [10]);
  assert.deepEqual(g.totals, [20, 36, 45]);
  assert.ok(g.done);
  assert.equal(recordBall(g, []), undefined);
  assert.equal(g.score, 45);
});

test('final frame fill balls follow X X X, X 7 /, G / X and open-frame rules', () => {
  const play = (...rolls) => {
    const g = series();
    const marks = rolls.map(n => recordBall(g, g.standing.slice(n), n === 'G').mark);
    assert.ok(g.done);
    return [marks.join(''), g.score, g.strikes];
  };
  assert.deepEqual(play(10, 10, 10, 10, 10), ['XXXXX', 90, 5]);
  assert.deepEqual(play(10, 10, 10, 7, 3), ['XXX7/', 77, 3]);
  assert.deepEqual(play(0, 0, 3, 2, 'G', 10, 10), ['––32G/X', 25, 1]);
  assert.deepEqual(play(8, 1, 'G', 'G', 7, 1), ['81GG71', 17, 0]);
});

test('a centred push beats an edge push; tuck, pump, strips and height increase speed', () => {
  const slow = run(0, undefined, undefined, Math.PI / 2), straight = run(), tucked = run(0, () => ({ tuck: true }));
  const early = run(0, r => ({ tuck: true, pump: r.s >= PUMP - 14 })), perfect = run(0, fast);
  assert.ok(slow.peak < straight.peak && straight.peak > 100 && straight.peak < tucked.peak);
  assert.ok(tucked.peak < early.peak && early.peak < perfect.peak && early.air < perfect.air);
  assert.equal(perfect.pump, 1);
  assert.ok(perfect.boosts > 0 && perfect.peak >= 130);
  const speeds = tiers.map((_, i) => run(i, fast).peak);
  assert.deepEqual([...speeds].sort((a, b) => a - b), speeds);
  const a = rider(), b = rider(); release(a); release(b);
  b.strips = [];
  while (a.s < -41) for (const r of [a, b]) step(r, { tuck: true, steer: .08 }, 1 / 120);
  assert.ok(a.v > b.v && a.hook > b.hook);
});

test('carving loads signed spin under tuck; the late break persists after release; gusts and precision escalate', () => {
  for (const side of [-1, 1]) {
    const a = rider(), b = rider();
    release(a); release(b);
    for (let i = 0; i < 54; i++) {
      step(a, { steer: side, tuck: true }, 1 / 120);
      step(b, { steer: side }, 1 / 120);
    }
    assert.ok(a.hook * side > .38 && b.hook === 0);
    Object.assign(a, { phase: 'lane', d: 70, x: 0, vx: 0, lean: 0 });
    for (let i = 0; i < 40; i++) step(a, {}, 1 / 120);
    assert.ok(side * a.vx > .8);
  }
  const range = (i, f) => Math.max(...Array.from({ length: 300 }, (_, t) => Math.abs(wind(i, f, 1, t / 30))));
  assert.ok(range(3, 3) > range(3, 1) && range(3, 1) > range(0, 1));
  assert.ok(oil(3, 3)[0].width < oil(0, 1)[0].width && pocketWidth(3, 3) < pocketWidth(0, 1));
  assert.notEqual(wind(2, 2, 1, 1), wind(2, 2, 2, 1));
});

test('both channels lock the rider out of the rack, even after countersteering', () => {
  for (const steer of [-1, 1]) {
    const r = run(0, p => ({ steer: p.gutter ? -steer : steer, tuck: true }), p => {
      if (p.gutter) assert.ok(steer * p.x >= EDGE && Math.abs(p.x) <= CHANNEL);
    });
    assert.ok(r.gutter && r.d > HEAD + 7);
    assert.equal(r.down, 0);
    assert.equal(r.result.mark, 'G');
    assert.deepEqual(r.game.standing, FULL);
    assert.equal(r.game.score, 0);
  }
});

test('flips, spins and grabs add power on a clean landing; a late rotation kills momentum', () => {
  function stunt(spin, late) {
    let done = false;
    return run(0, r => {
      const start = !done && r.phase === 'air';
      if (start) done = true;
      return { ...fast(r), steer: start && spin ? 1 : 0, flip: start || (late && r.d > 76), trick: start };
    });
  }
  const clean = stunt(false, false), spin = stunt(true, false), late = stunt(false, true);
  assert.deepEqual(clean.moves, ['Grab', 'Backflip']);
  assert.deepEqual(spin.moves, ['Grab', '360 Spin']);
  assert.ok(multiplier(clean) >= 2 && multiplier(spin) >= 2);
  assert.ok(late.busted && multiplier(late) === 1 && late.down < clean.down && late.down <= 2);
  const before = structuredClone(clean);
  step(clean, { flip: true }, 1);
  assert.deepEqual(clean, before);
});

test('every ball and physical phase fits the closed ramp-v1 contract, including resets and late joins', () => {
  assert.equal(ramp.max, 8);
  for (const [tier, { height }] of tiers.entries()) {
    const g = series();
    let prev, n = 0;
    while (!g.done) {
      const r = rider(tier, ++n, 0, g);
      assert.ok(ramp.validate(encode(r), prev));
      run(tier, n === 2 ? () => ({ steer: 1 }) : fast, p => {
        const s = encode(p, { best: 90, peak: 180 }), pose = decode(s);
        assert.ok(ramp.validate(s, prev), JSON.stringify(s));
        assert.ok(Buffer.byteLength(JSON.stringify({ ...s, run: 99999999 })) <= 256);
        for (const k of ['x', 'y', 'd', 'v', 's', 'lean', 'a']) assert.ok(Math.abs(pose[k] - p[k]) < .0051);
        assert.equal(pose.phase, p.phase);
        assert.equal(pose.strikes, g.strikes);
        assert.equal(pose.frame, p.frame);
        prev = s;
      }, 0, r);
      assert.equal(prev.pins, g.pins);
      assert.ok(!ramp.validate(encode(rider(tier, n)), prev));
    }
    for (const patch of [{ run: -1 }, { x: 1e7 }, { phase: 5 }, { rogue: true }, { score: 1.5 }, { score: 91 },
      { strikes: 6 }, { pins: 51 }, { pins: -1 }, { frame: 4 }, { lane: 1 }, { tier: 4 }, { v: NaN }]) {
      assert.ok(!ramp.validate({ ...prev, ...patch }));
    }
    const board = game.boards[`bowl-${height}-v1`];
    assert.ok(board({ score: g.score, stats: {} }) && board({ score: 90, stats: {} }));
    assert.ok(!board({ score: 91, stats: {} }) && !board({ score: 1, stats: { bogus: 1 } }));
    const { frame, strikes, pins, lane, ...legacy } = encode(rider(tier));
    assert.ok(ramp.validate(legacy) && game.boards[`drop-${height}-v1`]({ score: 3500, stats: {} }));
  }
});

test('peer interpolation follows the curve and never interpolates through a reset', () => {
  const a = { ...rider(), phase: 'plunge', s: -6, x: 0 }, b = { ...a, s: -3, x: 2 };
  const mid = interpolate(a, b, .5);
  assert.equal(mid.x, 1); assert.equal(mid.y, track(-4.5).y);
  const next = rider(1, 2);
  assert.deepEqual(interpolate(b, next, .5), next);
});
