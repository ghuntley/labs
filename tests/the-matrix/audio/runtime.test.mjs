// Behaviour of the audio runtime against a stand-in Web Audio context.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudio, MIX, REVERBS } from '../../../games/the-matrix/audio/index.js';
import { reverbFor, impulse } from '../../../games/the-matrix/audio/space.js';
import { fakeContext, downstream } from './fake-audio.mjs';

const env = '0'.repeat(6) + 'v'.repeat(40) + '0'.repeat(14);
const bank = {
  files: ['sfx/sfx.ogg'],
  sfx: { punch: [[0, 0, 0.3], [0, 1, 0.3]], pistol: [[0, 2, 0.5]], ui_ok: [[0, 3, 0.2]], step: [[0, 4, 0.2]], step_wood: [[0, 5, 0.2]], step_run: [[0, 6, 0.2]],
    phone_ring: [[0, 7, 1.3]], phone_pickup: [[0, 9, 0.4]], slow_in: [[0, 10, 1.5]], slow_out: [[0, 12, 1]], bullet_slow: [[0, 13, 2]], hurt: [[0, 15, 0.5]], hurt_f: [[0, 16, 0.5]],
    explosion: [[0, 17, 2]], loop_fire: [[0, 20, 4]], impact_metal: [[0, 25, 0.3]], radio_click: [[0, 26, 0.05]], emp: [[0, 27, 4]], lightning_rifle: [[0, 32, 1]], shell: [[0, 34, 0.5]] },
  music: { title: { len: 30, bar: 2, layers: [0.25, 30.75] }, chase: { len: 20, bar: 2, layers: [0.25] } },
  amb: { rain: { off: 0.25, len: 20 }, ship: { off: 0.25, len: 20 } },
  voice: { trace: 2, barks: 1 },
};
const packs = { 'voice/trace.json': { hz: 30, lines: { 'a.1': [0.1, 2, env, 'A'.repeat(30)], 'a.2': [3, 2, env, 'O'.repeat(30)] } },
  'voice/barks.json': { hz: 30, lines: { 'cop.alert.1': [0.1, 2, env, 'E'.repeat(30)] } } };
const assets = { url: p => 'http://x/' + p, buffer: async p => new TextEncoder().encode(p).buffer, json: async p => packs[p.replace('assets/audio/', '')] };
const tick = () => new Promise(r => setTimeout(r, 0));

async function setup(g = null) {
  const A = createAudio({ assets, bank, game: () => g }), ctx = fakeContext();
  A.attach(ctx, ctx.destination); await A.loadChapter('trace'); await tick();
  const run = async sec => { for (let t = 0; t < sec; t += 0.05) { ctx.advance(0.05); A.update(0.05, { pos: [0, 1.6, 0], fwd: [0, 0, 1] }, { scale: g?.scale ?? 1 }); } await tick(); };
  await run(0.05);
  return { A, ctx, run };
}
const find = (s, kind) => [...downstream(s)].find(n => n.kind === kind);

test('every contract method exists and is safe without a context', async () => {
  const A = createAudio({ assets, bank });
  for (const m of 'attach setVolumes loadChapter unloadChapter voiceDur mouth say stopVoice sfx music intensity ambience update pause stopAll locate'.split(' ')) assert.equal(typeof A[m], 'function', m);
  A.setVolumes({ master: 0.5 }); A.sfx('punch'); A.music('title'); A.intensity(1); A.ambience('rain'); A.say('trace', { id: 'a.1' }); A.update(0.016, { pos: [0, 0, 0], fwd: [0, 0, 1] }, { scale: 1 });
  A.pause(true); A.pause(false); A.stopVoice(); A.stopAll();
  assert.equal(A.voiceDur('trace', 'a.1'), 0); assert.equal(A.mouth(null), null); assert.equal(A.locate('voice', 'a.1', 'trace'), null);
});

test('music requested before the first gesture starts on attach', async () => {
  const A = createAudio({ assets, bank }), ctx = fakeContext();
  A.music('title', { level: 0.5 }); A.attach(ctx, ctx.destination); await tick(); await tick();
  assert.equal(A.state.playing, 'title');
  const L = ctx.live(); assert.equal(L.length, 2); assert.ok(L.every(s => s.loop)); assert.equal(L[0].t, L[1].t, 'layers start together');
});

test('dialogue plays, moves the mouth, ducks the music and stops', async () => {
  const { A, ctx, run } = await setup();
  assert.equal(A.voiceDur('trace', 'a.1'), 2); assert.equal(A.voiceDur('trace', 'nope'), 0);
  const l = { id: 'a.1', t: 0 }; A.say('trace', l);
  const s = ctx.live()[0]; assert.equal(s.off, 0.1); assert.equal(s.dur, 2);
  await run(0.6); l.t = 0.6;
  assert.ok(A.mouth(l) > 0.9); assert.equal(l.viseme, 'A'); assert.equal(A.viseme(l), 'A');
  assert.ok(A.state.duck < 0.6, 'music ducks');
  A.stopVoice(l); await run(0.2);
  assert.ok(s.ended); assert.equal(A.state.line, null);
  await run(1); assert.equal(A.state.duck, 1);
});

