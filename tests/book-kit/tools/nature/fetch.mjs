#!/usr/bin/env node
// Fetches nature assets from the shared library and copies what a game needs.
//   node tools/nature/fetch.mjs --list [kind]
//   node tools/nature/fetch.mjs --all                              unpack everything into /tmp/kit/lib/nature
//   node tools/nature/fetch.mjs temperate meadow_valley --game <slug>   into games/<slug>/assets/kit/nature
//   node tools/nature/fetch.mjs oak,boulder --into <assets dir>    into <assets dir>/nature
// Names are item ids, biome ids (their ground, plants and rocks), themes or kinds. Dependencies come along.
// Selections add to what the destination already holds.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { BIOMES } from '../../runtime/nature/biomes.js';
import { resolveId } from '../../runtime/nature/models.js';
import { writePack } from './pack.mjs';

const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), repo = path.resolve(kit, '../..');
const LIB = process.env.NATURE_LIBRARY || '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul/library/nature';
const LOCAL = path.join(process.env.KIT_LIB || '/tmp/kit/lib', 'nature');
const kb = n => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

export const readMeta = file => { const b = zlib.inflateSync(fs.readFileSync(file)); return JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4)).toString()).meta; };

// Every item a selection needs, dependencies included.
export function select(items, names) {
  const A = { has: id => !!items[id] }, out = new Set(), unknown = [];
  const add = id => { if (!items[id] || out.has(id)) return; out.add(id); for (const d of items[id].deps || []) add(d); };
  for (const n of names) {
    const B = BIOMES[n];
    if (n === 'all') Object.keys(items).forEach(add);
    else if (B) {
      for (const l of Object.values(B.layers)) add(typeof l === 'string' ? l : l.id);
      const [rock, ground] = B.aerial || ['rock_aerial', 'ground_aerial'];
      add(A.has(rock) ? rock : 'rock_aerial'); add(A.has(ground) ? ground : 'ground_aerial'); add('crowns_aerial');
      for (const l of [...(B.trees || []), ...(B.small || [])]) for (const id of Object.keys(l.ids)) add(resolveId(A, id, n));
    } else if (items[n]) add(n);
    else {
      const hit = Object.keys(items).filter(id => items[id].theme === n || items[id].kind === n);
      if (hit.length) hit.forEach(add); else if (resolveId(A, n) !== n) add(resolveId(A, n)); else unknown.push(n);
    }
  }
  return { ids: [...out], unknown };
}

function loadCatalog() {
  const c = path.join(LIB, 'catalog.json');
  if (fs.existsSync(c)) return JSON.parse(fs.readFileSync(c, 'utf8')).items;
  // no shared library: use a locally built one
  const items = {};
  for (const sub of ['mesh', 'tex', 'terrain']) {
    const d = path.join(LOCAL, sub); if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d)) if (f.endsWith('.json')) { const m = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')); items[m.id] = m; }
  }
  if (!Object.keys(items).length && fs.existsSync(path.join(LOCAL, 'manifest.bin'))) return readMeta(path.join(LOCAL, 'manifest.bin')).items;
  return items;
}

function writeManifest(dir, items, ids) {
  const f = path.join(dir, 'manifest.bin'), have = fs.existsSync(f) ? readMeta(f).items || {} : {};
  for (const id of ids) { const { credits, archive, ...slim } = items[id]; have[id] = slim; }
  fs.writeFileSync(f, writePack({ kind: 'nature-manifest', v: 1, items: have }));
  return have;
}

function writeCredits(dir, items, ids) {
  const seen = new Map();
  for (const id of ids) for (const c of items[id]?.credits || []) if (c.url) seen.set(c.url, c);
  const rows = [...seen.values()].sort((a, b) => (a.source + a.id).localeCompare(b.source + b.id)).map(c => `| ${c.id} | ${c.source} | ${c.author} | ${c.licence} | ${c.url} |`);
  fs.writeFileSync(path.join(dir, 'CREDITS.md'), `# nature asset credits\n\n| Asset | Source | Author | Licence | URL |\n| --- | --- | --- | --- | --- |\n${rows.join('\n')}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opts = {}, names = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--into' || a === '--game') opts[a.slice(2)] = args[++i];
    else if (a === '--list' || a === '--all') opts[a.slice(2)] = true;
    else if (a.startsWith('--')) { console.error(`unknown option ${a}`); process.exit(1); }
    else names.push(...a.split(',').filter(Boolean));
  }
  const items = loadCatalog();
  if (!Object.keys(items).length) { console.error(`no nature library at ${LIB}. Set NATURE_LIBRARY or build one with: python -m nature.library build all`); process.exit(1); }
  if (opts.list) {
    for (const m of Object.values(items)) {
      if (names.length && !names.some(n => n === m.kind || n === m.theme || n === m.biome || m.tags?.includes(n))) continue;
      const size = m.heightM ? `${m.heightM} m, ${m.variants} variants, ${m.tris.join('/')} tris` : m.sizeM ? `${[].concat(m.sizeM)[0]} m` : '';
      console.log(m.id.padEnd(20), m.kind.padEnd(8), (m.theme || m.biome || '').padEnd(10), kb(m.bytes || 0).padStart(8), ' ', size);
    }
    console.log(`\nbiomes: ${Object.keys(BIOMES).join(' ')}`);
    process.exit(0);
  }
  if (opts.all) names.push('all');
  if (!names.length) { console.error('usage: fetch.mjs --list [kind] | --all | <ids or biomes...> [--game slug | --into dir]'); process.exit(1); }
  const { ids, unknown } = select(items, names);
  if (unknown.length) { console.error(`unknown: ${unknown.join(', ')} (see --list)`); process.exit(1); }

  // unpack what is missing or stale
  fs.mkdirSync(LOCAL, { recursive: true });
  const need = new Map();
  for (const id of ids) {
    const m = items[id]; if (!m.archive) continue;
    const tar = path.join(LIB, m.archive), t = fs.statSync(tar).mtimeMs;
    for (const f of m.files) { const p = path.join(LOCAL, f); if (!fs.existsSync(p) || fs.statSync(p).mtimeMs < t - 1000) (need.get(tar) || need.set(tar, new Set()).get(tar)).add(f); }
  }
  for (const [tar, files] of need) execFileSync('tar', ['xmf', tar, '-C', LOCAL, ...files]);
  writeManifest(LOCAL, items, ids);

  const base = opts.into || (opts.game && path.join(repo, 'games', opts.game, 'assets/kit'));
  if (opts.game && !fs.existsSync(path.join(repo, 'games', opts.game))) { console.error(`no game ${opts.game}`); process.exit(1); }
  const out = base ? path.join(path.resolve(base), 'nature') : null;
  let total = 0;
  for (const id of ids) {
    let n = 0;
    for (const f of items[id].files) {
      const src = path.join(LOCAL, f); if (!fs.existsSync(src)) { console.error(`missing ${src}`); process.exit(1); }
      n += fs.statSync(src).size;
      if (out) { fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); fs.copyFileSync(src, path.join(out, f)); }
    }
    total += n; console.log(`  ${id.padEnd(20)} ${items[id].kind.padEnd(8)} ${kb(n).padStart(8)}`);
  }
  if (out) { const have = writeManifest(out, items, ids); writeCredits(out, items, Object.keys(have)); }
  console.log(`${ids.length} items, ${kb(total)} -> ${out || LOCAL}`);
}
