import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../games/skate-1997/js/synth.js';
import { cueFor, LEVEL } from '../../games/skate-1997/js/cues.js';

const sane = (b, n) => { let pk = 0; for (const v of b) { if (!Number.isFinite(v)) assert.fail(n); pk = Math.max(pk, Math.abs(v)); } assert.ok(pk > 0.1 && pk <= 1, n); };
test('every effect and loop renders cleanly', () => {
  for (const n of S.SFX_NAMES) { sane(S.renderSfx(n), n); assert.ok(LEVEL[n] > 0, n); }
  for (const n of S.LOOP_NAMES) sane(S.renderLoop(n), n);
});
test('every verb has a sound', () => {
  for (const type of ['ollie', 'land', 'push', 'flip', 'catch', 'grab', 'grind', 'boost', 'refuse', 'pickup', 'bank', 'bail', 'crash', 'smash', 'skitch', 'gate', 'passed', 'failed', 'out', 'windup', 'photo']) {
    const c = cueFor({ type, impact: 8, value: 500, power: 1 }); assert.ok(c && S.SFX_NAMES.includes(c[0]), type);
  }
  assert.ok(cueFor({ type: 'pickup', n: 3 })[2] > cueFor({ type: 'pickup', n: 1 })[2]);
});
test('songs render in stereo', () => { for (const s of S.SONGS) { const [l, r] = S.renderSong(s.id, 4); assert.equal(l.length, r.length); sane(l, s.id); } });
