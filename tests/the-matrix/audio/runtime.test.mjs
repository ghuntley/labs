// Behaviour of the audio runtime against a stand-in Web Audio context.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudio, MIX, REVERBS } from '../../../games/the-matrix/audio/index.js';
import { reverbFor, impulse } from '../../../games/the-matrix/audio/space.js';
import { fakeContext, fakeCodec, downstream } from './fake-audio.mjs';
import { createStream } from '../../../games/the-matrix/audio/stream.js';
import { resampler, RATE } from '../../../games/the-matrix/audio/codec.js';

const env = '0'.repeat(6) + 'v'.repeat(40) + '0'.repeat(14);
const bank = {
  files: ['sfx/sfx.ogg'],
  sfx: { punch: [[0, 0, 0.3], [0, 1, 0.3]], pistol: [[0, 2, 0.5]], ui_ok: [[0, 3, 0.2]], step: [[0, 4, 0.2]], step_wood: [[0, 5, 0.2]], step_run: [[0, 6, 0.2]],
    phone_ring: [[0, 7, 1.3]], phone_pickup: [[0, 9, 0.4]], slow_in: [[0, 10, 1.5]], slow_out: [[0, 12, 1]], bullet_slow: [[0, 13, 2]], hurt: [[0, 15, 0.5]], hurt_f: [[0, 16, 0.5]],
    explosion: [[0, 17, 2]], loop_fire: [[0, 20, 4]], impact_metal: [[0, 25, 0.3]], radio_click: [[0, 26, 0.05]], emp: [[0, 27, 4]], lightning_rifle: [[0, 32, 1]], shell: [[0, 34, 0.5]], typing: [[0, 35, 1.6]], bullets_drop: [[0, 37, 0.8]], loop_steam: [[0, 38, 4]] },
  music: { title: { len: 30, bar: 2, layers: [0.25, 30.75] }, chase: { len: 20, bar: 2, layers: [0.25] }, sorrow: { len: 20, bar: 4, layers: [0.25], lo: 0.2, hi: 0.7, swell: 6 }, ship: { len: 20, bar: 2, layers: [0.25, 20.75], lo: 0.2, hi: 0.5 } },
  amb: { rain: { off: 0.25, len: 20 }, ship: { off: 0.25, len: 20 } },
  voice: { trace: 2, barks: 1 },
};
const packs = { 'voice/trace.json': { hz: 30, lines: { 'a.1': [0.1, 2, env, 'A'.repeat(30)], 'a.2': [3, 2, env, 'O'.repeat(30)] } },
  'voice/barks.json': { hz: 30, lines: { 'cop.alert.1': [0.1, 2, env, 'E'.repeat(30)] } } };
const assets = { url: p => 'http://x/' + p, buffer: async p => new TextEncoder().encode(p).buffer, json: async p => packs[p.replace('assets/audio/', '')] };
const tick = () => new Promise(r => setTimeout(r, 0));

async function setup(g = null) {
  const A = createAudio({ assets, bank, codec: fakeCodec(), game: () => g }), ctx = fakeContext(RATE);
  A.attach(ctx, ctx.destination); await A.loadChapter('trace'); await tick();
  const run = async sec => { for (let t = 0; t < sec; t += 0.05) { ctx.advance(0.05); A.update(0.05, { pos: [0, 1.6, 0], fwd: [0, 0, 1] }, { scale: g?.scale ?? 1 }); } await tick(); };
  await run(0.05);
  return { A, ctx, run };
}
const find = (s, kind) => [...downstream(s)].find(n => n.kind === kind);

test('every contract method exists and is safe without a context', async () => {
  const A = createAudio({ assets, bank, codec: fakeCodec() });
  for (const m of 'attach setVolumes loadChapter unloadChapter voiceDur mouth say stopVoice sfx music intensity ambience update pause stopAll locate'.split(' ')) assert.equal(typeof A[m], 'function', m);
  A.setVolumes({ master: 0.5 }); A.sfx('punch'); A.music('title'); A.intensity(1); A.ambience('rain'); A.say('trace', { id: 'a.1' }); A.update(0.016, { pos: [0, 0, 0], fwd: [0, 0, 1] }, { scale: 1 });
  A.pause(true); A.pause(false); A.stopVoice(); A.stopAll();
  assert.equal(A.voiceDur('trace', 'a.1'), 0); assert.equal(A.mouth(null), null); assert.equal(A.locate('voice', 'a.1', 'trace'), null);
});

