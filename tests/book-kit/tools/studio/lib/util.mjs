// Small shared helpers: arguments, files, processes, ffmpeg.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const HOME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const WORK = process.env.STUDIO_HOME || '/tmp/studio';
export const KIT = process.env.KIT_HOME || '/tmp/kit';
export const BASELINE = process.env.STUDIO_BASELINE || '13086b15';
export const TIERS = ['min', 'low', 'medium', 'high', 'ultra'];
export const DEVICES = {
  desktop: { size: [1280, 720], dpr: 1 },
  phone: { size: [390, 844], dpr: 2, touch: true },
  'phone-landscape': { size: [844, 390], dpr: 2, touch: true },
  tablet: { size: [820, 1180], dpr: 1.5, touch: true },
  'tablet-landscape': { size: [1180, 820], dpr: 1.5, touch: true },
};

export class UsageError extends Error {}
export const fail = msg => { throw new UsageError(msg); };

// parseArgs(argv, { flags: ['force'], alias: { o: 'out' } }) -> { _: [...], force: true, tier: 'high' }
export function parseArgs(argv, { flags = [], alias = {} } = {}) {
  const out = { _: [] }, bools = new Set(['help', 'verbose', 'force', 'quiet', ...flags]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') { out._.push(...argv.slice(i + 1)); break; }
    const m = /^--?([A-Za-z][\w-]*)(?:=(.*))?$/s.exec(a);
    if (!m || (a[1] !== '-' && !alias[m[1]])) { out._.push(a); continue; }
    let k = alias[m[1]] || m[1];
    k = k.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    if (m[2] !== undefined) out[k] = m[2];
    else if (k.startsWith('no') && /^[A-Z]/.test(k[2] || '') && bools.has(k[2].toLowerCase() + k.slice(3))) out[k[2].toLowerCase() + k.slice(3)] = false;
    else if (bools.has(k)) out[k] = true;
    else if (i + 1 < argv.length) out[k] = argv[++i];
    else fail(`--${m[1]} needs a value`);
  }
  return out;
}

export const list = v => (v === undefined || v === true || v === '' ? [] : String(v).split(',').map(s => s.trim()).filter(Boolean));
export const num = (v, d) => (v === undefined || v === '' ? d : Number.isFinite(+v) ? +v : fail(`not a number: ${v}`));
export function parseSize(v, d = [1280, 720]) {
  if (!v) return d;
  if (Array.isArray(v)) return v.map(Number);
  const m = /^(\d+)[x×](\d+)$/.exec(String(v));
  if (!m) fail(`size must look like 1280x720, got ${v}`);
  return [+m[1], +m[2]];
}
export const onOff = v => (v === undefined ? undefined : v === true || /^(1|on|true|yes)$/i.test(String(v)));

export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const mkdir = d => { fs.mkdirSync(d, { recursive: true }); return d; };
export const exists = f => fs.existsSync(f);
export const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (d !== undefined) return d; throw new Error(`${f}: ${e.message}`); } };
export function writeAtomic(f, data) {
  mkdir(path.dirname(path.resolve(f)));
  const tmp = `${f}.${process.pid}.${Math.random().toString(36).slice(2, 7)}.tmp`;
  fs.writeFileSync(tmp, data); fs.renameSync(tmp, f);
}
export const writeJSON = (f, v) => writeAtomic(f, JSON.stringify(v, null, 1) + '\n');
export function copyAtomic(a, b) {
  mkdir(path.dirname(path.resolve(b)));
  const tmp = `${b}.${process.pid}.tmp`;
  fs.copyFileSync(a, tmp); fs.renameSync(tmp, b);
}
export const hash = (...parts) => { const h = crypto.createHash('sha1'); for (const p of parts) h.update(typeof p === 'string' || Buffer.isBuffer(p) ? p : stable(p) ?? ''); return h.digest('hex').slice(0, 12); };
export function stable(v) {
  return JSON.stringify(v, (k, x) => {
    if (typeof x === 'function') return 'fn:' + x.toString();
    if (x && typeof x === 'object' && !Array.isArray(x)) return Object.fromEntries(Object.keys(x).sort().map(key => [key, x[key]]));
    return x;
  });
}
export const slugify = s => String(s).toLowerCase().normalize('NFKD').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'x';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const round = (v, n = 3) => (Number.isFinite(v) ? +v.toFixed(n) : v);
export const median = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
export const mean = a => { const s = a.filter(Number.isFinite); return s.length ? s.reduce((x, y) => x + y, 0) / s.length : NaN; };
export const fmtBytes = b => (b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : (b / 1e3).toFixed(0) + ' kB');
export const fmtNum = n => (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(Math.round(n)));
export const fmtDur = s => (s >= 3600 ? `${Math.floor(s / 3600)}h${String(Math.round((s % 3600) / 60)).padStart(2, '0')}m` : s >= 90 ? `${Math.round(s / 60)}m` : `${s.toFixed(s < 10 ? 1 : 0)}s`);
export const log = (...a) => { if (!process.env.STUDIO_QUIET) console.error(...a); };

