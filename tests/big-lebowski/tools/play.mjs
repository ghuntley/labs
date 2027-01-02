// Plays chapters headless and reports what happens in each scene.
//   node tests/big-lebowski/tools/play.mjs <owner|chapter,...> [--log] [--idle]
// --log prints every event; --idle checks that a player who never presses anything is not punished in conversation.
import { CHAPTERS } from '../../../games/big-lebowski/js/core/chapters.js';
import { loadChapter, loadLayout } from '../../../games/big-lebowski/js/core/load.js';
import { Director } from '../../../games/big-lebowski/js/core/director.js';
import { pilot } from '../../../games/big-lebowski/js/core/pilot.js';

const args = process.argv.slice(2), only = args.find(a => !a.startsWith('--')), log = args.includes('--log'), idle = args.includes('--idle');
const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
let bad = 0, grand = 0;
for (const meta of CHAPTERS) {
  if (only && !only.split(',').some(o => o === meta.by || o === meta.id)) continue;
  let ch; try { ch = await loadChapter(meta.i); } catch (e) { console.log(`${meta.id}: ${e.message}`); bad++; continue; }
  let total = 0, flags = {}; console.log(`${meta.n}. ${meta.id}`);
  for (let s = 0; s < ch.scenes.length; s++) {
    const sc = ch.scenes[s], games = [], time = {}; let lines = 0, g;
    try {
      g = new Director(ch, s, await loadLayout(sc.set), { on(e, x) {
        if (e === 'line') lines++; if (e === 'game') games.push(x.kind);
        if (log && e !== 'ahead') console.log(`   ${g.time.toFixed(1)} ${e} ${e === 'line' ? `${x.line.who}: ${x.line.text}` : e === 'game' ? x.kind : e === 'mark' ? g.marks[x] : e === 'end' || e === 'use' || e === 'gameEnd' || e === 'cueLine' ? '' : JSON.stringify(x) ?? ''}`);
      } }, { flags });
      g.start(); const dt = 1 / 30;
      while (g.mode === 'play' && g.time < 1500) {
        const k = g.game ? 'game' : g.free ? 'walk' : g.talking || g.ask ? 'talk' : 'watch'; time[k] = (time[k] || 0) + dt;
        g.update(dt, idle && (g.talking || g.cueS) ? {} : pilot(g, { pace: Infinity, wander: true }));
      }
      flags = g.flags; total += g.time;
      const ok = g.mode === 'end'; if (!ok) bad++;
      console.log(`  ${ok ? 'ok ' : 'BAD'} ${s} ${sc.id} [${sc.set}] ${mmss(g.time)}  ${Object.entries(time).map(([k, v]) => `${k} ${Math.round(v)}s`).join(', ')}  lines ${lines}  marks ${g.marks.join('/') || '-'}  games ${games.join(',') || '-'}${g.stuckN ? `  STUCK x${g.stuckN}` : ''}${ok ? '' : `  ${g.mode} ${g.why || ''} ctl=${g.ctl} game=${g.game?.kind || ''}`}`);
    } catch (e) { bad++; console.log(`  BAD ${s} ${sc.id}: ${e.stack}`); }
  }
  grand += total; console.log(`  total ${mmss(total)}`);
}
console.log(`all ${mmss(grand)}`); process.exit(bad ? 1 : 0);
