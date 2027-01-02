// Facial performance: lip sync, expression, gaze and reactions. See README.md.
import { T, TIERS } from './tuning.js';
import { tierOf } from '../core/quality.js';
import { EXPRESSIONS, ECHO } from './expressions.js';
import { TrackPack, makeTrack, DELIVERY } from './track.js';
import { buildCurves } from './speech.js';
import { expand } from './channels.js';
import { makeResolver, affect } from './mood.js';
import { fromText, fromAudio, liveInput } from './fallback.js';
import { Performer, deliveryOf, REACTIONS, HABIT_NAMES as HABITS } from './performer.js';
import { PROFILES } from './profiles.js';

export { T as tuning, EXPRESSIONS, ECHO, REACTIONS, HABITS, PROFILES, TrackPack, makeTrack, expand, Performer, fromText, fromAudio, liveInput };

export async function install(engine, o = {}) {
  if (engine?.services?.face && !o.fresh) { if (o.packs) await engine.services.face.load(o.packs); return engine.services.face; }
  const resolve = makeResolver(o.moods);
  const curveCache = new Map(), audioCache = new WeakMap();
  const describe = x => { const r = x.mood != null ? resolve(x.mood) : x.direction ? resolve(x.direction) : null; if (!r) return x; const [arousal, valence] = affect(r.expr);
    return { arousal, valence, ...x, expr: r.expr, k: x.k ?? r.k, flags: r.delivery.reduce((f, d) => f | DELIVERY[d], 0) }; };

  const svc = {
    engine, packs: new Map(), performers: new Set(), tuning: T, tier: TIERS[engine?.q?.name] || TIERS.high, lead: o.lead || 0,
    async load(paths) {
      await Promise.all([].concat(paths).map(async p => { if (!svc.packs.has(p)) svc.packs.set(p, new TrackPack(await svc.engine.assets.pack(p))); }));
      return svc;
    },
    add(name, pack) { svc.packs.set(name, pack instanceof TrackPack ? pack : new TrackPack(pack)); return svc; },
    unload(p) { for (const k of [].concat(p)) svc.packs.delete(k); curveCache.clear(); },
    trim(keep = () => false) { for (const p of [...svc.packs.keys()]) if (!(Array.isArray(keep) ? keep.includes(p) : keep(p))) svc.packs.delete(p); curveCache.clear(); },
    has(id) { for (const p of svc.packs.values()) if (p.has(id)) return true; return false; },
    track(id) { for (const p of svc.packs.values()) { const t = p.get(id); if (t) return t; } return null; },
    info(id) { const t = svc.track(id); return t && { id: t.id, dur: t.dur, mood: EXPRESSIONS[t.expr]?.mood || 'neutral', expr: t.expr, k: t.k, arousal: t.arousal, valence: t.valence, delivery: deliveryOf(t.flags), conf: t.conf, silent: !!t.silent, ...(t.blink !== undefined ? { blink: t.blink } : {}), ...(t.mouth !== undefined ? { mouth: t.mouth } : {}) }; },
    // Build curves ahead of time so the first frame of a line costs nothing.
    prepare(ids) { for (const id of [].concat(ids)) { const t = svc.track(id); if (t) svc.curves(t, false); } },
    curves(tr, visemes) {
      const key = visemes ? 'v' : 's'; let c = curveCache.get(tr);
      if (!c) { if (curveCache.size > 48) curveCache.delete(curveCache.keys().next().value); curveCache.set(tr, c = {}); }
      return c[key] ||= buildCurves(tr, { hz: svc.tier.curveHz, visemes });
    },
    cached(id, audio, make) { let t = audioCache.get(audio); if (!t) audioCache.set(audio, t = make()); return t; },
    performer(figure, opts = {}) { const old = figure?.performer; if (old instanceof Performer) old.dispose(); const p = new Performer(svc, figure, { ...o.defaults, ...opts }); svc.performers.add(p); return p; },
    conversation: opts => conversation(svc, opts),
    resolveMood: resolve,
    expressions: () => Object.keys(EXPRESSIONS),
    fromText: (text, x = {}) => fromText(text, describe(x)),
    fromAudio: (audio, x = {}) => fromAudio(audio, describe(x)),
    liveInput,
    // Performers without figure stages are stepped here unless the caller steps them itself.
    update(dt) { for (const p of svc.performers) if (p.figure.disposed) p.dispose(); else if (!p.hooked && (o.auto ?? !p.manual)) { p.update(dt); p.manual = false; } },
    setTier(q) { const n = typeof q === 'string' ? tierOf(q).name : q?.name; svc.tier = TIERS[n] || TIERS.high; curveCache.clear(); },
    stats: () => ({ performers: svc.performers.size, packs: svc.packs.size, lines: [...svc.packs.values()].reduce((s, p) => s + p.ids.length, 0), curves: curveCache.size }),
    // Moves to the engine that replaces a failed one. Performers whose figures are disposed go with them.
    rebuild(next, old = svc.engine) {
      if (!next || next === old) return svc;
      const i = old?.systems?.indexOf(svc) ?? -1; if (i >= 0) old.systems[i] = {};   // in place: the caller may be walking this list
      if (old?.services?.face === svc) delete old.services.face;
      svc.engine = next; next.services.face = svc; next.add(svc); if (next.q) svc.setTier(next.q);
      return svc;
    },
    dispose() { const engine = svc.engine; for (const p of [...svc.performers]) p.dispose(); svc.packs.clear(); curveCache.clear(); engine?.remove?.(svc); if (engine?.services?.face === svc) delete engine.services.face; },
  };
  if (engine) { engine.services.face = svc; engine.add(svc); }
  if (o.packs) await svc.load(o.packs);
  return svc;
}

