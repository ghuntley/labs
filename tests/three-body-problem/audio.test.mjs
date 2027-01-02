// Every sound the story asks for exists and can be built.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENES, walk } from '../../games/three-body-problem/js/campaign.js';
import { Game } from '../../games/three-body-problem/js/sim.js';
import { Bot } from '../../games/three-body-problem/js/bot.js';
import { layoutOf } from '../../games/three-body-problem/js/world/sets.js';
import { Synth, cuesFor, envelope, Pack, Sound } from '../../games/three-body-problem/js/audio.js';

// A stand-in audio context that rejects what Web Audio would reject.
function context() {
  const c = { sampleRate: 8000, currentTime: 0, started: 0, destination: {} };
  const ok = (...a) => { for (const v of a) assert.ok(Number.isFinite(v), `bad audio value ${v}`); };
  const param = () => ({ value: 0, setValueAtTime: ok, linearRampToValueAtTime: ok, setTargetAtTime: ok, exponentialRampToValueAtTime(v, t) { ok(v, t); assert.ok(v > 0); } });
  const node = () => ({ connect: n => { assert.ok(n); return n; }, gain: param(), frequency: param(), Q: param(), start(t) { ok(t); c.started++; }, stop: ok });
  for (const k of ['Gain', 'Oscillator', 'BiquadFilter', 'BufferSource', 'Convolver']) c['create' + k] = node;
  c.createBuffer = (ch, n, rate) => { const d = Array.from({ length: ch }, () => new Float32Array(n)); return { sampleRate: rate, getChannelData: i => d[i] }; };
  return c;
}

test('every cue in the story has a sound', () => {
  const cues = new Map([['ui', 1], ['remember', 1], ['breach', 1], ['tick', 1], ['heart', 1], ['bird', 1], ['groan', 1], ['murmur', 1], ['rotor', 1], ['deny', 1], ['miss', 1], ['slack', 1], ['crash', 1], ['fail', 1], ['step', 1], ['stepSoft', 1], ['stepWood', 1], ['stepMetal', 1], ['aid', 1], ['wrong', 1], ['hurt', 1]]);
  for (const s of SCENES) {
    const g = new Game(s, layoutOf(s)), b = new Bot(g, { talkS: 0, gap: 0.1 }); g.noIntro = true;
    for (let i = 0; i < 12000 && !g.done; i++) { g.step(1 / 20, b.think(1 / 20)); for (const e of g.events) for (const [n, , r] of cuesFor(g, e)) cues.set(n, r); g.events.length = 0; }
  }
  assert.ok(cues.size > 45);
  const c = context(), syn = new Synth(c, c.destination);
  for (const [n, r] of cues) { const before = c.started; syn.play(n, 1, 1, r); assert.ok(c.started > before, `no sound named ${n}`); }
});

test('voice envelopes drive the jaw within range', () => {
  const c = context(), b = c.createBuffer(1, 8000, 8000), d = b.getChannelData(0);
  for (let i = 4000; i < 8000; i++) d[i] = Math.sin(i / 5) * 0.5;
  const e = envelope(b); assert.equal(e.length, 50); assert.equal(e[0], 0); assert.equal(e[40], 1);
});

test('early clips play while the rest of the pack arrives', async () => {
  const p = new Pack({ a: [0, 4, 1], b: [4, 4, 1] }); let late = null;
  p.when([4, 4]).then(v => { late = v; });
  p.push(new Uint8Array([1, 2, 3, 4, 5]));
  assert.ok(await p.when([0, 4])); assert.equal(late, null); assert.deepEqual([...new Uint8Array(p.bytes([0, 4]))], [1, 2, 3, 4]);
  p.push(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]), 0); // a retry starts over
  await null; assert.equal(late, true);
  const q = new Pack({ a: [0, 4, 1] }), w = q.when([0, 4]); q.fail(); assert.equal(await w, false);
});

test('a line whose voice cannot load falls back to text', async () => {
  const s = SCENES[0]; let id; walk(s.beats, b => { if (b.w) id ??= b.id; });
  const real = globalThis.fetch; globalThis.fetch = async () => new Response('', { status: 404 });
  try {
    const snd = Object.assign(Object.create(Sound.prototype), { prefs: { voice: 1 }, c: {}, packs: new Map(), clips: new Map(), chapter: null, line: null, duck: false });
    const ready = snd.enter(s.ch.id, id), d = snd.durOf(id); assert.ok(d > 0);
    const line = { b: { id }, t: 0, dur: d, voiced: true }, said = snd.say(line); assert.ok(line.held);
    await said; assert.equal(await ready, false);
    assert.ok(!line.voiced && !line.held); assert.equal(snd.durOf(id), 0);
  } finally { globalThis.fetch = real; }
});
