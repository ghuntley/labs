// Every line of the script has a recorded voice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SCRIPT } from '../../games/azad/js/script.js';
import { VOICES } from '../../games/azad/js/voices.js';
import { lines } from '../../games/azad/js/lines.js';
import { lengthOf } from '../../games/azad/js/voice.js';

const dir = new URL('../../games/azad/assets/voice/', import.meta.url);

test('every spoken line has its own clip in its chapter pack', () => {
  assert.deepEqual(readdirSync(dir).sort(), Object.keys(SCRIPT).map(c => `${c}.bin`).sort());
  let total = 0;
  for (const [ch, scenes] of Object.entries(SCRIPT)) {
    const pack = readFileSync(new URL(`${ch}.bin`, dir)), all = Object.keys(scenes).flatMap(k => lines(`${ch}.${k}`));
    assert.equal(Object.keys(VOICES[ch] || {}).length, all.length, `${ch} carries one clip per line`);
    let end = 0;
    for (const l of all) {
      const e = VOICES[ch][l.key]; assert.ok(e, `no voice for ${l.id}`);
      const [off, len, ms] = e, sec = ms / 1000, words = l.text.split(/\s+/).length;
      assert.equal(off, end); end = off + len; assert.ok(end <= pack.length);
      assert.ok(pack[off] === 0xff && (pack[off + 1] & 0xe0) === 0xe0, `${l.id} is not MP3`);
      assert.ok(sec > 0.3 && sec < 5 + words * 1.2, `${l.id}: ${sec}s for "${l.text}"`);
      if (words > 6) assert.ok(sec > words * 0.15, `${l.id}: only ${sec}s for "${l.text}"`);
      assert.equal(lengthOf(l), sec); total += sec;
    }
    assert.equal(end, pack.length);
  }
  assert.ok(total > 15 * 60, `${Math.round(total / 60)} minutes of speech`);
});

test('every speaker has a voice of their own', () => {
  const cast = JSON.parse(readFileSync(new URL('./voice/cast.json', import.meta.url), 'utf8'));
  const who = new Set(Object.values(SCRIPT).flatMap(c => Object.values(c).flat().map(l => l[0])));
  for (const w of who) assert.ok(cast[w]?.design, w);
  assert.equal(new Set([...who].map(w => cast[w].design)).size, who.size);
});
