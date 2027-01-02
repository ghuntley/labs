// Every line has a voice in its chapter's pack.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { compileAll } from './tools/compile.mjs';
import { VOICE } from '../../games/spaceballs/js/lines/voice.js';

const dir = new URL('../../games/spaceballs/assets/voice/', import.meta.url);
const { lines } = compileAll();

test('every spoken line has a clip in its chapter pack', () => {
  const chs = [...new Set(lines.map(l => l.ch))].sort();
  assert.deepEqual(Object.keys(VOICE).sort(), chs);
  assert.deepEqual(readdirSync(dir).sort(), chs.map(c => `${c}.mp3`));
  const packs = Object.fromEntries(chs.map(c => [c, readFileSync(new URL(`${c}.mp3`, dir))]));
  let total = 0; const seen = new Set();
  for (const l of lines) {
    const c = VOICE[l.ch].clips[l.key]; assert.ok(c, `${l.ch} ${l.id}: no voice for "${l.text}"`);
    const [off, len, sec] = c, b = packs[l.ch], words = l.text.split(/\s+/).length;
    assert.ok(off + len <= b.length && b[off] === 0xff && (b[off + 1] & 0xe0) === 0xe0, `${l.ch} ${l.id}: not MP3`);
    assert.ok(sec > 0.2 && sec < 5 + words * 1.3, `${l.ch} ${l.id}: ${sec}s for "${l.text}"`);
    if (words > 6) assert.ok(sec > words * 0.16, `${l.ch} ${l.id}: only ${sec}s for "${l.text}"`);
    if (!seen.has(l.key)) { seen.add(l.key); total += sec; }
  }
  assert.ok(total > 30 * 60, `${Math.round(total / 60)} minutes of speech`);
});

test('every line is cast and directed', () => {
  const read = f => readFileSync(new URL(`./voice/${f}`, import.meta.url), 'utf8');
  const moods = new Set([...read('direct.py').matchAll(/^ '(\w+)':/gm)].map(m => m[1])), chosen = JSON.parse(read('chosen.json'));
  const takes = new Map(read('takes.jsonl').trim().split('\n').map(s => JSON.parse(s)).map(t => [t.key, t]));
  for (const l of lines) { assert.ok(chosen[l.voice], l.voice); assert.ok(moods.has(l.mood), l.mood); assert.equal(takes.get(l.key)?.voice, l.voice, `no take for "${l.text}"`); }
});
