// Browsers may keep scripts, styles and assets for weeks. This writes content hashes
// into index.html (an import map covers every module) and app/stamps.js.
// Run `node tests/shrek-2/stamp.mjs` after changing the game.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../games/shrek-2/', import.meta.url);
const read = f => readFileSync(new URL(f, root));
const list = (d = '') => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? list(d + e.name + '/') : [d + e.name])).sort();
const hash = b => createHash('sha1').update(b).digest('hex').slice(0, 8);
const isMod = f => /\.m?js$/.test(f);

export function stamped() {
  const files = list(), next = {};
  const assets = files.filter(f => !isMod(f) && f !== 'index.html' && f !== 'style.css' && (!/\.(md|txt)$/.test(f) || f.endsWith('CREDITS.md')));
  next['app/stamps.js'] = `// Content hashes, written by tests/shrek-2/stamp.mjs.\nexport const STAMPS = {\n${assets.map(f => `${JSON.stringify(f)}:${JSON.stringify(hash(read(f)))}`).join(',\n')}\n};\n`;
  const v = f => `${f}?v=${hash(next[f] ?? read(f))}`;
  next['style.css'] = String(read('style.css')).replace(/url\((assets\/[^)?]+)(\?v=\w+)?\)/g, (_, f) => `url(${v(f)})`);
  const map = `<script data-cfasync="false" type="importmap">{"imports":{\n${files.filter(isMod).map(f => `"./${f}":"./${v(f)}"`).join(',\n')}\n}}</script>\n`;
  next['index.html'] = String(read('index.html')).replace(/<script data-cfasync="false" type="importmap">[\s\S]*?<\/script>\n/, '')
    .replace('<script data-cfasync="false" type="module" src="../touch-lock.js">', m => map + m)
    .replace(/href="(style\.css|icon\.svg|assets\/[^"?]+)(\?v=\w+)?"/g, (_, f) => `href="${v(f)}"`)
    .replace(/src="app\/main\.js[^"]*"/, `src="${v('app/main.js')}"`);
  return Object.entries(next).map(([f, want]) => [f, String(read(f)), want]);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const [f, now, want] of stamped()) if (now !== want) { writeFileSync(new URL(f, root), want); console.log('stamped', f); }
