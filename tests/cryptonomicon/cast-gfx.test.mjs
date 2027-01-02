import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { parsePack } from '../../games/cryptonomicon/js/gfx/assets.js';
import { decode } from '../../games/cryptonomicon/js/gfx/cast/body.js';
import { heroLook, lookFor } from '../../games/cryptonomicon/core/cast.js';

const dir = new URL('../../games/cryptonomicon/assets/', import.meta.url);
const has = f => existsSync(new URL(f, dir));
const pack = f => { const b = inflateSync(readFileSync(new URL(f, dir))); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const head = n => decode(pack(`cast/h_${n}.bin`));
const LEADS = ['randy', 'shaftoe', 'lawrence', 'goto', 'bischoff'].map(p => heroLook(p, 20).head).concat(['Avi', 'Amy Shaftoe', 'Doug Shaftoe', 'Enoch Root', 'Alan Turing', 'Glory', 'Mary cCmndhd'].map(n => lookFor(n).head));

test('the leads have detailed faces and skin has its shared maps', () => {
  for (const n of LEADS) assert.equal(head(n).m.hero, 1, n);
  for (const f of ['pores.webp', 'scatter.png']) assert.ok(has(`ext/cast/${f}`), f);
});

test('added cast assets stay within budget', () => {
  const d = new URL('ext/cast/', dir);
  const total = readdirSync(d).reduce((s, f) => s + statSync(new URL(f, d)).size, 0);
  assert.ok(total < 14e6, `${total} bytes`);
});

test('every head has measured eyes', async () => {
  const { EYES } = await import('../../games/cryptonomicon/js/gfx/cast/eyedata.js');
  for (const f of readdirSync(new URL('cast/', dir)).filter(f => /^h_.*\.bin$/.test(f))) {
    const e = EYES[f.slice(2, -4)]; assert.ok(e, f);
    const [r, x0, x1, top, bot] = e;
    assert.ok(r > 0.012 && r < 0.022 && x1 - x0 > 0.015 && x1 - x0 < 0.035 && top - bot > 0.005 && top - bot < 0.016, `${f} ${e}`);
  }
  assert.ok(has('ext/cast/eye.webp'));
});
