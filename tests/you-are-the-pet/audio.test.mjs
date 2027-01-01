import test from 'node:test';
import assert from 'node:assert/strict';
import { BANK, RATE } from '../../games/you-are-the-pet/js/synth.js';
import { renderSong, SONGS } from '../../games/you-are-the-pet/js/music.js';
import { cue } from '../../games/you-are-the-pet/js/audio.js';
import { World, makePet } from '../../games/you-are-the-pet/js/sim.js';
import { Bot } from '../../games/you-are-the-pet/js/bot.js';
import { T } from '../../games/you-are-the-pet/js/tuning.js';

const level = b => { let s = 0, pk = 0; for (const v of b) { assert.ok(Number.isFinite(v)); s += v * v; pk = Math.max(pk, Math.abs(v)); } return { rms: Math.sqrt(s / b.length), pk }; };

test('every sound is finite, audible and unclipped', () => {
  for (const [k, v] of Object.entries(BANK)) for (const make of [v].flat()) { const { rms, pk } = level(make()); assert.ok(rms > 0.01 && pk <= 1, k); }
});
test('every arrangement renders', () => {
  SONGS.forEach((s, i) => { const [l, r] = renderSong(i, { bars: 2 }); assert.ok(Math.abs(l.length / RATE - (8 * 60) / s.bpm) < 0.01); const { rms, pk } = level(l); assert.ok(rms > 0.05 && pk < 1 && r.length === l.length); });
});
test('game events only ask for sounds that exist', () => {
  for (const day of [1, 2, 3, 4]) {
    const w = new World({ seed: day, day, len: 40 }), p = w.add(makePet()), b = new Bot(w, p);
    while (!w.over) { b.update(T.stepSec); w.step(); for (const e of w.events) { const c = cue(e, true); if (c) { assert.ok(BANK[c[0]], c[0]); if (c[2]?.also) assert.ok(BANK[c[2].also[0]]); } } w.events.length = 0; }
  }
});
