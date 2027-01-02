// Browsers may keep scripts, styles and assets for weeks. This writes content
// hashes into index.html (an import map covers every module) and the loaders.
// Run `node tests/big-lebowski/stamp.mjs` after changing the game.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../games/big-lebowski/', import.meta.url);
const read = f => readFileSync(new URL(f, root));
const list = d => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? list(d + e.name + '/') : [d + e.name])).sort();
const hash = (...parts) => { const h = createHash('sha1'); for (const p of parts) h.update(p); return h.digest('hex').slice(0, 8); };

// Gathers assets/credits/*.md into the one file the game links to.
export function credits() {
  const files = list('assets/credits/').sort((a, b) => (a.endsWith('/base.md') ? 1 : 0) - (b.endsWith('/base.md') ? 1 : 0) || a.localeCompare(b));
  return 'The Big Lebowski: credits and licences\n\nAn unofficial, non-commercial fan adaptation of The Big Lebowski (1998),\nwritten and directed by Joel and Ethan Coen. Dialogue is paraphrased, the music\nis original and some material is left out or changed.\n\n' +
    files.map(f => String(read(f)).trim()).join('\n\n\n') + '\n';
}

export function stamped() {
  const rev = ext => hash(...list('assets/').filter(f => ext.test(f)).flatMap(f => [f, read(f)]));
  const next = {};
  for (const [f, ext] of [['js/gfx/assets.js', /^assets\/(?!voice\/|music\/|sfx\/|amb\/)/], ['js/sound/index.js', /^assets\/(music|sfx|amb)\//], ['js/app/voice.js', /^assets\/voice\//]]) next[f] = String(read(f)).replace(/const REV = '[^']*'/, `const REV = '${rev(ext)}'`);
  const v = f => `${f}?v=${hash(next[f] ?? read(f))}`;
  const mods = list('js/').filter(f => f.endsWith('.js'));
  const map = `<script data-cfasync="false" type="importmap">{"imports":{\n${mods.map(f => `"./${f}":"./${v(f)}"`).join(',\n')}\n}}</script>\n`;
  // preload whichever three.js build the renderer imports
  const lib = /from '([^']+)'/.exec(String(read('js/gfx/three.js')))?.[1], pre = lib && new URL(lib, 'http://x/games/big-lebowski/js/gfx/').pathname;
  const preload = !pre ? '' : pre.startsWith('/games/big-lebowski/js/') ? v(pre.slice(20)) : '..' + pre.slice(6);
  next['index.html'] = String(read('index.html')).replace(/<link rel="modulepreload" href="[^"]*">/, m => (preload ? `<link rel="modulepreload" href="${preload}">` : m)).replace(/<script data-cfasync="false" type="importmap">[\s\S]*?<\/script>\n/, '')
    .replace('<script data-cfasync="false" type="module" src="../touch-lock.js">', m => map + m)
    .replace(/href="style\.css[^"]*"/, `href="${v('style.css')}"`)
    .replace(/src="js\/main\.js[^"]*"/, `src="${v('js/main.js')}"`);
  return Object.entries(next).map(([f, want]) => [f, String(read(f)), want]);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL('assets/CREDITS.txt', root), credits());
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const [f, now, want] of stamped()) if (now !== want) { writeFileSync(new URL(f, root), want); console.log('stamped', f); }
