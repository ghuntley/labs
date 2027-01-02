#!/usr/bin/env node
// One command for an improvement loop: capture, measure and compare with the baseline, the previous loop and reference frames.
//
//   node tests/recursion/v2/loop.mjs [shot|tag|area ...] [--quick] [--worst N] [--tier t] [--size WxH] [--gfx webgpu]
//   node tests/recursion/v2/loop.mjs --motion [walk|talk|run|effect]   frame strips of the clips in motion.json
//   node tests/recursion/v2/loop.mjs --sweep [--every N]      every scene at low resolution, worst frames first
//   node tests/recursion/v2/loop.mjs log --problems "..." --changed "..." --gain large|medium|small [--area a,b] [--commit sha]
//   node tests/recursion/v2/loop.mjs revert                   the latest loop was undone and no longer counts
//   node tests/recursion/v2/loop.mjs deployed <sha>           mark every pending loop deployed
//   node tests/recursion/v2/loop.mjs status                   count, whether stopping is allowed, weakest shots
//   node tests/recursion/v2/loop.mjs review <out.jpg>         baseline against now, from the stored frames
//   node tests/recursion/v2/loop.mjs stop
//
// Captures go to /tmp/recursion-loop/runs/<n>/ with sheet-*.jpg, compare-*.jpg and review.json;
// /tmp/recursion-loop/latest points at the newest. Browsers stay warm in the background between runs
// and close after 30 idle minutes. `log` appends to loops.md and keeps the captures as the next "previous".
// Further options: --shots file, --out dir, --vs dir, --jobs N, --frames N, --query k=v, --force, --cold, --noref, --strict, --allow-same, --note "...".
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { HERE, REPO, arg, flag } from './lib.mjs';
import { Capturer, cliOptions, fingerprint } from './capture.mjs';
import { Sheets } from './sheet.mjs';
import { Book, AREAS, GAINS, counted, pad, nextArea } from './book.mjs';
import { OVERHAUL, studio } from './studio.mjs';

const HOME = process.env.RC_LOOP || '/tmp/recursion-loop';
const STORE = process.env.RC_STORE || path.join(OVERHAUL, 'games/recursion');
const BASE_REV = '13086b15', STATE = path.join(HOME, 'daemon.json'), IDLE_MS = 30 * 60e3;
const LIST = path.join(HERE, 'shots.json');
const VALUED = ['shots', 'root', 'tier', 'size', 'only', 'gfx', 'jobs', 'format', 'every', 'frames', 'query', 'out', 'vs', 'problems', 'changed', 'gain', 'commit', 'note', 'scale', 'worst', 'area'];

const json = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const toolPrint = () => { const h = crypto.createHash('sha1'); for (const f of ['loop.mjs', 'capture.mjs', 'sheet.mjs', 'browser.mjs', 'lib.mjs', 'book.mjs', 'studio.mjs']) h.update(fs.readFileSync(path.join(HERE, f))); return h.update(REPO).digest('hex').slice(0, 10); };
const git = (...a) => execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const die = m => { console.error(m); process.exit(1); };
const median = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
const moved = d => !d || d.mae > 0.6 || (d.ssim ?? 1) < 0.995;

