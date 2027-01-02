// Solver for one-turn positions: proves the set pieces and gives advice in them.
import * as E from '../core/engine.js';
import { CARDS } from '../core/data.js';

export function actions(s, wide = false) {
  const out = [], g = E.geo(s), o = s.cur;
  for (const t of s.traps) if (t.o === o && E.trapVictim(s, t)) out.push({ t: 'spring', c: t.c });
  if (s.cardsLeft > 0) s.pl[o].hand.forEach((k, i) => {
    let cells = E.cardTargets(s, o, k);
    if (CARDS[k].at === 'any' && !wide) cells = cells.filter(c => s.pcs.some(p => g.d(p.c, c) <= 1) || (s.goalCells || []).some(x => g.d(x, c) <= 1));
    for (const c of cells) out.push({ t: 'card', i, c });
  });
  for (const p of s.pcs) {
    if (!E.canAct(s, p)) continue;
    const rc = E.reach(s, p);
    for (const { D, from: c } of E.targets(s, p, rc)) { // the approach a plain click takes
      out.push({ t: 'hit', id: p.id, d: D.id, c, s: 0 });
      if (E.canSpare(s, p, D)) out.push({ t: 'hit', id: p.id, d: D.id, c, s: 1 });
    }
    for (const c of s.goalCells || []) if (c !== p.c && rc.ok(c)) out.push({ t: 'move', id: p.id, c });
    for (const sp of E.specials(s, p)) if (sp === 'merge' || sp === 'split') out.push({ t: sp, id: p.id });
  }
  return out;
}
const key = s => s.ord + '|' + s.cardsLeft + s.pl[0].hand.join('.') + (s.cardsLeft ? '' : s.ter.join('')) + '|' + s.traps.length + '|' + s.pcs.map(p => `${p.id},${p.o},${p.k},${p.c},${p.m},${p.a},${p.f}`).join(';') + (s.goalCells || []).map(c => s.own[c]).join();

export function solve(s, done, depth = 5, limit = 200000) {
  const seen = new Set(); let n = 0;
  const rec = (st, d) => {
    if (done(st)) return [];
    if (!d || st.over || n > limit) return null;
    const k = key(st); if (seen.has(k)) return null; seen.add(k); n++;
    for (const a of actions(st)) {
      const c = E.clone(st);
      if (!E.act(c, st.cur, a).ok) continue;
      const r = rec(c, d - 1); if (r) return [a, ...r];
    }
    return null;
  };
  for (let d = 1; d <= depth; d++) { seen.clear(); const r = rec(s, d); if (r) return r; }
  return null;
}