export function walk(d) {
  if (!exists(d)) return [];
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
}
export const dirBytes = d => walk(d).reduce((n, f) => n + fs.statSync(f).size, 0);

// ---------------------------------------------------------------- processes
export function run(cmd, args, { input, cwd, env, quiet, maxBuffer = 1 << 30, allowFail, timeout } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, env: env ? { ...process.env, ...env } : process.env, stdio: ['pipe', 'pipe', 'pipe'] });
    const out = [], err = []; let n = 0, timer;
    if (timeout) timer = setTimeout(() => p.kill('SIGKILL'), timeout);
    p.stdout.on('data', d => { n += d.length; if (n <= maxBuffer) out.push(d); });
    p.stderr.on('data', d => { err.push(d); if (quiet === false) process.stderr.write(d); });
    p.on('error', e => { clearTimeout(timer); reject(new Error(`${cmd}: ${e.message}`)); });
    p.on('close', code => {
      clearTimeout(timer);
      const r = { code, stdout: Buffer.concat(out), stderr: Buffer.concat(err).toString() };
      if (code && !allowFail) reject(new Error(`${cmd} ${args.join(' ').slice(0, 400)} exited ${code}\n${r.stderr.slice(-3000)}`));
      else resolve(r);
    });
    p.stdin.on('error', () => {});
    p.stdin.end(input);
  });
}
export const sh = (cmd, args, o = {}) => { const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...o }); return r.status === 0 ? r.stdout.trim() : null; };
export const has = cmd => sh('sh', ['-c', `command -v ${cmd}`]) !== null;
export const ffmpeg = (args, o) => run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], o);
export async function ffprobe(file) {
  const r = await run('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file]);
  return JSON.parse(r.stdout.toString());
}
export function needFfmpeg() { if (!has('ffmpeg')) fail('ffmpeg is required (apt-get install ffmpeg, or use the devenv shell)'); }

export function withTimeout(p, ms, what) {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(Object.assign(new Error(`${what} timed out after ${Math.round(ms / 1000)}s`), { timeout: true })), ms); })]).finally(() => clearTimeout(t));
}

// ---------------------------------------------------------------- checkouts
export function findRepo(start = process.cwd()) {
  if (process.env.STUDIO_ROOT) return path.resolve(process.env.STUDIO_ROOT);
  for (const s of [start, HOME]) {
    let d = path.resolve(s);
    for (;;) {
      if (exists(path.join(d, 'games')) && (exists(path.join(d, '.git')) || exists(path.join(d, 'tests')))) return d;
      const up = path.dirname(d); if (up === d) break; d = up;
    }
  }
  if (exists('/agent/repos/labs/games')) return '/agent/repos/labs';
  fail('cannot find a labs checkout; run inside one or pass --root <dir>');
}

