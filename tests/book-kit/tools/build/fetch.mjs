#!/usr/bin/env node
// Fetches props from the shared library.
//   fetch.mjs --list [theme|role|text]
//   fetch.mjs --theme domestic,tavern                 unpack into /tmp/kit/lib/build/
//   fetch.mjs --ids desk_writing,'books_*','#lamp'    (or --all, --role seat, --era period)
//   fetch.mjs ... --to games/<slug>/assets/kit/build [--tex 512] [--budget-mb 5] [--clean]
//   fetch.mjs --scene /tmp/study --to games/<slug>/assets/kit/build/study [--tex 1024] [--budget-mb 8]
// --scene copies a baked scene (only the files the runtime reads) and shrinks its textures the same way.
// --to copies the selection, writes catalog.bin and CREDITS.md, and shrinks textures to fit the budget.
// Props already in the target folder are kept unless --clean is given.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync, spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { readPack, writePack } from '../../runtime/core/pack.js';
import { matches } from '../../runtime/build/catalog.js';

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HOME = process.env.KIT_HOME || '/tmp/kit';
const LIB = process.env.BUILD_LIB || path.join(HOME, 'lib/build');
const STORE = process.env.BUILD_STORE || '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul/library/build';
const TEX = ['map', 'normalMap', 'ormMap', 'emissiveMap'];

const args = process.argv.slice(2), opt = {}, free = [];
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) { free.push(args[i]); continue; }
  const k = args[i].slice(2); opt[k] = ['all', 'list', 'clean', 'force'].includes(k) ? true : args[++i];
}
const list = k => (opt[k] || '').split(',').filter(Boolean);
const die = m => { console.error(m); process.exit(1); };
function shrink(job) {
  const py = [path.join(HOME, 'venv/bin/python'), 'python3'].find(p => spawnSync(p, ['-c', 'import PIL']).status === 0);
  if (!py) die('shrinking textures needs Python with Pillow (run tools/setup.sh)');
  const r = spawnSync(py, [path.join(KIT, 'tools/build/shrink.py')], { input: JSON.stringify(job), stdio: ['pipe', 'inherit', 'inherit'] });
  if (r.status) die('shrinking failed');
}
const head = async f => (await readPack(fs.readFileSync(f))).meta;

if (opt.scene) {
  if (!opt.to) die('--scene needs --to <folder>');
  const src = path.resolve(opt.scene), dest = path.resolve(opt.to), S = await head(path.join(src, 'scene.bin'));
  const keep = ['scene.bin'], tex = new Set(Object.keys(S.baked?.textures || {}));
  for (const k of ['map', 'dir']) if (S.baked?.lightmap?.[k]) keep.push(S.baked.lightmap[k]);
  for (const s of Object.values(S.surfaces || {})) for (const k of TEX) if (s[k]) tex.add(s[k]);
  const scan = (groups, dir) => { for (const g of groups || []) for (const k of TEX) if (typeof g.params?.[k] === 'string') tex.add(path.posix.join(dir, g.params[k])); };
  for (const m of S.meshes || []) {
    if (m.geo) scan(m.geo.groups, '');
    else if (m.file) { keep.push(m.file); scan((await head(path.join(src, m.file))).groups, path.posix.dirname(m.file) + '/'); }
  }
  for (const f of new Set((S.instances || []).map(i => i.file).filter(Boolean))) { keep.push(f); scan((await head(path.join(src, f))).groups, path.posix.dirname(f) + '/'); }
  for (const f of [...keep, ...tex]) { fs.mkdirSync(path.dirname(path.join(dest, f)), { recursive: true }); if (src !== dest) fs.copyFileSync(path.join(src, f), path.join(dest, f)); }
  const size = f => fs.statSync(path.join(dest, f)).size, fixed = keep.reduce((s, f) => s + size(f), 0);
  if ((opt.tex || opt['budget-mb']) && tex.size) shrink({ dest, src, files: [...tex], max: +(opt.tex || 4096), budget: opt['budget-mb'] ? +opt['budget-mb'] * 1e6 - fixed : 0 });
  console.log(`${S.id}: ${((fixed + [...tex].reduce((s, f) => s + size(f), 0)) / 1e6).toFixed(2)} MB in ${dest}`); process.exit(0);
}

if (!fs.existsSync(path.join(STORE, 'catalog.json'))) die(`no prop library at ${STORE} (set BUILD_STORE)`);
const cat = JSON.parse(fs.readFileSync(path.join(STORE, 'catalog.json'), 'utf8')).items;
const all = Object.values(cat).sort((a, b) => (a.id < b.id ? -1 : 1));

