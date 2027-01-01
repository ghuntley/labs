import test from 'node:test';
import assert from 'node:assert/strict';
import { SFX, build, cues, LADDER } from '../../games/swoopy/js/sfx.js';
import { render, BPM, BARS, RATE, TUNE, PROG, chord } from '../../games/swoopy/js/song.js';
import { createRun, step, summon } from '../../games/swoopy/js/sim.js';
import { createBot, drive } from '../../games/swoopy/js/bot.js';

function level(buf) {
  let peak = 0, sum = 0;
  for (const v of buf) { if (!Number.isFinite(v)) return null; peak = Math.max(peak, Math.abs(v)); sum += v * v; }
  return { peak, rms: Math.sqrt(sum / buf.length) };
}

test('every sound effect is audible and never clips', () => {
  for (const name of Object.keys(SFX)) {
    const l = level(build(name));
    assert.ok(l, `${name} is finite`);
    assert.ok(l.peak > 0.1 && l.peak <= 1 && l.rms > 0.005, `${name} ${JSON.stringify(l)}`);
  }
});

test('game events map to real sounds and chains climb in pitch', () => {
  const g = createRun({ seed: 6, lives: 20, limit: 150 }), bot = createBot(3, 0.4), heard = new Set();
  while (!g.over) {
    drive(bot, g); step(g);
    if (g.tick === 1200) { g.charged = true; summon(g); }
    for (const e of g.events.splice(0)) for (const [n, gain, rate] of cues(e)) { assert.ok(SFX[n], n); assert.ok(gain > 0 && rate > 0.25 && rate < 4); heard.add(e.type); }
  }
  for (const t of ['swoop', 'hit', 'cassowary', 'bowl', 'bell', 'poop']) assert.ok(heard.has(t), t);
  const pitch = chain => cues({ type: 'hit', chain, kind: 'tradie' }, () => 0).find(c => c[0] === 'chime')[2];
  for (let i = 2; i < LADDER.length - 1; i++) assert.ok(pitch(i) > pitch(i - 1));
});

test('the soundtrack stems line up as one seamless loop', () => {
  assert.equal(PROG.length, BARS);
  for (let i = 0; i < BARS; i++) assert.equal(chord(i)[1].length, 4);
  for (const [b, s, , l] of TUNE) assert.ok(b < BARS && s + l <= 8);
  const want = Math.ceil((60 / BPM) * 4 * BARS * RATE);
  for (const stem of ['base', 'lift']) {
    const [L, R] = render(stem);
    assert.ok(Math.abs(L.length - want) <= 1 && L.length === R.length);
    const l = level(L);
    assert.ok(l && l.peak <= 1 && l.rms > 0.03 && l.rms < 0.5, `${stem} ${JSON.stringify(l)}`);
  }
});
