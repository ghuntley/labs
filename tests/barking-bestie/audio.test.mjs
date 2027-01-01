import test from 'node:test';
import assert from 'node:assert/strict';
import { BANK, RATE } from '../../games/barking-bestie/js/synth.js';
import { SONGS, renderSong } from '../../games/barking-bestie/js/music.js';
import { cue, musicFor } from '../../games/barking-bestie/js/cues.js';
import { stage } from '../../games/barking-bestie/js/stage.js';
import { Bot } from '../../games/barking-bestie/js/bot.js';

const peak = b => { let m = 0; for (const v of b) { if (!Number.isFinite(v)) return NaN; m = Math.max(m, Math.abs(v)); } return m; };
test('every effect is finite, audible and unclipped', () => {
  for (const [k, v] of Object.entries(BANK)) for (const f of [].concat(v)) { const b = f(), p = peak(b); assert.ok(p > 0.1 && p <= 1, `${k} ${p}`); }
});
test('frequent effects start at once', () => {
  for (const k of ['bark', 'hit', 'chomp', 'ui', 'hurt', 'flip']) { const b = [].concat(BANK[k])[0](); assert.ok(peak(b.subarray(0, RATE * 0.03)) > 0.05, k); }
});
test('songs loop cleanly', () => {
  for (const id of ['title', 'chase', 'boss']) { const [l, r] = renderSong(id); assert.equal(l.length, r.length); const p = peak(l); assert.ok(p > 0.3 && p < 1, id); assert.ok(l.length / RATE > 20); }
  assert.ok(Object.keys(SONGS).length >= 6);
});
test('cues only name real sounds', () => {
  const g = stage('late', { skills: 1 }), bot = new Bot(g, { active: true, minRun: 60 }); const seen = new Set();
  g.fightFiend(0);
  for (let i = 0; i < 3000; i++) { bot.tick(0.1); g.step(0.1); if (i === 1500) { g.s.run = 900; g.rebirth(); } for (const e of g.ev) { const c = cue(e, g); if (c) { assert.ok(BANK[c[0]], c[0]); if (c[2]?.also) assert.ok(BANK[c[2].also]); seen.add(c[0]); } } g.ev.length = 0; assert.ok(SONGS[musicFor(g, 'chase')]); }
  assert.ok(seen.size > 12, [...seen].join());
});