// One speaker at a time; everyone else listens and looks at the speaker.
function conversation(svc, o = {}) {
  const M = new Map(); let cur = null, curId = null;
  const get = k => M.get(k) || (k instanceof Performer ? k : k?.performer) || null;
  const stance = (a, b) => (typeof o.stance === 'function' ? o.stance(a, b) : o.stance?.[a]?.[b] ?? (typeof o.stance?.[a] === 'string' ? o.stance[a] : typeof o.stance === 'string' ? o.stance : undefined));
  const c = {
    members: M,
    get speaker() { return cur; },
    add(k, p) { M.set(k, p instanceof Performer ? p : p.performer || svc.performer(p)); return c; },
    remove(k) { const p = M.get(k); if (p) { p.listen(null); p.lookAt(null); } M.delete(k); if (cur === k) cur = null; return c; },
    begin(k, id, x) {
      const prev = cur, sp = get(k); if (!sp) return null;
      if (prev != null && prev !== k) get(prev)?.stop();
      cur = k; curId = id;
      let to = x.to !== undefined ? get(x.to) || x.to : prev != null && prev !== k ? get(prev) : [...M.values()].find(p => p !== sp);
      for (const [j, p] of M) if (p !== sp) { p.stop(); p.listen(sp, { stance: x.stance || stance(j, k), from: sp }); p.lookAt(sp); }
      sp.listen(null); if (to) sp.lookAt(to);
      return sp;
    },
    say(k, id, x = {}) { const sp = c.begin(k, id, x); sp?.say(id, { ...x, to: undefined }); return c; },
    sync(k, id, t, x = {}) {
      if (k == null || id == null) return c.stop();
      const sp = cur === k && curId === id ? get(k) : c.begin(k, id, x); sp?.sync(id, t, { ...x, to: undefined }); return c;
    },
    stop() { if (cur != null) get(cur)?.stop(); curId = null; return c; },
    dispose() { for (const k of [...M.keys()]) c.remove(k); },
  };
  for (const [k, p] of Object.entries(o.members || {})) c.add(k, p);
  return c;
}
