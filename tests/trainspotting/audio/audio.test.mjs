// node --test tests/trainspotting/audio/audio.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync, readFileSync } from 'node:fs';

const root = new URL('../../../games/trainspotting/', import.meta.url);
const mod = p => import(new URL('js/' + p, root).href);
const { MUSIC, SFX, AMBIENCE } = await mod('core/cues.js');
const { TRACKS, TEMPO, LAYERS, SAMPLES, LOOPS, CUTS } = await mod('audio/tracks.js');
const { shape, lockOffset, placeOf, floorOf, PLACE, CAPTIONS } = await mod('audio/sound.js');
const { A } = await mod('audio/tuning.js');
const { BPM } = await mod('play/tuning.js');
const has = f => existsSync(new URL('assets/' + f, root));
const size = d => readdirSync(new URL(`assets/${d}/`, root)).reduce((n, f) => n + statSync(new URL(`assets/${d}/${f}`, root)).size, 0);

test('every promised cue, effect and bed exists', () => {
  for (const n of MUSIC) { assert.ok(TRACKS[n] > 20, n); assert.ok(has(`music/${n}.mp3`), n); }
  for (const n in LAYERS) assert.ok(TRACKS[n] && has(`music/${n}-hi.mp3`), n);
  for (const n of SFX) { assert.ok(SAMPLES.includes(n), n); assert.ok(has(`sfx/${n}.mp3`), n); }
  for (const n of AMBIENCE) if (n !== 'quiet') { assert.ok(LOOPS[n] > 10, n); assert.ok(has(`sfx/amb-${n}.mp3`), n); }
  for (const n in CAPTIONS) assert.ok(SAMPLES.includes(n), n);
});

test('the score keeps near its budget and its tempo matches the rhythm games', () => {
  assert.ok(size('music') < 9.5e6, `music is ${size('music')}`);
  for (const n in BPM) {
    assert.equal(TEMPO[n], BPM[n], n);
    const beats = TRACKS[n] * TEMPO[n] / 60; assert.ok(Math.abs(beats - Math.round(beats)) < 0.01, `${n} loops on a beat`);
  }
});

test('effect variants do not overlap', () => {
  for (const n of SAMPLES) {
    let end = 0; assert.ok(CUTS[n].length, n);
    for (const [at, len] of CUTS[n]) { assert.ok(at >= end && len > 0.02, n); end = at + len; }
  }
});

test('intensity opens the score up and brings in its layer', () => {
  const lo = shape(0.1, true), mid = shape(0.5, true), hi = shape(1, true);
  assert.ok(lo.gain < mid.gain && mid.gain < hi.gain);
  assert.ok(lo.tone < mid.tone); assert.equal(mid.gain, 1); assert.equal(mid.tone, A.openToneHz);
  assert.equal(mid.layer, 0); assert.equal(hi.layer, 1); assert.equal(shape(1, false).layer, 0);
  assert.deepEqual(shape(7, true), hi);
});

test('locking puts a music beat on the game beat', () => {
  for (const [pos, now, beat] of [[3.1, 0.2, 1.6], [47.9, 5, 1.6], [0.05, 0, 2.2], [12.34, 9.87, 1.6]]) {
    const { drift, to } = lockOffset(pos, 48, 0.5, now, beat);
    assert.ok(Math.abs(drift) <= 0.25 + 1e-9 && to >= 0 && to < 48);
    const at = (to + (beat - now)) / 0.5; assert.ok(Math.abs(at - Math.round(at)) < 1e-6);
  }
});

test('every set has a bed and a floor', () => {
  const d = (set, o = {}) => ({ sc: { set }, w: { indoor: !!JSON.parse(readFileSync(new URL(`assets/layouts/${set}.json`, root))).in }, me: { gait: 'walk' }, lookName: 'day', ...o });
  for (const f of readdirSync(new URL('assets/layouts/', root))) {
    const set = f.replace('.json', ''), g = d(set);
    assert.ok(LOOPS[placeOf(g)], set); assert.ok(SAMPLES.includes(floorOf(g)), set);
  }
  for (const s in PLACE) assert.ok(LOOPS[PLACE[s]], s);
  assert.equal(placeOf(d('leith', { ambName: 'quiet' })), 'quiet');
  assert.equal(placeOf(d('leith', { lookName: 'rain' })), 'rain');
  assert.equal(floorOf(d('leith', { me: { gait: 'sneak' } })), 'stepsneak');
});

test('grave moments get no jingle', async () => {
  const { Sound } = await mod('audio/sound.js');
  const at = (id, want, o = {}, mood = want) => ({ d: { ch: { id }, sc: o, musicName: want }, want, mood });
  const grave = (s, end) => Sound.prototype.grave.call(s, end);
  assert.equal(grave(at('chase', 'chase')), false);
  assert.equal(grave(at('overdose', 'tense')), true);
  assert.equal(grave(at('swanney', null, {}, 'numb')), true);
  assert.equal(grave(at('funeral', 'tense')), false); assert.equal(grave(at('funeral', 'tense'), true), true);
  assert.equal(grave(at('overdose', 'tense', { solemn: false })), false);
});

test('the music follows rhythm games, the finale walk among them', async () => {
  const { keepsBeat } = await mod('audio/sound.js');
  class Stride { static id = 'stride'; }
  assert.ok(keepsBeat({ name: 'dance' }) && keepsBeat({ name: 'rhythm' }) && keepsBeat({ name: 'stride' }) && keepsBeat(new Stride()));
  assert.ok(!keepsBeat({ name: 'chase' }) && !keepsBeat(null));
});

test('phones keep fewer loops and decode rarer effects on demand', async () => {
  const { Sound } = await mod('audio/sound.js');
  const { isLean, CORE, Shelf, effectsIn } = await mod('audio/lean.js');
  assert.ok(isLean({ userAgent: 'iPhone' }, {})); assert.ok(isLean({ userAgent: 'x' }, { matchMedia: () => ({ matches: true }) }));
  assert.ok(!isLean({ userAgent: 'x', deviceMemory: 8 }, { matchMedia: () => ({ matches: false }) }));

  const c = { decodeAudioData: (b, ok) => ok({}) };
  const S = { c, lean: true, bufs: {}, kept: {}, bytes: async () => new ArrayBuffer(4), load: Sound.prototype.load };
  for (const n of ['chase', 'club', 'rave']) { await S.load(`music/${n}.mp3`); await S.load(`music/${n}-hi.mp3`); }
  for (const n of ['pub', 'rain']) await S.load(`sfx/amb-${n}.mp3`);
  assert.deepEqual(Object.keys(S.bufs).sort(), ['music/club-hi.mp3', 'music/club.mp3', 'music/rave-hi.mp3', 'music/rave.mp3', 'sfx/amb-rain.mp3']);
  S.bytes = async () => { throw new Error('offline'); };
  assert.ok(await S.load('music/chase.mp3'), 'a dropped loop returns from its compressed copy');

  const samples = {}, shelf = new Shelf(samples, async () => new ArrayBuffer(4), async () => ({ duration: 4 }), 10);
  await shelf.want('ui'); await shelf.want('siren'); await shelf.want('flush'); shelf.touch('siren'); await shelf.want('vcr');
  assert.ok(CORE.has('ui') && samples.ui && samples.siren && samples.vcr && !samples.flush);
  assert.equal(await shelf.want('nonsense'), null);

  class Game1 { tick() { this.g.sfx('clack'); } }
  const found = effectsIn({ *run(g) { g.sfx('siren'); yield g.play('pool'); } }, { pool: Game1 });
  assert.deepEqual([...found].sort(), ['clack', 'siren']);
});
