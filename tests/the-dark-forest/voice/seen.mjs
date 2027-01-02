// Lists the lines spoken by someone the player can see, for lip sync: node tests/the-dark-forest/voice/seen.mjs > seen.json
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CHAPTERS } from '../../../games/the-dark-forest/js/campaign.js';
import { SPEAKER, onRadio } from '../../../games/the-dark-forest/js/cast.js';
import { Game } from '../../../games/the-dark-forest/js/sim.js';
const lines = JSON.parse(process.argv[2] ? readFileSync(process.argv[2], 'utf8') : execFileSync(process.execPath, [fileURLToPath(new URL('lines.mjs', import.meta.url))], { maxBuffer: 1e8 }));
const cast = new Map();
const out = [];
for (const l of lines) {
  const id = SPEAKER[l.as]; if (!id || l.note || l.b === undefined) continue;
  const b = CHAPTERS[l.ch - 1].beats[l.b]; if (!b || !['walk', 'talk', 'eva', 'scan', 'rig', 'forest'].includes(b.mode)) continue;
  if (!cast.has(b)) { const g = new Game(b); cast.set(b, new Set([...(g.m.hero ? [g.m.hero] : []), ...g.m.cast].map(a => a.id))); }
  if (cast.get(b).has(id) && !onRadio(b, { w: l.as })) out.push(l);
}
console.log(JSON.stringify(out));
