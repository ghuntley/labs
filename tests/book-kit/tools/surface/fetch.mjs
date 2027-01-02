#!/usr/bin/env node
// Fetches surfaces from the shared library.
//   fetch.mjs --list [text]                       list ids
//   fetch.mjs <ids|globs|#tags ...> [--all] [--2k] unpack into /tmp/kit/lib/surface/
//   fetch.mjs <ids ...> --to <dir> [--res 1024] [--hero a,b] [--budget-mb 10]
//                                                 copy a selection into a game (games/<slug>/assets/kit/surface)
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HOME = process.env.KIT_HOME || '/tmp/kit';
const LIB = process.env.SURFACE_LIB || path.join(HOME, 'lib/surface');
const STORE = process.env.SURFACE_STORE || '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul/library/surface';
const args = process.argv.slice(2), VAL = ['to', 'res', 'hero', 'budget-mb'], opt = {}, pats = [];
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) { pats.push(...args[i].split(',').filter(Boolean)); continue; }
  const k = args[i].slice(2); opt[k] = VAL.includes(k) ? args[++i] : true;
}
const own = JSON.parse(fs.readFileSync(path.join(KIT, 'py/surface/catalog.json'), 'utf8')), cat = own.items;
// the shared library may hold surfaces published after this checkout
const pubFile = path.join(STORE, 'catalog.json');
if (fs.existsSync(pubFile)) {
  const pub = JSON.parse(fs.readFileSync(pubFile, 'utf8'));
  for (const [k, s] of Object.entries(pub.items)) if (!cat[k] || (s.ready && (!cat[k].ready || (pub.rev || 0) > (own.rev || 0)))) cat[k] = s;
}
const glob = p => new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
const match = (id, p) => p.startsWith('#') ? cat[id].tags.includes(p.slice(1)) : glob(p).test(id);

if (opt.list || (!pats.length && !opt.all)) {
  const q = pats.join(' ');
  for (const [id, s] of Object.entries(cat)) {
    if (q && !id.includes(q) && !s.tags.some(t => t.includes(q.replace('#', '')))) continue;
    console.log(`${s.ready ? '*' : ' '} ${id.padEnd(22)} ${String(s.sizeM).padStart(4)} m  ${s.ready ? String(Math.round(s.bytes / 1e3)).padStart(5) + 'K' : '     -'}  ${s.tags.join(' ')}`);
  }
  process.exit(0);
}

