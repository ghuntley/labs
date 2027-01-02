// Autoplay headless. node tests/shrek/tools/run.mjs [chapter|realm|all] [--quick] [--scene n] [--unsaid]
import { autoplay } from '../../../games/shrek/engine/autoplay.js';
import { CHAPTERS } from '../../../games/shrek/engine/chapters.js';
const a = process.argv.slice(2), si = a.indexOf('--scene'), sel = a.find((x, i) => !x.startsWith('--') && (si < 0 || i !== si + 1)) || 'all';
const ids = CHAPTERS.filter(c => sel === 'all' || c.id === sel || c.realm === sel).map(c => c.id); if (!ids.length) ids.push(sel);
let bad = 0, total = 0;
for (const id of ids) {
  const r = await autoplay(id, { quick: a.includes('--quick'), scene: si >= 0 ? +a[si + 1] : 0, single: si >= 0 });
  const ok = (r.state === 'done' || (si >= 0 && r.scenes.length)) && !r.warnings.length; if (!ok) bad++; total += r.time;
  const unsaid = Object.keys(r.g.lines).filter(k => !r.said.includes(k));
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${id} ${r.time.toFixed(0)}s score=${r.stats.score} lines=${r.said.length}${unsaid.length ? ` unsaid=${unsaid.length}` : ''}  ${r.scenes.map(s => `${s.id}:${s.sec}`).join(' ')}`);
  if (a.includes('--unsaid') && unsaid.length) console.log('  unsaid:', unsaid.join(' '));
  for (const w of r.warnings) console.log('  warning:', w);
  if (r.error) console.log(' ', r.error.stack); if (r.stuck && !ok) console.log('  stuck in', r.scene, JSON.stringify(r.stuck)); if (r.state === 'failed') console.log('  failed in', r.scene, '-', r.why);
}
console.log(`total ${(total / 60).toFixed(1)} min`); process.exit(bad ? 1 : 0);