// ------------------------------------------------------------ stored frames
// The game as it was before the overhaul, for shots the stored baseline lacks.
function baselineRoot() {
  for (const d of ['/tmp/recursion-baseline', path.join(HOME, 'wt')]) if (fs.existsSync(path.join(d, 'games/recursion/index.html'))) return d;
  const d = path.join(HOME, 'wt');
  git('worktree', 'add', '--no-checkout', '--detach', d, BASE_REV);
  execFileSync('git', ['-C', d, 'sparse-checkout', 'set', '--no-cone', '/games/*.*', '/games/recursion/', '/games/skyspine/vendor/']);
  execFileSync('git', ['-C', d, 'checkout', '-q', BASE_REV]);
  return d;
}
function merge(from, to) {
  const m = json(path.join(from, 'manifest.json')), old = json(path.join(to, 'manifest.json'), { shots: [] });
  fs.mkdirSync(to, { recursive: true });
  const fresh = m.shots.filter(s => s.file);
  for (const s of fresh) fs.copyFileSync(path.join(from, s.file), path.join(to, s.file));
  fs.writeFileSync(path.join(to, 'manifest.json'), JSON.stringify({ ...m, shots: [...old.shots.filter(s => !fresh.some(f => f.id === s.id)), ...fresh] }, null, 1));
}
function storedBaseline() {
  const dir = path.join(HOME, 'baseline'), stored = path.join(STORE, 'baseline');
  if (!fs.existsSync(path.join(dir, 'manifest.json')) && fs.existsSync(path.join(stored, 'manifest.json'))) fs.cpSync(stored, dir, { recursive: true });
  return dir;
}
async function baseline(cap, o, ids, log) {
  const dir = storedBaseline();
  const have = new Set(json(path.join(dir, 'manifest.json'), { shots: [] }).shots.filter(s => s.file).map(s => s.id)), need = ids.filter(i => !have.has(i));
  if (need.length) {
    log(`capturing baseline for ${need.join(' ')}`);
    const tmp = path.join(HOME, 'baseline-new');
    await cap.capture({ out: tmp, root: baselineRoot(), shots: o.shots, only: need, jobs: o.jobs, force: true, log });
    merge(tmp, dir);
  }
  return dir;
}
// Frames the next loop compares with: the latest counted loop, with the baseline filling in shots it lacks.
function previous(book) {
  const id = book.h.head; if (!id || id === '000') return null;
  const dir = path.join(HOME, 'kept', `${id}-${crypto.createHash('sha1').update(STORE).digest('hex').slice(0, 6)}`);
  if (!fs.existsSync(path.join(dir, 'manifest.json'))) {
    if (!book.unpack(dir)) return null;
    const base = storedBaseline(), have = new Set(json(path.join(dir, 'manifest.json')).shots.map(s => s.id)), b = json(path.join(base, 'manifest.json'), { shots: [] });
    const m = json(path.join(dir, 'manifest.json'));
    for (const s of b.shots) if (s.file && !have.has(s.id)) { fs.copyFileSync(path.join(base, s.file), path.join(dir, s.file)); m.shots.push(s); }
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(m, null, 1));
  }
  return dir;
}
const seenFile = path.join(HOME, 'seen.json');
const known = prev => ({ ...json(seenFile, {}), ...(prev ? json(path.join(prev, 'review.json'), { shots: {} }).shots : {}) });

// ------------------------------------------------------------ ranking
// Weakest first: distance from typical reference frames, severe flags, and how long a shot has gone untouched.
function rank(metrics, book, list) {
  const by = new Map(list.shots.map(s => [s.id, s])), now = book.next - 1;
  return Object.entries(metrics).filter(([id]) => by.has(id)).map(([id, q]) => {
    const s = by.get(id), why = [...q.flags, ...(q.gaps || []).slice(0, 2)], mark = book.h.marks?.[id];
    let score = (q.gap || 0) + (q.severity >= 10 ? 5 : 0) + (q.gap === undefined ? q.severity / 3 : 0);
    if (now >= 3) {
      const idle = now - (book.h.seen?.[id]?.touched || 0);
      score += Math.min(1, idle / 10) * 0.6; if (idle >= 6) why.push(`untouched for ${idle} loops`);
    }
    if (mark) { score += mark.weight ?? 2; why.unshift(mark.note || 'marked weak'); }
    return { id, label: s.label, area: s.area || 'places', score: +(score * (s.weight ?? 1)).toFixed(2), why };
  }).sort((a, b) => b.score - a.score);
}
const rankLines = r => r.map(x => `  ${x.score.toFixed(2).padStart(5)}  ${x.id.padEnd(14)} ${x.area.padEnd(11)} ${x.why.join(', ')}`);
const areasOf = list => [...list.shots.map(s => s.area), 'motion'];