test('music requested before the first gesture starts on attach', async () => {
  const A = createAudio({ assets, bank, codec: fakeCodec() }), ctx = fakeContext(RATE);
  A.music('title', { level: 0.5 }); A.attach(ctx, ctx.destination); await tick(); await tick();
  assert.equal(A.state.playing, 'title');
  const L = ctx.live(); assert.equal(L.length, 2); assert.deepEqual(L.map(s => s.off), [0.25, 30.75]); assert.equal(L[0].t, L[1].t, 'layers start together');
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
  const n0 = ctx.sources.length; A.music('title', { level: 0.5 }); await tick(); await tick(); assert.equal(ctx.sources.length, n0, 'same cue keeps playing');
  A.music('chase', { fade: 0.5 }); await run(0.1); await run(2);
  assert.equal(A.state.playing, 'chase'); assert.ok(ctx.live().length && ctx.live().every(s => s.file.includes('chase')));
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
  A.ambience('ship'); await run(0.1); await new Promise(r => setTimeout(r, 50)); await run(2);
  assert.equal(A.state.ambience, 'ship'); assert.equal(A.state.reverb, 'metal');
  assert.ok(ctx.sources.filter(s => s.off === 5).length >= 2, 'footsteps');
  const fire = ctx.sources.find(s => s.off >= 20 && s.off < 24); assert.ok(fire?.loop);
  g.emitters.clear(); await run(1); assert.ok(fire.ended);
  A.reverb('cave'); await run(0.1); assert.equal(A.state.reverb, 'cave');
  A.reverb(null); await run(0.1); assert.equal(A.state.reverb, 'metal');
  A.stopAll(); await run(1); assert.ok(!ctx.live().some(s => s.file.includes('amb')));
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

test('only the lines about to play are decoded, and caches stay bounded', async () => {
  const lines = {}; for (let i = 0; i < 40; i++) lines['l.' + i] = [i * 4, 3.5, env, 'A'];
  const pk = { ...packs, 'voice/big.json': { hz: 30, lines } };
  const codec = fakeCodec(), A = createAudio({ assets: { ...assets, json: async p => pk[p.replace('assets/audio/', '')] }, bank: { ...bank, voice: { big: 40 } }, codec, mobile: true }), ctx = fakeContext(RATE);
  A.attach(ctx, ctx.destination); await A.loadChapter('big'); await new Promise(r => setTimeout(r, 80));
  assert.equal(A.voiceDur('big', 'l.39'), 3.5);
  assert.ok(codec.decoded < 40, `decoded ${codec.decoded}s of 140s up front`);
  for (let i = 0; i < 20; i++) {
    A.say('big', { id: 'l.' + i, t: 0 }); ctx.advance(0.1); await new Promise(r => setTimeout(r, 25));
    assert.ok(A.state.speaking, 'line ' + i); assert.equal(ctx.live().find(s => s.file.includes('big')).off, i * 4);
    assert.ok(A.state.pcmMB.voice <= MIX.memMobile.voiceMB + 0.01);
  }
  A.unloadChapter('big'); assert.equal(A.state.pcmMB.voice, 0);
  A.dispose();
});

test('music streams gaplessly around its loop without update()', async () => {
  const A = createAudio({ assets, bank, codec: fakeCodec() }), ctx = fakeContext(RATE);
  A.attach(ctx, ctx.destination); A.music('chase'); await tick(); await tick();
  for (let i = 0; i < 24; i++) { ctx.advance(1); await new Promise(r => setTimeout(r, MIX.pulseMs + 10)); assert.ok(A.state.pcmMB.stream < 3); }
  const S = ctx.sources; assert.ok(S.length > 22, 'kept streaming past the loop end');
  for (let i = 1; i < S.length; i++) assert.ok(Math.abs(S[i].t - (S[i - 1].t + S[i - 1].dur)) < 1e-6, 'no gap');
  assert.equal(A.state.late, 0); A.dispose();
});

test('streamed and resampled audio is continuous across chunks and loops', () => {
  const len = 30000, wave = i => Math.sin(2 * Math.PI * 100 * (i % len) / len);
  const codec = { cursor: (S, at) => { let p = at; return { close() {}, read(o, off, n) { for (let i = 0; i < n; i++) o[0][off + i] = wave(p++ - 1000); return n; } }; } };
  for (const rate of [48000, 44100]) {
    const ctx = fakeContext(rate), st = createStream(ctx, codec, { ch: 1 }, { layers: [1000 / RATE], len: len / RATE, offset: 0.1, dest: [ctx.destination], ahead: 3, chunk: 0.4 });
    st.pump(true);
    const y = ctx.sources.flatMap(s => [...s.buffer.getChannelData(0)]);
    let worst = 0; for (let i = 200; i < y.length; i++) worst = Math.max(worst, Math.abs(y[i] - Math.sin(2 * Math.PI * 100 * (i / rate + 0.1) * RATE / len)));
    assert.ok(worst < 0.01, `${rate}: ${worst}`);
    ctx.advance(10); st.pump(); assert.equal(st.late, 1, 'recovers from a stall');
    st.stop(); ctx.advance(0); assert.equal(ctx.live().length, 0);
  }
  const same = n => [new Float32Array(n)]; assert.equal(resampler(same, 1, 48000, 48000), same);
});

test('interruptions hold sound back and dialogue rejoins in sync', async () => {
  const { A, ctx, run } = await setup();
  const l = { id: 'a.1', t: 0 }; A.say('trace', l); await run(0.3); l.t = 0.3;
  ctx.state = 'interrupted';
  const n = ctx.sources.length; A.sfx('punch'); assert.equal(ctx.sources.length, n, 'nothing queues up while interrupted');
  ctx.resume = async () => {};
  await new Promise(r => setTimeout(r, MIX.pulseMs * 2));
  l.t = 1.2; ctx.state = 'running';
  await new Promise(r => setTimeout(r, MIX.pulseMs * 2));
  ctx.advance(0.1); assert.equal(A.state.resumes, 1); assert.ok(Math.abs(ctx.live()[0].off - 1.3) < 0.01, 'rejoined at the subtitle position');
  A.dispose();
});

test('each cue maps intensity over its own range', async () => {
  const { A, ctx, run } = await setup();
  A.music('ship', { level: 0.5 }); await run(0.1); assert.equal(A.state.mix, 1);
  A.music('sorrow', { level: 0.2, fade: 0.1 }); await run(0.1); await run(0.5);
  const g = ctx.live().find(s => s.file.includes('sorrow')).out[0].gain; assert.ok(Math.abs(g.value - 0.5) < 0.01);
  A.intensity(0.7); assert.equal(g.value, 1);
});

test('mashed sounds carry on, dropped rounds clatter, loops end with their beat', async () => {
  const hero = { cast: 'trinity', pos: [0, 0, 2] };
  const g = { actors: new Map([['t', hero]]), player: hero, state: 'play', gen: 1, combat: { bullets: [{ dropped: true, pos: [1, 0, 3] }] } };
  const { A, ctx, run } = await setup(g);
  for (let i = 0; i < 8; i++) { A.sfx('typing'); ctx.advance(0.1); }
  assert.equal(ctx.sources.length, 1);
  A.sfx('hurt'); assert.equal(ctx.sources.at(-1).off, 16, 'an unplaced cry is the hero\'s');
  A.sfx('shell', { pos: [1, 0, 3], vol: 0.7 }); assert.equal(ctx.sources.at(-1).off, 37);
  A.sfx('pistol', { loop: true, id: 'l' }); const s = ctx.sources.at(-1);
  await run(0.2); assert.ok(!s.ended); g.gen = 2; await run(0.6); assert.ok(s.ended);
});

test('only the nearest emitters sound', async () => {
  const emitters = new Map([60, 50, 40, 30, 3, 4, 5].map((d, i) => [i, { name: 'steam', o: { pos: [0, 1.6, d] } }]));
  emitters.set(9, { name: 'steam', o: { pos: [0, 1.6, 1], scale: 0.2 } });
  const g = { actors: new Map(), state: 'play', emitters };
  const { ctx, run } = await setup(g);
  await new Promise(r => setTimeout(r, 50)); await run(0.5);
  const L = ctx.live().filter(s => s.loop); assert.equal(L.length, MIX.maxEmitterLoops);
  assert.ok(L.every(s => s.out[0].gain.value > 0.1), 'the near ones');
});

test('actors steered by script get footsteps only on the floor', async () => {
  const run = { pos: [0, 0, 1], visible: true, mode: 'fixed', speed: 5, base: 'idle' }, rider = { pos: [0, 3, 1], visible: true, mode: 'fixed', speed: 5, base: 'idle' };
  const g = { actors: new Map([['r', rider]]), state: 'play', world: { ground: () => ({ y: 0, mat: 'concrete' }) } };
  const { ctx, run: go } = await setup(g);
  await go(1); assert.equal(ctx.sources.length, 0);
  g.actors.set('a', run); await go(1); assert.ok(ctx.sources.some(s => s.off === 6));
});
