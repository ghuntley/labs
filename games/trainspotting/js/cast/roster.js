// Which built model stands for each id in core/roster.js.
import { personOf } from '../core/roster.js';

// Ids with their own assets/cast/<id>.bin. The cast owner adds to this.
export const BUILT = new Set([
  'renton', 'renton_kit', 'renton_suit', 'renton_work', 'renton_bed', 'renton_funeral', 'renton_shades',
  'spud', 'spud_kit', 'spud_suit', 'spud_con', 'spud_funeral', 'spud_morning',
  'sickboy', 'sickboy_kit', 'sickboy_shades', 'sickboy_funeral',
  'begbie', 'begbie_kit', 'begbie_vest', 'begbie_funeral',
  'tommy', 'tommy_kit', 'tommy_ill',
  'swanney', 'swanney_ill', 'allison', 'mikey', 'gav', 'gav_funeral', 'lizzy', 'lizzy_club', 'lizzy_funeral', 'gail', 'gail_club',
  'mum', 'dad', 'mrsmurphy', 'mrshouston', 'mrhouston', 'panel1', 'panel2', 'panel3', 'sheriff', 'doctor', 'host', 'hostess', 'nurse', 'porter',
  'boss', 'andreas', 'buyer',
  'man', 'man2', 'man3', 'woman', 'woman2', 'woman3', 'oldman', 'oldwoman', 'londoner', 'londoner2',
  'guard', 'cop', 'tourist', 'hardman', 'punter', 'skinhead', 'hiker', 'hiker2', 'rival', 'rival2', 'clubber', 'clubber2', 'clubber3', 'clubber4', 'vicar',
  'dog', 'kitten',
]);
const F = new Set(['allison', 'lizzy', 'gail', 'mum', 'mrsmurphy', 'mrshouston', 'panel3', 'woman', 'woman2', 'woman3', 'oldwoman', 'londoner2', 'hostess', 'nurse', 'hiker2', 'clubber2', 'clubber4']);
const STAND_IN = { m: ['man', 'man2', 'man3', 'londoner'], f: ['woman', 'woman2', 'woman3', 'londoner2'] };
export function fileFor(id) {
  if (BUILT.has(id)) return id;
  const p = personOf(id); if (BUILT.has(p)) return p;
  let h = 0; for (const c of p) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const L = STAND_IN[F.has(p) ? 'f' : 'm']; return L[h % L.length];
}
