// The audio module and its assets. node --test tests/shrek-2/audio/audio.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createAudio, lookup } from '../../../games/shrek-2/audio/index.js';
import { LINES } from '../../../games/shrek-2/audio/lines.js';
import { CUES, SFX, AMB, CHAPTER_CUES } from '../../../games/shrek-2/audio/cues.js';
import * as extra from '../../../games/shrek-2/audio/extra.js';
import * as opus from '../../../games/shrek-2/audio/opus.js';
import { layerGains, syncRate } from '../../../games/shrek-2/audio/music.js';
import { ROOMS, roomFor, impulse } from '../../../games/shrek-2/audio/space.js';
import { unpack, sample } from '../../../games/shrek-2/audio/lips.js';
import { Steps, body, footfall, family } from '../../../games/shrek-2/audio/steps.js';
import { EMITTERS, vehicle } from '../../../games/shrek-2/audio/world.js';
import { MIX } from '../../../games/shrek-2/audio/tuning.js';
import * as ids from '../../../games/shrek-2/core/ids.js';
import { CHAPTERS } from '../../../games/shrek-2/core/chapters.js';
import { STAGES } from '../../../games/shrek-2/core/registry.js';
import { chapterLines, EXTRA_LINES } from '../tools/lines.mjs';

const DIR = join(import.meta.dirname, '../../../games/shrek-2/assets/audio');
const read = p => opus.parse(readFileSync(join(DIR, p)));
const rms = x => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / Math.max(1, x.length));

test('the runtime keeps the placeholder interface and works without a browser', async () => {
  const a = createAudio({ manual: true });
  for (const k of ['attach', 'volumes', 'load', 'unload', 'duration', 'mouth', 'say', 'hush', 'sound', 'music', 'intensity', 'ambience', 'update', 'pause', 'stopAll', 'find']) assert.equal(typeof a[k], 'function', k);
  a.volumes({ music: 0.5, sfx: 0.5, voice: 0.5 }); a.sound('coin'); a.music('title', { level: 0.4 }); a.intensity(0.8); a.ambience('forest');
  a.say('nowhere', { id: 'x.1' }); a.hush(); a.pause(true); a.pause(false); a.update(0.016, { pos: [0, 0, 0], fwd: [0, 0, 1] }, {}); a.stopAll();
  assert.equal(a.duration('nowhere', 'x.1'), 0); assert.equal(a.mouth(null), null); assert.equal(a.find('sound', 'nope'), null);
});

test('every id in the contract has audio', () => {
  for (const m of [...ids.MUSIC, ...extra.MUSIC]) if (m !== 'none') assert.ok(CUES[m], 'music ' + m);
  for (const s of [...ids.SOUNDS, ...extra.SOUNDS]) assert.ok(SFX[s]?.c.length, 'sound ' + s);
  for (const s of [...ids.AMBIENCE, ...extra.AMBIENCE]) if (s !== 'none') assert.ok(AMB[s], 'ambience ' + s);
  for (const [e, [clip]] of Object.entries(EMITTERS)) { assert.ok(ids.EMITTERS.includes(e), e); assert.ok(SFX[clip], clip); }
  for (const [id, A] of Object.entries(AMB)) for (const [s, lo, hi] of A.spots) { assert.ok(SFX[s], `${id}: ${s}`); assert.ok(lo > 0 && hi >= lo); }
  for (const [ch, cs] of Object.entries(CHAPTER_CUES)) for (const c of cs) assert.ok(CUES[c], `${ch}: ${c}`);
});

test('music layers are equally long and audible', async () => {
  await opus.ready();
  for (const [id, q] of Object.entries(CUES)) {
    assert.equal(extra.TEMPO[id], q.bpm);
    const S = q.layers.map(f => read('music/' + f));
    for (const s of S) { assert.equal(s.ch, 2); assert.ok(Math.abs(s.length - S[0].length) < 2, id); assert.ok(Math.abs(s.length / 48000 - q.len) < 0.01, id); }
    const bars = (q.len * q.bpm) / 60 / q.beats; assert.ok(Math.abs(bars - Math.round(bars)) < 0.01, `${id} is a whole number of bars`);
    assert.ok(rms(opus.decode(S[0], 24000, 48000 * 4, 48000 * 2).data[0]) > 0.003, id + ' is silent');
  }
  for (const [id, bpm] of Object.entries({ fiesta: 120, powerballad: 120, showtune: 132, honeymoon: 120, swashbuckle: 120, fight: 140, chase: 150, rampage: 120, tavern: 110, copshow: 100, triumph: 120 })) assert.equal(extra.TEMPO[id], bpm, id);
});

