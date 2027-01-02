// Browsers may keep scripts, styles and assets for weeks. This writes content hashes into
// index.html (an import map covers every module) and app/stamps.js, and gathers the credits.
// Run `node tests/shrek/stamp.mjs` after changing the game.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../games/shrek/', import.meta.url);
const read = f => (existsSync(new URL(f, root)) ? readFileSync(new URL(f, root)) : Buffer.from(''));
const list = d => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? list(d + e.name + '/') : [d + e.name])).sort();
const hash = b => createHash('sha1').update(b).digest('hex').slice(0, 8);

export function stamped() {
  const all = list('./').map(f => f.slice(2)), next = {};
  const credits = all.filter(f => /^assets\/[^/]+\/CREDITS\.md$/.test(f)).map(f => String(read(f)).trim()).join('\n\n') + '\n';
  next['assets/credits.txt'] = credits;
  const get = f => next[f] ?? read(f);
  const assets = [...new Set([...all.filter(f => f.startsWith('assets/') && !f.endsWith('.md')), 'assets/credits.txt'])].sort();
  const thumbs = Object.fromEntries(assets.filter(f => /^assets\/app\/thumbs\/.+\.webp$/.test(f)).map(f => [f.split('/').pop().slice(0, -5), f]));
  next['app/thumbs.js'] = `export const THUMBS = ${JSON.stringify(thumbs, null, 0)};\n`;
  next['app/stamps.js'] = `export const STAMPS = {\n${assets.map(f => `  '${f}': '${hash(get(f))}',`).join('\n')}\n};\n`;
  const v = f => `${f}?v=${hash(get(f))}`;
  next['style.css'] = String(read('style.css')).replace(/url\((assets\/[^)?]+)[^)]*\)/g, (_, f) => `url(${v(f)})`);
  const mods = all.filter(f => /\.m?js$/.test(f) && !f.startsWith('assets/'));
  const map = `<script data-cfasync="false" type="importmap">{"imports":{\n${mods.map(f => `"./${f}":"./${v(f)}"`).join(',\n')}\n}}</script>\n`;
  next['index.html'] = String(read('index.html')).replace(/<script data-cfasync="false" type="importmap">[\s\S]*?<\/script>\n/, '')
    .replace('<script data-cfasync="false" type="module" src="../touch-lock.js">', m => map + m)
    .replace(/href="style\.css[^"]*"/, `href="${v('style.css')}"`)
    .replace(/src="app\/main\.js[^"]*"/, `src="${v('app/main.js')}"`);
  return Object.entries(next).map(([f, want]) => [f, String(read(f)), want]);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(new URL('assets/', root), { recursive: true });
  for (const [f, now, want] of stamped()) if (now !== want) { writeFileSync(new URL(f, root), want); console.log('stamped', f); }
}