export function gitInfo(root, slug) {
  const dir = slug === 'kit-harness' ? 'tests/book-kit' : slug && `games/${slug}`;
  const exp = readJSON(path.join(root, '.studio-rev'), null);
  if (exp) return { commit: exp.commit.slice(0, 10), dirty: false, stamp: exp.trees[dir] || exp.commit };
  const commit = sh('git', ['-C', root, 'rev-parse', '--short=10', 'HEAD']);
  if (!commit) return { commit: null, dirty: false, stamp: hash(walk(path.join(root, dir || 'games')).slice(0, 5000).map(f => { const s = fs.statSync(f); return `${f}:${s.size}:${s.mtimeMs}`; }).join()) };
  const scope = dir ? ['--', dir, 'games/skyspine/vendor'] : [];
  const st = sh('git', ['-C', root, 'status', '--porcelain', ...scope]) || '';
  // The tree id of the game folder stays put when unrelated commits land.
  const tree = (dir && sh('git', ['-C', root, 'rev-parse', '--short=12', `HEAD:${dir}`])) || commit;
  let stamp = tree;
  if (st) {
    const diff = sh('git', ['-C', root, 'diff', 'HEAD', '--binary', ...scope]) || '';
    const untracked = (sh('git', ['-C', root, 'ls-files', '-o', '--exclude-standard', ...scope]) || '').split('\n').filter(Boolean);
    stamp = hash(tree, diff, untracked.map(f => { try { const s = fs.statSync(path.join(root, f)); return `${f}:${s.size}:${s.mtimeMs}`; } catch { return f; } }).join());
  }
  return { commit, dirty: !!st, stamp };
}

// A read-only export of what one game needs at a revision. Uses git archive, so the
// repository's config and worktree list stay untouched.
export function worktree(repo, rev, slug) {
  let sha = sh('git', ['-C', repo, 'rev-parse', '--verify', '-q', `${rev}^{commit}`]);
  if (!sha) { sh('git', ['-C', repo, 'fetch', '-q', 'origin', rev]); sha = sh('git', ['-C', repo, 'rev-parse', '--verify', '-q', 'FETCH_HEAD^{commit}']); }
  if (!sha) fail(`unknown git revision ${rev}`);
  const dir = mkdir(path.join(WORK, 'wt', sha.slice(0, 10))), mark = path.join(dir, '.studio-rev');
  const info = readJSON(mark, { commit: sha, trees: {} });
  const tree = p => sh('git', ['-C', repo, 'rev-parse', '--short=12', `${sha}:${p}`]);
  const pull = paths => {
    const want = paths.filter(p => !info.trees[p] && tree(p));
    if (!want.length) return;
    log(`exporting ${want.filter(p => !/\.[a-z]+$/.test(p)).join(', ') || 'shared files'} at ${sha.slice(0, 10)} to ${dir}`);
    execFileSync('bash', ['-c', 'set -o pipefail; git -C "$0" archive --format=tar "$1" -- "${@:3}" | tar -x -C "$2"', repo, sha, dir, ...want], { stdio: ['ignore', 'ignore', 'inherit'] });
    for (const p of want) info.trees[p] = tree(p);
    writeJSON(mark, info);
  };
  const top = (sh('git', ['-C', repo, 'ls-tree', sha, 'games/']) || '').split('\n').filter(l => / blob /.test(l)).map(l => l.split('\t')[1]);
  const main = slug === 'kit-harness' ? 'tests/book-kit' : slug ? `games/${slug}` : 'games';
  if (!tree(main)) fail(`${main} does not exist at ${rev}`);
  pull([...top, 'games/skyspine/vendor', 'srv/sdk', main]);
  // Sibling game folders this game imports from.
  if (slug && slug !== 'kit-harness') {
    const extra = new Set();
    for (const f of walk(path.join(dir, main)).filter(f => /\.(js|html|css)$/.test(f)))
      for (const m of fs.readFileSync(f, 'utf8').matchAll(/(?:\.\.\/|\/games\/)+([a-z0-9-]+)\/[\w./-]+\.(?:js|webp|bin|png|css|woff2)/g))
        if (m[1] !== slug && m[1] !== 'skyspine') extra.add(`games/${m[1]}`);
    pull([...extra]);
  }
  return dir;
}

