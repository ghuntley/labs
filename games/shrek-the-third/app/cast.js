// Routes each character to the owner that builds it.
import { CAST } from '../core/vocab.js';
import { createCast as beasts } from '../beasts/index.js';
import { createCast as people } from '../people/index.js';
import { standInCast } from './standin.js';

export async function createCast(R) {
  const safe = f => Promise.resolve().then(() => f(R)).catch(e => { console.error('cast failed', e); return standInCast(R); });
  const [B, P] = await Promise.all([safe(beasts), safe(people)]);
  const of = id => (CAST[String(id).split(':')[0]]?.[4] === 'beasts' ? B : P);
  let spare;
  return {
    beasts: B, people: P,
    preload: ids => Promise.all([B.preload(ids.filter(i => of(i) === B)), P.preload(ids.filter(i => of(i) === P))]),
    create(id, o) { try { return of(id).create(id, o); } catch (e) { console.error('figure ' + id, e); return (spare ||= standInCast(R)).create(id, o); } },
    // crowd(n, {kind, ...}); kinds 'babies' and 'critters' come from beasts.
    crowd: (n, o = {}) => (/babies|critters|dronkeys|pigs/.test(o.kind || '') ? B : P).crowd(n, o),
    ready: () => Promise.all([B.ready?.(), P.ready?.()]),
    trim() { B.trim?.(); P.trim?.(); },
  };
}
