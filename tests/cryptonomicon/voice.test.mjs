import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { compileScript, builtScript, split, castNames } from './compile.mjs';
import { CHAPTERS, POV } from '../../games/cryptonomicon/core/story.js';
import { VOICES, SCRIPT, BARKS } from '../../games/cryptonomicon/core/script.js';
import { PACKS, VOICE_SECONDS } from '../../games/cryptonomicon/core/voicepacks.js';
import { packCues, barkFor, heroVoice, linesOf } from '../../games/cryptonomicon/core/voice.js';
import { T } from '../../games/cryptonomicon/core/tuning.js';
import { Voice, parseVoicePack, opusFrames, decodeOpus } from '../../games/cryptonomicon/js/voice.js';

const read = f => readFileSync(new URL(f, import.meta.url));
const moods = new Set([...String(read('./voice/moods.py')).matchAll(/^m\('(\w+)'/gm)].map(m => m[1]));
const keys = ['barks', ...CHAPTERS.map(c => String(c.id))];

test('the compiled script matches its source', () => {
  assert.equal(builtScript(), compileScript());
  assert.deepEqual(split('Mr. Shales waits. Dr. G. E. B. Kivistik frowns. Then rain.', 3), ['Mr. Shales waits.', 'Dr. G. E. B. Kivistik frowns.', 'Then rain.']);
});

test('every passage is directed and every character has a voice', () => {
  const cast = castNames(), heard = new Set();
  for (const c of CHAPTERS) for (const s of c.steps) if (s.t === 'b') {
    const L = linesOf(s); assert.ok(L?.length, `page ${s.page}`);
    assert.ok(L.some(l => !l[0]), `page ${s.page} has narration`);
    for (const [who, mood, text] of L) { assert.ok(moods.has(mood), mood); assert.ok(text.length > 3); if (who) { assert.ok(VOICES[who], who); heard.add(VOICES[who]); } }
  }
  for (const c of CHAPTERS) for (const sc of c.scenes) for (const n of sc.cast) assert.ok(heard.has(n === 'Mary Smith' ? 'Mary cCmndhd' : n), `${n} never speaks`);
  for (const p of Object.values(POV)) if (p.name !== 'Radio platoon') assert.ok(heard.has(p.name), p.name);
  for (const k of Object.keys(cast)) assert.ok(VOICES[k], `${k} is cast but silent`);
  assert.ok(Object.keys(SCRIPT).length === 718);
});

test('every voice is designed differently', () => {
  const rows = String(read('./voice/cast.txt')).split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => l.split('|').slice(2, 4).join('|'));
  assert.equal(new Set(rows).size, rows.length);
});

test('every line has recorded audio in its chapter pack', () => {
  assert.deepEqual(readdirSync(new URL('../../games/cryptonomicon/assets/voice/', import.meta.url)).sort(), keys.map(k => k + '.bin').sort());
  let total = 0;
  for (const k of keys) {
    const b = read(`../../games/cryptonomicon/assets/voice/${k}.bin`);
    assert.equal(createHash('sha1').update(b).digest('hex').slice(0, 8), PACKS[k], k);
    const p = parseVoicePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), cues = packCues(k === 'barks' ? k : +k);
    assert.equal(Object.keys(p.index).length, cues.length, `pack ${k}`);
    for (const c of cues) {
      const e = p.index[c.id]; assert.ok(e, `${k}:${c.id}`); assert.ok(moods.has(c.mood), c.mood);
      const [off, len, dur] = e;
      assert.ok(p.off + off + len <= b.length); assert.ok(Math.abs(opusFrames(b.subarray(p.off + off, p.off + off + len)).length * 0.04 - dur) < 0.1, 'opus frames cover the clip');
      assert.ok(dur > 0.4 && dur < 40 && c.text.length / dur < 32 && c.text.length / dur > 3, `${k}:${c.id} ${dur}s for "${c.text}"`);
      total += dur;
    }
  }
  assert.ok(Math.abs(total - VOICE_SECONDS) < 2);
});

