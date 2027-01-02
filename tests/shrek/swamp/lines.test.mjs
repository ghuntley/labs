// Consistency of the story dialogue across chapters.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SOURCES, linesOf, check } from '../tools/lines.mjs';

const all = {};
for (const s of SOURCES) if (s.realm !== 'play') all[s.id] = await linesOf(s);
const texts = (ch, group) => Object.entries(all[ch]).filter(([id]) => id.startsWith(group + '.')).map(([, l]) => l.text);
const quoted = t => t.match(/"([^"]+)"/)?.[1];

test('every line is valid, directed and free of stress markers', () => {
  for (const [ch, L] of Object.entries(all)) {
    assert.deepEqual(check(L), [], ch);
    for (const [id, l] of Object.entries(L)) {
      assert.ok(!/[*_]/.test(l.text), `${ch}.${id} shows a marker`);
      assert.ok(l.dir.length >= 40, `${ch}.${id} needs fuller direction`);
      for (const w of (l.stress || '').split(', ').filter(Boolean)) assert.ok(l.text.includes(w), `${ch}.${id}: stress "${w}"`);
    }
  }
});

test('Shrek quotes exactly what he overheard', () => {
  const heard = texts('secret', 'overhear')[0];
  assert.ok(texts('sunrise', 'bitter').some(t => quoted(t) === heard));
});

test('the spell keeps one wording', () => {
  const spell = texts('secret', 'spell').map(quoted).find(Boolean);
  const [first, second] = spell.replace(/\.$/, '').split(', ');
  assert.ok(texts('trueform', 'true').some(t => t.includes(first)));
  assert.ok(texts('trueform', 'spell').some(t => t.toLowerCase().includes(second)));
});
