import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { script, CAST, MOODS } from './voice/build.mjs';
import VOICES from '../../games/foundation/core/voices.js';
import { segments, captions, captionAt } from '../../games/foundation/core/cues.js';
import { T } from '../../games/foundation/core/tuning.js';
import { Voice, clips, packOf } from '../../games/foundation/js/voice.js';

test('quotations are split from narration', () => {
  assert.deepEqual(segments('Chen: "Why?"').map(s => [s.t, s.q, s.who]), [['Why?', true, 'Chen']]);
  assert.deepEqual(segments('"No!" The line mutters.').map(s => [s.t, s.q]), [['No!', true], ['The line mutters.', false]]);
  assert.equal(segments('He will be "forced" to act.').length, 1);
  assert.equal(segments('He said, "Go on."', true).length, 1);
  const src = 'Wait. "Who goes there?" Silence.';
  for (const s of segments(src)) assert.ok(src.slice(s.a, s.b).includes(s.t));
});

test('long captions are paged without losing a word', () => {
  assert.deepEqual(captions('The crisis is overcome.', 84), [{ t: 'The crisis is overcome.', end: 1 }]);
  for (const max of [60, 84, 130]) for (const l of script()) {
    const c = captions(l.t, max);
    assert.equal(c.map(x => x.t).join(' '), l.t.trim().replace(/\s+/g, ' '), l.id);
    assert.ok(c.every(x => x.t.length > 0 && x.t.length <= max), `${l.id}: ${c.map(x => x.t.length)}`);
    assert.equal(c.at(-1).end, 1);
    assert.equal(captionAt(c, 0), c[0].t); assert.equal(captionAt(c, 1), c.at(-1).t);
  }
});

test('every directed line has a recorded clip in its chapter pack', () => {
  const lines = script(), files = {};
  for (const [p, P] of Object.entries(VOICES.packs)) {
    files[p] = readFileSync(new URL(`../../games/foundation/assets/voice/${p}.mp3`, import.meta.url));
    assert.equal(createHash('sha1').update(files[p]).digest('hex').slice(0, 8), P.h, p);
  }
  for (const l of lines) {
    const c = clips(l.pack, l.key)[l.i];
    assert.ok(c, `${l.id} is not voiced`);
    assert.equal(c.who, l.who, l.id); assert.equal(c.name, CAST[l.who].name);
    assert.ok(c.dur > 0.2 && c.dur < 40 && c.off + c.len <= files[l.pack].length, l.id);
    assert.equal(files[l.pack][c.off], 0xff, `${l.id} starts on an MP3 frame`);
  }
  assert.equal(Object.values(VOICES.packs).reduce((a, P) => a + Object.values(P.c).reduce((b, x) => b + x.length, 0), 0), lines.length);
  assert.equal(packOf(7), 'c07');
});

test('delivery is directed across a wide range', () => {
  const lines = script(), used = new Set(lines.map(l => l.mood));
  assert.ok(used.size >= 25);
  for (const m of used) assert.ok(MOODS[m]);
  assert.ok(lines.filter(l => l.mood === 'flat').length < lines.length * 0.02);
});

test('hand-written direction names real lines and keeps their words', () => {
  const lines = new Map(script().map(l => [l.id, l]));
  const words = s => s.replace(/\[[^\]]*\]|<[^>]*>/g, '').toLowerCase().replace(/[^a-z]/g, '');
  const rows = readFileSync(new URL('./voice/notes.txt', import.meta.url), 'utf8').split('\n').filter(r => r.includes('|') && !r.startsWith('#'));
  assert.ok(rows.length > 100);
  for (const r of rows) {
    const [id, note] = r.split('|').map(s => s.trim()), l = lines.get(id);
    assert.ok(l, `${id} is not a line`);
    if (note.startsWith('=') && !/\d|[A-Z]{2}|'t|Dr\.|per cent|Q-beam|Glyptal/.test(l.t)) assert.equal(words(note), words(l.t), id);
  }
});

// A stand-in audio graph whose clips end when told to.
function rig() {
  const srcs = [], ducks = [];
  const ctx = {
    currentTime: 0, state: 'running',
    createBufferSource() { const s = { connect() {}, start(_, at) { s.at = at; srcs.push(s); }, stop() { s.stopped = true; } }; return s; },
    createGain() { return { gain: { value: 1, setTargetAtTime() {} } }; },
    decodeAudioData(a, ok) { ok({ duration: 2 }); },
  };
  const sound = { ctx, muted: false, vol: { voice: 1 }, speak() {}, duckFor(on) { ducks.push(on); } };
  const v = new Voice(sound); v.load = async () => new ArrayBuffer(1 << 16);
  return { v, srcs, ducks, sound, ctx };
}
const tick = async (v, dt = 0.01) => { v.update(dt); await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r)); };
const line = (who, k) => ({ pack: 'c00', key: k, i: 0, off: 0, len: 10, dur: 2, who, name: who, k });

test('lines play in order with a longer pause between speakers', async () => {
  const { v, srcs, ducks } = rig(); const heard = []; let fin;
  v.on.start = c => heard.push(c.k);
  assert.ok(v.play([line('N', 'a'), line('N', 'b'), line('X', 'c')], { delay: 0.5, done: h => fin = h }));
  await tick(v, 0.4); assert.equal(srcs.length, 0);
  await tick(v, 0.2); assert.deepEqual(heard, ['a']);
  srcs[0].onended();
  await tick(v, T.voiceGapSec - 0.02); assert.equal(srcs.length, 1);
  await tick(v, 0.04); assert.equal(srcs.length, 2);
  srcs[1].onended();
  await tick(v, T.voiceTurnSec - 0.02); assert.equal(srcs.length, 2);
  await tick(v, 0.04); assert.equal(srcs.length, 3);
  srcs[2].onended(); await tick(v);
  assert.equal(fin, true); assert.equal(v.busy, false); assert.equal(ducks.at(-1), false);
});

test('pausing holds a line and resumes where it stopped', async () => {
  const { v, srcs, ctx } = rig();
  v.play([line('N', 'a')]); await tick(v);
  ctx.currentTime = 0.75; v.hold(true); assert.ok(srcs[0].stopped);
  await tick(v, 5); assert.equal(srcs.length, 1);
  v.hold(false); await tick(v); assert.equal(srcs[1].at, 0.75);
});

test('a new page cuts the old one off, and silence never blocks', async () => {
  const { v, srcs, sound } = rig(); let fin = 0;
  v.play([line('N', 'a')], { done: () => fin++ }); v.update(0.1);
  v.play([line('N', 'b')]); await tick(v);
  assert.equal(srcs.length, 1); assert.equal(v.cur.clip.k, 'b'); assert.equal(fin, 0);
  sound.vol.voice = 0; await tick(v); assert.equal(v.busy, false);
  assert.equal(v.play([line('N', 'c')]), false);
  sound.vol.voice = 1; v.load = () => new Promise(() => {});
  let heard; v.play([line('N', 'd')], { done: h => heard = h });
  await tick(v); await tick(v, T.voiceLoadSec + 1);
  assert.equal(heard, false); assert.equal(v.busy, false);
});
