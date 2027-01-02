import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readPack } from '../runtime/core/pack.js';
import { MOODS } from '../runtime/core/rig.js';
import { mannequin } from '../runtime/core/figure.js';
import { install, EXPRESSIONS } from '../runtime/face/index.js';

test('every core mood has an expression', () => { for (const m of MOODS) assert.equal(EXPRESSIONS[m]?.mood, m); for (const e of Object.values(EXPRESSIONS)) assert.ok(MOODS.includes(e.mood)); });
test('performer speaks a track', async () => {
  const b = readFileSync(new URL('../assets/face/sample.bin', import.meta.url));
  const face = (await install(null)).add('s', await readPack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
  const f = mannequin(), p = face.performer(f);
  p.sync('hello', 0.3); for (let i = 0; i < 20; i++) f.update(1 / 60);
  assert.equal(f.intent.speaking, true); assert.equal(f.intent.mood, 'warm'); assert.ok(f.face.jawOpen > 0.1);
});