test('sound clips lie inside their packs, start at once and are audible', async () => {
  await opus.ready();
  const packs = {};
  for (const [n, d] of Object.entries(SFX)) {
    const S = (packs[d.p] ||= read(`sfx/${d.p}.ogg`));
    for (const [a, len] of d.c) assert.ok(a >= 0 && len > 0 && a + len <= S.length, n);
    const x = opus.decode(S, 24000, ...d.c[0]).data[0];
    assert.ok(rms(x) > 0.002, n + ' is silent');
    if (/^(ui_|coin|pickup|punch|kick|jump|land|prompt_)/.test(n)) assert.ok(rms(x.subarray(0, 2400)) > 0.003, n + ' starts late');
  }
  for (const [id, A] of Object.entries(AMB)) { const S = read('amb/' + A.f); assert.ok(Math.abs(S.length / 48000 - A.len) < 0.01, id); }
});

test('every line of dialogue is voiced, with lip sync', async () => {
  await opus.ready();
  const missing = [];
  for (const c of [...CHAPTERS, ...EXTRA_LINES]) {
    const L = await chapterLines(c); if (!L) continue;
    const want = Object.keys(L).filter(id => L[id].dir !== 'placeholder');
    if (!LINES[c.id]) { missing.push(...want.map(id => `${c.id}/${id}`)); continue; }
    const S = read(`voice/${c.id}.ogg`), lip = JSON.parse(readFileSync(join(DIR, `voice/${c.id}.json`), 'utf8'));
    for (const id of want) if (!LINES[c.id][id]) missing.push(`${c.id}/${id}`);
    for (const [id, [a, len]] of Object.entries(LINES[c.id])) {
      assert.ok(a + len <= S.length && len > 4800, `${c.id}/${id}`);
      const T = unpack(lip[id]);
      assert.ok(Math.abs(T.open.length / MIX.mouthHz - len / 48000) < 0.1, `${c.id}/${id} envelope length`);
      assert.ok(T.shape.every(v => 'AEIOUMF'.includes(v)));
      assert.ok(Math.max(...T.open) > 0.3, `${c.id}/${id} mouth never opens`);
      assert.ok(T.words.every(([t], i) => t <= len / 48000 + 0.05 && (i === 0 || t >= T.words[i - 1][0])));
    }
    const [a, len] = Object.values(LINES[c.id])[0];
    assert.ok(rms(opus.decode(S, 24000, a, len).data[0]) > 0.02, c.id);
  }
  assert.deepEqual(missing, []);
});

test('lookup, duration and find agree', () => {
  const a = createAudio({ manual: true }), [ch] = Object.keys(LINES).filter(c => c !== 'barks'), id = Object.keys(LINES[ch])[0], b = Object.keys(LINES.barks)[0];
  const f = a.find('voice', id, ch); assert.ok(Math.abs(f.dur - a.duration(ch, id)) < 1e-9); assert.match(f.url, new RegExp(`voice/${ch}.ogg`));
  assert.equal(lookup(ch, b)[0], 'barks'); assert.ok(a.duration(ch, b) > 0); assert.ok(a.find('voice', b, 'barks'));
  const m = a.find('music', 'title'); assert.ok(m.dur > 10 && m.layers.length >= 1);
  assert.ok(a.find('sound', 'punch').dur > 0); assert.ok(a.find('ambience', 'forest').loop);
});

test('decoding a slice matches decoding the whole stream', async () => {
  await opus.ready();
  const S = read('voice/barks.ogg'), all = opus.decode(S, 24000).data[0], [a, len] = Object.values(LINES.barks)[5];
  const x = opus.decode(S, 24000, a, len).data[0], y = all.subarray(a / 2, a / 2 + x.length);
  let d = 0; for (let i = 0; i < x.length; i++) d += (x[i] - y[i]) ** 2;
  assert.ok(Math.sqrt(d / x.length) < rms(y) * 0.2);
});

