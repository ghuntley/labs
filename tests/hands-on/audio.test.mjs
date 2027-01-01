import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSynth, scheduleBar, BPM, CHORDS, MELODY, SCALE, TRIM, mtof } from '../../games/hands-on/js/synth.js';

// A stand-in AudioContext that enforces the rules Web Audio throws on.
function fakeContext() {
  const stats = { sources: 0 };
  const param = () => ({
    value: 0,
    setValueAtTime(v, t) { assert.ok(Number.isFinite(v) && t >= 0, `bad param ${v}@${t}`); },
    linearRampToValueAtTime(v, t) { this.setValueAtTime(v, t); },
    exponentialRampToValueAtTime(v, t) { this.setValueAtTime(v, t); assert.ok(v > 0, `exponential ramp to ${v}`); },
    setTargetAtTime(v, t, k) { this.setValueAtTime(v, t); assert.ok(k > 0); },
  });
  const node = () => {
    const n = { connect: to => { assert.ok(to); return to; }, start(t = 0, off = 0) { assert.ok(t >= 0 && off >= 0); stats.sources++; }, stop(t) { assert.ok(t >= 0); } };
    for (const k of ['gain', 'frequency', 'Q', 'detune', 'pan', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = param();
    return n;
  };
  const ctx = { sampleRate: 8000, currentTime: 0, stats, destination: node(), createBuffer: (c, n) => { const d = Array.from({ length: c }, () => new Float32Array(n)); return { getChannelData: i => d[i] }; } };
  for (const k of ['Gain', 'DynamicsCompressor', 'Convolver', 'Oscillator', 'BiquadFilter', 'BufferSource', 'StereoPanner']) ctx['create' + k] = node;
  return ctx;
}

test('every cue schedules valid sound, at normal and slow speed', () => {
  const ctx = fakeContext(), S = createSynth(ctx, ctx.destination);
  for (const rate of [1, 0.6]) for (const cue of S.cues) for (const obj of cue === 'place' ? ['pad', 'mug', 'ball'] : ['pad', 'mug', 'ball', 'drawer']) {
    S.rate = rate; const before = ctx.stats.sources;
    S.play(cue, { obj, on: true, open: true, grade: 'perfect', streak: 40, n: 9, speed: 0.1 }, { at: 1, pan: 0.5 });
    assert.ok(ctx.stats.sources > before, cue);
  }
  for (const k of Object.keys(TRIM)) assert.ok(S.has(k), k);
  S.loops().set(1, 0.5, 1); S.duckFor(1);
});

test('every audible game event has a cue', () => {
  const ctx = fakeContext(), S = createSynth(ctx, ctx.destination);
  const src = f => readFileSync(new URL(`../../games/hands-on/js/${f}`, import.meta.url), 'utf8');
  const silent = new Set(['start', 'held', 'idle', 'verdict']);
  const emitted = [...src('actor.js').matchAll(/this\.emit\('(\w+)'/g), ...src('drone.js').matchAll(/events\.push\('(\w+)'/g), ...src('main.js').matchAll(/cue\('(\w+)'/g)].map(m => m[1]);
  assert.ok(emitted.length > 25);
  for (const e of [...emitted, 'drawerOpen', 'drawerClose', 'slowOn', 'slowOff']) if (!silent.has(e)) assert.ok(S.has(e), `no sound for ${e}`);
});

test('the score is in key and loops cleanly', () => {
  assert.equal(mtof(69), 440);
  assert.equal(CHORDS.length, MELODY.length);
  const fMajor = new Set([5, 7, 9, 10, 0, 2, 4]);
  for (const m of [...SCALE, ...MELODY.flat().map(n => n[1]), ...CHORDS.flatMap(c => [c.root, ...c.keys])]) assert.ok(fMajor.has(m % 12), `note ${m}`);
  for (const bar of MELODY) for (const [x] of bar) assert.ok(x >= 0 && x < 4);
  const ctx = fakeContext(), S = createSynth(ctx, ctx.destination);
  for (let n = 0; n < 32; n++) scheduleBar(S, n, (n * 240) / BPM, n % 2);
  assert.ok(ctx.stats.sources > 500);
});