async function run(cap, sheets, o, log) {
  const runs = path.join(HOME, 'runs'); fs.mkdirSync(runs, { recursive: true });
  const book = new Book(STORE), list = json(o.shots || LIST), prev = previous(book), plain = !o.survey && !o.motion;
  if (o.worst) {
    const k = known(prev);
    if (!Object.keys(k).length) {
      const tmp = path.join(HOME, 'baseline-review');
      fs.cpSync(storedBaseline(), tmp, { recursive: true });
      Object.assign(k, (await sheets.review(tmp)).metrics);
      fs.writeFileSync(seenFile, JSON.stringify(k));
    }
    o = { ...o, only: rank(k, book, list).slice(0, +o.worst).map(r => r.id) };
  }
  const n = fs.readdirSync(runs).reduce((m, d) => Math.max(m, parseInt(d) || 0), 0) + 1;
  const out = o.out ? path.resolve(o.out) : path.join(runs, pad(n) + (o.survey ? '-sweep' : o.motion ? '-motion' : ''));
  const costFile = path.join(HOME, 'cost.json'), cost = json(costFile, {});
  const r = await cap.capture({ ...o, out, cost, log });
  const m = json(path.join(out, 'manifest.json'));
  for (const s of m.shots) if (s.ms) cost[s.id] = s.ms;
  fs.writeFileSync(costFile, JSON.stringify(cost));
  const others = plain ? { baseline: await baseline(cap, o, r.ids, log), previous: o.vs ? path.resolve(o.vs) : prev } : {};
  const refs = plain && !o.noref ? list.loop?.ref || [] : [];
  const { metrics, files, notes, studio: measured } = await sheets.review(out, { others, ids: r.ids, refs, worstFirst: !!o.survey, title: `${o.survey ? 'Sweep' : o.motion ? 'Motion' : `Loop ${book.next}`} · ${m.commit.slice(0, 8)}${m.dirty ? '+' : ''} · ${m.tier} ${m.size}` });
  if (!o.out) { const l = path.join(HOME, o.survey ? 'sweep' : o.motion ? 'motion' : 'latest'); fs.rmSync(l, { force: true }); fs.symlinkSync(out, l); }
  if (plain) fs.writeFileSync(seenFile, JSON.stringify({ ...json(seenFile, {}), ...metrics }));
  const rows = Object.entries(metrics).sort((a, b) => b[1].severity - a[1].severity || (b[1].previous?.mae ?? 0) - (a[1].previous?.mae ?? 0));
  const table = [`shot | luma | contrast | detail |${measured ? ' sharp | gap |' : ''} Δ base | Δ prev | calls | ktris | flags`,
    ...rows.map(([id, q]) => [id, q.luma, q.contrast, q.detail, ...(measured ? [q.sharp, q.gap] : []), q.baseline?.mae, q.previous?.mae, q.calls, q.tris && Math.round(q.tris / 1000), q.flags.join(' ')].map(v => v ?? '-').join(' | '))];
  fs.writeFileSync(path.join(out, 'metrics.txt'), table.join('\n') + '\n');
  for (const t of o.survey ? [table[0], ...table.slice(1).filter((t, i) => rows[i][1].flags.length)] : table) log(t);
  for (const t of notes) log(`note: ${t}`);
  const bad = rows.filter(([, q]) => q.severity >= 10).map(([id]) => id);
  if (o.survey) log(`${rows.filter(([, q]) => q.flags.length).length} of ${rows.length} flagged${bad.length ? `; broken: ${bad.join(' ')}` : '; none broken'}`);
  if (plain) { log('weakest shots (from image statistics; trust your eyes):'); for (const t of rankLines(rank(metrics, book, list).slice(0, 6))) log(t); }
  log(`${r.count} shots in ${r.sec.toFixed(0)}s -> ${out}`);
  for (const f of files) log(f);
  return { ...r, failed: r.failed || (o.strict ? bad.length : 0), files };
}