test('the phone filter follows line.radio', async () => {
  const { A, ctx } = await setup();
  A.say('trace', { id: 'a.1', t: 0, radio: true });
  assert.ok(find(ctx.sources[0], 'shaper')); assert.ok(A.state.radio);
  A.stopVoice(); ctx.advance(1);
  A.say('trace', { id: 'a.1', t: 0 });
  assert.ok(!find(ctx.live()[0], 'shaper'));
});

test('barks use their own channel and yield to dialogue', async () => {
  const { A, ctx, run } = await setup();
  assert.equal(A.voiceDur('barks', 'cop.alert.1'), 2);
  const b = { id: 'cop.alert.1', t: 0, bark: true, chapter: 'barks', actorRef: { pos: [3, 0, 3] } };
  A.say('barks', b); await run(0.5);
  assert.equal(A.state.barks, 1); assert.ok(A.mouth(b) > 0.5); assert.equal(b.viseme, 'E');
  A.say('trace', { id: 'a.1', t: 0 }); await run(0.3);
  assert.equal(A.state.barks, 0); assert.equal(ctx.live().length, 1);
  A.stopVoice(b); assert.equal(A.state.line, 'a.1');
});

test('pausing holds a line and resumes it where it stopped', async () => {
  const { A, ctx, run } = await setup();
  const l = { id: 'a.1', t: 0 }; A.say('trace', l); await run(0.5);
  A.pause(true); ctx.advance(5);
  assert.equal(ctx.live().length, 0); assert.ok(A.mouth(l) > 0.5);
  A.sfx('punch'); assert.equal(ctx.live().length, 0);
  A.sfx('ui_ok'); assert.equal(ctx.live().length, 1, 'menus still click');
  ctx.advance(1); A.pause(false);
  assert.ok(Math.abs(ctx.live()[0].off - 0.6) < 0.06);
});

test('effects are placed in space', async () => {
  const { A, ctx } = await setup();
  A.sfx('punch', { pos: [-4, 1.6, 2] }); ctx.advance(0.1);   // facing +Z, -X is on the right
  A.sfx('pistol', { pos: [4, 1.6, 2] });
  A.sfx('explosion', { pos: [0, 1.6, 60] });
  A.sfx('shell', { pos: [0, 0, 500] });
  const [r, l, far] = ctx.sources;
  assert.equal(ctx.sources.length, 3, 'inaudible sounds are skipped');
  assert.ok(find(r, 'pan').pan.value > 0.3); assert.ok(find(l, 'pan').pan.value < -0.3);
  assert.ok(far.out[0].gain.value < r.out[0].gain.value);
});

test('voices are limited and variants do not repeat', async () => {
  const { A, ctx } = await setup();
  for (let i = 0; i < 12; i++) { A.sfx('punch'); ctx.advance(0.03); }
  assert.ok(A.state.voices <= 4);
  for (let i = 1; i < ctx.sources.length; i++) assert.notEqual(ctx.sources[i].off, ctx.sources[i - 1].off);
  A.sfx('pistol'); A.sfx('pistol'); assert.equal(A.state.dropped, 1);
  A.sfx('nonexistent'); assert.deepEqual(A.state.missing, ['nonexistent']);
});

test('variants follow surface and speaker', async () => {
  const g = { actors: new Map([['t', { cast: 'trinity', pos: [2, 0, 2] }]]), state: 'play' };
  const { A, ctx } = await setup(g);
  A.sfx('step', { surface: 'wood' }); A.sfx('hurt', { pos: [2, 0, 2] }); A.sfx('impact', { surface: 'metal' }); A.sfx('emp', { vol: 0.4, rate: 1.4 });
  assert.deepEqual(ctx.sources.map(s => s.off), [5, 16, 25, 32]);
});

test('picking up cuts the ring; loops stop on request', async () => {
  const { A, ctx } = await setup();
  A.sfx('phone_ring'); ctx.advance(0.3); A.sfx('phone_pickup'); ctx.advance(0.2);
  assert.ok(ctx.sources[0].ended);
  const h = A.sfx('pistol', { loop: true, id: 'x' }); const s = ctx.sources.at(-1); assert.ok(s.loop);
  h.stop(); ctx.advance(1); assert.ok(s.ended);
});

