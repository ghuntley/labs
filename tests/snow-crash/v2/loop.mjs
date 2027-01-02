#!/usr/bin/env node
// One command for an improvement loop on Snow Crash. Wraps the shared studio tools
// and installs them on first use.
//
//   loop.mjs [shot|tag ...]                  capture and compare without logging
//   loop.mjs --quick                         the eight shots tagged `quick`
//   loop.mjs --motion                        motion strips (--video for clips)
//   loop.mjs [shot|tag ...] --problem "..." --fix "..." --gain large|medium|small
//                                            capture, compare and log a loop in loops.md
//   loop.mjs rate|revert|deployed|mark|status|rank|review ...    as in `studio loop`
//   loop.mjs scene 12.1,40.0 [--skip s] [--line who] [--cam json] [--hud] [--motion]
//                                            scenes outside the list, beside their baseline
//   loop.mjs survey [--every n] [--max n]    every scene at low resolution, worst first
//   loop.mjs check <dir> <capture|survey> ...  a capture that fails on broken frames, for gates
//   loop.mjs studio <args...>                any other studio command
//
// Other flags go to `studio loop`: --worst 6 --area characters --tier --size --gfx --jobs --force.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { HERE, REPO, OUT, args } from './common.mjs';
import { patched } from './lanes.mjs';

const WORK = process.env.SC_WORK || '/tmp/snow-crash';
const OVERHAUL = '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul';
const KIT = process.env.KIT_HOME || '/tmp/kit';
const AUTHOR = 'bc-a61b3cf7-f82d-5a49-8328-ca7b1434919e';
const LIST = path.join(HERE, 'shots.json'), ADAPTER = path.join(HERE, 'adapter.mjs');
const doc = JSON.parse(fs.readFileSync(LIST, 'utf8'));

const read = f => { try { return fs.readFileSync(f, 'utf8').trim(); } catch { return ''; } };
const die = m => { console.error(m); process.exit(1); };
const has = d => fs.existsSync(path.join(d, 'studio.mjs'));

function studioDir() {
  if (process.env.STUDIO) return path.resolve(process.env.STUDIO);
  const own = path.join(REPO, 'tests/book-kit/tools/studio');
  if (has(own)) return own;
  const lib = path.join(process.env.KIT_LIB || path.join(KIT, 'lib'), 'studio'), pub = path.join(OVERHAUL, 'library/studio');
  const install = d => execFileSync('sh', [path.join(d, 'install.sh')], { stdio: ['ignore', 'inherit', 'inherit'] });
  if (fs.existsSync(path.join(pub, 'install.sh')) && (!has(lib) || read(path.join(lib, 'VERSION')) !== read(path.join(pub, 'VERSION')))) install(pub);
  if (has(lib)) return lib;
  // No store on this machine: take the tools from their branch.
  execFileSync('git', ['-C', REPO, 'fetch', '-q', 'origin', 'cursor/book-kit-studio-d453'], { stdio: 'inherit' });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-src-'));
  fs.writeFileSync(path.join(tmp, 's.tar'), execFileSync('git', ['-C', REPO, 'archive', 'FETCH_HEAD', 'tests/book-kit/tools/studio'], { maxBuffer: 1 << 28 }));
  execFileSync('tar', ['-xf', path.join(tmp, 's.tar'), '-C', tmp]);
  install(path.join(tmp, 'tests/book-kit/tools/studio'));
  fs.rmSync(tmp, { recursive: true, force: true });
  return lib;
}