test('the bundled decoder turns a clip into audible speech', async () => {
  const b = read('../../games/cryptonomicon/assets/voice/0.bin'), p = parseVoicePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  for (const [off, len, dur] of Object.values(p.index).slice(0, 2)) {
    const s = await decodeOpus(new Uint8Array(p.buf, p.off + off, len), dur);
    assert.ok(Math.abs(s.length / 24000 - dur) < 0.05);
    let e = 0; for (const x of s) e += x * x; assert.ok(Math.sqrt(e / s.length) > 0.02);
  }
  assert.throws(() => opusFrames(new Uint8Array([9, 0, 1])));
});

test('barks fit the speaker and fall back sparingly', () => {
  for (const [who, , mood] of BARKS) { assert.ok(VOICES[who]); assert.ok(moods.has(mood)); }
  for (const pov of Object.keys(POV)) { assert.ok(barkFor(heroVoice(pov), 'win')); assert.ok(barkFor(heroVoice(pov), 'lose')); }
  assert.equal(barkFor('shaftoe', 'wave').who, 'shaftoe');
  assert.equal(barkFor('', 'hurt'), null);
  assert.ok(barkFor('', 'dig.rivals'));
});

// a stand-in audio context: each clip lasts one second
function rig() {
  const ctx = { currentTime: 0, decodeAudioData: async () => ({ duration: 1 }),
    createGain: () => ({ gain: { setValueAtTime() {}, setTargetAtTime() {} }, connect() {} }),
    createBufferSource: () => ({ connect: g => g, start() {}, stop() {} }) };
  const sound = { ctx, voice: {}, under(on) { this.duck = on; } }, prefs = { voice: 1, muted: false };
  const v = new Voice(sound, prefs), b = read('../../games/cryptonomicon/assets/voice/0.bin');
  v.decode = async () => ({ duration: 1 });
  for (const k of ['0', 'barks']) { const src = read(`../../games/cryptonomicon/assets/voice/${k}.bin`); v.packs.set(k, Promise.resolve(parseVoicePack(src.buffer.slice(src.byteOffset, src.byteOffset + src.length)))); }
  assert.ok(b.length);
  const run = async sec => { for (let t = 0; t < sec; t += 0.05) { ctx.currentTime += 0.05; v.update(0.05); await new Promise(r => setImmediate(r)); } };
  return { v, ctx, sound, prefs, run };
}
const cues = packCues(0).filter(c => c.id.startsWith('0.'));

test('lines play in order with pauses, hold, and finish once', async () => {
  const { v, sound, run } = rig(); const seen = []; let done = 0;
  v.onLine = c => seen.push(c.id);
  assert.ok(v.play(0, cues, { kind: 'talk', then: () => done++ }));
  await run(0.5); assert.deepEqual(seen, ['0.0']); assert.ok(sound.duck);
  v.hold(true); await run(3); assert.equal(seen.length, 1); assert.ok(Math.abs(v.progress - 0.45) < 0.11);
  v.hold(false); await run(0.6); assert.equal(seen.length, 1, 'waits between speakers');
  await run(T.voiceTurnS + 0.1); assert.equal(seen.length, 2);
  await run(5); assert.deepEqual(seen, cues.map(c => c.id)); assert.equal(done, 1); assert.ok(!v.busy && !sound.duck);
});

test('stopping, muting and missing audio never strand the story', async () => {
  const { v, prefs, run } = rig(); let done = 0, failed = 0;
  v.play(0, cues, { kind: 'talk', then: () => done++ }); await run(0.3); v.stop(); await run(4); assert.equal(done, 0);
  assert.equal(v.bark(barkFor('shaftoe', 'win')), true); await run(2);
  assert.equal(v.bark(barkFor('shaftoe', 'win')), false, 'barks keep their distance');
  assert.equal(v.bark(barkFor('shaftoe', 'win'), true), true); v.stop();
  v.play(0, [{ id: 'nope' }], { fail: () => failed++ }); await run(0.2); assert.equal(failed, 1); assert.ok(!v.busy);
  v.play(0, cues); await run(0.2); prefs.voice = 0; await run(0.1); assert.ok(!v.busy);
  assert.equal(v.play(0, cues), false);
});
