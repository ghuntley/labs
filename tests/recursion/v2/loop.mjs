#!/usr/bin/env node
// One command for an improvement loop: capture, measure and compare with the baseline and the previous loop.
//
//   node tests/recursion/v2/loop.mjs [shot|tag ...] [--quick] [--tier t] [--size WxH] [--gfx webgpu]
//   node tests/recursion/v2/loop.mjs --motion [walk|talk|run|effect]   frame strips of the clips in motion.json
//   node tests/recursion/v2/loop.mjs --sweep [--every N]      every scene at low resolution, flagged frames first
//   node tests/recursion/v2/loop.mjs log --problems "..." --changed "..." --gain large|medium|small [--commit sha]
//   node tests/recursion/v2/loop.mjs deployed <sha>           note that the latest loop was deployed
//   node tests/recursion/v2/loop.mjs stop
//
// Captures go to /tmp/recursion-loop/runs/<n>/ with sheet-*.jpg, compare-*.jpg and metrics.json;
// /tmp/recursion-loop/latest points at the newest. Browsers stay warm in the background between runs
// and close after 30 idle minutes. `log` appends to loops.md and keeps the captures as the next "previous".
// Further options: --shots file, --out dir, --vs dir, --jobs N, --frames N, --query k=v, --force, --cold.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { HERE, REPO, arg, flag } from './lib.mjs';
import { Capturer, cliOptions } from './capture.mjs';
import { Sheets } from './sheet.mjs';

const HOME = process.env.RC_LOOP || '/tmp/recursion-loop';
const STORE = process.env.RC_STORE || '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul/games/recursion';
const BASE_REV = '13086b15', LOG = path.join(STORE, 'loops.md'), STATE = path.join(HOME, 'daemon.json'), IDLE_MS = 30 * 60e3;
const VALUED = ['shots', 'root', 'tier', 'size', 'only', 'gfx', 'jobs', 'format', 'every', 'frames', 'query', 'out', 'vs', 'problems', 'changed', 'gain', 'commit', 'note', 'scale'];

const json = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const toolPrint = () => { const h = crypto.createHash('sha1'); for (const f of ['loop.mjs', 'capture.mjs', 'sheet.mjs', 'browser.mjs', 'lib.mjs']) h.update(fs.readFileSync(path.join(HERE, f))); return h.update(REPO).digest('hex').slice(0, 10); };
const git = (...a) => execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

// The game as it was before the overhaul, for shots the stored baseline lacks.
function baselineRoot() {
  for (const d of ['/tmp/recursion-baseline', path.join(HOME, 'wt')]) if (fs.existsSync(path.join(d, 'games/recursion/index.html'))) return d;
  const d = path.join(HOME, 'wt');
  git('worktree', 'add', '--no-checkout', '--detach', d, BASE_REV);
  execFileSync('git', ['-C', d, 'sparse-checkout', 'set', '--no-cone', '/games/*.*', '/games/recursion/', '/games/skyspine/vendor/']);
  execFileSync('git', ['-C', d, 'checkout', '-q', BASE_REV]);
  return d;
}

async function baseline(cap, o, ids, log) {
  const dir = path.join(HOME, 'baseline'), stored = path.join(STORE, 'baseline');
  if (!fs.existsSync(path.join(dir, 'manifest.json')) && fs.existsSync(path.join(stored, 'manifest.json'))) fs.cpSync(stored, dir, { recursive: true });
  const have = new Set(json(path.join(dir, 'manifest.json'), { shots: [] }).shots.filter(s => s.file).map(s => s.id)), need = ids.filter(i => !have.has(i));
  if (need.length) {
    log(`capturing baseline for ${need.join(' ')}`);
    const tmp = path.join(HOME, 'baseline-new');
    await cap.capture({ out: tmp, root: baselineRoot(), shots: o.shots, only: need, jobs: o.jobs, force: true, log });
    const m = json(path.join(dir, 'manifest.json'), { shots: [] }), add = json(path.join(tmp, 'manifest.json')).shots.filter(s => s.file);
    fs.mkdirSync(dir, { recursive: true });
    for (const s of add) fs.copyFileSync(path.join(tmp, s.file), path.join(dir, s.file));
    m.shots = [...m.shots.filter(s => !need.includes(s.id)), ...add];
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(m, null, 1));
  }
  return dir;
}

