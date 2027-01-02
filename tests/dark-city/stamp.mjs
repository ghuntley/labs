// Browsers may keep scripts, styles and assets for weeks. This writes content
// hashes into index.html (an import map covers every module) and the loader,
// and gathers the credits. Run `node tests/dark-city/stamp.mjs` after changing the game.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../games/dark-city/', import.meta.url);
const read = f => readFileSync(new URL(f, root));
const list = d => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? list(d + e.name + '/') : [d + e.name])).sort();
const hash = (...parts) => { const h = createHash('sha1'); for (const p of parts) h.update(p); return h.digest('hex').slice(0, 8); };

const HEAD = () => `# Dark City: credits

An unofficial fan adaptation of *Dark City* (1998, Director's Cut 2008), directed by Alex Proyas and written by Alex Proyas, Lem Dobbs and David S. Goyer. All dialogue is paraphrased. No footage, audio or script text from the film is included.

## Voices

Built with Fish Audio. Every line was performed with Fish Audio Drama 3 under the Fish Audio Community License, in original synthetic voices designed with Qwen3-TTS VoiceDesign (Apache 2.0).

## Engine and type

- three.js r${threeRev()}, MIT licence.
- Limelight and Josefin Sans, SIL Open Font License 1.1. Special Elite, Apache License 2.0. Licences are in \`app/\`.
`;

function threeRev() {
  for (const f of list('js/vendor/')) {
    const m = /(?:REVISION\s*=\s*|const \w+\s*=\s*)["'](1[5-9]\d|2\d\d)["']/.exec(String(read(f)));
    if (m) return m[1];
  }
  return /skyspine/.test(String(read('js/vendor/three.js'))) ? '170' : '188';
}

export function credits() {
  const parts = list('assets/').filter(f => /^assets\/[^/]+\/CREDITS\.(md|txt)$/.test(f));
  return HEAD() + parts.map(f => `\n---\n\n<!-- ${f} -->\n\n` + String(read(f)).trim().replace(/^(#+) /gm, '#$1 ') + '\n').join('');
}

export function stamped() {
  const next = { 'assets/CREDITS.txt': credits() };
  const rev = hash(...list('assets/').filter(f => !/CREDITS|\.md$|\.txt$/.test(f)).flatMap(f => [f, read(f)]));
  next['js/core/assets.js'] = String(read('js/core/assets.js')).replace(/const REV = '[^']*'/, `const REV = '${rev}'`);
  const v = f => `${f}?v=${hash(next[f] ?? read(f))}`;
  const mods = list('js/').filter(f => f.endsWith('.js'));
  const map = `<script data-cfasync="false" type="importmap">{"imports":{\n${mods.map(f => `"./${f}":"./${v(f)}"`).join(',\n')}\n}}</script>\n`;
  next['index.html'] = String(read('index.html')).replace(/<script data-cfasync="false" type="importmap">[\s\S]*?<\/script>\n/, '')
    .replace('<script data-cfasync="false" type="module" src="../touch-lock.js">', m => map + m)
    .replace(/href="style\.css[^"]*"/, `href="${v('style.css')}"`)
    .replace(/src="js\/app\/main\.js[^"]*"/, `src="${v('js/app/main.js')}"`);
  return Object.entries(next).map(([f, want]) => [f, existsSync(new URL(f, root)) ? String(read(f)) : '', want]);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const [f, now, want] of stamped()) if (now !== want) { writeFileSync(new URL(f, root), want); console.log('stamped', f); }
