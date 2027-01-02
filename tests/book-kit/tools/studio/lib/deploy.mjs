// Deploy gates for one game: restamp, tests, Nix build, rebase, push with retry, live smoke test.
// Nothing is pushed without --push.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { HOME, WORK, BASELINE, parseArgs, list, num, log, fail, exists, mkdir, readJSON, writeJSON, sh, has, sleep, findRepo, fmtDur, dirBytes, hash, walk } from './util.mjs';
import { chromePath } from './browser.mjs';

const NIX = '.#nixosConfigurations.labs-ghuntley-com.config.system.build.toplevel';

// ------------------------------------------------------------------ defaults from repo conventions
export function specQuery(src) {
  for (const line of src.split('\n').slice(0, 40)) {
    if (!/^\s*(\/\/|\*|\/\*)/.test(line)) continue;
    const m = /(?:\s|\/|`|'|")(\?[A-Za-z][\w-]*(?:=[\w.%:-]*)?(?:&[\w-]+(?:=[\w.%:-]*)?)*)/.exec(line);
    if (m && /=|quick|debug|autoplay/.test(m[1])) return m[1].replace(/[.:]+$/, '');
  }
  return '';
}
export function defaultConfig(repo, slug) {
  const T = `tests/${slug}`, dir = path.join(repo, T), files = exists(dir) ? fs.readdirSync(dir) : [];
  const read = f => fs.readFileSync(path.join(dir, f), 'utf8');
  const gates = [];
  const unit = [...files.filter(f => f.endsWith('.test.mjs')).map(f => `${T}/${f}`), ...walk(path.join(dir, 'v2')).filter(f => f.endsWith('.test.mjs')).map(f => path.relative(repo, f))];
  if (unit.length) gates.push({ name: 'unit', run: `node --test ${unit.join(' ')}`, quick: true });
  if (exists(path.join(repo, 'tests/games-touch-lock.test.mjs'))) gates.push({ name: 'touch-lock', run: 'node --test tests/games-touch-lock.test.mjs', quick: true });
  const v2 = exists(path.join(dir, 'v2')) ? fs.readdirSync(path.join(dir, 'v2')) : [];
  for (const f of v2.filter(f => /^(check|test|gate|save|compat)[\w.-]*\.mjs$/.test(f) && !f.endsWith('.test.mjs'))) gates.push({ name: f.replace(/\.mjs$/, ''), run: `node ${T}/v2/${f}`, server: true });
  const specs = [...files.filter(f => /(^|\.)spec\.ts$/.test(f) && !/catalog/.test(f)).map(f => `${T}/${f}`), ...v2.filter(f => f.endsWith('spec.ts')).map(f => `${T}/v2/${f}`)];
  for (const f of specs) {
    const src = fs.readFileSync(path.join(repo, f), 'utf8'), main = /\/(spec|flow\.spec)\.ts$/.test(f);
    gates.push({ name: 'bombadil:' + (path.basename(f).replace(/\.?spec\.ts$/, '') || 'explore'), bombadil: f, query: specQuery(src), time: main ? '2m' : '60s', ...(main || f.includes('/v2/') || /save|resume|render/.test(f) ? {} : { full: true }) });
  }
  let smokeTest;
  if (files.includes('browser.mjs')) {
    const src = read('browser.mjs');
    gates.push({ name: 'browser', run: `node ${T}/browser.mjs`, server: true, timeout: 2400 });
    if (/process\.env\.[A-Z0-9_]*SMOKE/.test(src)) { const sec = /want\(['"](live|multiplayer|online|coop|net)['"]\)/.exec(src)?.[1]; if (sec && /process\.env\.ONLY/.test(src)) smokeTest = `ONLY=${sec} node ${T}/browser.mjs`; }
  }
  for (const f of ['devices.mjs', 'webkit.mjs', 'layout.mjs']) if (files.includes(f)) gates.push({ name: f.replace('.mjs', ''), run: `node ${T}/${f}`, server: true, full: true, timeout: 1800 });
  if (exists(path.join(repo, `games/${slug}/js/kit/webgpu`))) for (const g of ['webgpu', 'webgl']) gates.push({ name: `render:${g}`, studio: ['capture', `${T}/v2/shots.json`, '{out}/' + g, '--gfx', g, '--tier', 'medium', '--size', '640x360', '--strict', '--max-shots', '3'] });
  return {
    game: slug, branch: 'trunk', remote: 'origin', strategy: 'rebase',
    stamp: files.includes('stamp.mjs') ? `node ${T}/stamp.mjs` : null,
    allow: [`games/${slug}/`, `${T}/`],
    budget: { addMB: 60, totalMB: 130, base: BASELINE },
    gates,
    nix: `nix --extra-experimental-features 'nix-command flakes' build --no-link '${NIX}'`,
    smoke: { live: !smokeTest, ...(smokeTest ? { test: smokeTest } : {}), wait: 1800 },
  };
}

// ------------------------------------------------------------------ helpers
function exec(cmd, { cwd, env, logFile, timeout = 1800, quiet } = {}) {
  return new Promise(res => {
    const out = logFile ? fs.createWriteStream(logFile) : null; let tail = '';
    const E = { ...process.env, ...env }; delete E.NODE_TEST_CONTEXT;
    const p = spawn('bash', ['-o', 'pipefail', '-c', cmd], { cwd, env: E, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    const kill = sig => { try { process.kill(-p.pid, sig); } catch {} };
    let timedOut = false; const t = setTimeout(() => { timedOut = true; kill('SIGTERM'); setTimeout(() => kill('SIGKILL'), 5000).unref(); }, timeout * 1000);
    const onInt = () => { kill('SIGTERM'); process.exit(130); }; process.once('SIGINT', onInt);
    const data = d => { out?.write(d); tail = (tail + d).slice(-6000); if (!quiet) process.stderr.write(d); };
    p.stdout.on('data', data); p.stderr.on('data', data);
    p.on('close', code => { clearTimeout(t); process.removeListener('SIGINT', onInt); out?.end(); res({ code: timedOut ? 124 : code ?? 1, tail: timedOut ? tail + `\ntimed out after ${timeout}s` : tail }); });
  });
}
const freePort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const sq = s => `'${String(s).replace(/'/g, `'\\''`)}'`;

export function git(repo, ...a) { const r = spawnSync('git', ['-C', repo, ...a], { encoding: 'utf8', maxBuffer: 1 << 28 }); return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() }; }
const must = (repo, ...a) => { const r = git(repo, ...a); if (!r.ok) throw new Error(`git ${a.join(' ')}: ${r.err || r.out}`); return r.out; };

