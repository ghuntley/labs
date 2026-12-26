import test from 'node:test';
import assert from 'node:assert/strict';
import { Rhythm, eventSongSec, laneAt } from '../../games/thongs/js/rhythm.js';
import { travelRatio, callText, laneCall } from '../../games/thongs/js/highway.js';
import { SONGS, build } from '../../games/thongs/js/songs.js';
import { tuning } from '../../games/thongs/js/tuning.js';

const { timedStrikes, holdGrace, slideStrum, steadyTravel, timingCalls, stage } = tuning;
const epsilonSec = 0.0001;
const note = (b = 1, lane = 0, hold = 0) => ({ b, lane, hold });
function play(...chart) {
  const calls = [];
  const run = new Rhythm(chart, 1, (grade, lane, delta) => calls.push([lane, callText(grade, delta)]));
  return { run, calls };
}

for (const sign of [-1, 1]) {
  test(`${sign < 0 ? 'early' : 'late'} presses: both edges are inclusive, not a paint wider`, () => {
    for (const [window, inside, outside] of [
      [timedStrikes.perfectWindowSec, 'perfect', 'good'],
      [timedStrikes.goodWindowSec, 'good', 'miss'],
    ]) {
      for (const offset of [-epsilonSec, 0, epsilonSec]) {
        const { run } = play(note());
        const t = 1 + sign * (window + offset);
        run.press('KeyD', 0, t);
        run.release('KeyD', t);
        run.tick(2);
        assert.equal(run.counts[offset <= 0 ? inside : outside], 1);
        assert.equal(Object.values(run.counts).reduce((a, b) => a + b), 1);
      }
    }
  });
}

test('a queued event is judged at contact, bounded by dispatch slack, never before resume', () => {
  const deadline = 1 + timedStrikes.goodWindowSec;
  const cap = timedStrikes.maxDispatchSec;
  for (const delta of [-epsilonSec, epsilonSec]) {
    const { run } = play(note());
    const now = deadline + cap + delta;
    run.tick(now); // a paint may have preceded dispatch
    assert.equal(run.counts.miss, Number(delta > 0));
    run.press(1, 0, eventSongSec(now, 20, 20 - cap - epsilonSec, 10));
    assert.equal(run.counts.good, Number(delta < 0));
  }
  assert.equal(eventSongSec(1, 20, 19.99, 19.995), null);
  for (const stamp of [0, undefined, 1e9]) assert.equal(eventSongSec(1, 20, stamp, 19), 1);
  const { run } = play(note());
  run.press(1, 0, eventSongSec(1.12, 20, 19.999, 10));
  assert.equal(run.counts.miss, 1, 'slack is not a larger hit window');
});

test('overlapping Bondi notes choose the nearest, keep ties in chart order and never play backwards', () => {
  const song = SONGS.find(s => s.id === 'bondi');
  const { chart } = build(song);
  const spb = 60 / song.bpm;
  const i = chart.findIndex((n, i) => n.lane === chart[i+1]?.lane && (chart[i+1].b - n.b) * spb < 2 * timedStrikes.goodWindowSec);
  assert.ok(i >= 0);
  for (const offset of [-epsilonSec, 0, epsilonSec]) {
    const run = new Rhythm(chart.slice(i, i + 2), spb);
    const [a, b] = run.notes;
    const t = (a.t + b.t) / 2 + offset;
    run.press(1, a.lane, t);
    assert.deepEqual([a.state, b.state], offset > 0 ? [2, 1] : [1, 0]);
    if (offset > 0) {
      run.press(2, a.lane, t + epsilonSec);
      assert.deepEqual(run.counts, { perfect: 0, good: 1, miss: 1 });
    }
  }
});

test('tail grace gives one bonus, not unplayed seconds, and never applies to cancellation', () => {
  const edge = 2 - holdGrace.releaseGraceSec;
  for (const t of [edge - epsilonSec, edge, edge + epsilonSec, 2, 2.1]) {
    const { run, calls } = play(note(1, 0, 1));
    run.press(3, 0, 1);
    run.release(3, t);
    run.release(3, t + 0.001, true); // lostpointercapture after pointerup
    run.tick(3);
    const bonus = t >= edge ? 50 : 0;
    assert.equal(run.score, 100 + Math.round(Math.min(1, t - 1) * 120) + bonus);
    assert.deepEqual(calls, [[0, 'PERFECT'], [0, bonus ? 'HELD!' : 'DROPPED']]);
  }
  const { run, calls } = play(note(1, 0, 1));
  run.press(1, 0, 1);
  run.release(1, edge + epsilonSec, true);
  run.tick(3);
  assert.equal(calls.at(-1)[1], 'DROPPED');
});