// ------------------------------------------------------------ the log
function record() {
  const problem = arg('problems'), fix = arg('changed'), gain = arg('gain'), deployed = arg('commit');
  if (!problem || !fix || !GAINS.includes(gain)) die('usage: loop.mjs log --problems "..." --changed "..." --gain large|medium|small [--area a,b] [--commit sha] [--note "..."] [--allow-same]');
  let areas = arg('area')?.split(',');
  if (areas?.some(a => !AREAS.includes(a))) die(`areas: ${AREAS.join(', ')}`);
  const book = new Book(STORE), latest = path.join(HOME, 'latest');
  if (!fs.existsSync(latest)) die('capture first: node tests/recursion/v2/loop.mjs');
  const from = fs.realpathSync(latest), m = json(path.join(from, 'manifest.json')), { shots: q } = json(path.join(from, 'review.json'));
  if (m.print !== fingerprint(m.root)) die('the game changed after the last capture; capture again before logging');
  if (m.scale && m.scale !== 1) die('the last capture was at reduced size; capture again without --quick before logging');
  const ids = Object.keys(q), changed = ids.filter(id => q[id].luma !== undefined && moved(q[id].previous || q[id].baseline));
  if (!changed.length && !flag('allow-same')) { console.error('nothing visibly changed in these shots, so the loop was not logged. Capture the shots it affects, or pass --allow-same for motion-only work.'); process.exit(3); }
  if (!areas) {
    const c = {}; for (const s of m.shots) if (s.area && changed.includes(s.id)) c[s.area] = (c[s.area] || 0) + 1;
    const top = Object.entries(c).sort((a, b) => b[1] - a[1]); areas = top.filter(([, k]) => k >= top[0][1] / 2).slice(0, 2).map(([a]) => a);
  }
  const prev = previous(book), base = storedBaseline(), before = json(path.join(prev || base, 'review.json'), { shots: {} }).shots;
  const both = ids.filter(id => before[id]?.gap !== undefined && q[id].gap !== undefined), mid = (src, k, set = both) => median(set.map(id => src[id][k]));
  const gap = both.length ? [mid(before, 'gap'), mid(q, 'gap')] : undefined, fl = src => both.reduce((a, id) => a + src[id].flags.length, 0);
  const stats = [gap && `gap ${gap.join('→')}, flags ${fl(before)}→${fl(q)}`, mid(q, 'calls', ids) && `${mid(q, 'calls', ids)} calls, ${Math.round(mid(q, 'tris', ids) / 1000)}k tris`].filter(Boolean).join(', ');
  const n = book.next, sheet = `loops/${pad(n)}.jpg`, first = ['compare-1.jpg', 'sheet-1.jpg'].find(f => fs.existsSync(path.join(from, f)));
  const next = path.join(HOME, 'next'); fs.rmSync(next, { recursive: true, force: true });
  merge(prev || base, next); merge(from, next);
  const all = { ...before, ...q }, list = json(LIST);
  fs.writeFileSync(path.join(next, 'review.json'), JSON.stringify({ shots: all }, null, 1));
  fs.mkdirSync(book.store, { recursive: true }); fs.copyFileSync(path.join(from, first), path.join(STORE, sheet));
  book.h.ranked = rank({ ...known(prev), ...q }, book, list).slice(0, 10);
  book.add({ problem, fix, gain, note: arg('note'), areas, shots: ids, changed, stats, gap, commit: m.commit.slice(0, 10), dirty: m.dirty || undefined, deployed, sheet }, { frames: next, baseline: base });
  console.log(`logged loop ${n} in ${book.md}\n${book.verdict.text}\nlongest untouched area: ${nextArea(book.loops, areasOf(list))}`);
  if (book.count % 5 === 0) console.log('time for a sweep: node tests/recursion/v2/loop.mjs --sweep');
}
function revert() {
  const book = new Book(STORE); if (!book.head) die('no loop to revert');
  const l = book.revert(arg('note'), storedBaseline());
  console.log(`loop ${l.n} reverted. ${book.verdict.text}`);
}
function deployed(sha) {
  if (!sha) die('usage: loop.mjs deployed <sha>');
  console.log(`marked ${new Book(STORE).deploy(sha).length} loop(s) deployed at ${sha}`);
}
function status() {
  const book = new Book(STORE), v = book.verdict, list = json(LIST);
  console.log(v.text); console.log(GAINS.map(g => `${g} ${v.tally[g]}`).join(' · '));
  console.log(`${counted(book.loops).filter(l => !l.deployed).length} loop(s) not deployed · ${book.md}`);
  for (const l of book.loops.slice(-5)) console.log(`  ${l.n}. [${l.reverted ? 'reverted' : l.gain || '?'}] ${String(l.problem).slice(0, 90)}`);
  const k = known(previous(book));
  if (Object.keys(k).length) console.log(['weakest shots:', ...rankLines(rank(k, book, list).slice(0, 8))].join('\n'));
  if (book.count) console.log(`longest untouched area: ${nextArea(book.loops, areasOf(list))}`);
}
async function review(out) {
  if (!out) die('usage: loop.mjs review <out.jpg>');
  const book = new Book(STORE), now = previous(book) || (fs.existsSync(path.join(HOME, 'latest')) && fs.realpathSync(path.join(HOME, 'latest')));
  if (!now) die('nothing captured yet');
  const base = storedBaseline(), S = await studio(); out = path.resolve(out);
  if (S) { const r = await S.sheet.compare(base, now, out, { title: 'Recursion', only: arg('only')?.split(',') }); for (const f of r.files) console.log(f.file); return; }
  const tmp = path.join(HOME, 'review'); fs.rmSync(tmp, { recursive: true, force: true }); fs.cpSync(now, tmp, { recursive: true });
  const sh = new Sheets(); const { files } = await sh.review(tmp, { others: { baseline: base }, per: 12, title: 'Recursion' }); await sh.close();
  files.filter(f => /compare-/.test(f)).forEach((f, i) => { const t = i ? out.replace(/\.jpg$/, `${String.fromCharCode(97 + i)}.jpg`) : out; fs.copyFileSync(f, t); console.log(t); });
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
else if (words[0] === 'revert') revert();
else if (words[0] === 'deployed') deployed(words[1]);
else if (words[0] === 'status') status();
else if (words[0] === 'review') await review(words[1]);
else if (words[0] === 'stop') { const st = await ping(); if (st) await text(await call(st.port, '/stop')); console.log('stopped'); }
else if (flag('help')) console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 17).map(l => l.slice(3)).join('\n'));
else {
  const o = { ...cliOptions(), survey: flag('sweep') || flag('survey'), out: arg('out') && path.resolve(arg('out')), vs: arg('vs') && path.resolve(arg('vs')), worst: arg('worst'), noref: flag('noref'), strict: flag('strict') };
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
