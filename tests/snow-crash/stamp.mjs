// Browsers may keep scripts, styles and assets for weeks. This writes content
// hashes into index.html (an import map covers every module) and the loaders.
// Run `node tests/snow-crash/stamp.mjs` after changing the game.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../games/snow-crash/', import.meta.url);
const read = f => readFileSync(new URL(f, root));
const list = d => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? list(d + e.name + '/') : [d + e.name])).sort();
const hash = (...parts) => { const h = createHash('sha1'); for (const p of parts) h.update(p); return h.digest('hex').slice(0, 8); };

export function stamped() {
  const rev = hash(...list('assets/').filter(f => /\.(bin|webp)$/.test(f)).flatMap(f => [f, read(f)]));
  const next = { 'js/gfx/assets.js': String(read('js/gfx/assets.js')).replace(/const REV = '[^']*'/, `const REV = '${rev}'`) };
  const v = f => `${f}?v=${hash(next[f] ?? read(f))}`;
  // import maps don't reach workers
  next['js/musicworker.js'] = String(read('js/musicworker.js')).replace(/'\.\/synth\.js[^']*'/, `'./${v('js/synth.js').slice(3)}'`);
  next['js/audio.js'] = String(read('js/audio.js')).replace(/const WORKER = '[^']*'/, `const WORKER = './${v('js/musicworker.js').slice(3)}'`);
  next['style.css'] = String(read('style.css')).replace(/url\((assets\/fonts\/[a-z]+\.woff2)[^)]*\)/g, (_, f) => `url(${v(f)})`);
  const mods = [...list('core/'), ...list('js/'), ...list('story/')].filter(f => f.endsWith('.js'));
  const map = `<script data-cfasync="false" type="importmap">{"imports":{\n${mods.map(f => `"./${f}":"./${v(f)}"`).join(',\n')}\n}}</script>\n`;
  next['index.html'] = String(read('index.html')).replace(/<script data-cfasync="false" type="importmap">[\s\S]*?<\/script>\n/, '')
    .replace('<script data-cfasync="false" type="module" src="../touch-lock.js">', m => map + m)
    .replace(/href="style\.css[^"]*"/, `href="${v('style.css')}"`)
    .replace(/href="assets\/fonts\/display\.woff2[^"]*"/, `href="${v('assets/fonts/display.woff2')}"`)
    .replace(/src="js\/main\.js[^"]*"/, `src="${v('js/main.js')}"`)
    .replace(/href="(js\/kit\/vendor\/[\w.]+\.js)[^"]*"/g, (_, f) => `href="${v(f)}"`);
  return Object.entries(next).map(([f, want]) => [f, String(read(f)), want]);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const [f, now, want] of stamped()) if (now !== want) { writeFileSync(new URL(f, root), want); console.log('stamped', f); }