test('a released tap never starts a sustain later, including a tap before the note starts', () => {
  const { run } = play(note(1, 0, 1));
  run.press('KeyD', 0, 0.96);
  run.release('KeyD', 0.99);
  run.tick(3);
  assert.equal(run.score, 100);
  assert.equal(run.holds.size, 0);
  assert.equal(run.padStrength(0, 3), 0);
});

test('the song clock pays partial intervals, not early lead-in, stalled frames or a later multiplier', () => {
  for (const hz of [30, 60, 144]) {
    for (const start of [0.96, 1, 1.04]) {
      const { run } = play(note(1, 0, 1), note(2, 1));
      run.combo = 8;
      run.press(1, 0, start);
      const dt = 1 / hz;
      for (let t = start; t < 1.8; t += dt) run.tick(t);
      run.press(2, 1, 1.98); // next head earns ×2 before the first hold ends
      run.tick(3);
      run.release(1, 3);
      assert.equal(run.score, 100 + Math.round(120 * (2 - Math.max(1, start))) + 50 + 200);
    }
  }
});

test('slides cross the margin once, ignore boundary jitter and cannot strum after release', () => {
  const { run, calls } = play(note(), note(1.3, 1), note(1.6));
  const margin = slideStrum.edgeMarginLanes;
  run.press(1, 0, 1);
  run.slide(1, 1 + margin - 0.001, 1.29);
  assert.deepEqual(run.held, [1, 0, 0, 0]);
  run.slide(1, 1 + margin + 0.001, 1.3);
  run.slide(1, 1 - margin + 0.001, 1.59);
  assert.deepEqual(run.held, [0, 1, 0, 0]);
  run.slide(1, 1 - margin - 0.001, 1.6);
  run.release(1, 1.61);
  run.slide(1, 3.5, 1.62);
  assert.deepEqual(calls, [[0, 'PERFECT'], [1, 'PERFECT'], [0, 'PERFECT']]);
  assert.deepEqual([laneAt(-1), laneAt(0.999), laneAt(1), laneAt(4)], [0, 0, 1, 3]);
});

test('a slide can finish a tail and hit the next lane without strumming intermediate lanes', () => {
  const { run, calls } = play(note(1, 0, 1), note(2, 3));
  run.press(1, 0, 1);
  run.slide(1, 3.5, 1.97);
  assert.deepEqual(calls, [[0, 'PERFECT'], [0, 'HELD!'], [3, 'PERFECT']]);
  assert.deepEqual(run.held, [0, 0, 0, 1]);
});

test('multiple fingers and keyboard aliases own their lanes independently, including during a hold', () => {
  const { run, calls } = play(note(1, 0, 1), note(1.5, 2));
  run.press('KeyD', 0, 1);
  run.press('KeyD', 0, 1.01);
  assert.equal(calls.length, 1, 'no key repeat');
  run.press(7, 0, 1.2);
  run.press('ArrowLeft', 0, 1.3);
  run.release('KeyD', 1.4);
  run.slide(7, 2.5, 1.5);
  run.release(7, 1.51, true);
  assert.deepEqual(run.held, [1, 0, 0, 0]);
  assert.equal(run.holds.size, 1);
  run.release('ArrowLeft', 2);
  assert.equal(run.holds.size, 0);
  assert.equal(run.score, 370);
});

test('pause clears captures and tail eligibility even inside grace; only fresh input works on resume', () => {
  const { run, calls } = play(note(1, 0, 1), note(2, 3));
  run.press(1, 0, 1);
  run.pause(true, 1.95);
  const score = run.score;
  assert.equal(score, 214);
  run.press('KeyK', 3, 2);
  run.tick(30);
  run.pause(false, 1.95);
  run.slide(1, 3.5, 2);
  run.release(1, 2);
  run.tick(2.04);
  assert.equal(run.score, score);
  assert.equal(run.padStrength(0, 2), 0);
  assert.deepEqual(calls, [[0, 'PERFECT']]);
  run.press('KeyK', 3, 2.04);
  assert.equal(run.combo, 2);
});

