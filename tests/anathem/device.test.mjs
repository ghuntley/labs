import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { inflateRawSync, deflateRawSync } from 'node:zlib';
import { inflate } from '../../games/anathem/core/inflate.js';

test('the fallback decoder unpacks every asset', () => {
  const dir = new URL('../../games/anathem/assets/', import.meta.url);
  for (const f of readdirSync(dir).filter(f => f.endsWith('.bin'))) {
    const b = new Uint8Array(readFileSync(new URL(f, dir)));
    assert.ok(Buffer.from(inflate(b)).equals(inflateRawSync(b)), f);
  }
  const noise = Uint8Array.from({ length: 70000 }, (_, i) => (Math.imul(i, 2654435761) >>> 13) & 255);
  for (const [data, o] of [[noise, { level: 0 }], [noise, { level: 9 }], [Buffer.from('abcabcabc hello'), { strategy: 4 }], [Buffer.alloc(0), {}]])
    assert.ok(Buffer.from(inflate(new Uint8Array(deflateRawSync(data, o)))).equals(Buffer.from(data)));
});

import { layoutFor, isHandheld, tierFor, lower, Governor } from '../../games/anathem/core/device.js';
import { T } from '../../games/anathem/core/tuning.js';

test('each kind of screen gets its layout', () => {
  for (const [w, h, l] of [[390, 844, 'tall'], [360, 640, 'tall'], [820, 1180, 'tall'], [844, 390, 'short'], [667, 375, 'short'], [1180, 820, 'wide'], [1024, 768, 'wide'], [1920, 1080, 'wide']]) assert.equal(layoutFor(w, h), l, `${w}x${h}`);
});
test('handhelds are recognised and given a fitting tier', () => {
  assert.ok(isHandheld({ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', touchPoints: 5 }));
  assert.ok(!isHandheld({ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', touchPoints: 0 }));
  assert.equal(tierFor('Apple GPU', true), 'medium'); assert.equal(tierFor('Mali-G52', true), 'low'); assert.equal(tierFor('NVIDIA GeForce RTX', false), 'high');
  assert.equal(lower('medium'), 'low'); assert.equal(lower('low', 5), 'min');
});
const run = (g, fps, secs, wobble = 0.3) => { let i = 0; for (let t = 0; t < secs; i++) { const f = typeof fps === 'function' ? fps(g.scale) : fps, dt = (1 + (i % 2 ? wobble : -wobble)) / f; g.sample(dt); t += dt; } };
test('resolution follows the frame rate', () => {
  const g = new Governor(); run(g, 25, 6); assert.ok(g.scale < 1);
  run(g, 60, 200, 0); assert.equal(g.scale, 1);
  run(g, 15, 40); assert.ok(Math.abs(g.scale - T.adaptMinScale) < 1e-6 && g.strained);
});
test('a screen capped at 30 frames keeps its sharpness', () => {
  const g = new Governor(); run(g, 30, 30, 0.02); assert.equal(g.scale, 1); assert.ok(g.capped);
  const h = new Governor(); run(h, s => (s < 0.9 ? 45 : 30), 12, 0.02); assert.ok(!h.capped && h.scale < 1);
});