export function treeBytes(repo, rev, dir) {
  const r = git(repo, 'ls-tree', '-r', '-l', rev, '--', dir); if (!r.ok) return 0;
  return r.out.split('\n').reduce((n, l) => n + (+l.split(/\s+/)[3] || 0), 0);
}
export function outside(files, allow) { return files.filter(f => !allow.some(a => (a.endsWith('/') ? f.startsWith(a) : f === a))); }

async function startServer(repo, logFile) {
  const port = await freePort(), env = { ...process.env };
  const serve = path.join(repo, 'tests/realtime/serve.mjs');
  if (!exists(serve)) { const { serve: st } = await import('./server.mjs'); const s = await st({ root: repo, port }); return { origin: s.origin, stop: () => s.close() }; }
  const args = [serve, String(port)];
  if (!env.REALTIME_ROOT && !exists(path.join(repo, 'services/realtime/node_modules/ws'))) {
    const d = mkdir(path.join(WORK, 'rt'));
    if (!exists(path.join(d, 'node_modules/ws'))) { for (const f of ['package.json', 'package-lock.json']) fs.copyFileSync(path.join(repo, 'services/realtime', f), path.join(d, f)); execFileSync('npm', ['ci', '--silent', '--ignore-scripts', '--omit=optional', '--no-audit', '--no-fund'], { cwd: d, stdio: 'ignore' }); }
    env.STUDIO_RT_MODULES = d; env.NODE_PATH = path.join(d, 'node_modules'); args.unshift('--import', path.join(HOME, 'lib/rthook.mjs'));
  }
  const fd = fs.openSync(logFile, 'w'), p = spawn(process.execPath, args, { cwd: repo, env, stdio: ['ignore', fd, fd] });
  const stop = () => { try { p.kill('SIGTERM'); } catch {} };
  process.once('exit', stop);
  for (let i = 0; i < 100; i++) {
    if (p.exitCode !== null) throw new Error(`realtime server exited: ${fs.readFileSync(logFile, 'utf8').slice(-800)}`);
    try { if ((await fetch(`http://localhost:${port}/realtime/v1/health`)).ok) return { origin: `http://localhost:${port}`, stop }; } catch {}
    await sleep(200);
  }
  stop(); throw new Error('realtime server did not start');
}

