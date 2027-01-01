import test from 'node:test';
import assert from 'node:assert/strict';
import { BANK, RATE } from '../../games/life-of-zeus/js/synth.js';
import { SONGS, renderSong } from '../../games/life-of-zeus/js/music.js';
import { cues } from '../../games/life-of-zeus/js/cues.js';
import { createChapter, SCRIPTS } from '../../games/life-of-zeus/js/chapters.js';
import { Bot } from '../../games/life-of-zeus/js/bot.js';

const level = b => { let s = 0, pk = 0; for (const v of b) { if (!Number.isFinite(v)) return { rms: NaN, pk: NaN }; s += v * v; pk = Math.max(pk, Math.abs(v)); } return { rms: Math.sqrt(s / b.length), pk }; };

test('every effect is finite, audible and unclipped', () => {
  for (const [k, v] of Object.entries(BANK)) for (const make of [v].flat()) { const { rms, pk } = level(make()); assert.ok(rms > 0.01 && pk <= 1, `${k} ${rms} ${pk}`); }
});
test('every arrangement renders at the right length', () => {
  for (const [id, S] of Object.entries(SONGS)) {
    const [l, r] = renderSong(id, { bars: 2 });
    assert.ok(Math.abs(l.length / RATE - 480 / S.bpm) < 0.01); assert.equal(l.length, r.length);
    const { rms, pk } = level(l); assert.ok(rms > 0.03 && pk <= 1, id);
  }
});
test('chapters only ask for sounds and songs that exist', () => {
  SCRIPTS.forEach((S, ch) => {
    for (const P of S.phases) assert.ok(P.music === 'none' || SONGS[P.music], P.music);
    const w = createChapter({ ch, quick: true, god: true }), b = new Bot(w);
    for (let i = 0; i < 60 * 120 && !w.over; i++) { b.update(); w.step(); for (const e of w.events) for (const [k] of cues(e, true)) assert.ok(BANK[k], k); w.events = []; }
  });
});
