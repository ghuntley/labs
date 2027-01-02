import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { plan, makeClock, chunkShots } from '../tools/studio/trailer/timeline.mjs';
import * as D from '../tools/studio/trailer/dsp.mjs';
import { synth, SYNTHS } from '../tools/studio/trailer/synth.mjs';
import { starter } from '../tools/studio/trailer/starter.mjs';
import { gaps, cover } from '../tools/studio/trailer/render.mjs';
import { match, inspect } from '../tools/studio/trailer/check.mjs';
import { splitCaption } from '../tools/studio/trailer/edit.mjs';
import { spokenPart } from '../tools/studio/shared/audio.mjs';
import * as C from '../tools/studio/shared/camera.mjs';
import { has, exists, KIT } from '../tools/studio/lib/util.mjs';
import { chromePath } from '../tools/studio/lib/browser.mjs';

const HOME = new URL('../tools/studio/', import.meta.url).pathname;
const skip = process.env.STUDIO_SKIP_E2E || !has('ffmpeg') || !chromePath() || !exists(path.join(KIT, 'node_modules/playwright-core')) ? 'needs Chrome, ffmpeg and playwright-core' : false;

test('timeline lands on whole frames', () => {
  const c = makeClock({ bpm: 120 }); c.marks.set('duel-2', 4);
  assert.equal(c.span('3b'), 1.5); assert.equal(c.span('2bar'), 4); assert.equal(c.at('duel-2+1b'), 4.5); assert.equal(c.at('@duel-2-0.5'), 3.5);
  const P = plan({ bpm: 97, shots: { a: { scene: 1 }, b: { from: 'a', at: 2 } }, edit: [['a', 7], ['b', 5, 1, { transition: 'dissolve' }], { card: 'end', len: 'fill', transition: 'dip' }] });
  assert.equal(P.total, 1800); assert.equal(P.cuts.reduce((s, c) => s + c.n, 0), 1800);
  assert.equal(P.shots.get('b').scene, 1); assert.ok(P.cuts[0].post > 0 && P.cuts[1].pre > 0);
  assert.ok(P.shots.get('b').range[0] < 60);
  assert.throws(() => plan({ shots: { a: { scene: 1 } }, edit: [['a', 4]] }), /must be 30s/);
  const ch = chunkShots([{ id: 'a', range: [10, 400] }], { size: 120 });
  assert.equal(ch[0].from, 10); assert.equal(ch.at(-1).to, 400);
  assert.deepEqual(gaps([0, 100], [{ from: 20, to: 50 }]), [[0, 20], [50, 100]]);
  assert.equal(cover([0, 100], [{ from: 0, to: 60 }, { from: 50, to: 100 }]).length, 2);
  const t = starter({ slug: 'g', shots: [{ id: 'x', scene: 1, tags: [] }, { id: 'y', scene: 2, cam: { face: 'hero' }, tags: ['face'] }] });
  assert.equal(plan(t).total, 1800);
});

test('mastering hits the loudness target under the ceiling', () => {
  const x = D.silence(6);
  for (let i = 0; i < x.length / 2; i++) x[2 * i] = x[2 * i + 1] = 0.05 * Math.sin(i * 0.05) * (0.6 + 0.4 * Math.sin(i / 9000));
  for (const k of Object.keys(SYNTHS)) { const s = synth(k); assert.ok(s.length && s.every(Number.isFinite), k); }
  D.mixInto(x, synth('impact'), 1, 0.8);
  const r = D.master(x);
  assert.ok(Math.abs(r.lufs + 14) < 0.5, String(r.lufs)); assert.ok(r.peak < -1.5, String(r.peak));
  const beat = D.silence(20), tick = synth('hit', 0.3);
  for (let t = 0; t < 19; t += 0.5) D.mixInto(beat, tick, t);
  assert.ok(Math.abs(D.detectTempo(beat).bpm - 120) < 2);
});

test('checks, captions and following', () => {
  assert.equal(match('Break the chains, Darrow!', 'break the chains darrow'), 1);
  assert.ok(match('one two three four', 'nothing here') < 0.3);
  assert.equal(spokenPart('I would have lived in peace. But my enemies brought me war.', 0, 2.5, 6), 'I would have lived in peace.');
  assert.ok(splitCaption('word '.repeat(40)).length >= 2);
  const n = 300, mean = Array(n).fill(100), diff = Array(n).fill(3), dark = Array(n).fill(0);
  for (let i = 100; i < 130; i++) { mean[i] = 2; dark[i] = 1; }
  for (let i = 180; i < 260; i++) diff[i] = 0;
  const r = inspect({ mean, diff, dark }, 60);
  assert.equal(r.black.length, 1); assert.equal(r.frozen.length, 1);
  const a = { id: 'h', pos: [0, 0, 0], yaw: 0 }, cam = C.makeCamera({ orbit: 'h', angle: 90, dist: 5 }, { actor: () => a });
  let p; for (let i = 0; i <= 120; i++) { a.pos = [0, 0, i / 6]; p = cam(i / 60); }
  assert.ok(Math.abs(p.look[2] - a.pos[2]) < 0.3, 'keeps up with a gallop');
});

function wav(sec, hz) {
  const n = Math.round(sec * 16000), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * hz * i) / 16000) * 12000), 44 + i * 2);
  return b;
}

test('a short trailer renders in chunks, resumes and passes its checks', { skip, timeout: 180000 }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-tr-')), root = path.join(tmp, 'repo'), work = path.join(tmp, 'work');
  fs.cpSync(path.join(HOME, 'fixture'), root, { recursive: true });
  fs.writeFileSync(path.join(root, 'games/fixture/voice.bin'), Buffer.concat([Buffer.alloc(1000, 7), wav(0.5, 440)]));
  const cli = (...a) => execFileSync(process.execPath, [path.join(HOME, 'studio.mjs'), 'trailer', ...a, '--work', work], { cwd: root, env: { ...process.env, STUDIO_ROOT: root, STUDIO_HOME: path.join(tmp, 'home') }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    cli('render', 'trailer.json', '--chunk', '20');
    const clips = path.join(work, 'clips/final'), dir = path.join(clips, fs.readdirSync(clips).find(d => d.startsWith('a-')));
    const parts = fs.readdirSync(dir).filter(f => f.endsWith('.json')); assert.ok(parts.length > 1);
    fs.rmSync(path.join(dir, parts[0]));
    cli('render', 'trailer.json', '--chunk', '20');
    assert.ok(exists(path.join(dir, parts[0])));
    cli('edit', 'trailer.json', '--preset', 'ultrafast');
    const r = JSON.parse(cli('check', 'trailer.json', '--no-asr', '--json'));
    assert.ok(r.pass, JSON.stringify(r.checks.filter(c => !c.ok)));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
