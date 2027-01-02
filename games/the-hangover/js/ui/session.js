// Joins one Game to the view and the sound.
import { Game } from '../core/game.js';
import { makeHost } from '../core/autoplay.js';
import { loadChapter } from '../core/registry.js';

const hums = new Map();
export function route(sound, e, g) {
  switch (e.type) {
    case 'loop': if (e.o.audio) hums.set(e.id, { h: sound.loop(e.name, e.o), o: e.o }); break;
    case 'loopSet': hums.get(e.id)?.h.set(e.o); break;
    case 'loopStop': hums.get(e.id)?.h.stop(); hums.delete(e.id); break;
    case 'line': sound.speak(e.chapter, e.line); break;
    case 'lineEnd': sound.hush(e.line); break;
    case 'hush': sound.hush(); break;
    case 'sound': sound.play(e.name, e.o); break;
    case 'music': sound.music(e.id, e); break;
    case 'energy': sound.energy(e.v); break;
    case 'ambience': sound.ambience(e.id); break;
    case 'place': sound.place(g.placeDef); break;
    case 'clear': sound.clear?.(); break;
  }
  sound.event?.(e, g);
}

export async function openSession(view, sound, id, o = {}) {
  const ch = typeof id === 'string' ? await loadChapter(id) : id;
  await Promise.all([view.prepare(ch), sound?.load(ch.id), o.lips?.loadLips(ch.id)]);
  const g = new Game(makeHost({
    voice: (c, l) => o.lengths?.[c]?.[l] || (sound || o.lips)?.length(c, l) || 0,
    mouth: l => (sound || o.lips)?.mouth(l) ?? null,
    load: (g, def) => view.load(g, def),
  }), { aspect: innerWidth / innerHeight, ...o });
  g.onEvent = o.onEvent; g.lipSource = sound || o.lips || null;
  await g.start(ch, o.scene || 0);
  return g;
}
export function present(view, sound, g, rdt) {
  const ev = g.drain();
  for (const e of ev) { if (sound) route(sound, e, g); g.onEvent?.(e); }
  g.pendingView = (g.pendingView || []).concat(ev);
  if (g.loading) return;
  const show = g.pendingView; g.pendingView = [];
  for (const { h, o } of hums.values()) if (o.follow) h.set({ pos: o.follow.pos });
  sound?.update(rdt, g);
  view.frame(g, show, g.dt ?? rdt, rdt);
}
