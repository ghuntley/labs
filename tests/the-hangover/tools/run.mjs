// node tests/the-hangover/tools/run.mjs <chapter|act|all> [--quick] [--cold] [--scene n]
// Plays chapters headless with the autopilot and reports problems.
import { CHAPTERS } from '../../../games/the-hangover/js/core/chapters.js';
import { autoplay } from '../../../games/the-hangover/js/core/autoplay.js';
import { loadChapter } from '../../../games/the-hangover/js/core/registry.js';

const args = process.argv.slice(2), what = args[0] || 'all', flag = f => args.includes('--' + f);
const val = f => { const i = args.indexOf('--' + f); return i < 0 ? undefined : args[i + 1]; };
const ids = what === 'all' ? CHAPTERS.map(c => c.id) : CHAPTERS.some(c => c.act === what) ? CHAPTERS.filter(c => c.act === what).map(c => c.id) : what.split(',');
let bad = 0;
for (const id of ids) {
  const ch = await loadChapter(id), base = { quick: flag('quick'), easy: flag('easy') };
  const r = await autoplay(ch, { ...base, scene: +(val('scene') || 0) });
  const ok = r.state === 'done' && !r.warnings.length; if (!ok) bad++;
  const unsaid = Object.keys(ch.lines || {}).filter(k => !r.said.includes(k));
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${id}  ${r.time.toFixed(0)}s  score ${r.stats.score}  lines ${r.said.length}/${Object.keys(ch.lines || {}).length}`);
  if (flag('v')) for (const s of r.scenes) console.log(`       ${s.id} ${s.sec}s`);
  for (const w of r.warnings) console.log('     warn:', w);
  if (r.state !== 'done') console.log('    ', r.state, r.scene, r.why || '', r.error?.stack || JSON.stringify(r.stuck));
  if (flag('v') && unsaid.length) console.log('     unheard:', unheard.join(' '));
  if (flag('cold')) for (let i = 1; i < ch.scenes.length; i++) {
    const c = await autoplay(ch, { ...base, quick: true, scene: i, single: true });
    if (!c.scenes.length || c.warnings.length) { bad++; console.log(`     cold start ${ch.scenes[i].id}: ${c.state}`, c.error?.stack || c.warnings.join('; ') || JSON.stringify(c.stuck)); }
  }
}
process.exit(bad ? 1 : 0);
