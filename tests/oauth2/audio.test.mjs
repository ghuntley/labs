import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBank, BANK, RATE } from '../../games/oauth2/js/synth.js';
import { renderSong, SONGS } from '../../games/oauth2/js/music.js';
import { cuesFor, songFor } from '../../games/oauth2/js/cues.js';
import { World } from '../../games/oauth2/js/sim.js';
import { Bot } from '../../games/oauth2/js/bot.js';
import { SHIFTS, RUSH } from '../../games/oauth2/js/content.js';

const level = a => { let s = 0, p = 0; for (const x of a) { if (!Number.isFinite(x)) return { rms: NaN, peak: NaN }; s += x * x; p = Math.max(p, Math.abs(x)); } return { rms: Math.sqrt(s / a.length), peak: p }; };

test('sound effects are finite, audible, unclipped and prompt', () => {
  for (const [k, v] of Object.entries(makeBank())) for (const a of [v].flat()) {
    const { rms, peak } = level(a);
    assert.ok(rms > 0.01 && peak <= 1, `${k}: rms ${rms} peak ${peak}`);
    if (['dash', 'bonk', 'unit', 'click', 'on'].includes(k)) assert.ok(level(a.subarray(0, RATE * 0.04)).peak > 0.05, k);
  }
});

test('every cue names a real sound', () => {
  const w = new World({ seed: 2, cfg: { ...SHIFTS[5], foes: { bandit: 2, snoop: 2, forger: 1 } } }), v = w.addValet(), b = new Bot(w, v, { skill: 0.3 });
  let n = 0;
  const check = e => { for (const [k, vol, i = 0] of cuesFor(e, v)) { assert.ok(BANK[k], k); assert.ok(vol > 0); if (Array.isArray(BANK[k])) assert.ok(BANK[k][i]); n++; } };
  while (!w.over) { b.update(1 / 60); w.step(1 / 60); w.events.forEach(check); w.events.length = 0; }
  for (const type of ['fest', 'raid', 'repelled', 'overrun', 'vip', 'denied', 'stolen', 'revoked', 'breach', 'pkceheld']) check({ type, v, x: 0, y: 0 });
  assert.ok(n > 50);
  for (const c of [...SHIFTS, RUSH]) assert.ok(SONGS[songFor(c)]);
});

test('music stems loop cleanly', () => {
  for (const i of [0, 3]) {
    const { base, lift } = renderSong(i, { bars: 4 });
    for (const ch of [...base, ...lift]) { const { rms, peak } = level(ch); assert.ok(rms > 0.01 && peak <= 1, `${i}: ${rms} ${peak}`); }
  }
});
