#!/usr/bin/env node
// Fetches clothing from the shared library and copies what a game needs.
//   node tools/attire/fetch.mjs --list
//   node tools/attire/fetch.mjs --all                                  unpack everything into /tmp/kit/lib/attire
//   node tools/attire/fetch.mjs casual_jacket monk --game <slug>       into games/<slug>/assets/kit/attire
//   node tools/attire/fetch.mjs modern --out <dir>                     every item of a setting
//   --cast <dir>        also take what the figures of a built cast wear (a folder or cast.bin), in the cuts they need
//   --recipe <file>     also take every id named in a cast recipe file
//   --bodies m,f,t,c    keep only these cuts (default: all)
//   --fabrics a,b       also take the weaves of fabrics a game assigns at runtime; --all-weaves takes every weave
//   --publish           pack /tmp/kit/lib/attire into the library
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { writePack } from '../../runtime/core/pack.js';
import { CATALOG, MINOR_SWAP, MINOR_OUTFIT_SWAP } from '../../runtime/attire/catalog.js';
import { FABRICS, WEAVE_IDS } from '../../runtime/attire/fabrics.js';

const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), repo = path.resolve(kit, '../..');
const LIB = process.env.ATTIRE_LIBRARY || '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul/library/attire';
const LOCAL = process.env.ATTIRE_OUT || path.join(process.env.KIT_LIB || '/tmp/kit/lib', 'attire'), SAMPLE = path.join(kit, 'assets/attire');
const CUTS = ['m', 'f', 't', 'c'];

const args = process.argv.slice(2), VALUED = ['out', 'game', 'cast', 'recipe', 'bodies', 'fabrics', 'from'];
const opts = {}, words = [];
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) { words.push(...args[i].split(',').filter(Boolean)); continue; }
  const k = args[i].slice(2); opts[k] = VALUED.includes(k) ? args[++i] : true;
}
const list = k => (opts[k] || '').split(',').filter(Boolean);
const kb = n => `${Math.round(n / 1024)} KB`;
const meta = f => { const b = zlib.inflateSync(fs.readFileSync(f)); return JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4)).toString()).meta; };
const save = async (f, m) => fs.writeFileSync(f, Buffer.from(await writePack(m)));
const size = f => fs.statSync(f).size;
const filesOf = (dir, f) => { const m = meta(path.join(dir, f)), d = path.posix.dirname(f); return [f, ...Object.values(m.maps || {}).map(x => (m.rel ? path.posix.join(d, x) : x))]; };
const cutsOf = e => Object.fromEntries(CUTS.filter(k => e[k]).map(k => [k, e[k]]));
const copy = (a, b) => { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(a, b); };

if (opts.publish) {
  const src = opts.from || LOCAL, man = meta(path.join(src, 'index.bin'));
  fs.mkdirSync(LIB, { recursive: true });
  const groups = {}, items = {};
  const tar = (name, files) => {
    const tmp = path.join(LIB, `.${name}.tmp`);
    execFileSync('tar', ['cf', tmp, '-C', src, ...files]); fs.renameSync(tmp, path.join(LIB, name));
    return size(path.join(LIB, name));
  };
  for (const [id, e] of Object.entries(man.items)) (groups[CATALOG[id]?.setting || 'any'] ||= []).push(id);
  const archives = {};
  for (const [g, ids] of Object.entries(groups)) {
    const all = [];
    for (const id of ids) {
      const e = man.items[id], c = CATALOG[id] || {}, cuts = {};
      for (const [k, f] of Object.entries(cutsOf(e))) {
        const fs_ = filesOf(src, f), m = meta(path.join(src, f)); all.push(...fs_);
        cuts[k] = { file: f, files: fs_, bytes: fs_.reduce((n, x) => n + size(path.join(src, x)), 0), tris: m.tris, res: m.res, body: m.fit?.body, simNodes: (m.sims || []).reduce((n, s) => n + s.rows * s.cols, 0) };
      }
      items[id] = { kind: c.kind, setting: c.setting, slot: c.slot, minor: !!c.minor, archive: `${g}.tar`, licence: 'original work, see runtime/attire/CREDITS.md', ...e, cuts };
    }
    archives[`${g}.tar`] = tar(`${g}.tar`, [...new Set(all)]);
  }
  const have = fs.readdirSync(path.join(src, 'shared/weave')).map(f => f.replace('.webp', '')), tiles = have.map(f => `shared/weave/${f}.webp`);
  archives['shared.tar'] = tar('shared.tar', ['shared/marks.webp', 'shared/weave.webp', ...tiles].filter(f => fs.existsSync(path.join(src, f))));
  const tmp = path.join(LIB, '.catalog.tmp');
  fs.writeFileSync(tmp, JSON.stringify({ v: 1, about: 'Clothing for the book kit. Fetch with: node tests/book-kit/tools/attire/fetch.mjs <ids> --game <slug>', archives,
    shared: { archive: 'shared.tar', weaves: have, licence: 'CC0 1.0 scans and original procedural weaves, see runtime/attire/CREDITS.md' }, items }, null, 1));
  fs.renameSync(tmp, path.join(LIB, 'catalog.json'));
  copy(path.join(kit, 'runtime/attire/CREDITS.md'), path.join(LIB, 'CREDITS.md'));
  console.log(`published ${Object.keys(items).length} items to ${LIB}`); process.exit(0);
}

