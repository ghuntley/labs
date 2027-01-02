import test from 'node:test';
import assert from 'node:assert/strict';
import { shapeOf, framing } from '../../games/the-martian/core/frame.js';
import { chunks, partsOf } from '../../games/the-martian/core/voice.js';
import { BEATS, createSim, isAction } from '../../games/the-martian/core/game.js';
import { emptyInput } from '../../games/the-martian/core/sim.js';
import { T } from '../../games/the-martian/core/tuning.js';

test('each device gets the layout that fits its shape', () => {
  for (const [w, h, want] of [[1920, 1080, 'wide'], [1180, 820, 'wide'], [1024, 768, 'wide'], [390, 664, 'tall'], [360, 740, 'tall'], [820, 1180, 'tall'], [844, 390, 'short'], [667, 375, 'short'], [932, 430, 'short']]) assert.equal(shapeOf(w, h), want, `${w}x${h}`);
});

test('the subject moves into the space a panel leaves free', () => {
  assert.deepEqual(framing(1000, 500, [0, 0, 1000, 500]), { x: 0, y: 0, zoom: 1 });
  const side = framing(1000, 500, [0, 0, 600, 500]); assert.ok(Math.abs(side.x + 0.2) < 1e-9 && side.y === 0 && side.zoom < 1);
  const up = framing(400, 800, [0, 0, 400, 400]); assert.ok(Math.abs(up.y + 0.25) < 1e-9 && up.x === 0);
  assert.equal(framing(400, 800, [0, 0, 400, 40]).zoom, 0.78);
});

test('long subtitles split at sentence ends and lose nothing', () => {
  assert.deepEqual(chunks('Short line.'), ['Short line.']);
  for (const b of BEATS.filter(isAction)) for (const it of [...b.items, ...(b.cues || []), { text: b.brief }]) {
    if (!it.text) continue;
    for (const [, t] of partsOf(it)) {
      const c = chunks(t);
      assert.equal(c.join(' '), t.replace(/\s+/g, ' ').trim(), b.id);
      assert.ok(c.every((p) => p.length > 0 && (c.length === 1 || p.length < T.subChars * 1.6)), `${b.id}: ${c.join(' | ')}`);
    }
  }
});

test('with tap instead of hold, one tap braces through a gust', () => {
  const b = BEATS.find((q) => q.storm), s = createSim(b, { toggle: true });
  let tapped = false; const seen = new Set();
  for (let i = 0; i < 60 * 20 && !seen.has('braced') && !seen.has('knocked'); i++) {
    const I = emptyInput();
    if (s.gust.phase === 'warn' && !tapped) { I.act = I.actP = tapped = true; }
    s.step(T.stepS, I); for (const e of s.events.splice(0)) seen.add(e.type);
  }
  assert.ok(seen.has('braced') && !seen.has('knocked'));
});
