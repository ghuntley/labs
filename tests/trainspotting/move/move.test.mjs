import test from 'node:test';
import assert from 'node:assert/strict';
import { packHead } from '../harness.mjs';
import { ANIMS, ONCE, GAITS } from '../../../games/trainspotting/js/core/cues.js';
import { expand, reduce, CHANNELS } from '../../../games/trainspotting/js/cast/channels.js';

test('every promised movement has a clip', () => {
  const { clips } = packHead('anims.bin'), find = n => clips[n] || clips['m_' + n] || clips['f_' + n];
  for (const n of ANIMS) assert.ok(find(n)?.loop, `loop ${n}`);
  for (const n of ONCE) assert.ok(find(n) && !find(n).loop, `one-shot ${n}`);
  for (const n of GAITS) assert.ok((find('g_' + n) || find(n))?.speed > 0, `gait ${n}`);
});

test('older expressions survive the trip through the face channels', () => {
  for (const k of ['talk', 'oo', 'blink', 'smile', 'sad', 'angry', 'fear', 'brow']) {
    const W = expand({ [k]: 0.8 });
    for (const n in W) assert.ok(CHANNELS.includes(n), n);
    assert.ok(reduce(W)[k] > 0.5, `${k} came back as ${reduce(W)[k]}`);
  }
});