// ---- what is available
const catFile = path.join(LIB, 'catalog.json');
const catalog = !opts.from && fs.existsSync(catFile) ? JSON.parse(fs.readFileSync(catFile, 'utf8')) : null;
let SRC = opts.from || LOCAL;
const localMan = d => (fs.existsSync(path.join(d, 'index.bin')) ? meta(path.join(d, 'index.bin')) : null);
if (!catalog && !localMan(SRC)) SRC = SAMPLE;
const avail = catalog ? catalog.items : (localMan(SRC)?.items || {});

if (opts.list) {
  for (const [id, e] of Object.entries(avail)) {
    const c = CATALOG[id] || {};
    console.log(id.padEnd(18), (c.kind || '').padEnd(7), (c.setting || '').padEnd(10), Object.keys(cutsOf(e)).join('').padEnd(5), kb(e.bytes || 0).padStart(8), String(e.tris?.[0] || '').padStart(7), c.minor ? 'minor-ok' : '', (e.items || []).join(' '));
  }
  process.exit(0);
}

// ---- what is wanted
const want = new Set(), fabrics = new Set(list('fabrics')), need = {};
let who = null;   // the cast figure whose recipe is being read
// the cut the runtime would choose for this figure
const cutFor = (e, w) => (w.minor && ((w.age < 11 && e.c && 'c') || (e.t && 't'))) || (e[w.sex] && w.sex) || CUTS.find(k => e[k] && e[k] === e.file) || CUTS.find(k => e[k]);
function take1(id) { want.add(id); (need[id] ||= new Set()).add(who ? cutFor(avail[id], who) : '*'); }
function add(id, quiet) {
  if (!id) return;
  if (who?.minor) id = MINOR_OUTFIT_SWAP[id] || MINOR_SWAP[id] || id;
  if (avail[id]) take1(id);
  else if (CATALOG[id]?.items) CATALOG[id].items.forEach(i => add(i, quiet));
  else if (!quiet && CATALOG[id]?.kind !== 'hair' && CATALOG[id]?.kind !== 'beard') console.warn(`warning: "${id}" is not in the library`);
  if (!who) for (const s of [MINOR_SWAP[id], MINOR_OUTFIT_SWAP[id]]) if (s && avail[s]) take1(s);
}
function fromRecipe(r) {
  if (!r) return;
  if (typeof r === 'string') return add(r);
  if (Array.isArray(r)) r = { items: r };
  if (!who && (r.fit === 'unique' || r.unique)) return;
  add(r.outfit);
  for (const it of r.items || []) {
    const i = typeof it === 'string' ? { id: it } : it;
    if (!(CATALOG[r.outfit]?.items || []).includes(i.id) || !avail[r.outfit]) add(i.id);
    if (i.fabric) fabrics.add(i.fabric);
    Object.values(i.fabrics || {}).forEach(f => fabrics.add(f));
    const h = i.opts?.hood; if (h === true || h === 'up') add('hood_up'); if (h === 'down') add('hood_down');
  }
}
const scan = o => { if (!o || typeof o !== 'object') return; for (const [k, v] of Object.entries(o)) k === 'attire' ? fromRecipe(v) : scan(v); };
if (opts.all || words.includes('all')) Object.keys(avail).forEach(take1);
for (const w of words) {
  if (w === 'all') continue;
  const group = Object.keys(avail).filter(i => CATALOG[i]?.setting === w || CATALOG[i]?.slot === w || CATALOG[i]?.kind === w);
  if (!avail[w] && group.length) group.forEach(take1); else add(w);
}
if (opts.recipe) scan(JSON.parse(fs.readFileSync(opts.recipe, 'utf8')));
if (opts.cast) {
  const f = fs.statSync(opts.cast).isDirectory() ? path.join(opts.cast, 'cast.bin') : opts.cast;
  const dir = path.dirname(f);
  for (const e of Object.values(meta(f).figures || {})) {
    const m = meta(path.join(dir, e.file)); if (!m.attire) continue;
    const look = m.fitted && fs.existsSync(path.join(dir, m.fitted)) ? meta(path.join(dir, m.fitted)) : null;
    if (look && !look.shared) {
      // garments built for this figure alone only need their weaves
      for (const x of look.files || []) for (const p of meta(path.join(dir, x)).palette || []) fabrics.add(p.fabric);
      continue;
    }
    who = { minor: !!m.minor || m.age < 18, age: m.age, sex: m.sex === 'f' || m.sexK < 0.5 ? 'f' : 'm' };
    fromRecipe(m.attire); who = null;
  }
}
if (!want.size && !opts.cast && !opts.recipe) { console.error('usage: fetch.mjs --list | --all | <ids or settings> [--cast dir] [--recipe file] [--game slug | --out dir]'); process.exit(1); }

