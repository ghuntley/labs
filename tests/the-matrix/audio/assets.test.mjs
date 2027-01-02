// The shipped audio: coverage of the shared vocabulary, index bounds, and decoding through the bundled codec.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BANK } from '../../../games/the-matrix/audio/bank.js';
import { demux, wasmCodec, mux, RATE } from '../../../games/the-matrix/audio/codec.js';
import { reader } from '../../../games/the-matrix/audio/stream.js';
import { ALIAS, SPOTS, CHAPTER_MUSIC, EMITTER_LOOPS, EMITTER_COVERED, WARM_UI, WARM_PLAY, rule } from '../../../games/the-matrix/audio/catalog.js';
import { surfaceOf, IMPACT } from '../../../games/the-matrix/audio/space.js';
import { SFX, MUSIC, AMBIENCE, EMITTERS, SURFACES, MATERIALS } from '../../../games/the-matrix/core/vocab.js';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';

const GAME = join(import.meta.dirname, '../../../games/the-matrix'), DIR = join(GAME, 'assets/audio');
const bytes = f => { const b = readFileSync(join(DIR, f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const codec = await wasmCodec(bytes('opus.wasm'));
const open = f => demux(bytes(f));
const S = s => Math.round(s * RATE);
const rms = x => { let e = 0; for (let i = 0; i < x.length; i++) e += x[i] * x[i]; return 10 * Math.log10(e / Math.max(1, x.length) + 1e-12); };
const peak = x => { let p = 0; for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i])); return p; };
const fits = (F, s, d, what) => assert.ok(s >= 0 && d > 0 && S(s) + S(d) <= F.length + 48, `${what}: ${s}+${d} outside ${F.length / RATE}`);
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

test('every sound, cue and ambience in the vocabulary exists', () => {
  assert.deepEqual(SFX.filter(n => !BANK.sfx[n]), []);
  assert.deepEqual(MUSIC.filter(n => n !== 'none' && !BANK.music[n]), []);
  assert.deepEqual(AMBIENCE.filter(n => n !== 'none' && !BANK.amb[n]), []);
});

test('catalogue references resolve', () => {
  const has = n => assert.ok(BANK.sfx[n], `unknown sound ${n}`);
  Object.values(ALIAS).forEach(has); [...WARM_UI, ...WARM_PLAY, ...Object.values(IMPACT), ...Object.values(EMITTER_LOOPS)].forEach(has);
  for (const [a, list] of Object.entries(SPOTS)) { assert.ok(BANK.amb[a], a); list.forEach(([n]) => has(n)); }
  for (const e of Object.keys(EMITTER_LOOPS)) assert.ok(EMITTERS.includes(e), e);
  for (const l of Object.values(EMITTER_COVERED)) for (const a of l) assert.ok(BANK.amb[a], a);
  for (const [c, l] of Object.entries(CHAPTER_MUSIC)) { assert.ok(c === 'barks' || CHAPTERS.some(k => k.id === c), c); for (const m of l) assert.ok(BANK.music[m], m); }
  for (const m of [...SURFACES, ...MATERIALS, 'wet']) { const s = m === 'wet' ? m : surfaceOf(m); if (s !== 'concrete') has('step_' + s); }
  for (const n in BANK.sfx) for (const c of rule(n).cuts || []) has(c);
});

test('effects decode, are audible and do not clip', () => {
  const F = BANK.files.map(open);
  for (const [n, vs] of Object.entries(BANK.sfx)) for (const [f, s, d] of vs) {
    fits(F[f], s, d, n);
    const x = codec.slice(F[f], S(s), S(d))[0];
    assert.ok(rms(x) > -50, `${n} silent`); assert.ok(peak(x) < 1.3, `${n} clips at ${peak(x)}`);
  }
});

// A loop is clean when the step across its seam is no larger than steps nearby.
function seam(F, s, d, what) {
  const k = 2400, [x] = reader(codec, F, S(s), S(d), S(d) - k)(2 * k);
  let near = 0; for (let i = 1; i < x.length; i++) if (i !== k) near = Math.max(near, Math.abs(x[i] - x[i - 1]));
  const jump = Math.abs(x[k] - x[k - 1]);
  assert.ok(jump <= near * 1.5 + 0.01, `${what}: seam jumps ${jump.toFixed(3)} against ${near.toFixed(3)}`);
}