async function run(cap, sheets, o, log) {
  const runs = path.join(HOME, 'runs'); fs.mkdirSync(runs, { recursive: true });
  const n = fs.readdirSync(runs).reduce((m, d) => Math.max(m, parseInt(d) || 0), 0) + 1;
  const out = o.out ? path.resolve(o.out) : path.join(runs, String(n).padStart(3, '0') + (o.survey ? '-sweep' : o.motion ? '-motion' : ''));
  const costFile = path.join(HOME, 'cost.json'), cost = json(costFile, {});
  const r = await cap.capture({ ...o, out, cost, log });
  const m = json(path.join(out, 'manifest.json'));
  for (const s of m.shots) if (s.ms) cost[s.id] = s.ms;
  fs.writeFileSync(costFile, JSON.stringify(cost));
  const others = o.survey || o.motion ? {} : { baseline: await baseline(cap, o, r.ids, log), previous: o.vs ? path.resolve(o.vs) : path.join(HOME, 'previous') };
  const loop = count() + 1;
  const { metrics, files } = await sheets.review(out, { others, ids: r.ids, title: `${o.survey ? 'Sweep' : `Loop ${loop}`} · ${m.commit.slice(0, 8)}${m.dirty ? '+' : ''} · ${m.tier} ${m.size}` });
  if (!o.out) { const l = path.join(HOME, o.survey ? 'sweep' : o.motion ? 'motion' : 'latest'); fs.rmSync(l, { force: true }); fs.symlinkSync(out, l); }
  const rows = Object.entries(metrics).sort((a, b) => b[1].flags.length - a[1].flags.length || (b[1].previous?.mae ?? 0) - (a[1].previous?.mae ?? 0));
  const table = ['shot | luma | contrast | detail | Δ base | Δ prev | calls | ktris | flags', ...rows.map(([id, q]) => [id, q.luma, q.contrast, q.detail, q.baseline?.mae, q.previous?.mae, q.calls, q.tris && Math.round(q.tris / 1000), q.flags.join(' ')].map(v => v ?? '-').join(' | '))];
  fs.writeFileSync(path.join(out, 'metrics.txt'), table.join('\n') + '\n');
  for (const t of o.survey ? [table[0], ...table.slice(1).filter((t, i) => rows[i][1].flags.length)] : table) log(t);
  log(`${r.count} shots in ${r.sec.toFixed(0)}s -> ${out}`);
  for (const f of files) log(f);
  return { ...r, files };
}

