import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { unpack } from '../../../games/trainspotting/js/gfx/assets.js';

const A = new URL('../../../games/trainspotting/assets/', import.meta.url);
const has = f => existsSync(new URL(f, A));
const load = f => { const b = gunzipSync(readFileSync(new URL(f, A))); return unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

test('leading faces can speak, feel and glance', async () => {
  for (const id of ['renton', 'spud', 'sickboy', 'begbie', 'tommy']) {
    const d = await load(`cast/${id}.bin`), h = d.parts.find(p => p.kind === 'head');
    for (const m of ['blink', 'talk', 'oo', 'ee', 'smile', 'sad', 'angry', 'fear', 'brow', 'lookL', 'lookD']) assert.ok(h.morphs.includes(m), `${id} lacks ${m}`);
    assert.ok(d.v[h.k + '.o'].some(v => v > 0), `${id}: the mouth is unshaded`);
  }
});

test('every model in the roster is built', async () => {
  const { MODELS } = await import('../../../games/trainspotting/js/core/roster.js');
  const { BUILT } = await import('../../../games/trainspotting/js/cast/roster.js');
  for (const id of MODELS) { assert.ok(BUILT.has(id) && has(`cast/${id}.bin`), `${id} is not built`); const d = await load(`cast/${id}.bin`); for (const k of [d.head, d.body]) if (k) assert.ok(has(`cast/${k}.bin`), `${id} borrows ${k}`); }
});
