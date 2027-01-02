// What a moment of the story needs loaded before it can be shown.
import { FOES } from '../core/tuning.js';
import { STAGES } from '../core/stages.js';
import { CHAPTERS } from '../story/script.js';

export function envOf(c) {
  const v = c.fx.view;
  return v ? (v === 'day' ? 'cabin' : v) : c.d.env || c.w.env;
}
/** Every body that appears in chapter n. */
export function castOf(n) {
  const out = new Set(), S = STAGES[n];
  for (const b of CHAPTERS[n].beats) {
    const d = { ...S.base, ...S[b.id] };
    if (d.as && d.as !== 'kendy' && d.as !== 'quinn') out.add(d.as);
    for (const [k, c] of Object.entries(d.cast || {})) out.add(c.look || k);
    for (const t of d.do || []) for (const g of [...(t.waves || []).flat(), ...(t.spawn || []), ...(t.harry || [])]) if (FOES[g[0]]) out.add(g[3]?.look || g[0]);
    if (d.fx?.kendy) out.add('kendy');
    for (const k of d.also || []) out.add(k);
  }
  out.delete('ecarm'); out.delete('debris');
  return [...out];
}
export const WAR_CAST = ['carther', 'carther2', 'anthon', 'navy', 'navy2', 'patry'];
