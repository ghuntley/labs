import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync, readFileSync, existsSync } from 'node:fs';
import { MUSIC, SFX, AMBIENCE } from '../../../games/spaceballs/js/core/vocab.js';
import { ON } from '../../../games/spaceballs/js/core/tuning.js';
import { extra, HELD_SOUNDS } from '../../../games/spaceballs/js/audio/ids.js';
import { MUSIC_BANK, FX_BANK, LOOP_BANK, AMB_BANK, BAND_BANK } from '../../../games/spaceballs/js/audio/bank.js';
import { GROOVES, DRIVE, grooveStep, driveStep, swingOf } from '../../../games/spaceballs/js/audio/band.js';
import { Sound } from '../../../games/spaceballs/js/audio/index.js';
import { GROOVES as STYLES } from '../../../games/spaceballs/js/play/rhythm.js';

const A = f => new URL(`../../../games/spaceballs/assets/audio/${f}`, import.meta.url);

test('every promised sound exists', () => {
  for (const m of MUSIC) if (m !== 'none') { assert.ok(MUSIC_BANK[m], m); assert.ok(existsSync(A(`music/${m}.mp3`)), m); if (MUSIC_BANK[m].hot) assert.ok(existsSync(A(`music/${m}-hot.mp3`)), m); }
  for (const a of AMBIENCE) if (a !== 'none') { assert.ok(AMB_BANK[a] > 0, a); assert.ok(existsSync(A(`amb/${a}.mp3`)), a); }
  for (const s of [...SFX, ...extra.SFX]) assert.ok(FX_BANK[s], s);
  for (const l of HELD_SOUNDS) assert.ok(LOOP_BANK[l], l);
  assert.deepEqual(Object.keys(LOOP_BANK).sort(), [...HELD_SOUNDS].sort());
});

test('clips lie inside their packs', () => {
  const size = Object.fromEntries(['fx', 'crowd', 'loops', 'band'].map(p => [p, statSync(A(p + '.mp3')).size]));
  const ok = (p, [o, n, d], what) => assert.ok(o >= 0 && n > 0 && o + n <= size[p] && d > 0, what);
  for (const [k, F] of Object.entries(FX_BANK)) { assert.ok(F[6].length && F[2] >= 1, k); for (const r of F[6]) ok(F[0], r, k); }
  for (const [k, r] of Object.entries(LOOP_BANK)) ok('loops', r, k);
  for (const [k, v] of Object.entries(BAND_BANK)) for (const r of Array.isArray(v[0]) ? v.map(q => q[1]) : [v]) ok('band', r, k);
});

test('the manifest matches the build output', () => {
  const J = f => JSON.parse(readFileSync(new URL(f, import.meta.url)));
  assert.deepEqual(MUSIC_BANK, J('./music.json'));
  const b = J('./bank.json'); assert.deepEqual(LOOP_BANK, b.loops); assert.deepEqual(Object.keys(FX_BANK), Object.keys(b.fx));
});

test('grooves and drive patterns only use sampled instruments', () => {
  for (const s of Object.values(STYLES)) assert.ok(GROOVES[s.groove], s.groove);
  for (const [k, G] of Object.entries(GROOVES)) {
    for (const p of [...Object.values(G.drums), ...G.parts.map(p => p[1])]) assert.equal(p.length, 16, k);
    let n = 0;
    for (let i = 0; i < 64; i++) grooveStep(G, i, (inst, m, v) => { n++; const B = BAND_BANK[inst]; assert.ok(B, inst); assert.equal(Array.isArray(B[0]), m !== null, inst); assert.ok(v > 0 && v <= 1.2); if (m !== null) assert.ok(Math.min(...B.map(q => Math.abs(q[0] - m))) <= 12, `${k} ${inst} ${m}`); });
    assert.ok(n > 8, k);
  }
  for (const [k, P] of Object.entries(DRIVE)) {
    const M = MUSIC_BANK[k]; assert.ok(M && !M.hot, k); const per = Math.round(M.bar * M.bpm / 60) * 4;
    for (const [d, p] of Object.entries(P.drums)) { assert.ok(BAND_BANK[d], d); assert.equal(p.length, per, k); }
    let n = 0; for (let i = 0; i < per; i++) driveStep(P, i, () => n++, per); assert.ok(n, k);
  }
  assert.equal(swingOf(0, 0.1), 0); assert.ok(Math.abs(swingOf(2, 0.1) - 0.1) < 1e-9);
});