test('intensity crossfades music layers and cues change cleanly', async () => {
  const { A, ctx, run } = await setup();
  A.music('title', { level: 0 }); await run(0.1);
  const up = ctx.live()[1].out[0].gain; assert.equal(up.value, 0);
  A.intensity(1); assert.equal(up.value, 1); assert.equal(A.state.mix, 1);
  A.music('title', { level: 0.5 }); assert.equal(ctx.sources.length, 2, 'same cue keeps playing');
  A.music('chase', { fade: 0.5 }); await run(0.1); await run(2);
  assert.equal(A.state.playing, 'chase'); assert.equal(ctx.live().length, 1);
  A.music('none', { fade: 0.2 }); await run(0.5); assert.equal(ctx.live().length, 0);
});

test('slow motion lowers pitch and muffles the world', async () => {
  const g = { actors: new Map(), state: 'play', scale: 1, scaleTarget: 1 };
  const { A, ctx, run } = await setup(g);
  A.sfx('explosion'); const s = ctx.sources[0], r0 = s.playbackRate.value;
  g.scale = g.scaleTarget = 0.2; await run(0.9);
  assert.ok(s.playbackRate.value < r0 * 0.7); assert.ok(find(s, 'filter').frequency.value < 3000);
  assert.ok(ctx.sources.some(x => x.off === 10), 'slow-in cue');
  g.scale = g.scaleTarget = 1; await run(0.6);
  assert.equal(A.state.slow, 0); assert.ok(Math.abs(s.playbackRate.value - r0) < 1e-6);
  assert.ok(ctx.sources.some(x => x.off === 12), 'slow-out cue');
});

test('ambience, reverb, footsteps and emitters follow the world', async () => {
  const hero = { pos: [0, 0, 1], visible: true, mode: 'ground', grounded: true, speed: 1.5, surface: 'wood' };
  const g = { actors: new Map([['h', hero]]), player: hero, state: 'play', setId: 's', setDef: { env: { interior: true } }, emitters: new Map([[1, { name: 'fire', o: { pos: [2, 0, 2] } }]]) };
  const { A, ctx, run } = await setup(g);
  A.ambience('ship'); await run(2);
  assert.equal(A.state.ambience, 'ship'); assert.equal(A.state.reverb, 'metal');
  assert.ok(ctx.sources.filter(s => s.off === 5).length >= 2, 'footsteps');
  const fire = ctx.sources.find(s => s.off >= 20 && s.off < 24); assert.ok(fire?.loop);
  g.emitters.clear(); await run(1); assert.ok(fire.ended);
  A.reverb('cave'); await run(0.1); assert.equal(A.state.reverb, 'cave');
  A.reverb(null); await run(0.1); assert.equal(A.state.reverb, 'metal');
  A.stopAll(); await run(1); assert.ok(!ctx.live().some(s => s.loop && s.buffer.name.includes('amb')));
});

test('volumes reach their buses', async () => {
  const { A, ctx } = await setup();
  A.setVolumes({ master: 0.5, music: 0, sfx: 2, voice: NaN });
  assert.deepEqual(A.state.volumes, { master: 0.5, music: 0, sfx: 1, voice: 1 });
  assert.ok(A.output.gain.value < 0.5 && A.output.gain.value > 0);
  A.music('chase'); await tick(); await tick();
  assert.ok([...downstream(ctx.live()[0])].some(n => n.kind === 'gain' && n.gain.value === 0));
});

test('locate and mixdown resolve clips for offline mixing', async () => {
  const A = createAudio({ assets, bank, capture: true });
  await A.loadChapter('trace');
  const v = A.locate('voice', 'a.2', 'trace'); assert.equal(v.start, 3); assert.equal(v.dur, 2); assert.match(v.url, /voice\/trace\.ogg$/);
  assert.equal(A.locate('sfx', 'pistol').start, 2); assert.equal(A.locate('music', 'title').layers.length, 2); assert.equal(A.locate('ambience', 'rain').loop, true);
  assert.equal(A.locate('sfx', 'nope'), null);
  const clips = await A.mixdown([{ t: 0, type: 'music', name: 'title', level: 1 }, { t: 1, type: 'line', name: 'a.1', chapter: 'trace' }, { t: 2, type: 'lineEnd', name: 'a.1' },
    { t: 3, type: 'sfx', name: 'punch', o: {} }], 10);
  assert.equal(clips.length, 4); assert.ok(Math.abs(clips.find(c => c.kind === 'voice').dur - 1.05) < 1e-6);
});

test('reverbs are finite, normalised and chosen sensibly', () => {
  const ctx = fakeContext(8000);
  for (const n in REVERBS) { const d = impulse(ctx, n).getChannelData(0); let e = 0; for (const x of d) e += x * x; assert.ok(e > 0.8 && e < 1.01, n); }
  assert.equal(reverbFor({ env: { reverb: 'shaft' } }).name, 'shaft');
  assert.equal(reverbFor({ env: { interior: true } }, 'rain').name, 'room');
  assert.equal(reverbFor({ env: {} }, 'city_day').name, 'outdoor');
  assert.equal(reverbFor({ env: { reverb: 0.5 } }, 'subway').wet, 0.25);
  assert.ok(MIX.duckMusicDb < 0);
});
