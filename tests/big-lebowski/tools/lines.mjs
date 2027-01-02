// Exports the spoken lines of finished chapters for voicing.
//   node tests/big-lebowski/tools/lines.mjs [owner|chapter,...] [--out DIR] [--all]
// Without --out prints JSON for every chapter. With --out writes DIR/<chapter>.json per chapter.
import fs from 'node:fs';
import { CHAPTERS } from '../../../games/big-lebowski/js/core/chapters.js';
import { loadChapter } from '../../../games/big-lebowski/js/core/load.js';
import { allLines } from '../../../games/big-lebowski/js/core/lines.js';

const args = process.argv.slice(2), i = args.indexOf('--out'), out = i < 0 ? null : args.splice(i, 2)[1];
const all = args.includes('--all'), only = args.find(a => !a.startsWith('--'));
const pack = (meta, ch) => ({ id: meta.id, n: meta.n, title: ch.title, lines: allLines(ch.blocks).map(l => ({ key: l.key, role: l.role, who: l.who, mood: l.mood, note: l.note, text: l.text, block: l.block, ...(l.fx ? { fx: l.fx } : {}), ...(l.how ? { how: l.how } : {}) })) });
const res = [];
for (const meta of CHAPTERS) {
  if (only && !only.split(',').some(o => o === meta.by || o === meta.id)) continue;
  const ch = await loadChapter(meta.i);
  if (ch.standin && !all) continue;
  res.push(pack(meta, ch));
}
if (!only || only.split(',').some(o => o === 'lanes' || o === 'league')) {
  const { league } = await import('../../../games/big-lebowski/js/bowl/league.js');
  const { prepare } = await import('../../../games/big-lebowski/js/core/load.js');
  const meta = { id: 'league', n: 0, i: 63, title: 'League Night' }, ch = prepare(meta, league({ live: false, seed: 1, board: { start() {}, finish() {} } }));
  const p = pack(meta, ch); if (p.lines.length) res.push(p);
}
if (out) {
  fs.mkdirSync(out, { recursive: true });
  for (const c of res) { fs.writeFileSync(`${out}/${c.id}.json`, JSON.stringify(c, null, 1)); console.log(`${c.id}: ${c.lines.length} lines, ${c.lines.reduce((s, l) => s + l.text.length, 0)} chars`); }
} else console.log(JSON.stringify(res));
