import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SOUNDS, render, variants, SR } from '../../games/just-send-it/js/synth.js';
import { TRACKS, STEMS, renderStem, songInfo } from '../../games/just-send-it/js/music.js';
import { cuesFor, CAPTIONS, DUCK } from '../../games/just-send-it/js/cues.js';
import { createRace, tick } from '../../games/just-send-it/js/race.js';
import { DISTRICTS, HELPERS, PERKS } from '../../games/just-send-it/js/content.js';
import { ICONS } from '../../games/just-send-it/js/gfx/icons.js';

const level = b => { let peak = 0, sum = 0; for (const x of b) { if (!Number.isFinite(x)) return null; peak = Math.max(peak, Math.abs(x)); sum += x * x; } return { peak, rms: Math.sqrt(sum / b.length) }; };

test('every sound renders cleanly, audibly and without clipping', () => {
  for (const n of SOUNDS) for (let v = 0; v < variants(n); v++) {
    const b = render(n, v), l = level(b);
    assert.ok(l, n); assert.ok(l.peak <= 1 && l.peak > 0.05, `${n} peak ${l.peak}`); assert.ok(l.rms > 0.005, n);
  }
  for (const n of ['hop', 'send', 'smash', 'hit', 'spark', 'click']) assert.ok(level(render(n).subarray(0, SR * 0.03)).peak > 0.01, `${n} starts at once`);
});

test('music stems line up and sit at a steady level', () => {
  for (const d of DISTRICTS) assert.ok(TRACKS.includes(d.id));
  for (const stem of STEMS) {
    const [L, R] = renderStem('suburb', stem), l = level(L);
    assert.equal(L.length, R.length); assert.ok(Math.abs(L.length / SR - songInfo('suburb').sec) < 0.01);
    assert.ok(l && l.rms > 0.03 && l.rms < 0.25 && l.peak <= 1, `${stem} ${l?.rms}`);
  }
});

test('game events map to real sounds', () => {
  const race = createRace({ seed: 4, auto: { skill: 0.6, dither: 0.3 }, bots: 2 }), st = {}, heard = new Set();
  while (!race.over) { tick(race, 1 / 60); for (const e of race.events) if (!e.r || e.r === race.me) for (const [n, v] of cuesFor(e, st)) { assert.ok(SOUNDS.includes(n), n); assert.ok(v > 0 && v <= 1); heard.add(n); } race.events.length = 0; }
  for (const n of ['count', 'go', 'spark', 'call', 'launch', 'chain', 'mega', 'finish']) assert.ok(heard.has(n), n);
  for (const n of [...DUCK, ...Object.keys(CAPTIONS)]) assert.ok(SOUNDS.includes(n));
  const main = ['main.js', 'audio.js'].map(f => readFileSync(new URL(`../../games/just-send-it/js/${f}`, import.meta.url), 'utf8')).join();
  for (const [, n] of main.matchAll(/sound\.play\('(\w+)'/g)) assert.ok(SOUNDS.includes(n), n);
});

test('content references resolve and the copy stays kind', () => {
  for (const d of DISTRICTS) { for (const h of d.helpers) assert.ok(HELPERS[h]); assert.equal(d.helpers.length, 4); }
  for (const p of Object.values(PERKS)) assert.ok(ICONS[p.icon]);
  const props = readFileSync(new URL('../../games/just-send-it/js/gfx/props.js', import.meta.url), 'utf8');
  for (const k of [...Object.keys(HELPERS), ...DISTRICTS.flatMap(d => [d.ride, d.crosser, d.roller, d.block])]) assert.ok(props.includes(`  ${k}(k)`), k);
  const dir = new URL('../../games/just-send-it/', import.meta.url);
  const files = ['index.html', ...readdirSync(new URL('js/', dir)).filter(f => f.endsWith('.js')).map(f => `js/${f}`)];
  // The joke is on overthinking, never on anyone's mind or ability.
  for (const f of files) assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8'), /\b(stupid|idiot|dumb|moron|imbecile|crazy|insane|lame|brainless|psycho)\w*/i, f);
});
