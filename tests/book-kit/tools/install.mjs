#!/usr/bin/env node
// Copies kit runtime modules (and the modules they depend on) plus chosen assets into one game.
//   node tests/book-kit/tools/install.mjs <slug|dir> [--modules cast,fx,surface] [--gpu] [--compat]
//        [--assets <dir>]... [--dest js/kit] [--asset-dest assets/kit] [--docs] [--bust] [--dry-run] [--json]
// Without --modules every runtime module is copied. `--modules none` installs only core and render.
// Writes <dest>/VERSION.txt and <dest>/CREDITS.md. Asset URLs carry the revision. --bust adds it to module imports too;
// then import kit files with the same `?v=` or they load twice. Asset folders are never cleared: files are only added or replaced.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), REPO = path.resolve(KIT, '../..');
const walk = d => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : []);
const posix = p => p.split(path.sep).join('/');
const isGpu = f => /(^|\/)(webgpu\/|gpu\/)|\.gpu\.js$|^tsl\.js$|three\.(webgpu|nodes|tsl)\.js$/.test(f);
const isCompat = f => f === 'three.compat.js' || /^render\/compat/.test(f);
const isCredit = f => /(^|\/)(CREDITS|LICEN[CS]E|NOTICE|ATTRIBUTION)[^/]*$/i.test(f);
const isDoc = f => /\.md$/i.test(f) && !isCredit(f);
// Static imports and re-exports at the start of a statement, and literal dynamic imports.
const STATIC = /((?:^|[;\n}])\s*(?:import|export)\s*(?:[\w$*{}\s,]*?\s*from\s*)?)(['"])(\.{1,2}\/[^'"\n]+)\2/g;
const DYNAMIC = /(\bimport\s*\(\s*)(['"])(\.{1,2}\/[^'"\n]+)\2(\s*\))/g;
const LOOSE = /(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g;

// Imports written in comments are examples, not dependencies.
export function importsOf(code) { return [...code.replace(/^\s*\/\/.*$/gm, '').replace(/^\s*\/\*[\s\S]*?\*\//gm, '').matchAll(LOOSE)].map(m => m[1]); }
export function bust(code, rev) {
  const add = s => `${s}${s.includes('?') ? '&' : '?'}v=${rev}`;
  return code.replace(STATIC, (_, a, q, s) => `${a}${q}${add(s)}${q}`).replace(DYNAMIC, (_, a, q, s, b) => `${a}${q}${add(s)}${q}${b}`);
}
const modOf = f => (f.includes('/') ? f.split('/')[0] : 'three');

export function install({ game, src = path.join(KIT, 'runtime'), modules = null, gpu = false, compat = false, assets = [], dest = 'js/kit', assetDest = 'assets/kit', docs = false, cacheBust = false, dryRun = false, force = false }) {
  const out = path.resolve(game, dest), aout = path.resolve(game, assetDest);
  const inside = p => { const r = path.relative(game, p); return r && !r.startsWith('..') && !path.isAbsolute(r); };
  if (!inside(out) || !inside(aout)) throw new Error('--dest and --asset-dest must lie inside the game folder');
  if ((aout + path.sep).startsWith(out + path.sep)) throw new Error('--asset-dest must lie outside --dest');
  if (fs.existsSync(out) && fs.readdirSync(out).length && !fs.existsSync(path.join(out, 'VERSION.txt')) && !force) throw new Error(`${out} exists and was not made by this installer; pass --force to replace it`);

  const all = walk(src).map(f => posix(path.relative(src, f))).sort();
  const known = new Set(all.map(modOf)), want = new Set(), mods = new Set(), why = {};
  const code = f => fs.readFileSync(path.join(src, f), 'utf8');
  const take = f => (gpu || !isGpu(f)) && (compat || !isCompat(f)) && (docs || !isDoc(f));
  function addModule(m, by) {
    if (mods.has(m)) return;
    if (!known.has(m)) throw new Error(`unknown module "${m}"${by ? ` (needed by ${by})` : ''}; available: ${[...known].filter(k => !['three', 'vendor', 'core'].includes(k)).join(', ')}`);
    mods.add(m); if (by) why[m] = by;
    const idx = `${m}/index.js`;
    if (all.includes(idx)) { const r = /export\s+const\s+(?:requires|dependencies)\s*=\s*\[([^\]]*)\]/.exec(code(idx)); if (r) for (const d of r[1].matchAll(/['"]([\w-]+)['"]/g)) addModule(d[1], m); }
    for (const f of all) if (modOf(f) === m && take(f)) add(f);
  }
  function add(f, by) {
    if (want.has(f) || (!gpu && isGpu(f))) return;
    if (!fs.existsSync(path.join(src, f))) throw new Error(`missing ${f}${by ? ` (imported by ${by})` : ''}`);
    const m = modOf(f);
    if (by && m !== 'three' && m !== 'vendor' && m !== modOf(by) && !mods.has(m)) addModule(m, modOf(by));
    if (want.has(f)) return;
    want.add(f);
    if (!/\.m?js$/.test(f)) return;
    for (const i of importsOf(code(f))) add(path.posix.normalize(path.posix.join(path.posix.dirname(f), i.split('?')[0])), f);
  }
  const list = modules ? ['core', 'render', ...(gpu ? ['webgpu'] : []), ...modules] : [...known].filter(m => m !== 'three' && m !== 'vendor' && (gpu || m !== 'webgpu'));
  for (const m of list) { addModule(m); delete why[m]; }
  if (compat) add('three.compat.js');
  if (gpu) for (const f of ['three.gpu.js', 'tsl.js']) if (all.includes(f)) add(f);
  for (const f of all) if (f.startsWith('vendor/') && isCredit(f)) want.add(f);

  const files = new Map(), h = crypto.createHash('sha1');
  const up = posix(path.relative(path.join(out, 'core'), aout)) + '/';
  for (const f of [...want].sort()) {
    let b = fs.readFileSync(path.join(src, f));
    if (f === 'core/assets.js') b = Buffer.from(String(b).replace("'../../../assets/kit/'", `'${up.startsWith('.') ? up : './' + up}'`));
    if (f === 'core/engine.js' && !gpu) b = Buffer.from(String(b).replace("await import('../webgpu/index.js')", '({ supported: async () => false })'));
    files.set(f, b); h.update(f).update(b);
  }
  const extra = [];
  for (const dir of assets) {
    const root = path.resolve(dir); if (!fs.existsSync(root)) throw new Error(`no asset folder ${dir}`);
    for (const f of walk(root).sort()) { const rel = posix(path.relative(root, f)); extra.push([f, rel]); h.update(rel).update(fs.readFileSync(f)); }
  }
  const version = h.digest('hex').slice(0, 10);
  for (const [f, b] of files) {
    if (!f.endsWith('.js') || f.startsWith('vendor/')) continue;
    let s = String(b);
    if (f === 'core/assets.js') s = s.replace("rev: ''", `rev: '${version}'`);
    if (cacheBust) s = bust(s, version);
    files.set(f, Buffer.from(s));
  }

  // credits of every installed module and asset folder in one file
  const credits = ['# Credits', ''];
  const section = (name, text) => credits.push(`## ${name}`, '', text.replace(/^(#+)/gm, '##$1').trim(), '');
  for (const [f, b] of files) if (isCredit(f) && /CREDITS|ATTRIBUTION/i.test(f)) section(modOf(f), String(b));
  for (const [f, rel] of extra) if (isCredit(rel) && /\.(md|txt)$/i.test(rel)) section(`assets/${rel}`, fs.readFileSync(f, 'utf8'));
  files.set('CREDITS.md', Buffer.from(credits.join('\n')));
  files.set('VERSION.txt', Buffer.from(version + '\n'));

  const sizes = {}, count = (k, b, text) => { const s = (sizes[k] ||= { files: 0, bytes: 0, gzip: 0 }); s.files++; s.bytes += b.length; s.gzip += text ? zlib.gzipSync(b).length : b.length; };
  for (const [f, b] of files) count(modOf(f) === 'three' ? 'root' : modOf(f), b, /\.(js|md|txt|json|css|glsl|wgsl)$/.test(f));
  for (const [f, rel] of extra) count('assets/' + (rel.includes('/') ? rel.split('/')[0] : ''), fs.readFileSync(f), false);
  const total = Object.values(sizes).reduce((t, s) => ({ files: t.files + s.files, bytes: t.bytes + s.bytes, gzip: t.gzip + s.gzip }), { files: 0, bytes: 0, gzip: 0 });

  if (!dryRun) {
    fs.rmSync(out, { recursive: true, force: true });
    for (const [f, b] of files) { const t = path.join(out, f); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.writeFileSync(t, b); }
    for (const [f, rel] of extra) { const t = path.join(aout, rel); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.copyFileSync(f, t); }
  }
  return { version, modules: [...mods], pulledIn: why, files: [...files.keys()], assets: extra.length, sizes, total, dest: out, assetDest: aout };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; }, has = k => args.includes('--' + k);
  const slug = args[0], game = slug && (fs.existsSync(path.join(REPO, 'games', slug)) ? path.join(REPO, 'games', slug) : /[/\\]/.test(slug) && fs.existsSync(slug) ? path.resolve(slug) : null);
  if (!game) { console.error('usage: install.mjs <slug> [--modules a,b] [--gpu] [--compat] [--assets dir] [--dest js/kit] [--asset-dest assets/kit] [--docs] [--bust] [--dry-run] [--json]'); process.exit(1); }
  try {
    const m = opt('modules', '');
    const r = install({ game, modules: m ? m.split(',').filter(x => x && x !== 'none') : null, gpu: has('gpu'), compat: has('compat'), docs: has('docs'), cacheBust: has('bust'), dryRun: has('dry-run'), force: has('force'),
      assets: args.flatMap((a, i) => (a === '--assets' ? [args[i + 1]] : [])), dest: opt('dest', 'js/kit'), assetDest: opt('asset-dest', 'assets/kit') });
    if (has('json')) console.log(JSON.stringify(r, null, 1));
    else {
      const kb = b => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB').padStart(9);
      for (const [k, s] of Object.entries(r.sizes)) console.log(`${k.padEnd(20)} ${String(s.files).padStart(5)} files ${kb(s.bytes)} ${kb(s.gzip)} gzip${r.pulledIn[k] ? `  (needed by ${r.pulledIn[k]})` : ''}`);
      console.log(`${'total'.padEnd(20)} ${String(r.total.files).padStart(5)} files ${kb(r.total.bytes)} ${kb(r.total.gzip)} gzip`);
      console.log(`${has('dry-run') ? 'would install' : 'installed'} ${r.files.length} files (${r.version}) into ${path.relative(REPO, r.dest)}${r.assets ? ` and ${r.assets} assets into ${path.relative(REPO, r.assetDest)}` : ''}`);
    }
  } catch (e) { console.error(e.message); process.exit(1); }
}