test('music cues decode and loop cleanly', () => {
  for (const [n, m] of Object.entries(BANK.music)) {
    const F = open(`music/${n}.ogg`); assert.equal(F.ch, 2, n);
    assert.ok(m.bar > 0.5 && m.bar < 10 && m.layers.length >= 1, n);
    if (m.lo != null) assert.ok(m.lo < m.hi, n);
    m.layers.forEach((s, i) => {
      fits(F, s, m.len, n);
      let best = -120; for (const u of [0.1, 0.4, 0.7]) best = Math.max(best, rms(codec.slice(F, S(s + m.len * u), RATE)[0]));
      assert.ok(best > -50, `${n}.${i} silent`);
      if (!m.once) seam(F, s, m.len, `${n}.${i}`);
    });
  }
});

test('ambience beds decode and loop cleanly', () => {
  for (const [n, m] of Object.entries(BANK.amb)) {
    const F = open(`amb/${n}.ogg`); fits(F, m.off, m.len, n);
    assert.ok(rms(codec.slice(F, S(m.off + 2), RATE * 2)[0]) > -65, `${n} silent`);
    seam(F, m.off, m.len, n);
  }
});

test('voice packs are well formed and cover the written lines', async t => {
  const missing = [];
  for (const c of [...CHAPTERS, { id: 'barks', act: '../combat' }]) {
    const src = join(GAME, 'acts', c.act, 'lines', c.id + '.js');
    const lines = existsSync(src) ? (await import(pathToFileURL(src))).default : {};
    if (!BANK.voice[c.id]) { if (Object.keys(lines).length) missing.push(c.id); continue; }
    const ix = JSON.parse(readFileSync(join(DIR, `voice/${c.id}.json`), 'utf8')), F = open(`voice/${c.id}.ogg`);
    assert.equal(Object.keys(ix.lines).length, BANK.voice[c.id], c.id);
    let i = 0;
    for (const [id, [s, d, env, vis]] of Object.entries(ix.lines)) {
      fits(F, s, d, `${c.id}/${id}`);
      assert.match(env, /^[0-9a-v]+$/); assert.match(vis, /^[AEIOUMF-]+$/);
      assert.ok(Math.abs(env.length - d * ix.hz) < 2.5, `${c.id}/${id} envelope length`);
      assert.ok(/[g-v]/.test(env), `${c.id}/${id} mouth never opens`);
      if (i++ % 5 === 0) assert.ok(rms(codec.slice(F, S(s), S(d))[0]) > -45, `${c.id}/${id} silent`);
    }
    for (const id in lines) if (!ix.lines[id]) missing.push(`${c.id}/${id}`);
  }
  // Lines edited after the last render fall back to subtitles. MXA_STRICT=1 makes that an error.
  if (process.env.MXA_STRICT) assert.deepEqual(missing, []);
  else if (missing.length) t.diagnostic(`unvoiced: ${missing.slice(0, 20).join(' ')}`);
});

test('seeking lands on the same audio as decoding straight through, and re-muxed slices are valid', () => {
  const F = open(BANK.files[0]), all = codec.slice(F, 0, RATE * 4)[0], part = codec.slice(F, RATE * 2, RATE)[0];
  let xy = 0, xx = 0, yy = 0; for (let i = 0; i < RATE; i++) { xy += part[i] * all[RATE * 2 + i]; xx += part[i] ** 2; yy += all[RATE * 2 + i] ** 2; }
  assert.ok(xy / Math.sqrt(xx * yy) > 0.95);
  const G = demux(mux(F.head, F.tags, F.packets.slice(0, 300), F.pre, RATE * 5));
  assert.equal(G.length, RATE * 5); assert.deepEqual(codec.slice(G, 0, RATE)[0], all.subarray(0, RATE));
});

test('audio fits its budget and credits its sources', () => {
  const size = walk(DIR).reduce((n, f) => n + statSync(f).size, 0);
  assert.ok(size <= 30 * 2 ** 20, `${(size / 2 ** 20).toFixed(1)} MB`);
  const c = readFileSync(join(DIR, 'CREDITS.md'), 'utf8');
  for (const k of ['Built with Fish Audio', 'Versilian', 'MuseScore', 'libopus']) assert.ok(c.includes(k), k);
});

test('the CAF fallback container is readable', async t => {
  const { spawnSync } = await import('node:child_process'), { writeFileSync, rmSync } = await import('node:fs'), { tmpdir } = await import('node:os');
  const { caf } = await import('../../../games/the-matrix/audio/codec.js');
  const F = open('music/title.ogg'), f = join(tmpdir(), `mxa-${process.pid}.caf`);
  writeFileSync(f, new Uint8Array(caf(F.ch, F.packets.slice(0, 100))));
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 's16le', '-ac', '2', '-ar', '48000', '-'], { maxBuffer: 1 << 24 }); rmSync(f);
  if (r.error) return t.skip('no ffmpeg');
  assert.equal(r.status, 0, String(r.stderr)); assert.ok(Math.abs(r.stdout.length / 4 - F.at[100]) < 2000);
});
