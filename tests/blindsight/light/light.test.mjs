// node --test tests/blindsight/light/light.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decode } from '../../../games/blindsight/js/pack.js';
import { Volume, keyAt, undelta, unindex, spread, lum } from '../../../games/blindsight/js/gfx/light/field.js';
import { PLACES } from '../../../games/blindsight/js/gfx/light/places.js';

const asset = f => new URL(`../../../games/blindsight/assets/${f}`, import.meta.url);
const load = f => { const b = gunzipSync(readFileSync(asset(f))); return decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

test('codecs round-trip', () => {
  assert.deepEqual([...undelta(Uint8Array.of(5, 3, 255, 10, 0, 1), 3, 2)], [5, 10, 8, 10, 7, 11]);
  assert.deepEqual([...unindex(Uint8Array.of(6, 3, 0, 0, 0, 0))], [3, 1]);
  const s = spread(Uint8Array.of(0, 90), 1, Int32Array.of(0, 0, 1), 0, 3, [0, 1, 2], 1);
  assert.ok(s[1] > 0 && s[2] < 90 && s[2] > s[1]);
});

test('key falloff matches the tracer', () => {
  const o = [0, 0, 0, 0], k = { t: 0, p: [0, 2, 0], r: 100, n: 0.01 };
  assert.ok(Math.abs(keyAt(k, 0, 0, 0, o) - 0.25) < 0.01); assert.equal(o[1], 1);
  assert.equal(keyAt({ ...k, t: 1, d: [0, 1, 0], k: [0.5, 0.8] }, 0, 0, 0, o), 0);
  assert.ok(keyAt({ ...k, f: 1, d: [0, -1, 0] }, 0, 4, 0, o) === 0);
  assert.ok(keyAt({ t: 3, p: [0, 2, 0], u: [1, 0, 0], r: 50, n: 0.01 }, 0, 0, 0, o) > 0.2);
});

test('every relit interior has a sound bake', () => {
  for (const id of new Set(Object.values(PLACES))) {
    const pk = load(`light/${id}.lit.bin`), V = new Volume(pk), a = new Float32Array(12), b = new Float32Array(12);
    assert.ok(existsSync(asset(pk.probes.map)), id);
    const { min, step, dims } = pk.volume, c = min.map((m, i) => m + step[i] * dims[i] / 2);
    V.at(c[0], 1.3, c[2], a, b);
    assert.ok([...a, ...b].every(Number.isFinite) && lum(a[0] + b[0], a[1] + b[1], a[2] + b[2]) > 0.01, id);
    assert.ok(pk.lamps.length > 0, id);
  }
});
