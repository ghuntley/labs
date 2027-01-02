// Builds any character in the roster. Returns a packed model (see geo.js Model.pack).
import { CAST } from '../../core/vocab.js';
import { biped } from './figure.js';
import { rng } from './geo.js';
import { GAITS } from '../rt/gait.js';
import { BEASTS } from '../roster.js';
import { PEOPLE } from '../../people/roster.js';

export const ROSTER = { ...BEASTS, ...PEOPLE };
export function variantsOf(id, costume) { const r = ROSTER[id]; return (typeof r?.variants === 'function' ? r.variants(costume) : r?.variants) || 1; }

export function buildModel(id, costume, o = {}) {
  const def = CAST[id] || CAST.townsman; costume ||= def[3][0];
  const r = ROSTER[id] || ROSTER.townsman, v = o.variant || 0;
  const q = (r.q || 1) * (o.detail ?? 1);
  const ctx = { id, costume, H: def[1], v, rnd: rng(v * 977 + id.length * 31 + 7), q, is: (...c) => c.includes(costume) };
  let M;
  let style;
  if (r.make) { M = r.make(ctx); if (M.info.rig === 'biped') style = M.info.style; }
  else {
    const D = r(ctx); D.build = { H: def[1], ...(D.build || {}) }; M = biped(D, q * (D.q || 1)); style = D.style;
    if (D.fem || D.build.fem) M.info.fem = 1;
  }
  if (style) { const st = { ...style }, g = GAITS[st.gait || st.stance]; if (g) for (const k in g) if (st[k] === undefined) st[k] = g[k]; M.info.style = st; }
  M.info.id = id; M.info.costume = costume;
  return M.pack ? M.pack() : M;
}