test('layers follow intensity', () => {
  for (const n of [1, 2, 3]) {
    let prev = layerGains(0, n);
    for (let l = 0.05; l <= 1.001; l += 0.05) { const g = layerGains(l, n); g.forEach((v, i) => assert.ok(v >= prev[i] - 1e-9 && v >= 0 && v <= 1)); prev = g; }
    assert.ok(prev.every(v => v === 1));
  }
  assert.equal(layerGains(0.5, 3)[1], 1); assert.equal(layerGains(0.5, 3)[2], 0);
  assert.equal(syncRate(120, 120), 1); assert.equal(syncRate(120, 60), 1); assert.ok(Math.abs(syncRate(120, 132) - 1.1) < 1e-9); assert.equal(syncRate(100, 135), 1);
});

test('rooms and lip tracks', () => {
  for (const k of Object.keys(ROOMS)) { if (!ROOMS[k]) continue; const [l, r] = impulse(k, 24000); assert.ok(l.every(Number.isFinite) && r.length === l.length); }
  for (const s of Object.values(STAGES)) for (const v of [{}, ...Object.values(s.variants || {})]) {
    const d = { ...s, ...v }, r = d.env?.reverb; if (typeof r === 'string') assert.ok(r in ROOMS, `${s.id}: reverb ${r}`);
    assert.ok(roomFor(d, d.ambience).kind in ROOMS);
  }
  assert.equal(roomFor({ env: { interior: true } }, 'wind').kind, 'room');
  const T = unpack(['0vv0', 'M1A2M1', [4], 'ah']); assert.equal(sample(T, 0.02).viseme, 'A'); assert.equal(sample(T, 5).open, 0); assert.deepEqual(T.words, [[0.04, 'ah']]);
});

test('footsteps depend on surface and body', () => {
  for (const s of ids.SURFACES) assert.ok(SFX['step_' + family(s)], s);
  const man = body({ char: 'guard', look: 'armor', height: 1.9 }), ogre = body({ char: 'shrek', look: 'ogre', height: 2.15 }), cookie = body({ char: 'gingy', height: 0.32 });
  assert.ok(ogre.pitch < man.pitch && man.pitch < cookie.pitch && ogre.gain > cookie.gain);
  assert.equal(ogre.voice, 'h'); assert.equal(cookie.voice, 's'); assert.equal(body({ char: 'fiona', height: 2 }).voice, 'f'); assert.ok(man.armor);
  assert.equal(footfall(body({ char: 'horse', height: 2 }), 'stone').clip, 'hoof');
  assert.equal(footfall(body({ char: 'mongo', height: 22 }), 'stone').clip, 'giant_step');
  for (const c of Object.keys(ids.CHARACTERS)) { const b = body({ char: c, look: ids.CHARACTERS[c].looks[0], height: ids.CHARACTERS[c].height }); assert.ok(SFX[footfall(b, 'wood').clip]); assert.ok(SFX['grunt_' + b.voice]); }
  const a = { char: 'shrek', height: 2, k: 1, pos: [0, 0, 0], visible: true, mode: 'ground', grounded: true, surface: 'wood', warped: 0 }, g = { actors: new Map([['a', a]]), peers: new Map(), player: a };
  const S = new Steps(); let n = 0;
  for (let i = 0; i < 180; i++) { a.pos[2] += 2 / 60; for (const s of S.update(g, 1 / 60, [0, 0, 0], i / 60)) { n++; assert.equal(s.surface, 'wood'); } }
  assert.ok(n >= 5 && n <= 10, `${n} steps in 6 m`);
  S.hush(a, 3); for (let i = 0; i < 60; i++) { a.pos[2] += 2 / 60; assert.equal(S.update(g, 1 / 60, [0, 0, 0], 3 + i / 60).length, 0); }
  assert.equal(vehicle({ kind: 'arr-onion', id: 'c' }), 'roll'); assert.equal(vehicle({ kind: 'arr-fairy', id: 'c' }), 'fly'); assert.equal(vehicle({ kind: 'arr-card', id: 'card' }), null);
});

test('assets fit the budget and are credited', () => {
  const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  const size = walk(DIR).reduce((n, f) => n + statSync(f).size, 0) / 2 ** 20;
  assert.ok(size <= 40, `${size.toFixed(1)} MB`);
  assert.ok(existsSync(join(DIR, 'CREDITS.md')));
  const c = readFileSync(join(DIR, 'CREDITS.md'), 'utf8');
  for (const k of ['Built with Fish Audio', 'VSCO', 'MuseScore', 'Freesound']) assert.ok(c.includes(k), k);
});
