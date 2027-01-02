// The campaign: forty quests, one per chapter of the novel.
import { STORY1 } from './story1.js';
import { STORY2 } from './story2.js';
import { STORY3 } from './story3.js';
export { LORE, SIDE } from './lore.js';

export const STORY = [...STORY1, ...STORY2, ...STORY3];
export const ACTS = ['Prologue', 'Level One', 'Level Two', 'Level Three'];

// Resolve where every step happens and carry running totals.
let score = 0; const relics = []; const gear = [];
for (const q of STORY) {
  let zone = q.zone, at = q.at || 'start';
  q.relicsBefore = [...relics]; q.gearBefore = [...gear]; q.scoreBefore = score;
  for (const s of q.steps) {
    s.zone = zone; s.from = at; s.q = q.n;
    if (s.k === 'travel') { zone = s.to; at = s.at || 'start'; }
    else if (s.at) at = [].concat(s.at)[0];
    if (s.give) relics.push(s.give);
    if (s.gear) gear.push(...s.gear);
  }
  if (q.score) score = q.score;
  q.scoreAfter = score; q.end = zone;
}
export const ALL_RELICS = relics;
export function relicsAt(ch, st) { const q = STORY[ch]; return q ? [...q.relicsBefore, ...q.steps.slice(0, st).filter(s => s.give).map(s => s.give)] : [...relics]; }
export function gearAt(ch, st) { const q = STORY[ch]; return q ? [...q.gearBefore, ...q.steps.slice(0, st).flatMap(s => s.gear || [])] : [...gear]; }

/** The canonical Scoreboard at a given chapter. */
export function scoreboard(ch, mine) {
  const rows = [];
  const add = (name, score, sixer) => rows.push({ name, score, sixer });
  if (mine > 0) rows.push({ name: 'Parzival', score: mine, me: true });
  if (ch >= 11) add('Art3mis', ch >= 37 ? 0 : ch >= 29 ? 354000 : ch >= 22 ? 129000 : ch >= 13 ? 109000 : 9000);
  if (ch >= 14) add('Aech', ch >= 29 ? 352000 : ch >= 24 ? 128000 : 108000);
  if (ch >= 14 && ch < 25) add('Daito', ch >= 24 ? 122000 : 107000);
  if (ch >= 14) add('Shoto', ch >= 29 ? 352000 : ch >= 24 ? 122000 : 106000);
  if (ch >= 17) ['655321', '643187', '621671', '678324', '637330', '699423'].forEach((n, i) => add('IOI-' + n, (ch >= 25 ? 349000 - i * 1000 : ch >= 24 ? 127000 - i * 5000 : 105000 - i * 1000), true));
  const live = rows.filter(r => r.score > 0 || r.me).sort((a, b) => b.score - a.score);
  if (ch >= 39) return [{ name: 'PARZIVAL WINS!', score: mine, me: true }];
  while (live.length < 10) live.push({ name: 'JDH', score: 0 });
  return live.slice(0, 10);
}
