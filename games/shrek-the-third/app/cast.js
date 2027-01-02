// Routes each character to the owner that builds it, and installs the motion layer.
import { CAST } from '../core/vocab.js';
import { createCast as beasts } from '../beasts/index.js';
import { createCast as people } from '../people/index.js';
import * as clips from '../beasts/rt/clips.js';
import * as motion from '../motion/index.js';
import { CLIP_META } from '../motion/meta.js';
import { standInCast } from './standin.js';

export async function createCast(R) {
  const safe = f => Promise.resolve().then(() => f(R)).catch(e => { console.error('cast failed', e); return standInCast(R); });
  const [B, P] = await Promise.all([safe(beasts), safe(people)]);
  const of = id => (CAST[String(id).split(':')[0]]?.[4] === 'beasts' ? B : P);
  let spare, M = {};
  const plain = (n, o = {}) => (/babies|critters|dronkeys|pigs/.test(o.kind || '') ? B : P).crowd(n, o);
  const K = {
    beasts: B, people: P,
    preload: ids => Promise.all([B.preload(ids.filter(i => of(i) === B)), P.preload(ids.filter(i => of(i) === P)), M.preload?.(ids)]),
    create(id, o) { try { return of(id).create(id, o); } catch (e) { console.error('figure ' + id, e); return (spare ||= standInCast(R)).create(id, o); } },
    // crowd(n, {kind, ...}); kinds 'babies' and 'critters' come from beasts.
    crowd(n, o = {}) { try { const c = M.crowd?.(n, o, plain); if (c) return c; } catch (e) { console.error('crowd', e); } return plain(n, o); },
    ready: () => Promise.all([B.ready?.(), P.ready?.(), M.ready?.()]),
    frame(g, dt, rdt, V) { M.frame?.(g, dt, rdt, V); },
    trim() { B.trim?.(); P.trim?.(); M.trim?.(); },
    get motion() { return M; },
  };
  clips.addMeta?.(CLIP_META);
  try { M = (await motion.install(R, K)) || {}; } catch (e) { console.error('motion failed', e); }
  return K;
}
