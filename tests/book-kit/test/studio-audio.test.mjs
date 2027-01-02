import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { audioRef, parseManifest, findLine } from '../tools/studio/shared/audio.mjs';
import { decodeAudio, AudioBank, findManifest, seconds, envelope, SR } from '../tools/studio/lib/audio.mjs';
import { has, exists, KIT } from '../tools/studio/lib/util.mjs';
import { chromePath } from '../tools/studio/lib/browser.mjs';

const noFF = has('ffmpeg') ? false : 'needs ffmpeg';
const noBrowser = noFF || (process.env.STUDIO_SKIP_E2E || !chromePath() || !exists(path.join(KIT, 'node_modules/playwright-core')) ? 'needs Chrome and playwright-core' : false);

// 16 kHz mono WAV holding a tone.
function wav(sec, hz) {
  const n = Math.round(sec * 16000), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * hz * i) / 16000) * 12000), 44 + i * 2);
  return b;
}
const pitch = x => { let c = 0; for (let i = 2; i < x.length; i += 2) if (x[i - 2] < 0 && x[i] >= 0) c++; return c / seconds(x); };

test('audio references in every spelling', () => {
  assert.deepEqual(audioRef({ file: 'a.bin', byteOffset: 10, byteLength: 20, duration: 1 }), { file: 'a.bin', byteOffset: 10, byteLength: 20, duration: 1 });
  assert.deepEqual(audioRef({ file: 'a.bin', offset: 10, bytes: 20, duration: 1, unit: 'bytes' }), { file: 'a.bin', byteOffset: 10, byteLength: 20, duration: 1 });
  assert.deepEqual(audioRef({ audio: 'a.mp3', offset: 2, duration: 1 }), { audio: 'a.mp3', file: 'a.mp3', offset: 2, duration: 1 });
  assert.equal(audioRef({ pcm: [0] }), null);
  assert.throws(() => audioRef({ file: 'a', byteOffset: -1 }));
  const L = parseManifest('{"id":1,"file":"a.mp3","text":"I would have lived in peace.","speaker":"darrow"}\n{"id":"b","file":"b.mp3","text":"But my enemies brought me war.","speaker":"eo"}\n');
  assert.equal(findLine(L, '1').speaker, 'darrow');
  assert.equal(findLine(L, 'enemies brought').id, 'b');
  assert.equal(findLine(L, { text: 'war', speaker: 'darrow' }), null);
  assert.equal(parseManifest('{"lines":[{"id":"x","file":"f"}]}')[0].id, 'x');
});

test('byte ranges and time slices decode', { skip: noFF }, async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-audio-'));
  try {
    const a = wav(0.5, 300), b = wav(1, 600), g = path.join(root, 'games/g'), inv = path.join(root, 'tests/g/v2/inventory');
    fs.mkdirSync(g, { recursive: true }); fs.mkdirSync(inv, { recursive: true });
    fs.writeFileSync(path.join(g, 'pack.bin'), Buffer.concat([a, b]));
    const where = { root, slug: 'g' };
    const x = await decodeAudio({ file: 'pack.bin', byteOffset: a.length, byteLength: b.length, offset: 0, duration: 1 }, where);
    assert.ok(Math.abs(seconds(x) - 1) < 0.01); assert.ok(Math.abs(pitch(x) - 600) < 5);
    const y = await decodeAudio({ file: 'games/g/pack.bin', offset: 0, bytes: a.length, unit: 'bytes' }, where);
    assert.ok(Math.abs(pitch(y) - 300) < 5);
    const z = await decodeAudio({ file: 'pack.bin', byteOffset: a.length, byteLength: b.length, offset: 0.25, duration: 0.5 }, where);
    assert.ok(Math.abs(seconds(z) - 0.5) < 0.01);
    await assert.rejects(decodeAudio({ file: 'pack.bin', byteOffset: 10, byteLength: 1e7 }, where), /outside/);
    assert.equal(envelope(x).length, 50);

    fs.writeFileSync(path.join(root, 'tests/g/voices.json'), '{"narrator":{"intro":["hi"]}}');
    assert.equal(findManifest(root, 'g'), null);
    fs.writeFileSync(path.join(inv, 'voices.jsonl'), JSON.stringify({ id: 'l1', file: 'games/g/pack.bin', byteOffset: a.length, byteLength: b.length, duration: 1, text: 'Second clip' }) + '\n');
    const bank = new AudioBank({ root, slug: 'g' });
    const v = await bank.voice('second');
    assert.equal(v.meta.id, 'l1'); assert.equal(v.pcm.length, SR * 2);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('adapter audio.voice accepts byte ranges', { skip: noBrowser, timeout: 90000 }, async () => {
  const { stageFor } = await import('../tools/studio/lib/capture.mjs');
  const { Session } = await import('../tools/studio/lib/session.mjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-audio-'));
  fs.cpSync(new URL('../tools/studio/fixture', import.meta.url).pathname, root, { recursive: true });
  fs.writeFileSync(path.join(root, 'games/fixture/voice.bin'), Buffer.concat([Buffer.alloc(1000, 7), wav(0.5, 440), Buffer.alloc(500, 9)]));
  const X = await stageFor(path.join(root, 'adapter.mjs'), { root });
  const s = new Session(X.stage, { tier: 'min', w: 160, h: 90 });
  try {
    await s.open();
    const bank = new AudioBank({ root, slug: 'fixture', session: async () => s });
    const v = await bank.voice('hello');
    assert.equal(v.meta.speaker, 'ann'); assert.ok(Math.abs(seconds(v.pcm) - 0.5) < 0.01); assert.ok(Math.abs(pitch(v.pcm) - 440) < 5);
    assert.equal((await bank.lines()).length, 1);
    const fx = await bank.sfx([{ t: 0.1, name: 'tick', gain: 1 }], 0.5);
    assert.ok(Math.abs(seconds(fx) - 0.5) < 0.01);
  } finally { await s.close(); await X.stage.close(); fs.rmSync(root, { recursive: true, force: true }); }
});
