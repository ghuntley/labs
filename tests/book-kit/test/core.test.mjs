import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import zlib from 'node:zlib';
import { readPack } from '../runtime/core/pack.js';
import { BONES, PARENTS, TRACKED, SHAPES, VISEMES, makePose } from '../runtime/core/rig.js';
import { hemisphereSH, evalSH } from '../runtime/core/lighting.js';
import { normalizeTier, TIERS } from '../runtime/core/quality.js';
import { REVISION } from '../runtime/three.js';

test('three r188 or later', () => assert.ok(+REVISION >= 188));
test('pack round trip', async () => {
  let h = JSON.stringify({ meta: { a: 1 }, arrays: { p: ['f32', 0, 6, 3] } }); h += ' '.repeat((4 - h.length % 4) % 4);
  const head = Buffer.alloc(8); head.write('BKT1'); head.writeUInt32LE(h.length, 4);
  const z = zlib.deflateSync(Buffer.concat([head, Buffer.from(h), Buffer.from(new Float32Array([1, 2, 3, 4, 5, 6]).buffer)]));
  const p = await readPack(z); assert.equal(p.meta.a, 1); assert.equal(p.arrays.p[5], 6); assert.equal(p.stride.p, 3);
});
test('rig is a tree and matches python', () => {
  PARENTS.forEach((p, i) => assert.ok(p < i)); assert.equal(TRACKED, 26); assert.equal(makePose().q[3], 1);
  const py = fs.readFileSync(new URL('../py/kitrig.py', import.meta.url), 'utf8');
  for (const n of [...BONES, ...SHAPES, ...VISEMES]) assert.ok(py.includes(`'${n}'`), n);
});
test('hemisphere light', () => { const sh = hemisphereSH([2, 2, 2], [0, 0, 0]); assert.equal(evalSH(sh, 0, 1, 0)[0], 2); assert.equal(evalSH(sh, 0, -1, 0)[0], 0); });
test('tiers', () => { assert.equal(normalizeTier('Lowest'), 'min'); for (const t of TIERS) assert.equal(normalizeTier(t), t); });
