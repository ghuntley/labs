// Drives the real CLI against the toy game in tools/studio/fixture. Skipped without Chrome, ffmpeg or playwright.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { has, exists, KIT } from '../tools/studio/lib/util.mjs';
import { chromePath } from '../tools/studio/lib/browser.mjs';

const HOME = new URL('../tools/studio/', import.meta.url).pathname;
const skip = process.env.STUDIO_SKIP_E2E || !has('ffmpeg') || !chromePath() || !exists(path.join(KIT, 'node_modules/playwright-core')) ? 'needs Chrome, ffmpeg and playwright-core' : false;

test('capture, compare and loop end to end', { skip, timeout: 240000 }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-e2e-')), root = path.join(tmp, 'repo');
  fs.cpSync(path.join(HOME, 'fixture'), root, { recursive: true });
  const git = (...a) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '-q'); git('add', '.'); git('commit', '-qm', 'base');
  const env = { ...process.env, STUDIO_HOME: path.join(tmp, 'work'), STUDIO_ROOT: root, STUDIO_BASELINE: git('rev-parse', 'HEAD'), STUDIO_LOOPS: path.join(tmp, 'store') };
  const cli = (...a) => new Promise(res => { const p = spawn(process.execPath, [path.join(HOME, 'studio.mjs'), ...a], { cwd: root, env }); let out = ''; p.stdout.on('data', d => (out += d)); p.stderr.on('data', d => (out += d)); p.on('close', code => res({ code, out })); });
  const ok = async (...a) => { const r = await cli(...a); assert.equal(r.code, 0, r.out); return r.out; };
  const json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
  const look = l => fs.writeFileSync(path.join(root, 'games/fixture/look.js'), `export const LOOK = ${JSON.stringify(l)};\n`);
  let hits = 0; const flaky = http.createServer((q, s) => { s.writeHead(hits++ ? 200 : 500, { 'access-control-allow-origin': '*' }).end('x'); }).listen(0);
  await new Promise(r => flaky.once('listening', r));
  try {
    const small = ['--size', '320x180', '--jobs', '2'];
    await ok('capture', 'shots.json', path.join(tmp, 'a'), '--baseline', ...small);
    const A = json(path.join(tmp, 'a/manifest.json'));
    assert.equal(A.shots.length, 3); assert.ok(A.baseline);
    const [one, two, three] = A.shots;
    assert.equal(one.width, 320); assert.equal(one.stats.calls, 1); assert.equal(one.stats.tris, 1); assert.equal(one.stats.texMB, 1);
    assert.equal(two.camMode, 'native'); assert.ok(two.cam.pos[2] < 2);
    assert.ok(three.state.t >= 1.4, 'waited for two beats');
    assert.match(await ok('capture', 'shots.json', path.join(tmp, 'a'), '--baseline', ...small), /3 unchanged/);

    // Same input, same frame; motion, retries and failures.
    const extra = path.join(root, 'extra.json');
    fs.writeFileSync(extra, JSON.stringify({ game: 'fixture', adapter: './adapter.mjs', shots: [
      { id: 'one', scene: 'one', at: 0.5 }, { id: 'mov', scene: 'two', cam: { orbit: 'ann', angle: [0, 90] }, motion: { dur: 0.5, frames: 3, video: true, fps: 10 }, actions: [{ t: 0, do: 'jump', args: 1 }] },
      { id: 'flaky', scene: 'x', opts: { flaky: `http://127.0.0.1:${flaky.address().port}/` } }, { id: 'bad', scene: 'broken' }] }));
    const r = await cli('capture', extra, path.join(tmp, 'b'), '--retries', '1', '--reuse', '5', '--settle', '4', ...small);
    assert.equal(r.code, 2, r.out); assert.match(r.out, /retry flaky/);
    const B = json(path.join(tmp, 'b/manifest.json'));
    assert.ok(B.shots[1].motion.video && exists(path.join(tmp, 'b/mov.strip.jpg'))); assert.equal(B.shots[1].settled, 4); assert.ok(B.shots[1].state.t >= 1);
    assert.ok(B.shots[2].file); assert.match(B.shots[3].failed, /no such scene/);
    const M = JSON.parse((await ok('metrics', path.join(tmp, 'b'), '--baseline', path.join(tmp, 'a'), '--json')).replace(/^[^{]*/, ''));
    assert.ok(M.shots[0].diff.ssim > 0.99, 'deterministic');

    look({ gain: 1.1, detail: 0.2, contrast: 0.9 });
    await ok('loop', 'init', 'shots.json', ...small);
    await ok('loop', 'try', 'shots.json', '--only', 'one');
    assert.match(await ok('loop', 'shots.json', '--problem', 'flat and hazy', '--fix', 'more contrast', '--only', 'one,two'), /logged loop 1/);
    await ok('loop', 'rate', 'large');
    assert.equal((await cli('loop', 'shots.json', '--problem', 'x', '--fix', 'y', '--only', 'one')).code, 3);
    look({ gain: 0.8, detail: 0.3, contrast: 1 });
    await ok('loop', '--problem', 'too bright', '--fix', 'lower gain', '--gain', 'small', '--worst', '2');
    await ok('loop', 'revert');
    await ok('loop', 'deployed', 'abc123');
    const md = fs.readFileSync(path.join(tmp, 'store/loops.md'), 'utf8');
    assert.match(md, /Loops completed: 1/); assert.match(md, /`abc123`/); assert.match(md, /reverted, not counted/);
    assert.ok(exists(path.join(tmp, 'store/loops/001.jpg')));
    // A fresh machine picks up from the durable copy.
    fs.rmSync(path.join(tmp, 'work/loops'), { recursive: true });
    const st = JSON.parse(await ok('loop', 'status', 'shots.json', '--json'));
    assert.equal(st.count, 1); assert.equal(st.ranked.length, 3);
    await ok('loop', 'review', path.join(tmp, 'review.jpg'));
    await ok('compare', path.join(tmp, 'a'), st.frames, path.join(tmp, 'x-comparison.jpg'), '--width', '1200');
    assert.ok(fs.statSync(path.join(tmp, 'x-comparison.jpg')).size > 10000);
  } finally { flaky.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
});