const argv = process.argv.slice(2), cmd = argv[0];
if (cmd === 'help' || cmd === '--help' || cmd === '-h') {
  console.log(read(path.join(HERE, 'loop.mjs')).split('\n').slice(1, 17).map(l => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}

const STUDIO = patched(studioDir());
process.env.SC_LANES = '1';
process.env.STUDIO_FRONTMATTER ||= `---\ncursor:\n  subagentId: "${AUTHOR}"\n---`;
const studio = (...a) => spawnSync(process.execPath, [path.join(STUDIO, 'studio.mjs'), ...a], { cwd: REPO, stdio: 'inherit' }).status ?? 1;
const lib = n => import(pathToFileURL(path.join(STUDIO, 'lib', n + '.mjs')).href);

// Reference frames stay in /tmp. The `ref` numbers in shots.json count within these twelve.
async function refs() {
  const { fetchRefs } = await lib('refs');
  for (const g of doc.loop?.ref || []) await fetchRefs(g, { n: 12 }).catch(e => console.error(`no references from ${g}: ${e.message}`));
}

// Keeps the loop count in status.md current.
async function count() {
  const { defaultDir, counted } = await lib('loops');
  const dir = defaultDir('snow-crash'), status = path.join(dir, 'status.md'), hist = read(path.join(dir, 'loops/history.json'));
  if (!hist || !fs.existsSync(status)) return;
  const t = fs.readFileSync(status, 'utf8'), line = `- Loops: ${counted(JSON.parse(hist)).length}`;
  const next = /^- Loops:.*$/m.test(t) ? t.replace(/^- Loops:.*$/m, line) : t.replace(/\n*$/, `\n${line}\n`);
  if (next !== t) fs.writeFileSync(status, next);
}

const gfx = doc.loop?.gfx || 'webgl';
// The settings studio stored win over shots.json, so the backend named there is passed on.
const withGfx = a => (a.some(x => /^--gfx/.test(x)) ? a : ['--gfx', gfx, ...a]);

if (cmd === 'studio') process.exit(studio(...argv.slice(1)));
if (cmd === 'survey') process.exit(studio('survey', ADAPTER, path.join(WORK, 'survey'), ...withGfx(argv.slice(1))));

if (cmd === 'check') {
  const [out, what, ...rest] = argv.slice(1);
  const code = studio(what, what === 'survey' ? ADAPTER : LIST, out, ...withGfx(rest));
  if (code) process.exit(code);
  const bad = JSON.parse(read(path.join(out, 'metrics.json'))).shots.flatMap(s => (s.flags || []).filter(f => f.level === 'error').map(f => `${s.id}: ${f.flag} (${f.why})`));
  if (bad.length) die(bad.join('\n'));
  process.exit(0);
}

if (cmd === 'scene') {
  const { pos, opt } = args(argv.slice(1));
  const beats = new Map(JSON.parse(read(path.join(OUT, 'screentime.json'))).beats.map(b => [b.id, b]));
  const shots = pos.flatMap(p => p.split(',')).map(id => {
    const b = beats.get(id) || die(`no scene ${id}`);
    return { id: `s${id}`, label: `${id} ${b.title}: ${b.goal}`, tags: [b.mode, b.set], scene: id, hud: !!opt.hud, ...(opt.cam ? { cam: JSON.parse(opt.cam) } : {}),
      opts: { skip: opt.skip !== undefined ? +opt.skip : b.kind === 'stage' ? 0 : 4, ...(opt.line ? { line: opt.line } : {}) } };
  });
  if (!shots.length) die('usage: loop.mjs scene 12.1,40.0');
  const dir = path.join(WORK, 'scene'), list = path.join(dir, 'shots.json'), base = path.join(dir, 'base'), now = path.join(dir, 'now');
  fs.rmSync(now, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(list, JSON.stringify({ game: doc.game, title: doc.title, adapter: ADAPTER, defaults: doc.defaults, shots }));
  const o = ['--tier', opt.tier || 'high', '--size', opt.size || '1280x720'];
  studio('capture', list, base, '--baseline', '--no-metrics', ...o);
  const code = studio('capture', list, now, '--against', base, '--gfx', opt.gfx || gfx, ...(opt.motion || opt.video ? ['--motion'] : []), ...(opt.video ? ['--video'] : []), ...o);
  studio('compare', base, now, path.join(now, '_compare.jpg'), '--layout', 'review', '--labels', 'Baseline,Now');
  process.exit(code);
}

// ---------------------------------------------------------------- loops
if (['init', 'rate', 'revert', 'deployed', 'mark', 'status', 'rank', 'review'].includes(cmd)) {
  const code = studio('loop', cmd, ...argv.slice(1), '--list', LIST);
  await count();
  process.exit(code);
}

// Bare words choose shots by id or tag; everything else passes through.
const BOOL = /^--(motion|video|force|no-ref|no-sheet|allow-same|uncounted|lock|keep-marks|verbose)$/;
const want = [], rest = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--quick') want.push('quick');
  else if (BOOL.test(a) || /^--.*=/.test(a)) rest.push(a);
  else if (a.startsWith('--')) rest.push(a, argv[++i] ?? die(`${a} needs a value`));
  else if (!(i === 0 && a === 'try')) want.push(...a.split(',').filter(Boolean));
}
if (want.length) {
  const hit = (s, k) => s.id === k || (k.endsWith('*') && s.id.startsWith(k.slice(0, -1))) || s.tags?.includes(k) || s.group === k;
  for (const k of want) if (!doc.shots.some(s => hit(s, k))) die(`no shot or tag "${k}" (see loop.mjs help)`);
  rest.push('--only', doc.shots.filter(s => want.some(k => hit(s, k))).map(s => s.id).join(','));
}
const logging = rest.some(a => /^--(problem|fix|change)(=|$)/.test(a));
if (!rest.includes('--no-ref')) await refs();
const code = studio('loop', logging ? 'run' : 'try', '--list', LIST, ...withGfx(rest));
if (logging) await count();
process.exit(code);
