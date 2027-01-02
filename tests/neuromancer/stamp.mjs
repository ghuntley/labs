// Browsers may keep scripts, styles and assets for weeks. This writes content
// hashes into index.html (an import map covers every module) and the loaders.
// Run `node tests/neuromancer/stamp.mjs` after changing the game.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../games/neuromancer/', import.meta.url);
const read = f => readFileSync(new URL(f, root));
const list = d => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? list(d + e.name + '/') : [d + e.name])).sort();
const hash = (...parts) => { const h = createHash('sha1'); for (const p of parts) h.update(p); return h.digest('hex').slice(0, 8); };

export function stamped() {
  const rev = ext => hash(...list('assets/').filter(f => ext.test(f)).flatMap(f => [f, read(f)]));
  const next = {};
  for (const [f, ext] of [['js/gfx/assets.js', /^assets\/(?!voice\/).*\.(bin|webp|png)$/], ['js/voice.js', /^assets\/voice\//]]) next[f] = String(read(f)).replace(/const REV = '[^']*'/, `const REV = '${rev(ext)}'`);
  const v = f => `${f}?v=${hash(next[f] ?? read(f))}`;
  const mods = [...list('core/'), ...list('js/')].filter(f => f.endsWith('.js'));
  const map = `<script data-cfasync="false" type="importmap">{"imports":{\n${mods.map(f => `"./${f}":"./${v(f)}"`).join(',\n')}\n}}</script>\n`;
  next['index.html'] = String(read('index.html')).replace(/<script data-cfasync="false" type="importmap">[\s\S]*?<\/script>\n/, '')
    .replace('<script data-cfasync="false" type="module" src="../touch-lock.js">', m => map + m)
    .replace(/href="\.?\/?js\/vendor\/three\.module\.min\.js[^"]*"/, `href="./${v('js/vendor/three.module.min.js')}"`)
    .replace(/href="style\.css[^"]*"/, `href="${v('style.css')}"`)
    .replace(/src="js\/main\.js[^"]*"/, `src="${v('js/main.js')}"`);
  return Object.entries(next).map(([f, want]) => [f, String(read(f)), want]);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const [f, now, want] of stamped()) if (now !== want) { writeFileSync(new URL(f, root), want); console.log('stamped', f); }