const hero = (opt.hero || '').split(',').filter(Boolean);
const want = new Set(opt.all ? Object.keys(cat).filter(i => cat[i].ready) : []);
for (const p of [...pats, ...hero]) {
  const hit = Object.keys(cat).filter(i => match(i, p));
  if (!hit.length && /[*#?]/.test(p)) console.error(`nothing matches ${p}`);
  if (!hit.length && !/[*#?]/.test(p)) { if (opt.to) want.add(p); else console.error(`unknown id ${p}`); }
  for (const i of hit) if (cat[i].ready || (opt.to && i === p)) want.add(i); else if (i === p) console.error(`${i} is not built yet`);
}

function unpack(a) {
  const f = path.join(STORE, a);
  if (!fs.existsSync(f)) { console.error(`missing ${f}`); process.exitCode = 1; return; }
  fs.mkdirSync(LIB, { recursive: true });
  execFileSync('tar', ['-xf', f, '-C', LIB]);
}
const need = new Set();
if (!fs.existsSync(path.join(LIB, 'shared'))) need.add('shared.tar');
for (const i of want) {
  if (!cat[i]?.ready) continue;
  // textures unpacked before the surface was rebuilt would not match its catalogue entry
  const was = path.join(LIB, i, 'info.json');
  if (fs.existsSync(was) && fs.existsSync(path.join(STORE, cat[i].archive))) {
    const o = JSON.parse(fs.readFileSync(was, 'utf8'));
    if (o.bytes !== cat[i].bytes || o.bytes2k !== cat[i].bytes2k) fs.rmSync(path.join(LIB, i), { recursive: true });
  }
  if (!fs.existsSync(path.join(LIB, i, `${i}_a.webp`))) need.add(cat[i].archive);
  if ((opt['2k'] || hero.includes(i)) && !fs.existsSync(path.join(LIB, i, `${i}_a_2k.webp`))) need.add(cat[i].archive2k);
}
need.forEach(unpack);

export function writePack(file, meta) {
  let h = JSON.stringify({ meta, arrays: {} }); h += ' '.repeat((4 - Buffer.byteLength(h) % 4) % 4);
  const head = Buffer.alloc(8); head.write('BKT1'); head.writeUInt32LE(Buffer.byteLength(h), 4);
  const z = zlib.deflateSync(Buffer.concat([head, Buffer.from(h)]), { level: 9 });
  fs.writeFileSync(file, z); return z.length;
}
const entry = (s, res, isHero) => {
  const { credit, uses, archive, archive2k, bytes2k, id, ready, ...e } = s;
  return { ...e, res, ...(isHero ? { hero: 2048 } : {}) };
};
const shared = () => fs.existsSync(path.join(LIB, 'shared')) ? fs.readdirSync(path.join(LIB, 'shared')).map(f => f.replace('.webp', '')).sort() : [];
const have = i => cat[i]?.ready && fs.existsSync(path.join(LIB, i, `${i}_a.webp`));

if (fs.existsSync(LIB)) {
  const items = {};
  for (const i of Object.keys(cat)) if (have(i)) items[i] = entry(cat[i], 1024, fs.existsSync(path.join(LIB, i, `${i}_a_2k.webp`)));
  writePack(path.join(LIB, 'manifest.bin'), { kind: 'surfaces', v: 1, items, shared: shared() });
}

if (!opt.to) { console.log(`${want.size} surfaces in ${LIB}`); process.exit(); }

const dest = path.resolve(opt.to), res = +(opt.res || 1024);
if (res < 1024 || opt['budget-mb'] || [...want].some(i => !cat[i]?.ready)) {
  const py = fs.existsSync(`${HOME}/venv/bin/python`) ? `${HOME}/venv/bin/python` : 'python3';
  const code = 'import sys,json,surface; a=json.loads(sys.argv[1]); print(surface.ship(a["ids"],a["dest"],res=a["res"],hero=a["hero"],budget_mb=a["mb"]))';
  const out = execFileSync(py, ['-c', code, JSON.stringify({ ids: [...want], dest, res, hero, mb: opt['budget-mb'] ? +opt['budget-mb'] : null })], { env: { ...process.env, PYTHONPATH: path.join(KIT, 'py') } });
  console.log(`${want.size} surfaces, ${(out / 1e6).toFixed(2)} MB in ${dest}`);
  process.exit(0);
}
let total = 0; const items = {}, credits = ['# Surface credits', ''];
const copy = (a, b) => { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(a, b); total += fs.statSync(b).size; };
for (const i of want) {
  if (!have(i)) continue;
  const big = hero.includes(i);
  for (const m of cat[i].maps) copy(path.join(LIB, i, `${i}_${m}${big ? '_2k' : ''}.webp`), path.join(dest, i, `${i}_${m}.webp`));
  items[i] = entry(cat[i], big ? 2048 : 1024);
  for (const c of [cat[i].credit, ...(cat[i].uses || [])]) credits.push(`- ${i}: ${c.source}, ${c.author}, ${c.licence} ${c.url}`.trim());
}
for (const s of shared()) copy(path.join(LIB, 'shared', s + '.webp'), path.join(dest, 'shared', s + '.webp'));
total += writePack(path.join(dest, 'manifest.bin'), { kind: 'surfaces', v: 1, items, shared: shared(), alias: {} });
fs.writeFileSync(path.join(dest, 'CREDITS.md'), credits.join('\n') + '\n');
console.log(`${Object.keys(items).length} surfaces, ${(total / 1e6).toFixed(2)} MB in ${dest}`);
