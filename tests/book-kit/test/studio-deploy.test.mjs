import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-deploy-'));
Object.assign(process.env, { STUDIO_HOME: path.join(tmp, 'work'), STUDIO_QUIET: '1', STUDIO_FAST_RETRY: '1', STUDIO_LOOPS: path.join(tmp, 'loops'), STUDIO_SITE: 'http://127.0.0.1:9', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' });
const { deploy, pushWithRetry, specQuery, defaultConfig, outside, git } = await import('../tools/studio/lib/deploy.mjs');
const { sameServed, witnesses, waitLive, isLive } = await import('../tools/studio/lib/smoke.mjs');
const { serve } = await import('../tools/studio/lib/server.mjs');
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const g = (d, ...a) => execFileSync('git', ['-C', d, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const put = (d, f, s) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), s); };
const commit = (d, f, s, m = 'c') => { put(d, f, s); g(d, 'add', '-A'); g(d, 'commit', '-qm', m); return g(d, 'rev-parse', 'HEAD'); };
function world(name) {
  const remote = path.join(tmp, name + '.git'), a = path.join(tmp, name + '-a'), b = path.join(tmp, name + '-b');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'trunk', remote]);
  execFileSync('git', ['clone', '-q', remote, a], { stdio: 'ignore' }); g(a, 'checkout', '-q', '-b', 'trunk');
  put(a, 'games/demo/index.html', '<script src="main.js?v=1"></script></body>'); put(a, 'games/demo/main.js', '1');
  put(a, 'tests/demo/a.test.mjs', "import test from 'node:test'; test('ok', () => {});");
  put(a, 'tests/demo/flow.spec.ts', '// Run against ?quick=1&ch=2: play.\n');
  put(a, 'tests/demo/v2/deploy.json', JSON.stringify({ gates: [{ name: 'unit', run: 'node --test tests/demo/a.test.mjs', quick: true }, { name: 'web', run: 'curl -fs {url} >/dev/null', server: true }], nix: 'true', budget: { base: null }, smoke: false }));
  commit(a, 'README', 'x'); g(a, 'push', '-q', 'origin', 'trunk');
  execFileSync('git', ['clone', '-q', remote, b], { stdio: 'ignore' });
  return { remote, a, b };
}
const quiet = async f => { const l = console.log; console.log = () => {}; try { return await f(); } finally { console.log = l; } };

test('conventions', () => {
  assert.equal(specQuery('// Run against ?quick=1&keep=1: play'), '?quick=1&keep=1');
  assert.equal(specQuery('// is this ? odd\n// open /games/x/?q=min&beat=1.log6.'), '?q=min&beat=1.log6');
  assert.equal(specQuery('const a = b ? c : d;'), '');
  assert.deepEqual(outside(['games/demo/x', 'games/demo2/x', 'flake.nix'], ['games/demo/']), ['games/demo2/x', 'flake.nix']);
  const { a } = world('conv'); const c = defaultConfig(a, 'demo');
  assert.deepEqual(c.gates.map(x => x.name), ['unit', 'bombadil:flow']); assert.equal(c.gates[1].query, '?quick=1&ch=2');
});

test('push retries when someone else lands first', async () => {
  const { a, b, remote } = world('race');
  commit(a, 'games/demo/main.js', '2');
  let syncs = 0;
  const r = await pushWithRetry(a, { afterSync: () => { syncs++; }, beforePush: i => { if (i === 1) { commit(b, 'other', 'y'); g(b, 'push', '-q', 'origin', 'trunk'); } } });
  assert.ok(r.pushed); assert.equal(r.attempts, 2); assert.equal(syncs, 1);
  assert.equal(g(remote, 'rev-parse', 'trunk'), r.sha); assert.equal(g(remote, 'show', 'trunk:other'), 'y');
  // A real conflict stops cleanly.
  commit(b, 'games/demo/main.js', 'theirs'); g(b, 'pull', '-q', '--no-rebase', '-X', 'ours', 'origin', 'trunk'); g(b, 'push', '-q', 'origin', 'trunk');
  const mine = commit(a, 'games/demo/main.js', 'mine');
  await assert.rejects(pushWithRetry(a), /conflicts/);
  assert.equal(g(a, 'rev-parse', 'HEAD'), mine); assert.equal(git(a, 'status', '--porcelain').out, '');
});

test('deploy runs gates, guards scope and pushes only when asked', async () => {
  const { a, b, remote } = world('flow');
  const head = g(remote, 'rev-parse', 'trunk');
  commit(a, 'games/demo/main.js', '2');
  let r = await quiet(() => deploy('demo', { root: a }));
  assert.ok(r.ok, JSON.stringify(r.steps)); assert.equal(g(remote, 'rev-parse', 'trunk'), head);
  r = await quiet(() => deploy('demo', { root: a }));
  assert.ok(r.steps.find(s => s.name === 'unit').skipped, 'remembered');
  commit(b, 'elsewhere', 'z'); g(b, 'push', '-q', 'origin', 'trunk');
  r = await quiet(() => deploy('demo', { root: a, push: true }));
  assert.ok(r.ok, JSON.stringify(r.steps)); assert.equal(g(remote, 'show', 'trunk:games/demo/main.js'), '2');
  assert.equal(r.steps.filter(s => s.name === 'unit').length, 2, 'quick gates rerun after rebase');
  commit(a, 'stray.txt', '!');
  r = await quiet(() => deploy('demo', { root: a, push: true }));
  assert.ok(!r.ok); assert.equal(r.steps.at(-1).name, 'scope');
  g(a, 'reset', '-q', '--hard', 'HEAD~1');
  commit(a, 'tests/demo/a.test.mjs', "throw new Error('nope')");
  r = await quiet(() => deploy('demo', { root: a, push: true }));
  assert.ok(!r.ok); assert.equal(r.steps.at(-1).name, 'unit'); assert.notEqual(g(remote, 'rev-parse', 'trunk'), g(a, 'rev-parse', 'HEAD'));
});

test('detecting a live revision', async () => {
  const html = Buffer.from('<html><script src="a.js?v=1"></script>\n</body></html>');
  assert.ok(sameServed(Buffer.from('<html><script src="a.js?v=1"></script>\n<script>(function(){function c(){var b=a.contentDocument}})();</script></body></html>'), html, 'index.html'));
  assert.ok(!sameServed(Buffer.from('<html><script src="a.js?v=2"></script>\n</body></html>'), html, 'index.html'));
  const { a } = world('live');
  const site = path.join(tmp, 'site'); fs.cpSync(path.join(a, 'games'), path.join(site, 'games'), { recursive: true });
  const rev = commit(a, 'games/demo/main.js', 'new');
  const ws = witnesses(a, 'demo', rev); assert.equal(ws[0].file, 'games/demo/main.js');
  const s = await serve({ root: site });
  try {
    assert.equal((await isLive(s.origin, ws)).live, false);
    setTimeout(() => put(site, 'games/demo/main.js', 'new'), 300);
    assert.ok((await waitLive(s.origin, ws, { wait: 10, every: 0.2 })).live);
  } finally { await s.close(); }
});
