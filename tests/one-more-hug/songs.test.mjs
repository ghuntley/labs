import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Sound } from '../../games/one-more-hug/js/audio.js';
import { chart, songs, voices } from '../../games/one-more-hug/js/songs.js';
import { levels, T } from '../../games/one-more-hug/js/tuning.js';

const arrangements = songs.map((_, i) => levels.map((_, d) => chart(i, d)));
const rate = score => score.steps.reduce((n, step) => n + voices(score.song, step).length, 0) / score.durationSec;

test('five original hooks, four freely selectable arrangements and the familiar 20-star opening', () => {
  assert.deepEqual(levels.map(l => l.name), ['Easy', 'Medium', 'Hard', 'Expert']);
  assert.equal(songs.length, 5);
  assert.equal(new Set(songs.map(s => s.hook.join())).size, songs.length);
  assert.deepEqual(chart().cues.map(c => c.kind), [
    ...Array(11).fill('pat'), 'hug', 'release', ...Array(6).fill('tuck'), 'quiet',
  ]);
  for (const [i, row] of arrangements.entries()) for (const [d, score] of row.entries()) {
    const { steps, level, cues } = score;
    assert.ok(cues[0].at > 1.2 && cues[0].kind === 'pat');
    assert.ok(cues.at(-2).at < score.poses.hushSec && cues.at(-1).at === score.poses.stillSec);
    assert.ok(cues.some(c => c.at === score.poses.hugSec && c.kind === 'hug'));
    assert.ok(cues.some(c => c.at === score.poses.releaseSec && c.kind === 'release'));
    assert.ok(cues.every(c => steps.includes(c) && voices(score.song, c).some(v => !v.delay)));
    for (const prev of [row[d - 1], arrangements[i - 1]?.[d]].filter(Boolean)) {
      assert.ok(prev.bpm < score.bpm && prev.peakBpm < score.peakBpm);
      assert.ok(prev.cues.length < cues.length && rate(prev) < rate(score));
      assert.ok(prev.steps.at(-1).heat < steps.at(-1).heat);
    }
    if (d) {
      const easier = levels[d - 1];
      for (const key of ['perfectSec', 'greatSec', 'goodSec', 'bufferSec', 'leadSec']) assert.ok(level[key] < easier[key]);
      assert.ok(cues.some(c => c.tick % (d > 1 ? 2 : 4)));
    }
  }
});

test('tempo changes, modulation, layered builds, a quiet ending, and frantic gated stutters', () => {
  for (const score of arrangements.flat()) {
    const { steps, song } = score;
    const first = steps.find(s => s.section === 'pat');
    const climax = steps.findLast(s => s.section === 'tuck');
    assert.ok(climax.bpm > first.bpm && climax.heat > first.heat && climax.key !== first.key);
    const bar = s => steps.filter(x => x.section === s.section && x.index === s.index).flatMap(x => voices(song, x));
    assert.ok(bar(climax).length > bar(first).length);
    assert.ok(bar(steps.at(-1)).every(n => ['pad', 'bell'].includes(n.voice)));
    let t = 0;
    for (const step of steps) {
      assert.ok(Math.abs(t - step.at) < 1e-8);
      t += 60 / step.bpm / 4;
      for (const n of voices(song, step)) {
        assert.ok(n.gain > 0 && n.gain < .2 && n.length > 0 && n.delay >= 0 && n.delay < 1);
        assert.ok(n.midi > 20 && n.midi < 112);
      }
    }
    assert.ok(Math.abs(score.durationSec - t) < 1e-8);
  }
  const parts = c => c.steps.flatMap(s => voices(c.song, s));
  const finale = parts(chart(4, 3));
  assert.ok(!parts(chart()).some(n => n.voice === 'crush'));
  assert.ok(finale.some(n => n.voice === 'crush' && n.delay > 0));
  for (const layer of ['bass', 'kick', 'snare', 'hat', 'reed', 'chip', 'pluck', 'pad']) assert.ok(finale.some(n => n.voice === layer));
  assert.deepEqual(finale, parts(chart(4, 3)), 'retry the same musical phrases');
});

test('a delayed Safari resume or interruption switches clocks without resetting the chart', t => {
  let now = 0, resumes = 0, primes = 0;
  t.mock.method(performance, 'now', () => now * 1000);
  globalThis.window = { webkitAudioContext: class {
    state = 'suspended';
    sampleRate = 44100;
    currentTime = 0;
    resume() { resumes++; return Promise.resolve(); }
    createGain() { return { gain: {}, connect() {}, disconnect() {} }; }
    createBuffer() { return { getChannelData() { return new Float32Array(1); } }; }
    createBufferSource() { return { connect() {}, start() { primes++; } }; }
  } };
  const sound = new Sound();
  t.after(() => { sound.stop(); delete globalThis.window; });
  sound.unlock();
  assert.deepEqual([primes, resumes], [1, 1]);
  sound.start(chart(), 0, 1);
  now = 2 + T.startLeadSec;
  assert.equal(sound.time(), 2); // even a blocked context is playable
  sound.ctx.state = 'running';
  assert.equal(sound.time(), 2);
  now += 10;
  sound.ctx.currentTime = .5 + T.startLeadSec;
  assert.equal(sound.time(), 2.5);
  sound.ctx.state = 'interrupted';
  assert.equal(sound.time(), 2.5);
  sound.unlock();
  assert.deepEqual([primes, resumes], [1, 2]);
  sound.ctx.state = 'running';
  assert.equal(sound.time(), 2.5);
});

test('lookahead schedules from AudioContext time, including latency, mute, stall, pause and 70% restart', t => {
  const score = chart(4, 3), sound = new Sound(), calls = [];
  let stops = 0;
  const c = sound.ctx = { currentTime: 5, outputLatency: .035, state: 'running',
    createGain: () => ({ connect() {}, disconnect() { stops++; } }) };
  sound.note = (note, at, duration) => calls.push({ note, at, duration });
  t.after(() => sound.stop());
  sound.start(score, 0, 1);
  assert.ok(calls.length && calls.every(n => n.at >= c.currentTime && n.at <= c.currentTime + T.lookaheadSec));
  const first = calls[0].at;
  assert.equal(first, 5 + T.startLeadSec);
  c.currentTime = first + c.outputLatency + .6;
  assert.ok(Math.abs(sound.time() - .6) < 1e-8);
  calls.length = 0;
  sound.mute(true);
  c.currentTime += 1;
  sound.schedule();
  assert.equal(calls.length, 0);
  assert.ok(Math.abs(sound.time() - 1.6) < 1e-8);
  sound.mute(false);
  const cue = score.cues.findLast(cue => cue.kind === 'tuck');
  c.currentTime = first + cue.at - .08;
  sound.schedule();
  assert.ok(calls.every(n => n.at >= c.currentTime), 'do not play a backlog after a stalled timer');
  assert.ok(calls.some(n => n.note.voice === 'wood' && Math.abs(n.at - first - cue.at) < 1e-8));
  c.currentTime = first + cue.at + c.outputLatency;
  assert.ok(Math.abs(sound.time() - cue.at) < 1e-8);
  sound.stop();
  assert.equal(stops, 1);
  c.currentTime += 60;
  calls.length = 0;
  sound.start(score, cue.at - .05, T.slowRatio);
  const wood = calls.find(n => n.note.voice === 'wood');
  assert.ok(Math.abs(wood.at - c.currentTime - T.startLeadSec - .05 / T.slowRatio) < 1e-8);
  c.currentTime = wood.at + c.outputLatency;
  assert.ok(Math.abs(sound.time() - cue.at) < 1e-8);
});
