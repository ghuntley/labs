// Lists camera shots that sit inside set dressing, lose sight of their subject or are cramped.
//   node tests/the-matrix/training/audit.mjs [chapter ...]
import { autoplay } from '../../../games/the-matrix/core/headless.js';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';
import { clearRun, blocked, eyeOf } from '../../../games/the-matrix/acts/training/lib.js';
const list = process.argv.slice(2).length ? process.argv.slice(2) : CHAPTERS.filter(c => c.act === 'training').map(c => c.id);
const f = v => v.map(x => x.toFixed(1)).join(',');
let bad = 0, all = 0;
for (const id of list) {
  let seen = -1, pend = null;
  await autoplay(id, { dt: 1 / 20, each(g) {
    const c = g.cam;
    if (c.cuts !== seen) { seen = c.cuts; pend = c.mode === 'shot' ? g.realTime + 0.3 : null; }
    if (pend === null || g.realTime < pend || c.mode !== 'shot') return;
    pend = null; all++;
    const s = c.s, subj = s.subject?.a || g.line?.actorRef, tgt = s.subject ? eyeOf(subj) : c.look;
    const l = Math.hypot(c.pos[0] - tgt[0], c.pos[1] - tgt[1], c.pos[2] - tgt[2]), run = clearRun(g, tgt, c.pos, 0.6), why = [];
    if (run < l) why.push(`dressing ${(l - run).toFixed(1)}m`);
    if (s.subject) { const b = blocked(g, c.pos, tgt, [subj, s.over]); if (b > 1.5 && l < 3) why.push(`actor ${b.toFixed(1)}`); }
    if (s.cost > 1.2) why.push(`cost ${s.cost.toFixed(1)}`);
    if (why.length) { bad++; console.log(`${id}/${g.chapter.beats[g.beat].id} ${g.line?.id || g.ui.activity?.kind || g.beatT.toFixed(1)} [${g.setId}] ${f(c.pos)} -> ${f(c.look)} ${s.subject ? 'cover ' + subj.id : 'shot'}: ${why.join(', ')}`); }
  } });
}
console.log(`${bad}/${all} shots flagged`);
