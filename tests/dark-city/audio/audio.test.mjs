// node --test tests/dark-city/audio/audio.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createAudio, CATALOG, TUNING, toWav } from '../../../games/dark-city/js/audio/index.js';
import { BANK } from '../../../games/dark-city/js/audio/bank.js';
import { LOOPS, SCENES, ALIASES, SFXDEF, surface } from '../../../games/dark-city/js/audio/defs.js';
import { SPACES, spaceFor, impulse } from '../../../games/dark-city/js/audio/spaces.js';
import { MUSIC, AMBIENCE, SFX, LOOKS, MATERIALS } from '../../../games/dark-city/js/core/vocab.js';
import { City } from '../../../games/dark-city/js/core/city.js';

const ASSETS = new URL('../../../games/dark-city/assets/audio/', import.meta.url).pathname;
const REQUIRED_LOOPS = 'tuneHum machine engine train rain fire clock water'.split(' ');

test('keeps every method of the placeholder', () => {
  const a = createAudio();
  for (const m of 'attach preload sfx loop music intensity ambience listener duck muffle reverb volumes pause update stopAll cues mix'.split(' ')) assert.equal(typeof a[m], 'function', m);
  const h = a.loop('rain'); assert.equal(typeof h.set, 'function'); assert.equal(typeof h.stop, 'function');
  assert.equal(typeof a.sfx('step').stop, 'function');
});

test('every shared id has sound', () => {
  for (const id of MUSIC) if (id !== 'silence') assert.ok(BANK.music[id], 'music ' + id);
  for (const id of AMBIENCE) if (id !== 'silence') assert.ok(SCENES[id], 'ambience ' + id);
  for (const id of SFX) assert.ok(BANK.sfx[id], 'sfx ' + id);
  for (const id of REQUIRED_LOOPS) assert.ok(LOOPS[id], 'loop ' + id);
});

test('definitions only point at real sounds', () => {
  for (const [id, D] of Object.entries(LOOPS)) for (const l of D.layers || [{ f: id }]) assert.ok(BANK.loops[l.f], `${id}: ${l.f}`);
  for (const [id, S] of Object.entries(SCENES)) {
    assert.ok(S.space in SPACES, id);
    for (const b of S.beds) assert.ok(BANK.loops[b[0]], `${id}: ${b[0]}`);
    for (const e of S.events) for (const s of [].concat(e[0])) assert.ok(BANK.sfx[s], `${id}: ${s}`);
  }
  for (const [a, id] of Object.entries(ALIASES)) assert.ok(BANK.sfx[id], a);
  for (const id of Object.keys(SFXDEF)) assert.ok(BANK.sfx[id], id);
  for (const id of CATALOG.sfx) assert.ok(SFXDEF[id], 'no definition for ' + id);
});

test('assets exist and fit the 12 MB budget', () => {
  const files = [...Object.values(BANK.music).flatMap(m => m.f.map(f => 'music/' + f[0])), ...Object.values(BANK.banks).map(b => b.f), ...Object.values(BANK.loops).map(l => l.f)];
  for (const f of files) assert.ok(fs.statSync(path.join(ASSETS, f)).size > 1000, f);
  let total = 0;
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else total += fs.statSync(p).size; } };
  walk(ASSETS);
  assert.ok(total < 12e6, `${total} bytes`);
  assert.ok(fs.existsSync(path.join(ASSETS, 'CREDITS.md')));
});

test('music layers stay in step with their base', () => {
  for (const [id, m] of Object.entries(BANK.music)) {
    assert.ok(m.f.length >= 2, id);
    const base = m.f[0][1], beat = 60 / m.bpm;
    for (const [, len] of m.f) {
      const k = base / len; assert.ok(Math.abs(k - Math.round(k)) < 1e-3, id);
      const bars = len / beat / m.beats; assert.ok(Math.abs(bars - Math.round(bars)) < 1e-2, `${id} ${bars} bars`);
    }
  }
});

test('frequent sounds have several versions', () => {
  for (const id of ['step', 'stepWood', 'stepTile', 'stepMetal', 'stepWater', 'stepGravel', 'punch', 'gunshot']) assert.ok(BANK.sfx[id].v.length >= 3, id);
});

test('looks and materials map to spaces and footsteps', () => {
  for (const l of LOOKS) assert.ok(spaceFor(l) in SPACES, l);
  assert.equal(spaceFor('midnight'), 'frozen'); assert.equal(spaceFor(null), 'none'); assert.equal(spaceFor('constructor'), 'room');
  for (const m of MATERIALS) assert.ok(BANK.sfx[surface(m)], m);
  assert.equal(surface('floorboards'), 'stepWood'); assert.equal(surface('marble'), 'stepTile'); assert.equal(surface('iron'), 'stepMetal');
  assert.equal(surface('asphalt'), 'step'); assert.equal(surface('gravel'), 'stepGravel'); assert.equal(surface('carpet'), 'stepSoft');
});

test('impulse responses are finite, repeatable and decay', () => {
  for (const k of Object.keys(SPACES)) {
    const ir = impulse(k, 16000); if (!ir) continue;
    const d = ir[0]; let head = 0, tail = 0; const q = d.length >> 2;
    for (let i = 0; i < d.length; i++) { assert.ok(Number.isFinite(d[i])); if (i < q) head += d[i] ** 2; else if (i >= 3 * q) tail += d[i] ** 2; }
    assert.ok(head > tail * 10, k);
  }
  assert.deepEqual(impulse('room', 8000)[0], impulse('room', 8000)[0]);
});

