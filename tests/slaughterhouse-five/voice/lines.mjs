// Lists every spoken line of the script, with its scene, for the voice studio.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { parseScript, linesOf } from '../../../games/slaughterhouse-five/core/script.js';
import { CAST } from '../../../games/slaughterhouse-five/core/cast.js';
const dir = new URL('../story/', import.meta.url);
const out = [], seen = new Set();
for (const f of readdirSync(dir).sort()) for (const c of parseScript(readFileSync(new URL(f, dir), 'utf8')))
  for (const m of c.moments) {
    const side = new Set(m.details.map(d => d.line));
    for (const l of linesOf(m)) {
      const key = c.n + ':' + l.k; if (seen.has(key)) continue; seen.add(key);
      // The body on stage tells the actor how old Billy is in this moment.
      const body = l.who === 'billy' && (m.o.me || '').startsWith('billy') ? m.o.me : l.who;
      out.push({ ch: c.n, k: l.k, v: CAST[l.who].v, who: l.who, as: body, m: m.id, year: m.year, quiet: !!m.o.quiet, side: side.has(l), mood: l.mood, text: l.text });
    }
  }
writeFileSync(process.argv[2], JSON.stringify(out));
console.log(out.length, 'lines');
