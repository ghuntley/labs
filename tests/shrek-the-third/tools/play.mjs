// Headless autoplay. node tools/play.mjs <chapter|owner|all> [--beat n] [--single] [--quick] [--diff 0..2] [--limit sec] [--json]
import { autoplay } from '../../../games/shrek-the-third/core/headless.js';
import { CHAPTERS } from '../../../games/shrek-the-third/core/chapters.js';
import { args } from './lib.mjs';
const a = args(), want = a._[0] || 'all';
const ids = want === 'all' ? CHAPTERS.map(c => c.id) : CHAPTERS.some(c => c.owner === want) ? CHAPTERS.filter(c => c.owner === want).map(c => c.id) : a._;
let bad = 0;
for (const id of ids) {
  const r = await autoplay(id, { beat: +a.beat || 0, single: !!a.single, quick: !!a.quick, difficulty: a.diff !== undefined ? +a.diff : 1, limit: +a.limit || 900, retries: +a.retries || 0, seed: +a.seed || 1 });
  const ok = (r.state === 'done' || (a.single && r.beats.length)) && !r.warnings.length; if (!ok) bad++;
  const lines = Object.keys(r.game.lines), unsaid = lines.filter(l => !r.said.includes(l));
  if (a.json) { console.log(JSON.stringify({ ...r, game: undefined, error: r.error && String(r.error.stack), unsaid })); continue; }
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${id}: ${r.state} in ${r.time.toFixed(0)}s, ${lines.length - unsaid.length}/${lines.length} lines, score ${r.stats.score}`);
  if (ids.length === 1 || a.v) for (const b of r.beats) console.log(`     ${b.id.padEnd(28)} ${b.sec}s`);
  if (r.error) console.log('  error in', r.beat, r.error.stack || r.error);
  if (r.state === 'failed') console.log('  failed in', r.beat, '-', r.reason);
  if (r.stuck && !ok) console.log('  stuck in', r.beat, JSON.stringify(r.stuck));
  for (const w of r.warnings) console.log('  warning:', w);
  if (a.unsaid && unsaid.length) console.log('  unsaid:', unsaid.join(' '));
}
process.exit(bad ? 1 : 0);