test('works without an audio context and ignores nonsense', async () => {
  const a = createAudio({ capture: false });
  a.attach(null); a.music('title', { fade: 1 }); a.ambience('street'); a.intensity(0.5); a.duck(1); a.muffle(0.2); a.reverb('hall');
  a.volumes({ music: 0.5 }); a.listener([1, 2, 3], [0, 0, 1]); a.update(0.016); a.pause(true); a.pause(false);
  assert.equal(a.state().music, 'title'); assert.equal(a.state().ambience, 'street');
  for (const bad of [undefined, null, 'nope', 'constructor', 42, {}]) { a.sfx(bad); a.loop(bad).set({ vol: 1 }); a.loop(bad).stop(); a.music(bad); a.ambience(bad); }
  a.sfx('step', null); a.loop('rain', null).stop(); a.listener(null, null); a.volumes(); a.update();
  await a.preload({ music: ['noir'], sfx: ['step'] }); await a.preload();
  a.stopAll(); assert.equal(a.state().music, null); assert.equal(a.state().loops, 0);
  a.dispose();
});

test('capture records serialisable cues on the game clock', () => {
  const a = createAudio({ capture: true });
  a.music('noir', { fade: 2 }); a.update(1);
  a.sfx('knock', { pos: { x: 1, y: 2, z: 3, isVector3: true }, vol: 0.5 });
  const h = a.loop('tuneHum', { power: 0 });
  for (let i = 0; i < 60; i++) { a.update(1 / 60); h.set({ power: i / 60 }); a.listener([i, 0, 0], [0, 0, 1]); }
  h.set({ vol: 0.3 }); h.set({ power: 1 });
  a.intensity(0.8); a.duck(1); a.muffle(0.5); a.reverb('bath'); a.volumes({ sfx: 0.5 }); a.pause(true); a.pause(false);
  h.stop(0.5); a.ambience('rain'); a.stopAll();
  const c = JSON.parse(JSON.stringify(a.cues()));
  assert.deepEqual(c[0], { t: 0, type: 'music', id: 'noir', o: { fade: 2 } });
  assert.equal(c[1].t, 1); assert.deepEqual(c[1].o.pos, [1, 2, 3]);
  const sets = c.filter(x => x.type === 'set');
  assert.ok(sets.length <= TUNING.captureHz + 2, `${sets.length} sets`);
  assert.equal(sets.at(-1).o.power, 1); assert.equal(sets.at(-1).o.vol, 0.3);
  assert.deepEqual(c.filter(x => x.type === 'listener').at(-1).id, [59, 0, 0]);
  for (const t of ['loop', 'stop', 'intensity', 'duck', 'muffle', 'reverb', 'volumes', 'pause', 'ambience', 'stopAll']) assert.ok(c.some(x => x.type === t), t);
  for (let i = 1; i < c.length; i++) assert.ok(c[i].t >= c[i - 1].t);
});

test('a moving city is voiced, and the same way every time', () => {
  const run = () => {
    const a = createAudio({ capture: true }), city = new City({ grid: { cols: 3, rows: 3 } });
    a.listener([29, 1.6, 29], [0, 0, 1]); a.city(city);
    city.list.slice(0, 6).forEach((b, i) => city.to(b, i % 2 ? { h: b.h + 20 } : { twist: 1 }, 4));
    for (let i = 0; i < 60 * 16; i++) { city.update(1 / 60); a.update(1 / 60); }
    return a.cues();
  };
  const c = run();
  const loops = c.filter(x => x.type === 'loop');
  assert.ok(loops.some(x => x.id === 'city')); assert.ok(loops.some(x => x.id === 'grind' || x.id === 'strain'));
  assert.ok(c.some(x => x.type === 'sfx'));
  assert.equal(c.filter(x => x.type === 'stop').length, loops.length, 'every loop ends');
  assert.deepEqual(run(), c);
});

test('captions reach the listener even with no sound', () => {
  const got = []; const a = createAudio({ onCaption: c => got.push(c) });
  a.sfx('phoneRing', { pos: [1, 0, 0] }); a.sfx('step');
  assert.equal(got.length, 1); assert.equal(got[0].id, 'phoneRing'); assert.ok(got[0].text);
});

test('toWav writes a stereo header', () => {
  const d = [new Float32Array(10).fill(0.5), new Float32Array(10).fill(-0.5)];
  const w = toWav({ length: 10, numberOfChannels: 2, sampleRate: 48000, getChannelData: i => d[i] });
  assert.equal(w.length, 84); assert.equal(String.fromCharCode(...w.subarray(0, 4)), 'RIFF');
});

test('sounds fit the moment they are heard in', async () => {
  const { inContext, yields } = await import('../../../games/dark-city/js/audio/defs.js');
  assert.equal(inContext('clockTick', {}, { amb: 'underworld' }), 'clockTickBig');
  assert.equal(inContext('clockTick', {}, { amb: 'room' }), 'clockTick');
  assert.equal(inContext('splash', { vol: 0.3 }, { rowing: true }), 'oar');
  assert.equal(inContext('uiMove', { rate: 1.12 }, { music: 'accordion' }), 'beatAcc');
  assert.equal(inContext('uiMove', { rate: 1 }, { music: 'club' }), 'uiMove');
  assert.ok(yields('hall', 'space')); assert.ok(!yields('hall', 'office'));
});

test('every sound the chapters ask for exists', async () => {
  const { record, chapters } = await import('./playthrough.mjs');
  const A = createAudio(), missing = new Set();
  for (const id of chapters) for (const c of record(id).cues) if (['sfx', 'music', 'ambience', 'loop'].includes(c.type) && c.id !== 'silence' && !A.has(c.id)) missing.add(`${id}:${c.id}`);
  assert.deepEqual([...missing], []);
});
