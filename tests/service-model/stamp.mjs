// Browsers may keep scripts, styles and assets for weeks. This writes content
// hashes into index.html (an import map covers every module) and the loaders.
// Run `node tests/service-model/stamp.mjs` after changing the game.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../games/service-model/', import.meta.url);
const read = f => readFileSync(new URL(f, root));
const list = d => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? list(d + e.name + '/') : [d + e.name])).sort();
const hash = (...parts) => { const h = createHash('sha1'); for (const p of parts) h.update(p); return h.digest('hex').slice(0, 8); };

export function stamped() {
  const assets = list('assets/'), rev = keep => hash(...assets.filter(keep).flatMap(f => [f, read(f)]));
  const audio = f => f.startsWith('assets/audio/');
  const next = {};
  const put = (f, re, to) => { next[f] = String(next[f] ?? read(f)).replace(re, to); };
  put('js/gfx/assets.js', /const REV = '[^']*'/, `const REV = '${rev(f => !audio(f))}'`);
  put('js/audio.js', /const REV = '[^']*'/, `const REV = '${rev(audio)}'`);
  const synth = hash(read('js/synth.js'), read('js/util.js'));
  put('js/worker.js', /synth\.js\?v=[^']*/, `synth.js?v=${synth}`);
  put('js/audio.js', /const WREV = '[^']*'/, `const WREV = '${hash(next['js/worker.js'])}'`);
  put('style.css', /(assets\/font\/[\w-]+\.woff2)(\?v=\w+)?/g, (_, f) => `${f}?v=${hash(read(f))}`);
  const v = f => `${f}?v=${hash(next[f] ?? read(f))}`;
  const mods = list('js/').filter(f => f.endsWith('.js'));
  const map = `<script data-cfasync="false" type="importmap">{"imports":{\n${mods.map(f => `"./${f}":"./${v(f)}"`).join(',\n')}\n}}</script>\n`;
  next['index.html'] = String(read('index.html')).replace(/<script data-cfasync="false" type="importmap">[\s\S]*?<\/script>\n/, '')
    .replace('<script data-cfasync="false" type="module" src="../touch-lock.js">', m => map + m)
    .replace(/href="style\.css[^"]*"/, `href="${v('style.css')}"`)
    .replace(/href="assets\/font\/josefin\.woff2[^"]*"/, `href="${v('assets/font/josefin.woff2')}"`)
    .replace(/src="js\/main\.js[^"]*"/, `src="${v('js/main.js')}"`);
  return Object.entries(next).map(([f, want]) => [f, String(read(f)), want]);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const [f, now, want] of stamped()) if (now !== want) { writeFileSync(new URL(f, root), want); console.log('stamped', f); }
