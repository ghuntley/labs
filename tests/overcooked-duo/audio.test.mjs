import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SFX, VARIANTS, renderSfx, renderSong, renderBars, SONGS, Bus } from '../../games/overcooked-duo/js/synth.js';
import { Cues } from '../../games/overcooked-duo/js/cues.js';
import { Kitchen } from '../../games/overcooked-duo/core/sim.js';
import { attach, drive } from '../../games/overcooked-duo/core/ai.js';
import { LEVELS } from '../../games/overcooked-duo/core/levels.js';

const peak = d => { let p = 0; for (const v of d) p = Math.max(p, Math.abs(v)); return p; };

test('every effect renders audible, finite, unclipped audio', () => {
  for (const name in SFX) for (let v = 0; v < (VARIANTS[name] ?? 1); v++) {
    const d = renderSfx(name, v, 16000);
    assert.ok(d.every(Number.isFinite), name);
    const p = peak(d);
    assert.ok(p > 0.05 && p <= 1, `${name} peak ${p}`);
    if (!['wind', 'vroom'].includes(name)) assert.ok(peak(d.subarray(0, 1600)) > p * 0.05, `${name} starts late`);
  }
});

test('every kitchen has its own well-formed song', () => {
  assert.equal(SONGS.length, LEVELS.length + 1);
  for (const S of SONGS) {
    assert.equal(S.ch.length, 16); assert.equal(S.mel.length, 16);
    for (const m of S.mel) assert.match(m, /^[1-9a-gA-G.-]{8}$/);
    const b = new Bus(2 * 240 / S.bpm, 11025, 2);
    renderBars(S, { base: b, drive: b }, 0, 8, 10);
    assert.ok(b.ch[0].every(Number.isFinite) && peak(b.ch[0]) > 0.1);
  }
  const s = renderSong(0, 8000);
  assert.deepEqual(Object.keys(s), ['base', 'drive']);
  assert.equal(s.base.n, s.drive.n);
  for (const b of Object.values(s)) { const p = peak(b.ch[1]); assert.ok(p > 0.1 && p <= 1); }
});

test('play only asks for sounds that exist', () => {
  const heard = new Set();
  const check = ([n, v, g, pan]) => {
    assert.ok(SFX[n], n); assert.ok(v >= 0 && v < (VARIANTS[n] ?? 1), `${n} ${v}`);
    assert.ok(g > 0 && g <= 1 && Math.abs(pan) <= 1, `${n} ${g} ${pan}`); heard.add(n);
  };
  for (const level of [0, 2, 3, 5]) {
    const K = new Kitchen({ level, seed: 11, countdown: 2, len: 80 }), cues = new Cues();
    K.chefs.forEach(c => attach(K, c, 2));
    while (!K.over) {
      K.chefs.forEach(c => drive(K, c, 1 / 30)); K.step(1 / 30);
      for (const e of K.events.splice(0)) cues.map(e, K, [0]).forEach(check);
      cues.poll(K, K.t, [0]).forEach(check);
    }
    for (const type of ['fire', 'spread', 'doused', 'fail', 'bonk', 'fall', 'respawn', 'portal', 'gust', 'gustWarn', 'lost', 'catch', 'throw', 'bump', 'nope', 'join', 'rush', 'bin']) cues.map({ type, c: 0, t: 1, x: 1 }, K).forEach(check);
    check(cues.coin(5));
  }
  for (const n of ['count', 'go', 'take', 'chop', 'chopped', 'ding', 'serve', 'end', 'tick', 'honk']) assert.ok(heard.has(n), n);
  const main = readFileSync(new URL('../../games/overcooked-duo/js/main.js', import.meta.url), 'utf8');
  for (const [, n] of main.matchAll(/sound\.play\('(\w+)'/g)) assert.ok(SFX[n], n);
});
