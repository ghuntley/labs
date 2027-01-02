// Writes manifest.jsonl: one row per voiced line, pointing into the packs in assets/voice/.
//   node tests/dark-city/voice/manifest.mjs
import fs from 'node:fs';
import { SCRIPTS, lines } from '../../../games/dark-city/js/story/index.js';
import { parsePack } from '../../../games/dark-city/js/app/voice.js';
const rows = [];
for (const ch of SCRIPTS) {
  const file = `games/dark-city/assets/voice/${ch}.bin`, b = fs.readFileSync(new URL(`../../../${file}`, import.meta.url));
  const pk = parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  for (const l of Object.values(lines(ch)).flat()) {
    const e = pk.index[l.key]; if (!e) continue;
    rows.push(JSON.stringify({ id: `${ch}/${l.id}`, key: l.key, file, byteOffset: pk.base + e[0], byteLength: e[1], offset: 0, duration: e[2] / 100, text: l.text, speaker: l.who, mood: l.mood, fx: l.fx, direction: l.dir }));
  }
}
fs.writeFileSync(new URL('./manifest.jsonl', import.meta.url), rows.join('\n') + '\n');
console.log(rows.length, 'lines');