function findTool(name) {
  if (has(name)) return name;
  for (const d of ['/tmp/bin', '/tmp/tools/bin', '/tmp/kit/bin', `${process.env.HOME}/.nix-profile/bin`, '/nix/var/nix/profiles/default/bin', `${process.env.HOME}/.local/bin`, '/tmp']) if (exists(path.join(d, name))) return path.join(d, name);
  return null;
}

// Brings the branch up to date with the remote and pushes, retrying when others got there first.
export async function pushWithRetry(repo, { remote = 'origin', branch = 'trunk', strategy = 'rebase', tries = 6, afterSync, beforePush, scope } = {}) {
  let synced = false;
  for (let i = 1; i <= tries; i++) {
    must(repo, 'fetch', '-q', remote, branch);
    const up = `${remote}/${branch}`;
    if (!git(repo, 'rev-parse', '--verify', '-q', up).ok) must(repo, 'fetch', '-q', remote, `+refs/heads/${branch}:refs/remotes/${up}`);
    const behind = +must(repo, 'rev-list', '--count', `HEAD..${up}`);
    if (behind) {
      const base = must(repo, 'merge-base', 'HEAD', up);
      const theirs = scope ? must(repo, 'diff', '--name-only', base, up, '--', ...scope) : '';
      log(`${up} moved ahead by ${behind} commit(s); ${strategy === 'merge' ? 'merging' : 'rebasing'}`);
      const r = strategy === 'merge' ? git(repo, 'merge', '--no-edit', up) : git(repo, 'rebase', up);
      if (!r.ok) { const c = git(repo, 'diff', '--name-only', '--diff-filter=U').out; git(repo, strategy, '--abort'); throw new Error(`${strategy} onto ${up} conflicts${c ? ' in:\n' + c : ': ' + r.err}\nResolve it by hand and rerun.`); }
      synced = true;
      if (afterSync) await afterSync({ overlap: !!theirs, attempt: i });
    }
    if (!+must(repo, 'rev-list', '--count', `${up}..HEAD`)) return { sha: must(repo, 'rev-parse', 'HEAD'), pushed: false, synced };
    if (beforePush) await beforePush(i);
    const prev = must(repo, 'rev-parse', up);
    const r = git(repo, 'push', '--porcelain', remote, `HEAD:refs/heads/${branch}`);
    if (r.ok) return { sha: must(repo, 'rev-parse', 'HEAD'), prev, pushed: true, synced, attempts: i };
    const msg = r.out + '\n' + r.err;
    if (!/rejected|non-fast-forward|fetch first|failed to update ref|cannot lock ref|stale info|incorrect old value|remote failed to report|timed out|RPC failed|unable to access|Connection/i.test(msg) || /protected branch|hook declined|permission|denied/i.test(msg)) throw new Error(`push failed: ${msg.trim()}`);
    log(`push rejected (attempt ${i}/${tries}); retrying`);
    await sleep(Math.min(20000, 1500 * 2 ** (i - 1)) * (0.5 + Math.random()) * (process.env.STUDIO_FAST_RETRY ? 0.01 : 1));
  }
  throw new Error(`push still rejected after ${tries} attempts`);
}

