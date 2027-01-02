import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { compile } from './compile.mjs';
import { script, segments, MOODS } from './voice/script.mjs';
import { chapterLines, parseVoice } from '../../games/eisenhorn/core/lines.js';

const here = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const DIR = new URL('../../games/eisenhorn/assets/voice/', import.meta.url);
const lines = script();
const segs = lines.flatMap(l => l.segs);
const keys = (src, re) => new Set([...src.matchAll(re)].map(m => m[1]));
const cast = Object.fromEntries([...here('voice/cast.py').matchAll(/^\s*'([^']+)': C\('([^']+)'/gm)].map(m => [m[1], m[2]]));

test('every direction has a delivery and every speaker a voice', () => {
  assert.deepEqual(keys(here('voice/direct.py'), /^\s*'([a-z]+)':\s*D\(/gm), new Set(Object.keys(MOODS)));
  const voices = JSON.parse(here('voice/voices.json')), cal = JSON.parse(here('voice/calibration.json'));
  for (const s of segs) {
    assert.ok(cast[s.who], `${s.who} is not cast`);
    assert.ok(voices[cast[s.who]], `${s.who} has no voice`);
    assert.ok(cal[s.who]?.f0 > 50, `${s.who} is not calibrated`);
    assert.match(s.t, /[A-Za-z]/);
  }
  const leads = ['Eisenhorn', 'Fischig', 'Aemos', 'Betancore', 'Medea', 'Bequin', 'Maxilla', 'Nayl', 'Ravenor', 'Cherubael', 'Pontius', 'Voke', 'Endor', 'Crezia'];
  assert.equal(new Set(leads.map(n => voices[cast[n]])).size, leads.length);
});

test('delivery is varied and rarely flat', () => {
  const n = {}; for (const s of segs) n[s.mood] = (n[s.mood] || 0) + 1;
  assert.ok(Object.keys(n).length >= 35);
  assert.ok(Math.max(...Object.values(n)) < segs.length * 0.15);
  assert.ok((n.flat || 0) < segs.length * 0.02);
});

test('quoted speech is split from narration', () => {
  assert.deepEqual(segments({ kind: 'narr', text: 'The door opens. "Who goes there?" says a guard. I wait.' }).map(s => [s.q, s.t]), [[false, 'The door opens.'], [true, 'Who goes there?'], [false, 'I wait.']]);
  assert.deepEqual(segments({ kind: 'lever', text: 'Show him the seal.' }), []);
  assert.equal(segments({ kind: 'narr', text: 'The so-called "gift" is cursed.' }).length, 1);
});

test('all narration and dialogue is spoken', () => {
  const have = new Set(lines.map(l => `${l.ch}/${l.key}`));
  for (const b of compile()) for (const c of b.chapters) for (const l of chapterLines(c))
    if (!['lever', 'option'].includes(l.kind)) assert.ok(have.has(`${c.id}/${l.key}`), `${c.id} ${l.key} is silent`);
});

test('each chapter pack holds a clip for every scripted line', () => {
  const index = JSON.parse(fs.readFileSync(new URL('index.json', DIR)));
  const by = Map.groupBy(lines, l => l.ch);
  assert.deepEqual(Object.keys(index).sort(), [...by.keys()].sort());
  let total = 0;
  for (const [ch, ls] of by) {
    const buf = fs.readFileSync(new URL(`${ch}.bin`, DIR));
    assert.equal(createHash('sha1').update(buf).digest('hex').slice(0, 8), index[ch], ch);
    const pack = parseVoice(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
    assert.deepEqual(Object.keys(pack.cues).sort(), ls.map(l => l.key).sort(), ch);
    for (const l of ls) {
      const [, len, sec, marks] = pack.cues[l.key], clip = new Uint8Array(pack.clip(l.key));
      assert.equal(clip.length, len);
      assert.ok(clip[0] === 0xff && (clip[1] & 0xe0) === 0xe0, `${ch} ${l.key} is not MP3`);
      const chars = l.segs.reduce((n, s) => n + s.t.length, 0);
      assert.ok(sec > chars / 40 && sec < chars / 4 + 3 + l.segs.length, `${ch} ${l.key}: ${sec}s for ${chars} characters`);
      if (l.segs.length > 1) assert.equal(marks.length, l.segs.length);
      total += sec;
    }
  }
  assert.ok(total > 3600);
});
