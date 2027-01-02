// Every line has a voice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { STORY } from '../../games/electric-sheep-fps/core/story.js';
import { linesOf } from '../../games/electric-sheep-fps/core/game.js';
import { parseVoicePack, streamVoicePack, mouthTrack, mouthAt } from '../../games/electric-sheep-fps/core/voice.js';

const dir = new URL('../../games/electric-sheep-fps/assets/voice/', import.meta.url);
const bytes = n => new Uint8Array(readFileSync(new URL(`${String(n).padStart(2, '0')}.bin`, dir)));

test('every spoken line in every chapter has its own clip', () => {
  assert.equal(readdirSync(dir).filter(f => f.endsWith('.bin')).length, STORY.length);
  let total = 0;
  for (const c of STORY) {
    const p = parseVoicePack(bytes(c.n).buffer), keys = new Set();
    for (const s of linesOf(c)) {
      const clip = p.clips.get(s.id); assert.ok(clip, `chapter ${c.n}: no voice for "${s.text}"`);
      const words = s.text.split(/\s+/).length;
      assert.ok(clip.sec > 0.2 && clip.sec < 5 + words * 1.2, `${c.n}: ${clip.sec}s for "${s.text}"`);
      if (words > 6) assert.ok(clip.sec > words * 0.15, `${c.n}: only ${clip.sec}s for "${s.text}"`);
      const b = new Uint8Array(p.bytes(s.id)); assert.ok(b.length === clip.len && b[0] === 0xff && (b[1] & 0xe0) === 0xe0, `${c.n}: clip is not MP3`);
      if (!keys.has(s.id)) total += clip.sec; keys.add(s.id);
    }
    assert.equal(p.clips.size, keys.size, `chapter ${c.n} carries unused clips`);
  }
  assert.ok(total > 30 * 60, `${Math.round(total / 60)} minutes of speech`);
});

test('lines can be heard while the rest of their pack is still arriving', async () => {
  const b = bytes(1), s = streamVoicePack();
  assert.equal(s.push(b.subarray(0, 5)), null);
  const p = s.push(b.subarray(5, 20000)); assert.ok(p && !s.complete);
  const keys = [...p.clips.keys()], first = keys[0], last = keys.at(-1), end = k => p.clips.get(k).at + p.clips.get(k).len;
  const a = p.when(first), z = p.when(last); assert.equal(p.bytes(last), undefined);
  s.push(b.subarray(20000, Math.max(20000, end(first))));
  assert.deepEqual(new Uint8Array(await a), b.subarray(p.clips.get(first).at, end(first)));
  s.end(); assert.equal(await z, undefined);
  const w = streamVoicePack(); for (let i = 0; i < b.length; i += 7000) w.push(b.subarray(i, i + 7000));
  assert.ok(w.complete); assert.equal(w.end().bytes(last).byteLength, p.clips.get(last).len);
  assert.throws(() => streamVoicePack().push(new Uint8Array(16))); assert.throws(() => parseVoicePack(new ArrayBuffer(16)));
});

test('mouths open with the voice and close in silence', () => {
  const pcm = new Float32Array(32000); for (let i = 8000; i < 24000; i++) pcm[i] = Math.sin(i * 0.06) * 0.5;
  const m = mouthTrack(pcm, 32000);
  assert.equal(mouthAt(m, 0.1).open, 0); assert.ok(mouthAt(m, 0.5).open > 0.7); assert.equal(mouthAt(m, 5).open, 0);
});
