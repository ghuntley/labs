// Chooses the head, body and dyes an actor wears. Generic people vary with their seed.
import { PEOPLE } from '../core/catalog.js';
import { hash, rng } from './rig.js';

export const GENERIC = new Set(['man', 'woman', 'kid', 'teen']);
const FEMALE = /^(f\d|old_f|teen2)$/;

// The voice a chapter gives this actor, if it speaks.
export function voiceOf(a) {
  const lines = a?.g?.lines; if (!lines || !GENERIC.has(a.who)) return null;
  for (const k in lines) { const l = lines[k]; if (l.voice && (l.actor === a.id || (!l.actor && l.who === a.who))) return l.voice; }
  return null;
}

// taken: heads already on screen, avoided where there is a choice.
export function resolve(cast, who, look, seed, o = {}) {
  const def = PEOPLE[who] || PEOPLE.man; if (!PEOPLE[who]) who = 'man';
  let set = cast.cast[who];
  if (!set) { who = def.build === 'f' ? 'woman' : 'man'; set = cast.cast[who] || Object.values(cast.cast)[0]; }
  let e = set[look] || set[def.looks[0]] || Object.values(set)[0];
  const r = rng(hash(who + ':' + seed)), r2 = rng(hash(who + ':' + look + ':' + seed));
  const any = (x, g = r2) => (Array.isArray(x) ? x[Math.floor(g() * x.length)] : x);
  if (Array.isArray(e)) {
    let list = e;
    if (o.voice) { const f = FEMALE.test(o.voice), fit = e.filter(x => !!x.f === f); if (fit.length && who === 'teen') list = fit; }
    e = list[Math.floor(r2() * list.length)];
  }
  let h = any(e.h, r);
  if (Array.isArray(e.h) && o.taken?.has(h)) {
    const i = e.h.indexOf(h);
    for (let n = 1; n < e.h.length; n++) { const c = e.h[(i + n) % e.h.length]; if (!o.taken.has(c)) { h = c; break; } }
  }
  const out = { ...e, h, b: any(e.b), t1: any(e.t1), t2: any(e.t2), hc: any(e.hc), glasses: any(e.glasses), who };
  if (GENERIC.has(who) && who !== 'kid') out.scale = 0.97 + r() * 0.06;
  return out;
}

// Every head and body worth fetching ahead for one look.
export function wanted(cast, id, most = 4) {
  const [who, look] = String(id).split(':'); if (!PEOPLE[who]) return [];
  const e = cast.cast[who]?.[look || PEOPLE[who].looks[0]]; if (!e) return [];
  const out = [];
  for (const x of [].concat(e)) for (const k of ['h', 'b']) for (const n of [].concat(x[k]).slice(0, k === 'h' ? most : 2)) out.push([k, n]);
  return out;
}