// ---- unpack
if (catalog) {
  fs.mkdirSync(LOCAL, { recursive: true });
  const need = new Set();
  if (!fs.existsSync(path.join(LOCAL, 'shared/weave', catalog.shared.weaves[0] + '.webp'))) need.add(catalog.shared.archive);
  for (const id of want) if (Object.values(avail[id].cuts).some(c => c.files.some(f => !fs.existsSync(path.join(LOCAL, f))))) need.add(avail[id].archive);
  for (const t of need) execFileSync('tar', ['xf', path.join(LIB, t), '-C', LOCAL]);
  const man = localMan(LOCAL) || { kind: 'attire-index', v: 1, items: {} };
  for (const [id, e] of Object.entries(avail)) {
    if (!Object.values(e.cuts).every(c => fs.existsSync(path.join(LOCAL, c.file)))) continue;
    const { kind, setting, slot, minor, archive, licence, cuts, ...rest } = e; man.items[id] = rest;
  }
  await save(path.join(LOCAL, 'index.bin'), man);
}

// ---- copy a selection
const out = opts.out || (opts.game && path.join(repo, 'games', opts.game, 'assets/kit/attire'));
if (!out) { console.log(`${want.size} items in ${SRC}`); process.exit(0); }
fs.mkdirSync(out, { recursive: true });
const man = localMan(out) || { kind: 'attire-index', v: 1, items: {} };
const keep = list('bodies'); let total = 0;
const take = f => { copy(path.join(SRC, f), path.join(out, f)); total += size(path.join(SRC, f)); };
for (const id of want) {
  const { kind, setting, slot, minor, archive, licence, cuts, ...e } = avail[id];
  let use = Object.entries(cutsOf(e));
  const some = use.filter(([k]) => (keep.length ? keep.includes(k) : need[id].has('*') || need[id].has(k))); use = some.length ? some : use.slice(0, 1);
  const entry = { ...e }; for (const k of CUTS) { delete entry[k]; if (man.items[id]?.[k]) entry[k] = man.items[id][k]; }
  let n = 0;
  for (const [k, f] of use) { entry[k] = f; for (const x of filesOf(SRC, f)) { take(x); n += size(path.join(SRC, x)); } }
  entry.file = use.some(([, f]) => f === e.file) ? e.file : use[0][1];
  man.items[id] = entry; (e.fabrics || []).forEach(f => fabrics.add(f));
  console.log(`  ${id.padEnd(18)} ${use.map(u => u[0]).join('').padEnd(5)} ${kb(n)}`);
}
take('shared/marks.webp');
if (fs.existsSync(path.join(SRC, 'shared/weave'))) {
  const have = new Set(man.tiles ? man.weaves : []);
  for (const f of ['jersey', ...fabrics]) have.add((FABRICS[f] || FABRICS.cotton).weave);
  if (opts['all-weaves']) WEAVE_IDS.forEach(w => have.add(w));
  man.weaves = WEAVE_IDS.filter(w => have.has(w) && fs.existsSync(path.join(SRC, `shared/weave/${w}.webp`))); man.tiles = 'shared/weave/';
  for (const w of man.weaves) take(`shared/weave/${w}.webp`);
} else { take('shared/weave.webp'); delete man.weaves; delete man.tiles; }
await save(path.join(out, 'index.bin'), man);
// an empty groom manifest spares the browser a failed request
if (!fs.existsSync(path.join(out, 'hair.bin'))) await save(path.join(out, 'hair.bin'), { kind: 'attire-index', v: 1, items: {} });
copy(path.join(kit, 'runtime/attire/CREDITS.md'), path.join(out, 'CREDITS.md'));
console.log(`${want.size} items, ${kb(total)} -> ${out}`);
