// Autoplay chapters headless. node tests/the-matrix/tools/play.mjs [id|act|all] [--quick] [--beat n]
import { autoplay } from '../../../games/the-matrix/core/headless.js';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';
const a = process.argv.slice(2), sel = a.find(x => !x.startsWith('--') && isNaN(x)) || 'all', bi = a.indexOf('--beat');
const ids = CHAPTERS.filter(c => sel === 'all' || c.id === sel || c.act === sel).map(c => c.id); if (!ids.length) ids.push(sel);
let bad = 0;
for (const id of ids) {
  const r = await autoplay(id, { quick: a.includes('--quick'), beat: bi >= 0 ? +a[bi + 1] : 0, single: bi >= 0 });
  const ok = (r.state === 'done' || (bi >= 0 && r.beats.length > 0)) && !r.warnings.length;
  if (!ok) bad++;
  const unused = Object.keys(r.game.lines).filter(k => !r.said.includes(k));
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${id} ${r.state} ${r.time.toFixed(0)}s beats=${r.beats.map(b => b.id + ':' + b.sec).join(' ')} lines=${r.said.length}${unused.length ? ' unsaid=' + unused.length : ''}`);
  if (r.warnings.length) console.log('  warnings:', r.warnings.join('; '));
  if (r.error) console.log(' ', r.error.stack); if (r.stuck && !ok) console.log('  stuck in', r.beat, JSON.stringify(r.stuck)); if (r.state === 'failed') console.log('  failed in', r.beat, r.reason);
}
process.exit(bad ? 1 : 0);
