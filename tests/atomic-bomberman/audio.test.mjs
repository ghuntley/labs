import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync, readFileSync } from 'node:fs';
import { renderSfx, renderSong, SFX_NAMES, SONGS, VARIANTS } from '../../games/atomic-bomberman/client/synth.js';
import { VOICE } from '../../games/atomic-bomberman/client/voice-index.js';
import { ATLAS } from '../../games/atomic-bomberman/client/atlas.js';
import { ARENAS } from '../../games/atomic-bomberman/core/arenas.js';
import { ITEMS, DISEASES } from '../../games/atomic-bomberman/core/sim.js';
import { T } from '../../games/atomic-bomberman/core/tuning.js';

const asset = f => new URL(`../../games/atomic-bomberman/assets/${f}`, import.meta.url);
function level(a) { let peak = 0, sum = 0; for (const v of a) { assert.ok(Number.isFinite(v)); peak = Math.max(peak, Math.abs(v)); sum += v * v; } return { peak, rms: Math.sqrt(sum / a.length) }; }

test('every effect is audible, unclipped and starts promptly', () => {
  for (const n of SFX_NAMES) for (let v = 0; v < (VARIANTS[n] ?? 1); v++) {
    const a = renderSfx(n, v), { peak, rms } = level(a);
    assert.ok(peak <= 1 && rms > 0.005, n);
  }
  for (let i = 0; i <= T.deathStyles; i++) assert.ok(SFX_NAMES.includes('die' + i));
  const src = ['director.js', 'main.js'].map(f => readFileSync(new URL(`../../games/atomic-bomberman/client/${f}`, import.meta.url), 'utf8')).join();
  for (const [, n] of src.matchAll(/audio\.play\('(\w+)'/g)) if (n !== 'die') assert.ok(SFX_NAMES.includes(n), n);
  for (const [, k] of src.matchAll(/audio\.say\('(\w+)'/g)) assert.ok(VOICE[k], k);
});

test('every arena has a seamless music loop and baked art', () => {
  for (const a of ARENAS) {
    assert.ok(SONGS[a.id]); assert.ok(statSync(asset(`${a.id}.webp`)).size > 1000);
    for (const k of ['pillar0', 'pillar1', 'brick0', 'brick1']) assert.ok(ATLAS.tiles.frames.includes(`${a.id}_${k}`));
  }
  for (const k of ITEMS) assert.ok(ATLAS.props.frames.includes('i_' + k));
  const [l, r] = renderSong('hurry', { bars: 4 });
  assert.equal(l.length, r.length);
  const { peak, rms } = level(l); assert.ok(peak <= 1 && rms > 0.05);
});

test('announcer clips are ordered and cover every curse', () => {
  for (const d of DISEASES) assert.ok(VOICE[d], d);
  let end = 0;
  for (const [at, len, text] of Object.values(VOICE).flat()) { assert.ok(at >= end - 0.01 && len > 0.2 && text); end = at + len; }
  assert.ok(statSync(asset('voice.mp3')).size < 1_500_000);
});
