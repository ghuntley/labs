// Compiles tests/shrek-the-third/quest/dialogue/*.txt into story/quest/lines/*.js.
//   ## group
//   who emo int | text | direction | key=value; flag; ...
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const src = new URL('./dialogue/', import.meta.url), dst = new URL('../../../games/shrek-the-third/story/quest/lines/', import.meta.url);
for (const f of readdirSync(src).filter(f => f.endsWith('.txt'))) {
  let group = '', n = 0; const out = [];
  for (const raw of readFileSync(new URL(f, src), 'utf8').split('\n')) {
    const l = raw.trim(); if (!l || l.startsWith('//')) continue;
    if (l.startsWith('##')) { group = l.slice(2).trim(); n = 0; out.push(''); continue; }
    const [head, text, dir, extra] = l.split('|').map(s => s.trim());
    const [who, emo, int] = head.split(/\s+/);
    if (!dir) throw new Error(`${f}: ${l}`);
    const o = { who, text, emo, int: +int, dir };
    for (const kv of (extra || '').split(';').map(s => s.trim()).filter(Boolean)) { const [k, v] = kv.split('='); o[k] = v === undefined ? true : v; }
    out.push(`  '${group}.${++n}': { ${Object.entries(o).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(', ')} },`);
  }
  writeFileSync(new URL(f.replace('.txt', '.js'), dst), `// Generated from tests/shrek-the-third/quest/dialogue/${f}\nexport default {${out.join('\n')}\n};\n`);
}
