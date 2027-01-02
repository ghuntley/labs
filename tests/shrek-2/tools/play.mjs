// Autoplay headless: node tests/shrek-2/tools/play.mjs [chapter|act|all] [--quick] [--scene n] [--difficulty n]
import { autoplay } from '../../../games/shrek-2/core/autoplay.js';
import { CHAPTERS } from '../../../games/shrek-2/core/chapters.js';
const a = process.argv.slice(2), opt = k => { const i = a.indexOf('--' + k); return i < 0 ? undefined : a.splice(i, 2)[1]; };
const scene = opt('scene'), difficulty = +(opt('difficulty') ?? 1), quick = a.includes('--quick'), sel = a.find(x => !x.startsWith('--')) || 'all';
const ids = CHAPTERS.filter(c => sel === 'all' || c.id === sel || c.act === sel).map(c => c.id); if (!ids.length) ids.push(sel);
let bad = 0, total = 0;
for (const id of ids) {
  const r = await autoplay(id, { quick, difficulty, scene: +(scene || 0), single: scene !== undefined }); total += r.time;
  const ok = (r.state === 'done' || (scene !== undefined && r.scenes.length)) && !r.warnings.length; if (!ok) bad++;
  const unsaid = Object.keys(r.game.lines).filter(k => !r.said.includes(k));
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${id} ${r.state} ${r.time.toFixed(0)}s score=${r.stats.score} [${r.scenes.map(s => s.id + ':' + s.sec).join(' ')}] lines=${r.said.length}${unsaid.length && scene === undefined ? ' unsaid=' + unsaid.slice(0, 12).join(',') : ''}`);
  for (const w of r.warnings) console.log('  !', w);
  if (r.error) console.log(r.error.stack); if (!ok && r.stuck) console.log('  stuck in', r.scene, JSON.stringify(r.stuck)); if (r.state === 'failed') console.log('  failed in', r.scene, r.reason);
}
console.log(`total ${(total / 60).toFixed(1)} min`); process.exit(bad ? 1 : 0);
