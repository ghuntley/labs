// Browsers may keep scripts and styles for weeks. This stamps content hashes
// into index.html (an import map for modules) and into the asset loader.
// Run `node tests/inception/stamp.mjs` after changing the game.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../games/inception/', import.meta.url);
const list = d => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? list(d + e.name + '/') : [d + e.name])).sort();
const hash = files => { const h = createHash('sha1'); for (const f of files) h.update(f).update(readFileSync(new URL(f, root))); return h.digest('hex').slice(0, 8); };

export function stamped() {
  const loader = 'js/gfx/assets.js', src = readFileSync(new URL(loader, root), 'utf8');
  const assets = hash(list('assets/').filter(f => /\.(bin|webp)$/.test(f)));
  const next = src.replace(/const REV = '[^']*'/, `const REV = '${assets}'`);
  const mods = list('js/').filter(f => f.endsWith('.js'));
  const v = f => `./${f}?v=${f === loader ? createHash('sha1').update(next).digest('hex').slice(0, 8) : hash([f])}`;
  const map = `<script data-cfasync="false" type="importmap">{"imports":{\n${mods.map(f => `"./${f}":"${v(f)}"`).join(',\n')}\n}}</script>\n`;
  const html = readFileSync(new URL('index.html', root), 'utf8');
  const page = html.replace(/<script data-cfasync="false" type="importmap">[\s\S]*?<\/script>\n/, '')
    .replace('<script data-cfasync="false" type="module" src="../touch-lock.js">', m => map + m)
    .replace(/href="style\.css[^"]*"/, `href="style.css?v=${hash(['style.css'])}"`)
    .replace(/src="js\/main\.js[^"]*"/, `src="${v('js/main.js').slice(2)}"`);
  return [[loader, src, next], ['index.html', html, page]];
}
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const [f, a, b] of stamped()) if (a !== b) { writeFileSync(new URL(f, root), b); console.log('stamped', f); }
