#!/usr/bin/env node
// Copies kit runtime modules (and what they import) plus chosen assets into one game.
//   node tests/book-kit/tools/install.mjs <slug> [--modules cast,fx,surface] [--gpu] [--assets <dir>] [--dest js/kit]
// Without --modules every runtime module is copied. Writes <dest>/VERSION.txt.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), repo = path.resolve(kit, '../..');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const slug = args[0]; if (!slug || !fs.existsSync(path.join(repo, 'games', slug))) { console.error('usage: install.mjs <slug> [--modules a,b] [--gpu] [--assets dir]'); process.exit(1); }
const src = path.join(kit, 'runtime'), game = path.join(repo, 'games', slug), destRel = opt('dest', 'js/kit'), dest = path.join(game, destRel), adest = path.join(game, 'assets/kit');
const gpu = args.includes('--gpu');
const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
const isGpu = f => /(^|\/)(webgpu\/|gpu\/)|\.gpu\.js$|^tsl\.js$|three\.(webgpu|nodes|tsl)\.js$/.test(f);
const want = new Set();
function add(rel) {
  if (want.has(rel) || (!gpu && isGpu(rel))) return;
  const f = path.join(src, rel); if (!fs.existsSync(f)) throw new Error('missing ' + rel);
  want.add(rel);
  if (!rel.endsWith(".js")) return;
  for (const m of fs.readFileSync(f, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) add(path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1])));
}
const all = walk(src).map(f => path.relative(src, f));
const mods = opt('modules', '') ? ['core', 'render', ...(gpu ? ['webgpu'] : []), ...opt('modules').split(',')] : null;
for (const f of all) if (!mods || mods.includes(f.split('/')[0])) add(f);
fs.rmSync(dest, { recursive: true, force: true });
const h = crypto.createHash('sha1');
const up = path.relative(path.join(dest, 'core'), adest).split(path.sep).join('/') + '/';
for (const f of [...want].sort()) {
  let b = fs.readFileSync(path.join(src, f));
  if (f === 'core/assets.js') b = Buffer.from(String(b).replace("'../../../assets/kit/'", `'${up}'`));
  if (f === 'core/engine.js' && !gpu) b = Buffer.from(String(b).replace("await import('../webgpu/index.js')", "({ supported: async () => false })"));
  fs.mkdirSync(path.dirname(path.join(dest, f)), { recursive: true }); fs.writeFileSync(path.join(dest, f), b); h.update(f).update(b);
}
fs.copyFileSync(path.join(src, 'vendor/LICENSE-three.txt'), path.join(dest, 'vendor/LICENSE-three.txt'));
const extra = opt('assets');
if (extra) for (const f of walk(path.resolve(extra))) { const t = path.join(adest, path.relative(path.resolve(extra), f)); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.copyFileSync(f, t); }
const version = h.digest('hex').slice(0, 10);
fs.writeFileSync(path.join(dest, 'VERSION.txt'), version + '\n');
console.log(`installed ${want.size} files (${version}) into games/${slug}/${destRel}`);