// ------------------------------------------------------------------ runner
export async function deploy(slug, o = {}) {
  const repo = path.resolve(o.root || findRepo());
  if (!exists(path.join(repo, 'games', slug))) fail(`games/${slug} not found`);
  const cfgFile = path.resolve(o.config || path.join(repo, `tests/${slug}/v2/deploy.json`));
  const def = defaultConfig(repo, slug), user = readJSON(cfgFile, null);
  const cfg = { ...def, ...(user || {}), budget: { ...def.budget, ...(user?.budget || {}) }, smoke: user?.smoke === false ? false : { ...def.smoke, ...(user?.smoke || {}) } };
  cfg.gates = [...(user?.gates || def.gates), ...(user?.extra || [])];
  if (o.init) { if (user && !o.force) fail(`${cfgFile} exists (use --force to overwrite)`); writeJSON(cfgFile, def); console.log(`wrote ${cfgFile}`); return { ok: true }; }

  const only = o.only || [], skip = o.skip || [];
  const match = (pats, n) => pats.some(p => n === p || n.startsWith(p + ':') || (p.endsWith('*') && n.startsWith(p.slice(0, -1))));
  const gates = cfg.gates.filter(g => !g.off && (only.length ? match(only, g.name) : (o.full || !g.full) && (!o.quick || g.quick)) && !match(skip, g.name));
  if (o.plan) {
    console.log(`${user ? cfgFile : 'default gates (studio deploy ' + slug + ' --init to customise)'}\nstamp: ${cfg.stamp || '-'}`);
    for (const g of cfg.gates) console.log(`${gates.includes(g) ? ' ' : '-'} ${g.name.padEnd(22)} ${g.bombadil ? `bombadil ${g.bombadil} ${g.query || ''} ${g.time || '2m'}` : g.studio ? 'studio ' + g.studio.join(' ') : g.run}${g.quick ? '  [quick]' : ''}${g.full ? '  [full]' : ''}`);
    console.log(`  nix                    ${cfg.nix || '-'}\n  push                   ${o.push ? `${cfg.remote} HEAD:${cfg.branch}` : '(only with --push)'}\n  smoke                  ${JSON.stringify(cfg.smoke)}`);
    return { ok: true };
  }

  const work = mkdir(path.join(WORK, 'deploy', slug)), stampDir = mkdir(path.join(work, new Date().toISOString().replace(/[:.]/g, '-')));
  const passedFile = path.join(work, 'passed.json'), passed = o.force ? {} : readJSON(passedFile, {});
  const report = { game: slug, started: new Date().toISOString(), steps: [], ok: true, logs: stampDir };
  const done = () => { report.finished = new Date().toISOString(); writeJSON(path.join(stampDir, 'report.json'), report); writeJSON(path.join(work, 'last.json'), report); return report; };
  const step = async (name, fn) => {
    const t0 = Date.now(); log(`\n== ${name}`);
    let r; try { r = (await fn()) || {}; } catch (e) { r = { ok: false, detail: e.message }; }
    const s = { name, ok: r.ok !== false, skipped: r.skipped, detail: r.detail, seconds: +((Date.now() - t0) / 1000).toFixed(1) };
    report.steps.push(s); if (!s.ok) report.ok = false;
    log(`${s.skipped ? 'skip' : s.ok ? ' ok ' : 'FAIL'} ${name}${s.detail ? ': ' + s.detail : ''} (${fmtDur(s.seconds)})`);
    return s.ok;
  };
  const bail = () => { summary(report); return done(); };
  const scope = [`games/${slug}`, `tests/${slug}`];
  const treeKey = () => hash(git(repo, 'rev-parse', ...scope.map(s => `HEAD:${s}`)).out || git(repo, 'rev-parse', 'HEAD').out, git(repo, 'status', '--porcelain', '--', ...scope).out, git(repo, 'diff', 'HEAD', '--', ...scope).out);

  // 1. restamp
  const restamp = async () => {
    if (!cfg.stamp) return { skipped: true };
    const before = git(repo, 'status', '--porcelain', '--', ...scope).out;
    const r = await exec(cfg.stamp, { cwd: repo, logFile: path.join(stampDir, 'stamp.log'), quiet: !o.verbose });
    if (r.code) return { ok: false, detail: r.tail.slice(-1500) };
    const after = git(repo, 'status', '--porcelain', '--', ...scope).out;
    if (after && after !== before) {
      if (o.push || o.commit) { must(repo, 'add', '-A', '--', ...scope); must(repo, 'commit', '-q', '-m', `${cfg.title || slug}: restamp cache hashes`); return { detail: 'committed new stamps' }; }
      return { detail: 'stamps updated in the working tree' };
    }
    return { detail: 'up to date' };
  };

  if (o.push || o.commit) {
    const dirty = git(repo, 'status', '--porcelain').out;
    if (dirty) { await step('clean tree', () => ({ ok: false, detail: `commit or stash first:\n${dirty.split('\n').slice(0, 15).join('\n')}` })); return bail(); }
  }
  if (!match(skip, 'stamp') && !(await step('stamp', restamp))) return bail();

  // 2. scope and budget
  if (o.push) {
    const ok = await step('scope', () => {
      must(repo, 'fetch', '-q', cfg.remote, cfg.branch);
      const up = `${cfg.remote}/${cfg.branch}`, base = must(repo, 'merge-base', 'HEAD', up);
      const files = must(repo, 'diff', '--name-only', base, 'HEAD').split('\n').filter(Boolean);
      if (!files.length) return { detail: 'nothing new to push' };
      const bad = outside(files, [...cfg.allow, ...(o.allow || [])]);
      return bad.length ? { ok: false, detail: `changes outside ${cfg.allow.join(', ')}:\n${bad.slice(0, 20).join('\n')}${bad.length > 20 ? `\n… ${bad.length - 20} more` : ''}\n(--allow <prefix> permits more)` } : { detail: `${files.length} files` };
    });
    if (!ok) return bail();
  }
  if (cfg.budget && !match(skip, 'budget')) {
    const ok = await step('budget', () => {
      const now = dirBytes(path.join(repo, 'games', slug)) / 1e6, was = cfg.budget.base ? treeBytes(repo, cfg.budget.base, `games/${slug}`) / 1e6 : 0;
      const d = `${now.toFixed(1)} MB${was ? `, ${(now - was >= 0 ? '+' : '') + (now - was).toFixed(1)} MB over baseline` : ''}`;
      const over = now > cfg.budget.totalMB || (was && now - was > cfg.budget.addMB);
      return { ok: !over, detail: over ? `${d} exceeds +${cfg.budget.addMB} / ${cfg.budget.totalMB} MB (--skip budget overrides)` : d };
    });
    if (!ok) return bail();
  }

  // 3. gates
  let server = null, env = {};
  const needServer = async () => {
    if (server) return server;
    server = await startServer(repo, path.join(stampDir, 'server.log'));
    const { testEnv } = await import('./smoke.mjs');
    env = { ...testEnv(repo, slug, `${server.origin}/games/${slug}/`), ORIGIN: server.origin, ...(cfg.env || {}) };
    return server;
  };
  const runGate = async (g, { again } = {}) => step(g.name, async () => {
    const key = hash(treeKey(), g);
    if (!again && passed[g.name] === key && o.cache !== false) return { skipped: true, detail: 'passed earlier on this tree' };
    const logFile = path.join(stampDir, g.name.replace(/[^\w.-]+/g, '_') + '.log');
    let cmd = g.run, e = { ...(cfg.env || {}), ...(g.env || {}) };
    if (g.server || g.bombadil || /\{(url|origin)\}/.test(cmd || '')) { await needServer(); e = { ...env, ...e }; }
    if (g.bombadil) {
      const bin = process.env.BOMBADIL || findTool('bombadil');
      if (!bin) return g.optional ? { skipped: true, detail: 'bombadil not installed' } : { ok: false, detail: 'bombadil not found. Put it on PATH or set BOMBADIL (or run inside `devenv shell`).' };
      const wrap = path.join(repo, `tests/${slug}/chrome-webgl.sh`);
      if (exists(wrap)) { e.REAL_CHROME = e.CHROME || chromePath(); e.CHROME = wrap; }
      cmd = `${sq(bin)} browser test --headless --no-sandbox --exit-on-violation --time-limit ${o.time || g.time || '2m'} ${sq(`${server.origin}${g.path || `/games/${slug}/`}${g.query || ''}`)} ${sq(g.bombadil)}`;
    }
    if (g.studio) {
      let a = [...g.studio]; const i = a.indexOf('--max-shots');
      if (i >= 0) { const n = +a[i + 1]; a.splice(i, 2); const { loadModule } = await import('./util.mjs'); const d = await loadModule(path.resolve(repo, a[1])); const s = (d.shots || d).filter(x => !x.device); a.push('--only', Array.from({ length: Math.min(n, s.length) }, (_, k) => s[Math.floor((k * s.length) / n)].id).join(',')); }
      cmd = [process.execPath, path.join(HOME, 'studio.mjs'), ...a].map(sq).join(' ');
    }
    cmd = cmd.replaceAll('{url}', server ? `${server.origin}/games/${slug}/` : '').replaceAll('{origin}', server?.origin || '').replaceAll('{out}', stampDir);
    let r;
    for (let k = 0; k <= (g.retries || 0); k++) { r = await exec(cmd, { cwd: repo, env: e, logFile, timeout: g.timeout || 1800, quiet: !o.verbose }); if (!r.code) break; }
    if (r.code) { delete passed[g.name]; writeJSON(passedFile, passed); return { ok: false, detail: `exit ${r.code}, log ${logFile}\n${r.tail.split('\n').slice(-25).join('\n')}` }; }
    passed[g.name] = key; writeJSON(passedFile, passed);
    return {};
  });
  try {
    for (const g of gates) if (!(await runGate(g)) && !o.keepGoing) return bail();
    if (!report.ok) return bail();

    // 4. nix
    const nix = async () => {
      if (!cfg.nix || o.nix === false || match(skip, 'nix')) return step('nix', () => ({ skipped: true }));
      return step('nix', async () => {
        let cmd = cfg.nix;
        if (/^nix\b/.test(cmd) && !has('nix')) { const b = findTool('nix'); if (!b) return { ok: false, detail: 'nix is not installed (install it, or pass --no-nix)' }; cmd = sq(b) + cmd.slice(3); }
        if (git(repo, 'ls-files', '-o', '--exclude-standard', '--', ...scope).out) log('warning: untracked files are invisible to the flake; git add them');
        const r = await exec(cmd, { cwd: repo, logFile: path.join(stampDir, 'nix.log'), timeout: 3600, quiet: !o.verbose });
        return r.code ? { ok: false, detail: r.tail.slice(-2000) } : {};
      });
    };
    if (!(await nix())) return bail();
    if (!o.push) { log('\nAll gates passed. Rerun with --push to deploy (passed gates are remembered).'); summary(report); return done(); }

    // 5. push
    let res;
    const ok = await step('push', async () => {
      res = await pushWithRetry(repo, { remote: cfg.remote, branch: cfg.branch, strategy: o.merge ? 'merge' : cfg.strategy, tries: o.tries || 6, scope,
        afterSync: async ({ overlap }) => {
          if (server) { server.stop(); server = null; }
          if (cfg.stamp && !(await step('restamp', restamp))) throw new Error('restamp failed after sync');
          for (const g of gates.filter(g => g.quick || overlap)) if (!(await runGate(g, { again: true }))) throw new Error(`${g.name} failed after sync`);
        } });
      report.sha = res.sha;
      return { detail: res.pushed ? `${res.sha.slice(0, 10)} -> ${cfg.remote}/${cfg.branch}` : 'already up to date' };
    });
    if (!ok) return bail();
    server?.stop(); server = null;

    // 6. record and smoke
    if (res.pushed) {
      const { defaultDir } = await import('./loops.mjs'); const d = o.loops || defaultDir(slug);
      if (exists(path.join(d, 'loops/history.json'))) { const r = spawnSync(process.execPath, [path.join(HOME, 'studio.mjs'), 'loop', 'deployed', res.sha.slice(0, 10), '--dir', d, '--game', slug, '--root', repo], { encoding: 'utf8', env: process.env }); if (r.stdout) log(r.stdout.trim()); }
    }
    if (o.smoke !== false && cfg.smoke !== false && !match(skip, 'smoke')) {
      const sm = { ...cfg.smoke, rev: res.sha, since: res.prev, root: repo };
      if (o.detach) {
        const lf = path.join(stampDir, 'smoke.log'), a = [path.join(HOME, 'studio.mjs'), 'smoke', slug, '--rev', res.sha, '--root', repo, '--wait', String(sm.wait || 1800)];
        for (const [k, f] of [['since', '--since'], ['test', '--test'], ['tier', '--tier'], ['gfx', '--gfx'], ['query', '--query'], ['ignore', '--ignore'], ['site', '--site'], ['out', '--out']]) if (sm[k]) a.push(f, sm[k]);
        if (sm.live) a.push(...(typeof sm.live === 'string' ? ['--live-mode', sm.live] : ['--live']));
        if (sm.steps?.length) a.push('--step', sm.steps.join(';'));
        const fd = fs.openSync(lf, 'w'); spawn(process.execPath, a, { detached: true, stdio: ['ignore', fd, fd], cwd: repo }).unref();
        report.smokeLog = lf; log(`smoke test continues in the background: ${lf}`);
      } else await step('smoke', async () => { const { smoke } = await import('./smoke.mjs'); const r = await smoke(slug, sm); report.smoke = r; return { ok: r.ok, detail: r.ok ? r.screenshot : r.checks.filter(c => !c.ok).map(c => `${c.name}: ${c.detail}`).join('; ') + ' — fix forward' }; });
    }
    summary(report); return done();
  } finally { server?.stop(); }
}
function summary(r) {
  console.log(`\n${r.ok ? 'PASS' : 'FAIL'} deploy ${r.game}${r.sha ? ' ' + r.sha.slice(0, 10) : ''}`);
  for (const s of r.steps) console.log(`  ${s.skipped ? '-' : s.ok ? '✓' : '✗'} ${s.name.padEnd(24)} ${fmtDur(s.seconds).padStart(6)}  ${(s.detail || '').split('\n')[0].slice(0, 100)}`);
  console.log(`logs: ${r.logs}`);
}

export async function main(argv) {
  const o = parseArgs(argv, { flags: ['push', 'init', 'plan', 'full', 'quick', 'nix', 'smoke', 'keepGoing', 'detach', 'merge', 'commit', 'cache'] });
  const slug = o._[0] || fail('usage: studio deploy <slug> [--plan|--init] [--push] [--full|--quick] [--only a,b] [--skip c] [--keep-going] [--no-nix] [--no-smoke] [--detach] [--force]');
  const r = await deploy(slug, { ...o, only: list(o.only), skip: list(o.skip), allow: list(o.allow), tries: num(o.tries) });
  if (!r.ok) process.exitCode = 1;
}
