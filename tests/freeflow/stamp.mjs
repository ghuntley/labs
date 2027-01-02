// Browsers may keep scripts and styles for weeks, while the WebAssembly core
// and content are always fetched fresh. This writes content hashes into
// index.html, with an import map that covers every module.
// Run `node tests/freeflow/stamp.mjs` after changing the game.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../games/freeflow/', import.meta.url);
const read = f => readFileSync(new URL(f, root));
const v = f => `${f}?v=${createHash('sha1').update(read(f)).digest('hex').slice(0, 8)}`;

export function stamped() {
  const mods = ['engine/js/', 'js/'].flatMap(d => readdirSync(new URL(d, root)).filter(f => f.endsWith('.js')).sort().map(f => d + f));
  const map = `<script data-cfasync="false" type="importmap">{"imports":{\n${mods.map(f => `"./${f}":"./${v(f)}"`).join(',\n')}\n}}</script>\n  `;
  const now = String(read('index.html'));
  const want = now.replace(/<script data-cfasync="false" type="importmap">[\s\S]*?<\/script>\n  /, '')
    .replace('<script data-cfasync="false" type="module" src="../touch-lock.js">', m => map + m)
    .replace(/href="style\.css[^"]*"/, `href="${v('style.css')}"`)
    .replace(/src="js\/main\.js[^"]*"/, `src="${v('js/main.js')}"`);
  return [['index.html', now, want]];
}
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const [f, now, want] of stamped()) if (now !== want) { writeFileSync(new URL(f, root), want); console.log('stamped', f); }
