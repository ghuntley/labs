import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Motion, lungeCurve, lungeLength } from '../../../games/blindsight/js/gfx/alien/motion.js';
import { BEAST } from '../../../games/blindsight/js/gfx/alien/tuning.js';
import { decode } from '../../../games/blindsight/js/pack.js';
import { rng } from '../../../games/blindsight/js/util.js';

const dir = new URL('../../../games/blindsight/assets/alien/', import.meta.url);
const load = f => { const b = gunzipSync(readFileSync(new URL(f, dir))); return decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const run = (m, s, sec, dt = 1 / 60) => { for (let i = 0; i < sec / dt; i++) m.update(dt, s); return m; };
const finite = m => [...m.bend, ...m.sway].every(Number.isFinite);

test('alien assets fit their 11 MB budget', () => {
  const n = readdirSync(dir).reduce((a, f) => a + statSync(new URL(f, dir)).size, 0);
  assert.ok(n < 11e6, `${(n / 1e6).toFixed(2)} MB`);
});

test('the scrambler is rigged, about 2.5 m across, with falling levels of detail', () => {
  const pk = load('scrambler.bin');
  assert.equal(pk.arms, 9); assert.equal(pk.parents.length, 1 + 9 * pk.perArm);
  let last = Infinity;
  for (const k of ['lod0', 'lod1', 'lod2']) {
    const d = pk.meshes[k], b = d.bounds, span = Math.max(b[3] - b[0], b[4] - b[1]);
    assert.ok(span > 2.2 && span < 2.9, `span ${span}`);
    assert.ok(d.groups[0].count < last); last = d.groups[0].count;
    const w = pk.v[`${d.key}.weights`], j = pk.v[`${d.key}.joints`];
    for (let i = 0; i < w.length; i += 4) { const s = w[i] + w[i + 1] + w[i + 2] + w[i + 3]; assert.ok(Math.abs(s - 255) < 4); assert.ok(j[i] < pk.parents.length); }
  }
});

test('a lunge winds up for at least a third of a second before it strikes', () => {
  assert.ok(BEAST.lungeWindS >= 0.33);
  const a = lungeCurve(BEAST.lungeWindS * 0.9); assert.ok(a.wind > 0.8 && a.strike === 0);
  assert.equal(lungeCurve(BEAST.lungeWindS + BEAST.lungeStrikeS + 0.01).strike, 1);
  assert.deepEqual(lungeCurve(lungeLength() + 0.01), { wind: 0, strike: 0 });
});

test('motion stays finite in every pose and at any frame rate', () => {
  for (const dt of [1 / 144, 1 / 30, 0.2]) {
    const m = new Motion(9, 10, rng(3));
    for (const s of [{ rage: 1 }, { speed: 5, wall: 1, dirX: 1, dirY: 0 }, { speed: 5 }, { pose: 'curl' }, { pose: 'seize' }, { pose: 'dead' }]) { m.act('punch'); run(m, s, 1, dt); m.act('stagger'); run(m, s, 0.5, dt); assert.ok(finite(m)); }
    m.update(0, {}); assert.ok(finite(m));
  }
});

test('the same seed moves the same way, and the dead come to rest', () => {
  const a = run(new Motion(9, 10, rng(5)), { rage: 0.5 }, 2), b = run(new Motion(9, 10, rng(5)), { rage: 0.5 }, 2);
  assert.deepEqual(a.bend, b.bend);
  run(a, { pose: 'dead' }, 6); const before = a.bend.slice(); run(a, { pose: 'dead' }, 0.5);
  assert.ok(Math.max(...a.bend.map((v, i) => Math.abs(v - before[i]))) < 0.01);
});