// Just enough Web Audio to follow what the engine schedules.
function fake() {
  const started = [], param = () => ({ value: 1, setValueAtTime(v) { this.value = v; }, linearRampToValueAtTime(v) { this.value = v; }, exponentialRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
  const node = x => ({ connect(n) { return n; }, disconnect() {}, ...x });
  const c = {
    currentTime: 0, sampleRate: 8000, started,
    createGain: () => node({ gain: param() }), createBiquadFilter: () => node({ frequency: param(), Q: param() }), createStereoPanner: () => node({ pan: param() }),
    createConvolver: () => node({}), createOscillator: () => node({ frequency: param(), detune: param(), start() {}, stop() {} }),
    createBuffer: (ch, n, r) => ({ duration: n / r, length: n, sampleRate: r, numberOfChannels: ch, getChannelData: () => new Float32Array(n) }),
    createBufferSource: () => node({ playbackRate: param(), start(t, o) { started.push({ t, o, s: this }); }, stop() {} }),
    decodeAudioData: (b, res) => { const buf = c.createBuffer(1, 8000 * 45, 8000); buf.getChannelData = () => new Float32Array(800).fill(0.5); res(buf); },
  };
  return c;
}
const settle = () => new Promise(r => setTimeout(r, 30));

test('the engine cuts, resumes, caps voices and follows the game', async t => {
  const real = globalThis.fetch; globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4e6) });
  t.after(() => { globalThis.fetch = real; ON.laugh = true; });
  const c = fake(), bus = () => c.createGain(), S = new Sound(c, { music: bus(), sfx: bus(), amb: bus() });
  S.music('wedding'); await settle(); assert.equal(S.cur.id, 'wedding');
  c.currentTime = 3; S.music('none', { now: true }); assert.equal(S.cur, null);
  c.currentTime = 5; S.music('wedding', { now: true }); assert.ok(Math.abs(S.posOf(S.cur, 5) - 3) < 1e-6);
  S.music('action'); S.music('duel'); await settle(); assert.equal(S.cur.id, 'duel');
  S.intensity(1); await settle(); assert.ok(S.cur.hot.g.gain.value > 0.5); S.intensity(0.3); assert.equal(S.cur.hot.g.gain.value, 0);

  await Promise.all(Object.keys(FX_BANK).slice(0, 50).map(n => S.warm(n)));
  for (const n of Object.keys(FX_BANK).slice(0, 50)) S.sfx(n);
  assert.ok(S.voices.length <= S.maxVoices);
  c.currentTime = 100; S.sfx('laser'); S.sfx('laser'); assert.equal(S.voices.length, 1, 'minimum gap');
  S.sfx('laser', { dist: 5000 }); S.sfx(undefined);

  const seen = new Set(); let prev = -1; for (let i = 0; i < 40; i++) { const k = S.pick('x', 4); assert.notEqual(k, prev); prev = k; seen.add(k); } assert.equal(seen.size, 4);

  const heard = [], sfx = S.sfx.bind(S); S.sfx = (n, o) => { heard.push(n); sfx(n, o); };
  const said = L => S.event({ type: 'said', line: { rating: 'good', L } }, {});
  said({}); assert.deepEqual(heard, ['chuckle']); said({ laugh: true }); ON.laugh = false; said({}); ON.laugh = true; assert.equal(heard.length, 1);

  const s = { kind: 'rhythm', groove: 'romp', beat: 0.5, spb: 0.5, t: 0, t0: 0, end: 10, notes: [{ rest: true, t: 1, hold: 0 }], o: { sfx: 'timpani' } }, g = { activity: { s } };
  S.event({ type: 'play', on: true, id: 'rhythm' }, g); await settle(); assert.ok(s.backing);
  const at = [], note = S.note.bind(S), t0 = c.currentTime; S.note = (...a) => { at.push(a[3] - t0); return note(...a); };
  for (let i = 0; i < 150; i++) { s.t += 1 / 60; c.currentTime += 1 / 60; S.update(1 / 60, g); }
  assert.ok(at.length > 10); assert.ok(!at.some(x => x > 1.01 && x < 1.49), 'the band rests on a freeze');
  const n = at.length; S.sfx('timpani'); assert.equal(at.length, n + 1);
  S.music('none', { now: true }); for (let i = 0; i < 60; i++) { s.t += 1 / 60; c.currentTime += 1 / 60; S.update(1 / 60, g); } assert.equal(at.length, n + 1);
  S.event({ type: 'scene' }, g); assert.ok(!s.backing && !S.groove);

  const h = S.loop('engine', { vol: 0.5 }); await settle(); h.set(1, 2); S.loop('nothing').stop(); S.pause(true); S.pause(false); S.stop();
  assert.equal(S.held.size, 0); assert.equal(S.track, 'none');
});
