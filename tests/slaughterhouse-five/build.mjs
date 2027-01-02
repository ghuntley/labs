// Compiles the chapter scripts into the module the game loads.
// node tests/slaughterhouse-five/build.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseScript } from '../../games/slaughterhouse-five/core/script.js';
const dir = new URL('./story/', import.meta.url);
export const source = () => readdirSync(dir).filter(f => f.endsWith('.txt')).sort().map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n');
export function compiled() {
  const src = source().split('\n').filter(l => l.trim() && !l.trim().startsWith('//')).join('\n');
  parseScript(src);
  return '// Generated from tests/slaughterhouse-five/story by build.mjs. An original, condensed retelling.\nexport default ' + JSON.stringify(src) + ';\n';
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL('../../games/slaughterhouse-five/core/story.js', import.meta.url), compiled());
