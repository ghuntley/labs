// node tests/trainspotting/export-lines.mjs <act|chapter ...> [--out dir]
// Hands a chapter's dialogue to whoever records it.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { mod } from './harness.mjs';
import { BANNED } from './check.mjs';
const { CHAPTERS } = await mod('campaign.js');
const { parseLines, allLines } = await mod('core/lines.js');
const args = process.argv.slice(2), i = args.indexOf('--out');
const store = '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/trainspotting';
const out = i >= 0 ? args.splice(i, 2)[1] : existsSync(store) ? `${store}/lines` : '/tmp/lines';
mkdirSync(out, { recursive: true });
let bad = 0;
for (const C of CHAPTERS) {
  if (args.length && !args.includes(C.id) && !args.includes(C.act)) continue;
  const L = allLines(parseLines((await C.lines()).default)).map(({ key, who, mood, vo, text, id }) => ({ key, who, mood, vo, text, id }));
  const wrong = L.filter(l => BANNED.test(l.text));
  if (wrong.length) { bad++; for (const l of wrong) console.log(`${C.id} ${l.id}: not allowed: ${l.text}`); continue; }
  writeFileSync(`${out}/${C.id}.json`, JSON.stringify(L, null, 0).replace(/},{/g, '},\n{'));
  console.log(`${C.id}: ${L.length} lines -> ${out}/${C.id}.json`);
}
process.exit(bad ? 1 : 0);