// ------------------------------------------------------------ the log
const count = () => (fs.existsSync(LOG) ? [...fs.readFileSync(LOG, 'utf8').matchAll(/^## Loop (\d+)/gm)].reduce((m, x) => Math.max(m, +x[1]), 0) : 0);
function setCount(n) {
  const f = path.join(STORE, 'status.md'); if (!fs.existsSync(f)) return;
  const s = fs.readFileSync(f, 'utf8'), t = s.replace(/^(Loops: )\d+/m, `$1${n}`); if (t !== s) fs.writeFileSync(f, t);
}
function record() {
  const problems = arg('problems'), changed = arg('changed'), gain = arg('gain'), commit = arg('commit');
  if (!problems || !changed || !['large', 'medium', 'small'].includes(gain)) { console.error('usage: loop.mjs log --problems "..." --changed "..." --gain large|medium|small [--commit sha] [--note "..."]'); process.exit(1); }
  const n = count() + 1, latest = path.join(HOME, 'latest');
  if (!fs.existsSync(LOG)) fs.writeFileSync(LOG, '# Recursion improvement loops\n');
  let kept = '';
  if (fs.existsSync(latest)) {
    const prev = path.join(HOME, 'previous'), m = json(path.join(latest, 'manifest.json')), pm = json(path.join(prev, 'manifest.json'), { shots: [] });
    fs.mkdirSync(prev, { recursive: true });
    const fresh = m.shots.filter(s => s.file);
    for (const s of fresh) fs.copyFileSync(path.join(latest, s.file), path.join(prev, s.file));
    fs.writeFileSync(path.join(prev, 'manifest.json'), JSON.stringify({ ...m, shots: [...pm.shots.filter(s => !fresh.some(f => f.id === s.id)), ...fresh] }, null, 1));
    // a small record that outlives this machine
    const keep = path.join(STORE, 'loops'); fs.mkdirSync(keep, { recursive: true });
    const first = ['compare-1.jpg', 'sheet-1.jpg'].find(f => fs.existsSync(path.join(latest, f)));
    if (first) { kept = path.join(keep, `${String(n).padStart(3, '0')}.jpg`); fs.copyFileSync(path.join(latest, first), kept); }
  }
  fs.appendFileSync(LOG, `\n## Loop ${n} (${gain})\n\n- Problems: ${problems}\n- Changed: ${changed}\n- Gain: ${gain}\n- Deployed: ${commit || 'not yet'}\n${arg('note') ? `- Note: ${arg('note')}\n` : ''}${kept ? `- Sheet: ${kept}\n` : ''}`);
  setCount(n); console.log(`logged loop ${n} in ${LOG}`);
}
function deployed(sha) {
  if (!sha || !fs.existsSync(LOG)) { console.error('usage: loop.mjs deployed <sha>'); process.exit(1); }
  fs.writeFileSync(LOG, fs.readFileSync(LOG, 'utf8').replaceAll('- Deployed: not yet', `- Deployed: ${sha}`)); console.log(`marked pending loops deployed at ${sha}`);
}

// ------------------------------------------------------------ background worker
function daemon() {
  const cap = new Capturer(), sheets = new Sheets(), print = toolPrint();
  let chain = Promise.resolve(), idle;
  const quit = async () => { fs.rmSync(STATE, { force: true }); await Promise.all([cap.close(), sheets.close()]); process.exit(0); };
  const touch = () => { clearTimeout(idle); idle = setTimeout(quit, IDLE_MS); };
  const srv = http.createServer((q, s) => {
    if (q.url === '/ping') return s.end(print);
    if (q.url === '/stop') { s.end('bye'); chain.then(quit); return; }
    let body = ''; q.on('data', d => (body += d));
    q.on('end', () => {
      chain = chain.then(async () => {
        clearTimeout(idle); s.writeHead(200, { 'content-type': 'text/plain' });
        try { const r = await run(cap, sheets, JSON.parse(body), t => s.write(t + '\n')); s.end(`\0${r.failed ? 1 : 0}`); }
        catch (e) { s.end(`${e.stack || e.message}\n\0${1}`); }
        touch();
      });
    });
  });
  srv.requestTimeout = 0; srv.timeout = 0;
  srv.listen(0, '127.0.0.1', () => { fs.writeFileSync(STATE, JSON.stringify({ port: srv.address().port, pid: process.pid })); touch(); });
  process.on('SIGTERM', quit);
}
const call = (port, p, body) => new Promise((ok, no) => {
  const q = http.request({ host: '127.0.0.1', port, path: p, method: body ? 'POST' : 'GET' }, ok); q.on('error', no); q.end(body);
});
const text = async res => { let t = ''; for await (const d of res) t += d; return t; };
async function ping() { const st = json(STATE); if (!st) return null; try { return { ...st, print: await text(await call(st.port, '/ping')) }; } catch { return null; } }
async function worker() {
  let st = await ping();
  if (st && st.print !== toolPrint()) { await text(await call(st.port, '/stop')); fs.rmSync(STATE, { force: true }); st = null; }
  if (st) return st;
  const fd = fs.openSync(path.join(HOME, 'daemon.log'), 'a');
  spawn(process.execPath, [fileURLToPath(import.meta.url), 'daemon'], { detached: true, stdio: ['ignore', fd, fd], cwd: REPO }).unref();
  for (let i = 0; i < 100; i++) { await new Promise(r => setTimeout(r, 100)); if ((st = await ping())) return st; }
  throw new Error(`capture worker did not start; see ${HOME}/daemon.log`);
}

// ------------------------------------------------------------ command line
const args = process.argv.slice(2), words = args.filter((a, i) => !a.startsWith('--') && !VALUED.includes(args[i - 1]?.slice(2)));
fs.mkdirSync(HOME, { recursive: true });
if (words[0] === 'daemon') daemon();
else if (words[0] === 'log') record();
else if (words[0] === 'deployed') deployed(words[1]);
else if (words[0] === 'stop') { const st = await ping(); if (st) await text(await call(st.port, '/stop')); console.log('stopped'); }
else if (flag('help')) console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 14).map(l => l.slice(3)).join('\n'));
else {
  const o = { ...cliOptions(), survey: flag('sweep') || flag('survey'), out: arg('out') && path.resolve(arg('out')), vs: arg('vs') && path.resolve(arg('vs')) };
  if (o.shots) o.shots = path.resolve(o.shots);
  if (words.length) o.only = [...words, ...(o.only ? [o.only] : [])];
  if (flag('quick')) o.scale ||= 0.5;
  if (o.motion) { o.shots ||= path.join(HERE, 'motion.json'); o.scale ||= 0.5; }
  if (flag('cold')) {
    const cap = new Capturer(), sheets = new Sheets(); let code = 0;
    try { code = (await run(cap, sheets, o, console.log)).failed ? 1 : 0; } catch (e) { console.error(e.message); code = 1; }
    await Promise.all([cap.close(), sheets.close()]); process.exit(code);
  }
  const res = await call((await worker()).port, '/run', JSON.stringify(o)); let tail = '';
  res.setEncoding('utf8');
  for await (const d of res) { tail += d; const i = tail.lastIndexOf('\n'); if (i >= 0) { process.stdout.write(tail.slice(0, i + 1)); tail = tail.slice(i + 1); } }
  process.exit(tail.startsWith('\0') ? +tail.slice(1) : 1);
}