test('booed off, results delay and restart cannot leak taps, holds or scores', () => {
  const { run } = play(note(1, 0, 1), note(2, 1));
  run.press(1, 0, 1);
  run.crowd = 0;
  run.press(2, 1, 2);
  run.finish();
  run.pause(false, 2);
  run.press(3, 1, 2);
  run.slide(1, 1.5, 2);
  run.tick(3);
  assert.equal(run.score, 100);
  assert.equal(run.sources.size + run.holds.size, 0);
  const retry = play(note()).run;
  retry.release(1, 1);
  retry.slide(1, 0.5, 1);
  assert.equal(retry.score, 0);
  assert.deepEqual(retry.held, [0, 0, 0, 0]);
  retry.press(1, 0, 1);
  assert.equal(retry.score, 100);
});

test('travel stays monotone, hits the line on time and crosses it at constant speed on every chart', () => {
  assert.equal(travelRatio(0), 0);
  assert.equal(travelRatio(1), 1);
  for (const { approach } of SONGS) for (const hz of [30, 60, 144]) {
    const dt = 1 / hz;
    for (let t = -0.15; t < approach; t += dt) {
      const distance = travelRatio((t + dt) / approach) - travelRatio(t / approach);
      assert.ok(distance > 0);
      if (Math.abs(t) <= timedStrikes.goodWindowSec) {
        assert.ok(Math.abs(distance / dt - steadyTravel.hitSpeedRatio / approach) < 1e-10);
      }
    }
  }
});

test('lane calls distinguish direction, timing near misses and unrelated taps; pad fade uses song seconds', () => {
  const edge = timingCalls.hintWindowSec;
  for (const [delta, text] of [[-0.071, 'GOOD\n71 ms early'], [0.086, 'GOOD\n86 ms late'],
    [epsilonSec - edge, 'EARLY'], [edge - epsilonSec, 'LATE'], [edge + epsilonSec, 'OFF BEAT']]) {
    const { run, calls } = play(note());
    run.press(1, 0, 1 + delta);
    assert.equal(calls.at(-1)[1], text);
    run.release(1, 1 + delta);
    const end = 1 + delta + stage.padFadeSec;
    assert.ok(run.padStrength(0, end - epsilonSec) > 0);
    assert.equal(run.padStrength(0, end + epsilonSec), 0);
  }
});

test('repeat refusals always answer visually, but only sound after cooldown', () => {
  const first = laneCall('stray', undefined, 1, -Infinity);
  assert.equal(first.damp, true);
  assert.equal(first.untilSec, 1 + timingCalls.refusalSec);
  const edge = 1 + timingCalls.soundCooldownSec;
  for (const t of [edge - epsilonSec, edge, edge + epsilonSec]) {
    const next = laneCall('stray', -0.15, t, 1);
    assert.equal(next.text, 'EARLY');
    assert.equal(next.damp, t >= edge);
  }
  const hit = laneCall('perfect', 0, 2, 1);
  assert.equal(hit.damp, false);
  assert.equal(hit.untilSec, 2 + timingCalls.callSec);
});

test('each pattern switches off without changing the chart', () => {
  const patterns = [timedStrikes, holdGrace, slideStrum, steadyTravel, timingCalls];
  try {
    for (const p of patterns) p.enabled = false;
    assert.equal(eventSongSec(1, 10, 9.98, 9), 1);
    const { run } = play(note(1, 0, 1), note(2, 1));
    run.press(1, 0, 1);
    run.slide(1, 1.5, 1.96);
    run.release(1, 1.97);
    run.tick(3);
    assert.equal(run.score, 100 + Math.round(0.97 * 120));
    assert.equal(run.counts.miss, 1);
    assert.equal(travelRatio(-1), -steadyTravel.pastLineSpeedRatio);
    assert.equal(callText('good', 0.075), 'GOOD');
    assert.equal(callText('stray'), '');
  } finally {
    for (const p of patterns) p.enabled = true;
  }
});

for (const song of SONGS) test(`${song.title}: full set scores agree at 30/60/144 Hz and fit the live board`, () => {
  const { chart, beats } = build(song);
  const spb = 60 / song.bpm;
  const scores = [30, 60, 144].map(hz => {
    const run = new Rhythm(chart, spb);
    let t = 0;
    const until = end => { while (t < end) { run.tick(t); t += 1 / hz; } };
    for (const n of run.notes) {
      until(n.t);
      run.press(1, n.lane, n.t);
      until(n.end);
      run.release(1, n.end);
    }
    until(beats * spb);
    assert.deepEqual(run.counts, { perfect: chart.length, good: 0, miss: 0 });
    assert.ok(Number.isSafeInteger(run.score) && run.score > 0 && run.score <= 100_000);
    return run.score;
  });
  assert.equal(new Set(scores).size, 1);
});
