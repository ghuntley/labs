// Play chapters headless on autopilot. node tests/spaceballs/tools/play.mjs <chapter|act|all> [--real] [--skip] [-v]
import './fresh.mjs';
import { autoplay } from '../../../games/spaceballs/js/core/run.js';
import { content, loadChapter, CHAPTERS } from '../../../games/spaceballs/js/core/content.js';

export async function check(id, o = {}) {
  const { ch, lines } = await loadChapter(id), heard = new Set();
  const g = await autoplay(ch, { ...content, plays: { ...content.plays, ...(ch.plays || {}) }, lines, onEvent: (e, g) => { if (e.type === 'choice') for (const q of e.c.opts) if (q.L) heard.add(q.L.id); o.onEvent?.(e, g); }, ...o.game });
  for (const k of g.said) heard.add(k);
  const groups = new Set([...heard].map(k => k.split('.')[0]));
  const own = Object.entries(lines).filter(([k]) => !k.startsWith('_'));
  // a group counts as used when any of its lines was heard (barks rotate)
  const unused = own.filter(([k, l]) => l.some(x => x.text) && !groups.has(k) && !(ch.optional || []).includes(k)).map(([k]) => k);
  const problems = [...g.errors.map(e => String(e.stack || e))];
  if (!g.done && !g.errors.length) problems.push(`stuck in scene ${g.sceneI} (${g.scene?.id}) goal="${g.goalS?.text || ''}" activity=${g.activity?.def.id || '-'} fails=${g.stats.fails}`);
  if (g.missing) problems.push(`unhandled cues: ${[...new Set(g.missing)].join(', ')}`);
  if (g.stuck) problems.push(`autopilot got stuck walking: ${g.stuck.join(' ')}`);
  return { id, ch, g, problems, unused };
}
if (process.argv[1]?.endsWith('play.mjs')) {
  const a = process.argv[2] || 'all', real = process.argv.includes('--real'), skip = process.argv.includes('--skip');
  let bad = 0;
  for (const c of CHAPTERS.filter(c => a === 'all' || c.id === a || c.act === a)) {
    const r = await check(c.id, { game: { quick: !real, ...(skip ? { input: g => ({ skip: g.t > 0.3 }) } : {}) } });
    console.log(`${r.problems.length ? 'FAIL' : 'ok  '} ${c.id}${r.ch.stub ? ' (stub)' : ''}: ${r.ch.scenes.length} scenes, ${r.g.time.toFixed(0)}s, $${r.g.score}, fails ${r.g.stats.fails}${r.unused.length ? `, unused dialogue: ${r.unused.join(' ')}` : ''}`);
    if (process.argv.includes('-v')) r.ch.scenes.forEach((s, i) => console.log(`     ${i} ${s.id} [${s.set}] ${(r.g.times[i] || 0).toFixed(1)}s`));
    for (const p of r.problems) { bad++; console.log('   ', p); }
  }
  process.exit(bad ? 1 : 0);
}
