// How dialogue is covered: which camera holds each line, how large the speaker's head is, and whether their face shows.
// node tests/shrek/tools/coverage.mjs [chapter|realm|all] [--json out.json] [--weak]
import { writeFileSync } from 'node:fs';
import { autoplay } from '../../../games/shrek/engine/autoplay.js';
import { CHAPTERS } from '../../../games/shrek/engine/chapters.js';
import { loadChapter } from '../../../games/shrek/engine/registry.js';
import { dist, sub, unit } from '../../../games/shrek/engine/math.js';
import { project, viewFov } from '../../../games/shrek/engine/layout.js';

export async function coverage(id) {
  const out = [];
  await autoplay(await loadChapter(id), { dt: 1 / 20, limit: 600, each(g) {
    const L = g.line, a = L?.by; if (!a || L._cov || L.t < Math.min(1, L.dur * 0.6)) return; L._cov = 1;
    const C = g.cam, e = a.eye, [x, y, z] = project(g, e, 160, 90), to = unit(sub(C.pos, e)), S = C.stroll.on;
    const cam = C.mode !== 'follow' ? C.lit.kind || C.mode : S ? `${S.loose || 'walk'}:${S.cutaway ? 'cutaway' : S.kind}` : 'follow';
    out.push({ ch: id, scene: g.scene.id, id: L.id, who: a.who, cine: !!g.cine, game: g.ui.game?.kind || '', cam, dur: +L.dur.toFixed(1),
      size: +(a.headSize / (2 * dist(e, C.pos) * Math.tan(viewFov(C.fov, g.aspect) / 114.6))).toFixed(3),
      seen: z > 0 && x > 0 && x < 160 && y > 0 && y < 90, face: +(Math.sin(a.yaw) * to[0] + Math.cos(a.yaw) * to[2]).toFixed(2) });
  } });
  return out;
}
export function summary(L) {
  const t = L.reduce((n, x) => n + x.dur, 0) || 1, pc = f => Math.round(100 * L.filter(f).reduce((n, x) => n + x.dur, 0) / t);
  const s = L.filter(x => x.seen).map(x => x.size).sort((a, b) => a - b);
  return { lines: L.length, sec: Math.round(t), seen: pc(x => x.seen), face: pc(x => x.seen && x.face > -0.2), size: s[s.length >> 1] || 0, medium: pc(x => x.seen && x.size > 0.12), close: pc(x => x.seen && x.size > 0.2) };
}
if (process.argv[1] === import.meta.filename) {
  const sel = process.argv[2] || 'all', all = [];
  for (const c of CHAPTERS.filter(c => sel === 'all' || c.realm === sel || sel.split(',').includes(c.id))) all.push(...await coverage(c.id));
  const row = (n, L) => { if (!L.length) return; const s = summary(L); console.log(`${n.padEnd(18)} ${String(s.lines).padStart(4)} lines ${String(s.sec).padStart(5)} s  seen ${s.seen}%  face ${s.face}%  head ${s.size.toFixed(3)}  medium+ ${s.medium}%  close ${s.close}%`); };
  row('all', all);
  for (const cine of [true, false]) {
    const L = all.filter(x => x.cine === cine); row(cine ? 'cutscenes' : 'in play', L);
    const by = {}; for (const x of L) (by[x.cam] ||= []).push(x);
    for (const [k, v] of Object.entries(by).sort((a, b) => b[1].length - a[1].length)) row('  ' + k, v);
  }
  if (process.argv.includes('--weak')) for (const x of all) if (!x.seen || x.face < -0.2 || x.size < 0.08) console.log(`  ${x.ch}/${x.scene} ${x.id} ${x.who} ${x.cam}${x.game ? ' in ' + x.game : ''}: ${!x.seen ? 'out of frame' : x.face < -0.2 ? 'from behind' : 'small ' + x.size}`);
  const j = process.argv.indexOf('--json'); if (j > 0) writeFileSync(process.argv[j + 1], JSON.stringify(all));
}