export function resolveRoot(o, slug) {
  const repo = o.root ? path.resolve(o.root) : findRepo();
  if (o.baseline || o.rev) return { root: worktree(repo, o.rev || BASELINE, slug), repo, baseline: !!o.baseline || String(o.rev).startsWith(BASELINE) };
  return { root: repo, repo, baseline: false };
}

// ---------------------------------------------------------------- memory
// Memory this machine can still give, counting a balloon that deflates under pressure.
export function memInfo() {
  let total = os.totalmem(), avail = os.freemem(), balloon = 0;
  try {
    const mi = fs.readFileSync('/proc/meminfo', 'utf8'), kb = k => +(new RegExp(`^${k}:\\s+(\\d+)`, 'm').exec(mi)?.[1] || 0) * 1024;
    total = kb('MemTotal') || total; avail = kb('MemAvailable') || avail;
    const vm = fs.readFileSync('/proc/vmstat', 'utf8'), pg = k => +(new RegExp(`^${k} (\\d+)`, 'm').exec(vm)?.[1] || 0);
    balloon = Math.max(0, pg('balloon_inflate') - pg('balloon_deflate')) * 4096;
    if (balloon && deflatesOnOom()) avail = Math.min(total, avail + balloon);
  } catch {}
  return { total, avail, balloon };
}
function deflatesOnOom() {
  try {
    for (const d of fs.readdirSync('/sys/bus/virtio/devices')) {
      const b = `/sys/bus/virtio/devices/${d}`;
      if (fs.readFileSync(`${b}/device`, 'utf8').trim() === '0x0005') return fs.readFileSync(`${b}/features`, 'utf8')[2] === '1';
    }
  } catch {}
  return false;
}
// Parallel browsers that fit: software GL already spreads one frame over every core.
export function autoJobs({ tier = 'high', pixels = 1280 * 720, perJob, mem = memInfo(), cores = os.cpus().length } = {}) {
  const gb = perJob || ({ min: 1.2, low: 1.8, medium: 2.5, high: 3.5, ultra: 5 }[tier] || 3.5) + pixels / 2e6;
  const byMem = Math.floor((mem.avail / 2 ** 30 - 2) / gb);
  const byCpu = tier === 'min' || tier === 'low' || pixels < 0.4e6 ? Math.ceil(cores / 1.5) : Math.ceil(cores / 2);
  return Math.max(1, Math.min(4, byMem, byCpu));
}
// Resident memory of all descendants of this process, in bytes.
export function childRss(root = process.pid) {
  const out = sh('ps', ['-eo', 'pid=,ppid=,rss=']) || '';
  const rows = out.split('\n').map(l => l.trim().split(/\s+/).map(Number)), kids = new Map();
  for (const [p, pp] of rows) { if (!kids.has(pp)) kids.set(pp, []); kids.get(pp).push(p); }
  const rss = new Map(rows.map(r => [r[0], r[2]])); let sum = 0; const st = [...(kids.get(root) || [])];
  while (st.length) { const p = st.pop(); sum += (rss.get(p) || 0) * 1024; st.push(...(kids.get(p) || [])); }
  return sum;
}

// ---------------------------------------------------------------- modules with functions
export async function loadModule(file) {
  const f = path.resolve(file);
  if (!exists(f)) fail(`no such file: ${file}`);
  if (f.endsWith('.json')) return readJSON(f);
  const m = await import(pathToFileURL(f).href + `?t=${fs.statSync(f).mtimeMs}`);
  return m.default ?? m;
}
// Functions travel into the page as source.
export function packFns(v) {
  if (typeof v === 'function') return { __fn: fnSource(v) };
  if (Array.isArray(v)) return v.map(packFns);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, packFns(x)]));
  return v;
}
export function fnSource(f) {
  let s = f.toString();
  if (/^(async\s+)?[\w$]+\s*\(/.test(s) && !/^(async\s+)?function\b/.test(s) && !/^(async\s*)?\(/.test(s)) s = s.startsWith('async') ? s.replace(/^async\s+/, 'async function ') : 'function ' + s;
  return s;
}
