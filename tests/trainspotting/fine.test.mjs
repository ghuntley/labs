import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { unpack } from '../../games/trainspotting/js/gfx/assets.js';
import { decode, Batch } from '../../games/trainspotting/js/gfx/geo.js';

const A = new URL('../../games/trainspotting/assets/props/', import.meta.url);
const load = f => { const b = gunzipSync(readFileSync(new URL(f, A))); return unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

test('every close-up car stands in for a shared car of about the same size', async () => {
  const fine = await load('fine.bin'), plain = {};
  for (const f of readdirSync(A)) if (f !== 'fine.bin') Object.assign(plain, (await load(f)).cars);
  for (const [name, c] of Object.entries(fine.cars)) {
    const base = name.replace(/_open$/, ''), p = plain[base];
    assert.ok(p, `${name} has no plain car`);
    assert.ok(Math.abs(p.L - c.L) < 0.3 && Math.abs(p.W - c.W) < 0.15, name);
    assert.ok(fine.props[c.like || name] && fine.props[c.wheel], name);
    assert.equal(c.w.length, 4);
    if (c.tint) assert.ok(c.tint.every(t => Number.isFinite(t) && t > 0));
  }
  const g = decode(fine, fine.props.saloon);
  assert.ok(g.length <= 5, 'few draw calls');
  assert.ok(g.some(q => q.m === 'carglass'));
});

test('a batch reports where each added piece landed', () => {
  const tri = m => ({ m, pos: new Float32Array(9), nor: new Float32Array(9), uv: new Float32Array(6), col: new Float32Array(9), bake: new Float32Array(12), edge: new Float32Array(12), idx: new Uint16Array([0, 1, 2]) });
  const b = new Batch(), r = [];
  b.add([tri('a')], null); b.add([tri('a'), tri('b')], null, { ranges: r });
  assert.deepEqual(r, [['a', 3, 3], ['b', 0, 3]]);
  assert.deepEqual([...b.build()[0].g.index.array.slice(3)], [3, 4, 5]);
});
