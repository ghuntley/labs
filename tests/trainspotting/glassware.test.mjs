import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { unpack } from '../../games/trainspotting/js/gfx/assets.js';
import { decode } from '../../games/trainspotting/js/gfx/geo.js';
import { findVessels, liftVessels, buildVessels, drinkOf } from '../../games/trainspotting/js/gfx/vessels.js';

const A = new URL('../../games/trainspotting/assets/', import.meta.url);
const load = f => { const b = gunzipSync(readFileSync(new URL(f, A))); return unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const world = await load('props/world.bin'), prop = n => decode(world, world.props[n]);

test('pints, bottles and trays are recognised', () => {
  const [p] = findVessels(prop('pint'));
  assert.equal(p.kind, 'glass'); assert.ok(p.beer && p.fill > 0.1 && p.foam > 0.01);
  const [h] = findVessels(prop('halfpint')); assert.ok(h.fill < 0.08 && h.h > 0.14);
  assert.ok(drinkOf(findVessels(prop('stout'))[0]).t[0] < 0.1);
  assert.equal(findVessels(prop('bottle'))[0].kind, 'bottle');
  assert.equal(findVessels(prop('pinttray')).length, 5);
  assert.equal(findVessels(prop('ball_red')).length, 0);
  assert.equal(findVessels(prop('toilet')).length, 0);
});

test('a pub gives up its glasses and keeps the rest', async () => {
  const g = decode(await load('sets/volley.bin')), { groups, vessels } = liftVessels(g);
  assert.ok(vessels.filter(v => v.kind === 'glass').length > 20);
  const n = l => l.reduce((s, a) => s + a.idx.length, 0);
  assert.ok(n(groups) < n(g) && n(groups) > n(g) * 0.6);
});

test('shells are closed, finite and face outward', () => {
  for (const name of ['pint', 'bottle', 'emptyglass']) {
    const s = buildVessels(findVessels(prop(name)), 16);
    for (const k of ['pos', 'nor', 'col', 'ves', 'lvl', 'knd']) assert.ok(s[k].every(Number.isFinite), k);
    for (let i = 0; i < s.idx.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(j => [...s.pos.slice(s.idx[i + j] * 3, s.idx[i + j] * 3 + 3)]);
      const u = b.map((x, j) => x - a[j]), v = c.map((x, j) => x - a[j]);
      const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      if (Math.hypot(...f) < 1e-10) continue;
      const N = s.nor.slice(s.idx[i] * 3, s.idx[i] * 3 + 3);
      assert.ok(f[0] * N[0] + f[1] * N[1] + f[2] * N[2] > 0, name);
    }
  }
});