const ids = [...list('ids'), ...(opt.list ? [] : free.flatMap(f => f.split(',')))];
const filtered = all.filter(e => (!opt.theme || matches(e, { theme: list('theme') })) && (!opt.role || matches(e, { role: list('role') })) && (!opt.era || matches(e, { era: list('era') })) && (!opt.tag || matches(e, { tag: list('tag') })));
const any = opt.all || ids.length || opt.theme || opt.role || opt.era || opt.tag;
if (opt.list || !any) {
  const q = free.join(' ').toLowerCase();
  const shown = filtered.filter(e => !q || [e.id, e.name, e.role, ...(e.themes || []), ...(e.tags || []), ...(e.era || [])].some(s => String(s).toLowerCase().includes(q)));
  for (const e of shown) console.log(`${e.id.padEnd(24)} ${e.theme.padEnd(10)} ${e.role.padEnd(13)} ${e.size.map(v => v.toFixed(2)).join('x').padEnd(16)} ${String(e.tris[0]).padStart(6)} tris ${String(Math.round(e.bytes / 1e3)).padStart(5)}K  ${e.name}`);
  console.log(`${shown.length} props`); process.exit(0);
}
let want = ids.length ? [] : filtered;
for (const q of ids) {
  const hit = filtered.filter(e => matches(e, q));
  if (!hit.length) console.error(`nothing matches ${q}`);
  for (const e of hit) if (!want.includes(e)) want.push(e);
}
if (!want.length) die('no props selected');

fs.mkdirSync(path.join(LIB, 'props'), { recursive: true });
const strip = ({ archive, ...e }) => e;
for (const a of new Set(want.filter(e => opt.force || !fs.existsSync(path.join(LIB, e.file))).map(e => e.archive))) execFileSync('tar', ['-xf', path.join(STORE, a), '-C', LIB]);

async function filesOf(root, id) {
  const m = await head(path.join(root, 'props', `${id}.bin`)), out = new Set();
  for (const g of m.groups || []) for (const k of TEX) if (g.params?.[k]) out.add(`props/${g.params[k]}`);
  return [...out];
}
async function writeCatalog(root) {
  const items = {};
  for (const f of fs.readdirSync(path.join(root, 'props')).filter(f => f.endsWith('.bin')).sort()) {
    const id = f.slice(0, -4); items[id] = { ...(cat[id] ? strip(cat[id]) : (await head(path.join(root, 'props', f))).prop), id, file: `props/${f}` };
  }
  fs.writeFileSync(path.join(root, 'catalog.bin'), Buffer.from(await writePack({ kind: 'props', v: 1, items })));
  return items;
}
await writeCatalog(LIB);
if (!opt.to) { console.log(`${want.length} props ready in ${LIB}`); process.exit(0); }

// ---- ship into a game
const dest = path.resolve(opt.to);
if (opt.clean) fs.rmSync(path.join(dest, 'props'), { recursive: true, force: true });
fs.mkdirSync(path.join(dest, 'props'), { recursive: true });
const tex = []; let fixed = 0;
for (const e of want) {
  fs.copyFileSync(path.join(LIB, e.file), path.join(dest, e.file)); fixed += fs.statSync(path.join(dest, e.file)).size;
  for (const f of await filesOf(LIB, e.id)) { fs.copyFileSync(path.join(LIB, f), path.join(dest, f)); tex.push(f); }
}
const size = f => fs.statSync(path.join(dest, f)).size, total = () => fixed + tex.reduce((s, f) => s + size(f), 0);
if ((opt.tex || opt['budget-mb']) && tex.length) {
  shrink({ dest, src: LIB, files: tex, max: +(opt.tex || 4096), budget: opt['budget-mb'] ? +opt['budget-mb'] * 1e6 - fixed : 0 });
}
const items = await writeCatalog(dest);
const rows = Object.values(items).map(e => `| ${e.id} | ${e.url ? `[${e.source}](${e.url})` : e.source} | ${e.author} | ${e.licence} |`);
fs.writeFileSync(path.join(dest, 'CREDITS.md'), ['# Credits: props', '', 'Props were simplified, re-textured and repacked by tests/book-kit/py/build. Authored props use CC0 scans and OFL fonts listed in the kit\'s runtime/build/CREDITS.md.', '', '| Prop | Source | Author | Licence |', '| --- | --- | --- | --- |', ...rows, ''].join('\n'));
console.log(`${want.length} props, ${(total() / 1e6).toFixed(2)} MB in ${dest} (${Object.keys(items).length} installed)`);
